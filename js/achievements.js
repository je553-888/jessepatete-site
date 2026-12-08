/* ==========================================================
   Achievements: small pop-ups when a visitor discovers parts of
   the site. Progress is kept on the visitor's own device. The full
   list shows on the Play page ([data-achievements]).
   EDIT ME: names and descriptions can be changed below.
   ========================================================== */
(function () {
  "use strict";
  if (window.JPAch) return;

  var LIST = [
    { id: "welcome",  name: "Spawned in",          desc: "Visit jessepatete.com" },
    { id: "pickup",   name: "Picked up an item",   desc: "Open a piece from an inventory" },
    { id: "flip",     name: "Flipside",            desc: "Flip a print to see the back" },
    { id: "explorer", name: "Cartographer",        desc: "Visit all six Work categories" },
    { id: "thesis",   name: "Required reading",    desc: "Read the thesis page" },
    { id: "about",    name: "Who made this?",      desc: "Visit the About page" },
    { id: "contact",  name: "Say hi",              desc: "Visit the Contact page" },
    { id: "music",    name: "Now playing",         desc: "Turn on the music" },
    { id: "artist",   name: "Artist in residence", desc: "Post a drawing to the board" },
    { id: "all",      name: "Completionist",       desc: "Unlock every other achievement" }
  ];
  var CATEGORIES = ["photo", "relief", "serigraph", "intaglio", "sculpture", "video"];

  function load(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var got = load("jp-ach", {});
  var seen = load("jp-ach-cats", []);
  var byId = {};
  LIST.forEach(function (a) { byId[a.id] = a; });

  // A little pixel trophy
  var TROPHY = [
    "..########..",
    "##.######.##",
    "#..######..#",
    "#..######..#",
    ".#.######.#.",
    "..########..",
    "...######...",
    ".....##.....",
    ".....##.....",
    "....####....",
    "...######...",
    "...######..."
  ];
  function trophy(colour) {
    var r = "";
    TROPHY.forEach(function (row, y) {
      for (var x = 0; x < row.length; x++) if (row[x] === "#") r += '<rect x="' + x + '" y="' + y + '" width="1" height="1"/>';
    });
    return '<svg viewBox="0 0 12 12" shape-rendering="crispEdges" fill="' + colour + '" aria-hidden="true">' + r + "</svg>";
  }

  /* ---------- Pop-ups ---------- */
  var host = document.createElement("div");
  host.className = "ach-toasts";
  host.setAttribute("data-persist", "");
  host.setAttribute("role", "status");
  host.setAttribute("aria-live", "polite");
  document.body.appendChild(host);

  var queue = Promise.resolve();
  function toast(a) {
    queue = queue.then(function () {
      var t = document.createElement("div");
      t.className = "ach-toast";
      t.innerHTML = '<span class="ach-toast__icon">' + trophy("#ffd84a") + "</span>" +
        '<span><span class="ach-toast__kicker">Achievement unlocked</span>' +
        '<span class="ach-toast__name"></span></span>';
      t.querySelector(".ach-toast__name").textContent = a.name;
      host.appendChild(t);
      requestAnimationFrame(function () { requestAnimationFrame(function () { t.classList.add("is-in"); }); });
      if (window.JPSound) window.JPSound.chime();
      setTimeout(function () {
        t.classList.add("is-out");
        setTimeout(function () { t.remove(); }, 450);
      }, 3800);
      return new Promise(function (r) { setTimeout(r, 700); });   // space out several at once
    });
  }

  function unlock(id) {
    if (got[id] || !byId[id]) return;
    got[id] = Date.now();
    save("jp-ach", got);
    toast(byId[id]);
    render();
    document.dispatchEvent(new CustomEvent("jp:ach"));
    if (id !== "all" && LIST.every(function (a) { return a.id === "all" || got[a.id]; })) {
      setTimeout(function () { unlock("all"); }, 900);
    }
  }

  /* ---------- What counts ---------- */
  function onPage() {
    var b = document.body;
    unlock("welcome");
    if (b.classList.contains("page--thesis")) unlock("thesis");
    if (b.classList.contains("page--about")) unlock("about");
    if (b.classList.contains("page--contact")) unlock("contact");
    var cat = b.getAttribute("data-category");
    if (cat && seen.indexOf(cat) === -1) { seen.push(cat); save("jp-ach-cats", seen); }
    if (CATEGORIES.every(function (c) { return seen.indexOf(c) !== -1; })) unlock("explorer");
    render();
  }
  document.addEventListener("jp:page", onPage);
  document.addEventListener("jp:pickup", function () { unlock("pickup"); });
  document.addEventListener("jp:flip", function () { unlock("flip"); });
  document.addEventListener("jp:music-on", function () { unlock("music"); });
  document.addEventListener("jp:posted", function () { unlock("artist"); });

  /* ---------- The list on the Play page ---------- */
  function render() {
    var box = document.querySelector("[data-achievements]");
    if (!box) return;
    var count = LIST.filter(function (a) { return got[a.id]; }).length;
    var out = document.querySelector("[data-achievements-count]");
    if (out) out.textContent = count + " of " + LIST.length;
    box.innerHTML = "";
    LIST.forEach(function (a) {
      var done = !!got[a.id];
      var card = document.createElement("div");
      card.className = "ach" + (done ? " is-done" : "");
      var desc = a.desc;
      if (a.id === "explorer" && !done) {
        var n = CATEGORIES.filter(function (c) { return seen.indexOf(c) !== -1; }).length;
        desc += " (" + n + "/6)";
      }
      card.innerHTML = '<span class="ach__icon">' + trophy(done ? "#ffd84a" : "#5a5a5a") + "</span>" +
        '<span class="ach__text"><span class="ach__name"></span><span class="ach__desc"></span></span>';
      card.querySelector(".ach__name").textContent = done ? a.name : "???";
      card.querySelector(".ach__desc").textContent = desc;
      card.setAttribute("aria-label", (done ? a.name + ", unlocked. " : "Locked. ") + desc);
      box.appendChild(card);
    });
  }

  function progress() {
    return { count: LIST.filter(function (a) { return got[a.id]; }).length, total: LIST.length };
  }
  window.JPAch = { unlock: unlock, progress: progress };
  onPage();
})();
