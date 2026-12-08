/* ==========================================================
   Play page
   1. Workbench: 16x16 pixel drawing, saved as a PNG
   2. Board: post a drawing (shows after Jesse approves it), and
      see everyone's approved drawings
   ========================================================== */
(function () {
  "use strict";

  function el(tag, cls, attrs) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (attrs) Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    return n;
  }
  function store(key, val) {
    try { if (val === undefined) return JSON.parse(localStorage.getItem(key)); localStorage.setItem(key, JSON.stringify(val)); }
    catch (e) { return null; }
  }

  /* ---------- 1. Workbench ---------- */
  var canvas = document.querySelector("[data-canvas]");
  if (!canvas) return;
  var ctx = canvas.getContext("2d");
  var N = 16;
  var PALETTE = ["#000000", "#ffffff", "#7f7f7f", "#cf2a2e", "#c4317a", "#e0a526", "#efd93a", "#4f8a5b",
                 "#1d4f91", "#1f2f8c", "#5ec8e5", "#8a5a2b", "#c99a6e", "#f6f1e4", "#9b6bd1", "#2b1d14"];
  var pixels = store("jp-bench") || new Array(N * N).fill(null);
  var colour = PALETTE[8], tool = "pen";

  function draw() {
    ctx.clearRect(0, 0, N, N);
    pixels.forEach(function (c, i) { if (c) { ctx.fillStyle = c; ctx.fillRect(i % N, Math.floor(i / N), 1, 1); } });
  }
  function save() { store("jp-bench", pixels); }

  var pal = document.querySelector("[data-palette]");
  function renderPalette() {
    pal.innerHTML = "";
    PALETTE.forEach(function (c) {
      var b = el("button", "", { type: "button", "aria-label": "Colour " + c, "aria-pressed": String(c === colour) });
      b.style.setProperty("--c", c);
      b.addEventListener("click", function () { colour = c; if (tool === "erase") setTool("pen"); renderPalette(); });
      pal.appendChild(b);
    });
  }
  var custom = document.querySelector("[data-custom]");
  custom.addEventListener("input", function () { colour = custom.value; if (tool === "erase") setTool("pen"); renderPalette(); });

  var toolBtns = document.querySelectorAll("[data-tool]");
  function setTool(t) {
    tool = t;
    toolBtns.forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-tool") === t)); });
  }
  toolBtns.forEach(function (b) { b.addEventListener("click", function () { setTool(b.getAttribute("data-tool")); }); });

  function cellAt(e) {
    var r = canvas.getBoundingClientRect();
    var x = Math.floor((e.clientX - r.left) / r.width * N), y = Math.floor((e.clientY - r.top) / r.height * N);
    return (x < 0 || y < 0 || x >= N || y >= N) ? -1 : y * N + x;
  }
  function fill(start, to) {
    var from = pixels[start];
    if (from === to) return;
    var stack = [start];
    while (stack.length) {
      var i = stack.pop();
      if (pixels[i] !== from) continue;
      pixels[i] = to;
      var x = i % N, y = Math.floor(i / N);
      if (x > 0) stack.push(i - 1); if (x < N - 1) stack.push(i + 1);
      if (y > 0) stack.push(i - N); if (y < N - 1) stack.push(i + N);
    }
  }
  var drawing = false, last = -1;
  function plot(i) { pixels[i] = tool === "erase" ? null : colour; }
  function act(e) {
    var i = cellAt(e);
    if (i < 0) return;
    if (tool === "fill") { fill(i, colour); }
    else if (last >= 0) {
      // join the dots so quick strokes don't leave gaps
      var x0 = last % N, y0 = Math.floor(last / N), x1 = i % N, y1 = Math.floor(i / N);
      var steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      for (var s = 0; s <= steps; s++) plot(Math.round(y0 + (y1 - y0) * s / steps) * N + Math.round(x0 + (x1 - x0) * s / steps));
    } else { plot(i); }
    last = tool === "fill" ? -1 : i;
    draw();
  }
  canvas.addEventListener("pointerdown", function (e) {
    drawing = tool !== "fill";
    last = -1;
    canvas.setPointerCapture(e.pointerId);
    act(e);
  });
  canvas.addEventListener("pointermove", function (e) { if (drawing) act(e); });
  function stop() { if (drawing || tool === "fill") save(); drawing = false; last = -1; }
  canvas.addEventListener("pointerup", stop);
  canvas.addEventListener("pointercancel", stop);

  document.querySelector("[data-clear]").addEventListener("click", function () {
    pixels = new Array(N * N).fill(null); draw(); save();
  });
  document.querySelector("[data-save]").addEventListener("click", function () {
    var big = document.createElement("canvas"), S = 32;
    big.width = big.height = N * S;
    var b = big.getContext("2d");
    pixels.forEach(function (c, i) { if (c) { b.fillStyle = c; b.fillRect((i % N) * S, Math.floor(i / N) * S, S, S); } });
    var a = document.createElement("a");
    a.href = big.toDataURL("image/png");
    a.download = "workbench.png";
    a.click();
  });

  renderPalette();
  draw();

  /* ---------- 2. Board ---------- */
  function paintSmall(cv, packed) {
    var c = cv.getContext("2d");
    packed.index.forEach(function (k, i) {
      if (k < 0) return;
      c.fillStyle = packed.colours[k];
      c.fillRect(i % N, Math.floor(i / N), 1, 1);
    });
  }
  var board = document.querySelector("[data-board]");
  var empty = document.querySelector("[data-board-empty]");
  var more = document.querySelector("[data-board-more]");
  var cursor = null;
  function loadBoard(next) {
    fetch("/api/posts" + (next ? "?cursor=" + encodeURIComponent(next) : ""))
      .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
      .then(function (data) {
        data.posts.forEach(function (p) {
          var fig = el("figure", "card");
          var cv = el("canvas", "", { width: N, height: N, role: "img", "aria-label": "Pixel drawing by " + p.name });
          paintSmall(cv, p.pixels);
          var cap = el("figcaption");
          var nm = el("div", "card__name"); nm.textContent = p.name; cap.appendChild(nm);
          if (p.caption) { var t = el("div"); t.textContent = p.caption; cap.appendChild(t); }
          fig.appendChild(cv); fig.appendChild(cap);
          board.appendChild(fig);
        });
        empty.hidden = board.children.length > 0;
        cursor = data.cursor;
        more.hidden = !cursor;
      })
      .catch(function () { empty.textContent = "The board couldn't load right now."; });
  }
  more.addEventListener("click", function () { loadBoard(cursor); });
  loadBoard(null);

  var form = document.querySelector("[data-post-form]");
  var msg = document.querySelector("[data-post-msg]");
  var nameIn = form.querySelector("[name=name]"), captionIn = form.querySelector("[name=caption]");
  var sending = false;
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (sending) return;
    function say(text, cls) { msg.textContent = text; msg.className = "post__msg " + (cls || ""); }
    if (pixels.filter(Boolean).length < 3) { say("Draw a little more first.", "is-bad"); return; }
    sending = true;
    say("Posting…");
    fetch("/api/posts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pixels: pixels, name: nameIn.value, caption: captionIn.value })
    })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (res.ok) { say("Sent! It'll show on the board once Jesse approves it.", "is-ok"); captionIn.value = ""; }
        else say(res.d.error || "That didn't post. Try again.", "is-bad");
      })
      .catch(function () { say("That didn't post. Check your connection and try again.", "is-bad"); })
      .then(function () { sending = false; });
  });
})();
