#!/usr/bin/env python3
"""Export the "Élisabeth at 6 o'clock" DIRT scene to a GLB for the three.js viewer
embedded in _posts/2026-12-10-elisabeth-at-6.md.

One-off asset tool, not run in CI: it needs the course repo (DIRT scene
generator + OBJ assets), which is private.

    python3 gen_vessels.py                      # in the DIRT repo, writes vessel OBJs
    python3 gen_scene.py -o scenes/project/final.json
    python3 _scripts/export_scene_glb.py scenes/project/final.json \
        --obj-dir <dirt>/assets --obj-dir <dirt>/scenes/project \
        -o images/elisabeth-at-6/scene.glb

Mirrors DIRT's conventions: a "transform" list is applied in order
(m = element * m), quads span +-size/2 in their local XY plane with normal +z,
and quad UVs run (0,0) bottom-left to (1,1) top-right (DIRT's convention, not
glTF's: the viewer loads textures itself with flipY on). Geometry is grouped by
material into one mesh per group; the viewer assigns three.js materials by
mesh name. The sun quad and the null window panes are skipped (the viewer
moves the sun itself with a slider).
"""

import argparse
import json
import math
import os
import struct

import numpy as np

# DIRT material name -> viewer group. Surfaces with no material are null
# medium boundaries: the vessels' inner shells and wine surfaces become "wine",
# the six faces of the Rayleigh slab become "atmosphere", and the window panes
# are dropped.
MATERIAL_GROUPS = {
    "floor_wood": "floor",
    "emerald_green": "wall",
    "cream_ceiling": "cream",
    "dark_wood": "dark_wood",
    "mirror": "mirror",
    "glass": "glass",
    "portrait_canvas": "portrait",
}
TEXTURED = {"floor", "portrait"}


def axis_angle(axis, deg):
    a = np.asarray(axis, float)
    a = a / np.linalg.norm(a)
    t = math.radians(deg)
    c, s = math.cos(t), math.sin(t)
    x, y, z = a
    r = np.array([
        [c + x * x * (1 - c), x * y * (1 - c) - z * s, x * z * (1 - c) + y * s],
        [y * x * (1 - c) + z * s, c + y * y * (1 - c), y * z * (1 - c) - x * s],
        [z * x * (1 - c) - y * s, z * y * (1 - c) + x * s, c + z * z * (1 - c)],
    ])
    m = np.eye(4)
    m[:3, :3] = r
    return m


def parse_transform(spec):
    m = np.eye(4)
    for el in spec if isinstance(spec, list) else [spec]:
        e = np.eye(4)
        if "translate" in el:
            e[:3, 3] = el["translate"]
        elif "scale" in el:
            e[:3, :3] = np.diag(np.broadcast_to(np.asarray(el["scale"], float), (3,)))
        elif "axis" in el or "angle" in el:
            e = axis_angle(el.get("axis", [1, 0, 0]), el.get("angle", 0))
        else:
            raise ValueError(f"unsupported transform element {el}")
        m = e @ m
    return m


def xform(m, pos, nrm):
    pos = pos @ m[:3, :3].T + m[:3, 3]
    n = nrm @ np.linalg.inv(m[:3, :3])  # inverse-transpose, applied to row vectors
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    return pos, n


def quad(size):
    w, h = size[0] / 2, size[1] / 2
    pos = np.array([[-w, -h, 0], [w, -h, 0], [w, h, 0], [-w, h, 0]], float)
    uv = np.array([[0, 0], [1, 0], [1, 1], [0, 1]], float)
    nrm = np.tile([0.0, 0.0, 1.0], (4, 1))
    idx = np.array([0, 1, 2, 0, 2, 3])
    return pos, nrm, uv, idx


def load_obj(path):
    """Returns (pos, nrm, idx). Faces are fan-triangulated; meshes without
    normals get flat (per-face, unshared) normals."""
    v, vn, faces = [], [], []
    with open(path) as f:
        for line in f:
            p = line.split()
            if not p:
                continue
            if p[0] == "v":
                v.append([float(x) for x in p[1:4]])
            elif p[0] == "vn":
                vn.append([float(x) for x in p[1:4]])
            elif p[0] == "f":
                corners = []
                for tok in p[1:]:
                    parts = tok.split("/")
                    vi = int(parts[0])
                    ni = int(parts[2]) if len(parts) > 2 and parts[2] else None
                    vi = vi - 1 if vi > 0 else len(v) + vi
                    if ni is not None:
                        ni = ni - 1 if ni > 0 else len(vn) + ni
                    corners.append((vi, ni))
                for k in range(1, len(corners) - 1):
                    faces.append((corners[0], corners[k], corners[k + 1]))
    v = np.array(v, float)
    if vn and all(c[1] is not None for tri in faces for c in tri):
        vn = np.array(vn, float)
        keys, idx = {}, []
        for tri in faces:
            for c in tri:
                idx.append(keys.setdefault(c, len(keys)))
        order = sorted(keys, key=lambda k: keys[k])
        pos = v[[k[0] for k in order]]
        nrm = vn[[k[1] for k in order]]
        return pos, nrm, np.array(idx)
    tri = np.array([[c[0] for c in t] for t in faces])
    pos = v[tri.reshape(-1)]
    a, b, c = v[tri[:, 0]], v[tri[:, 1]], v[tri[:, 2]]
    fn = np.cross(b - a, c - a)
    fn /= np.linalg.norm(fn, axis=1, keepdims=True)
    nrm = np.repeat(fn, 3, axis=0)
    return pos, nrm, np.arange(len(pos))


