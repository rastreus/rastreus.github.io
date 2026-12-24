const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { launch, missing } = require('./chrome.js');

const dir = path.join(__dirname, '../web/views');
const ids = fs.readdirSync(dir).filter(f => f.endsWith('.png')).map(f => f.slice(0, -4));

// The views in a strip, each one ink (1) or paper (0) a pixel
function views(id) {
  const file = fs.readFileSync(path.join(dir, id + '.png'));
  const n = file.readUInt32BE(16), at = file.indexOf('IDAT');
  const raw = zlib.inflateSync(file.subarray(at + 4, at + 4 + file.readUInt32BE(at - 4)));
  return Array.from({ length: file.readUInt32BE(20) / n }, (_, v) => Uint8Array.from({ length: n * n }, (_, i) =>
    raw[(v * n + Math.floor(i / n)) * (n / 8 + 1) + 1 + ((i % n) >> 3)] >> (7 - (i & 7)) & 1 ^ 1));
}

test('a strip is a whole revolution in one bit, within its allowance', () => {
  const window = {};
  require('node:vm').runInNewContext(fs.readFileSync(path.join(__dirname, '../../pieces.js'), 'utf8'), { window });
  assert.deepEqual(ids, Array.from(window.RastreusPieces, p => p.id).sort());
  for (const id of ids) {
    const png = fs.readFileSync(path.join(dir, id + '.png'));
    const n = id === 'mola-strata' ? 64 : 128;
    assert.ok(png.length <= (n === 64 ? 12 : 40) * 1024, `${id}: ${png.length}`);
    assert.deepEqual([...png.subarray(24, 26)], [1, 0], id);
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [n, n * 48], id);
  }
});

test('the files for agents say how many turn', () => {
  assert.equal(ids.length, 80);
  for (const file of ['llms.txt', 'llms-full.txt']) {
    assert.match(fs.readFileSync(path.join(__dirname, '../..', file), 'utf8'), /All eighty pieces turn all the way round\./, file);
  }
});

test('every strip is still what its model gives', async () => {
  const { MODELS } = await import('../../views.mjs');
  assert.deepEqual(Object.keys(MODELS).sort(), ids);
  const { Worker } = require('node:worker_threads');
  const count = Math.min(ids.length, 6, require('node:os').availableParallelism());
  await Promise.all(Array.from({ length: count }, (_, index) => new Promise((resolve, reject) => {
    const workerData = ids.filter((_, i) => i % count === index).map(id => {
      const strip = views(id);
      return { id, samples: [0, 17].map(v => [v, strip[v]]) };
    });
    new Worker(path.join(__dirname, 'check-views.mjs'), { workerData })
      .on('error', reject).on('exit', code => code ? reject(Error('strip worker exited ' + code)) : resolve());
  })));
});

test('Trigon closes at the left foot only from the drawing', () => {
  const strip = views('trigon-beryl');
  const row = (v, y) => strip[v].subarray(y*128, (y+1)*128);
  assert.ok(row(0, 102).subarray(5, 89).every(Boolean));
  assert.ok(row(0, 83).subarray(54, 74).every(on => !on));
  // Edge on, the sill and the free end occupy separate depth intervals.
  for (const v of [12, 36]) {
    const ends = row(v, 102);
    assert.ok(ends.subarray(44, 58).some(Boolean));
    assert.ok(ends.subarray(70, 84).some(Boolean));
    assert.ok(!ends.subarray(59, 69).some(Boolean));
  }
});

test('Furca’s middle shin ends in air ahead of the lintel', () => {
  const strip = views('furca-rutile');
  for (const v of [12, 36]) {
    const ink = (x,y) => strip[v][128*y + (v === 12 ? x : 127-x)];
    assert.ok(ink(93,52));
    assert.ok(ink(78,51));
    for (let x=80; x<85; x++) {
      for (let y=48; y<60; y++) assert.equal(ink(x,y), 0);
    }
  }
});

test('Lacuna is cut through, with an eye in the hollow on both faces', () => {
  const strip = views('lacuna-chert');
  for (const v of [0, 24]) {
    const at = (x, y) => strip[v][128*y + (v ? 127-x : x)];
    assert.equal(at(61, 27), 1);
    for (const [x,y] of [[52,27], [63,42], [61,76], [62,91]]) assert.equal(at(x,y), 0);
  }
});

test('Limen’s doorway goes in from the front and is walled up behind', () => {
  const strip = views('limen-travertine');
  const inked = v => { let sum = 0; for (let y = 84; y < 98; y++) for (let x = 48; x < 81; x++) sum += strip[v][128*y + x]; return sum / 14 / 33; };
  assert.ok(inked(0) > 0.95);
  assert.ok(inked(24) < 0.7);
});

test('Nidus is a comb with two sides: seven cells open, seven capped', () => {
  const strip = views('nidus-lonsdaleite');
  // The floor of a cell goes round behind its occupant; a cap has nobody on it
  for (const [x, y] of [[45, 36], [79, 36], [28, 65], [62, 65], [96, 65], [45, 94], [79, 94]]) {
    let sum = 0;
    for (let v = -5; v < 6; v++) for (let u = -5; u < 6; u++) sum += strip[24][128*(y+v) + 124 - x - u];
    // The sleeper in one has begun to eat its way out
    assert.equal(sum < 60, x !== 96, `the cap at ${x},${y} is ${sum} of 121 ink`);
  }
  assert.equal(strip[0][128*66 + 62], 1);
});

