/* strata-touch.js — the on-screen buttons, as one more controller.
   Fingers go in, a Gamepad-shaped object comes out, and strata-pad.js reads that
   as it reads any other controller, so a button means the same thing on glass.
   Nothing here touches the page: `node --test game/tests/touch.test.js`. */
(function (root) {
  var Pad = typeof module === 'object' && module.exports ? require('./strata-pad.js') : root.StrataPad;

  // What each button is for, by the name printed on it. Bag, Bestiary, and
  // Journal are in the action bar and one tab away from Party.
  var BUTTONS = {
    up: 'up', down: 'down', left: 'left', right: 'right',
    a: 'confirm', b: 'back', start: 'menu', select: 'party'
  };

  // Which button number stands for which action. Only this file and the reader
  // see the numbers; a player's own controller layout has no say here.
  var MAP = Pad.defaultMap('xbox');
  var COUNT = 18;

  // The D-pad is three cells across, so its arms begin a third of the way out.
  // The stick engages at half: this makes the two agree.
  var ARM = 1.5;

  function createDeck() {
    var fingers = {}; // pointer id -> the button under it, or null between arms

    return {
      press: function (id, button) {
        if (BUTTONS.hasOwnProperty(button)) fingers[id] = button;
      },

      // A finger on the D-pad, from its centre, where 1 is the edge. It may slide
      // from arm to arm, or past the edge, without lifting. Returns the arm.
      steer: function (id, x, y) {
        fingers[id] = Pad.stickDir([x * ARM, y * ARM], fingers[id] || null);
        return fingers[id];
      },

      release: function (id) { delete fingers[id]; },
      clear: function () { fingers = {}; },
      isTouched: function () { return Object.keys(fingers).length > 0; },

      isDown: function (button) {
        return Object.keys(fingers).some(function (id) { return fingers[id] === button; });
      },

      pad: function () {
        var buttons = [];
        for (var i = 0; i < COUNT; i++) buttons.push({ pressed: false, value: 0 });
        Object.keys(fingers).forEach(function (id) {
          if (fingers[id]) buttons[MAP[BUTTONS[fingers[id]]]] = { pressed: true, value: 1 };
        });
        return { id: 'Touch controls', connected: true, mapping: 'standard', buttons: buttons, axes: [0, 0] };
      }
    };
  }

  // Auto follows the device: shown where a finger is the main pointer.
  function isShown(setting, coarse) {
    return setting === 'on' || (setting !== 'off' && Boolean(coarse));
  }

  var api = { BUTTONS: BUTTONS, MAP: MAP, createDeck: createDeck, isShown: isShown };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.StrataTouch = api;
})(typeof window === 'object' ? window : this);
