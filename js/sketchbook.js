/* ==========================================================
   Sketchbooks: a 3D book you can flip through.
   Data: data/sketchbooks.js (window.SKETCHBOOKS)

   How the book is put together
   - Each photo is a spread (two facing pages). Its left half is
     shown on one page and its right half on the next. The photos
     are transparent outside the paper, so pages keep the real,
     slightly curved outline of the book.
   - The book is a stack of leaves (sheets):
       leaf 0      front cover board: outside = cover photo,
                   inside = left page of spread 1
       leaf k      a paper page: front = right half of spread k,
                   back = left half of spread k+1
       last leaf   back cover board: inside = right half of the
                   last spread, outside = plain back cover
   - Paper pages are cut into thin vertical strips that hinge on
     each other, so a page bends like paper while it turns.
   - "at" = how many leaves are turned (0 = closed, showing the cover).
   ========================================================== */
(function () {
  "use strict";

  var BOOKS = window.SKETCHBOOKS || [];
  var root = document.querySelector(".page--sketchbook .sb");
  if (!root || !BOOKS.length) return;

  // Window/document listeners go away when nav.js swaps to another page
  var ac = window.AbortController ? new AbortController() : null;
  var opts = ac ? { signal: ac.signal } : false;
  var alive = true;
  document.addEventListener("jp:leave", function () { alive = false; if (ac) ac.abort(); closeZoom(); }, { once: true });

  var STRIPS = 7;          // strips per paper page (more = smoother bend)
  var BEND = 62;           // how far (degrees) the outer edge leads while turning
  var OVY = 0.045;         // cover boards stick out past the paper: top/bottom (share of book height)
  var OVX = 0.03;          //   ...and at the outer edge (share of book width)
  var TWIST = 9;           // how far (degrees) a grabbed top/bottom corner leads
  var SLOW = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var TURN_MS = SLOW ? 1 : 950;

  var shelf = root.querySelector("[data-shelf]");
  var bookEl = root.querySelector("[data-book]");
  var countEl = root.querySelector("[data-count]");
  var prevBtn = root.querySelector("[data-prev]");
  var nextBtn = root.querySelector("[data-next]");
  var zoomBtn = root.querySelector("[data-zoom]");

  var book, base, leaves, edgeL, edgeR, at, total;
  var anims = {};          // leaf index -> running turn
  var angle = [];          // leaf index -> current angle (0 = right side, -180 = turned)
  var loaded = {};
  var drag = null;

  function dir(b) { return "/images/sketchbooks/" + b.id + "/"; }
  function url(src) { return 'url("' + src + '")'; }

  /* ---------- Shelf ---------- */
  BOOKS.forEach(function (b) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sb__pick";
    btn.setAttribute("data-id", b.id);
    btn.innerHTML = '<img alt="" loading="lazy"><span></span>';
    btn.querySelector("img").src = dir(b) + b.cover;
    var name = btn.querySelector("span");
    name.textContent = b.title;
    var small = document.createElement("small");
    small.textContent = (b.spreads.length * 2) + " pages";
    name.appendChild(small);
    btn.addEventListener("click", function () {
      if (book !== b) { open(b); history.replaceState(history.state, "", "#" + b.id); }
    });
    shelf.appendChild(btn);
  });

  /* ---------- Building blocks ---------- */
  function el(cls, parent) {
    var d = document.createElement("div");
    d.className = cls;
    if (parent) parent.appendChild(d);
    return d;
  }
  function place(face, pos, size) {
    var s = face.style;
    s.backgroundPosition = pos;
    s.webkitMaskPosition = pos;
    s.maskPosition = pos;
    s.backgroundSize = size;
    s.webkitMaskSize = size;
    s.maskSize = size;
  }

  // A paper page: a chain of strips, each hinged on the one before
  function paperLeaf() {
    var leaf = el("sb__leaf sb__leaf--paper");
    var parent = leaf, segs = [], n = STRIPS;
    var size = (2 * n * 100) + "% 100%";
    for (var i = 0; i < n; i++) {
      var s = el("sb__seg" + (i ? " sb__seg--next" : ""), parent);
      if (!i) s.style.width = (100 / n) + "%";
      var f = el("sb__face sb__face--front", s);
      var k = el("sb__face sb__face--back", s);
      // which slice of the spread photo each strip shows
      place(f, ((n + i) / (2 * n - 1) * 100) + "% 0%", size);
      place(k, ((n - 1 - i) / (2 * n - 1) * 100) + "% 0%", size);
      segs.push({ el: s, f: f, k: k });
      parent = s;
    }
    leaf._segs = segs;
    return leaf;
  }

  // A cover board: a little bigger than the paper, and stiff
  function boardLeaf(front) {
    var leaf = el("sb__leaf sb__leaf--board");
    leaf.style.top = (-OVY * 100) + "%";
    leaf.style.height = (100 + 2 * OVY * 100) + "%";
    leaf.style.width = (50 + OVX * 100) + "%";
    var f = el("sb__face sb__face--front", leaf);
    var k = el("sb__face sb__face--back", leaf);
    // the board's thickness: outer, top and bottom edges
    el("sb__thick sb__thick--side", leaf);
    el("sb__thick sb__thick--top", leaf);
    el("sb__thick sb__thick--bottom", leaf);
    // the paper glued inside the cover sits against the spine
    var inner = front ? k : f;
    var inset = el("sb__inset", inner);
    inset.style.top = (OVY / (1 + 2 * OVY) * 100) + "%";
    inset.style.height = (1 / (1 + 2 * OVY) * 100) + "%";
    inset.style.width = (50 / (50 + OVX * 100) * 100) + "%";
    inset.style[front ? "right" : "left"] = "0";
    place(inset, (front ? "0%" : "100%") + " 0%", "200% 100%");
    inner.classList.add("sb__face--inside");
    (front ? f : k).classList.add(front ? "sb__face--cover" : "sb__face--backcover");
    leaf._inset = inset;
    leaf._f = f;
    leaf._k = k;
    return leaf;
  }

  /* ---------- Build a book ---------- */
  function open(b) {
    Object.keys(anims).forEach(function (i) { anims[i].dead = true; });
    anims = {};
    drag = null;
    book = b;
    base = dir(b);
    total = b.spreads.length + 1;          // number of leaves
    at = 0;
    loaded = {};
    angle = [];
    shelf.querySelectorAll(".sb__pick").forEach(function (p) {
      p.setAttribute("aria-pressed", p.getAttribute("data-id") === b.id ? "true" : "false");
    });

    bookEl.innerHTML = "";
    bookEl.style.setProperty("--ratio", b.ratio);
    bookEl.setAttribute("aria-label", b.title);
    edgeL = el("sb__edge sb__edge--l", bookEl);
    edgeR = el("sb__edge sb__edge--r", bookEl);

    leaves = [];
    for (var i = 0; i < total; i++) {
      var leaf = i === 0 ? boardLeaf(true) : i === total - 1 ? boardLeaf(false) : paperLeaf();
      if (i === total - 1) leaf._k.style.backgroundImage = url(base + (b.back || "back.webp"));
      if (leaf._segs) leaf.hidden = true;
      bookEl.appendChild(leaf);
      leaves.push(leaf);
      angle.push(0);
      pose(i, 0, 0, 0);
    }
    render();
  }

  // Which image goes on which side of a leaf
  function frontImage(i) { return i === 0 ? base + book.cover : base + book.spreads[i - 1].src; }
  function backImage(i) { return i === total - 1 ? null : base + book.spreads[i].src; }

  function paint(face, src) {
    face.style.backgroundImage = url(src);
    face.style.webkitMaskImage = url(src);
    face.style.maskImage = url(src);
  }
  function load(i) {
    if (i < 0 || i >= total || loaded[i]) return;
    loaded[i] = true;
    var l = leaves[i];
    if (i === 0) {
      l._f.style.backgroundImage = url(frontImage(0));
      paint(l._inset, backImage(0));
    } else if (i === total - 1) {
      paint(l._inset, frontImage(i));
    } else {
      var fr = frontImage(i), bk = backImage(i);
      l._segs.forEach(function (s) { paint(s.f, fr); paint(s.k, bk); });
    }
  }

  /* ---------- Posing a leaf: turn angle + paper bend ---------- */
  // a: -180..0, dirn: +1 turning forward (to the left), -1 back,
  // tw: -1 lifted by the top corner, +1 by the bottom corner, 0 the middle
  function pose(i, a, dirn, tw) {
    angle[i] = a;
    var l = leaves[i];
    var q = Math.min(1, Math.max(0, -a / 180));
    var lift = Math.sin(q * Math.PI);
    var twist = l._segs ? -(tw || 0) * TWIST * lift : 0;
    l.style.transform = "rotateY(" + a.toFixed(2) + "deg)" + (twist ? " skewY(" + twist.toFixed(2) + "deg)" : "");
    if (!l._segs) return;
    var bend = -dirn * BEND * lift;                 // outer edge leads the turn
    var abs = a;
    var n = STRIPS;
    l._segs.forEach(function (s, k) {
      var d = k === 0 ? 0 : (bend / (n - 1)) * (0.55 + 0.9 * (k - 1) / Math.max(1, n - 2));
      // the grabbed corner curls a little more toward the outer edge
      var sk = k === 0 ? 0 : twist * 0.35 * (k / (n - 1));
      s.el.style.transform = k === 0 ? "" : "rotateY(" + d.toFixed(2) + "deg)" + (sk ? " skewY(" + sk.toFixed(2) + "deg)" : "");
      abs += d;
      // light falls off as a strip turns away from the viewer
      var v = (Math.abs(Math.sin(abs * Math.PI / 180)) * 0.45).toFixed(3);
      s.f.style.setProperty("--shade", v);
      s.k.style.setProperty("--shade", v);
    });
  }

  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  function animate(i, to, dirn, ms, tw) {
    if (anims[i]) anims[i].dead = true;
    var from = angle[i];
    var job = { dead: false };
    anims[i] = job;
    var dur = Math.max(1, ms * Math.max(0.35, Math.abs(to - from) / 180));
    var t0 = performance.now();
    leaves[i].hidden = false;
    leaves[i].style.zIndex = total * 3;
    function frame(now) {
      if (job.dead || !alive) return;
      var t = Math.min(1, (now - t0) / dur);
      pose(i, from + (to - from) * ease(t), dirn, tw);
      if (t < 1) { requestAnimationFrame(frame); return; }
      if (anims[i] === job) delete anims[i];
      leaves[i].style.zIndex = "";
      show();
    }
    requestAnimationFrame(frame);
  }

  /* ---------- Draw the current state ---------- */
  function busy(i) { return !!anims[i] || (drag && drag.moved && drag.i === i); }
  function show() {
    for (var i = 0; i < total; i++) {
      var l = leaves[i];
      if (l._segs) l.hidden = !((i >= at - 2 && i <= at + 1) || busy(i));
      if (!busy(i)) l.style.zIndex = i < at ? i + 1 : total * 2 - i;
    }
    for (var j = at - 3; j <= at + 3; j++) load(j);
    load(0);
    load(total - 1);
  }

  function render() {
    show();
    bookEl.classList.toggle("is-closed-front", at === 0);
    bookEl.classList.toggle("is-closed-back", at === total);

    bookEl.style.setProperty("--t", Math.max(4, Math.round(bookEl.offsetWidth * 0.009)) + "px");

    // paper stacks get thinner/thicker as you read
    var max = Math.min(14, Math.round(bookEl.offsetWidth / 80));
    var left = at <= 0 || at >= total ? 0 : (at / total) * max + 1;
    var right = at <= 0 || at >= total ? 0 : ((total - at) / total) * max + 1;
    edgeL.style.setProperty("--thick", left.toFixed(1));
    edgeR.style.setProperty("--thick", right.toFixed(1));

    if (at === 0) countEl.textContent = "cover";
    else if (at === total) countEl.textContent = "back cover";
    else countEl.textContent = "spread " + at + " / " + (total - 1);
    prevBtn.disabled = at === 0;
    nextBtn.disabled = at === total;
    zoomBtn.disabled = at === total;
  }

  /* ---------- Turning ---------- */
  function turnTo(n, tw) {
    n = Math.max(0, Math.min(total, n));
    if (n === at) return;
    var fwd = n > at;
    var i = fwd ? at : at - 1;              // the leaf that moves
    at = n;
    animate(i, fwd ? -180 : 0, fwd ? 1 : -1, TURN_MS, tw || 0);
    render();
    if (at === total) document.dispatchEvent(new CustomEvent("jp:sketchbook-end"));
  }
  function next() { turnTo(at + 1); }
  function prev() { turnTo(at - 1); }

  prevBtn.addEventListener("click", prev);
  nextBtn.addEventListener("click", next);
  document.addEventListener("keydown", function (e) {
    if (e.target.closest && e.target.closest("input, textarea")) return;
    if (zoomEl) { if (e.key === "Escape") closeZoom(); return; }
    if (e.key === "ArrowRight") { next(); e.preventDefault(); }
    if (e.key === "ArrowLeft") { prev(); e.preventDefault(); }
  }, opts);

  /* ---------- Dragging a page (mouse, pen or finger) ---------- */
  bookEl.addEventListener("pointerdown", function (e) {
    if (e.button !== undefined && e.button !== 0) return;
    var r = bookEl.getBoundingClientRect();
    var spine = r.left + r.width / 2;
    var fwd = e.clientX >= spine;
    if (fwd && at >= total) return;
    if (!fwd && at <= 0) return;
    // where the page was grabbed: near the top or bottom corner lifts that corner first
    var gy = (e.clientY - r.top) / r.height;
    var tw = gy < 0.3 ? -(0.3 - gy) / 0.3 : gy > 0.7 ? (gy - 0.7) / 0.3 : 0;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, fwd: fwd, i: fwd ? at : at - 1, w: r.width, moved: false, angle: fwd ? 0 : -180, tw: Math.max(-1, Math.min(1, tw)) };
  });
  bookEl.addEventListener("pointermove", function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.x;
    if (!drag.moved) {
      if (Math.abs(dx) < 8) return;
      if (Math.abs(e.clientY - drag.y) > Math.abs(dx)) { drag = null; return; }  // scrolling
      drag.moved = true;
      try { bookEl.setPointerCapture(e.pointerId); } catch (err) {}
      bookEl.classList.add("is-dragging");
      if (anims[drag.i]) { anims[drag.i].dead = true; delete anims[drag.i]; }
      drag.angle = angle[drag.i];
      var l = leaves[drag.i];
      l.hidden = false;
      l.style.zIndex = total * 3;
      show();
    }
    var p = Math.max(0, Math.min(1, (drag.fwd ? -dx : dx) / (drag.w * 0.75)));
    drag.angle = drag.fwd ? -180 * p : -180 * (1 - p);
    pose(drag.i, drag.angle, drag.fwd ? 1 : -1, drag.tw);
  });
  function release(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var d = drag;
    drag = null;
    bookEl.classList.remove("is-dragging");
    if (!d.moved) {                       // a plain click: turn one page
      if (e.type === "pointerup") turnTo(at + (d.fwd ? 1 : -1), d.tw);
      return;
    }
    var turned = d.fwd ? d.angle < -50 : d.angle < -130;
    if (d.fwd && turned) turnTo(at + 1, d.tw);
    else if (!d.fwd && !turned) turnTo(at - 1, d.tw);
    else { animate(d.i, d.fwd ? 0 : -180, d.fwd ? -1 : 1, TURN_MS * 0.7, d.tw); render(); }
  }
  bookEl.addEventListener("pointerup", release);
  bookEl.addEventListener("pointercancel", release);

  /* ---------- Zoom: see the whole spread up close ---------- */
  var zoomEl = null;
  zoomBtn.addEventListener("click", function () {
    var src, label;
    if (at === 0) { src = base + book.cover; label = book.title + " // cover"; }
    else if (at === total) return;
    else { src = base + book.spreads[at - 1].src; label = book.title + " // spread " + at; }
    zoomEl = document.createElement("div");
    zoomEl.className = "sb-zoom";
    zoomEl.innerHTML = '<img alt=""><p class="status"></p>';
    zoomEl.querySelector("img").src = src;
    zoomEl.querySelector("img").alt = label;
    zoomEl.querySelector("p").textContent = label + " // click to close";
    zoomEl.addEventListener("click", closeZoom);
    document.body.appendChild(zoomEl);
    requestAnimationFrame(function () { if (zoomEl) zoomEl.classList.add("is-in"); });
  });
  function closeZoom() {
    if (!zoomEl) return;
    var z = zoomEl;
    zoomEl = null;
    z.classList.remove("is-in");
    setTimeout(function () { z.remove(); }, 260);
  }

  window.addEventListener("resize", function () { if (leaves) render(); }, opts);

  /* ---------- Start ---------- */
  var want = location.hash.replace("#", "");
  var first = BOOKS.filter(function (b) { return b.id === want; })[0] || BOOKS[0];
  open(first);
})();
