/* ==========================================================
   Work viewer: thumbnail grid + file viewer panel.
   Each category page sets <body data-category="photo"> and loads
   data/<category>.js, which fills window.WORKS[category].
   Prints (photo, relief, serigraph, intaglio) show as a 3D sheet of
   paper you can drag or click to flip; the back shows the details.
   ========================================================== */
(function () {
  "use strict";

  // Shared hover tilt + shine
  (function loadFx() {
    var l = document.querySelector('link[href*="css/fx.css"]');
    if (!l) {
      l = document.createElement("link");
      l.rel = "stylesheet"; l.href = "css/fx.css?v=1";
      document.head.appendChild(l);
    }
    l.setAttribute("data-keep", "");            // shared by several pages
    if (!window.__jpFx) {
      var s = document.createElement("script");
      s.src = "js/fx.js?v=2"; s.defer = true;
      document.body.appendChild(s);
    }
  })();

  // Listeners on the window/document are removed when the visitor
  // moves to another page (js/nav.js swaps pages without reloading)
  var ac = window.AbortController ? new AbortController() : null;
  var opts = ac ? { signal: ac.signal } : false;
  document.addEventListener("jp:leave", function () { if (ac) ac.abort(); }, { once: true });

  // Print studio: how each kind of print is "printed" when it opens
  var STUDIO = { relief: "brayer", serigraph: "squeegee", intaglio: "wipe", photo: "develop" };
  var INKS = ["#c4317a", "#1d4f91", "#e0a526", "#cf2a2e", "#4f8a5b", "#5ec8e5"];

  var category = document.body.getAttribute("data-category");
  var medium = document.body.getAttribute("data-medium") || "";
  var works = (window.WORKS && window.WORKS[category]) || [];
  var PAPER = ["photo", "relief", "serigraph", "intaglio"].indexOf(category) !== -1;
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Images are stored by id; build their addresses here
  var IMG = "/images/";
  function thumbUrl(v) {
    if (v.yt) return "https://i.ytimg.com/vi/" + v.yt + "/hqdefault.jpg";
    return v.thumb || (IMG + v.id + "_rw_600.webp");
  }
  function fullUrl(v) { return v.full || (IMG + v.id + "_rw_" + v.fs + ".webp"); }

  var grid = document.querySelector("[data-grid]");
  var panel = document.querySelector("[data-panel]");
  if (!grid || !panel || !works.length) return;

  var el = {
    img: panel.querySelector("[data-img]"),
    empty: panel.querySelector("[data-empty]"),
    info: panel.querySelector("[data-info]"),
    title: panel.querySelector("[data-title]"),
    size: panel.querySelector("[data-size]"),
    sizeRow: panel.querySelector("[data-size]") && panel.querySelector("[data-size]").parentNode,
    stage: panel.querySelector(".viewer__stage"),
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

  // ---------- Paper sheet (prints only) ----------
  var sheet = null, back = null, flipBtn = null, hint = null;
  var rotY = 0, rotX = 0;

  if (PAPER) {
    sheet = document.createElement("div");
    sheet.className = "sheet";
    sheet.hidden = true;
    var front = document.createElement("div");
    front.className = "sheet__face sheet__front";
    front.appendChild(el.img);
    back = document.createElement("div");
    back.className = "sheet__face sheet__back";
    back.setAttribute("aria-hidden", "true");
    sheet.appendChild(front);
    sheet.appendChild(back);
    var studio = STUDIO[category], tool = null;
    if (studio) {
      sheet.classList.add("sheet--" + studio);
      tool = document.createElement("div");
      tool.className = "studio studio--" + studio;
      tool.setAttribute("aria-hidden", "true");
      front.appendChild(tool);
    }
    el.stage.appendChild(sheet);
    el.img.hidden = false;

    hint = document.createElement("p");
    hint.className = "sheet__hint";
    hint.textContent = "drag to tilt · click to flip";
    hint.hidden = true;
    el.stage.appendChild(hint);

    flipBtn = document.createElement("button");
    flipBtn.type = "button";
    flipBtn.className = "viewer__flip";
    flipBtn.textContent = "Flip ↻";
    flipBtn.setAttribute("aria-label", "Flip the print to see the back");
    el.open.parentNode.insertBefore(flipBtn, el.open);
    flipBtn.addEventListener("click", function () { flip(); });

    setupDrag();
    window.addEventListener("resize", sizeSheet, opts);
  }

  function setRot(animate) {
    sheet.style.transition = animate ? "" : "none";
    sheet.style.transform = "rotateX(" + rotX.toFixed(2) + "deg) rotateY(" + rotY.toFixed(2) + "deg)";
  }
  function flip() {
    document.dispatchEvent(new CustomEvent("jp:flip"));
    rotY = Math.round(rotY / 180) * 180 + 180;
    rotX = 0;
    setRot(true);
  }
  // Play the print-studio effect once the new image is ready
  var printToken = 0;
  function printIt() {
    if (!tool || calm) return;
    var token = ++printToken;
    if (studio === "squeegee") tool.style.setProperty("--ink", INKS[Math.floor(Math.random() * INKS.length)]);
    sheet.classList.remove("is-printing");
    sheet.classList.add("is-waiting");
    function go() {
      if (token !== printToken) return;
      sheet.classList.remove("is-waiting");
      void sheet.offsetWidth;                 // restart the animation
      sheet.classList.add("is-printing");
    }
    var timer = setTimeout(go, 2500);         // never wait too long
    var done = function () { clearTimeout(timer); go(); };
    if (el.img.decode) el.img.decode().then(done, done);
    else if (el.img.complete) done(); else el.img.onload = done;
  }
  function sizeSheet() {
    if (!sheet || current < 0) return;
    var shot = works[current].views[view];
    var box = el.stage.getBoundingClientRect();
    var maxW = box.width - 48, maxH = box.height - 48;
    var ar = shot.w / shot.h;
    var w = maxW, h = w / ar;
    if (h > maxH) { h = maxH; w = h * ar; }
    sheet.style.width = Math.round(w) + "px";
    sheet.style.height = Math.round(h) + "px";
  }
  function setupDrag() {
    var startX = 0, startY = 0, baseY = 0, moved = false, dragging = false;
    sheet.addEventListener("pointerdown", function (e) {
      dragging = true; moved = false;
      startX = e.clientX; startY = e.clientY; baseY = rotY;
      sheet.setPointerCapture(e.pointerId);
      sheet.classList.add("is-dragging");
    });
    sheet.addEventListener("pointermove", function (e) {
      if (!dragging) return;
      var dx = e.clientX - startX, dy = e.clientY - startY;
      if (Math.abs(dx) + Math.abs(dy) > 5) moved = true;
      if (!moved) return;
      rotY = baseY + dx * 0.6;
      rotX = Math.max(-22, Math.min(22, -dy * 0.25));
      setRot(false);
    });
    function end() {
      if (!dragging) return;
      dragging = false;
      sheet.classList.remove("is-dragging");
      if (!moved) { flip(); return; }
      rotY = Math.round(rotY / 180) * 180;  // settle on front or back
      rotX = 0;
      setRot(true);
    }
    sheet.addEventListener("pointerup", end);
    sheet.addEventListener("pointercancel", end);
  }
  function fillBack(work) {
    back.innerHTML = "";
    var lines = [
      ["title", work.title],
      ["medium", work.medium || medium],
      ["size", work.size ? work.size + " in" : ""],
      ["year", work.year]
    ];
    lines.forEach(function (l) {
      if (!l[1]) return;
      var p = document.createElement("p");
      p.className = "sheet__line";
      var k = document.createElement("span"); k.textContent = l[0];
      var v = document.createElement("strong"); v.textContent = l[1];
      p.appendChild(k); p.appendChild(v);
      back.appendChild(p);
    });
    var sig = document.createElement("p");
    sig.className = "sheet__sig";
    sig.textContent = "Jesse Patete";
    back.appendChild(sig);
  }

  // ---------- Grid ----------
  works.forEach(function (work, i) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "cell" + (work.spin ? " cell--spin" : "");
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
    var samePiece = i === current;
    current = i;
    view = v || 0;
    var work = works[i];
    var shot = work.views[view];

    buttons.forEach(function (b, n) { b.setAttribute("aria-pressed", n === i ? "true" : "false"); });
    if (fromClick) {
      document.dispatchEvent(new CustomEvent("jp:pickup"));
      if (window.JPSound) window.JPSound.sparkle();
    }

    el.empty.hidden = true;
    el.info.hidden = false;

    // Remove any video player from a previous selection
    var oldFrame = el.stage.querySelector("iframe");
    if (oldFrame) oldFrame.remove();

    if (shot.yt) {
      // Video: embed the YouTube player in the stage
      el.img.hidden = true;
      el.img.removeAttribute("src");
      var f = document.createElement("iframe");
      f.src = "https://www.youtube-nocookie.com/embed/" + shot.yt + "?rel=0";
      f.title = work.title;
      f.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
      f.allowFullscreen = true;
      f.referrerPolicy = "strict-origin-when-cross-origin";
      el.stage.appendChild(f);
      el.open.href = "https://www.youtube.com/watch?v=" + shot.yt;
      el.open.textContent = "Watch on YouTube ↗";
    } else {
      el.img.hidden = false;
      el.img.src = fullUrl(shot);
      el.img.width = shot.w;
      el.img.height = shot.h;
      el.img.alt = work.title + (work.views.length > 1 ? ", view " + (view + 1) : "");
      el.open.href = fullUrl(shot);
      el.open.textContent = "Open full size ↗";
      if (sheet) printIt();
    }

    if (sheet) {
      sheet.hidden = false;
      hint.hidden = false;
      fillBack(work);
      sizeSheet();
      if (!samePiece) {
        // New piece: land it face up with a small toss
        rotY = 0; rotX = 0;
        if (!calm) {
          sheet.style.transition = "none";
          sheet.style.transform = "rotateX(12deg) rotateY(-28deg)";
          void sheet.offsetWidth;
        }
        setRot(true);
      }
    }

    el.title.textContent = work.title;
    el.size.textContent = work.size ? work.size + " in" : "";
    el.sizeRow.hidden = !work.size;
    el.year.textContent = work.year || "—";
    el.medium.textContent = work.medium || medium || "—";

    var many = work.views.length > 1;
    el.viewsRow.hidden = !many;
    el.viewsOut.textContent = (view + 1) + " / " + work.views.length;

    // On phones the panel sits above the grid; bring it into view
    if (fromClick && window.matchMedia("(max-width: 900px)").matches) {
      panel.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
    }
  }

  function step(dir) {
    if (current < 0) return;
    var n = works[current].views.length;
    select(current, (view + dir + n) % n);
  }

  el.prev.addEventListener("click", function () { step(-1); });
  el.next.addEventListener("click", function () { step(1); });

  // Arrow keys: left/right change view, up/down change piece, F flips a print
  document.addEventListener("keydown", function (e) {
    if (current < 0) return;
    if (e.key === "ArrowRight") { step(1); }
    else if (e.key === "ArrowLeft") { step(-1); }
    else if (e.key === "ArrowDown") { select((current + 1) % works.length, 0); buttons[current].focus(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { select((current - 1 + works.length) % works.length, 0); buttons[current].focus(); e.preventDefault(); }
    else if ((e.key === "f" || e.key === "F") && sheet) { flip(); }
  }, opts);

  // Status counter
  var count = document.querySelector("[data-count]");
  if (count) {
    var files = works.reduce(function (s, w) { return s + w.views.length; }, 0);
    count.textContent = works.length + " pieces // " + files + " files";
  }
})();
