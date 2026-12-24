// What she sees and how she looks round, in a real browser: node --test game/tests/eye.test.js
// The pictures are held to eye.json, by where their ink is and how far off things are. When a
// change to the country is meant, look at it, then: RECORD=1 node --test game/tests/eye.test.js
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch, missing } = require('./chrome.js');

const FILE = path.join(__dirname, 'eye.json');
const PHONE = { width: 390, height: 844, scale: 2, touch: true };
const RECORD = Boolean(process.env.RECORD);
const kept = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {};
let chrome;
before(async () => { if (!missing) chrome = await launch(); });
after(async () => { if (chrome) await chrome.close(); });

// [x, y, the way she faces, map (default shallows), and the hour or anything else that decides
// who is about (default none: before there are hours, only the maps' own people are)]
const STANDS = {
  'the beginning, looking east along the road': [7, 11, 'Right'],
  'the beginning, looking north': [7, 11, 'Up'],
  'the beginning, looking south into the wood': [7, 11, 'Down'],
  'the beginning, looking west': [7, 11, 'Left'],
  'before the cottage': [13, 6, 'Up'],
  'Corvus Flint, one tile off': [15, 18, 'Up'],
  'Corvus Flint, from the other side': [15, 16, 'Down'],
  'the middle road, looking east': [11, 16, 'Right'],
  'the shore, from the head of the pier': [15, 22, 'Down'],
  'the end of the pier, barred': [14, 27, 'Down'],
  'the bridge, and the hills over the water': [26, 11, 'Right'],
  'the gate to the Grown Country, barred': [40, 19, 'Up'],
  'the thorn brake from the road': [24, 23, 'Down', 'grown'],
  'the thorn brake from the hollow': [24, 27, 'Up', 'grown'],
  'the grove above the pool': [12, 16, 'Right', 'grown'],
  'the fall across the cut': [27, 20, 'Up', 'stone'],
  'the pass to the vault': [29, 6, 'Up', 'stone'],
  'the black vents across the kelp': [7, 11, 'Up', 'deep'],
  'the mist beside the crossing': [21, 13, 'Up', 'deep'],
  'the cloud road': [15, 13, 'Right', 'sky'],
  'the gap between islands': [23, 4, 'Right', 'sky'],
  'the southern piers': [16, 25, 'Up', 'quiet_rim'],
  'through the Crown Basin arch': [16, 6, 'Up', 'quiet_rim'],
  'from the cottage sill': [5, 7, 'Up', 'cottage'],
  'the quilt': [3, 2, 'Left', 'cottage'],
  'the cottage door from within': [5, 6, 'Down', 'cottage'],
  'between the study shelves': [5, 7, 'Up', 'cairn_study'],
  'under leaded glass': [6, 7, 'Up', 'conservatory'],
  'the inner fold': [9, 12, 'Up', 'loom_vault'],
  'along the loom': [8, 3, 'Right', 'loom_vault'],
  'the low shelf and the desk': [10, 5, 'Up', 'cottage'],
  'the jar in the study': [8, 8, 'Up', 'cairn_study'],
  'looking back from the basin': [16, 17, 'Down', 'quiet_rim'],
  'at the mouth of the Conservatory': [24, 5, 'Up', 'grown'],
  'at the edge of the reeds': [11, 14, 'Left'],
  'along the bed of spires': [25, 11, 'Right', 'stone'],
  'the Doorstep, off the boat': [5, 17, 'Up', 'doorstep'],
  'Lophius Geode in the gap': [9, 15, 'Up', 'doorstep'],
  'Hippocampus Fern in the way': [9, 11, 'Up', 'doorstep', { flags: ['door_met'] }],
  'Furca Rutile across the path': [11, 6, 'Right', 'doorstep', { flags: ['door_met', 'door_fern'] }],
  'the first gate, barred': [17, 7, 'Down', 'doorstep', { flags: ['door_met', 'door_fern', 'door_note'] }],
  'the far side, and the boat': [3, 3, 'Down', 'doorstep_pier'],
  'the landing, after Hydra speaks': [14, 27, 'Up', 'shallows', { clock: 0 }],
  'the wedding, from the road': [16, 11, 'Up', 'shallows', { clock: 100 }],
  'the wedding, among the guests': [15, 10, 'Up', 'shallows', { clock: 100 }],
  'the plates, that evening': [14, 10, 'Up', 'shallows', { clock: 200 }],
  'two planks of the bridge': [27, 14, 'Right', 'shallows', { clock: 300, planks: 2 }],
  'the bridge, finished': [27, 15, 'Right', 'shallows', { clock: 300, planks: 4 }],
  'market day': [8, 9, 'Up', 'stone', { clock: 300 }],
  'a stall on market day': [6, 7, 'Up', 'stone', { clock: 300 }],
  'the Standing-Still': [11, 10, 'Up', 'grown', { clock: 700 }],
  'the Sky door, barred': [3, 9, 'Up', 'shallows', { flags: ['threshold_crossed'] }],
  'the Far Side, looking back through the gate': [2, 2, 'Up', 'doorstep_pier'],
  'the end of the Far Side pier': [5, 7, 'Down', 'doorstep_pier', { flags: ['door_journal'] }],
  'potted ferns on the Conservatory bench': [6, 7, 'Left', 'conservatory'],
  'the Conservatory shrine and ferns': [6, 4, 'Up', 'conservatory'],
  'Nautilus Cairn before the study shrine': [5, 4, 'Up', 'cairn_study'],
  'Textrix in the west gallery': [7, 3, 'Left', 'loom_vault'],
  'Tessera in the east gallery': [15, 3, 'Right', 'loom_vault'],
  'Cetus Marl over the dark silt': [20, 19, 'Up', 'deep'],
  'the timber pier of the Deep': [15, 22, 'Up', 'deep'],
  'the Deep shore and ferry': [15, 28, 'Down', 'deep'],
  'Claviger on the Sky ridge': [13, 20, 'Up', 'sky'],
  'Excubitor at the Rim gate': [21, 5, 'Up', 'sky'],
  'Grus past the high shrine': [35, 8, 'Right', 'sky'],
  'the east monolith pier': [16, 8, 'Right', 'quiet_rim'],
  'Reticulum across the still bridge': [16, 19, 'Up', 'quiet_rim']
};

