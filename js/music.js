/* ==========================================================
   Background music: a music-note button (bottom right) turns the
   loop on and off. Plays through Web Audio so the loop is seamless.
   The choice is remembered, and the song picks up where it left off
   when you move to another page. Browsers only allow sound after a
   click or key press, so on a new page it starts on the first one.
   ========================================================== */
(function () {
  "use strict";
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
    ctx = new AC();
    gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(ctx.destination);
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
    if (on) play(); else stop();
  });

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
