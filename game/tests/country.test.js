// The country as she sees it, drawn without a page: node --test game/tests/country.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Lens = require('../web/strata-lens.js');
const Country = require('../web/strata-country.js');

const { WIDE, HIGH } = Lens;
const MAPS = path.join(__dirname, '../crates/strata-core/assets/maps');
// A map as the game hands it over, from the file it is made of
const load = id => {
  const [head, tiles] = fs.readFileSync(path.join(MAPS, id + '.map'), 'utf8').split('\n---\n');
  const of = name => head.match(new RegExp(`^${name}: (.*)$`, 'm'))[1];
  return { id, region: of('region'), interior: of('interior') === 'true', tiles: tiles.split('\n').filter(Boolean) };
};
// Open ground, 15 by 15, with what is wanted put on it: field({ '7,4': '#' })
let made = 0;
const field = (put = {}, more = {}) => ({
  id: 'field' + made++, region: 'Shallows', interior: false, ...more,
  tiles: Array.from({ length: 15 }, (_, y) => Array.from({ length: 15 }, (_, x) => put[[x, y]] || '.').join(''))
});
function look(map, x, y, way, more = {}) {
  const eye = Lens.eyeAt(x, y, Lens.yawOf(way));
  Country.look({ map, eye, time: 0, extras: [], ...more });
  return { eye, tone: Country.tone.slice(), deep: Country.deep.slice(), kind: Country.kind.slice() };
}
const at = (seen, x, y) => y * WIDE + x;
const count = list => list.reduce((n, yes) => n + Boolean(yes), 0);
const changed = (a, b) => count(Array.from(a.tone, (t, i) => t !== b.tone[i]));

test('what is near hides what is behind it, whole', () => {
  // A wall across the way, and past it everything a country can have
  const wall = {}, more = {};
  for (let x = 0; x < 15; x++) wall[[x, 5]] = '#';
  for (let x = 0; x < 15; x++) more[[x, 3]] = 'T~"='[x % 4];
  const shut = look(field(wall), 7, 7, 'Up'), busy = look(field({ ...wall, ...more }), 7, 7, 'Up');
  // Up to the top of the nearest part of the wall the two are one picture
  for (let x = 0; x < WIDE; x++) for (let y = 0; y < HIGH; y++) {
    if (shut.kind[at(shut, x, y)] === 1 && shut.deep[at(shut, x, y)] < 2.5) assert.equal(busy.tone[at(busy, x, y)], shut.tone[at(shut, x, y)]);
  }
  // Take the wall away and they are not
  assert.ok(changed(look(field(), 7, 7, 'Up'), look(field(more), 7, 7, 'Up')) > 500);
});

test('every cell shows the nearest thing there is along its own line', () => {
  const map = load('shallows');
  for (const [x, y, way] of [[7, 11, 'Right'], [13, 5, 'Up'], [14, 21, 'Down'], [40, 7, 'Left']]) {
    const { eye, deep, kind } = look(map, x, y, way);
    for (let v = 0; v < HIGH; v += 3) for (let u = 0; u < WIDE; u += 3) {
      const d = deep[v * WIDE + u];
      if (v > eye.level && !kind[v * WIDE + u]) assert.ok(Math.abs(d - Lens.groundAt(eye, v)) < 1e-4, 'bare ground is at its own depth');
      if (v > eye.level) assert.ok(d <= Lens.groundAt(eye, v) + 1e-4, 'nothing lies under the ground');
      assert.ok(d >= Lens.NEAR);
    }
  }
});

test('a wall gets smaller by the depth it stands at', () => {
  const heights = [2, 3, 5, 8].map(off => {
    const { deep, kind } = look(field({ [[7, 12 - off]]: '#' }, { interior: true }), 7, 12, 'Up'); // all the walls of a room are of a height
    const from = off - 1 + 0.5 + Lens.BACK;
    let n = 0;
    for (let y = 0; y < HIGH; y++) n += kind[y * WIDE + 120] === 1 && Math.abs(deep[y * WIDE + 120] - from) < 1e-3;
    return n * from;
  });
  heights.forEach(h => assert.ok(Math.abs(h - 1.25 * Lens.REACH) < 9, `height by depth is the same: ${heights}`));
});

