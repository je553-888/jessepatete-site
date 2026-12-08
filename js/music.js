/* ==========================================================
   Background music: a music-note button (bottom right) turns the
   loop on and off. Plays through Web Audio so the loop is seamless.
   The choice is remembered, and the song picks up where it left off
   when you move to another page. Browsers only allow sound after a
   click or key press, so on a new page it starts on the first one.
   ========================================================== */
(function () {
  "use strict";
  // Runs once: with page-to-page navigation (js/nav.js) the music keeps
  // playing while the rest of the page changes around it
  if (window.__jpMusic) return;
  window.__jpMusic = true;
  var SRC = "/audio/site-loop.mp3";
  var VOLUME = 0.5;

  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function sget(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function sset(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }

  var css = document.createElement("style");
  css.textContent =
    ".music-btn{position:fixed;right:16px;bottom:16px;z-index:60;width:46px;height:46px;display:grid;place-items:center;" +
    "padding:0;border:2px solid #000;background:rgba(255,255,255,.85);color:#000;cursor:pointer;font-size:22px;line-height:1;" +
    "box-shadow:3px 3px 0 #000;transition:transform .15s,background .15s}" +
    ".music-btn:hover,.music-btn:focus-visible{transform:translate(-1px,-1px);box-shadow:4px 4px 0 #000;outline:none}" +
    ".music-btn[aria-pressed=true]{background:#000;color:#fff}" +
    ".music-btn[aria-pressed=false]::after{content:'';position:absolute;width:30px;height:2px;background:currentColor;transform:rotate(-45deg)}" +
    ".music-btn[aria-pressed=true] span{animation:music-bob 1.1s ease-in-out infinite alternate}" +
    "@keyframes music-bob{to{transform:translateY(-3px) rotate(-8deg)}}" +
    "@media (prefers-reduced-motion:reduce){.music-btn[aria-pressed=true] span{animation:none}}" +
    ".status--version{margin-right:56px}" +
    "@media (max-width:700px){.music-btn{right:10px;bottom:10px;width:40px;height:40px;font-size:19px}.status--version{margin-right:48px}}";
  document.head.appendChild(css);

  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "music-btn";
  btn.setAttribute("data-persist", "");
  btn.innerHTML = '<span aria-hidden="true">&#9835;</span>';
  document.body.appendChild(btn);

  var ctx = null, gain = null, buffer = null, source = null, loopStart = 0, loopEnd = 0;
  var startedAt = 0, offsetAtStart = 0, loading = null;
  var on = get("jp-music") === "on";

  function label() {
    btn.setAttribute("aria-pressed", String(on));
    btn.setAttribute("aria-label", on ? "Turn music off" : "Turn music on");
    btn.title = on ? "Music on" : "Music off";
  }

  function load() {
    if (loading) return loading;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return Promise.reject(new Error("no audio"));
    if (!ctx) {
      ctx = new AC();
      gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(ctx.destination);
    }
    loading = fetch(SRC)
      .then(function (r) { return r.arrayBuffer(); })
      .then(function (data) {
        return new Promise(function (ok, bad) { ctx.decodeAudioData(data, ok, bad); });
      })
      .then(function (b) {
        buffer = b;
        // Skip the encoder's silent padding at either end so the loop is seamless
        var d = b.getChannelData(0), first = 0, last = d.length - 1;
        while (first < d.length && Math.abs(d[first]) < 1e-4) first++;
        while (last > first && Math.abs(d[last]) < 1e-4) last--;
        loopStart = first / b.sampleRate;
        loopEnd = (last + 1) / b.sampleRate;
      });
    return loading;
  }

  function position() {
    if (!source) return Number(sget("jp-music-pos")) || 0;
    var len = loopEnd - loopStart;
    return (offsetAtStart + (ctx.currentTime - startedAt)) % len;
  }

  function play() {
    load().then(function () {
      if (!on || source) return;
      if (ctx.state === "suspended") ctx.resume();
      var len = loopEnd - loopStart;
      offsetAtStart = (Number(sget("jp-music-pos")) || 0) % len;
      source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = loopStart;
      source.loopEnd = loopEnd;
      source.connect(gain);
      source.start(0, loopStart + offsetAtStart);
      startedAt = ctx.currentTime;
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(VOLUME, ctx.currentTime + 1.2);
    }).catch(function () { on = false; label(); });
  }

  function stop() {
    if (!source) return;
    sset("jp-music-pos", String(position()));
    var s = source;
    source = null;
    var t = ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(0, t + 0.4);
    s.stop(t + 0.45);
  }

  btn.addEventListener("click", function () {
    on = !on;
    set("jp-music", on ? "on" : "off");
    label();
    if (on) { play(); document.dispatchEvent(new CustomEvent("jp:music-on")); }
    else stop();
  });

  /* ---------- Sound effects (only while the music is on) ---------- */
  var sfx = null;
  function sfxOut() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    if (!sfx) {
      // a short echo gives the sparkle a shimmering tail
      sfx = ctx.createGain();
      sfx.gain.value = 0.55;
      var hp = ctx.createBiquadFilter();
      hp.type = "highpass"; hp.frequency.value = 900;
      var delay = ctx.createDelay(1);
      delay.delayTime.value = 0.11;
      var fb = ctx.createGain(); fb.gain.value = 0.32;
      var wet = ctx.createGain(); wet.gain.value = 0.35;
      sfx.connect(hp);
      hp.connect(ctx.destination);
      hp.connect(delay);
      delay.connect(fb); fb.connect(delay);
      delay.connect(wet); wet.connect(ctx.destination);
    }
    return sfx;
  }
  function ping(out, freq, at, len, vol, type) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, at);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g); g.connect(out);
    o.start(at); o.stop(at + len + 0.05);
  }
  window.JPSound = {
    // Item pickup: a quick run of high, bell-like twinkles
    sparkle: function () {
      if (!on) return;
      var out = sfxOut(); if (!out) return;
      var t = ctx.currentTime + 0.02;
      var notes = [1568, 2093, 2349, 2637, 3136, 3520, 4186];
      for (var i = 0; i < 6; i++) {
        var f = notes[Math.min(notes.length - 1, i + Math.floor(Math.random() * 2))] * (1 + (Math.random() - 0.5) * 0.01);
        ping(out, f, t + i * 0.042, 0.32, 0.07 - i * 0.006, "sine");
        ping(out, f * 2.01, t + i * 0.042, 0.12, 0.018, "triangle");
      }
    },
    // Achievement: two warm bell notes, then a little sparkle
    chime: function () {
      if (!on) return;
      var out = sfxOut(); if (!out) return;
      var t = ctx.currentTime + 0.02;
      ping(out, 1568, t, 0.7, 0.08, "sine");
      ping(out, 3136, t, 0.35, 0.02, "sine");
      ping(out, 2093, t + 0.13, 0.9, 0.08, "sine");
      ping(out, 4186, t + 0.13, 0.4, 0.02, "sine");
      for (var i = 0; i < 4; i++) ping(out, 2637 * Math.pow(1.122, i), t + 0.3 + i * 0.05, 0.25, 0.03, "sine");
    }
  };

  // Remember where the song was when leaving the page
  window.addEventListener("pagehide", function () { if (source) sset("jp-music-pos", String(position())); });

  label();
  if (on) {
    // Try right away; if the browser blocks sound, start on the first click or key press
    play();
    var kick = function (e) {
      if (e && e.target && e.target.closest && e.target.closest(".music-btn")) return;
      if (on) { if (!source) play(); else if (ctx && ctx.state === "suspended") ctx.resume(); }
      ["pointerdown", "keydown", "touchend"].forEach(function (n) { window.removeEventListener(n, kick, true); });
    };
    ["pointerdown", "keydown", "touchend"].forEach(function (n) { window.addEventListener(n, kick, true); });
  }
})();
