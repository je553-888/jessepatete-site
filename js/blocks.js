/* ==========================================================
   Home screen: 3D letter blocks (from Jesse's ABC blocks relief print)
   spiralling around a slowly turning helix. Each block also tumbles.
   The spiral leans toward the mouse. Motion stops if the visitor
   has turned motion off (blocks stay put as a still arrangement).
   ========================================================== */
(function () {
  "use strict";
  var host = document.querySelector("[data-blocks]");
  if (!host) return;

  var small = window.matchMedia("(max-width: 700px)").matches;
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Ink colours from the print, and the letters on each block
  var INKS = ["red", "blue", "yellow", "blue", "red", "yellow", "black"];
  var SETS = [["A", "B", "C"], ["D", "E", "F"], ["G", "H", "J"]];
  var COUNT = small ? 8 : 11;
  var SVGNS = "http://www.w3.org/2000/svg";

  // One face: ink border, paper panel, a thin carved line, and a centred letter.
  // Drawn on a 100 x 100 grid; the letter is centred with text-anchor/baseline.
  function face(side, letter) {
    var f = document.createElement("span");
    f.className = "face face--" + side;
    var svg = document.createElementNS(SVGNS, "svg");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.innerHTML =
      '<rect class="f-ink" width="100" height="100"/>' +
      '<rect class="f-paper" x="9" y="9" width="82" height="82"/>' +
      '<rect class="f-line" x="15" y="15" width="70" height="70"/>' +
      '<text x="50" y="50" text-anchor="middle" dominant-baseline="central" dy="0.04em">' + letter + '</text>';
    f.appendChild(svg);
    return f;
  }

  var helix = document.createElement("div");
  helix.className = "helix";
  host.appendChild(helix);

  for (var i = 0; i < COUNT; i++) {
    var ink = INKS[i % INKS.length];
    var set = SETS[i % SETS.length];
    var angle = i * 52;                       // degrees around the spiral
    var y = (i / (COUNT - 1)) * 100;          // top to bottom, in %

    var block = document.createElement("div");
    block.className = "block block--" + ink;
    block.style.setProperty("--a", angle + "deg");
    block.style.setProperty("--y", y + "%");

    var cube = document.createElement("div");
    cube.className = "cube";
    cube.style.animationDuration = (34 + (i * 7) % 17) + "s";
    cube.style.animationDelay = (-i * 4.1) + "s";
    if (i % 2) cube.style.animationDirection = "reverse";

    ["front", "right", "top", "back", "left", "bottom"].forEach(function (side, k) {
      cube.appendChild(face(side, set[k % 3]));
    });
    block.appendChild(cube);
    helix.appendChild(block);
  }

  if (calm) return;

  // Lean the whole spiral toward the mouse (computers only)
  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    var tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
    // stop listening when the visitor moves to another page (js/nav.js)
    var ac = window.AbortController ? new AbortController() : null;
    document.addEventListener("jp:leave", function () { if (ac) ac.abort(); if (raf) cancelAnimationFrame(raf); }, { once: true });
    window.addEventListener("pointermove", function (e) {
      tx = (e.clientX / window.innerWidth - 0.5) * 2;   // -1..1
      ty = (e.clientY / window.innerHeight - 0.5) * 2;
      if (!raf) raf = requestAnimationFrame(tick);
    }, ac ? { passive: true, signal: ac.signal } : { passive: true });
    function tick() {
      cx += (tx - cx) * 0.08;
      cy += (ty - cy) * 0.08;
      host.style.setProperty("--lean-x", (-cy * 6).toFixed(2) + "deg");
      host.style.setProperty("--lean-y", (cx * 10).toFixed(2) + "deg");
      raf = (Math.abs(tx - cx) + Math.abs(ty - cy) > 0.001) ? requestAnimationFrame(tick) : 0;
    }
  }
})();
