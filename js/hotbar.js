/* ==========================================================
   Hotbar: a row of five item slots along the bottom of every page
   except the home screen (which keeps its big menu).
   - the slot for the current page glows gold
   - number keys 1-5 jump to that page
   - hovering a slot shows its name; the current page's name
     appears above the bar for a moment, like a held item
   - the green XP bar fills as achievements are unlocked
   The text menu stays in each page's code as a fallback.
   EDIT ME: change a slot's picture or name in SLOTS below.
   ========================================================== */
(function () {
  "use strict";
  if (window.__jpHotbar) return;
  window.__jpHotbar = true;

  // A little pixel paintbrush for Play
  var BRUSH = [
    "..........##",
    ".........###",
    "........###.",
    ".......###..",
    "......###...",
    ".....###....",
    "....#.#.....",
    "...###......",
    "..####......",
    ".####.......",
    ".###........",
    "##.........."
  ];
  function pixelIcon(rows, colours) {
    var r = "";
    rows.forEach(function (row, y) {
      for (var x = 0; x < row.length; x++) {
        if (row[x] === "#") r += '<rect x="' + x + '" y="' + y + '" width="1" height="1" fill="' + (y < 6 ? colours[0] : y < 7 ? colours[1] : colours[2]) + '"/>';
      }
    });
    return '<svg viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true">' + r + "</svg>";
  }

  var SLOTS = [
    { href: "/work",    name: "Work",    img: "/images/fb5fb800-f882-4b35-a487-8b791a1127ce_rw_600.webp", match: /^\/(work|photo|relief|serigraph|intaglio|sculpture|video)(\.html)?\/?$/ },
    { href: "/thesis",  name: "Thesis",  img: "/images/b0962b08-a527-4bc2-949f-7d4de8a94eea_rw_600.webp", match: /^\/thesis(\.html)?\/?$/ },
    { href: "/about",   name: "About",   img: "/images/6154d142-1e98-4302-aa32-ef4ea8d1810c_rwc_0x0x681x533x681.webp", match: /^\/about(\.html)?\/?$/ },
    { href: "/contact", name: "Contact", img: "/images/brawl.svg", match: /^\/contact(\.html)?\/?$/ },
    { href: "/play",    name: "Play",    svg: pixelIcon(BRUSH, ["#8a5a2b", "#c9c9c9", "#cf2a2e"]), match: /^\/play(\.html)?\/?$/ }
  ];

  var bar = document.createElement("nav");
  bar.className = "hotbar";
  bar.setAttribute("aria-label", "Pages");
  bar.setAttribute("data-persist", "");
  bar.innerHTML =
    '<p class="hotbar__held" aria-hidden="true"></p>' +
    '<div class="hotbar__xp" role="img"><span class="hotbar__level"></span><span class="hotbar__fill"></span></div>' +
    '<div class="hotbar__slots"></div>';
  var slots = bar.querySelector(".hotbar__slots");
  var held = bar.querySelector(".hotbar__held");
  var links = SLOTS.map(function (s, i) {
    var a = document.createElement("a");
    a.className = "hotbar__slot";
    a.href = s.href;
    a.setAttribute("aria-label", s.name);
    a.setAttribute("data-name", s.name);
    a.innerHTML = '<span class="hotbar__key" aria-hidden="true">' + (i + 1) + "</span>" +
      (s.svg ? s.svg : '<img src="' + s.img + '" alt="" decoding="async">');
    slots.appendChild(a);
    return a;
  });
  document.body.appendChild(bar);
  document.documentElement.classList.add("has-hotbar");

  var heldTimer = 0;
  function update(showName) {
    var home = document.body.classList.contains("home");
    bar.hidden = home;
    var path = location.pathname;
    var current = -1;
    SLOTS.forEach(function (s, i) { if (s.match.test(path)) current = i; });
    links.forEach(function (a, i) {
      if (i === current) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    if (showName && current >= 0 && !home) {
      held.textContent = SLOTS[current].name;
      held.classList.remove("is-shown");
      void held.offsetWidth;
      held.classList.add("is-shown");
      clearTimeout(heldTimer);
      heldTimer = setTimeout(function () { held.classList.remove("is-shown"); }, 1600);
    }
    xp();
  }

  // XP bar: achievement progress
  function xp() {
    var p = window.JPAch && window.JPAch.progress ? window.JPAch.progress() : { count: 0, total: 10 };
    bar.querySelector(".hotbar__fill").style.width = (p.count / p.total * 100) + "%";
    bar.querySelector(".hotbar__level").textContent = p.count;
    bar.querySelector(".hotbar__xp").setAttribute("aria-label", "Achievements: " + p.count + " of " + p.total);
  }
  document.addEventListener("jp:ach", xp);
  document.addEventListener("jp:page", function () { update(true); });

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

  update(true);
})();
