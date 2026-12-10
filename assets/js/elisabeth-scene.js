/*
 * Interactive three.js model of the "Élisabeth at 6 o'clock" scene, embedded in
 * _posts/2026-12-10-elisabeth-at-6.md. A geometry showcase, not a renderer:
 * neutral studio lighting, no attempt at the scene's actual light transport.
 *
 * images/elisabeth-at-6/scene.glb (room, furniture, glassware, the Rayleigh
 * slab) is exported from the DIRT scene by _scripts/export_scene_glb.py. The
 * sun quad and the render camera come from the constants below, copied from
 * the same gen_scene.py. Everything is at the scene's true scale.
 *
 * The page needs an import map for "three" (set in the post).
 */

// ── from gen_scene.py ─────────────────────────────────────────────────────
const SUN_PIVOT = [400, 165, -250]; // window centre; sun_position() orbits it
const SUN_DIST = 10000, SUN_SIZE = 1000;
const SUN_MIN = 5, SUN_MAX = 60;
const RENDER_CAMERA = { from: [0, 175, 100], at: [0, 150, -300], vfov: 80, aspect: 1280 / 720 };
const BACKGROUND = [0.05, 0.08, 0.15];

// frames the room, the slab and the whole sun arc (found by brute-force search)
const OVERVIEW_CAMERA = { from: [-3500, 400, 3500], at: [5000, 3500, -250], fov: 55 };
const FRUSTUM_DEPTH = 150; // how far out the render camera's frustum is drawn

const root = document.getElementById("elisabeth-scene");
if (root) {
  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) {
      io.disconnect();
      start().catch((err) => fail(err));
    }
  }, { rootMargin: "300px" });
  io.observe(root);
}

function fail(err) {
  console.error(err);
  const status = root.querySelector(".scene-viewer__status");
  status.textContent = "The 3D model couldn't be loaded here (it needs WebGL).";
  status.hidden = false;
}

