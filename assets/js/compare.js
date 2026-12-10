/*
 * Image comparison slider ("before/after"), generalised to N images with
 * N-1 draggable dividers. Markup:
 *
 *   <div class="compare">
 *     <img src="a.jpg" alt="..." data-label="Path tracing">
 *     <img src="b.jpg" alt="..." data-label="PSSMLT">
 *   </div>
 *
 * Image i is visible between divider i-1 and divider i. The first image stays
 * in normal flow (it sizes the box), the rest are stacked on top and clipped.
 * All images in one slider must share an aspect ratio.
 */
(function () {
  "use strict";

  function init(box) {
    var imgs = Array.prototype.slice.call(box.querySelectorAll(":scope > img"));
    if (imgs.length < 2) return;

    var layers = imgs.map(function (img, i) {
      var layer = document.createElement("div");
      layer.className = "compare__layer";
      box.insertBefore(layer, img);
      layer.appendChild(img);
      if (img.dataset.label) {
        var label = document.createElement("span");
        label.className = "compare__label";
        label.textContent = img.dataset.label;
        layer.appendChild(label);
      }
      if (i === 0) layer.classList.add("compare__layer--base");
      return layer;
    });

    var n = imgs.length;
    var pos = [];
    for (var k = 1; k < n; k++) pos.push((100 * k) / n);

    var handles = pos.map(function (_, i) {
      var h = document.createElement("div");
      h.className = "compare__handle";
      h.tabIndex = 0;
      h.setAttribute("role", "slider");
      h.setAttribute("aria-label", "Compare " + (imgs[i].dataset.label || "image " + (i + 1)) +
        " and " + (imgs[i + 1].dataset.label || "image " + (i + 2)));
      h.setAttribute("aria-valuemin", "0");
      h.setAttribute("aria-valuemax", "100");
      box.appendChild(h);
      return h;
    });

    function render() {
      layers.forEach(function (layer, i) {
        var left = i === 0 ? 0 : pos[i - 1];
        var right = i === n - 1 ? 100 : pos[i];
        if (i > 0) layer.style.clipPath = "inset(0 " + (100 - right) + "% 0 " + left + "%)";
        var label = layer.querySelector(".compare__label");
        if (label) {
          // pin the label to its region: left edge for the first image, right
          // edge for the last, left edge of the region for middle ones
          if (i === n - 1 && n === 2) {
            label.style.left = "auto";
            label.style.right = "0.5em";
          } else {
            label.style.left = "calc(" + left + "% + 0.5em)";
          }
          label.style.visibility = right - left < 12 ? "hidden" : "visible";
        }
      });
      handles.forEach(function (h, i) {
        h.style.left = pos[i] + "%";
        h.setAttribute("aria-valuenow", Math.round(pos[i]));
      });
    }

    function setPos(i, value) {
      var lo = i === 0 ? 0 : pos[i - 1] + 2;
      var hi = i === pos.length - 1 ? 100 : pos[i + 1] - 2;
      pos[i] = Math.min(hi, Math.max(lo, value));
      render();
    }

    function percentAt(clientX) {
      var r = box.getBoundingClientRect();
      return ((clientX - r.left) / r.width) * 100;
    }

    var active = -1;
    box.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) return;
      var x = percentAt(e.clientX);
      // grab the nearest divider
      active = 0;
      pos.forEach(function (p, i) {
        if (Math.abs(p - x) < Math.abs(pos[active] - x)) active = i;
      });
      try {
        box.setPointerCapture(e.pointerId);
      } catch (err) {
        /* drag still works while the pointer stays over the image */
      }
      setPos(active, x);
      e.preventDefault();
    });
    box.addEventListener("pointermove", function (e) {
      if (active >= 0) setPos(active, percentAt(e.clientX));
    });
    function release() {
      active = -1;
    }
    box.addEventListener("pointerup", release);
    box.addEventListener("pointercancel", release);

    handles.forEach(function (h, i) {
      h.addEventListener("keydown", function (e) {
        var step = e.shiftKey ? 10 : 2;
        if (e.key === "ArrowLeft") setPos(i, pos[i] - step);
        else if (e.key === "ArrowRight") setPos(i, pos[i] + step);
        else return;
        e.preventDefault();
      });
    });

    box.classList.add("compare--ready");
    render();
  }

  function initAll() {
    Array.prototype.forEach.call(document.querySelectorAll(".compare"), init);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAll);
  } else {
    initAll();
  }
})();
