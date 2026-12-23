// The pieces as drawings: strictly 1-bit, and no two alike.
// Run: node --test game/tests/art.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '../..');
const SIDE = 128;
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const page = {};
page.window = page;
vm.runInNewContext(read('pieces.js'), page);
const pieces = JSON.parse(JSON.stringify(page.RastreusPieces));

// Every ink rectangle of the SVG, on the 128 grid. Mola Strata is on 64, so she is doubled.
function inkOf(file) {
  const svg = read(file);
  const k = SIDE / Number(svg.match(/viewBox="0 0 (\d+) \1"/)[1]);
  const ink = new Uint8Array(SIDE * SIDE);
  const boxes = [
    ...svg.matchAll(/M(\d+) (\d+)h(\d+)v(\d+)h-\3z/g),
    ...svg.matchAll(/<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"/g)
  ];
  for (const [x, y, w, h] of boxes.map(m => m.slice(1, 5).map(n => n * k))) {
    for (let j = y; j < y + h; j++) ink.fill(1, j * SIDE + x, j * SIDE + x + w);
  }
  return ink;
}

// The three measures in DESIGN.md: ink as a share of the square, in points; the width of
// what is drawn over its height; and how much of its ink falls on ink when it is mirrored.
function measure(ink) {
  let count = 0, left = SIDE, right = 0, top = SIDE, foot = 0;
  ink.forEach((on, i) => {
    if (!on) return;
    const x = i % SIDE, y = Math.floor(i / SIDE);
    count++;
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); foot = Math.max(foot, y);
  });
  let both = 0, either = 0;
  for (let y = top; y <= foot; y++) {
    for (let x = left; x <= right; x++) {
      const a = ink[y * SIDE + x], b = ink[y * SIDE + left + right - x];
      both += a & b;
      either += a | b;
    }
  }
  return { ink: 100 * count / (SIDE * SIDE), aspect: (right - left + 1) / (foot - top + 1), mirror: both / either };
}

test('no two pieces are close in ink, aspect, and mirror symmetry all at once', () => {
  const all = pieces.map(p => ({ id: p.id, ...measure(inkOf(p.art)) }));
  const close = all.flatMap((a, i) => all.slice(i + 1)
    .filter(b => Math.abs(a.ink - b.ink) < 2 && Math.abs(a.aspect - b.aspect) < 0.1 && Math.abs(a.mirror - b.mirror) < 0.1)
    .map(b => a.id + ' ~ ' + b.id));
  // The one exception, accepted by the owner. Redraw a new piece; do not add it here.
  assert.deepEqual(close, ['nautilus-cairn ~ corvus-flint']);
});

test('the creatures are drawn alike: 128 square, black on white, a line to a row', () => {
  for (const { id, name, art, description } of pieces.slice(2)) {
    const svg = read(art);
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 128 128" width="512" height="512" shape-rendering="crispEdges" role="img" aria-label="/, id);
    assert.deepEqual([...svg.matchAll(/fill="([^"]+)"/g)].map(m => m[1]), ['#FFFFFF', '#000000'], id);
    assert.doesNotMatch(svg, /<(text|image|style|script|use|filter)/, id);
    const rows = svg.match(/ d="\n([\s\S]*?)\n\s*"/)[1].split('\n');
    const at = rows.map(row => {
      const runs = [...row.matchAll(/M(\d+) (\d+)h(\d+)v1h-\3z/g)];
      assert.equal(runs.map(m => m[0]).join(''), row.trim(), id);
      assert.ok(runs.every(m => m[2] === runs[0][2] && Number(m[1]) + Number(m[3]) <= SIDE), id);
      return Number(runs[0][2]);
    });
    assert.ok(at.every((y, i) => y < SIDE && (!i || y > at[i - 1])), id);
    assert.ok(svg.includes(name), id);
    if (pieces.findIndex(p => p.id === id) >= 64) assert.ok(svg.includes(`(${name}): ${description}"`), id);
  }
});

test('the gallery-only pieces can blink, and every eye is on its piece', () => {
  const eyes = JSON.parse(JSON.stringify(vm.runInNewContext('(' + read('blink.js').match(/var EYES = (\{[\s\S]*?\n {2}\});/)[1] + ')')));
  for (const { id, art } of pieces.slice(64)) {
    assert.ok(eyes[id] && eyes[id].length, id);
    const ink = inkOf(art);
    for (const [left, top, right, foot] of eyes[id]) {
      assert.ok(left < right && top < foot && right < SIDE && foot < SIDE, id);
      const inside = [];
      for (let y = top; y <= foot; y++) for (let x = left; x <= right; x++) inside.push(ink[y * SIDE + x]);
      assert.ok(inside.includes(0) && inside.includes(1), id + ': an eye has white and a pupil');
    }
  }
});