test('a thing is thinner as it is further off, and at last only the air is left', () => {
  // How far the face of a wall is from the country's air, on the whole
  const weight = off => {
    const map = field({ [[7, 14 - off]]: '#' });
    const { tone, kind } = look(map, 7, 14, 'Up');
    let sum = 0, n = 0;
    for (let i = 0; i < tone.length; i++) if (kind[i] === 1 && tone[i] <= 16) { sum += Math.abs(tone[i] - tone[0]); n++; }
    return sum / n;
  };
  const [near, middle, far, haze] = [2, 5, 8, 12].map(weight);
  assert.ok(near > middle && middle > far && far + 0.1 > haze, [near, middle, far, haze].join(' '));
  assert.ok(haze <= 4);
});

test('trees, walls and posts stand up; grass and water do not hide the road', () => {
  const bare = look(field(), 7, 7, 'Up');
  for (const thing of ['T', '#', 'd', 'H', 'R', 'B', 'D', '"', '=', '~']) {
    const seen = look(field({ '7,5': thing }), 7, 7, 'Up');
    assert.ok(changed(bare, seen) > 100, thing + ' can be seen');
    const over = count(Array.from(seen.kind).slice(0, bare.eye.level * WIDE));
    if ('~='.includes(thing)) assert.equal(over, 0, thing + ' lies flat');
    else if (thing !== '"') assert.ok(over > 20, thing + ' stands as high as she looks');
  }
});

test('a tree is one solid: from each side it is the same tree, in another cut', () => {
  const sides = Lens.COMPASS.map(way => {
    const [dx, dy] = Lens.STEPS[way];
    const seen = look(field({ '7,7': 'T' }), 7 - dx * 2, 7 - dy * 2, way);
    return { ink: count(Array.from(seen.kind, k => k)), seen };
  });
  for (const { ink } of sides) {
    assert.ok(ink > 1500 && Math.abs(ink - sides[0].ink) < sides[0].ink * 0.4, 'about as much of it: ' + sides.map(s => s.ink));
  }
  assert.ok(changed(sides[0].seen, sides[1].seen) > 500, 'but not the same drawing');
});

test('the sixteen cuts of each solid keep its depth and leave room round its outline', () => {
  for (const name of Object.keys(Country.MODELS)) {
    for (let side = 0; side < 16; side++) {
      const { wide, high, near, tone } = Country.cutOf(name, side)[0];
      const label = name + ' at ' + side;
      assert.ok(near.some(d => d !== 0) && near.every(Number.isFinite), label);
      // At the bottom it may meet the ground. The other three edges must be clear.
      assert.ok(tone.every((t, i) => t === Country.NONE ||
        (i % wide > 0 && i % wide < wide - 1 && i < wide * (high - 1))), label);
    }
  }
});

test('the three thorn tiles grow different canes, and the two blocked paths clear with their gifts', () => {
  const grown = Country.survey(load('grown'), []);
  const canes = [23, 24, 25].flatMap(x => grown.stands[grown.index(x, 25)]);
  assert.ok(new Set(canes.map(cane => cane.name)).size >= 3);
  assert.equal(new Set(canes.map(cane => [cane.name, cane.side, cane.size].join())).size, canes.length);
  for (const [tile, gift] of [['B', 'Vine Step'], ['R', 'Resonant Tap']]) {
    const map = field({ '7,5': tile });
    const blocked = look(map, 7, 7, 'Up');
    const clear = look(map, 7, 7, 'Up', { abilities: [gift] });
    assert.ok(changed(blocked, clear) > 100, gift);
    assert.ok(!clear.kind.slice(0, clear.eye.level * WIDE).some(Boolean), gift);
    assert.deepEqual(look(map, 7, 7, 'Up').tone, blocked.tone);
  }
});