async function start(size = {}) {
  const page = await chrome.open('game.html', size);
  await page.until('window.StrataGame');
  await page.run(() => {
    ashore(42);
    window.sent = [];
    const of = JSON.stringify; // every command the page sends the game from here on
    JSON.stringify = function (value) {
      if (new Error().stack.includes('strata-wasm.js')) window.sent.push(value);
      return of.apply(this, arguments);
    };
  });
  return page;
}

const stand = (page, x, y, way, map_id = 'shallows', about = {}) => page.run((x, y, way, map_id, { flags = [], ...hours }) => {
  const save = JSON.parse(StrataGame.save());
  StrataGame.load(JSON.stringify({ ...save, toast: null, flags, run: { ...save.run, clock: null, planks: 0, ...hours }, player: { ...save.player, map_id, x, y } }));
  StrataGame.face(way);
  window.sent = [];
}, x, y, way, map_id, about);

// The ink in each block of twenty cells by twenty, below the bar, and how far off the nearest thing
// is along the horizon and halfway down to her feet, in tenths of a tile (999 for the open air).
const measure = page => page.run(async () => {
  const canvas = document.querySelector('#strata-canvas'), s = canvas.width / 480;
  const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  const dark = matchMedia('(prefers-color-scheme: dark)').matches;
  const ink = [];
  for (let top = 20; top < 160; top += 20) {
    const line = [];
    for (let left = 0; left < 240; left += 20) {
      let n = 0;
      for (let y = top; y < top + 20; y++) for (let x = left; x < left + 20; x++) {
        const light = data[(Math.floor((2 * y + 1) * s) * canvas.width + Math.floor((2 * x + 1) * s)) * 4];
        n += dark ? light > 128 : light < 128;
      }
      line.push(n);
    }
    ink.push(line.join(' '));
  }
  const far = y => Array.from({ length: 12 }, (_, n) => Math.min(999, Math.round(StrataCountry.deep[y * 240 + n * 20 + 10] * 10))).join(' ');
  // Block totals miss swaps inside a block and lose the accent entirely. Keep
  // every pixel below the bar at the reference scale and palette.
  const pixels = data.subarray(40 * s * canvas.width * 4);
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', pixels));
  const rgba = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return { ink, far: [far(76), far(110)], rgba };
});