// Where the eyes are drawn: [left, top, right, bottom], and none behind.
// The outline cannot tell whether a creature kept its face
const EYES = {
  'talpa-anthracite': [[39, 31, 53, 38], [76, 31, 91, 38]], 'cetus-marl': [[15, 51, 36, 65]],
  'stilla-calcite': [[55, 30, 64, 36], [52, 89, 63, 98]], 'oniscus-basalt': [[47, 20, 60, 30], [69, 20, 82, 30]],
  'catena-opal': [[10, 54, 21, 64]], 'sopor-granite': [[20, 66, 36, 71]], 'polypus-agate': [[54, 57, 75, 72]],
  'fumus-barite': [[50, 28, 60, 35], [63, 28, 73, 35]], 'ala-selenite': [[58, 45, 70, 52]], 'cometes-rime': [[28, 76, 39, 83]],
  'ovum-regolith': [[72, 34, 86, 45], [90, 41, 101, 49]], 'eclipsis-tektite': [[41, 61, 61, 69], [67, 61, 87, 69]],
  'anulus-chondrite': [[46, 55, 58, 65], [69, 51, 80, 60]], 'grus-iolite': [[16, 42, 20, 46]],
  'satelles-kamacite': [[45, 31, 57, 42]], 'custos-pallasite': [[66, 18, 70, 23]],
  'agaricus-jasper': [[51,72,60,77],[69,72,78,77]], 'filix-malachite': [[53,32,68,47]],
  'radix-peat': [[50,48,79,60]], 'drosera-amber': [[46,44,70,56]],
  'physarum-ochre': [[11,41,20,50],[31,24,42,35],[58,17,71,30],[86,27,99,39],[104,54,117,66],[95,83,108,93]],
  'lycoperdon-chalk': [[76,13,84,21],[95,13,102,20],[31,78,52,88],[56,78,76,88]],
  'clathrus-cinnabar': [[51,75,57,80],[67,75,73,80]], 'arum-onyx': [[55,42,66,47],[81,42,91,47]],
  'trigon-beryl': [[39,42,49,55],[95,69,102,80],[41,107,60,114]],
  'furca-rutile': [[37,34,52,42],[59,34,74,42]], 'plica-talc': [[41,13,50,18]],
  'tessera-slate': [[106,14,117,24]], 'stella-galena': [[53,50,78,66]],
  'vortex-bismuth': [[56,60,62,64],[65,61,72,66]], 'libra-zircon': [[20,51,44,63],[90,53,111,65]],
  'umbra-graphite': [[41,35,58,46],[65,37,82,48]],
  'portitor-lignite': [[77,33,95,44],[34,80,46,88],[50,74,62,79],[63,87,75,91],[17,93,37,106]],
  'textrix-chrysotile': [[56,26,74,33],[20,95,38,104],[43,95,62,104],[66,95,86,104],[85,118,93,125]],
  'limen-travertine': [[44,25,59,34],[68,19,86,35],[53,70,76,81]],
  'vigil-dolerite': [[56,10,73,21],[45,19,58,28],[71,19,84,28]], 'excubitor-porphyry': [[21,51,38,61]],
  'cervus-fulgurite': [[50,56,60,65],[69,56,79,65]], 'baiulus-dunite': [[18,57,34,66]], 'claviger-hematite': [[50,20,77,35]],
  'tripus-taenite': [[15,26,30,40],[99,22,115,38],[66,76,82,91]],
  'instar-olivine': [[43,19,62,30],[67,19,86,30],[36,34,50,43],[79,34,93,43],[57,51,72,60],[39,65,51,74],[78,65,90,74],[55,70,63,79],[67,70,75,79],[58,87,71,95]],
  'scissio-breccia': [[20,55,110,72]], 'vesica-borax': [[13,93,30,108]], 'auris-troilite': [[20,108,27,114]],
  'lingua-suevite': [[95,41,112,57]],
  'reticulum-perovskite': [[60,17,72,30],[12,42,26,57],[90,42,105,56],[34,66,45,78],[92,67,104,79],[54,103,68,115]],
  'nidus-lonsdaleite': [[71,27,88,47],[53,57,72,71],[40,91,51,98],[88,59,104,72],[83,97,99,110]],
  'giraffa-septaria': [[91, 76, 100, 84]],
  'canis-vermiculite': [[17, 33, 24, 42]],
  'bufo-hiddenite': [[24, 21, 43, 37], [84, 21, 103, 37]],
  'erinaceus-ozokerite': [[22, 90, 32, 101]],
  'cuculus-quartz': [[46, 57, 62, 68]],
  'pagurus-kaolin': [[47, 26, 58, 37], [70, 26, 81, 37]],
  'milvus-aerinite': [[38, 15, 46, 23]],
  'felis-bitumen': [[92, 97, 102, 105], [108, 97, 117, 105]],
  'helix-coquina': [[4, 30, 17, 43], [25, 24, 40, 39]],
  'spheniscus-cryolite': [[34, 16, 45, 28], [50, 16, 61, 28]],
  'equus-wollastonite': [[46, 19, 58, 31]],
  'crocodilus-phonolite': [[81, 18, 94, 30]],
  'lepus-mirabilite': [[28, 39, 38, 51], [47, 39, 57, 51]],
  'cygnus-steatite': [[38, 27, 47, 36]],
  'anguis-electrum': [[34, 17, 51, 34]],
  'bradypus-pumice': [[49, 50, 58, 58], [70, 50, 79, 58]]
};
test('creatures 017–080 keep the eyes they were drawn with, and have none behind', async () => {
  const { drawing } = await import('../../views.mjs');
  const window = {};
  require('node:vm').runInNewContext(fs.readFileSync(path.join(__dirname, '../../pieces.js'), 'utf8'), { window });
  assert.deepEqual(Object.keys(EYES), Array.from(window.RastreusPieces.slice(16), p => p.id));
  for (const [id, boxes] of Object.entries(EYES)) {
    const strip = views(id), art = drawing(id);
    // How much of the drawn eye is there, seen from in front or through from behind
    const alike = (view, l, t, r, b, flip) => {
      let same = 0;
      for (let y = t; y < b; y++) for (let x = l; x < r; x++) same += art[y * 128 + x] === view[y * 128 + (flip ? 127 - x : x)];
      return same / (r - l) / (b - t);
    };
    for (const [l, t, r, b] of boxes) {
      const front = alike(strip[0], l, t, r, b);
      assert.ok(front > (id === 'anulus-chondrite' ? 0.75 : 0.85), `${id} has lost an eye: ${front.toFixed(2)}`);
      const behind = alike(strip[24], l, t, r, b, true);
      assert.ok(behind < front - 0.1, `${id} has an eye behind: ${behind.toFixed(2)}`);
    }
  }
});

// A thing far from the axis swings nearer the glass, and the frame would cut it off
test('no creature turns out of its frame', () => {
  for (const id of ids) views(id).forEach((view, v) => {
    const n = Math.sqrt(view.length);
    let cut = 0;
    for (let i = 0; i < n; i++) cut += view[i] + view[n * (n - 1) + i] + view[i * n] + view[i * n + n - 1];
    assert.ok(cut === 0, `${id} is cut off at ${v}`);
  });
});

test('no back among 017–080 is the front seen through', () => {
  for (const id of Object.keys(EYES)) {
    const strip = views(id);
    let differ = 0, inked = 0;
    strip[0].forEach((on, i) => { differ += on !== strip[24][i - 2 * (i % 128) + 127]; inked += on; });
    assert.ok(differ > inked * 0.2, `${id}: ${(differ / inked).toFixed(2)}`);
  }
});

// The dissolve is only as good as this: the solid has to begin where the drawing stands
test('a creature leaves its drawing in the same outline', async () => {
  const { agreement } = await import('../../views.mjs');
  for (const id of ids) {
    const strip = views(id), least = strip[0].length === 64 * 64 ? 0.85 : 0.9;
    const kept = agreement(id, strip[0]);
    assert.ok(kept >= least, `${id} keeps ${kept.toFixed(3)} of its outline`);
    assert.ok(agreement(id, strip[12]) < kept, `${id} looks more like its drawing a quarter turn on`);
  }
});