def find_obj(name, dirs):
    base = os.path.basename(name)
    for d in dirs:
        p = os.path.join(d, base)
        if os.path.exists(p):
            return p
    raise FileNotFoundError(f"{base} not found in {dirs}")


def write_glb(path, groups):
    gltf = {"asset": {"version": "2.0", "generator": "export_scene_glb.py"},
            "scene": 0, "scenes": [{"nodes": []}], "nodes": [], "meshes": [],
            "accessors": [], "bufferViews": [], "buffers": []}
    blob = bytearray()

    def add_view(data, target):
        while len(blob) % 4:
            blob.append(0)
        gltf["bufferViews"].append({"buffer": 0, "byteOffset": len(blob),
                                    "byteLength": len(data), "target": target})
        blob.extend(data)
        return len(gltf["bufferViews"]) - 1

    def add_accessor(arr, kind, target, minmax=False):
        if kind == "SCALAR":
            ctype = 5123 if arr.max() < 65536 else 5125
            arr = arr.astype(np.uint16 if ctype == 5123 else np.uint32)
        else:
            ctype = 5126
            arr = arr.astype(np.float32)
        acc = {"bufferView": add_view(arr.tobytes(), target), "componentType": ctype,
               "count": len(arr), "type": kind}
        if minmax:
            acc["min"] = arr.min(axis=0).tolist()
            acc["max"] = arr.max(axis=0).tolist()
        gltf["accessors"].append(acc)
        return len(gltf["accessors"]) - 1

    for name, g in groups.items():
        pos = np.concatenate(g["pos"])
        nrm = np.concatenate(g["nrm"])
        idx, base = [], 0
        for p, i in zip(g["pos"], g["idx"]):
            idx.append(i + base)
            base += len(p)
        attrs = {"POSITION": add_accessor(pos, "VEC3", 34962, minmax=True),
                 "NORMAL": add_accessor(nrm, "VEC3", 34962)}
        if name in TEXTURED:
            attrs["TEXCOORD_0"] = add_accessor(np.concatenate(g["uv"]), "VEC2", 34962)
        prim = {"attributes": attrs, "indices": add_accessor(np.concatenate(idx), "SCALAR", 34963)}
        gltf["meshes"].append({"name": name, "primitives": [prim]})
        node = {"name": name, "mesh": len(gltf["meshes"]) - 1}
        gltf["nodes"].append(node)
        gltf["scenes"][0]["nodes"].append(len(gltf["nodes"]) - 1)

    while len(blob) % 4:
        blob.append(0)
    gltf["buffers"].append({"byteLength": len(blob)})
    js = json.dumps(gltf, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)))
        f.write(struct.pack("<II", len(js), 0x4E4F534A) + js)
        f.write(struct.pack("<II", len(blob), 0x004E4942) + bytes(blob))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("scene")
    ap.add_argument("--obj-dir", action="append", required=True)
    ap.add_argument("-o", "--output", required=True)
    args = ap.parse_args()

    scene = json.load(open(args.scene))
    groups = {}
    for s in scene["surfaces"]:
        comment = s.get("comment", "")
        mat = s.get("material")
        if mat is None:
            mi = s.get("medium_interface", {})
            if s["type"] == "mesh" and "wine" in json.dumps(mi):
                group = "wine"
            elif comment.startswith("atmo"):
                group = "atmosphere"  # the Rayleigh slab's six faces
            else:
                continue  # null window panes
        elif mat not in MATERIAL_GROUPS:
            continue  # sun, debug lights
        else:
            group = MATERIAL_GROUPS[mat]
        if comment == "Ceiling":
            group = "ceiling"  # same cream as the mirror frame, but single-sided in the viewer
        m = parse_transform(s.get("transform", []))
        if s["type"] == "quad":
            pos, nrm, uv, idx = quad(s["size"])
        elif s["type"] == "mesh":
            pos, nrm, idx = load_obj(find_obj(s["filename"], args.obj_dir))
            uv = np.zeros((len(pos), 2))
        else:
            raise ValueError(f"unsupported surface type {s['type']} ({comment})")
        pos, nrm = xform(m, pos, nrm)
        g = groups.setdefault(group, {"pos": [], "nrm": [], "uv": [], "idx": []})
        g["pos"].append(pos)
        g["nrm"].append(nrm)
        g["uv"].append(uv)
        g["idx"].append(idx)

    write_glb(args.output, groups)
    print(f"wrote {args.output} ({os.path.getsize(args.output) / 1024:.0f} KiB)")
    for name, g in groups.items():
        print(f"  {name:10s} {sum(len(i) for i in g['idx']) // 3:6d} tris")


if __name__ == "__main__":
    main()
