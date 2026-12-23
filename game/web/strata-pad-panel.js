/* strata-pad-panel.js — the Controller settings: which pad, which layout, and
   which button does what. The meaning of a button lives in strata-pad.js. */
(function () {
  var Pad = window.StrataPad;
  var panel = document.getElementById('strata-pad-panel');
  if (!Pad || !panel) return;

  var STORE_KEY = 'strata-pad-v1';
  var FALLBACK = 'xbox';

  var cabinet = panel.closest('.game-cabinet');
  var toggleBtn = document.getElementById('strata-pad-toggle');
  var closeBtn = document.getElementById('strata-pad-close');
  var resetBtn = document.getElementById('strata-pad-reset');
  var statusEl = document.getElementById('strata-pad-status');
  var noteEl = document.getElementById('strata-pad-note');
  var artEl = document.getElementById('strata-pad-art');
  var nameEl = document.getElementById('strata-pad-name');
  var marksEl = document.getElementById('strata-pad-marks');
  var listEl = document.getElementById('strata-pad-list');
  var radios = Array.from(panel.querySelectorAll('input[name="pad-family"]'));
  var touchRadios = Array.from(panel.querySelectorAll('input[name="pad-touch"]'));

  /* Where each button is on its drawing, in the drawing's own 160x120 pixels.
     r: a round button of that radius; w, h: a square one. tag: where its number
     goes, when that is not on the button itself. */
  function faces(cx, cy, tags) {
    return {
      0: { x: cx, y: cy + 11, r: 6, tag: tags[0] },
      1: { x: cx + 11, y: cy, r: 6, tag: tags[1] },
      2: { x: cx - 11, y: cy, r: 6, tag: tags[2] },
      3: { x: cx, y: cy - 11, r: 6, tag: tags[3] }
    };
  }
  function cross(cx, cy) {
    return {
      12: { x: cx, y: cy - 10, w: 9, h: 10 },
      13: { x: cx, y: cy + 10, w: 9, h: 10 },
      14: { x: cx - 10, y: cy, w: 10, h: 9 },
      15: { x: cx + 10, y: cy, w: 10, h: 9 }
    };
  }
  function shoulders(x, half) {
    return {
      4: { x: x, y: 18, w: half, h: 8 },
      5: { x: 159 - x, y: 18, w: half, h: 8 },
      6: { x: x + 1, y: 9, w: 16, h: 8 },
      7: { x: 158 - x, y: 9, w: 16, h: 8 }
    };
  }
  var SPOTS = {
    dualsense: Object.assign(
      faces(122, 50, [[122, 74], [148, 50], [98, 50], [122, 28]]), cross(37, 50), shoulders(36, 18), {
        8: { x: 51, y: 30, w: 4, h: 9, tag: [52, 17] },
        9: { x: 108, y: 30, w: 4, h: 9, tag: [107, 17] },
        10: { x: 60, y: 69, r: 11 },
        11: { x: 99, y: 69, r: 11 },
        16: { x: 80, y: 60, w: 10, h: 5 },
        17: { x: 80, y: 35, w: 40, h: 20 }
      }),
    xbox: Object.assign(
      faces(119, 49, [[119, 73], [148, 49], [96, 49], [119, 27]]), cross(61, 68), shoulders(38, 24), {
        8: { x: 71, y: 50, r: 4, tag: [70, 42] },
        9: { x: 88, y: 50, r: 4, tag: [89, 42] },
        10: { x: 42, y: 47, r: 11 },
        11: { x: 98, y: 69, r: 11 },
        16: { x: 80, y: 30, r: 6 },
        17: { x: 80, y: 58, w: 9, h: 5 }
      }),
    switchpro: Object.assign(
      faces(120, 49, [[120, 73], [148, 49], [97, 49], [120, 27]]), cross(61, 68), shoulders(40, 24), {
        8: { x: 61, y: 32, r: 4, tag: [71, 32] },
        9: { x: 98, y: 32, r: 4, tag: [88, 32] },
        10: { x: 42, y: 46, r: 11 },
        11: { x: 98, y: 69, r: 11 },
        16: { x: 88, y: 46, r: 4 },
        17: { x: 71, y: 46, w: 7, h: 7 }
      })
  };

  // Numerals three pixels wide and five tall, one string per numeral.
  var DIGITS = [
    '####.##.##.####', '.#.##..#..#.###', '###..#####..###', '###..####..####', '#.##.####..#..#',
    '####..###..####', '####..####.####', '###..#..#..#..#', '####.#####.####', '####.####..####'
  ];

  var prefs = readPrefs();
  var pad = null;       // the controller on show, if one is connected
  var listening = null; // the action waiting for a button
  var looking = null;   // the action under the pointer or the focus
  var held = [];        // buttons down right now
  var returnTo = null;
  var rows = {};

  function readPrefs() {
    try {
      var p = JSON.parse(localStorage.getItem(STORE_KEY));
      if (p && typeof p === 'object') {
        return {
          layout: Pad.FAMILIES.hasOwnProperty(p.layout) ? p.layout : 'auto',
          touch: p.touch === 'on' || p.touch === 'off' ? p.touch : 'auto',
          maps: p.maps && typeof p.maps === 'object' ? p.maps : {}
        };
      }
    } catch (e) {}
    return { layout: 'auto', touch: 'auto', maps: {} };
  }

  function writePrefs() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(prefs));
      return true;
    } catch (e) {
      return false;
    }
  }

  function familyFor(p) {
    if (prefs.layout !== 'auto') return prefs.layout;
    return (p && Pad.detectFamily(p.id)) || FALLBACK;
  }

  function mapFor(p) {
    var family = familyFor(p);
    return Pad.resolveMap(family, prefs.maps[family]);
  }

  function labelOf(action) {
    return Pad.ACTIONS.find(function (a) { return a.id === action; }).label;
  }

  /* ---------- The drawing's numbers ---------- */
  function run(x, y, w, h) {
    return 'M' + x + ' ' + y + 'h' + w + 'v' + (h || 1) + 'h-' + w + 'z';
  }

  function ring(s) {
    var d = '';
    var rx = s.r || s.w / 2;
    var ry = s.r || s.h / 2;
    for (var y = Math.floor(s.y - ry - 3); y <= s.y + ry + 3; y++) {
      for (var x = Math.floor(s.x - rx - 3); x <= s.x + rx + 3; x++) {
        var past = s.r
          ? Math.hypot(x - s.x, y - s.y) - s.r
          : Math.max(Math.abs(x - s.x) - rx, Math.abs(y - s.y) - ry);
        if (past > 0.5 && past <= 2.5) d += run(x, y, 1);
      }
    }
    return d;
  }

  function path(cls, d) {
    var el = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    el.setAttribute('class', cls);
    el.setAttribute('d', d);
    marksEl.appendChild(el);
  }

  function drawMarks() {
    var family = familyFor(pad);
    var map = mapFor(pad);
    var chosen = listening || looking;
    marksEl.textContent = '';
    var spots = SPOTS[family];
    held.forEach(function (n) {
      if (spots[n]) path('pad-mark-ring', ring(spots[n]));
    });
    if (chosen && spots[map[chosen]]) path('pad-mark-ring', ring(spots[map[chosen]]));
    Pad.ACTIONS.forEach(function (a, i) {
      var spot = spots[map[a.id]];
      if (!spot) return;
      var on = chosen === a.id || held.indexOf(map[a.id]) >= 0;
      var digits = String(i + 1);
      var w = digits.length * 4 + 1;
      var at = spot.tag || [spot.x, spot.y];
      var left = Math.round(at[0] - w / 2);
      var top = Math.round(at[1] - 3);
      var ink = '';
      digits.split('').forEach(function (c, k) {
        DIGITS[c].split('').forEach(function (bit, j) {
          if (bit === '#') ink += run(left + 1 + k * 4 + (j % 3), top + 1 + Math.floor(j / 3), 1);
        });
      });
      path('pad-mark-tag' + (on ? ' is-on' : ''), run(left, top, w, 7));
      path('pad-mark-num' + (on ? ' is-on' : ''), ink);
    });
  }

  /* ---------- The words ---------- */
  function statusText() {
    if (!navigator.getGamepads) return 'This browser cannot use controllers.';
    if (!pad) return 'No controller connected. Connect one, then press any button on it.';
    var text = 'Connected: ' + Pad.padName(pad.id) + '.';
    if (prefs.layout === 'auto' && !Pad.detectFamily(pad.id)) {
      text += ' Auto does not know this one, so it uses the Xbox layout.';
    }
    if (pad.mapping !== 'standard') {
      text += ' This browser does not know its button order. Set each button below.';
    }
    return text;
  }

  function setText(el, text) {
    if (el.textContent !== text) el.textContent = text;
  }

  function sync() {
    var family = familyFor(pad);
    var map = mapFor(pad);
    radios.forEach(function (r) { r.checked = r.value === prefs.layout; });
    touchRadios.forEach(function (r) { r.checked = r.value === prefs.touch; });
    setText(statusEl, statusText());
    setText(nameEl, Pad.FAMILIES[family].name);
    if (artEl.getAttribute('src') !== Pad.FAMILIES[family].art) {
      artEl.src = Pad.FAMILIES[family].art;
      artEl.alt = '1-bit drawing of a ' + Pad.FAMILIES[family].name + ', its buttons numbered as in the list';
    }
    Pad.ACTIONS.forEach(function (a) {
      var waiting = listening === a.id;
      rows[a.id].button.classList.toggle('is-listening', waiting);
      setText(rows[a.id].key, waiting ? 'Press a button…' : Pad.buttonName(family, map[a.id]));
    });
    drawMarks();
  }

  function listen(action) {
    listening = listening === action ? null : action;
    noteEl.textContent = listening ? 'Press a button for ' + labelOf(action) + '. Esc keeps it as it was.' : '';
    sync();
  }

  function bind(button) {
    var family = familyFor(pad);
    var action = listening;
    var change = Pad.rebind(mapFor(pad), action, button);
    prefs.maps[family] = change.map;
    listening = null;
    var text = labelOf(action) + ' is now ' + Pad.buttonName(family, button) + '.';
    if (change.traded) {
      text += ' ' + labelOf(change.traded) + ' is now ' + Pad.buttonName(family, change.map[change.traded]) + '.';
    }
    if (!writePrefs()) text += ' This browser cannot save it.';
    noteEl.textContent = text;
    sync();
  }

  function open() {
    if (!panel.hidden) return;
    returnTo = document.activeElement;
    panel.hidden = false;
    cabinet.classList.add('is-mapping');
    document.dispatchEvent(new Event('strata:padopen'));
    toggleBtn.setAttribute('aria-expanded', 'true');
    noteEl.textContent = '';
    sync();
    radios.find(function (r) { return r.checked; }).focus();
  }

  function close() {
    if (panel.hidden) return;
    listening = null;
    looking = null;
    panel.hidden = true;
    cabinet.classList.remove('is-mapping');
    toggleBtn.setAttribute('aria-expanded', 'false');
    var back = returnTo && returnTo !== document.body && returnTo.isConnected ? returnTo : toggleBtn;
    returnTo = null;
    back.focus();
  }

  Pad.ACTIONS.forEach(function (a, i) {
    var li = document.createElement('li');
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'pad-row';
    button.dataset.action = a.id;
    var no = document.createElement('span');
    no.className = 'pad-row-no';
    no.setAttribute('aria-hidden', 'true');
    no.textContent = i + 1;
    var name = document.createElement('span');
    name.className = 'pad-row-name';
    name.textContent = a.label;
    var key = document.createElement('span');
    key.className = 'pad-row-key';
    button.append(no, name, ' ', key);
    button.addEventListener('click', function () { listen(a.id); });
    function look() { looking = a.id; drawMarks(); }
    function leave() { if (looking === a.id) { looking = null; drawMarks(); } }
    button.addEventListener('pointerenter', look);
    button.addEventListener('pointerleave', leave);
    button.addEventListener('focus', look);
    button.addEventListener('blur', leave);
    li.appendChild(button);
    listEl.appendChild(li);
    rows[a.id] = { button: button, key: key };
  });

  radios.forEach(function (r) {
    r.addEventListener('change', function () {
      prefs.layout = r.value;
      listening = null;
      noteEl.textContent = writePrefs() ? '' : 'This browser cannot save the layout.';
      sync();
    });
  });
  touchRadios.forEach(function (r) {
    r.addEventListener('change', function () {
      prefs.touch = r.value;
      noteEl.textContent = writePrefs() ? '' : 'This browser cannot save it.';
      document.dispatchEvent(new Event('strata:touchchange'));
    });
  });
  resetBtn.addEventListener('click', function () {
    var family = familyFor(pad);
    delete prefs.maps[family];
    listening = null;
    writePrefs();
    noteEl.textContent = 'Defaults restored for ' + Pad.FAMILIES[family].name + '.';
    sync();
  });
  toggleBtn.addEventListener('click', function () {
    if (panel.hidden) open();
    else close();
  });
  closeBtn.addEventListener('click', close);

  window.StrataPadPanel = {
    el: panel,
    isOpen: function () { return !panel.hidden; },
    isListening: function () { return listening !== null; },
    toggle: function () { toggleBtn.click(); },
    // Esc: first let go of the action waiting for a button, then close.
    escape: function () {
      if (listening) listen(listening);
      else close();
    },
    bind: bind,
    mapFor: mapFor,
    // Whether to show the on-screen buttons: 'auto', 'on', or 'off'.
    touch: function () { return prefs.touch; },
    // The controller to show, and which of its buttons are down.
    show: function (p, down) {
      var changed = (p && p.id) !== (pad && pad.id) || (p && p.mapping) !== (pad && pad.mapping);
      pad = p;
      if (panel.hidden) return;
      if (changed) sync();
      if (down.join() !== held.join()) {
        held = down;
        drawMarks();
      }
    }
  };
})();
