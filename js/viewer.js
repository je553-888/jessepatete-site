/* ==========================================================
   Work viewer: thumbnail grid + file viewer panel.
   Each category page sets <body data-category="photo"> and loads
   data/<category>.js, which fills window.WORKS[category].
   ========================================================== */
(function () {
  "use strict";

  var category = document.body.getAttribute("data-category");
  var medium = document.body.getAttribute("data-medium") || "";
  var works = (window.WORKS && window.WORKS[category]) || [];

  // Images are stored by id; build their addresses here
  var CDN = "https://cdn.myportfolio.com/2396f841-79c6-4914-bd8d-cb8db7f81864/";
  function thumbUrl(v) { return v.thumb || (CDN + v.id + "_rw_600." + v.ext + "?h=" + v.th); }
  function fullUrl(v) { return v.full || (CDN + v.id + "_rw_" + v.fs + "." + v.ext + "?h=" + v.fh); }

  var grid = document.querySelector("[data-grid]");
  var panel = document.querySelector("[data-panel]");
  if (!grid || !panel || !works.length) return;

  var el = {
    img: panel.querySelector("[data-img]"),
    empty: panel.querySelector("[data-empty]"),
    info: panel.querySelector("[data-info]"),
    title: panel.querySelector("[data-title]"),
    size: panel.querySelector("[data-size]"),
    year: panel.querySelector("[data-year]"),
    medium: panel.querySelector("[data-medium-out]"),
    viewsRow: panel.querySelector("[data-views-row]"),
    viewsOut: panel.querySelector("[data-views]"),
    prev: panel.querySelector("[data-prev]"),
    next: panel.querySelector("[data-next]"),
    open: panel.querySelector("[data-open]")
  };

  var current = -1;
  var view = 0;
  var buttons = [];

  // Build the thumbnail grid
  works.forEach(function (work, i) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "cell";
    b.setAttribute("aria-label", work.title + (work.year ? ", " + work.year : ""));
    var img = document.createElement("img");
    img.src = thumbUrl(work.views[0]);
    img.alt = "";
    img.loading = "lazy";
    b.appendChild(img);
    if (work.views.length > 1) {
      var badge = document.createElement("span");
      badge.className = "cell__badge";
      badge.textContent = "×" + work.views.length;
      b.appendChild(badge);
    }
    b.addEventListener("click", function () { select(i, 0, true); });
    grid.appendChild(b);
    buttons.push(b);
  });

  function select(i, v, fromClick) {
    current = i;
    view = v || 0;
    var work = works[i];
    var shot = work.views[view];

    buttons.forEach(function (b, n) { b.setAttribute("aria-pressed", n === i ? "true" : "false"); });

    el.empty.hidden = true;
    el.info.hidden = false;
    el.img.hidden = false;
    el.img.src = fullUrl(shot);
    el.img.width = shot.w;
    el.img.height = shot.h;
    el.img.alt = work.title + (work.views.length > 1 ? ", view " + (view + 1) : "");
    el.open.href = fullUrl(shot);

    el.title.textContent = work.title;
    el.size.textContent = work.size ? work.size + " in" : "—";
    el.year.textContent = work.year || "—";
    el.medium.textContent = work.medium || medium || "—";

    var many = work.views.length > 1;
    el.viewsRow.hidden = !many;
    el.viewsOut.textContent = (view + 1) + " / " + work.views.length;

    // On phones the panel sits above the grid; bring it into view
    if (fromClick && window.matchMedia("(max-width: 900px)").matches) {
      panel.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
    }
  }

  function step(dir) {
    if (current < 0) return;
    var n = works[current].views.length;
    select(current, (view + dir + n) % n);
  }

  function prefersReducedMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  el.prev.addEventListener("click", function () { step(-1); });
  el.next.addEventListener("click", function () { step(1); });

  // Arrow keys: left/right change view, up/down change piece
  document.addEventListener("keydown", function (e) {
    if (current < 0) return;
    if (e.key === "ArrowRight") { step(1); }
    else if (e.key === "ArrowLeft") { step(-1); }
    else if (e.key === "ArrowDown") { select((current + 1) % works.length, 0); buttons[current].focus(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { select((current - 1 + works.length) % works.length, 0); buttons[current].focus(); e.preventDefault(); }
  });

  // Status counter
  var count = document.querySelector("[data-count]");
  if (count) {
    var files = works.reduce(function (s, w) { return s + w.views.length; }, 0);
    count.textContent = works.length + " pieces // " + files + " files";
  }
})();
