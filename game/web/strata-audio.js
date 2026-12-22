/* strata-audio.js — tiny dependency-free WebAudio bleep synthesizer for Strata. */
(function () {
  var STORAGE_KEY = 'strata-muted';
  var ctx = null;
  var muted = false;

  try {
    muted = localStorage.getItem(STORAGE_KEY) === '1';
  } catch (e) {}

  function ensureCtx() {
    if (muted) return null;
    if (!ctx && (window.AudioContext || window.webkitAudioContext)) {
      var AC = window.AudioContext || window.webkitAudioContext;
      try {
        ctx = new AC();
      } catch (e) {
        return null;
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(function () {});
    }
    return ctx;
  }

  function tone(freq, dur, type, gainVal, delay) {
    var ac = ensureCtx();
    if (!ac) return;
    var now = ac.currentTime + (delay || 0);
    var osc = ac.createOscillator();
    var gain = ac.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal || 0.04, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  var cues = {
    step: function () { tone(190, 0.035, 'triangle', 0.02); },
    blip: function () { tone(440, 0.055, 'square', 0.025); },
    confirm: function () { tone(523.25, 0.06, 'square', 0.03); tone(659.25, 0.09, 'square', 0.03, 0.05); },
    cancel: function () { tone(260, 0.07, 'triangle', 0.03); },
    hit: function () { tone(150, 0.09, 'sawtooth', 0.045); tone(95, 0.08, 'square', 0.03, 0.03); },
    trust: function () { tone(587.33, 0.07, 'triangle', 0.04); tone(783.99, 0.11, 'triangle', 0.04, 0.06); },
    tame: function () {
      tone(523.25, 0.09, 'triangle', 0.04, 0);
      tone(659.25, 0.09, 'triangle', 0.04, 0.07);
      tone(783.99, 0.09, 'triangle', 0.04, 0.14);
      tone(1046.5, 0.22, 'triangle', 0.045, 0.21);
    },
    chime: function () {
      tone(440, 0.12, 'triangle', 0.04, 0);
      tone(554.37, 0.12, 'triangle', 0.04, 0.08);
      tone(659.25, 0.22, 'triangle', 0.04, 0.16);
    },
    heal: function () {
      tone(392, 0.08, 'sine', 0.04, 0);
      tone(523.25, 0.08, 'sine', 0.04, 0.06);
      tone(659.25, 0.15, 'sine', 0.04, 0.12);
    },
    door: function () { tone(220, 0.06, 'triangle', 0.03); tone(330, 0.08, 'triangle', 0.03, 0.05); },
    victory: function () {
      var notes = [392, 493.88, 587.33, 783.99, 987.77];
      for (var i = 0; i < notes.length; i++) {
        tone(notes[i], i === notes.length - 1 ? 0.38 : 0.11, 'triangle', 0.045, i * 0.09);
      }
    }
  };

  window.StrataAudio = {
    isMuted: function () { return muted; },
    setMuted: function (val) {
      muted = Boolean(val);
      try {
        localStorage.setItem(STORAGE_KEY, muted ? '1' : '0');
      } catch (e) {}
      if (!muted) ensureCtx();
      return muted;
    },
    unlock: function () { ensureCtx(); },
    play: function (name) {
      if (muted || !cues[name]) return;
      cues[name]();
    }
  };
})();
