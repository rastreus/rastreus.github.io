// The on-screen buttons without a browser. Run: node --test game/tests/touch.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const Pad = require('../web/strata-pad.js');
const Touch = require('../web/strata-touch.js');

const PACE = { first: 190, then: 190 };
const SCREENS = ['title', 'overworld', 'dialogue', 'battle', 'menu', 'victory', 'settings'];

// A deck and the reader that reads it, already at rest, as the page sets them up.
function setup() {
  const deck = Touch.createDeck();
  const reader = Pad.createReader();
  reader.read(deck.pad(), Touch.MAP, 0, PACE);
  return { deck, read: now => reader.read(deck.pad(), Touch.MAP, now, PACE).actions };
}

function tap(button, screen) {
  const { deck, read } = setup();
  deck.press(1, button);
  return read(1).map(action => Pad.commandFor(action, screen));
}

test('each on-screen button gives its command in the open country', () => {
  const commands = {
    up: { ui: 'Walk', dir: 'Up' }, down: { ui: 'Walk', dir: 'Down' },
    left: { ui: 'Walk', dir: 'Left' }, right: { ui: 'Walk', dir: 'Right' },
    a: { game: 'Confirm' }, b: { game: 'Cancel' },
    start: { game: 'OpenMenu' }, select: { game: { MenuTab: 0 } }
  };
  assert.deepEqual(Object.keys(commands), Object.keys(Touch.BUTTONS));
  for (const [button, command] of Object.entries(commands)) {
    assert.deepEqual(tap(button, 'overworld'), [command], button);
  }
});

test('on every screen a button does what a controller’s does', () => {
  const map = Pad.defaultMap('xbox');
  for (const [button, action] of Object.entries(Touch.BUTTONS)) {
    const reader = Pad.createReader();
    const real = down => ({ connected: true, axes: [0, 0], buttons: Array.from({ length: 18 }, (_, i) => ({ pressed: down === i, value: 0 })) });
    reader.read(real(-1), map, 0, PACE);
    const actions = reader.read(real(map[action]), map, 1, PACE).actions;
    for (const screen of SCREENS) {
      assert.deepEqual(tap(button, screen), actions.map(a => Pad.commandFor(a, screen)), `${button} on ${screen}`);
    }
  }
  assert.deepEqual(tap('b', 'battle'), [{ ui: 'Back' }], 'B never flees by itself');
});

test('a direction held keeps walking while A is tapped with another finger', () => {
  const { deck, read } = setup();
  deck.steer(1, 0.7, 0);
  assert.deepEqual(read(10), ['right']);
  deck.press(2, 'a');
  assert.deepEqual(read(50), ['confirm']);
  assert.deepEqual(read(100), [], 'A does not repeat');
  deck.release(2);
  assert.deepEqual(read(150), []);
  assert.deepEqual(read(200), ['right'], 'still walking');
  deck.press(3, 'a');
  assert.deepEqual(read(390), ['right', 'confirm'], 'both in one read');
  deck.release(1);
  assert.deepEqual(read(600), []);
});

test('a thumb slides across the D-pad without lifting', () => {
  const { deck, read } = setup();
  assert.equal(deck.steer(1, 0.1, -0.1), null, 'the middle is no direction');
  assert.deepEqual(read(10), []);
  assert.equal(deck.steer(1, 0.34, 0), 'right', 'an arm begins a third of the way out');
  assert.deepEqual(read(20), ['right']);
  assert.equal(deck.steer(1, 0.6, 0.65), 'right', 'a near diagonal keeps its direction');
  assert.equal(deck.steer(1, 0.1, 0.8), 'down');
  assert.deepEqual(read(30), ['down']);
  assert.equal(deck.steer(1, 0.2, 2.5), 'down', 'past the edge is still held');
  assert.equal(deck.steer(1, 0, 0), null);
  assert.deepEqual(read(400), [], 'back to the middle, at rest');
  assert.ok(deck.isTouched());
});

test('a button shows as down for exactly as long as a finger is on it', () => {
  const { deck, read } = setup();
  deck.press(1, 'b');
  deck.press(2, 'b');
  assert.ok(deck.isDown('b'));
  deck.release(1);
  assert.ok(deck.isDown('b'), 'the other finger still holds it');
  deck.release(2);
  assert.ok(!deck.isDown('b'));
  deck.steer(3, 0, -1);
  assert.ok(deck.isDown('up') && !deck.isDown('down'));
  assert.deepEqual(read(5), ['up']);
  deck.clear();
  assert.ok(!deck.isDown('up') && !deck.isTouched());
  assert.deepEqual(read(1000), [], 'nothing sticks after the page loses the fingers');
});

test('an unknown button is no button', () => {
  const { deck, read } = setup();
  for (const name of ['turbo', '', null, undefined, 'toString']) deck.press(1, name);
  deck.release(99);
  assert.ok(!deck.isTouched());
  assert.deepEqual(read(5), []);
});

test('a player’s own controller layout does not move the on-screen buttons', () => {
  Pad.rebind(Touch.MAP, 'confirm', 1);
  assert.deepEqual(Touch.MAP, Pad.defaultMap('xbox'));
});

test('the buttons show on touch devices, and elsewhere only when asked for', () => {
  assert.equal(Touch.isShown('auto', true), true);
  assert.equal(Touch.isShown('auto', false), false);
  assert.equal(Touch.isShown(undefined, true), true);
  assert.equal(Touch.isShown('on', false), true);
  assert.equal(Touch.isShown('off', true), false);
});

test('rolling between A and B releases the old key and leaves the other thumb alone', () => {
  const { deck, read } = setup();
  deck.press(1, 'a');
  deck.steer(2, 1, 0);
  assert.deepEqual(read(1), ['right', 'confirm']);
  deck.slide(1, null);
  assert.ok(deck.tracks(1) && !deck.isDown('a'));
  assert.deepEqual(read(2), []);
  deck.slide(1, 'b');
  assert.deepEqual(read(3), ['back']);
  deck.slide(1, 'b');
  assert.deepEqual(read(4), []);
  deck.slide(1, 'start');
  assert.deepEqual(read(5), []);
  assert.ok(!deck.isDown('b') && deck.isDown('right'));
  deck.slide(1, 'a');
  assert.deepEqual(read(6), ['confirm']);
  assert.deepEqual(read(191), ['right']);
});

test('a late move cannot revive a released or cancelled touch', () => {
  const { deck, read } = setup();
  deck.press(1, 'a');
  deck.press(2, 'a');
  assert.deepEqual(read(1), ['confirm']);
  deck.release(1);
  deck.slide(1, 'b');
  assert.ok(!deck.tracks(1) && deck.isDown('a'));
  assert.deepEqual(read(2), []);
  deck.clear();
  deck.slide(2, 'b');
  assert.ok(!deck.isTouched());
  assert.deepEqual(read(3), []);
});
