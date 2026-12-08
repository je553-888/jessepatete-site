/* ==========================================================
   BRAWL (About + Contact backgrounds) appears as if it's being
   spray painted on: each colour goes on in passes, a column at a time,
   with soft speckled edges and a faint mist of overspray. No spray can.
   If anything goes wrong, the plain picture stays as it is.
   ========================================================== */
(function () {
  "use strict";
  var img = document.querySelector("img.brawl-bg");
  if (!img || !window.fetch) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var VB_W = 2150, VB_H = 890;            // the drawing's own size
  var LAYER_TIME = [700, 1500, 1500];     // ms for each colour: backing, red, blue

  var canvas = document.createElement("canvas");
  canvas.className = "brawl-bg brawl-bg--spray";
  canvas.setAttribute("aria-hidden", "true");
  var alive = true;
  document.addEventListener("jp:leave", function () { alive = false; }, { once: true });

  fetch(img.getAttribute("src")).then(function (r) { return r.text(); }).then(function (svg) {
    var paths = svg.match(/<path[\s\S]*?\/>/g);
    if (!paths || !alive) return;
    return Promise.all(paths.map(function (p) {
      var colour = (p.match(/fill="([^"]+)"/) || [])[1] || "#000";
      var one = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + VB_W + " " + VB_H + '">' + p + "</svg>";
      return new Promise(function (ok, bad) {
        var im = new Image();
        im.onload = function () { ok({ img: im, colour: colour }); };
        im.onerror = bad;
        im.src = URL.createObjectURL(new Blob([one], { type: "image/svg+xml" }));
      });
    })).then(start);
  }).catch(function () { /* the plain image stays as it is */ });

  function start(layers) {
    if (!alive || !img.isConnected) return;
    var shown = img.getBoundingClientRect().width || window.innerWidth;
    var W = Math.round(Math.min(1500, shown * Math.min(window.devicePixelRatio || 1, 2)));
    var H = Math.round(W * VB_H / VB_W);
    canvas.width = W; canvas.height = H;
    var r = W * 0.014;                     // spray radius

    // Prepare each colour: its picture, and the points to spray in order
    try {
      layers.forEach(function (L) {
        L.full = make(W, H);
        L.full.getContext("2d").drawImage(L.img, 0, 0, W, H);
        L.mask = make(W, H);
        L.points = route(L.full, r);
      });
    } catch (e) { return; }                // keep the plain picture

    img.parentNode.insertBefore(canvas, img);
    img.style.display = "none";
    var ctx = canvas.getContext("2d");
    var base = make(W, H);                 // finished colours + overspray

    var li = 0, idx = 0, t0 = performance.now();
    function frame(now) {
      if (!alive) return;
      var L = layers[li];
      var dur = LAYER_TIME[li] || 1200;
      var target = Math.min(L.points.length, Math.round(L.points.length * Math.min(1, (now - t0) / dur)));
      var m = L.mask.getContext("2d");
      var b = base.getContext("2d");
      for (; idx < target; idx++) {
        var p = L.points[idx];
        spray(m, p[0], p[1], r, "rgba(0,0,0,0.6)", 9);
        if (Math.random() < 0.35) spray(b, p[0], p[1], r * 2.4, hexA(L.colour, 0.05), 3); // overspray
      }
      // draw: finished layers + this colour seen through the sprayed mask
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(base, 0, 0);
      var tmp = scratch(W, H);
      var tc = tmp.getContext("2d");
      tc.globalCompositeOperation = "source-over";
      tc.clearRect(0, 0, W, H);
      tc.drawImage(L.mask, 0, 0);
      tc.globalCompositeOperation = "source-in";
      tc.drawImage(L.full, 0, 0);
      ctx.drawImage(tmp, 0, 0);

      if (idx >= L.points.length && now - t0 >= dur) {
        b.drawImage(L.full, 0, 0);         // fill any tiny gaps
        li++; idx = 0; t0 = now + 120;
        if (li >= layers.length) { ctx.clearRect(0, 0, W, H); ctx.drawImage(base, 0, 0); return; }
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  // Points inside the paint, column by column, up and down like spray passes
  function route(layerCanvas, r) {
    var c = layerCanvas.getContext("2d");
    var W = layerCanvas.width, H = layerCanvas.height;
    var data = c.getImageData(0, 0, W, H).data;
    var step = Math.max(3, Math.round(r * 0.8));
    var band = step * 2;
    var cols = [];
    for (var x = 0; x < W; x += step) {
      for (var y = 0; y < H; y += step) {
        if (data[(y * W + x) * 4 + 3] > 20) {
          var k = Math.floor(x / band);
          (cols[k] = cols[k] || []).push([x + (Math.random() - 0.5) * step, y + (Math.random() - 0.5) * step]);
        }
      }
    }
    var out = [];
    cols.forEach(function (col, k) {
      if (!col) return;
      col.sort(function (a, b) { return a[1] - b[1]; });
      if (k % 2) col.reverse();
      out.push.apply(out, col);
    });
    return out;
  }

  // One burst of spray: a soft core plus scattered speckles
  function spray(c, x, y, r, colour, n) {
    c.fillStyle = colour;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var d = Math.abs(gauss()) * r * 0.75;
      var s = r * (0.25 + Math.random() * 0.45);
      c.beginPath();
      c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, s, 0, Math.PI * 2);
      c.fill();
    }
    for (var j = 0; j < n * 2; j++) {
      var a2 = Math.random() * Math.PI * 2;
      var d2 = (0.6 + Math.random() * 0.9) * r;
      c.fillRect(x + Math.cos(a2) * d2, y + Math.sin(a2) * d2, 1.4, 1.4);
    }
  }
  function gauss() { return Math.sqrt(-2 * Math.log(Math.random() || 1e-6)) * Math.cos(2 * Math.PI * Math.random()); }
  function make(w, h) { var c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
  var scratchCanvas = null;
  function scratch(w, h) { return scratchCanvas || (scratchCanvas = make(w, h)); }
  function hexA(hex, a) {
    var n = parseInt(hex.replace("#", ""), 16);
    return "rgba(" + (n >> 16 & 255) + "," + (n >> 8 & 255) + "," + (n & 255) + "," + a + ")";
  }
})();
