/* ==========================================================
   Play page
   (1. was the character, now removed)
   2. Inventory: every piece from every category, hotbar filters
   3. Crafting: pick a piece and its views fill the 2x2 grid;
      the result slot (or any view) opens the big viewer
   4. Workbench: 16x16 pixel drawing, saved as a PNG
   5. Board: post a drawing (shows after Jesse approves it), and
      see everyone's approved drawings
   ========================================================== */
(function () {
  "use strict";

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

  /* ---------- 5. Board ---------- */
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
