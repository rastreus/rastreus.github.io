const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch, missing } = require('./chrome.js');

const dir = path.join(__dirname, '../web/views');
const ids = fs.readdirSync(dir).filter(f => f.endsWith('.png')).map(f => f.slice(0, -4));

test('one-bit strips stay within the eight KiB allowance per portrait', () => {
  assert.equal(ids.length, 8);
  for (const id of ids) {
    const png = fs.readFileSync(path.join(dir, id + '.png'));
    assert.ok(png.length <= 8192, id);
    assert.deepEqual([...png.subarray(24, 26)], [1, 0], id);
    const n = id === 'mola-strata' ? 64 : 128;
    assert.equal(png.readUInt32BE(20), n);
    assert.equal(png.readUInt32BE(16), n * (n === 64 ? 3 : 5));
  }
});

test('five cuts, still and stepped portraits, and a slower bank', { skip: missing }, async t => {
  const chrome = await launch();
  t.after(() => chrome.close());
  const page = await chrome.open('game.html', { still: true });
  await page.until('window.StrataGame');
  const coverage = await page.run(async ids => {
    const kinds = new Set();
    for (const id of ids) {
      kinds.add(RastreusPieces.find(p => p.id === id).distinctive);
      const v = await new Promise(resolve => {
        const viewer = StrataViews.viewer(id, () => resolve(viewer));
      });
      const seen = new Set();
      for (let i = 0; i < 8; i++) {
        seen.add(v.paint().toDataURL());
        v.step(1);
      }
      if (seen.size !== 5) throw Error(id);
    }
    return kinds.size;
  }, ids);
  assert.equal(coverage, 5);

  const title = 'document.querySelector("#strata-canvas").toDataURL()';
  const initial = await page.run(title);
  await page.press('ArrowRight');
  assert.notEqual(await page.run(title), initial);
  await page.press('b');
  await page.click('.dex-entry');
  const portrait = '.dex-plate canvas.piece-art';
  await page.until(s => !!document.querySelector(s), portrait);
  const card = () => page.run(s => document.querySelector(s).toDataURL(), portrait);
  const start = await card();
  const stepped = await page.run(title);
  await page.pause(1900);
  assert.equal(await card(), start);
  assert.equal(await page.run(title), stepped);
  await page.click(portrait);
  assert.notEqual(await card(), start);
  await page.press('Escape');
  await page.press('Escape');
  await page.run(() => { StrataGame.begin(42); });
  // An unobstructed patch of sky in Tide Village. After one eastward step
  // it matches neither its old position nor the ground one tile to the east.
  const patch = x => page.run(x => {
    const c = document.querySelector('#strata-canvas');
    const s = c.width / 480;
    return [...c.getContext('2d').getImageData(x*s, 28*s, 128*s, 62*s).data].filter((_, i) => i%4 === 0);
  }, x);
  const old = await patch(208), ground = await patch(240);
  await page.run(() => { StrataGame.step({ Move: 'Right' }); });
  const moved = await patch(208);
  assert.notDeepEqual(moved, old);
  assert.notDeepEqual(moved, ground);
  assert.deepEqual(page.errors, []);

  const live = await chrome.open('game.html');
  await live.until('window.StrataGame');
  await live.press('b');
  await live.click('.dex-entry');
  await live.until(s => !!document.querySelector(s), portrait);
  const first = await live.run(s => document.querySelector(s).toDataURL(), portrait);
  await live.until((s, before) => document.querySelector(s).toDataURL() !== before, portrait, first);
  assert.deepEqual(live.errors, []);
});
