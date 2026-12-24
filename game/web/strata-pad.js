/* strata-pad.js — what a controller means to Strata.
   Gamepad state goes in, game commands come out. Nothing here touches the page,
   so `node --test game/tests/gamepad.test.js` can exercise all of it. */
(function (root) {
  // Button numbers are the W3C standard layout, which goes by position:
  // 0 is always the bottom face button, 1 the right, 2 the left, 3 the top.
  var FAMILIES = {
    dualsense: {
      name: 'PlayStation 5 DualSense',
      art: 'game/web/pad-dualsense.svg',
      buttons: ['Cross', 'Circle', 'Square', 'Triangle', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3',
        'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'PS button', 'Touchpad']
    },
    xbox: {
      name: 'Xbox controller',
      art: 'game/web/pad-xbox.svg',
      buttons: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'Left stick press', 'Right stick press',
        'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Xbox button', 'Share']
    },
    switchpro: {
      name: 'Nintendo Switch Pro Controller',
      art: 'game/web/pad-switch-pro.svg',
      buttons: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+', 'Left stick press', 'Right stick press',
        'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'HOME', 'Capture']
    }
  };

  // Everything a controller can ask for, in the order the settings list it.
  var ACTIONS = [
    { id: 'up', label: 'Forward' },
    { id: 'down', label: 'Step back' },
    { id: 'left', label: 'Turn left' },
    { id: 'right', label: 'Turn right' },
    { id: 'confirm', label: 'Confirm' },
    { id: 'back', label: 'Back' },
    { id: 'menu', label: 'Menu' },
    { id: 'party', label: 'Party' },
    { id: 'bag', label: 'Bag' },
    { id: 'bestiary', label: 'Bestiary' },
    { id: 'journal', label: 'Journal' },
    { id: 'prev', label: 'Previous tab' },
    { id: 'next', label: 'Next tab' },
    { id: 'save', label: 'Save' },
    { id: 'sound', label: 'Sound' },
    { id: 'controls', label: 'Controller' }
  ];

  var DIRS = { up: 'Up', down: 'Down', left: 'Left', right: 'Right' };
  var TABS = { party: 0, bag: 1, journal: 3 }; // the menu's own pages
  var MAX_BUTTON = 31;

  // The stick must pass ENGAGE to count and fall under RELEASE to let go, so a
  // worn or resting stick never walks and a held one never stutters.
  var ENGAGE = 0.5;
  var RELEASE = 0.35;
  var TURN = 1.25; // how far past the held axis the other must go to turn

  // Milliseconds before a held direction repeats, then between repeats.
  var WALK = { first: 190, then: 190, turn: { first: 340, then: 260 } }; // a look round is slower than a step
  var CHOOSE = { first: 400, then: 150 };

  function defaultMap(family) {
    var map = {
      up: 12, down: 13, left: 14, right: 15,
      confirm: 0, back: 1, menu: 9,
      party: 3, bag: 2, bestiary: 6, journal: 7,
      prev: 4, next: 5, save: 10, sound: 11, controls: 8
    };
    // Nintendo prints A on the right and confirms with it.
    if (family === 'switchpro') {
      map.confirm = 1;
      map.back = 0;
    }
    return map;
  }

  // Which family an id names, or null. Chrome and Edge write the USB vendor as
  // "Vendor: 054c", Firefox leads with "054c-" (or "54c-"), Safari gives a name only.
  function detectFamily(id) {
    var s = String(id || '').toLowerCase();
    var vendor = (s.match(/vendor:\s*([0-9a-f]{4})/) || s.match(/^0*([0-9a-f]{3,4})-0*[0-9a-f]{1,4}-/) || [])[1];
    vendor = vendor && ('000' + vendor).slice(-4);
    if (vendor === '054c') return 'dualsense';
    if (vendor === '057e') return 'switchpro';
    if (vendor === '045e') return 'xbox';
    if (/dualsense|dualshock|playstation|\bps[45]\b/.test(s)) return 'dualsense';
    if (/nintendo|switch|joy-?con|^pro controller/.test(s)) return 'switchpro';
    if (/xbox|xinput/.test(s)) return 'xbox';
    return null;
  }

  // The pad's name without the browser's bookkeeping around it.
  function padName(id) {
    return String(id || '')
      .replace(/\s*\((?:[^()]*\b(?:vendor|standard gamepad)\b[^()]*)\)\s*$/i, '')
      .replace(/^[0-9a-f]{1,4}-[0-9a-f]{1,4}-/i, '')
      .replace(/ (?:extended )?gamepad$/i, '')
      .trim() || 'Controller';
  }

  function buttonName(family, index) {
    return FAMILIES[family].buttons[index] || 'Button ' + index;
  }

  function validButton(n) {
    return typeof n === 'number' && n >= 0 && n <= MAX_BUTTON && n % 1 === 0;
  }

  // A saved map is trusted only whole: every action on a button of its own.
  function resolveMap(family, saved) {
    if (saved && typeof saved === 'object') {
      var used = {};
      var map = {};
      var whole = ACTIONS.every(function (a) {
        var n = saved[a.id];
        if (!validButton(n) || used[n]) return false;
        used[n] = true;
        map[a.id] = n;
        return true;
      });
      if (whole) return map;
    }
    return defaultMap(family);
  }

  // Put an action on a button. If the button was taken, the two trade places,
  // so nothing is ever left without a button.
  function rebind(map, action, button) {
    var next = {};
    ACTIONS.forEach(function (a) { next[a.id] = map[a.id]; });
    if (!(action in next) || !validButton(button)) return { map: next, traded: null };
    var traded = null;
    ACTIONS.forEach(function (a) {
      if (a.id !== action && next[a.id] === button) traded = a.id;
    });
    if (traded) next[traded] = next[action];
    next[action] = button;
    return { map: next, traded: traded };
  }

  function isDown(button) {
    if (!button) return false;
    if (typeof button === 'number') return button >= 0.5;
    return Boolean(button.pressed) || button.value >= 0.5;
  }

  function stickDir(axes, held) {
    var x = Number(axes && axes[0]) || 0;
    var y = Number(axes && axes[1]) || 0;
    var ax = Math.abs(x);
    var ay = Math.abs(y);
    if (held) {
      var along = { up: -y, down: y, left: -x, right: x }[held];
      var across = held === 'up' || held === 'down' ? ax : ay;
      if (along >= RELEASE && across <= along * TURN) return held;
    }
    if (Math.max(ax, ay) < ENGAGE) return null;
    if (ax > ay) return x < 0 ? 'left' : 'right';
    return y < 0 ? 'up' : 'down';
  }

  // Remembers one controller between frames, and says what is new.
  function createReader() {
    var held = null; // null until first read: what is already down is not a press
    var stick = null;
    var dir = null;
    var repeatAt = 0;

    function reset() {
      held = null;
      stick = null;
      dir = null;
      repeatAt = 0;
    }

    return {
      reset: reset,

      // Stop a held direction from repeating until it is let go.
      settle: function () { repeatAt = Infinity; },

      // Returns { pressed: [button numbers], actions: [action ids] }, both new
      // since the last read. A missing or disconnected pad gives neither.
      read: function (pad, map, now, pace) {
        if (!pad || pad.connected === false || !pad.buttons) {
          reset();
          return { pressed: [], actions: [] };
        }
        var fresh = held === null;
        var was = held || {};
        var down = {};
        var pressed = [];
        for (var i = 0; i < pad.buttons.length; i++) {
          if (!isDown(pad.buttons[i])) continue;
          down[i] = true;
          if (!was[i]) pressed.push(i);
        }
        held = down;
        stick = stickDir(pad.axes, stick);

        // The newest direction button wins, then one still held, then the stick.
        var last = dir;
        dir = null;
        Object.keys(DIRS).forEach(function (d) {
          var n = map[d];
          if (down[n] && (!dir || d === last)) dir = d;
        });
        Object.keys(DIRS).forEach(function (d) {
          if (!fresh && pressed.indexOf(map[d]) >= 0) dir = d;
        });
        if (!dir) dir = stick;

        if (fresh) {
          repeatAt = Infinity;
          return { pressed: [], actions: [] };
        }

        var actions = [];
        var beat = pace.turn && (dir === 'left' || dir === 'right') ? pace.turn : pace;
        if (dir && dir !== last) {
          actions.push(dir);
          repeatAt = now + beat.first;
        } else if (dir && now >= repeatAt) {
          actions.push(dir);
          repeatAt = now + beat.then;
        }
        ACTIONS.forEach(function (a) {
          if (!DIRS[a.id] && pressed.indexOf(map[a.id]) >= 0) actions.push(a.id);
        });
        return { pressed: pressed, actions: actions };
      }
    };
  }

  // What an action means on the screen that is up. The answer is one of the
  // game's own commands under `game`, or something for the page to do under `ui`:
  // Walk (in the open country: forward, back, or a turn to either side), Focus (step to the next control), Press (use it), Back, Save, Sound, Controls,
  // Bestiary (open or close it). The Bestiary lies over everything else.
  function commandFor(action, screen) {
    if (action === 'controls') return screen === 'bestiary' ? null : { ui: 'Controls' };
    if (action === 'sound') return { ui: 'Sound' };
    var dir = DIRS[action];

    if (screen === 'bestiary') {
      if (dir) return { ui: 'Focus', dir: dir };
      return { confirm: { ui: 'Press' }, back: { ui: 'Back' }, bestiary: { ui: 'Bestiary' } }[action] || null;
    }
    if (screen === 'settings') {
      if (dir) return { ui: 'Focus', dir: dir };
      if (action === 'confirm') return { ui: 'Press' };
      return action === 'back' ? { ui: 'Controls' } : null;
    }
    if (action === 'bestiary') return { ui: 'Bestiary' };
    if (action === 'save') return screen === 'title' ? null : { ui: 'Save' };

    if (screen === 'title') {
      // Left and right turn the creature on the title (the app does that
      // itself); up and down walk the strip, confirm presses its chip.
      if (action === 'up' || action === 'down') return { ui: 'Choose', dir: dir };
      if (action === 'confirm') return { ui: 'Activate' };
      return null;
    }
    if (screen === 'overworld' || screen === 'dialogue') {
      // In the open country a direction is the traveller's own: ahead, back, or a look to one
      // side, and which of the game's steps that is, if any, depends on the way she faces.
      if (dir) return screen === 'overworld' ? { ui: 'Walk', dir: dir } : { game: { Move: dir } };
      if (action === 'confirm') return { game: 'Confirm' };
      if (action === 'back') return { game: 'Cancel' };
    } else {
      // The screens that carry the command strip: a direction walks its
      // cursor, confirm presses the chip it rests on, back steps out.
      if (dir) return { ui: 'Choose', dir: dir };
      if (action === 'confirm') return { ui: 'Activate' };
      if (action === 'back') return { ui: 'Back' };
    }
    if (screen === 'overworld' || screen === 'menu') {
      if (action === 'menu') return { game: 'OpenMenu' };
      if (action in TABS) return { game: { MenuTab: TABS[action] } };
      if (screen === 'menu' && action === 'prev') return { game: { Move: 'Left' } };
      if (screen === 'menu' && action === 'next') return { game: { Move: 'Right' } };
    }
    return null;
  }

  function paceFor(screen) {
    return screen === 'overworld' ? WALK : CHOOSE;
  }

  // Which of `boxes` lies next in a direction from the one at `from`, or -1.
  // Left and right follow reading order past the end of a row, as text does.
  function nextBox(boxes, from, dir) {
    var here = boxes[from];
    if (!here) return boxes.length ? 0 : -1;
    var across = dir === 'Left' || dir === 'Right';
    var sign = dir === 'Left' || dir === 'Up' ? -1 : 1;
    var best = -1;
    var bestScore = Infinity;
    boxes.forEach(function (b, i) {
      if (i === from) return;
      var overlap = across
        ? Math.min(here.bottom, b.bottom) - Math.max(here.top, b.top)
        : Math.min(here.right, b.right) - Math.max(here.left, b.left);
      var gap = across
        ? sign * ((b.left + b.right) - (here.left + here.right)) / 2
        : (sign > 0 ? b.top - here.bottom : here.top - b.bottom);
      if (across ? (gap <= 0 || overlap <= 0) : gap < -1) return;
      // Between two just as near, the one more squarely in line.
      var score = gap + (across ? 0 : 2 * Math.max(0, -overlap) +
        Math.abs((b.left + b.right) - (here.left + here.right)) / 1000);
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    });
    if (best < 0 && across) {
      var step = from + sign;
      return step >= 0 && step < boxes.length ? step : -1;
    }
    return best;
  }

  var api = {
    FAMILIES: FAMILIES,
    ACTIONS: ACTIONS,
    defaultMap: defaultMap,
    detectFamily: detectFamily,
    padName: padName,
    buttonName: buttonName,
    resolveMap: resolveMap,
    rebind: rebind,
    stickDir: stickDir,
    createReader: createReader,
    commandFor: commandFor,
    paceFor: paceFor,
    nextBox: nextBox
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.StrataPad = api;
})(typeof window === 'object' ? window : this);
