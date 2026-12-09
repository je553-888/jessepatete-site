/* ==========================================================
   Sketchbooks: a 3D book you can flip through.
   Data: data/sketchbooks.js (window.SKETCHBOOKS)

   How the pages are laid out
   - Each photo is a spread (two facing pages).
   - The book is a stack of leaves (sheets). Leaf 0's front is the
     cover. Every leaf's back shows the LEFT half of the next spread,
     and the next leaf's front shows its RIGHT half.
   - The last leaf's back is the back cover.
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
  document.addEventListener("jp:leave", function () { if (ac) ac.abort(); closeZoom(); }, { once: true });

  var shelf = root.querySelector("[data-shelf]");
  var bookEl = root.querySelector("[data-book]");
  var countEl = root.querySelector("[data-count]");
  var prevBtn = root.querySelector("[data-prev]");
  var nextBtn = root.querySelector("[data-next]");
  var zoomBtn = root.querySelector("[data-zoom]");

  var book, base, leaves, edgeL, edgeR, at, total;
  var moving = {};            // leaves still mid-turn stay visible
  var loaded = {};

  function dir(b) { return "/images/sketchbooks/" + b.id + "/"; }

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

  /* ---------- Build a book ---------- */
  function open(b) {
    book = b;
    base = dir(b);
    total = b.spreads.length + 1;          // number of leaves
    at = 0;
    moving = {};
    loaded = {};
    shelf.querySelectorAll(".sb__pick").forEach(function (p) {
      p.setAttribute("aria-pressed", p.getAttribute("data-id") === b.id ? "true" : "false");
    });

    bookEl.innerHTML = "";
    bookEl.style.setProperty("--ratio", b.ratio);
    bookEl.setAttribute("aria-label", b.title);

    edgeL = document.createElement("div");
    edgeL.className = "sb__edge sb__edge--l";
    edgeR = document.createElement("div");
    edgeR.className = "sb__edge sb__edge--r";
    bookEl.appendChild(edgeL);
    bookEl.appendChild(edgeR);

    leaves = [];
    for (var i = 0; i < total; i++) {
      var leaf = document.createElement("div");
      leaf.className = "sb__leaf";
      leaf.hidden = true;
      var f = document.createElement("div");
      var k = document.createElement("div");
      f.className = "sb__face sb__face--front" + (i === 0 ? " sb__face--cover" : "");
      k.className = "sb__face sb__face--back" + (i === total - 1 ? " sb__face--backcover" : "");
      if (i === total - 1) k.style.backgroundColor = b.back || "#151515";
      leaf.appendChild(f);
      leaf.appendChild(k);
      leaf.addEventListener("transitionend", done(i));
      bookEl.appendChild(leaf);
      leaves.push(leaf);
    }
    render();
  }

  function done(i) {
    return function (e) {
      if (e.propertyName !== "transform") return;
      delete moving[i];
      leaves[i].style.zIndex = "";
      show();
    };
  }

  // Which image goes on a face
  function frontImage(i) { return i === 0 ? base + book.cover : base + book.spreads[i - 1].src; }
  function backImage(i) { return i === total - 1 ? null : base + book.spreads[i].src; }

  function load(i) {
    if (i < 0 || i >= total || loaded[i]) return;
    loaded[i] = true;
    var faces = leaves[i].children;
    faces[0].style.backgroundImage = "url(" + frontImage(i) + ")";
    var b = backImage(i);
    if (b) faces[1].style.backgroundImage = "url(" + b + ")";
  }

  /* ---------- Draw the current state ---------- */
  function show() {
    for (var i = 0; i < total; i++) {
      var near = i >= at - 2 && i <= at + 1;
      leaves[i].hidden = !(near || moving[i]);
      if (!moving[i]) leaves[i].style.zIndex = i < at ? i + 1 : total * 2 - i;
    }
    for (var j = at - 3; j <= at + 3; j++) load(j);
  }

  function render() {
    for (var i = 0; i < total; i++) leaves[i].classList.toggle("is-turned", i < at);
    show();
    bookEl.classList.toggle("is-closed-front", at === 0);
    bookEl.classList.toggle("is-closed-back", at === total);

    // paper stacks get thinner/thicker as you read
    var max = Math.min(14, Math.round(bookEl.offsetWidth / 80));
    var inside = Math.max(0, total - 1);
    var left = at <= 0 || at >= total ? 0 : (at / total) * max + 1;
    var right = at <= 0 || at >= total ? 0 : ((total - at) / total) * max + 1;
    edgeL.style.setProperty("--thick", left.toFixed(1));
    edgeR.style.setProperty("--thick", right.toFixed(1));

    if (at === 0) countEl.textContent = "cover";
    else if (at === total) countEl.textContent = "back cover";
    else countEl.textContent = "spread " + at + " / " + inside;
    prevBtn.disabled = at === 0;
    nextBtn.disabled = at === total;
    zoomBtn.disabled = at === total;
  }

  /* ---------- Turning ---------- */
  function turnTo(n) {
    n = Math.max(0, Math.min(total, n));
    if (n === at) return;
    var step = n > at ? 1 : -1;
    var i = step > 0 ? at : at - 1;              // the leaf that moves
    moving[i] = true;
    leaves[i].hidden = false;
    leaves[i].style.zIndex = total * 3;
    at = n;
    if (window.JPSound && window.JPSound.flip) window.JPSound.flip();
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
  var drag = null;
  bookEl.addEventListener("pointerdown", function (e) {
    if (e.button !== undefined && e.button !== 0) return;
    var r = bookEl.getBoundingClientRect();
    var spine = r.left + r.width / 2;
    var fwd = e.clientX >= spine;
    if (fwd && at >= total) return;
    if (!fwd && at <= 0) return;
    var i = fwd ? at : at - 1;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, fwd: fwd, i: i, w: r.width, moved: false, angle: fwd ? 0 : -180 };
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
      var l = leaves[drag.i];
      l.hidden = false;
      l.style.transition = "none";
      l.style.zIndex = total * 3;
      moving[drag.i] = true;
      show();
    }
    var p = Math.max(0, Math.min(1, (drag.fwd ? -dx : dx) / (drag.w * 0.75)));
    drag.angle = drag.fwd ? -180 * p : -180 * (1 - p);
    setAngle(leaves[drag.i], drag.angle);
  });
  function setAngle(leaf, a) {
    leaf.style.transform = "rotateY(" + a + "deg)";
    var shade = Math.sin((-a / 180) * Math.PI) * 0.9;
    leaf.children[0].style.setProperty("--shade", shade.toFixed(2));
    leaf.children[1].style.setProperty("--shade", shade.toFixed(2));
  }
  function release(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var d = drag;
    drag = null;
    bookEl.classList.remove("is-dragging");
    if (!d.moved) {                       // a plain click: turn one page
      if (e.type === "pointerup") (d.fwd ? next : prev)();
      return;
    }
    var l = leaves[d.i];
    l.style.transition = "";
    l.style.transform = "";
    l.children[0].style.removeProperty("--shade");
    l.children[1].style.removeProperty("--shade");
    var turned = d.angle < -90 || (d.fwd ? d.angle < -40 : d.angle < -140);
    if (d.fwd && turned) turnTo(at + 1);
    else if (!d.fwd && !turned) turnTo(at - 1);
    else render();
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
