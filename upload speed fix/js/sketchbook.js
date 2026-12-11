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
   - A book marked pad: true (Volume 03) is a top-bound spiral pad
     instead: single landscape pages that flip up over the spiral.
     Each page's back shows the drawing faintly, as if through paper.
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

  // Speed notes: a page at rest is one flat picture per side. Only a page
  // that is moving is cut into bending strips, and pictures far from the
  // open page are let go, so phones don't run out of memory.
  var COARSE = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  var STRIPS = COARSE ? 5 : 7;   // strips per moving page (more = smoother bend)
  var KEEP = 4;                  // pages each side of the open one that keep their pictures
  var BEND = 62;           // how far (degrees) the outer edge leads while turning
  var OVY = 0.045;         // cover boards stick out past the paper: top/bottom (share of book height)
  var OVX = 0.03;          //   ...and at the outer edge (share of book width)
  var TWIST = 0;           // (no twist: corners peel with the fold below)
  var SLOW = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var TURN_MS = SLOW ? 1 : 950;

  var shelf = root.querySelector("[data-shelf]");
  var bookEl = root.querySelector("[data-book]");
  var stage = root.querySelector("[data-stage]");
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
    small.textContent = (b.pad ? b.spreads.length : b.spreads.length * 2) + " pages";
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
    face.style.backgroundPosition = pos;
    face.style.backgroundSize = size;
  }

  // A paper page at rest: one flat picture on each side
  function paperLeaf() {
    var leaf = el("sb__leaf sb__leaf--paper");
    leaf._kind = "paper";
    leaf._flatF = el("sb__face sb__face--front sb__flat", leaf);
    leaf._flatK = el("sb__face sb__face--back sb__flat", leaf);
    place(leaf._flatF, "100% 0%", "200% 100%");
    place(leaf._flatK, "0% 0%", "200% 100%");
    return leaf;
  }
  // While it moves: a chain of strips, each hinged on the one before
  function buildStrips(leaf) {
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
      if (leaf._srcF) f.style.backgroundImage = url(leaf._srcF);
      if (leaf._srcK) k.style.backgroundImage = url(leaf._srcK);
      segs.push({ el: s, f: f, k: k, v: -1 });
      parent = s;
    }
    return segs;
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

  // A pad page at rest: the drawing on the front, plain paper (with the
  // drawing faintly showing through) on the back
  function padLeaf() {
    var leaf = el("sb__leaf sb__leaf--paper sb__leaf--pad");
    leaf._kind = "pad";
    leaf._flatF = el("sb__face sb__face--front sb__flat", leaf);
    leaf._flatK = el("sb__face sb__face--back sb__face--paperback sb__flat sb__fade", leaf);
    leaf._flatT = el("sb__thru", leaf._flatK);
    place(leaf._flatF, "0% 0%", "100% 100%");
    place(leaf._flatT, "0% 0%", "100% 100%");
    return leaf;
  }
  // While it moves: horizontal strips hinged at the spiral
  function buildPadStrips(leaf) {
    var parent = leaf, segs = [], n = STRIPS;
    for (var i = 0; i < n; i++) {
      var s = el("sb__seg sb__seg--pad" + (i ? " sb__seg--next" : ""), parent);
      if (!i) s.style.height = (100 / n) + "%";
      var f = el("sb__face sb__face--front", s);
      var k = el("sb__face sb__face--back sb__face--paperback", s);
      var thru = el("sb__thru", k);              // the drawing showing through the paper
      var pos = "0% " + (i / (n - 1) * 100) + "%", size = "100% " + (n * 100) + "%";
      place(f, pos, size);
      place(thru, pos, size);
      if (leaf._srcF) { f.style.backgroundImage = url(leaf._srcF); thru.style.backgroundImage = url(leaf._srcF); }
      segs.push({ el: s, f: f, k: k, v: -1 });
      parent = s;
    }
    return segs;
  }
  function bend(i) {                             // cut a page into strips so it can bend
    var l = leaves[i];
    if (!l._kind || l._segs) return;
    l._segs = l._kind === "pad" ? buildPadStrips(l) : buildStrips(l);
    l.classList.add("is-bending");
  }
  function flatten(i) {                          // back to one flat picture per side
    var l = leaves[i];
    if (!l || !l._segs) return;
    l._segs[0].el.remove();
    l._segs = null;
    l.classList.remove("is-bending");
  }

  // The pad's cover: stiff, the book's texture inside
  function padCover() {
    var leaf = el("sb__leaf sb__leaf--pad sb__leaf--padcover");
    leaf._f = el("sb__face sb__face--front sb__face--cover", leaf);
    leaf._k = el("sb__face sb__face--back sb__face--inside", leaf);
    return leaf;
  }
  // The spiral wire along the top
  function spiral() {
    var sp = el("sb__spiral", bookEl);
    var n = Math.max(12, Math.round(bookEl.offsetWidth / 24));
    for (var i = 0; i < n; i++) {
      var ring = el("sb__ring", sp);
      ring.style.left = ((i + 0.5) / n * 100) + "%";
    }
  }

  /* ---------- Build a book ---------- */
  function open(b) {
    Object.keys(anims).forEach(function (i) { anims[i].dead = true; });
    anims = {};
    drag = null;
    if (fold) { fold.wrap.remove(); fold = null; }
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
    root.classList.toggle("sb--pad", !!b.pad);
    bookEl.classList.toggle("sb__book--pad", !!b.pad);
    edgeL = el("sb__edge sb__edge--l", bookEl);
    edgeR = el("sb__edge sb__edge--r", bookEl);

    leaves = [];
    if (b.pad) {
      var backing = el("sb__backing", bookEl);           // the cardboard at the back of the pad
      backing.style.backgroundImage = url(base + (b.back || "back.webp"));
      for (var p = 0; p < total; p++) {
        var pl = p === 0 ? padCover() : padLeaf();
        if (p === 0) pl._k.style.backgroundImage = url(base + (b.back || "back.webp"));
        if (pl._kind) pl.hidden = true;
        bookEl.appendChild(pl);
        leaves.push(pl);
        angle.push(0);
        pose(p, 0, 0, 0);
      }
      spiral();
      render();
      return;
    }
    for (var i = 0; i < total; i++) {
      var leaf = i === 0 ? boardLeaf(true) : i === total - 1 ? boardLeaf(false) : paperLeaf();
      // the boards use the book's own cover texture, inside and out
      if (i === 0) leaf._k.style.backgroundImage = url(base + (b.back || "back.webp"));
      if (i === total - 1) {
        leaf._k.style.backgroundImage = url(base + (b.back || "back.webp"));
        leaf._f.style.backgroundImage = url(base + (b.back || "back.webp"));
      }
      if (leaf._kind) leaf.hidden = true;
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
    face.style.backgroundImage = src ? url(src) : "";
  }
  function load(i) {
    if (i < 0 || i >= total || loaded[i]) return;
    loaded[i] = true;
    var l = leaves[i];
    if (book.pad) {
      if (i === 0) { l._f.style.backgroundImage = url(frontImage(0)); return; }
      l._srcF = frontImage(i);
      paint(l._flatF, l._srcF);
      paint(l._flatT, l._srcF);
      return;
    }
    if (i === 0) {
      l._f.style.backgroundImage = url(frontImage(0));
      paint(l._inset, backImage(0));
    } else if (i === total - 1) {
      paint(l._inset, frontImage(i));
    } else {
      l._srcF = frontImage(i);
      l._srcK = backImage(i);
      paint(l._flatF, l._srcF);
      paint(l._flatK, l._srcK);
    }
  }

  function unload(i) {                          // let go of pictures far from the open page
    if (!loaded[i]) return;
    var l = leaves[i];
    if (!l._kind) return;                       // covers stay
    delete loaded[i];
    l._srcF = l._srcK = null;
    paint(l._flatF, null);
    paint(l._flatK, null);
    if (l._flatT) paint(l._flatT, null);
  }

  /* ---------- Posing a leaf: turn angle + paper bend ---------- */
  // a: -180..0, dirn: +1 turning forward (to the left), -1 back,
  // tw: -1 lifted by the top corner, +1 by the bottom corner, 0 the middle
  function pose(i, a, dirn, tw) {
    angle[i] = a;
    var l = leaves[i];
    var q = Math.min(1, Math.max(0, -a / 180));
    var lift = Math.sin(q * Math.PI);
    var twist = l._segs && !(book && book.pad) ? -(tw || 0) * TWIST * lift : 0;
    var padMode = book && book.pad;
    l.style.transform = padMode ? "rotateX(" + (-a).toFixed(2) + "deg)"
      : "rotateY(" + a.toFixed(2) + "deg)" + (twist ? " skewY(" + twist.toFixed(2) + "deg)" : "");
    if (!l._segs) return;
    var bend = -dirn * BEND * lift;                 // outer edge leads the turn
    var abs = a;
    var n = STRIPS;
    l._segs.forEach(function (s, k) {
      var d = k === 0 ? 0 : (bend / (n - 1)) * (0.55 + 0.9 * (k - 1) / Math.max(1, n - 2));
      // the grabbed corner curls a little more toward the outer edge
      var sk = k === 0 ? 0 : twist * 0.35 * (k / (n - 1));
      s.el.style.transform = k === 0 ? "" : padMode ? "rotateX(" + (-d).toFixed(2) + "deg)"
        : "rotateY(" + d.toFixed(2) + "deg)" + (sk ? " skewY(" + sk.toFixed(2) + "deg)" : "");
      abs += d;
      // light falls off as a strip turns away from the viewer
      var v = Math.round(Math.abs(Math.sin(abs * Math.PI / 180)) * 0.4 * 50) / 50;
      if (v !== s.v) {
        s.v = v;
        s.f.style.filter = s.k.style.filter = v ? "brightness(" + (1 - v).toFixed(2) + ")" : "";
      }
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
    bend(i);
    function frame(now) {
      if (job.dead || !alive) return;
      var t = Math.min(1, (now - t0) / dur);
      pose(i, from + (to - from) * ease(t), dirn, tw);
      if (t < 1) { requestAnimationFrame(frame); return; }
      if (anims[i] === job) delete anims[i];
      flatten(i);
      pose(i, to, 0, 0);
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
      if (l._kind) l.hidden = !((i >= at - 2 && i <= at + 1) || busy(i));
      if (!busy(i)) l.style.zIndex = i < at ? i + 1 : total * 2 - i;
      if ((i < at - KEEP || i > at + KEEP) && !busy(i)) unload(i);
    }
    for (var j = at - 3; j <= at + 3; j++) load(j);
    load(0);
    if (!book.pad) load(total - 1);
  }

  function render() {
    show();
    bookEl.classList.toggle("is-closed-front", !book.pad && at === 0);
    bookEl.classList.toggle("is-closed-back", !book.pad && at === total);
    // the pad needs room above it for the pages flipped over the spiral
    stage.style.paddingTop = book.pad ? Math.round(bookEl.offsetHeight * 0.34) + "px" : "";

    bookEl.style.setProperty("--t", Math.max(4, Math.round(bookEl.offsetWidth * 0.009)) + "px");

    // paper stacks get thinner/thicker as you read
    var max = Math.min(14, Math.round(bookEl.offsetWidth / 80));
    var left = book.pad || at <= 0 || at >= total ? 0 : (at / total) * max + 1;
    var right = book.pad || at <= 0 || at >= total ? 0 : ((total - at) / total) * max + 1;
    edgeL.style.setProperty("--thick", left.toFixed(1));
    edgeR.style.setProperty("--thick", right.toFixed(1));

    if (at === 0) countEl.textContent = "cover";
    else if (at === total) countEl.textContent = book.pad ? "the end" : "back cover";
    else countEl.textContent = (book.pad ? "page " : "spread ") + at + " / " + (total - 1);
    prevBtn.disabled = at === 0;
    nextBtn.disabled = at === total;
    zoomBtn.disabled = at === total;
  }

  /* ---------- Turning ---------- */
  function turnTo(n, tw) {
    if (fold) return;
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

  /* ---------- Dragging a page (mouse, pen or finger) ----------
     Grab the middle of a page edge and the whole sheet bends over.
     Grab near a top or bottom corner and only that corner peels up:
     the page folds along a line, the folded flap shows the other
     side of the sheet, and the page underneath shows through.
     The fold math works in "outward" coordinates: x runs from the
     spine to the page's outer edge, y from the top, in pixels. */
  var CORNER = 0.27;       // top/bottom share of the page height that grabs a corner
  var fold = null;         // the flap while a corner is peeled

  function toLocal(e, f) {
    var r = bookEl.getBoundingClientRect();
    var spine = r.left + r.width / 2;
    return { x: f.fwd ? e.clientX - spine : spine - e.clientX, y: e.clientY - r.top };
  }

  function startFold(d) {
    var W = bookEl.offsetWidth / 2, H = bookEl.offsetHeight;
    var i = d.i, l = leaves[i];
    var wrap = el("sb__fold", bookEl);
    if (!d.fwd) wrap.classList.add("sb__fold--back");
    wrap.style.zIndex = total * 4;
    // a flat stand-in for the sheet while it folds (the 3D sheet hides meanwhile)
    var page = el("sb__flap sb__flap--page", wrap);
    page.style.width = W + "px";
    page.style.height = H + "px";
    paint(page, d.fwd ? frontImage(i) : backImage(i));
    place(page, (d.fwd ? "100%" : "0%") + " 0%", "200% 100%");
    if (!d.fwd) page.style.transform = "scaleX(-1)";
    page.style.transformOrigin = "center";
    var flap = el("sb__flap", wrap);
    flap.style.width = W + "px";
    flap.style.height = H + "px";
    // the flap shows the other side of the sheet
    var src = d.fwd ? backImage(i) : frontImage(i);
    paint(flap, src);
    place(flap, (d.fwd ? "0%" : "100%") + " 0%", "200% 100%");
    var shade = el("sb__flap-shade", flap);
    fold = { wrap: wrap, flap: flap, page: page, shade: shade, W: W, H: H, i: i, fwd: d.fwd,
             C: { x: W, y: d.corner > 0 ? H : 0 }, P: null };
    l.hidden = false;
    l.style.visibility = "hidden";
    show();
  }

  // clip a polygon to the side of a line where f(q) <= 0
  function clipPoly(pts, f) {
    var out = [];
    for (var k = 0; k < pts.length; k++) {
      var a = pts[k], b = pts[(k + 1) % pts.length];
      var fa = f(a), fb = f(b);
      if (fa <= 0) out.push(a);
      if ((fa <= 0) !== (fb <= 0)) {
        var t = fa / (fa - fb);
        out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      }
    }
    return out;
  }
  function poly(pts) { return "polygon(" + pts.map(function (q) { return q.x.toFixed(1) + "px " + q.y.toFixed(1) + "px"; }).join(",") + ")"; }

  function setFold(P) {
    var f = fold, W = f.W, H = f.H, C = f.C;
    // the spine edge can't tear: keep the corner within reach of the spine
    var near = { x: 0, y: C.y }, far = { x: 0, y: H - C.y };
    function reach(o, r) {
      var dx = P.x - o.x, dy = P.y - o.y, d = Math.sqrt(dx * dx + dy * dy);
      if (d > r) P = { x: o.x + dx / d * r, y: o.y + dy / d * r };
    }
    reach(near, W);
    reach(far, Math.sqrt(W * W + H * H));
    f.P = P;
    var l = leaves[f.i];
    var nx = C.x - P.x, ny = C.y - P.y, len = Math.sqrt(nx * nx + ny * ny);
    if (len < 0.5) { f.page.style.clipPath = f.page.style.webkitClipPath = ""; f.flap.style.visibility = "hidden"; return; }
    f.flap.style.visibility = "";
    nx /= len; ny /= len;
    var F = { x: (C.x + P.x) / 2, y: (C.y + P.y) / 2 };
    function side(q) { return (q.x - F.x) * nx + (q.y - F.y) * ny; }
    var rect = [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H }, { x: 0, y: H }];
    // what's left of the page stays put
    var keep = clipPoly(rect, side);
    if (!f.fwd) keep = keep.map(function (q) { return { x: W - q.x, y: q.y }; });   // the stand-in is mirrored
    f.page.style.clipPath = f.page.style.webkitClipPath = poly(keep);
    // the folded-over part: reflect across the fold line
    var cut = clipPoly(rect, function (q) { return -side(q); });
    var dx = -ny, dy = nx;                    // along the fold line
    var R00 = 2 * dx * dx - 1, R01 = 2 * dx * dy, R10 = R01, R11 = 2 * dy * dy - 1;
    var A00, A01, A10, A11, tx, ty, tex;
    if (f.fwd) {
      // back of the sheet: its picture runs from the outer edge (u=0) to the spine
      A00 = -R00; A01 = R01; A10 = -R10; A11 = R11;
      var qx = W - F.x, qy = -F.y;
      tx = F.x + R00 * qx + R01 * qy; ty = F.y + R10 * qx + R11 * qy;
      tex = cut.map(function (q) { return { x: W - q.x, y: q.y }; });
    } else {
      A00 = R00; A01 = R01; A10 = R10; A11 = R11;
      tx = F.x - (R00 * F.x + R01 * F.y); ty = F.y - (R10 * F.x + R11 * F.y);
      tex = cut;
    }
    f.flap.style.transform = "matrix(" + [A00, A10, A01, A11, tx, ty].map(function (v) { return v.toFixed(4); }).join(",") + ")";
    f.flap.style.clipPath = f.flap.style.webkitClipPath = poly(tex);
    // a soft shadow inside the flap along the fold
    var fold2 = { x: f.fwd ? W - F.x : F.x, y: F.y };
    var ang = Math.atan2(f.fwd ? ny : ny, f.fwd ? -nx : nx) * 180 / Math.PI + 90;
    f.shade.style.background = "linear-gradient(" + ang.toFixed(1) + "deg, rgba(0,0,0,0.22), rgba(0,0,0,0) 35%)";
    f.shade.style.transformOrigin = fold2.x + "px " + fold2.y + "px";
  }

  function endFold(turn) {
    var f = fold;
    if (!f) return;
    var from = f.P || f.C;
    var to = turn ? { x: -f.W, y: f.C.y } : f.C;
    var t0 = performance.now(), dur = SLOW ? 1 : 420;
    function frame(now) {
      if (!alive || fold !== f) return;
      var t = Math.min(1, (now - t0) / dur), k = 1 - Math.pow(1 - t, 3);
      setFold({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k });
      if (t < 1) { requestAnimationFrame(frame); return; }
      var l = leaves[f.i];
      l.style.visibility = "";
      f.wrap.remove();
      fold = null;
      if (turn) {
        at = f.fwd ? f.i + 1 : f.i;
        pose(f.i, f.fwd ? -180 : 0, 0, 0);
        l.style.zIndex = "";
        render();
        if (at === total) document.dispatchEvent(new CustomEvent("jp:sketchbook-end"));
      } else {
        l.style.zIndex = "";
        show();
      }
    }
    requestAnimationFrame(frame);
  }

  bookEl.addEventListener("pointerdown", function (e) {
    if (e.button !== undefined && e.button !== 0) return;
    if (fold) return;
    var r = bookEl.getBoundingClientRect();
    var spine = r.left + r.width / 2;
    // on the pad, pages below the spiral turn forward, the ones flipped above it turn back
    var fwd = book.pad ? e.clientY >= r.top : e.clientX >= spine;
    if (fwd && at >= total) return;
    if (!fwd && at <= 0) return;
    var i = fwd ? at : at - 1;
    var gy = (e.clientY - r.top) / r.height;
    var corner = gy < CORNER ? -1 : gy > 1 - CORNER ? 1 : 0;
    if (leaves[i]._kind !== "paper") corner = 0;   // cover boards and the pad don't fold
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, fwd: fwd, i: i, w: r.width, moved: false, angle: fwd ? 0 : -180, corner: corner };
  });
  bookEl.addEventListener("pointermove", function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (!drag.corner && !book.pad && Math.abs(dy) > Math.abs(dx)) { drag = null; return; }  // scrolling
      if (book.pad && Math.abs(dx) > Math.abs(dy)) { drag = null; return; }
      drag.moved = true;
      try { bookEl.setPointerCapture(e.pointerId); } catch (err) {}
      bookEl.classList.add("is-dragging");
      if (anims[drag.i]) { anims[drag.i].dead = true; delete anims[drag.i]; }
      if (drag.corner) startFold(drag);
      else {
        drag.angle = angle[drag.i];
        var l = leaves[drag.i];
        l.hidden = false;
        l.style.zIndex = total * 3;
        load(drag.i);
        bend(drag.i);
        show();
      }
    }
    if (drag.corner && fold) {
      // the corner sits a little inside from where the page was grabbed
      var p0 = toLocal({ clientX: drag.x, clientY: drag.y }, drag), p = toLocal(e, drag);
      setFold({ x: fold.C.x + (p.x - p0.x), y: fold.C.y + (p.y - p0.y) });
      return;
    }
    var q = book.pad
      ? Math.max(0, Math.min(1, (drag.fwd ? -dy : dy) / (bookEl.offsetHeight * 1.1)))
      : Math.max(0, Math.min(1, (drag.fwd ? -dx : dx) / (drag.w * 0.75)));
    drag.angle = drag.fwd ? -180 * q : -180 * (1 - q);
    pose(drag.i, drag.angle, drag.fwd ? 1 : -1, 0);
  });
  function release(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var d = drag;
    drag = null;
    bookEl.classList.remove("is-dragging");
    if (!d.moved) {                       // a plain click: turn one page
      if (e.type === "pointerup") turnTo(at + (d.fwd ? 1 : -1));
      return;
    }
    if (d.corner && fold) {
      // past the middle of the page: finish the turn
      var P = fold.P || fold.C;
      endFold(e.type === "pointerup" && P.x < fold.W * 0.45);
      return;
    }
    var turned = d.fwd ? d.angle < -50 : d.angle < -130;
    if (d.fwd && turned) turnTo(at + 1);
    else if (!d.fwd && !turned) turnTo(at - 1);
    else { animate(d.i, d.fwd ? 0 : -180, d.fwd ? -1 : 1, TURN_MS * 0.7, 0); render(); }
  }
  bookEl.addEventListener("pointerup", release);
  bookEl.addEventListener("pointercancel", release);

  /* ---------- Zoom: see the whole spread up close ---------- */
  var zoomEl = null;
  zoomBtn.addEventListener("click", function () {
    var src, label;
    if (at === 0) { src = base + book.cover; label = book.title + " // cover"; }
    else if (at === total) return;
    else { src = base + book.spreads[at - 1].src; label = book.title + (book.pad ? " // page " : " // spread ") + at; }
    var up = at > 0 && book.spreads[at - 1] ? book.spreads[at - 1].up || 0 : 0;
    zoomEl = document.createElement("div");
    zoomEl.className = "sb-zoom";
    zoomEl.innerHTML = '<img alt=""><p class="status"></p>';
    zoomEl.querySelector("img").src = src;
    if (up) {                                   // drawings made with the pad turned sideways show upright here
      var zi = zoomEl.querySelector("img");
      zi.style.transform = "rotate(" + up + "deg)";
      zi.style.maxWidth = "calc(100vh - 80px)";
      zi.style.maxHeight = "calc(100vw - 32px)";
    }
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
