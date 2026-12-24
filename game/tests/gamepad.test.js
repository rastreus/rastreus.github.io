// The controller layer without a browser. Run: node --test game/tests/gamepad.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const Pad = require('../web/strata-pad.js');

const FAMILIES = ['dualsense', 'xbox', 'switchpro'];
const PACE = { first: 190, then: 190 };

function pad(down = [], axes = [0, 0, 0, 0], extra = {}) {
  const buttons = Array.from({ length: 18 }, (_, i) => ({
    pressed: down.includes(i), value: down.includes(i) ? 1 : 0
  }));
  return { id: 'Test pad', index: 0, connected: true, mapping: 'standard', buttons, axes, ...extra };
}

// Press one button on a rested pad, and return the commands it gives on a screen.
function press(button, map, screen) {
  const reader = Pad.createReader();
  reader.read(pad(), map, 0, PACE);
  return reader.read(pad([button]), map, 16, PACE).actions.map(a => Pad.commandFor(a, screen));
}

// The button a family prints a name on.
function named(family, name) {
  const i = Pad.FAMILIES[family].buttons.indexOf(name);
  assert.ok(i >= 0, `${family} has no ${name}`);
  return i;
}

test('each family’s default buttons give the right commands', () => {
  const printed = {
    dualsense: ['Cross', 'Circle', 'Options', 'Triangle', 'Square', 'L2', 'R2', 'L3', 'R3', 'Create'],
    xbox: ['A', 'B', 'Menu', 'Y', 'X', 'LT', 'RT', 'Left stick press', 'Right stick press', 'View'],
    switchpro: ['A', 'B', '+', 'X', 'Y', 'ZL', 'ZR', 'Left stick press', 'Right stick press', '−']
  };
  const commands = [
    { game: 'Confirm' }, { game: 'Cancel' }, { game: 'OpenMenu' },
    { game: { MenuTab: 0 } }, { game: { MenuTab: 1 } }, { ui: 'Bestiary' }, { game: { MenuTab: 3 } },
    { ui: 'Save' }, { ui: 'Sound' }, { ui: 'Controls' }
  ];
  for (const family of FAMILIES) {
    const map = Pad.defaultMap(family);
    printed[family].forEach((name, i) => {
      assert.deepEqual(press(named(family, name), map, 'overworld'), [commands[i]], `${family} ${name}`);
    });
    for (const dir of ['Up', 'Down', 'Left', 'Right']) {
      const button = named(family, 'D-pad ' + dir.toLowerCase());
      assert.deepEqual(press(button, map, 'overworld'), [{ ui: 'Walk', dir }], 'which step that is, if any, is the way she faces');
      assert.deepEqual(press(button, map, 'dialogue'), [{ game: { Move: dir } }]);
      assert.deepEqual(press(button, map, 'battle'), [{ ui: 'Choose', dir }]);
    }
    const [l, r] = { dualsense: ['L1', 'R1'], xbox: ['LB', 'RB'], switchpro: ['L', 'R'] }[family];
    assert.deepEqual(press(named(family, l), map, 'menu'), [{ game: { Move: 'Left' } }]);
    assert.deepEqual(press(named(family, r), map, 'menu'), [{ game: { Move: 'Right' } }]);
  }
});

test('Nintendo’s A and B, X and Y sit where Nintendo prints them', () => {
  // Position 0 is the bottom button, 1 the right, 2 the left, 3 the top.
  assert.deepEqual(Pad.FAMILIES.xbox.buttons.slice(0, 4), ['A', 'B', 'X', 'Y']);
  assert.deepEqual(Pad.FAMILIES.switchpro.buttons.slice(0, 4), ['B', 'A', 'Y', 'X']);
  assert.deepEqual(Pad.FAMILIES.dualsense.buttons.slice(0, 4), ['Cross', 'Circle', 'Square', 'Triangle']);
});

test('every action has a button of its own in every default map', () => {
  for (const family of FAMILIES) {
    const map = Pad.defaultMap(family);
    const used = Pad.ACTIONS.map(a => map[a.id]);
    assert.equal(new Set(used).size, Pad.ACTIONS.length);
    used.forEach(n => assert.ok(Pad.FAMILIES[family].buttons[n]));
  }
});

