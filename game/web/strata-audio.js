/* strata-audio.js — the instrument, and when it may be heard. What it plays is written
   in strata-score.js; every sound is made here as it is wanted, and there are no files.

   Nothing sounds, and no AudioContext exists, until the player has touched the game.
   Hushed, there is nothing running at all. The hush is one word in localStorage, kept
   across visits and tabs, and is no part of a save. */
(function () {
  var Score = window.StrataScore;
  var AC = Score && (window.AudioContext || window.webkitAudioContext);
  var STORAGE_KEY = 'strata-muted';
  var LEVEL = 0.8;
  var QUIET = 0.0001; // an exponential ramp cannot reach zero

  /* ---------- The instrument ----------
     Seven voices on any context, so a test can play it into an OfflineAudioContext. */
  function instrument(ac) {
    var master = ac.createGain();
    var music = ac.createGain();
    var effects = ac.createGain();
    var room = ac.createConvolver();
    var wet = ac.createGain();
    var ceiling = ac.createDynamicsCompressor();
    ceiling.threshold.value = -16;
    ceiling.ratio.value = 10;
    ceiling.attack.value = 0.003;
    ceiling.release.value = 0.25;
    wet.gain.value = 0.5;
    room.buffer = roomSound();
    music.connect(master);
    effects.connect(master);
    music.connect(room);
    effects.connect(room);
    room.connect(wet).connect(master);
    master.connect(ceiling).connect(ac.destination);

    var hiss = noise(3);
    var sea = null;
    var heard = null;

    function noise(seconds) {
      var buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * seconds), ac.sampleRate);
      var data = buffer.getChannelData(0);
      for (var i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      return buffer;
    }

    // A stone room with an open door: two seconds, darker as it goes.
    function roomSound() {
      var n = Math.ceil(ac.sampleRate * 2);
      var buffer = ac.createBuffer(2, n, ac.sampleRate);
      for (var ch = 0; ch < 2; ch++) {
        var data = buffer.getChannelData(ch);
        var smooth = 0;
        for (var i = 0; i < n; i++) {
          var t = i / n;
          smooth += (Math.random() * 2 - 1 - smooth) * (0.5 - 0.42 * t);
          data[i] = smooth * Math.pow(1 - t, 3.2);
        }
      }
      return buffer;
    }

    // One sine: up in `rise`, away by `ring`.
    function sine(out, t, note, times, gain, ring, rise) {
      var osc = ac.createOscillator();
      var env = ac.createGain();
      osc.frequency.setValueAtTime((note.from || note.hz) * times, t);
      if (note.bend) {
        osc.frequency.setValueAtTime(note.from * times, t + note.bend[0]);
        osc.frequency.exponentialRampToValueAtTime(note.hz * times, t + note.bend[1]);
      }
      env.gain.setValueAtTime(QUIET, t);
      env.gain.exponentialRampToValueAtTime(Math.max(QUIET, gain), t + rise);
      env.gain.exponentialRampToValueAtTime(QUIET, t + Math.max(rise + 0.02, ring));
      osc.connect(env).connect(out);
      osc.start(t);
      osc.stop(t + Math.max(rise + 0.02, ring) + 0.02);
      osc.onended = function () { env.disconnect(); };
      return osc;
    }

    function air(out, t, dur, from, to, gain, rise, width) {
      var src = ac.createBufferSource();
      var band = ac.createBiquadFilter();
      var env = ac.createGain();
      src.buffer = hiss;
      src.loop = true;
      band.type = 'bandpass';
      band.Q.value = width;
      band.frequency.setValueAtTime(from, t);
      band.frequency.exponentialRampToValueAtTime(to, t + dur);
      env.gain.setValueAtTime(QUIET, t);
      env.gain.linearRampToValueAtTime(gain, t + rise);
      env.gain.linearRampToValueAtTime(0, t + dur);
      src.connect(band).connect(env).connect(out);
      src.start(t, Math.random() * 2);
      src.stop(t + dur + 0.02);
      src.onended = function () { env.disconnect(); };
    }

    var voices = {
      // A struck tube. Asleep, it is dull, and beats against itself.
      chime: function (out, t, n) {
        var parts = n.asleep ? [[1, 0.8, 1], [1.007, 0.45, 0.9], [2.76, 0.06, 0.25]]
          : [[1, 0.85, 1], [2, 0.26, 0.6], [3, 0.1, 0.4], [4.16, 0.05, 0.18]];
        parts.forEach(function (p) { sine(out, t, n, p[0], n.gain * p[1], n.ring * p[2], 0.006); });
      },
      // Hummed: no beginning to it.
      lull: function (out, t, n) {
        [[1, 0.8], [2, 0.22], [3, 0.07]].forEach(function (p) { sine(out, t, n, p[0], n.gain * p[1], n.ring, n.ring * 0.32); });
      },
      stone: function (out, t, n) {
        [[1, 0.8, 1], [2.32, 0.3, 0.45], [4.25, 0.12, 0.2]].forEach(function (p) { sine(out, t, n, p[0], n.gain * p[1], n.ring * p[2], 0.008); });
        air(out, t, 0.09, 700, 240, n.gain * 0.5, 0.004, 0.8);
      },
      // The harmonic left when a hand is laid on it.
      damped: function (out, t, n) {
        [[1, 0.6], [2, 0.4]].forEach(function (p) { sine(out, t, n, p[0], n.gain * p[1], n.ring, 0.012); });
      },
      glass: function (out, t, n) {
        [[1, 0.9, 1], [1.003, 0.4, 0.9], [2.41, 0.06, 0.3]].forEach(function (p) { sine(out, t, n, p[0], n.gain * p[1], n.ring * p[2], 0.03); });
      },
      // Wood, earth, or a stone put down.
      tap: function (out, t, n) {
        // The upper partial is what a phone's small speaker has of it.
        var bar = { from: n.hz * 1.5, hz: n.hz, bend: [0, 0.03] };
        sine(out, t, bar, 1, n.gain * 1.5, n.ring * 1.5, 0.003);
        sine(out, t, bar, 2.76, n.gain * 0.6, n.ring * 0.8, 0.003);
        air(out, t, Math.min(0.06, n.ring), n.bright, n.bright * 0.6, n.gain * 1.8, 0.003, 1.1);
      },
      breath: function (out, t, n) {
        air(out, t, n.dur, n.from, n.to, n.gain * 1.8, n.dur * 0.4, 0.7);
      }
    };

    // The tide under everything: a low swell, and the hiss along its edge.
    function startSea() {
      if (sea) return;
      sea = { low: ac.createBiquadFilter(), swell: ac.createGain(), edge: ac.createBiquadFilter(), foam: ac.createGain() };
      var src = ac.createBufferSource();
      src.buffer = noise(7);
      src.loop = true;
      sea.low.type = 'lowpass';
      sea.edge.type = 'bandpass';
      sea.edge.Q.value = 0.6;
      sea.swell.gain.value = sea.foam.gain.value = 0;
      src.connect(sea.low).connect(sea.swell).connect(music);
      src.connect(sea.edge).connect(sea.foam).connect(music);
      src.start();
    }

    return {
      master: master,
      play: function (notes, at, quiet) {
        notes.forEach(function (n) { voices[n.voice](quiet ? music : effects, at + n.at, n); });
      },
      // One creature at a time, however fast the cards are turned.
      introduce: function (notes, at) {
        if (heard) heard.gain.setTargetAtTime(0, at, 0.06);
        heard = ac.createGain();
        heard.connect(effects);
        notes.forEach(function (n) { voices[n.voice](heard, at + n.at, n); });
      },
      tide: function (level, bright) {
        startSea();
        var t = ac.currentTime;
        sea.low.frequency.setTargetAtTime(bright, t, 2);
        sea.edge.frequency.setTargetAtTime(bright * 3, t, 2);
        sea.swell.gain.setTargetAtTime(level * 0.05, t, 1.5);
        sea.foam.gain.setTargetAtTime(level * level * 0.012, t, 1.5);
      },
      // The accompaniment steps back, and comes in again when it is over.
      makeWay: function (seconds) {
        var t = ac.currentTime;
        music.gain.cancelScheduledValues(t);
        music.gain.setTargetAtTime(0.15, t, 0.25);
        music.gain.setTargetAtTime(1, t + seconds, 1.6);
      },
      fade: function (to, over) {
        var t = ac.currentTime;
        master.gain.cancelScheduledValues(t);
        master.gain.setTargetAtTime(to, t, over / 3);
      }
    };
  }

  /* ---------- When it may be heard ---------- */

  var ac = null;
  var kit = null;
  var hushed = false;
  var view = null;
  var now = null; // the score as the world stands
  var count = 0; // phrases since this world began
  var next = 0; // when the next one may start, on the context's clock
  var held = 0; // and until when Silentium has the floor
  var timer = 0;
  var wokenAt = -Infinity;
  var lastTime = -1;
  var stalled = 0;
  var said = {}; // when each effect was last heard
  var lately = [];
  var still = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  function readHush() {
    try {
      return localStorage.getItem(STORAGE_KEY) === '1';
    } catch (e) {
      return false;
    }
  }

  function ready() {
    // A sound asked for in the very touch that woke it waits for the context to start.
    // Asked for at any other time while it is stopped, it would all come out at once later.
    return Boolean(ac) && !hushed && (ac.state === 'running' || performance.now() - wokenAt < 500);
  }

  function rescore() {
    if (!view) return;
    var was = now;
    now = Score.score(view, still && still.matches);
    if (!ac) return;
    if (was && Score.key(was) === Score.key(now)) return;
    if (was && was.scene !== now.scene) held = 0;
    // A new place or face is met with a pause, not a tune.
    next = Math.max(next, ac.currentTime + (now.scene === 'battle' ? 6 : 5));
    if (was && (was.scene === 'battle') !== (now.scene === 'battle')) next = ac.currentTime + 6;
  }

  function attend(v) {
    if (view && v.seed !== view.seed) count = 0;
    view = v;
    rescore();
  }

  function tick() {
    if (!ac || !now || ac.state !== 'running') return;
    // iPhones have been known to say "running" with the clock stopped. The next touch
    // starts afresh.
    stalled = ac.currentTime === lastTime ? stalled + 1 : 0;
    lastTime = ac.currentTime;
    var t = ac.currentTime;
    var level = Score.tide(Date.now());
    kit.tide(t < held ? 0 : level * now.tide.level, now.tide.bright);
    // Nothing is begun at the ebb, nor while the player is choosing.
    if (t < next || now.scene === 'choice' || (now.scene !== 'battle' && level < 0.08)) return;
    var p = Score.phrase(now, count++, view.seed);
    kit.play(p.notes, t + 0.05, true);
    next = t + Score.length(p.notes) + p.rest;
    if (p.held) held = next;
  }

  function run() {
    if (!timer) timer = window.setInterval(tick, 500);
  }

  function rest() {
    window.clearInterval(timer);
    timer = 0;
  }

  function make() {
    // Play beside the visitor's own music, not instead of it, and obey a phone's
    // silent switch.
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'ambient';
    } catch (e) {}
    try {
      ac = new AC();
      kit = instrument(ac);
    } catch (e) {
      ac = kit = null;
      return;
    }
    kit.master.gain.value = 0;
    next = 7; // the tide first
    held = 0;
    stalled = 0;
    lastTime = -1;
    var mine = ac;
    var was = ac.state;
    ac.onstatechange = function () {
      if (ac !== mine) return;
      // "interrupted" is an iPhone's: a call, Siri, another app. When it is over the
      // context is only suspended, and may be asked again.
      if (was === 'interrupted' && ac.state === 'suspended') resume();
      was = ac.state;
      if (ac.state === 'running') run();
      else rest();
    };
  }

  function drop() {
    var old = ac;
    rest();
    ac = kit = null;
    if (old) old.close().catch(function () {});
  }

  function resume() {
    if (!ac || hushed || document.hidden) return;
    kit.fade(LEVEL, 1.2);
    if (ac.state !== 'running') ac.resume().catch(function () {}); // refused: the next touch asks again
    else run();
  }

  // Called from inside a touch, a click, or a key. Safe to call at every one.
  function wake() {
    var touched = navigator.userActivation;
    if (!AC || hushed || document.hidden || (touched && !touched.hasBeenActive)) return;
    if (stalled > 3) drop();
    if (ac && ac.state === 'running') return;
    wokenAt = performance.now();
    if (!ac) make();
    if (!ac) return;
    // Older iPhones open only for a sound started within the touch itself.
    var hello = ac.createBufferSource();
    hello.buffer = ac.createBuffer(1, 1, 22050);
    hello.connect(ac.destination);
    hello.start(0);
    resume();
    rescore();
  }

  // Fades first, so it never clicks; then the context stops, and costs nothing.
  function sleep() {
    if (!ac) return;
    kit.fade(0, 0.12);
    var mine = ac;
    window.setTimeout(function () {
      if (ac !== mine || !(hushed || document.hidden)) return;
      rest();
      mine.suspend().catch(function () {});
    }, 180);
  }

  function setMuted(val, told) {
    hushed = Boolean(val);
    if (!told) {
      try {
        localStorage.setItem(STORAGE_KEY, hushed ? '1' : '0');
      } catch (e) {}
    }
    if (hushed) sleep();
    else {
      wake();
      resume();
    }
    document.dispatchEvent(new Event('strata:soundchange'));
    return hushed;
  }

  // An agent can take twenty steps in one instant. They are not twenty footfalls.
  function crowded(name) {
    var t = performance.now();
    if (t - (said[name] || -Infinity) < 70) return true;
    lately = lately.filter(function (at) { return t - at < 250; });
    if (lately.length >= 5) return true;
    said[name] = t;
    lately.push(t);
    return false;
  }

  function cue(c) {
    if (!ready() || crowded(c.name + (c.by || ''))) return;
    var notes = Score.sound(c, now || Score.score(view));
    if (c.name === 'signature') kit.introduce(notes, ac.currentTime + 0.01);
    else kit.play(notes, ac.currentTime + 0.01);
    if (Score.GRAVE.indexOf(c.name) < 0) return;
    var end = Score.length(notes);
    kit.makeWay(end * 0.6);
    next = Math.max(next, ac.currentTime + end + 4);
  }

  hushed = readHush();

  if (!AC) {
    // No WebAudio: the game is only quieter.
    var nothing = function () {};
    window.StrataAudio = { isMuted: function () { return hushed; }, setMuted: function (val) { return setMuted(val); }, wake: nothing, follow: nothing, hear: nothing, cue: nothing, state: function () { return 'none'; } };
    return;
  }

  // The first real touch of the game, and any after it while something has stopped the
  // sound. Not the site's header or footer, and not the hush itself. A finger counts
  // when it lifts, on every phone; but not one that was scrolling the page.
  var landed = null;
  document.addEventListener('touchstart', function (e) { landed = e.changedTouches[0]; }, { capture: true, passive: true });
  function scrolled(e) {
    var lifted = landed && (e.type === 'touchend' ? e.changedTouches[0] : e.pointerType === 'touch' && e.type === 'pointerup' && e);
    return Boolean(lifted) && !e.target.closest('#strata-deck') &&
      Math.hypot(lifted.clientX - landed.clientX, lifted.clientY - landed.clientY) > 12;
  }
  ['pointerup', 'touchend', 'click', 'keydown'].forEach(function (type) {
    document.addEventListener(type, function (e) {
      if (!e.isTrusted || hushed) return;
      if (e.target.closest && (e.target.closest('header.site-header, footer, #strata-mute') || scrolled(e))) return;
      wake();
    }, { capture: true, passive: true });
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) sleep();
    else resume();
  });
  window.addEventListener('pageshow', resume);
  window.addEventListener('storage', function (e) { // hushed in another tab
    if (e.key === STORAGE_KEY || e.key === null) setMuted(readHush(), true);
  });
  if (still && still.addEventListener) still.addEventListener('change', rescore);

  window.StrataAudio = {
    isMuted: function () { return hushed; },
    setMuted: function (val) { return setMuted(val); },
    wake: wake,
    // The world as it now stands: at every change of screen, and after a load.
    follow: attend,
    // What a command did, as the effects it is heard by.
    hear: function (was, is, result, cmd) {
      attend(is);
      if (!ready()) return;
      Score.cues(was, is, result, cmd, window.RastreusDistinctives).forEach(cue);
    },
    cue: function (name, more) {
      if (view) cue(Object.assign({ name: name }, more));
    },
    // For the tests, and the curious.
    state: function () { return ac ? ac.state : 'none'; },
    clock: function () { return ac ? ac.currentTime : 0; },
    score: function () { return now; },
    instrument: instrument
  };
})();
