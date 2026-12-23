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
    var fingers = new Map(); // pointer id -> button, or null between buttons

    return {
      press: function (id, button) {
        if (BUTTONS.hasOwnProperty(button)) fingers.set(id, button);
      },

      // A captured finger can roll between A and B. Sliding off releases the
      // button, but must never open the menu or turn into a new touch.
      slide: function (id, button) {
        if (!fingers.has(id)) return;
        fingers.set(id, button === 'a' || button === 'b' ? button : null);
      },

      // A finger on the D-pad, from its centre, where 1 is the edge. It may slide
      // from arm to arm, or past the edge, without lifting. Returns the arm.
      steer: function (id, x, y) {
        var arm = Pad.stickDir([x * ARM, y * ARM], fingers.get(id));
        fingers.set(id, arm);
        return arm;
      },

      release: function (id) { fingers.delete(id); },
      clear: function () { fingers.clear(); },
      tracks: function (id) { return fingers.has(id); },
      isTouched: function () { return fingers.size > 0; },

      isDown: function (button) {
        for (var down of fingers.values()) if (down === button) return true;
        return false;
      },

      pad: function () {
        var buttons = [];
        for (var i = 0; i < COUNT; i++) buttons.push({ pressed: false, value: 0 });
        fingers.forEach(function (down) {
          if (down) buttons[MAP[BUTTONS[down]]] = { pressed: true, value: 1 };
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