test('a remapped button wins over the default, and the two trade places', () => {
  for (const family of FAMILIES) {
    const base = Pad.defaultMap(family);
    const { map, traded } = Pad.rebind(base, 'confirm', base.bag);
    assert.equal(traded, 'bag');
    // Through storage and back, as the page does it.
    const saved = Pad.resolveMap(family, JSON.parse(JSON.stringify(map)));
    assert.deepEqual(press(base.bag, saved, 'overworld'), [{ game: 'Confirm' }]);
    assert.deepEqual(press(base.confirm, saved, 'overworld'), [{ game: { MenuTab: 1 } }]);
    assert.deepEqual(base, Pad.defaultMap(family), 'defaults must not change');
  }
  // A free button trades with nothing, and the old one goes quiet.
  const free = Pad.rebind(Pad.defaultMap('xbox'), 'confirm', 17);
  assert.equal(free.traded, null);
  assert.deepEqual(press(17, free.map, 'overworld'), [{ game: 'Confirm' }]);
  assert.deepEqual(press(0, free.map, 'overworld'), []);
  // A direction can move too, and still walks.
  const walk = Pad.rebind(Pad.defaultMap('xbox'), 'up', 3).map;
  assert.deepEqual(press(3, walk, 'overworld'), [{ ui: 'Walk', dir: 'Up' }]);
});

test('a damaged saved map falls back to the defaults', () => {
  const good = Pad.defaultMap('xbox');
  const { up, ...missing } = good;
  for (const bad of [null, 'x', [], {}, missing, { ...good, up: -1 }, { ...good, up: 1.5 },
    { ...good, up: '12' }, { ...good, up: good.down }, { ...good, up: 99 }]) {
    assert.deepEqual(Pad.resolveMap('xbox', bad), good);
  }
});

test('the stick has a deadzone and does not flutter at its edge', () => {
  const map = Pad.defaultMap('xbox');
  const reader = Pad.createReader();
  let now = 0;
  const push = (x, y) => reader.read(pad([], [x, y]), map, now += 16, PACE).actions;
  push(0, 0);
  assert.deepEqual(push(0.12, -0.2), [], 'drift');
  assert.deepEqual(push(0.49, 0), [], 'just inside');
  assert.deepEqual(push(0.6, 0.1), ['right']);
  assert.deepEqual(push(0.45, 0), [], 'still held, not a second step');
  assert.deepEqual(push(0.52, 0), [], 'nor on the way back out');
  assert.deepEqual(push(0.7, 0.75), [], 'a near diagonal keeps its direction');
  assert.deepEqual(push(0.2, 0.9), ['down']);
  assert.deepEqual(push(0, 0), []);
  assert.deepEqual(push(0, -1), ['up']);
  assert.deepEqual(push(NaN, undefined), [], 'nonsense is rest');
});

test('a held direction repeats at its pace; a held button does not', () => {
  const map = Pad.defaultMap('xbox');
  const reader = Pad.createReader();
  reader.read(pad(), map, 0, PACE);
  let steps = 0;
  let confirms = 0;
  for (let now = 10; now <= 1010; now += 10) {
    const { actions } = reader.read(pad([0, 15]), map, now, PACE);
    steps += actions.filter(a => a === 'right').length;
    confirms += actions.filter(a => a === 'confirm').length;
  }
  assert.equal(steps, 6); // once, then every 190ms
  assert.equal(confirms, 1);
  reader.settle();
  assert.deepEqual(reader.read(pad([0, 15]), map, 9999, PACE).actions, [], 'settled until released');
  reader.read(pad(), map, 10015, PACE);
  assert.deepEqual(reader.read(pad([15]), map, 10031, PACE).actions, ['right']);
});

test('in the open country a held direction walks at one pace and looks round at a slower', () => {
  const map = Pad.defaultMap('xbox'), pace = Pad.paceFor('overworld');
  const held = button => {
    const reader = Pad.createReader(), at = [];
    reader.read(pad(), map, 0, pace);
    for (let now = 10; now <= 1010; now += 10) if (reader.read(pad([button]), map, now, pace).actions.length) at.push(now);
    return at;
  };
  const walked = held(12), looked = held(15);
  assert.equal(walked.length, 6);
  assert.deepEqual(looked, [10, 350, 610, 870], 'a tap is one quarter, and there is time to stop at the next');
});

test('a disconnect does nothing, and coming back presses nothing', () => {
  const map = Pad.defaultMap('dualsense');
  const reader = Pad.createReader();
  const none = { pressed: [], actions: [] };
  reader.read(pad(), map, 0, PACE);
  assert.deepEqual(reader.read(pad([15]), map, 16, PACE).actions, ['right']);
  for (const gone of [null, undefined, pad([0, 15], [1, 0], { connected: false }), {}]) {
    assert.deepEqual(reader.read(gone, map, 5000, PACE), none);
  }
  assert.deepEqual(reader.read(pad([0, 15]), map, 6000, PACE), none, 'what is already down is not a press');
  reader.read(pad(), map, 6016, PACE);
  assert.deepEqual(reader.read(pad([0]), map, 6032, PACE).actions, ['confirm']);
});

