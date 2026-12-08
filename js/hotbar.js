/* ==========================================================
   Page dock: a small bar along the bottom of every page except
   the home screen (which keeps its big menu). Each page has a
   little picture of Jesse's work and its name.
   - the current page is shown in black
   - number keys 1-5 jump to that page
   - the thin line along the top fills as achievements are unlocked
   The text menu stays in each page's code as a fallback.
   EDIT ME: change a page's picture or name in SLOTS below.
   ========================================================== */
(function () {
  "use strict";
  if (window.__jpHotbar) return;
  window.__jpHotbar = true;

  var SLOTS = [
    { href: "/work",    name: "Work",    img: "/images/349e20b9-6c17-4c37-b651-7ce1c5642817_rw_600.webp", match: /^\/(work|photo|relief|serigraph|intaglio|sculpture|video)(\.html)?\/?$/ },
    { href: "/thesis",  name: "Thesis",  img: "/images/b0962b08-a527-4bc2-949f-7d4de8a94eea_rw_600.webp", match: /^\/thesis(\.html)?\/?$/ },
    { href: "/about",   name: "About",   img: "/images/6154d142-1e98-4302-aa32-ef4ea8d1810c_rwc_0x0x681x533x681.webp", match: /^\/about(\.html)?\/?$/ },
    { href: "/contact", name: "Contact", img: "/images/brawl.svg", match: /^\/contact(\.html)?\/?$/ },
    { href: "/play",    name: "Play",    img: "/images/fb5fb800-f882-4b35-a487-8b791a1127ce_rw_600.webp", match: /^\/play(\.html)?\/?$/ }
  ];

  var bar = document.createElement("nav");
  bar.className = "dock";
  bar.setAttribute("aria-label", "Pages");
  bar.setAttribute("data-persist", "");
  bar.innerHTML = '<span class="dock__progress"><span class="dock__fill"></span></span><div class="dock__items"></div>';
  var items = bar.querySelector(".dock__items");
  var fill = bar.querySelector(".dock__fill");
  var progress = bar.querySelector(".dock__progress");

  var links = SLOTS.map(function (s, i) {
    var a = document.createElement("a");
    a.className = "dock__item";
    a.href = s.href;
    a.innerHTML = '<img src="' + s.img + '" alt="" decoding="async">' +
      '<span class="dock__label"><span class="dock__key" aria-hidden="true">' + (i + 1) + "</span></span>";
    a.querySelector(".dock__label").appendChild(document.createTextNode(s.name));
    items.appendChild(a);
    return a;
  });
  document.body.appendChild(bar);
  document.documentElement.classList.add("has-hotbar");

  function update() {
    var home = document.body.classList.contains("home");
    bar.hidden = home;
    var current = -1;
    SLOTS.forEach(function (s, i) { if (s.match.test(location.pathname)) current = i; });
    links.forEach(function (a, i) {
      if (i === current) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    showProgress();
  }

  // Achievement progress, as a thin line along the top edge
  function showProgress() {
    var p = window.JPAch && window.JPAch.progress ? window.JPAch.progress() : { count: 0, total: 10 };
    fill.style.width = (p.count / p.total * 100) + "%";
    progress.title = "Achievements: " + p.count + " of " + p.total;
  }
  document.addEventListener("jp:ach", showProgress);
  document.addEventListener("jp:page", update);

  // Number keys 1-5 (not while typing in a box)
  document.addEventListener("keydown", function (e) {
    if (bar.hidden || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    var t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    var n = parseInt(e.key, 10);
    if (n >= 1 && n <= SLOTS.length) {
      e.preventDefault();
      links[n - 1].click();          // js/nav.js picks the click up
    }
  });

  update();
})();
