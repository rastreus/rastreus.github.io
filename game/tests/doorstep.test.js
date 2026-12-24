// The beginning in a real browser: the boat, the island, and the hours after landing.
// The rules of both are tested in Rust (tests/doorstep.rs, tests/folk.rs); this is what is seen.
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, missing } = require('./chrome.js');

let chrome;
before(async () => { if (!missing) chrome = await launch(); });
after(async () => { if (chrome) await chrome.close(); });

const chips = page => page.run(() => StrataGame.choices().filter(c => !c.aside).map(c => c.label));
const read = page => page.run(() => { while (StrataGame.view().mode === 'dialogue' && !StrataGame.view().dialogue.choices.length) StrataGame.step('Confirm'); });
const go = (page, path) => page.run(path => {
  for (const d of path) StrataGame.step({ Move: { u: 'Up', d: 'Down', l: 'Left', r: 'Right' }[d] });
  const v = StrataGame.view();
  return [v.map.id, v.player_x, v.player_y, v.dialogue ? v.dialogue.id : v.mode];
}, path);
const chart = page => page.run(() => {
  StrataGame.choose('journal');
  const graph = document.querySelector('.strata-graph'), panel = document.querySelector('#strata-menu-panel');
  const labels = [...graph.querySelectorAll('text')].map(el => el.getBBox());
  const seen = {
    places: [...graph.querySelectorAll('.strata-node')].map(n => n.dataset.node).sort(),
    ways: [...graph.querySelectorAll('.strata-edge')].map(e => e.dataset.way).sort(),
    clear: labels.every((a, i) => labels.every((b, j) => i === j || a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y)),
    fits: labels.every(b => b.x >= 0 && b.x + b.width <= 400 && b.y + b.height <= 270),
    roundel: panel.textContent.includes('The Roundel'), day: /Day \d · (?:Morning|Noon|Evening)/.exec(panel.querySelector('.game-subhead')?.textContent || '')?.[0] || ''
  };
  StrataGame.step('Cancel');
  return seen;
});
// A battle to its end, the kind way or the other
const settle = (page, kind) => page.run(kind => {
  for (let i = 0; i < 60 && StrataGame.view().mode === 'battle'; i++) {
    const b = StrataGame.view().battle;
    StrataGame.step(b.outcome !== 'ongoing' ? 'Confirm' : { BattleAction: !kind ? 'Fight' : b.trust >= b.trust_needed ? 'Befriend' : { Act: b.preferred_acts[0] || 'Listen' } });
  }
}, kind);