const numbers = lines => lines.join(' ').split(' ').map(Number);
function held(name, seen) {
  const want = kept[name];
  assert.ok(want, name + ' has no reference: see the head of this file');
  assert.deepEqual(seen.far, want.far, name + ': things are not as far off as they were');
  const off = numbers(seen.ink).map((n, i) => Math.abs(n - numbers(want.ink)[i]));
  // Four cells in four hundred, for a browser that lays a creature's drawing down another way
  assert.ok(Math.max(...off) <= 4, `${name}: the ink has moved by up to ${Math.max(...off)} cells in a block\n${seen.ink.join('\n')}\nwas\n${want.ink.join('\n')}`);
}

describe('Through the traveller’s eyes', { skip: missing, concurrency: 4, timeout: 40000 }, () => {

test('the island, the six countries and the four rooms hold their views', async () => {
  const page = await start({ still: true });
  await page.until("performance.getEntriesByType('resource').some(r => r.name.endsWith('views/corvus-flint.png'))");
  for (const at of Object.values(STANDS)) await stand(page, ...at); // everyone's drawing is asked for
  await page.pause(500);
  const seen = {};
  for (const [name, at] of Object.entries(STANDS)) {
    await stand(page, ...at);
    await page.pause(200);
    assert.deepEqual(await page.run('[StrataGame.view().map.id, StrataGame.view().player_x, StrataGame.view().player_y, StrataGame.heading()]'),
      [at[3] || 'shallows', ...at.slice(0, 3)], name);
    const eye = await page.run('StrataGame.eye()');
    assert.deepEqual([eye.moving, eye.map, eye.x, eye.y, eye.level], [false, at[3] || 'shallows', at[0], at[1], 78], name);
    seen[name] = await measure(page);
  }
  if (RECORD) fs.writeFileSync(FILE, JSON.stringify(seen, null, 1) + '\n');
  else {
    assert.deepEqual(Object.keys(kept).sort(), Object.keys(STANDS).sort());
    for (const name of Object.keys(STANDS)) {
      held(name, seen[name]);
      assert.equal(seen[name].rgba, kept[name].rgba, name + ': the rest pixels changed');
    }
  }
  assert.equal(new Set(Object.values(seen).map(s => s.ink.join())).size, Object.keys(STANDS).length, 'no two are alike');
  assert.deepEqual(page.errors, []);
});

test('on a phone and in the dark it is the same picture', { skip: RECORD }, async () => {
  for (const size of [{ ...PHONE, still: true }, { ...PHONE, still: true, dark: true }]) {
    const page = await start(size);
    for (const name of ['the beginning, looking east along the road', 'before the cottage']) {
      await stand(page, ...STANDS[name]);
      await page.pause(60);
      held(name, await measure(page));
    }
    assert.deepEqual(page.errors, []);
  }
});

// Each of the three ways to play: how it asks for a direction, once
const INPUTS = {
  keyboard: {
    size: {}, ask: (page, way) => page.press('Arrow' + way)
  },
  'the deck': {
    size: PHONE, ask: async (page, way) => {
      const point = await page.run(way => {
        const button = document.querySelector('[data-deck="' + way.toLowerCase() + '"]');
        button.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        const r = button.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }, way);
      await page.tell('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
      await page.tell('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.run(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    }
  },
  'a controller': {
    size: {},
    ready: page => page.run(() => {
      window.pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })) };
      navigator.getGamepads = () => [window.pad];
      window.dispatchEvent(new Event('gamepadconnected'));
    }),
    ask: async (page, way) => {
      // Held for two frames and let go for two, so that the page reads both however busy it is
      await page.run(async n => {
        for (const pressed of [true, false]) {
          pad.buttons[n] = { pressed, value: Number(pressed) };
          for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
        }
      }, { Up: 12, Down: 13, Left: 14, Right: 15 }[way]);
    }
  }
};
for (const [name, { size, ready, ask }] of Object.entries(INPUTS)) {
  test(`with ${name}, to turn tells the game nothing, and forward and back are its own steps`, async () => {
    const page = await start(size);
    if (ready) { await ready(page); await page.pause(150); }
    await stand(page, 9, 11, 'Up'); // open road on every side
    const whole = () => page.run(() => [StrataGame.save(), JSON.stringify(StrataGame.view()), localStorage.getItem('strata-save-v1'), sent.length]);
    const before = await whole();
    const faced = [];
    for (const way of ['Right', 'Right', 'Right', 'Right', 'Left', 'Left', 'Left', 'Left', 'Right']) {
      await ask(page, way);
      faced.push(await page.run('StrataGame.heading()'));
    }
    assert.deepEqual(faced, ['Right', 'Down', 'Left', 'Up', 'Left', 'Down', 'Right', 'Up', 'Right']);
    assert.deepEqual(await whole(), before, 'nine looks round, and the game has not heard of one');

    await ask(page, 'Up');
    await ask(page, 'Down');
    await ask(page, 'Left');
    await ask(page, 'Down');
    const { sent, heading, at } = await page.run(() => ({ sent, heading: StrataGame.heading(), at: [StrataGame.view().player_x, StrataGame.view().player_y] }));
    assert.deepEqual(sent, [{ Move: 'Right' }, { Move: 'Left' }, { Move: 'Down' }]);
    assert.equal(heading, 'Up', 'she backs away with her eyes where they were');
    assert.deepEqual(at, [9, 12]);
    assert.deepEqual(page.errors, []);
  });
}

test('the game plays the same whether she looks about or not', async () => {
  const page = await start();
  const [plain, looked] = await page.run(() => {
    const ways = ['Right', 'Right', 'Down', 'Left', 'Up', 'Right', 'Right', 'Down', 'Down'];
    const go = look => {
      ashore(42);
      for (const way of ways) {
        if (look) for (const at of ['Up', 'Left', 'Down', 'Right']) StrataGame.face(at);
        StrataGame.step({ Move: way });
      }
      return [StrataGame.save(), JSON.stringify(StrataGame.view())];
    };
    return [go(false), go(true)];
  });
  assert.deepEqual(looked, plain);
});

test('Confirm reaches ahead without walking, turning the save or talking behind her', async () => {
  const page = await start({ still: true });
  for (const [x, y, way, result] of [
    [9, 11, 'Up', 'sign'], [4, 4, 'Up', 'Rested.'], [15, 18, 'Down', 'overworld']
  ]) {
    await stand(page, x, y, way);
    const before = await page.run('JSON.parse(StrataGame.save())');
    await page.press('Enter');
    const after = await page.run('JSON.parse(StrataGame.save())');
    assert.deepEqual([after.player.x, after.player.y, after.player.facing, after.turn],
      [x, y, before.player.facing, before.turn + 1]);
    assert.equal(await page.run('StrataGame.view().dialogue?.id || StrataGame.view().toast || StrataGame.view().mode'), result);
    assert.equal(await page.run('StrataGame.heading()'), way);
    await page.run('ashore(42)');
  }
  await stand(page, 14, 9, 'Up', 'shallows', { clock: 100 });
  await page.run('StrataGame.choose("interact")');
  assert.equal(await page.run('StrataGame.view().dialogue.speaker'), 'Nodus Gneiss');
  assert.deepEqual(page.errors, []);
});

test('what she speaks to is what she faces, and she meets its eye', async () => {
  const page = await start({ still: true });
  // South of Corvus, with her back to it: there is nobody to speak to that way, but the game knows it is by her
  await stand(page, 15, 18, 'Up');
  await page.press('Enter');
  assert.equal(await page.run('StrataGame.view().mode'), 'dialogue');
  assert.equal(await page.run('StrataGame.view().dialogue.speaker'), 'Corvus Flint');
  assert.equal(await page.run('StrataGame.heading()'), 'Up');
  for (let i = 0; i < 12 && await page.run('StrataGame.view().mode') === 'dialogue'; i++) await page.press('Enter');
  assert.equal(await page.run('StrataGame.view().mode'), 'overworld');
  // Walking into it speaks to it too, as it always has
  await page.press('ArrowUp');
  assert.equal(await page.run('StrataGame.view().mode'), 'dialogue');
  assert.deepEqual(page.errors, []);
});

test('in at a door and out again, she faces the room and then the road', async () => {
  const page = await start({ still: true });
  await stand(page, 13, 4, 'Up');
  await page.press('ArrowUp');
  assert.equal(await page.run('StrataGame.view().map.id'), 'cottage');
  assert.equal(await page.run('StrataGame.heading()'), 'Up', 'the door is behind her');
  const at = await page.run('[StrataGame.view().player_x, StrataGame.view().player_y]');
  await page.press('ArrowUp');
  assert.deepEqual(await page.run('[StrataGame.view().player_x, StrataGame.view().player_y]'), [at[0], at[1] - 1]);
  // Backing over the sill takes her out
  await page.press('ArrowDown');
  await page.press('ArrowDown');
  assert.equal(await page.run('StrataGame.view().map.id'), 'shallows');
  assert.equal(await page.run('StrataGame.heading()'), 'Down', 'the house is behind her');
  assert.deepEqual(page.errors, []);
});

test('a turn and a step are seen on the way, and under reduced motion they are not', async () => {
  for (const still of [false, true]) {
    const page = await start({ still });
    await stand(page, 9, 11, 'Right');
    await page.pause(300);
    const frames = await page.run(async () => {
      const canvas = document.querySelector('#strata-canvas'), pen = canvas.getContext('2d');
      const print = () => pen.getImageData(0, 90, canvas.width, 200).data.reduce((h, n) => (h * 31 + n) % 1000000007, 7);
      const watch = async act => {
        const seen = new Set();
        act();
        for (const from = performance.now(); performance.now() - from < 350;) {
          await new Promise(requestAnimationFrame);
          seen.add(print());
        }
        return seen.size;
      };
      const key = name => () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));
      return [await watch(key('ArrowLeft')), await watch(key('ArrowUp'))];
    });
    if (still) assert.deepEqual(frames, [1, 1], 'at once');
    else assert.ok(frames[0] > 3 && frames[1] > 3, 'pictures on the way: ' + frames);
    assert.deepEqual(page.errors, []);
  }
});