test('the staggered mica sheets show a narrow profile on either side', async () => {
  const { agreement } = await import('../../views.mjs');
  const id = 'persona-mica', strip = views(id);
  for (const v of [12, 36]) assert.ok(agreement(id, strip[v]) < 0.55);
});

test('the knot sweeps less than half a band pitch per cut', async () => {
  const { MODELS, VIEWS, knot } = await import('../../views.mjs');
  const { sample } = MODELS['nodus-gneiss'];
  const step = 2 * Math.PI / VIEWS;
  const halfPitch = Math.PI * knot.radius / knot.bands;
  for (let i = 0; i < VIEWS; i++) {
    const a = sample(i * step), b = sample((i + 1) * step);
    if (i % (VIEWS / 4) === 0) assert.ok(Math.abs(a - i * step) < 1e-10);
    // Bound horizontal travel by the spine's displacement plus the
    // longest chord any point on the tube can travel relative to it.
    const rim = 2 * knot.radius * Math.sin((b - a) / 2);
    for (let j = 0; j < 720; j++) {
      const [x, , z] = knot.spine(j * Math.PI / 360);
      const screen = t => x * Math.cos(t) + z * Math.sin(t);
      assert.ok(Math.abs(screen(b) - screen(a)) + rim < halfPitch, 'cut ' + i);
    }
  }
});

test('two manual steps bring Mola squarely to front or back', async () => {
  const { MODELS } = await import('../../views.mjs');
  const { sample, rest } = MODELS['mola-strata'];
  assert.equal(sample(0, rest), 0);
  for (const quarter of [Math.PI / 2, 3 * Math.PI / 2]) {
    assert.ok(Math.abs(sample(quarter, rest) + rest * Math.PI / 180 - quarter) < 1e-10);
  }
});

// No view is a repeat, and none is a jump: the last leads into the first like any other
test('a turn has no seam', () => {
  for (const id of ids) {
    const strip = views(id);
    const inked = strip.reduce((sum, v) => sum + v.reduce((a, b) => a + b), 0) / strip.length;
    const moved = strip.map((v, i) => v.reduce((sum, on, j) => sum + (on !== strip[(i + 1) % strip.length][j]), 0));
    const usual = [...moved].sort((a, b) => a - b)[24];
    moved.forEach((m, i) => {
      assert.ok(m > inked * 0.05, `${id} stands still at ${i}`);
      assert.ok(m < usual * 1.8, `${id} jumps at ${i}: ${m} of ${usual}`);
    });
  }
});

test('creatures rest as they were drawn, and turn by hand', { skip: missing }, async t => {
  const chrome = await launch();
  t.after(() => chrome.close());
  const page = await chrome.open('game.html', { still: true });
  await page.until('window.StrataGame');
  assert.deepEqual(await page.run(() => RastreusPieces.filter(p => StrataViews.has(p.id)).map(p => p.id).sort()), ids);
  const kinds = await page.run(async ids => {
    const kinds = new Set(), resting = [];
    for (const id of ids) {
      kinds.add(RastreusPieces.find(p => p.id === id).distinctive);
      const v = await new Promise(resolve => {
        const viewer = StrataViews.viewer(id, () => resolve(viewer));
      });
      const seen = new Set();
      if (!v.resting()) throw Error(id + ' does not begin at rest');
      for (let i = 0; i < 8; i++) {
        seen.add(v.paint().toDataURL());
        v.step(1);
      }
      if (seen.size !== 8 || !v.resting()) throw Error(id + ' does not come round');
      v.step(-1);
      if (seen.size !== seen.add(v.paint().toDataURL()).size) throw Error(id + ' is another creature the other way round');
      v.step(1);
      v.run(true);
      resting.push([id, v]);
    }
    // Longer than the initial rest. A second check after stepping catches
    // timers that stay alive while a visitor holds a side view.
    await new Promise(resolve => setTimeout(resolve, 3800));
    for (const [id, v] of resting) {
      if (!v.resting()) throw Error(id + ' turned under reduced motion');
      v.step(1);
    }
    const held = resting.map(([, v]) => v.paint().toDataURL());
    await new Promise(resolve => setTimeout(resolve, 600));
    resting.forEach(([id, v], i) => {
      if (v.resting() || v.paint().toDataURL() !== held[i]) throw Error(id + ' moved after a step');
      v.run(false);
    });
    return kinds.size;
  }, ids);
  assert.equal(kinds, 5);

  // Asked to be still, nothing turns until it is turned
  const title = 'document.querySelector("#strata-canvas").toDataURL()';
  const plate = '#strata-dex .dex-plate', turned = plate + ' canvas:not([hidden])';
  const shown = page => page.run(s => document.querySelector(s)?.toDataURL() || 'at rest', turned);
  const initial = await page.run(title);
  await page.pause(300);
  assert.equal(await page.run(title), initial);
  await page.press('ArrowRight');
  const stepped = await page.run(title);
  assert.notEqual(stepped, initial);
  await page.press('ArrowLeft');
  assert.equal(await page.run(title), initial);
  await page.press('b');
  await page.click('.dex-entry');
  await page.until(s => document.querySelector(s + ' canvas')?.width === 64, plate);
  await page.pause(300);
  assert.equal(await shown(page), 'at rest');
  await page.click(plate);
  const card = await shown(page);
  assert.notEqual(card, 'at rest');
  await page.pause(500);
  assert.equal(await shown(page), card);
  assert.deepEqual(page.errors, []);
});

// The cast as one work: whoever it is, it is the same turn. The viewer's timers are worked by
// hand here, so a whole revolution of all eighty takes no longer than painting them
test('all eighty leave their drawing, go once round in forty-eight cuts, and come home alike', { skip: missing }, async t => {
  const chrome = await launch();
  t.after(() => chrome.close());
  const page = await chrome.open('game.html');
  await page.until('window.StrataGame');
  const turns = await page.run(async ids => {
    const { setTimeout, clearTimeout } = window;
    const turns = {};
    for (const id of ids) for (const arriving of [false, true]) {
      const v = await new Promise(resolve => { const made = StrataViews.viewer(id, () => resolve(made), arriving); });
      const due = [], beats = [], pictures = [], began = v.resting();
      window.setTimeout = (then, ms) => due.push([then, ms]);
      window.clearTimeout = () => {};
      v.run(true);
      while (due.length && beats.length < 200) {
        const [then, ms] = due.shift();
        beats.push(ms);
        then();
        pictures.push(v.paint().toDataURL());
        if (!arriving && v.resting()) break;
      }
      const home = v.resting();
      v.run(false);
      Object.assign(window, { setTimeout, clearTimeout });
      turns[id + (arriving ? ' met' : '')] = { began, home, beats, cuts: new Set(pictures.slice(8, 56)).size };
    }
    return turns;
  }, ids);
  assert.equal(Object.keys(turns).length, 160);
  const { 'corvus-flint': round, 'corvus-flint met': met, 'mola-strata': mola } = turns;
  for (const id of ids) {
    // Eight steps of the dissolve, forty-eight cuts, and eight steps back
    const turn = turns[id], arrival = turns[id + ' met'];
    assert.ok(turn.began && turn.home, id);
    assert.equal(turn.beats.length, 64, id);
    assert.equal(turn.cuts, 48, id + ' repeats a cut');
    if (id !== 'mola-strata') assert.deepEqual(turn.beats, round.beats, id + ' keeps its own time');
    assert.ok(!arrival.began && arrival.home, id + ' does not turn to face you');
    assert.equal(arrival.beats.length, 32, id);
    assert.deepEqual(arrival.beats, met.beats, id);
  }
  // Mola alone looks out of the picture on her way
  assert.equal(mola.beats.filter(ms => ms === 1200).length, 1);
  assert.deepEqual(page.errors, []);
});