async function start() {
  const THREE = await import("three");
  const { OrbitControls } = await import("three/addons/controls/OrbitControls.js");
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
  const { RoomEnvironment } = await import("three/addons/environments/RoomEnvironment.js");

  const base = root.dataset.base;
  const canvas = root.querySelector("canvas");
  const status = root.querySelector(".scene-viewer__status");
  const slider = root.querySelector("input[type=range]");
  const readout = root.querySelector("output");
  const resetButton = root.querySelector("button[data-view]");

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color().setRGB(...BACKGROUND);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(OVERVIEW_CAMERA.fov, 16 / 9, 5, 80000);
  const controls = new OrbitControls(camera, canvas);
  controls.zoomToCursor = true; // the room is small at true scale: scroll over it to dive in
  controls.minDistance = 20;
  controls.maxDistance = 40000;

  let pending = false;
  const requestRender = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      renderer.render(scene, camera);
    });
  };
  controls.addEventListener("change", requestRender);

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    requestRender();
  };
  resize();
  new ResizeObserver(resize).observe(canvas);

  // ── materials, assigned by mesh name from the GLB ────────────────────────
  // Room surfaces are single-sided so walls facing away from the camera
  // disappear and you can see inside from any angle.
  const lin = (r, g, b) => new THREE.Color().setRGB(r, g, b);
  const tex = (file) => {
    const t = new THREE.TextureLoader().load(base + file, requestRender);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  };
  const FRONT = THREE.FrontSide, DOUBLE = THREE.DoubleSide;
  const materials = {
    wall: new THREE.MeshStandardMaterial({ color: lin(0.08, 0.35, 0.15), roughness: 1, side: FRONT }),
    ceiling: new THREE.MeshStandardMaterial({ color: lin(0.85, 0.82, 0.75), roughness: 1, side: FRONT }),
    floor: new THREE.MeshStandardMaterial({ map: tex("floor.jpg"), roughness: 0.8, side: FRONT }),
    portrait: new THREE.MeshStandardMaterial({ map: tex("self-portrait.jpg"), roughness: 1, side: FRONT }),
    cream: new THREE.MeshStandardMaterial({ color: lin(0.85, 0.82, 0.75), roughness: 0.6, side: DOUBLE }),
    dark_wood: new THREE.MeshStandardMaterial({ color: lin(0.12, 0.07, 0.03), roughness: 0.7, side: DOUBLE }),
    mirror: new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.05, side: DOUBLE }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0xffffff, metalness: 0, roughness: 0.03, transmission: 1, ior: 1.5, thickness: 2, side: DOUBLE,
    }),
    wine: new THREE.MeshStandardMaterial({ color: lin(0.3, 0.008, 0.012), roughness: 0.15, side: DOUBLE }),
    // the Rayleigh slab: a translucent blue box (it scatters blue the most)
    atmosphere: new THREE.MeshBasicMaterial({
      color: lin(0.25, 0.5, 1.0), transparent: true, opacity: 0.2, depthWrite: false, side: THREE.BackSide,
    }),
  };

  const gltf = await new GLTFLoader().loadAsync(base + "scene.glb");
  const pickable = []; // what scroll-zoom homes in on (everything but the slab)
  gltf.scene.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.material = materials[obj.name] || materials.cream;
    if (obj.name !== "atmosphere") pickable.push(obj);
    if (obj.name === "atmosphere") {
      obj.renderOrder = 1;
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(obj.geometry),
        new THREE.LineBasicMaterial({ color: lin(0.45, 0.7, 1.0), transparent: true, opacity: 0.6 }),
      );
      obj.parent.add(edges);
    }
  });
  scene.add(gltf.scene);

  // ── the render camera's frustum ──────────────────────────────────────────
  {
    const from = new THREE.Vector3(...RENDER_CAMERA.from);
    const f = new THREE.Vector3(...RENDER_CAMERA.at).sub(from).normalize();
    const r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize();
    const u = new THREE.Vector3().crossVectors(r, f);
    const h = FRUSTUM_DEPTH * Math.tan(THREE.MathUtils.degToRad(RENDER_CAMERA.vfov / 2));
    const w = h * RENDER_CAMERA.aspect;
    const centre = from.clone().addScaledVector(f, FRUSTUM_DEPTH);
    const corner = (sx, sy) => centre.clone().addScaledVector(r, sx * w).addScaledVector(u, sy * h);
    const c = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
    const up = [corner(-0.35, 1.12), corner(0.35, 1.12), corner(0, 1.45)]; // "this way up" marker
    const segs = [
      from, c[0], from, c[1], from, c[2], from, c[3],
      c[0], c[1], c[1], c[2], c[2], c[3], c[3], c[0],
      up[0], up[1], up[1], up[2], up[2], up[0],
    ];
    scene.add(new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(segs),
      new THREE.LineBasicMaterial({ color: 0xffd54a }),
    ));
  }

  // ── the sun quad and its arc ─────────────────────────────────────────────
  const pivot = new THREE.Vector3(...SUN_PIVOT);
  const sunQuad = new THREE.Mesh(
    new THREE.PlaneGeometry(SUN_SIZE, SUN_SIZE),
    new THREE.MeshBasicMaterial({ color: 0xffe2a0, side: DOUBLE, toneMapped: false }),
  );
  scene.add(sunQuad);
  pickable.push(sunQuad);

  // OrbitControls' zoomToCursor zooms towards the cursor at the *target's*
  // depth, which for the overview is far beyond the room, so scrolling over the
  // room flies straight past it. Before each zoom, slide the target along the
  // view axis to the depth of whatever is under the cursor: the view doesn't
  // change, but the zoom now homes in on that surface. (Capture phase on the
  // wrapper, so it runs before OrbitControls' own wheel handler.)
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  root.addEventListener("wheel", (e) => {
    if (e.target !== canvas) return;
    const rect = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(pickable, false)[0];
    if (!hit) return;
    const dir = camera.getWorldDirection(new THREE.Vector3());
    const depth = hit.point.clone().sub(camera.position).dot(dir);
    if (depth > 0) controls.target.copy(camera.position).addScaledVector(dir, depth);
  }, { capture: true, passive: true });

  const arcPoints = [];
  for (let a = SUN_MIN; a <= SUN_MAX; a += 1) {
    const t = THREE.MathUtils.degToRad(a);
    arcPoints.push(pivot.clone().add(new THREE.Vector3(Math.cos(t), Math.sin(t), 0).multiplyScalar(SUN_DIST)));
  }
  const arc = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(arcPoints),
    new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 250, gapSize: 180, transparent: true, opacity: 0.35 }),
  );
  arc.computeLineDistances();
  scene.add(arc);

  function setSun(deg) {
    const t = THREE.MathUtils.degToRad(deg);
    sunQuad.position.copy(pivot).add(new THREE.Vector3(Math.cos(t), Math.sin(t), 0).multiplyScalar(SUN_DIST));
    sunQuad.lookAt(pivot); // faces the window, as sun_rotation() does
    readout.textContent = Math.round(deg) + "°";
    slider.setAttribute("aria-valuetext", readout.textContent);
    requestRender();
  }

  // ── one overview, which the button restores after orbiting ───────────────
  function resetView() {
    camera.fov = OVERVIEW_CAMERA.fov;
    camera.position.set(...OVERVIEW_CAMERA.from);
    controls.target.set(...OVERVIEW_CAMERA.at);
    camera.updateProjectionMatrix();
    controls.update();
    requestRender();
  }
  resetButton.addEventListener("click", resetView);

  // the slider runs like the animation: left is 60° (noon), right is 5° (sunset),
  // so its value is how far the sun has descended
  slider.min = 0;
  slider.max = SUN_MAX - SUN_MIN;
  const sliderDeg = () => SUN_MAX - Number(slider.value);
  slider.addEventListener("input", () => setSun(sliderDeg()));

  resetView();
  setSun(sliderDeg());
  status.hidden = true;
}
