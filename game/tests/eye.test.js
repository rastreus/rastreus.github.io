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

// [x, y, the way she faces, map (default shallows)]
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
  'along the bed of spires': [25, 11, 'Right', 'stone']
};

async function start(size = {}) {
  const page = await chrome.open('game.html', size);
  await page.until('window.StrataGame');
  await page.run(() => {
    StrataGame.begin(42);
    window.sent = [];
    const of = JSON.stringify; // every command the page sends the game from here on
    JSON.stringify = function (value) {
      if (new Error().stack.includes('strata-wasm.js')) window.sent.push(value);
      return of.apply(this, arguments);
    };
  });
  return page;
}

const stand = (page, x, y, way, map_id = 'shallows') => page.run((x, y, way, map_id) => {
  const save = JSON.parse(StrataGame.save());
  StrataGame.load(JSON.stringify({ ...save, toast: null, player: { ...save.player, map_id, x, y } }));
  StrataGame.face(way);
  window.sent = [];
}, x, y, way, map_id);

// The ink in each block of twenty cells by twenty, below the bar, and how far off the nearest thing
// is along the horizon and halfway down to her feet, in tenths of a tile (999 for the open air).
const measure = page => page.run(() => {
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
  return { ink, far: [far(76), far(110)] };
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

test('the six countries and four rooms hold their views', async () => {
  const page = await start({ still: true });
  await page.until("performance.getEntriesByType('resource').some(r => r.name.endsWith('views/corvus-flint.png'))");
  await page.pause(300);
  const seen = {};
  for (const [name, at] of Object.entries(STANDS)) {
    await stand(page, ...at);
    await page.pause(200);
    assert.deepEqual(await page.run('[StrataGame.view().map.id, StrataGame.view().player_x, StrataGame.view().player_y, StrataGame.heading()]'),
      [at[3] || 'shallows', ...at.slice(0, 3)], name);
    seen[name] = await measure(page);
  }
  if (RECORD) fs.writeFileSync(FILE, JSON.stringify(seen, null, 1) + '\n');
  else for (const name of Object.keys(STANDS)) held(name, seen[name]);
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
    size: PHONE, ask: (page, way) => page.click('[data-deck="' + way.toLowerCase() + '"]')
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
      StrataGame.begin(42);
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

});