// The measure of the gallery, taken of the solids: two may pass through a like pose, but not
// keep it up. The pair accepted as drawings part as soon as they turn
test('no two of the eighty stay alike as they turn', () => {
  const poses = [0, 6, 12, 18, 24, 30, 36, 42];
  const cast = ids.map(id => {
    const strip = views(id), n = Math.sqrt(strip[0].length);
    return poses.map(v => {
      let ink = 0, left = n, right = 0, top = n, foot = 0, both = 0, either = 0;
      strip[v].forEach((on, i) => {
        if (!on) return;
        const x = i % n, y = Math.floor(i / n);
        ink++;
        left = Math.min(left, x); right = Math.max(right, x);
        top = Math.min(top, y); foot = Math.max(foot, y);
      });
      for (let y = top; y <= foot; y++) for (let x = left; x <= right; x++) {
        const a = strip[v][y * n + x], b = strip[v][y * n + left + right - x];
        both += a & b;
        either += a | b;
      }
      return [100 * ink / n / n, (right - left + 1) / (foot - top + 1), both / either];
    });
  });
  const alike = (a, b) => poses.filter((_, i) =>
    Math.abs(a[i][0] - b[i][0]) < 2 && Math.abs(a[i][1] - b[i][1]) < 0.1 && Math.abs(a[i][2] - b[i][2]) < 0.1).length;
  ids.forEach((a, i) => ids.slice(i + 1).forEach((b, j) => {
    const poses = alike(cast[i], cast[i + 1 + j]);
    assert.ok(poses < 6, `${a} and ${b} are alike in ${poses} poses of 8`);
  }));
  assert.ok(alike(cast[ids.indexOf('nautilus-cairn')], cast[ids.indexOf('corvus-flint')]) < 4);
});

// Into the grass of Stone Country until one of its turning creatures comes
function meet() {
  StrataGame.begin(42);
  const save = JSON.parse(StrataGame.save());
  for (let k = 1; k < 60; k++) {
    StrataGame.load(JSON.stringify({ ...save, player: { ...save.player, map_id: 'stone', x: 7, y: 18 }, rng: { state: 1e15 + k * 7919e9 } }));
    for (let i = 0; i < 40 && StrataGame.view().mode === 'overworld'; i++) StrataGame.step({ Move: i % 2 ? 'Left' : 'Right' });
    const { battle } = StrataGame.view();
    if (battle && StrataViews.has(battle.enemy_svg.slice(9, -4))) return battle.enemy_svg;
  }
}

test('left alone it leaves its drawing and turns; a creature met turns to face you once', { skip: missing }, async t => {
  const chrome = await launch();
  t.after(() => chrome.close());
  const [card, field] = await Promise.all([chrome.open('game.html'), chrome.open('game.html')]);
  await Promise.all([card.until('window.StrataGame'), field.until('window.StrataGame')]);
  await card.press('b');
  await card.click('.dex-entry');
  const turned = '#strata-dex .dex-plate canvas:not([hidden])';
  await card.until(s => !!document.querySelector(s), turned);
  const first = await card.run(s => document.querySelector(s).toDataURL(), turned);
  await card.until((s, before) => document.querySelector(s).toDataURL() !== before, turned, first);

  const gallery = await chrome.open('gallery.html#bradypus-pumice');
  await gallery.until('!!document.querySelector(".dex-plate canvas:not([hidden])")');
  assert.deepEqual(gallery.errors, []);

  const met = await field.run(meet);
  assert.ok(met);
  const face = () => field.run(() => {
    const c = document.querySelector('#strata-canvas'), s = c.width / 480;
    const data = c.getContext('2d').getImageData(182 * s, 40 * s, 116 * s, 100 * s).data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum = (sum * 31 + data[i]) % 1000000007;
    return sum;
  });
  const save = await field.run('StrataGame.save()');
  const seen = new Set();
  for (let i = 0; i < 24; i++) {
    seen.add(await face());
    await field.pause(50);
  }
  assert.ok(seen.size > 8, `turned through ${seen.size}`);
  await field.pause(2500); // Nodus and Persona are held still, but for a breath
  assert.equal(await field.run('StrataGame.save()'), save, 'a turn is not a turn of the game');
  assert.deepEqual([...card.errors, ...field.errors], []);
});

test('one whose views come late has already been seen, and does not turn its back', { skip: missing }, async t => {
  const chrome = await launch();
  t.after(() => chrome.close());
  const page = await chrome.open('game.html');
  await page.until('window.StrataGame');
  await page.run(() => {
    const { viewer } = StrataViews;
    window.turned = 0;
    StrataViews.viewer = (...of) => {
      const made = viewer(...of), { paint } = made;
      made.paint = colors => {
        const picture = paint(colors);
        if (picture) window.turned++;
        return picture;
      };
      return made;
    };
  });
  await page.tell('Network.enable');
  await page.tell('Network.emulateNetworkConditions', { offline: false, latency: 1500, downloadThroughput: -1, uploadThroughput: -1 });
  assert.ok(await page.run(meet));
  await page.pause(2600);
  assert.equal(await page.run('turned'), 0);
  assert.deepEqual(page.errors, []);
});