describe('The Doorstep', { skip: missing, concurrency: 4, timeout: 40000 }, () => {

test('the island shows each thing when it comes to it, and the map only where she has stood', async () => {
  for (const [kind, size] of [[true, { still: true }], [false, { still: true, width: 390, height: 844, touch: true }]]) {
    const page = await chrome.open('game.html', size);
    await page.until('window.StrataGame');
    await page.press('Enter');
    const told = await page.run(() => {
      let n = 1;
      const id = StrataGame.view().dialogue.id;
      while (StrataGame.view().dialogue.has_more) { StrataGame.step('Confirm'); n++; }
      StrataGame.step('Confirm');
      return [id, n];
    });
    assert.deepEqual(told, ['crossing', 10]);

    // Nothing is in the bag, no Roundel has spoken, and one place has been stood in
    await page.run('StrataGame.step({ MenuTab: 1 })');
    assert.equal(await page.run('document.querySelector("#strata-menu-panel").textContent'), 'Nothing yet.');
    await page.run('StrataGame.step("Cancel")');
    assert.deepEqual(await chart(page), { places: ['doorstep'], ways: [], clear: true, fits: true, roundel: false, day: '' });

    assert.deepEqual(await go(page, 'uurrrruuu'), ['doorstep', 9, 14, 'door_meet']);
    await read(page);
    assert.deepEqual(await go(page, 'uuuuu'), ['doorstep', 9, 10, 'door_ask']);
    await read(page);
    assert.deepEqual(await chips(page), ['Try to make a friend of it', 'Challenge it']);
    await page.run(kind => StrataGame.choose(kind ? 'try-to-make-a-friend-of-it' : 'challenge-it'), kind);
    assert.deepEqual(await chips(page), ['Fight', 'Act', 'Befriend'], 'no skill, no bag, and nowhere to flee to');
    assert.match(await page.run('StrataGame.view().battle.log.join(" ")'), kind ? /Then Befriend\./ : /had enough\./);
    await settle(page, kind);
    assert.deepEqual(await page.run('StrataGame.view().party.map(c => c.slug)'), ['hippocampus-fern'], 'it comes along either way');

    assert.deepEqual(await go(page, 'uuuurrrr'), ['doorstep', 12, 6, 'door_march']);
    await read(page);
    await page.run('StrataGame.step({ BattleAction: "Fight" })');
    assert.match(await page.run('StrataGame.view().battle.log.join(" ")'), /It lands hard\./);
    await settle(page, false);

    // The gate is barred until somebody has learned something
    assert.deepEqual(await go(page, 'rrrrrddd'), ['doorstep', 17, 8, 'road']);
    await read(page);
    await page.run('StrataGame.step({ Select: 0 })');
    await go(page, 'uuu');
    await page.run('StrataGame.step("Confirm")');
    await page.run(() => { while (StrataGame.view().mode === 'dialogue') StrataGame.step(StrataGame.view().dialogue.choices.length ? { Select: 0 } : 'Confirm'); });
    assert.equal((await go(page, 'dddd'))[0], 'doorstep_pier');
    await go(page, 'dddrrr');
    await read(page);
    await page.run('StrataGame.step({ Select: 0 })');
    assert.deepEqual(await page.run('[StrataGame.view().mode, StrataGame.view().menu_tab]'), ['menu', 3], 'the journal opens');
    await page.run('StrataGame.step("Cancel")');
    assert.deepEqual((await chart(page)).ways, ['doorstep_pier~doorstep'].map(w => w.split('~').sort().join('~')));

    // Over the water, and into the middle of a sentence
    assert.deepEqual(await go(page, 'rddd'), ['shallows', 14, 27, 'landing']);
    assert.match(await page.run('StrataGame.view().dialogue.text'), /^"—and I said BYOS/);
    await read(page);
    assert.deepEqual(await chart(page), {
      places: ['doorstep', 'doorstep_pier', 'shallows'], ways: ['doorstep_pier~shallows', 'doorstep~doorstep_pier'].sort(),
      clear: true, fits: true, roundel: false, day: 'Day 1 · Morning'
    });
    // Read off the save alone, it is the same
    const saved = await page.run('StrataGame.save()');
    await page.run('localStorage.removeItem("strata-trail-v1"); StrataGame.begin(7)');
    await page.run('StrataGame.load(' + JSON.stringify(saved) + ')');
    assert.deepEqual((await chart(page)).places, ['doorstep', 'doorstep_pier', 'shallows']);
    assert.ok(await page.run('document.documentElement.scrollWidth <= innerWidth'));
    assert.deepEqual(page.errors, []);
  }
});

test('whoever has finished before may go straight across, and has not stood on the island', async () => {
  const page = await chrome.open('game.html', { still: true });
  await page.until('window.StrataGame');
  await page.run(() => StrataGame.step({ NewRun: { seed: 42, echo: 'chord' } }));
  await read(page);
  assert.deepEqual(await chips(page), ['Go by the Doorstep', 'Straight across, please']);
  await page.run('StrataGame.choose("straight-across-please")');
  await read(page);
  const at = await chart(page);
  assert.deepEqual([at.places, at.ways, at.day], [['shallows'], [], 'Day 1 · Morning']);
  assert.deepEqual(page.errors, []);
});

test('the hour turns with a dissolve, and at once for whoever wants no motion', async () => {
  const [moving, still] = await Promise.all([chrome.open('game.html'), chrome.open('game.html', { still: true })]);
  for (const page of [moving, still]) {
    await page.until('window.StrataGame');
    const seen = await page.run(async () => {
      ashore(42);
      const save = JSON.parse(StrataGame.save());
      const at = (clock, x = 18) => StrataGame.load(JSON.stringify({ ...save, toast: null, run: { ...save.run, clock }, player: { ...save.player, x, y: 11 } }));
      const print = () => {
        const c = document.querySelector('#strata-canvas');
        return c.getContext('2d').getImageData(0, 60, c.width, c.height - 60).data.reduce((h, n) => (h * 31 + n) % 1000000007, 7);
      };
      at(100, 17);
      StrataGame.face('Up');
      await new Promise(done => setTimeout(done, 500));
      at(99);
      StrataGame.face('Up');
      StrataGame.step({ Move: 'Left' }); // noon strikes on this step
      StrataGame.face('Up');
      const first = print(), there = StrataGame.view().map.entities.filter(e => e.y < 10 && e.y > 6).map(e => e.id);
      await new Promise(done => setTimeout(done, 900));
      return { first, last: print(), there, when: StrataGame.view().when, toast: StrataGame.view().toast };
    });
    assert.equal(seen.when, 'Day 1 · Noon');
    assert.match(seen.toast, /^Somebody rings a glass/);
    for (const id of ['nodus', 'anulus', 'table', 'corvus_npc', 'strix_npc']) assert.ok(seen.there.includes(id), id);
    if (page === still) assert.equal(seen.first, seen.last, 'nothing moves');
    else assert.notEqual(seen.first, seen.last, 'the company gathers');
    assert.deepEqual(page.errors, []);
  }
});

test('a table is a thing in the way, and says what is on it', async () => {
  const page = await chrome.open('game.html', { still: true });
  await page.until('window.StrataGame');
  const seen = await page.run(() => {
    ashore(42);
    const save = JSON.parse(StrataGame.save());
    StrataGame.load(JSON.stringify({ ...save, toast: null, run: { ...save.run, clock: 0 }, player: { ...save.player, x: 14, y: 8, facing: 'Down' } }));
    StrataGame.face('Up');
    const turn = StrataGame.view().turn;
    document.querySelector('#strata-stage').focus();
    return turn;
  });
  await page.press('Enter');
  const view = await page.run('({ at: [StrataGame.view().player_x, StrataGame.view().player_y], turn: StrataGame.view().turn, said: StrataGame.view().dialogue?.text || StrataGame.view().toast })');
  assert.deepEqual([view.at, view.turn], [[14, 8], seen + 1]);
  assert.ok(view.said);
  assert.deepEqual(page.errors, []);
});

});