test('a way that is shut is barred over what is behind it, and a creature stands before or behind', () => {
  const map = field({ '7,5': 'd' });
  const open = look(map, 7, 7, 'Up');
  const shut = look(map, 7, 7, 'Up', { extras: Country.shut(map, 7, 5, Array(7).fill('#.#.#.#')) });
  assert.ok(changed(open, shut) > 300);

  // A barred house door's sigil board stands proud of the porch lintel, never hidden behind it
  const shallows = load('shallows');
  const skyOpen = look(shallows, 3, 9, 'Up');
  const skyShut = look(shallows, 3, 9, 'Up', {
    barred: [[3, 7]],
    extras: Country.shut(shallows, 3, 7, ['.......', '.#####.', '.......', '.#####.', '.......', '.#####.', '.......'])
  });
  let boardPaper = 0;
  for (let y = 12; y < 48; y++) for (let x = 100; x < 140; x++) {
    if (skyShut.tone[y * WIDE + x] === 0 && skyOpen.tone[y * WIDE + x] !== 0) boardPaper++;
  }
  assert.ok(boardPaper > 100, 'the Gravitas sigil board reads cleanly in front of the Sky porch: ' + boardPaper);

  // Stone Country's perimeter cliff stays rock, and the Conservatory's planters are benches, not bookcases
  const stone = Country.survey(load('stone'), []);
  assert.ok(stone.block[stone.index(0, 10)] < 1.45, 'Stone Country outer cliff is rock height, not a house');
  const cons = Country.survey(load('conservatory'), []);
  const study = Country.survey(load('cairn_study'), []);
  assert.notEqual(cons.skin[cons.index(4, 6)], study.skin[study.index(3, 6)], 'Conservatory planters do not wear bookcase shelves');

  // A square of ink, in front of a wall and behind it
  const n = 16, drawn = { n, cells: new Uint8Array(n * n).fill(2), bare: 0 }, colours = { paper: 1, ink: 2, warm: 3 };
  const inked = (x, y) => {
    const { eye } = look(field({ '7,5': '#' }), 7, 8, 'Up');
    const px = new Uint32Array(4 * WIDE * HIGH);
    const box = Country.figure(eye, drawn, x + 0.5, y + 0.5, 0, [0, 0], px, 2 * WIDE, colours);
    return { box, ink: count(Array.from(px)) };
  };
  const before = inked(7, 6), behind = inked(7, 3);
  assert.equal(before.ink, before.box.size ** 2, 'before it, whole');
  assert.equal(behind.ink, 0, 'behind it, not at all');
  assert.ok(before.box.size > behind.box.size);
  assert.equal(inked(7, 11).box, null, 'and at her back there is nothing to see');
  // A drawing is a hundred and twenty-eight across, and that is what it is one tile off
  assert.equal(inked(7, 7).box.size, 128);
});

test('the same place, faced the same way, is the same picture, and in five weaves', () => {
  const map = load('shallows'), other = load('stone');
  const px = () => {
    const out = new Uint32Array(4 * WIDE * HIGH);
    Country.develop(Lens.eyeAt(9, 9, Lens.yawOf('Left')), out, 2 * WIDE, { paper: 1, ink: 2, warm: 3 });
    return out;
  };
  const first = look(map, 9, 9, 'Left'), drawn = px();
  look(other, 5, 11, 'Up');
  look(map, 20, 12, 'Down');
  const again = look(map, 9, 9, 'Left');
  assert.deepEqual(again.tone, first.tone);
  assert.deepEqual(px(), drawn);
  assert.ok(drawn.every(c => c >= 1 && c <= 3), 'paper, ink, and the one warm mark');
  assert.ok(first.tone.every(t => t % 4 === 0 && t <= 16 || [Country.PAPER, Country.INK, Country.WARM].includes(t)));
  // Nor does it matter what she has seen before: a country fresh to the eye is the same
  const file = require.resolve('../web/strata-country.js');
  const mine = require.cache[file];
  delete require.cache[file];
  const Fresh = require(file);
  require.cache[file] = mine;
  Fresh.look({ map: load('shallows'), eye: Lens.eyeAt(20, 12, Lens.yawOf('Up')), time: 0, extras: [] });
  Fresh.look({ map: load('shallows'), eye: Lens.eyeAt(9, 9, Lens.yawOf('Left')), time: 0, extras: [] });
  assert.deepEqual(Fresh.tone.slice(), first.tone);
  // A whole turn later she is looking the same way
  Country.look({ map, eye: Lens.eyeAt(9, 9, Lens.yawOf('Left') + 2 * Math.PI), time: 0, extras: [] });
  assert.ok(count(Array.from(Country.tone, (t, i) => t !== first.tone[i])) < 40);
});

test('every place in the game can be stood in and looked round', () => {
  for (const file of fs.readdirSync(MAPS)) {
    const map = load(file.replace('.map', ''));
    let stands = 0;
    map.tiles.forEach((line, y) => [...line].forEach((ch, x) => {
      if (!'._,=+'.includes(ch) || (x * 7 + y * 3) % 5) return;
      stands++;
      const views = Lens.COMPASS.map(way => look(map, x, y, way));
      for (const seen of views) assert.ok(new Set(seen.tone).size > 1, `${map.id} ${x},${y} is blank`);
    }));
    assert.ok(stands, map.id);
  }
});