test('what stands grows as she nears it, the same place is the same picture, and the picture walks after the step', { skip: missing }, async t => {
  const chrome = await launch();
  t.after(() => chrome.close());
  const [page, live] = await Promise.all([chrome.open('game.html', { still: true }), chrome.open('game.html')]);
  // On the road below the cottage, looking up it at the door
  const begin = p => p.until('window.StrataGame').then(() => p.run(() => {
    StrataGame.begin(42);
    const save = JSON.parse(StrataGame.save());
    StrataGame.load(JSON.stringify({ ...save, toast: null, player: { ...save.player, map_id: 'shallows', x: 13, y: 8, facing: 'Up' } }));
  }));
  await Promise.all([begin(page), begin(live)]);

  const seen = () => page.run(() => {
    const c = document.querySelector('#strata-canvas');
    const { data } = c.getContext('2d').getImageData(0, 40, c.width, c.height - 40);
    // How tall the house stands in the middle of the picture, and how far off
    const { kind, deep } = StrataCountry;
    let tall = 0;
    for (let y = 0; y < 160; y++) tall += kind[y * 240 + 120] === 1;
    return { all: data.reduce((sum, n) => (sum * 31 + n) % 1000000007, 7), tall, far: deep[78 * 240 + 120] };
  });
  const from = await seen(), views = [from];
  for (let n = 0; n < 3; n++) {
    await page.run(() => StrataGame.step({ Move: 'Up' }));
    views.push(await seen());
  }
  for (let n = 1; n < views.length; n++) {
    assert.ok(Math.abs(views[n - 1].far - views[n].far - 1) < 1e-4, 'each step is one tile nearer');
    assert.ok(views[n].tall > views[n - 1].tall, 'and the house stands higher for it');
    assert.ok(Math.abs(views[n].tall * views[n].far - from.tall * from.far) < 12, 'by the one lens');
  }
  await page.run(() => {
    StrataGame.step({ Move: 'Down' });
    const save = JSON.parse(StrataGame.save());
    StrataGame.load(JSON.stringify({ ...save, player: { ...save.player, y: 8 } }));
    StrataGame.face('Up');
  });
  assert.deepEqual(await seen(), from, 'the same place is the same picture');

  const walk = await live.run(async () => {
    const c = document.querySelector('#strata-canvas'), seen = new Set();
    const y = StrataGame.step({ Move: 'Up' }).player_y;
    for (const from = performance.now(); performance.now() - from < 300;) {
      await new Promise(requestAnimationFrame);
      seen.add(c.getContext('2d').getImageData(0, 60, c.width, 400).data.reduce((sum, n) => (sum * 31 + n) % 1000000007, 7));
    }
    return { y, frames: seen.size };
  });
  assert.equal(walk.y, 7, 'the step itself is not kept waiting');
  assert.ok(walk.frames > 2, `${walk.frames} pictures on the way`);
  assert.deepEqual([...page.errors, ...live.errors], []);
});

test('a narrow room is closed on every side, and what is in it is before its walls', { skip: missing }, async t => {
  const chrome = await launch();
  t.after(() => chrome.close());
  const page = await chrome.open('game.html', { still: true });
  await page.until('window.StrataGame');
  const rooms = await page.run(() => {
    StrataGame.begin(42);
    const save = JSON.parse(StrataGame.save());
    return ['cottage', 'cairn_study', 'conservatory', 'loom_vault'].map(map_id => {
      let looks = 0, out = 0;
      const { tiles } = StrataGame.load(JSON.stringify({ ...save, toast: '', player: { ...save.player, map_id, x: 5, y: 6 } })).map;
      tiles.forEach((line, y) => [...line].forEach((ch, x) => {
        if (!'_+,'.includes(ch) || (x + y) % 3) return;
        StrataGame.load(JSON.stringify({ ...save, toast: '', player: { ...save.player, map_id, x, y } }));
        for (const way of ['Up', 'Right', 'Down', 'Left']) {
          StrataGame.face(way);
          const last = way === 'Up' ? y : way === 'Down' ? tiles.length - y : way === 'Left' ? x : line.length - x;
          if (last + 1 > StrataLens.FAR) continue; // the long vault is lost in its own air
          looks++;
          // Along the horizon every line of sight ends at a wall, and at none past the last
          for (let u = 0; u < 240; u++) out += StrataCountry.deep[78 * 240 + u] > last + 1;
        }
      }));
      return { map_id, looks, out };
    });
  });
  for (const room of rooms) {
    assert.ok(room.looks > 20, room.map_id);
    assert.equal(room.out, 0, room.map_id + ' can be seen out of');
  }
  assert.deepEqual(page.errors, []);
});

test('Bestiary page and game cards turn all eighty alike under reduced motion', { skip: missing }, async t => {
  const chrome = await launch();
  t.after(() => chrome.close());
  async function cards(url) {
    const page = await chrome.open(url, { still: true });
    if (url === 'game.html') {
      await page.until('window.StrataGame');
      await page.press('b');
    }
    await page.until('document.querySelectorAll(".dex-entry").length === 80');
    const frames = await page.run(async () => {
      const result = [];
      for (const entry of document.querySelectorAll('.dex-entry')) {
        entry.click();
        const canvas = document.querySelector('.dex-plate canvas');
        for (let tries = 0; canvas.width === 300 && tries < 200; tries++)
          await new Promise(resolve => setTimeout(resolve, 10));
        if (!canvas.hidden || document.querySelectorAll('.dex-plate canvas').length !== 1)
          throw Error('Bad initial pose at ' + entry.textContent);
        document.querySelector('[aria-label="Turn right"]').click();
        if (canvas.hidden) throw Error('No turn at ' + entry.textContent);
        result.push(canvas.toDataURL());
        document.querySelector('[aria-label="Turn left"]').click();
        if (!canvas.hidden) throw Error('Did not return home at ' + entry.textContent);
      }
      return result;
    });
    assert.equal(new Set(frames).size, 80);
    assert.deepEqual(page.errors, []);
    return frames;
  }
  assert.deepEqual(await cards('gallery.html'), await cards('game.html'));
});

test('Umbra and Arum keep their ink when seen from behind', () => {
  for (const id of ['umbra-graphite', 'arum-onyx']) {
    const strip = views(id);
    const ink = v => strip[v].reduce((total, on) => total + on, 0);
    assert.ok(ink(24) > ink(0) * .8, id);
  }
});