test('triggers count from halfway', () => {
  const map = Pad.defaultMap('xbox');
  const reader = Pad.createReader();
  const pull = value => {
    const p = pad();
    p.buttons[6] = { pressed: false, value };
    return reader.read(p, map, 0, PACE).actions;
  };
  pull(0);
  assert.deepEqual(pull(0.3), []);
  assert.deepEqual(pull(0.8), ['bestiary']);
});

test('ids name their family where the browser gives them', () => {
  const ids = {
    'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)': ['dualsense', 'DualSense Wireless Controller'],
    '54c-ce6-DualSense Wireless Controller': ['dualsense', 'DualSense Wireless Controller'],
    'DualSense Wireless Controller Extended Gamepad': ['dualsense', 'DualSense Wireless Controller'],
    'Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)': ['dualsense', 'Wireless Controller'],
    'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)': ['xbox', 'Xbox Wireless Controller'],
    'Xbox 360 Controller (XInput STANDARD GAMEPAD)': ['xbox', 'Xbox 360 Controller'],
    '045e-02ea-Microsoft Controller': ['xbox', 'Microsoft Controller'],
    'xinput': ['xbox', 'xinput'],
    'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)': ['switchpro', 'Pro Controller'],
    '057e-2009-Pro Controller': ['switchpro', 'Pro Controller'],
    'Pro Controller Extended Gamepad': ['switchpro', 'Pro Controller'],
    'Twin USB Joystick (Vendor: 0810 Product: 0001)': [null, 'Twin USB Joystick'],
    '': [null, 'Controller']
  };
  for (const [id, [family, name]] of Object.entries(ids)) {
    assert.equal(Pad.detectFamily(id), family, id);
    assert.equal(Pad.padName(id), name, id);
  }
});

test('buttons stay quiet on screens where they mean nothing', () => {
  assert.equal(Pad.commandFor('save', 'title'), null);
  assert.equal(Pad.commandFor('back', 'title'), null);
  for (const screen of ['title', 'dialogue', 'battle', 'victory', 'settings']) {
    for (const action of ['menu', 'party', 'bag', 'journal', 'prev', 'next']) {
      assert.equal(Pad.commandFor(action, screen), null, `${action} on ${screen}`);
    }
  }
  assert.equal(Pad.commandFor('bestiary', 'settings'), null);
  assert.deepEqual(Pad.commandFor('back', 'settings'), { ui: 'Controls' });
  assert.deepEqual(Pad.commandFor('back', 'battle'), { ui: 'Back' }, 'back never flees by itself');
});

test('the Bestiary opens over any scene, and nothing reaches the game through it', () => {
  for (const screen of ['title', 'overworld', 'dialogue', 'battle', 'menu', 'victory', 'bestiary']) {
    assert.deepEqual(Pad.commandFor('bestiary', screen), { ui: 'Bestiary' }, screen);
  }
  for (const { id } of Pad.ACTIONS) {
    const cmd = Pad.commandFor(id, 'bestiary');
    assert.ok(!cmd || !cmd.game, id);
  }
  assert.deepEqual(Pad.commandFor('back', 'bestiary'), { ui: 'Back' });
  assert.deepEqual(Pad.commandFor('confirm', 'bestiary'), { ui: 'Press' });
  assert.deepEqual(Pad.commandFor('down', 'bestiary'), { ui: 'Focus', dir: 'Down' });
  assert.equal(Pad.commandFor('controls', 'bestiary'), null);
});

test('focus steps along rows and between them', () => {
  // Two rows of controls: three above, two wide ones below.
  const at = (left, top, w) => ({ left, top, right: left + w, bottom: top + 20 });
  const boxes = [at(0, 0, 50), at(60, 0, 50), at(120, 0, 50), at(0, 30, 90), at(100, 30, 90)];
  assert.equal(Pad.nextBox(boxes, 0, 'Right'), 1);
  assert.equal(Pad.nextBox(boxes, 2, 'Right'), 3);
  assert.equal(Pad.nextBox(boxes, 3, 'Left'), 2);
  assert.equal(Pad.nextBox(boxes, 0, 'Down'), 3);
  assert.equal(Pad.nextBox(boxes, 2, 'Down'), 4);
  assert.equal(Pad.nextBox(boxes, 4, 'Up'), 2);
  assert.equal(Pad.nextBox(boxes, 0, 'Up'), -1);
  assert.equal(Pad.nextBox(boxes, 4, 'Right'), -1);
  assert.equal(Pad.nextBox([], -1, 'Down'), -1);
});
