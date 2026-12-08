/* ==========================================================
   Page-to-page navigation without reloading, so the music keeps
   playing, plus a pixel-dissolve transition between pages.

   When a visitor clicks a link to another page on this site:
   1. pixels cover the screen while the next page downloads
   2. the next page's styles load, then its content replaces this one
   3. its scripts run, and the pixels dissolve away
   Anything marked data-persist (the music button, achievement toasts,
   this overlay) stays put. If anything goes wrong, the browser simply
   loads the page the normal way.
   ========================================================== */
(function () {
  "use strict";
  if (window.__jpNav) return;
  window.__jpNav = true;
  if (!window.fetch || !window.history || !history.pushState || !window.DOMParser) return;

  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var ONCE = ["/js/music.js", "/js/nav.js", "/js/achievements.js", "/js/hotbar.js"];  // never run twice
  var SKIP = /\.(webp|jpe?g|png|gif|svg|mp3|wav|pdf|zip|json|txt|xml)$/i;
  var busy = false;
  var cache = {};

  try { history.scrollRestoration = "manual"; } catch (e) {}
  history.replaceState({ y: window.scrollY }, "", location.href);

  /* ---------- Pixel overlay ---------- */
  var veil = document.createElement("div");
  veil.className = "pxveil";
  veil.setAttribute("data-persist", "");
  veil.setAttribute("aria-hidden", "true");
  document.body.appendChild(veil);

  function buildPixels() {
    var cols = window.innerWidth < 700 ? 8 : 14;
    var size = Math.ceil(window.innerWidth / cols);
    var rows = Math.ceil(window.innerHeight / size);
    veil.style.setProperty("--cols", cols);
    veil.style.setProperty("--size", size + "px");
    var html = "";
    for (var i = 0; i < cols * rows; i++) html += "<i></i>";
    veil.innerHTML = html;
  }
  function shuffleDelays() {
    var pixels = veil.children;
    for (var i = 0; i < pixels.length; i++) {
      pixels[i].style.transitionDelay = Math.round(Math.random() * 230) + "ms";
    }
  }
  function cover() {
    if (calm) return Promise.resolve();
    buildPixels();
    shuffleDelays();
    veil.classList.add("is-active");
    void veil.offsetWidth;
    veil.classList.add("is-on");
    return wait(420);
  }
  function reveal() {
    if (calm) return;
    shuffleDelays();
    veil.classList.remove("is-on");
    setTimeout(function () { if (!busy) veil.classList.remove("is-active"); }, 450);
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  /* ---------- Which links to handle ---------- */
  function usable(a, e) {
    if (!a || !a.href) return false;
    if (e && (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) return false;
    if (a.target && a.target !== "_self") return false;
    if (a.hasAttribute("download") || a.getAttribute("rel") === "external") return false;
    var url = new URL(a.href, location.href);
    if (url.origin !== location.origin) return false;
    if (/^\/(api|admin)/.test(url.pathname) || SKIP.test(url.pathname)) return false;
    // a link to a spot on this same page: let the browser scroll there
    if (url.pathname === location.pathname && url.search === location.search && url.hash) return false;
    return url;
  }

  function get(url) {
    var key = url.pathname + url.search;
    if (!cache[key]) {
      cache[key] = fetch(key, { credentials: "same-origin" }).then(function (r) {
        var type = r.headers.get("content-type") || "";
        if (!r.ok || type.indexOf("text/html") === -1) throw new Error("not a page");
        return r.text();
      });
      cache[key].catch(function () { delete cache[key]; });
    }
    return cache[key];
  }

  // Start downloading a page when the pointer rests on its link
  document.addEventListener("pointerover", function (e) {
    var a = e.target.closest && e.target.closest("a");
    var url = usable(a);
    if (url && url.pathname !== location.pathname) get(url).catch(function () {});
  }, { passive: true });

  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a");
    var url = usable(a, e);
    if (!url) return;
    e.preventDefault();
    if (url.href === location.href) return;
    go(url, true);
  });

  window.addEventListener("popstate", function (e) {
    go(new URL(location.href), false, e.state && e.state.y);
  });

  /* ---------- Swapping pages ---------- */
  function loadStyles(doc) {
    var have = {};
    document.querySelectorAll('head link[rel="stylesheet"]').forEach(function (l) { have[l.href] = l; });
    var want = {}, waits = [];
    doc.querySelectorAll('head link[rel="stylesheet"]').forEach(function (l) {
      var href = new URL(l.getAttribute("href"), location.href).href;
      want[href] = true;
      if (have[href]) return;
      var n = document.createElement("link");
      n.rel = "stylesheet";
      n.href = href;
      waits.push(new Promise(function (r) { n.onload = n.onerror = r; setTimeout(r, 3000); }));
      document.head.appendChild(n);
    });
    return Promise.all(waits).then(function () {
      // styles the new page doesn't use come off after the swap
      return Object.keys(have).filter(function (h) { return !want[h]; })
        .map(function (h) { return have[h]; });
    });
  }

  function runScripts(list) {
    var chain = Promise.resolve();
    list.forEach(function (old) {
      chain = chain.then(function () {
        var src = old.getAttribute("src");
        if (src) {
          var path = new URL(src, location.href).pathname;
          if (ONCE.indexOf(path) !== -1) return;
        }
        return new Promise(function (resolve) {
          var s = document.createElement("script");
          for (var i = 0; i < old.attributes.length; i++) {
            var at = old.attributes[i];
            if (at.name !== "defer" && at.name !== "async") s.setAttribute(at.name, at.value);
          }
          if (src) {
            s.async = false;
            s.onload = s.onerror = resolve;
            setTimeout(resolve, 6000);
          } else {
            s.textContent = old.textContent;
          }
          document.body.appendChild(s);
          if (!src) resolve();
        });
      });
    });
    return chain;
  }

  function swap(doc) {
    document.dispatchEvent(new CustomEvent("jp:leave"));

    // page title and description
    document.title = doc.title;
    var d1 = document.querySelector('meta[name="description"]');
    var d2 = doc.querySelector('meta[name="description"]');
    if (d1 && d2) d1.setAttribute("content", d2.getAttribute("content"));

    // body attributes (class, data-category, ...)
    var body = document.body;
    Array.prototype.slice.call(body.attributes).forEach(function (a) { body.removeAttribute(a.name); });
    Array.prototype.slice.call(doc.body.attributes).forEach(function (a) { body.setAttribute(a.name, a.value); });

    // content: everything except the persistent pieces
    Array.prototype.slice.call(body.childNodes).forEach(function (c) {
      if (!(c.nodeType === 1 && c.hasAttribute("data-persist"))) body.removeChild(c);
    });
    var first = body.firstChild;
    var scripts = [];
    Array.prototype.slice.call(doc.body.childNodes).forEach(function (n) {
      if (n.nodeName === "SCRIPT") { scripts.push(n); return; }
      body.insertBefore(document.importNode(n, true), first);
    });
    return scripts;
  }

  function go(url, push, y) {
    if (busy) return;
    busy = true;
    if (push) history.replaceState({ y: window.scrollY }, "", location.href);

    Promise.all([get(url), cover()]).then(function (res) {
      var doc = new DOMParser().parseFromString(res[0], "text/html");
      if (!doc.body || !doc.querySelector("title")) throw new Error("not a page");
      return loadStyles(doc).then(function (stale) {
        var scripts = swap(doc);
        if (push) history.pushState({ y: 0 }, "", url.href);
        window.scrollTo(0, push ? 0 : (y || 0));
        return runScripts(scripts).then(function () {
          // (a script may have asked to keep one, e.g. the shared fx.css)
          stale.forEach(function (l) { if (!l.hasAttribute("data-keep")) l.remove(); });
        });
      });
    }).then(function () {
      busy = false;
      if (url.hash) {
        var t = document.getElementById(url.hash.slice(1));
        if (t) t.scrollIntoView();
      }
      // move keyboard focus to the new page's heading
      var h = document.querySelector("h1");
      if (h) {
        h.setAttribute("tabindex", "-1");
        h.classList.add("nav-focus");
        try { h.focus({ preventScroll: true }); } catch (e) { h.focus(); }
      }
      document.dispatchEvent(new CustomEvent("jp:page"));
      reveal();
    }).catch(function () {
      // fall back to a normal page load
      location.href = url.href;
    });
  }
})();