test('a real walk with turns crosses an interior and a second region and matches the reference views at rest', { skip: RECORD, timeout: 45000 }, async () => {
  const page = await start({ still: false });
  await page.run(() => {
    const save = JSON.parse(StrataGame.save());
    StrataGame.load(JSON.stringify({ ...save, toast: null }));
    window.sent = [];
  });
  await page.pause(200);

  const settle = async () => {
    await page.until('!StrataGame.eye().moving', 3000);
    await page.pause(40);
  };
  const state = () => page.run('[StrataGame.view().map.id, StrataGame.view().player_x, StrataGame.view().player_y, StrataGame.heading()]');
  // At rest, freeze ambient grass/tide sway (t = 0) without moving so the exact rest picture matches eye.json, then resume motion.
  const checkRestView = async name => {
    await settle();
    const eye = await page.run('StrataGame.eye()');
    const [mapId, x, y, way] = await state();
    assert.equal(eye.moving, false, name + ' settled');
    assert.equal(eye.x, x, name + ' rest x');
    assert.equal(eye.y, y, name + ' rest y');
    assert.equal(eye.level, 78, name + ' rest horizon');
    assert.equal(eye.map, mapId, name + ' rest map');
    await page.tell('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await page.until('matchMedia("(prefers-reduced-motion: reduce)").matches', 2000);
    await page.pause(200);
    held(name, await measure(page));
    await page.tell('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    await page.until('!matchMedia("(prefers-reduced-motion: reduce)").matches', 2000);
    await page.run(() => new Promise(requestAnimationFrame));
    return [mapId, x, y, way];
  };
  const go = async (key, times = 1) => {
    for (let i = 0; i < times; i++) await page.press(key);
  };

  // Start in Shallows at (7, 11) facing Right — check reference view at rest
  assert.deepEqual(await checkRestView('the beginning, looking east along the road'), ['shallows', 7, 11, 'Right']);

  // Turn Left -> Up: zero game steps dispatched, glide moves, rest matches reference view
  await page.press('ArrowLeft');
  assert.equal(await page.run('window.sent.length'), 0, 'turning never dispatches a game step');
  assert.deepEqual(await checkRestView('the beginning, looking north'), ['shallows', 7, 11, 'Up']);

  // Walk east along the road, north up the village lane, and east to stand before the cottage
  await go('ArrowRight', 1); // face Right
  await go('ArrowUp', 4);    // (11, 11)
  await go('ArrowLeft', 1);  // face Up
  await go('ArrowUp', 5);    // (11, 6)
  await go('ArrowRight', 1); // face Right
  await go('ArrowUp', 2);    // (13, 6)
  await go('ArrowLeft', 1);  // face Up
  assert.deepEqual(await checkRestView('before the cottage'), ['shallows', 13, 6, 'Up']);

  // Step through the doorway into the cottage (interior)
  await go('ArrowUp', 3); // (13, 5) -> (13, 4) -> (13, 3) doorway -> cottage (5, 7)
  assert.equal(await page.run('StrataGame.eye().crossing'), 'doorway');
  await settle();
  assert.deepEqual(await state(), ['cottage', 5, 7, 'Up']);

  // Step inside (clearing the arrival toast), check 'the cottage door from within', then back onto the sill
  await go('ArrowUp', 1);    // (5, 6)
  await go('ArrowRight', 2); // face Down
  assert.deepEqual(await checkRestView('the cottage door from within'), ['cottage', 5, 6, 'Down']);
  await go('ArrowRight', 2); // face Up
  await go('ArrowDown', 1);  // back onto (5, 7) still facing Up
  assert.deepEqual(await checkRestView('from the cottage sill'), ['cottage', 5, 7, 'Up']);

  // Back out through the doorway into Shallows
  await go('ArrowDown', 1); // (5, 8) doorway -> shallows (13, 4) facing Down
  assert.equal(await page.run('StrataGame.eye().crossing'), 'doorway');
  await settle();
  assert.deepEqual(await state(), ['shallows', 13, 4, 'Down']);

  // Walk west to the Sky stair, grant the Gravitas road lesson, and climb into The Sky (second region)
  await go('ArrowUp', 1);    // (13, 5)
  await go('ArrowRight', 1); // face Left
  await go('ArrowUp', 6);    // (7, 5)
  await go('ArrowLeft', 1);  // face Down
  await go('ArrowUp', 3);    // (7, 8)
  await go('ArrowRight', 1); // face Left
  await go('ArrowUp', 4);    // (3, 8)
  await go('ArrowRight', 1); // face Up
  await page.run(() => {
    const save = JSON.parse(StrataGame.save());
    save.flags = [...new Set([...save.flags, 'threshold_crossed'])];
    save.party = [{ species_id: 0, level: 5, bond_xp: 0, hp: 30, max_hp: 30, mood: 'Calm', met_in: 'Shallows', roads: ['Gravitas'] }];
    StrataGame.load(JSON.stringify({ ...save, toast: null }));
    StrataGame.face('Up');
  });
  await settle();
  await go('ArrowUp', 1);    // (3, 7) stair -> sky (4, 26) facing Right
  assert.equal(await page.run('StrataGame.eye().crossing'), 'climb');
  await settle();
  assert.deepEqual(await state(), ['sky', 4, 26, 'Right']);

  // Walk the sky road to the cloud road reference view (15, 13) facing Right
  await go('ArrowUp', 8);    // (12, 26)
  await go('ArrowLeft', 1);  // face Up
  await go('ArrowUp', 6);    // (12, 20)
  await go('ArrowRight', 1); // face Right
  await go('ArrowUp', 12);   // (24, 20)
  await go('ArrowLeft', 1);  // face Up
  await go('ArrowUp', 5);    // (24, 15)
  await go('ArrowLeft', 1);  // face Left
  await go('ArrowUp', 1);    // (23, 15)
  await go('ArrowRight', 1); // face Up
  await go('ArrowUp', 2);    // (23, 13)
  await go('ArrowLeft', 1);  // face Left
  await go('ArrowUp', 8);    // (15, 13)
  await go('ArrowRight', 2); // face Right
  assert.deepEqual(await checkRestView('the cloud road'), ['sky', 15, 13, 'Right']);
  assert.deepEqual(page.errors, []);
});

test('every threshold glides through its crossing and held keys settle on arrival', async () => {
  const page = await start({ still: false });
  const thresholds = [
    ['doorway', 'shallows', 13, 4, 'Up', 'Up', [], 'cottage', 5, 7, 'Up'],
    ['doorway', 'shallows', 22, 4, 'Up', 'Up', [], 'cairn_study', 5, 7, 'Up'],
    ['doorway', 'stone', 29, 3, 'Up', 'Up', ['Sonus'], 'loom_vault', 11, 13, 'Up'],
    ['gate', 'shallows', 40, 19, 'Up', 'Up', ['Vigilia'], 'grown', 3, 11, 'Right'],
    ['gate', 'stone', 3, 11, 'Up', 'Up', ['Sonus'], 'shallows', 40, 5, 'Down'],
    ['boat', 'shallows', 14, 27, 'Down', 'Down', ['Somnus'], 'deep', 15, 28, 'Up'],
    ['climb', 'shallows', 3, 8, 'Up', 'Up', ['Gravitas'], 'sky', 4, 26, 'Right'],
    ['descend', 'sky', 4, 26, 'Up', 'Up', ['Gravitas'], 'shallows', 3, 8, 'Down']
  ];
  for (const [kind, fromMap, x, y, face, step, roads, toMap, tx, ty, head] of thresholds) {
    await page.run((fromMap, x, y, face, roads) => {
      const save = JSON.parse(StrataGame.save());
      save.flags = [...new Set([...save.flags, 'threshold_crossed'])];
      save.party = [{ species_id: 0, level: 5, bond_xp: 0, hp: 30, max_hp: 30, mood: 'Calm', met_in: 'Shallows', roads }];
      Object.assign(save.player, { map_id: fromMap, x, y });
      StrataGame.load(JSON.stringify({ ...save, toast: null }));
      StrataGame.face(face);
    }, fromMap, x, y, face, roads);
    await page.until('!StrataGame.eye().moving', 2000);
    await page.press('ArrowUp');
    const mid = await page.run('StrataGame.eye()');
    assert.equal(mid.crossing, kind, kind + ' identified');
    assert.equal(mid.moving, true, kind + ' glides on entry');
    assert.ok(mid.x !== tx || mid.y !== ty || mid.level !== 78, kind + ' begins off the rest pose');
    await page.until('!StrataGame.eye().moving', 3000);
    const rest = await page.run('({ eye: StrataGame.eye(), at: [StrataGame.view().map.id, StrataGame.view().player_x, StrataGame.view().player_y, StrataGame.heading()] })');
    assert.deepEqual(rest.at, [toMap, tx, ty, head], kind + ' landing');
    assert.equal(rest.eye.x, tx, kind + ' rest x');
    assert.equal(rest.eye.y, ty, kind + ' rest y');
    assert.equal(rest.eye.level, 78, kind + ' rest level');
  }

  // Held key repeat settles across a doorway and held turn never dispatches a game step
  await stand(page, 13, 4, 'Up');
  await page.until('!StrataGame.eye().moving', 2000);
  const res = await page.run(() => {
    const key = (k, repeat) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, repeat }));
    key('ArrowUp', false);
    for (let i = 0; i < 4; i++) key('ArrowUp', true);
    const afterRepeat = [StrataGame.view().map.id, StrataGame.view().player_x, StrataGame.view().player_y];
    const sentBefore = window.sent.length;
    document.body.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowUp', bubbles: true }));
    key('ArrowLeft', false);
    key('ArrowLeft', true);
    return { afterRepeat, turnDispatched: window.sent.length - sentBefore };
  });
  assert.deepEqual(res.afterRepeat, ['cottage', 5, 7], 'held repeat settles on the landing tile');
  assert.equal(res.turnDispatched, 0, 'held turn key never dispatches a game step');
  assert.deepEqual(page.errors, []);
});

});
