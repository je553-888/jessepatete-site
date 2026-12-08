/* ==========================================================
   Play page
   1. Character: built from 3D boxes; colours come from the four
      gear slots and are remembered on this device; looks at the mouse
   2. Inventory: every piece from every category, hotbar filters
   3. Crafting: pick a piece and its views fill the 2x2 grid;
      the result slot (or any view) opens the big viewer
   4. Workbench: 16x16 pixel drawing, saved as a PNG
   ========================================================== */
(function () {
  "use strict";

  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var IMG = "/images/";
  function thumb(v) { return v.yt ? "https://i.ytimg.com/vi/" + v.yt + "/hqdefault.jpg" : IMG + v.id + "_rw_600.webp"; }
  function full(v) { return IMG + v.id + "_rw_" + v.fs + ".webp"; }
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

  /* ---------- Tooltip ---------- */
  var tip = document.querySelector("[data-tip-box]");
  function showTip(e, title, sub) {
    tip.innerHTML = "";
    var t = el("div"); t.textContent = title; tip.appendChild(t);
    if (sub) { var s = el("div", "tip__sub"); s.textContent = sub; tip.appendChild(s); }
    tip.hidden = false;
    moveTip(e);
  }
  function moveTip(e) {
    var x = e.clientX + 14, y = e.clientY - 10 - tip.offsetHeight;
    if (x + tip.offsetWidth > window.innerWidth - 8) x = e.clientX - tip.offsetWidth - 14;
    if (y < 8) y = e.clientY + 18;
    tip.style.left = x + "px"; tip.style.top = y + "px";
  }
  function hideTip() { tip.hidden = true; }
  function withTip(node, title, sub) {
    node.addEventListener("mouseenter", function (e) { showTip(e, title(), sub && sub()); });
    node.addEventListener("mousemove", moveTip);
    node.addEventListener("mouseleave", hideTip);
  }
  document.querySelectorAll("[data-tip]").forEach(function (n) {
    withTip(n, function () { return n.getAttribute("data-tip"); });
  });

  /* ---------- 1. Character ---------- */
  var avatar = document.querySelector("[data-avatar]");
  var DEFAULT = { skin: "#f0c8a0", hair: "#5a3a8c", shirt: "#e0a526", pants: "#1d4f91" };
  var colours = Object.assign({}, DEFAULT, store("jp-character") || {});

  // A box of w x h x d character pixels at (x, y)
  function box(name, x, y, w, h, d) {
    var b = el("div", "part part--" + name);
    function px(n) { return "calc(var(--px) * " + n + ")"; }
    b.style.left = px(x); b.style.top = px(y); b.style.width = px(w); b.style.height = px(h);
    var faces = {
      front:  [w, h, "translateZ(" + px(d / 2) + ")"],
      back:   [w, h, "rotateY(180deg) translateZ(" + px(d / 2) + ")"],
      right:  [d, h, "rotateY(90deg) translateZ(" + px(w / 2) + ")"],
      left:   [d, h, "rotateY(-90deg) translateZ(" + px(w / 2) + ")"],
      top:    [w, d, "rotateX(90deg) translateZ(" + px(h / 2) + ")"],
      bottom: [w, d, "rotateX(-90deg) translateZ(" + px(h / 2) + ")"]
    };
    Object.keys(faces).forEach(function (k) {
      var f = el("div", "face face--" + k), s = faces[k];
      f.style.width = px(s[0]); f.style.height = px(s[1]);
      f.style.left = px((w - s[0]) / 2); f.style.top = px((h - s[1]) / 2);
      f.style.transform = s[2];
      b.appendChild(f);
    });
    avatar.appendChild(b);
    return b;
  }
  if (avatar) {
    // Chunky proportions: big head, short body
    var head = box("head", 3, 0, 10, 10, 10);
    var front = head.querySelector(".face--front");
    ["fringe", "eye eye--r", "eye eye--l", "cheek cheek--r", "cheek cheek--l", "mouth"].forEach(function (c) {
      front.appendChild(el("span", c));
    });
    box("body", 4, 10, 8, 9, 5);
    box("arm-r", 1, 10, 3, 9, 4);
    box("arm-l", 12, 10, 3, 9, 4);
    box("leg-r", 4, 19, 4, 7, 4);
    box("leg-l", 8, 19, 4, 7, 4);
  }

  var pickers = document.querySelectorAll("[data-part]");
  function paint() {
    Object.keys(colours).forEach(function (k) { if (avatar) avatar.style.setProperty("--" + k, colours[k]); });
    pickers.forEach(function (p) {
      var k = p.getAttribute("data-part");
      p.value = colours[k];
      p.parentNode.style.setProperty("--swatch", colours[k]);
    });
  }
  pickers.forEach(function (p) {
    p.addEventListener("input", function () {
      colours[p.getAttribute("data-part")] = p.value;
      paint(); store("jp-character", colours);
    });
  });
  var shuffle = document.querySelector("[data-shuffle]");
  if (shuffle) shuffle.addEventListener("click", function () {
    function hsl(h, s, l) {
      l /= 100; var a = s * Math.min(l, 1 - l) / 100;
      function f(n) { var k = (n + h / 30) % 12; var c = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1); return Math.round(255 * c).toString(16).padStart(2, "0"); }
      return "#" + f(0) + f(8) + f(4);
    }
    var r = Math.random;
    colours = {
      skin: hsl(20 + r() * 20, 30 + r() * 40, 25 + r() * 55),
      hair: hsl(r() * 360, r() * 70, 10 + r() * 60),
      shirt: hsl(r() * 360, 45 + r() * 45, 35 + r() * 30),
      pants: hsl(r() * 360, 30 + r() * 50, 20 + r() * 30)
    };
    paint(); store("jp-character", colours);
  });
  paint();

  // Look at the mouse
  var charBox = document.querySelector("[data-char-box]");
  if (avatar && charBox && !calm) {
    var tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
    window.addEventListener("pointermove", function (e) {
      var r = charBox.getBoundingClientRect();
      var dx = e.clientX - (r.left + r.width / 2);
      var dy = e.clientY - (r.top + r.height * 0.28);
      tx = Math.max(-1, Math.min(1, dx / (window.innerWidth * 0.45)));
      ty = Math.max(-1, Math.min(1, dy / (window.innerHeight * 0.45)));
      if (!raf) raf = requestAnimationFrame(tick);
    }, { passive: true });
    function tick() {
      cx += (tx - cx) * 0.18; cy += (ty - cy) * 0.18;
      avatar.style.setProperty("--body-y", (cx * 28).toFixed(1) + "deg");
      avatar.style.setProperty("--head-y", (cx * 32).toFixed(1) + "deg");
      avatar.style.setProperty("--head-x", (-cy * 30).toFixed(1) + "deg");
      raf = (Math.abs(tx - cx) + Math.abs(ty - cy) > 0.002) ? requestAnimationFrame(tick) : 0;
    }
  }

  /* ---------- 2. Inventory ---------- */
  var CATS = [
    ["photo", "Photo"], ["relief", "Relief"], ["serigraph", "Serigraph"],
    ["intaglio", "Intaglio"], ["sculpture", "Sculpture"], ["video", "Video"]
  ];
  var items = [];
  CATS.forEach(function (c) {
    ((window.WORKS && window.WORKS[c[0]]) || []).forEach(function (w) {
      items.push({ work: w, cat: c[0], medium: w.medium || c[1] });
    });
  });
  var inv = document.querySelector("[data-inv]");
  var hotbar = document.querySelector("[data-hotbar]");
  var invCount = document.querySelector("[data-inv-count]");
  var filter = "all";
  var picked = null;

  function subLine(it) {
    var w = it.work;
    return [it.medium, w.size ? w.size + " in" : "", w.year].filter(Boolean).join(" · ");
  }
  function renderInv() {
    inv.innerHTML = "";
    var list = items.filter(function (it) { return filter === "all" || it.cat === filter; });
    invCount.textContent = "(" + list.length + ")";
    list.forEach(function (it) {
      var s = el("button", "slot", { type: "button", role: "listitem", "aria-label": it.work.title + (it.work.year ? ", " + it.work.year : "") });
      var img = el("img", "", { src: thumb(it.work.views[0]), alt: "", loading: "lazy" });
      s.appendChild(img);
      if (it.work.views.length > 1) {
        var c = el("span", "slot__count"); c.textContent = it.work.views.length; s.appendChild(c);
      }
      if (it === picked) s.classList.add("is-on");
      withTip(s, function () { return it.work.title; }, function () { return subLine(it); });
      s.addEventListener("click", function () { craft(it); renderInv(); });
      inv.appendChild(s);
    });
    // Fill the last row with empty slots, and always show at least 3 rows
    var total = Math.max(27, Math.ceil(list.length / 9) * 9);
    for (var i = list.length; i < total; i++) inv.appendChild(el("span", "slot", { "aria-hidden": "true" }));
  }

  function renderHotbar() {
    hotbar.innerHTML = "";
    var entries = [["all", "All work"]].concat(CATS);
    entries.forEach(function (c) {
      var first = items.filter(function (it) { return c[0] === "all" || it.cat === c[0]; })[0];
      var s = el("button", "slot", { type: "button", "aria-label": c[1], "aria-pressed": String(filter === c[0]) });
      if (filter === c[0]) s.classList.add("is-on");
      if (c[0] === "all") {
        var a = el("span"); a.textContent = "ALL"; a.style.fontWeight = "700"; a.style.textShadow = "2px 2px 0 #3f3f3f"; s.appendChild(a);
      } else if (first) {
        s.appendChild(el("img", "", { src: thumb(first.work.views[0]), alt: "" }));
      }
      withTip(s, function () { return c[1]; });
      s.addEventListener("click", function () { filter = c[0]; renderHotbar(); renderInv(); inv.scrollTop = 0; });
      hotbar.appendChild(s);
    });
    for (var i = entries.length; i < 9; i++) hotbar.appendChild(el("span", "slot", { "aria-hidden": "true" }));
  }

  /* ---------- 3. Crafting ---------- */
  var gridSlots = document.querySelectorAll("[data-craft-grid] .slot");
  var out = document.querySelector("[data-craft-out]");
  var craftName = document.querySelector("[data-craft-name]");
  withTip(out, function () { return picked ? "Open " + picked.work.title : "Nothing crafted yet"; });

  function craft(it) {
    picked = it;
    var views = it.work.views;
    gridSlots.forEach(function (s, i) {
      s.innerHTML = "";
      s.disabled = !views[i];
      s.onclick = null;
      if (views[i]) {
        s.appendChild(el("img", "", { src: thumb(views[i]), alt: "" }));
        s.setAttribute("aria-label", it.work.title + ", view " + (i + 1));
        s.onclick = function () { openViewer(it, i); };
      }
    });
    out.innerHTML = "";
    out.disabled = false;
    out.appendChild(el("img", "", { src: thumb(views[0]), alt: "" }));
    if (views.length > 1) { var c = el("span", "slot__count"); c.textContent = views.length; out.appendChild(c); }
    out.onclick = function () { openViewer(it, 0); };
    craftName.textContent = it.work.title + " — " + subLine(it) + ". Click the result to open it.";
  }

  // Big viewer
  var lb = document.querySelector("[data-lightbox]");
  var lbStage = document.querySelector("[data-lb-stage]");
  var lbTitle = document.querySelector("[data-lb-title]");
  var lbMeta = document.querySelector("[data-lb-meta]");
  var lbViews = document.querySelector("[data-lb-views]");
  var lastFocus = null;
  function openViewer(it, v) {
    hideTip();
    lastFocus = document.activeElement;
    var w = it.work, shot = w.views[v];
    lbStage.innerHTML = "";
    if (shot.yt) {
      var f = el("iframe", "", {
        src: "https://www.youtube-nocookie.com/embed/" + shot.yt + "?rel=0",
        title: w.title,
        allow: "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share",
        allowfullscreen: "", referrerpolicy: "strict-origin-when-cross-origin"
      });
      lbStage.appendChild(f);
    } else {
      lbStage.appendChild(el("img", "", { src: full(shot), alt: w.title + (w.views.length > 1 ? ", view " + (v + 1) : "") }));
    }
    lbTitle.textContent = w.title;
    lbMeta.textContent = [it.medium, w.size ? w.size + " in" : "", w.year].filter(Boolean).join("\n");
    lbViews.innerHTML = "";
    if (w.views.length > 1) {
      w.views.forEach(function (vv, i) {
        var s = el("button", "slot" + (i === v ? " is-on" : ""), { type: "button", "aria-label": "View " + (i + 1) });
        s.appendChild(el("img", "", { src: thumb(vv), alt: "" }));
        s.addEventListener("click", function () { openViewer(it, i); });
        lbViews.appendChild(s);
      });
    }
    lb.hidden = false;
    document.querySelector("[data-lb-close]").focus();
  }
  function closeViewer() {
    lb.hidden = true;
    lbStage.innerHTML = "";               // stops a playing video
    if (lastFocus) lastFocus.focus();
  }
  document.querySelector("[data-lb-close]").addEventListener("click", closeViewer);
  lb.addEventListener("click", function (e) { if (e.target === lb) closeViewer(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !lb.hidden) closeViewer(); });

  if (inv && hotbar) { renderHotbar(); renderInv(); }

  /* ---------- 4. Workbench ---------- */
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
})();