test('each country lifts stone and growth, and growth gives way under whoever stands in it', { skip: missing }, async t => {
  const chrome = await launch();
  t.after(() => chrome.close());
  const page = await chrome.open('game.html', { width: 390, touch: true, still: true });
  await page.until('window.StrataGame');
  await page.run(() => StrataGame.begin(42));
  await page.until("performance.getEntriesByType('resource').some(r => r.name.endsWith('views/corvus-flint.png'))");
  // Arrange a small clearing in the presentation copy only. Repaint through the
  // theme listener so no step, random encounter or save can replace the fixture.
  const results = await page.run(async () => {
    StrataGame.face('Up');
    const v = StrataGame.view(), map = v.map, c = document.querySelector('#strata-canvas');
    const s = c.width / 480, ctx = c.getContext('2d');
    const crow = map.entities.find(e => e.svg_file?.includes('corvus'));
    Object.assign(crow, { x: 7, y: 5, active: true });
    Object.assign(v, { player_x: 7, player_y: 7 });
    map.tiles = map.tiles.map(row => '.'.repeat(row.length));
    // What is at (7, 5), two steps before her, with somebody there or nobody
    function paint(region, cover, actor) {
      map.region = region;
      map.tiles[5] = '.......' + cover + '.'.repeat(map.width - 8);
      map.entities = actor ? [crow] : [];
      document.dispatchEvent(new Event('rastreus:themechange'));
      return Array.from(new Uint32Array(ctx.getImageData(150 * s, 30 * s, 180 * s, 220 * s).data.buffer));
    }
    const changes = (a, b) => a.reduce((n, p, i) => n + (p !== b[i]), 0);
    const results = [];
    for (const region of ['Shallows', 'Grown Country', 'Stone Country', 'The Deep', 'The Sky', 'Quiet Rim']) {
      const bare = paint(region, '.'), met = paint(region, '.', true);
      const wall = paint(region, '#'), grass = paint(region, '"');
      const hidden = paint(region, '#', true), wading = paint(region, '"', true);
      // Of the pixels the creature itself puts on bare ground, those that growth takes from it, by height
      const wide = 180 * s, taken = [0, 0], own = [0, 0];
      let foot = 0;
      met.forEach((p, i) => { if (p !== bare[i]) foot = Math.floor(i / wide); });
      met.forEach((p, i) => {
        if (p === bare[i]) return;
        const low = Number(foot - Math.floor(i / wide) < 14 * s);
        own[low]++;
        taken[low] += wading[i] !== p;
      });
      results.push([region, changes(bare, wall) > 2000, changes(bare, grass) > 200, own[0] > 500,
        changes(hidden, wall) > 0, taken[0], taken[1] > 0]);
    }
    const before = c.toDataURL();
    await new Promise(resolve => setTimeout(resolve, 700));
    paint('Quiet Rim', '"', true);
    return { results, still: before === c.toDataURL() };
  });
  for (const [region, ...checks] of results.results) {
    assert.deepEqual(checks, [true, true, true, false, 0, true],
      region + ' wall, growth, a creature on bare ground, showing through stone, growth over its face, growth over its feet');
  }
  assert.ok(results.still);
  assert.deepEqual(page.errors, []);
});

test('Mola is whole under the Crown Basin arch; brambles and mist are solids seen from where she stands', { skip: missing }, async t => {
  const chrome = await launch();
  t.after(() => chrome.close());
  const page = await chrome.open('game.html', { still: true });
  await page.until('window.StrataGame');
  await page.run(() => StrataGame.begin(42));
  // Mola stands on row 3 of the Quiet Rim, over the arch of row 4. See her once, so that she is there.
  await page.run(() => {
    const save = JSON.parse(StrataGame.save());
    StrataGame.load(JSON.stringify({ ...save, player: { ...save.player, map_id: 'quiet_rim', x: 16, y: 5, facing: 'Up' } }));
  });
  await page.pause(400);
  const out = await page.run(() => {
    const base = JSON.parse(StrataGame.save());
    base.toast = '';
    const c = document.querySelector('#strata-canvas'), s = c.width / 480, ctx = c.getContext('2d');
    const picture = () => Array.from(new Uint32Array(ctx.getImageData(0, 40 * s, 480 * s, 280 * s).data.buffer));
    const paint = () => { document.dispatchEvent(new Event('rastreus:themechange')); return picture(); };

    StrataGame.load(JSON.stringify({ ...base, player: { ...base.player, map_id: 'quiet_rim', x: 16, y: 5, facing: 'Up' } }));
    const map = StrataGame.view().map;
    const under = tiles => {
      map.tiles[4] = tiles;
      const all = map.entities, there = paint();
      map.entities = all.filter(e => !(e.x === 16 && e.y === 3));
      const gone = paint();
      map.entities = all;
      return there.map((p, i) => p === gone[i] ? 0 : p);
    };
    const row = map.tiles[4], arch = under(row), open = under(row.replace(/HH/g, '..'));
    // What the arch takes of her, with the arch there and without
    const mola = open.filter(Boolean).length, lost = open.filter((p, i) => p && arch[i] !== p).length;

    // Brambles (B) and dark mist (D), from one side and from the other
    const leans = (map_id, x, y, ch) => {
      StrataGame.load(JSON.stringify({ ...base, player: { ...base.player, map_id, x, y, facing: 'Up' } }));
      const v = StrataGame.view(), row = v.map.tiles[y - 3];
      const put = what => {
        v.map.tiles[y - 3] = row.slice(0, x) + what + row.slice(x + 1);
        paint();
        return StrataCountry.deep.slice();
      };
      // The middle column of all that it is nearer than what was there
      const seen = at => {
        v.player_x = at;
        const stood = put(ch), cells = [];
        put('.').forEach((d, i) => { if (stood[i] < d) cells.push(i % 240); });
        return cells.reduce((a, b) => a + b, 0) / cells.length;
      };
      return seen(x - 1) > 130 && seen(x + 1) < 110;
    };
    return { mola, lost: lost / mola, brambleStands: leans('grown', 7, 8, 'B'), mistStands: leans('deep', 24, 8, 'D') };
  });
  assert.ok(out.mola > 2000, 'Mola is there: ' + JSON.stringify(out));
  assert.ok(out.lost < 0.1, 'and the arch leaves her face alone: ' + JSON.stringify(out));
  assert.ok(out.brambleStands && out.mistStands, JSON.stringify(out));
  assert.deepEqual(page.errors, []);
});

