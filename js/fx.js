/* ==========================================================
   Hover tilt + shine for artwork thumbnails.
   Works on: viewer grid cells, Work tiles, Thesis images, About photo.
   Only on devices with a mouse; off when motion is turned off.
   ========================================================== */
(function () {
  "use strict";
  if (window.__jpFx) return;          // set up once; it works for every page
  window.__jpFx = true;
  var fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!fine || calm) return;

  var SEL = ".cell, .tile, .tfig, .about__photo";
  var MAX_X = 9;   // degrees, up/down
  var MAX_Y = 12;  // degrees, left/right
  var current = null;

  function reset(el) {
    el.classList.remove("is-tilting");
    el.style.transform = "";
  }

  document.addEventListener("pointermove", function (e) {
    var el = e.target.closest && e.target.closest(SEL);
    if (current && current !== el) { reset(current); current = null; }
    if (!el) return;
    current = el;
    var r = el.getBoundingClientRect();
    var px = (e.clientX - r.left) / r.width;   // 0..1
    var py = (e.clientY - r.top) / r.height;   // 0..1
    el.classList.add("is-tilting");
    el.style.transform =
      "perspective(800px) rotateX(" + ((0.5 - py) * MAX_X * 2).toFixed(2) + "deg) " +
      "rotateY(" + ((px - 0.5) * MAX_Y * 2).toFixed(2) + "deg) scale(1.03)";
    el.style.setProperty("--gx", (px * 100).toFixed(1) + "%");
    el.style.setProperty("--gy", (py * 100).toFixed(1) + "%");
  }, { passive: true });

  document.addEventListener("pointerleave", function () {
    if (current) { reset(current); current = null; }
  });
  window.addEventListener("blur", function () {
    if (current) { reset(current); current = null; }
  });
})();