test('all five distinctives render distinct depth frames without card borders and stay still', { skip: missing }, async t => {
  const chrome = await launch();
  t.after(() => chrome.close());
  const page = await chrome.open('game.html', { still: true });
  await page.until('window.StrataGame');
  await page.run(() => StrataGame.begin(42));
  const res = await page.run(async () => {
    const base = JSON.parse(StrataGame.save());
    const c = document.querySelector('#strata-canvas'), s = c.width / 480, ctx = c.getContext('2d');
    const bg = getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number);
    const loadBattle = (eid, lid, reg) => {
      const foe = RastreusPieces[eid], lead = RastreusPieces[lid];
      const st = structuredClone(base);
      st.party = [{ species_id: lid, level: 3, bond_xp: 10, hp: Math.max(1, lead.hp || 30), max_hp: Math.max(1, lead.hp || 30), mood: 'Calm', met_in: 'Shallows', lessons: [1, 0, 0] }];
      st.mode = 'Battle';
      st.battle = {
        enemy_id: eid, enemy_name: foe.name, enemy_hp: foe.hp, enemy_max_hp: foe.hp,
        enemy_atk: foe.attack, enemy_def: foe.defence, enemy_level: 3,
        trust: 0, tidestone_used: false, inspected: false, ward_turns: 0, soften_turns: 0,
        is_boss: false, boss_tag: null, can_flee: true, region_name: reg,
        log: [foe.name + '.'], turn_in_battle: 1, outcome: 'Ongoing', acted_history: [], spoken: false, told: []
      };
      StrataGame.load(JSON.stringify(st));
    };
    const cases = [
      ['Sonus', 14, 4, 'Stone Country'],
      ['Somnus', 17, 4, 'The Deep'],
      ['Gravitas', 2, 0, 'Shallows'],
      ['Silentium', 8, 6, 'Stone Country'],
      ['Vigilia', 31, 14, 'The Sky']
    ];
    const frames = new Set();
    let allOpenTop = true, allLeadDrawn = true;
    for (const [kind, eid, lid, reg] of cases) {
      loadBattle(eid, lid, reg);
      await new Promise(r => setTimeout(r, 120));
      // Check left + right stage framing bands differ per distinctive
      const left = ctx.getImageData(144 * s, 100 * s, 30 * s, 72 * s).data;
      const right = ctx.getImageData(306 * s, 100 * s, 30 * s, 72 * s).data;
      let h = 2166136261;
      for (let i = 0; i < left.length; i += 8) h = Math.imul(h ^ left[i] ^ right[i], 16777619);
      frames.add(h >>> 0);
      // Old card top line at y = 26, x = 176..304 should now be mostly paper (no box border)
      const topRow = ctx.getImageData(176 * s, 26 * s, 128 * s, 1).data;
      let paperCount = 0;
      for (let i = 0; i < topRow.length; i += 4) {
        if (Math.abs(topRow[i] - bg[0]) < 8 && Math.abs(topRow[i + 1] - bg[1]) < 8 && Math.abs(topRow[i + 2] - bg[2]) < 8) paperCount++;
      }
      if (paperCount / (128 * s) < 0.8) allOpenTop = false;
      // Lead companion cutout at x = 402..466, y = 100..164 should contain ink
      const leadBox = ctx.getImageData(402 * s, 100 * s, 64 * s, 64 * s).data;
      let leadInk = 0;
      for (let i = 0; i < leadBox.length; i += 4) {
        if (Math.abs(leadBox[i] - bg[0]) > 20) leadInk++;
      }
      if (leadInk < 80) allLeadDrawn = false;
    }
    const stillA = c.toDataURL();
    await new Promise(r => setTimeout(r, 600));
    const stillB = c.toDataURL();
    return { uniqueFrames: frames.size, allOpenTop, allLeadDrawn, still: stillA === stillB };
  });
  assert.equal(res.uniqueFrames, 5, 'each distinctive must have its own depth frame');
  assert.ok(res.allOpenTop, 'foe should stand in space with no card top border');
  assert.ok(res.allLeadDrawn, 'lead companion cutout should render on the right plane');
  assert.ok(res.still, 'reduced motion battle stage must stay completely still');
  assert.deepEqual(page.errors, []);
});

test('battle reactions glance and lean without changing save state, and encounters cross far to near', { skip: missing }, async t => {
  const chrome = await launch();
  t.after(() => chrome.close());
  const page = await chrome.open('game.html', { still: false });
  await page.until('window.StrataGame');

  // 1. Real encounter far -> near crossing
  const enc = await page.run(async () => {
    StrataGame.begin(42);
    const s = JSON.parse(StrataGame.save());
    s.toast = '';
    let found = null, moveDir = 'Right';
    for (let k = 1; k < 60 && !found; k++) {
      StrataGame.load(JSON.stringify({ ...s, player: { ...s.player, map_id: 'stone', x: 7, y: 18 }, rng: { state: 1e15 + k * 7919e9 } }));
      for (let i = 0; i < 40 && StrataGame.view().mode === 'overworld'; i++) {
        const before = StrataGame.save();
        const dir = i % 2 ? 'Left' : 'Right';
        StrataGame.step({ Move: dir });
        if (StrataGame.view().mode === 'battle') { found = before; moveDir = dir; break; }
      }
    }
    if (!found) return null;
    StrataGame.load(found);
    await new Promise(r => setTimeout(r, 80));
    const c = document.querySelector('#strata-canvas');
    const seen = new Set();
    const afterView = StrataGame.step({ Move: moveDir });
    const immediateMode = afterView.mode;
    const savedAtStart = StrataGame.save();
    for (const from = performance.now(); performance.now() - from < 680;) {
      await new Promise(requestAnimationFrame);
      seen.add(c.getContext('2d').getImageData(0, 0, 480, 320).data.reduce((h, n, i) => (i % 64 === 0 ? Math.imul(h ^ n, 16777619) : h), 2166136261) >>> 0);
    }
    return { immediateMode, frames: seen.size, saveSame: StrataGame.save() === savedAtStart };
  });
  assert.ok(enc, 'found a wild encounter');
  assert.equal(enc.immediateMode, 'battle', 'encounter crossing never holds up choices');
  assert.ok(enc.frames >= 3, `expected >= 3 crossing frames, got ${enc.frames}`);
  assert.ok(enc.saveSame, 'crossing animations never mutate save state');

  // 2. Battle Inspect + Swap reaction motion without save drift
  const react = await page.run(async () => {
    const st = JSON.parse(StrataGame.save());
    const foe = RastreusPieces[14];
    st.party = [
      { species_id: 4, level: 3, bond_xp: 10, hp: 37, max_hp: 37, mood: 'Calm', met_in: 'Shallows', lessons: [1, 0, 0] },
      { species_id: 6, level: 3, bond_xp: 10, hp: 41, max_hp: 41, mood: 'Calm', met_in: 'Shallows', lessons: [1, 0, 0] }
    ];
    st.mode = 'Battle';
    st.battle = {
      enemy_id: 14, enemy_name: foe.name, enemy_hp: foe.hp, enemy_max_hp: foe.hp,
      enemy_atk: foe.attack, enemy_def: foe.defence, enemy_level: 3,
      trust: 0, tidestone_used: false, inspected: false, ward_turns: 0, soften_turns: 0,
      is_boss: false, boss_tag: null, can_flee: true, region_name: 'Stone Country',
      log: [foe.name + '.'], turn_in_battle: 1, outcome: 'Ongoing', acted_history: [], spoken: false, told: []
    };
    StrataGame.load(JSON.stringify(st));
    await new Promise(r => setTimeout(r, 350));
    const c = document.querySelector('#strata-canvas');
    const hash = () => c.getContext('2d').getImageData(160, 26, 300, 148).data.reduce((h, n, i) => (i % 32 === 0 ? Math.imul(h ^ n, 16777619) : h), 2166136261) >>> 0;
    StrataGame.step({ BattleAction: { Act: 'Inspect' } });
    const afterInspectSave = StrataGame.save();
    const inspectFrames = new Set();
    for (const from = performance.now(); performance.now() - from < 260;) {
      await new Promise(requestAnimationFrame);
      inspectFrames.add(hash());
    }
    const inspectSaveUnchanged = StrataGame.save() === afterInspectSave;
    const beforeSwap = StrataGame.view().party[0].slug;
    StrataGame.step({ BattleAction: { SwapCompanion: 1 } });
    const afterSwap = StrataGame.view().party[0].slug;
    return { inspectFrames: inspectFrames.size, inspectSaveUnchanged, swapped: beforeSwap !== afterSwap };
  });
  assert.ok(react.inspectFrames >= 2, `inspect should animate stage reaction, got ${react.inspectFrames}`);
  assert.ok(react.inspectSaveUnchanged, 'battle reactions must not alter save state');
  assert.ok(react.swapped, 'swap companion succeeds normally');
  assert.deepEqual(page.errors, []);
});

test('battle log sits on a cut edge, and endings stand Mola and Roundel on a projected plinth', { skip: missing }, async t => {
  const chrome = await launch();
  t.after(() => chrome.close());
  const page = await chrome.open('game.html', { still: true });
  await page.until('window.StrataGame');
  await page.until("performance.getEntriesByType('resource').some(r => r.name.endsWith('avatar.svg'))");
  await page.run(() => StrataGame.begin(42));
  await page.until("performance.getEntriesByType('resource').some(r => r.name.endsWith('roundel.svg'))");

  const stillRes = await page.run(async () => {
    const base = JSON.parse(StrataGame.save());
    const c = document.querySelector('#strata-canvas'), s = c.width / 480, ctx = c.getContext('2d');
    const bg = getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number);
    const hasInk = (x, y, w, h) => {
      const d = ctx.getImageData(x * s, y * s, w * s, h * s).data;
      let count = 0;
      for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - bg[0]) > 20) count++;
      return count;
    };
    const mostlyPaper = (x, y, w, h) => {
      const d = ctx.getImageData(x * s, y * s, w * s, h * s).data;
      let paper = 0, total = w * s * h * s;
      for (let i = 0; i < d.length; i += 4) {
        if (Math.abs(d[i] - bg[0]) < 8 && Math.abs(d[i + 1] - bg[1]) < 8 && Math.abs(d[i + 2] - bg[2]) < 8) paper++;
      }
      return paper / total >= 0.85;
    };

    // 1. Battle log ledge below the log panel
    const foe = RastreusPieces[14];
    const bt = structuredClone(base);
    bt.mode = 'Battle';
    bt.battle = {
      enemy_id: 14, enemy_name: foe.name, enemy_hp: foe.hp, enemy_max_hp: foe.hp,
      enemy_atk: foe.attack, enemy_def: foe.defence, enemy_level: 1,
      trust: 0, tidestone_used: false, inspected: false, ward_turns: 0, soften_turns: 0,
      is_boss: false, boss_tag: null, can_flee: true, region_name: 'Shallows',
      log: [foe.name + '.'], turn_in_battle: 1, outcome: 'Ongoing', acted_history: [], spoken: false, told: []
    };
    StrataGame.load(JSON.stringify(bt));
    const logLedgeInk = hasInk(24, 286, 432, 6);

    // 2. Victory plinth + open cutouts + stillness
    const vic = structuredClone(base);
    vic.mode = 'Victory';
    vic.ended_note = 'chord';
    StrataGame.load(JSON.stringify(vic));
    await new Promise(r => setTimeout(r, 120));
    const openMolaTop = mostlyPaper(163, 21, 68, 1);
    const openRoundelTop = mostlyPaper(249, 21, 68, 1);
    const molaInk = hasInk(166, 18, 64, 64);
    const roundelInk = hasInk(250, 18, 64, 64);
    const plinthInk = hasInk(150, 72, 180, 18);
    const tideInk = hasInk(0, 296, 480, 24);
    const shotA = c.toDataURL();
    await new Promise(r => setTimeout(r, 600));
    const shotB = c.toDataURL();
    return {
      logLedgeInk, openMolaTop, openRoundelTop, molaInk, roundelInk, plinthInk, tideInk,
      still: shotA === shotB
    };
  });
  assert.ok(stillRes.logLedgeInk > 100, `battle log should sit on a cut ledge, got ${stillRes.logLedgeInk} ink px`);
  assert.ok(stillRes.openMolaTop, 'Mola cutout should have no card box top border');
  assert.ok(stillRes.openRoundelTop, 'Roundel cutout should have no card box top border');
  assert.ok(stillRes.molaInk > 200 && stillRes.roundelInk > 200, 'both cutouts should render with ink');
  assert.ok(stillRes.plinthInk > 200, 'projected plinth should render beneath both cutouts');
  assert.ok(stillRes.tideInk > 500, 'calm Bayer tide should render along bottom edge');
  assert.ok(stillRes.still, 'reduced motion victory screen must stay still');
  assert.deepEqual(page.errors, []);

  // 3. Normal motion breathes/turns on victory without altering save state
  const live = await chrome.open('game.html', { still: false });
  await live.until('window.StrataGame');
  await live.run(() => StrataGame.begin(42));
  const liveRes = await live.run(async () => {
    const vic = JSON.parse(StrataGame.save());
    vic.mode = 'Victory';
    vic.ended_note = 'chord';
    StrataGame.load(JSON.stringify(vic));
    const saved = StrataGame.save();
    const c = document.querySelector('#strata-canvas');
    await new Promise(r => setTimeout(r, 120));
    const a = c.toDataURL();
    await new Promise(r => setTimeout(r, 950));
    const b = c.toDataURL();
    return { changed: a !== b, saveSame: StrataGame.save() === saved };
  });
  assert.ok(liveRes.changed, 'victory screen should breathe under normal motion');
  assert.ok(liveRes.saveSame, 'victory motion must not alter save state');
  assert.deepEqual(live.errors, []);
});

test('she faces the way she walks, every way is another picture, and it glides there', { skip: missing }, async () => {
  const browser = await launch();
  try {
    const page = await browser.open('game.html', { width: 1440, height: 900 });
    await page.until('window.StrataGame');
    const seen = await page.run(async () => {
      StrataGame.begin(42);
      const c = document.querySelector('#strata-canvas');
      const g = c.getContext('2d');
      const print = () => g.getImageData(0, 60, c.width, c.height - 60).data.reduce((h, n) => (h * 31 + n) % 1000000007, 7);
      const out = { headings: [StrataGame.heading()], depths: [] };
      // A step the game is told of outright, by an agent or a replay, turns her that way too.
      for (const Move of ['Down', 'Up', 'Left', 'Right']) {
        StrataGame.step({ Move });
        await new Promise(r => setTimeout(r, 600));
        out.headings.push(StrataGame.heading());
        out.depths.push(Array.from(StrataCountry.deep.slice(78 * 240, 79 * 240)).join());
      }
      // Follow one actual step from its first painted frame.
      StrataGame.step({ Move: 'Right' });
      const glide = new Set([print()]);
      for (let i = 0; i < 12; i++) {
        await new Promise(requestAnimationFrame);
        glide.add(print());
      }
      return { ...out, depths: new Set(out.depths).size, glide: glide.size };
    });
    assert.deepEqual(seen.headings, ['Right', 'Down', 'Up', 'Left', 'Right']);
    assert.equal(seen.depths, 4, 'no two ways have the same country before them');
    assert.ok(seen.glide >= 3, 'the step is seen on its way');
    assert.deepEqual(page.errors, []);
  } finally {
    await browser.close();
  }
});
