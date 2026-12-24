// Visual cohesion, breathing motion gating, distinctive sigils, world graph,
// and shortened choice labels mapping to canonical IDs.
// Run: node --test game/tests/strata-hud.test.js
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, missing } = require('./chrome.js');

let chrome;
before(async () => { if (!missing) chrome = await launch(); });
after(async () => { if (chrome) await chrome.close(); });

async function openGame(opts = {}, seed = 42) {
  const page = await chrome.open('game.html', opts);
  await page.until('window.StrataGame');
  if (seed) await page.run(s => { ashore(s); }, seed);
  return page;
}

describe('Strata HUD & breath', { skip: missing, concurrency: 4, timeout: 40000 }, () => {

test('reduced motion holds still on title, overworld, and battle', async () => {
  const page = await openGame({ still: true }, 0);
  const hashCanvas = () => page.run(() => {
    const c = document.querySelector('#strata-canvas');
    const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let h = 2166136261;
    for (let i = 0; i < data.length; i += 16) {
      h ^= data[i] | (data[i + 1] << 8) | (data[i + 2] << 16);
      h = Math.imul(h, 16777619);
    }
    return { hash: h >>> 0, anims: document.getAnimations().length };
  });

  // Title
  const t1 = await hashCanvas();
  await page.pause(850);
  const t2 = await hashCanvas();
  assert.deepEqual(t2, t1, 'title must stay still under reduced motion');
  assert.equal(t1.anims, 0);

  // Overworld
  await page.run(() => ashore(42));
  await page.pause(150);
  const o1 = await hashCanvas();
  await page.pause(850);
  const o2 = await hashCanvas();
  assert.deepEqual(o2, o1, 'overworld must stay still under reduced motion');
  assert.equal(o1.anims, 0);

  // Battle
  await page.run(() => {
    const save = JSON.parse(StrataGame.save());
    const foe = RastreusPieces[17]; // Cetus Marl (Somnus)
    save.mode = 'Battle';
    save.battle = {
      enemy_id: 17, enemy_name: foe.name, enemy_hp: foe.hp, enemy_max_hp: foe.hp,
      enemy_atk: foe.attack, enemy_def: foe.defence, enemy_level: 1,
      trust: 0, tidestone_used: false, inspected: false, ward_turns: 0, soften_turns: 0,
      is_boss: false, boss_tag: null, can_flee: true, region_name: 'The Deep',
      log: ['Cetus Marl.'], turn_in_battle: 1, outcome: 'Ongoing', acted_history: [], spoken: false, told: []
    };
    StrataGame.load(JSON.stringify(save));
  });
  await page.pause(150);
  const b1 = await hashCanvas();
  await page.pause(850);
  const b2 = await hashCanvas();
  assert.deepEqual(b2, b1, 'battle must stay still under reduced motion');
  assert.equal(b1.anims, 0);
  assert.deepEqual(page.errors, []);
});

test('a typeface that comes late is drawn, even with nothing moving', async () => {
  const page = await openGame({ still: true });
  await page.pause(300);
  const drawn = await page.run(() => new Promise(done => {
    const seen = new Set(), write = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...at) { seen.add(text); return write.call(this, text, ...at); };
    setTimeout(() => {
      const idle = seen.size;
      document.fonts.dispatchEvent(new Event('loadingdone'));
      setTimeout(() => done([idle, seen.has('TIDE VILLAGE')]), 100);
    }, 300);
  }));
  assert.deepEqual(drawn, [0, true]);
  assert.deepEqual(page.errors, []);
});

test('normal motion breathes while idle on title and battle', async () => {
  const page = await openGame({ still: false }, 0);
  const hashCanvas = () => page.run(() => {
    const c = document.querySelector('#strata-canvas');
    const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let h = 2166136261;
    for (let i = 0; i < data.length; i += 16) {
      h ^= data[i] | (data[i + 1] << 8) | (data[i + 2] << 16);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  });

  const t1 = await hashCanvas();
  await page.pause(950);
  const t2 = await hashCanvas();
  assert.notEqual(t2, t1, 'title canvas should breathe while idle');

  await page.run(() => {
    ashore(42);
    const save = JSON.parse(StrataGame.save());
    const foe = RastreusPieces[17]; // Cetus Marl (Somnus)
    save.mode = 'Battle';
    save.battle = {
      enemy_id: 17, enemy_name: foe.name, enemy_hp: foe.hp, enemy_max_hp: foe.hp,
      enemy_atk: foe.attack, enemy_def: foe.defence, enemy_level: 1,
      trust: 0, tidestone_used: false, inspected: false, ward_turns: 0, soften_turns: 0,
      is_boss: false, boss_tag: null, can_flee: true, region_name: 'The Deep',
      log: ['Cetus Marl.'], turn_in_battle: 1, outcome: 'Ongoing', acted_history: [], spoken: false, told: []
    };
    StrataGame.load(JSON.stringify(save));
  });
  await page.pause(150);
  const b1 = await hashCanvas();
  // A stepped breath can return to the same pixels between two samples.
  let b2 = b1;
  for (let i = 0; i < 12 && b2 === b1; i++) {
    await page.pause(200);
    b2 = await hashCanvas();
  }
  assert.notEqual(b2, b1, 'battle canvas should breathe while idle');
  assert.deepEqual(page.errors, []);
});

test('a barred way shows what it asks of the lead until the lead has it', async () => {
  const page = await openGame({ still: true });
  // A gate with posts, a door in a wall, and the end of the pier, each from two steps off
  for (const [x, y, facing, gift] of [[40, 20, 'Up', 'Vigilia'], [3, 9, 'Up', 'Gravitas'], [14, 26, 'Down', 'Somnus']]) {
    const ink = roads => page.run((x, y, facing, roads) => {
      const save = JSON.parse(StrataGame.save());
      save.flags.push('threshold_crossed');
      Object.assign(save.player, { map_id: 'shallows', x, y, facing });
      save.party = [{ species_id: 4, level: 1, bond_xp: 0, hp: 20, max_hp: 20, mood: 'Calm', met_in: 'Shallows', lessons: [0, 0, 0], roads }];
      StrataGame.load(JSON.stringify(save));
      const c = document.querySelector('#strata-canvas');
      return [c.toDataURL(), StrataGame.view().map.entities.filter(e => e.asks).map(e => e.asks)];
    }, x, y, facing, roads);
    const [barred, asked] = await ink([]);
    const [open, still] = await ink([gift]);
    assert.ok(asked.includes(gift));
    assert.ok(!still.includes(gift));
    assert.ok(barred !== open, gift + ' looks the same shut and open');
  }
  assert.deepEqual(page.errors, []);
});

test('house, region and same-map shrine reveal from back to front without delaying a step', async () => {
  for (const still of [false, true]) {
    const page = await openGame({ width: 390, touch: true, still });
    await page.run(() => document.querySelector('#strata-canvas').scrollIntoView({ block: 'center' }));
    await page.pause(100);
    const crossings = await page.run(() => {
      const save = JSON.parse(StrataGame.save());
      save.flags.push('threshold_crossed');
      save.party = [{ species_id: 0, level: 1, bond_xp: 0, hp: 20, max_hp: 20,
        mood: 'Calm', met_in: 'Shallows', roads: ['Sonus'] }];
      const ctx = document.querySelector('#strata-canvas').getContext('2d');
      const draw = ctx.drawImage;
      const raf = window.requestAnimationFrame;
      // Sample the same instants even on a slow runner. Count the outgoing
      // frame's remaining area above and below the middle of the field.
      return [[13, 4], [40, 5], [4, 4]].map(([x, y]) => {
        Object.assign(save.player, { x, y });
        StrataGame.load(JSON.stringify(save));
        let tick;
        window.requestAnimationFrame = fn => {
          if (fn.name === 'tick') tick = fn;
          return 1;
        };
        const after = StrataGame.step({ Move: 'Up' });
        const start = performance.now();
        const saved = StrataGame.save();
        const areas = [0, 0];
        ctx.drawImage = function (image, ...args) {
          if (image.width === 480 && args.length === 8 && args[3] === 8) {
            areas[Number(args[1] >= 160)] += args[2];
          }
          draw.call(this, image, ...args);
        };
        if (tick) {
          tick(start + 112);
          const layer = document.querySelector('#strata-text');
          const opacity = Number(layer.style.opacity);
          if (!(opacity > 0 && opacity < 1)) throw Error('incoming words skipped the dissolve');
          tick(start + 320);
          if (layer.style.opacity) throw Error('settled words still fading');
        }
        ctx.drawImage = draw;
        window.requestAnimationFrame = raf;
        return [after.map.id, after.player_y, !!tick, areas[0] < areas[1], saved === StrataGame.save()];
      });
    });
    assert.deepEqual(crossings, [['cottage', 7], ['stone', 11], ['shallows', 3]]
      .map(pos => [...pos, !still, !still, true]));
    assert.deepEqual(page.errors, []);
  }
});

test('a country goes on past its edge, and a gate stood in is not across her eyes', async () => {
  const page = await openGame({ still: true });
  const seen = await page.run(() => {
    // How far off the first thing is, column by column, along the row just under the horizon
    const look = (map_id, x, y, way) => {
      const save = JSON.parse(StrataGame.save());
      Object.assign(save.player, { map_id, x, y });
      if (!StrataGame.load(JSON.stringify({ ...save, toast: null }))) throw Error('refused ' + map_id);
      StrataGame.face(way);
      const row = 80 * 240;
      return Array.from(StrataCountry.deep.slice(row, row + 240));
    };
    // The last lines of Stone's massif, and the open sea to the left of the pier
    const rock = look('stone', 21, 25, 'Down'), south = StrataGame.view().map.height - 25;
    const sea = look('shallows', 18, 24, 'Down').slice(0, 120);
    // In the gate to the Grown Country, and before it
    const inside = [look('shallows', 40, 18, 'Up'), look('shallows', 40, 18, 'Down')], before = look('shallows', 40, 19, 'Up');
    return { rock: Math.max(...rock), south, sea: Math.min(...sea), inside: inside.map(d => Math.min(...d)), before: Math.min(...before) };
  });
  assert.ok(seen.rock < seen.south + 14, 'the rock is one mass, and there is no gap to see out by: ' + JSON.stringify(seen));
  assert.ok(seen.sea > 6, 'the sea is open');
  assert.ok(seen.before < 1.6 && seen.before > 1, 'its posts stand before her: ' + JSON.stringify(seen));
  assert.ok(Math.min(...seen.inside) > 0.6, 'and in it there is nothing before her eyes: ' + JSON.stringify(seen));
  assert.deepEqual(page.errors, []);
});

test('the map shows only where this journey has been', async () => {
  const page = await openGame({ still: true, width: 390, touch: true });
  const chart = () => page.run(() => {
    const was = StrataGame.save();
    StrataGame.choose('journal');
    const graph = document.querySelector('.strata-graph');
    const seen = {
      places: [...graph.querySelectorAll('.strata-node')].map(n => n.dataset.node).sort(),
      piers: graph.querySelectorAll('.strata-pier').length,
      ways: [...graph.querySelectorAll('.strata-edge')].map(e => e.dataset.way).sort(),
      said: graph.getAttribute('aria-label'),
      fits: [...graph.querySelectorAll('text')].every(label => {
        const box = label.getBBox();
        return box.x >= 0 && box.x + box.width <= graph.viewBox.baseVal.width && box.y >= 0;
      })
    };
    StrataGame.load(was);
    return seen;
  });
  const set = (player, more = {}) => page.run((player, more) => {
    const save = JSON.parse(StrataGame.save());
    return Boolean(StrataGame.load(JSON.stringify({ ...save, ...more, player: { ...save.player, ...player } })));
  }, player, more);

  assert.deepEqual(await chart(), {
    places: ['shallows'], piers: 1, ways: [], fits: true, said: 'World routes. Been to: Tide Village. Here: Tide Village.'
  });

  // Through the cottage door and out again
  await set({ x: 13, y: 4 });
  await page.run(() => { StrataGame.step({ Move: 'Up' }); });
  assert.equal(await page.run('StrataGame.view().map.id'), 'cottage');
  const home = await chart();
  assert.deepEqual([home.places, home.piers, home.ways], [['cottage', 'shallows'], 2, ['cottage~shallows']]);

  // It outlasts the page, beside a save that says nothing of it; another journey starts blank.
  const saved = await page.run('StrataGame.persist() && StrataGame.save()');
  assert.doesNotMatch(saved, /trail/);
  await page.go('game.html');
  await page.until('window.StrataGame');
  await page.run('StrataGame.choose("continue")');
  assert.deepEqual((await chart()).places, ['cottage', 'shallows']);
  await page.run('ashore(42)');
  assert.deepEqual((await chart()).places, ['shallows']);
  // An earlier save of one journey has not been where a later one has
  await page.run('StrataGame.load(' + JSON.stringify(saved) + ')');
  const early = JSON.parse(saved);
  early.turn = 0;
  Object.assign(early.player, { map_id: 'shallows', x: 13, y: 5 });
  await page.run('StrataGame.load(' + JSON.stringify(JSON.stringify(early)) + ')');
  assert.deepEqual((await chart()).places, ['shallows']);

  // A journey from before there was a map is read off what it has done, and no further.
  await page.run('localStorage.removeItem("strata-trail-v1")');
  const late = JSON.parse(saved);
  Object.assign(late, { seed: 7, flags: ['threshold_crossed', 'chime_growth', 'spore_taken', 'mola_awake'] });
  await page.run('StrataGame.load(' + JSON.stringify(JSON.stringify(late)) + ')');
  const read = await chart();
  assert.deepEqual([read.places, read.ways, read.fits], [
    ['conservatory', 'cottage', 'grown', 'shallows'],
    ['conservatory~grown', 'cottage~shallows', 'grown~shallows'], true]);

  // The Rim's own way home is open once Mola wakes, but is drawn only when it has been walked.
  assert.ok(await set({ map_id: 'quiet_rim', x: 13, y: 4 }, { flags: ['threshold_crossed', 'excubitor_open', 'mola_awake'] }));
  assert.ok(!(await chart()).ways.includes('quiet_rim~shallows'));
  await page.run(() => { StrataGame.step({ Move: 'Up' }); });
  assert.equal(await page.run('StrataGame.view().map.id'), 'shallows');
  const round = await chart();
  assert.ok(round.ways.includes('quiet_rim~shallows') && round.ways.includes('quiet_rim~sky') && round.fits);
  assert.deepEqual(page.errors, []);
});

test('HUD reflects active distinctive, chime stones, and world graph', async () => {
  const page = await openGame({ still: true });
  const initial = await page.run(() => {
    const cab = document.querySelector('.game-cabinet');
    return {
      mode: cab.dataset.mode,
      region: cab.dataset.region
    };
  });
  assert.deepEqual(initial, { mode: 'overworld', region: 'shallows' });

  // Load save with two chimes and a Silentium companion
  await page.run(() => {
    const save = JSON.parse(StrataGame.save());
    save.player.chimes = ['Growth', 'Deep'];
    save.player.map_id = 'deep';
    save.flags.push('chime_growth', 'chime_deep');
    const fern = RastreusPieces.findIndex(p => p.id === 'hippocampus-fern');
    save.party = [{
      species_id: fern, level: 2, bond_xp: 5, hp: 30, max_hp: 30,
      mood: 'Calm', met_in: 'Cairn Study', lessons: [1, 0, 0]
    }];
    StrataGame.load(JSON.stringify(save));
  });
  const hud = await page.run(() => {
    const cab = document.querySelector('.game-cabinet');
    return {
      region: cab.dataset.region,
      distinctive: cab.dataset.distinctive
    };
  });
  assert.deepEqual(hud, { region: 'the-deep', distinctive: 'silentium' });

  // The Journal's map marks where you stand, and the chimes that are awake
  await page.run(() => StrataGame.choose('journal'));
  const graph = await page.run(() => ({
    nodes: document.querySelectorAll('.strata-graph .strata-node').length,
    here: [...document.querySelectorAll('.strata-graph .strata-node.is-here')].map(el => el.dataset.node),
    lit: [...document.querySelectorAll('.strata-graph .strata-node.is-lit')].map(el => el.dataset.node).sort()
  }));
  assert.deepEqual(graph, { nodes: 3, here: ['deep'], lit: ['deep', 'grown'] });

  // Party card shows distinctive sigil, HP/Bond meters, and 5 lesson pips
  await page.run(() => StrataGame.choose('party'));
  const card = await page.run(() => ({
    kind: document.querySelector('.game-card')?.dataset.distinctive,
    sigil: Boolean(document.querySelector('.game-card .kind-sigil')),
    meters: document.querySelectorAll('.game-card .game-meter').length,
    pips: document.querySelectorAll('.game-card .lesson-pip').length,
    done: document.querySelectorAll('.game-card .lesson-pip.is-done').length
  }));
  assert.deepEqual(card, { kind: 'silentium', sigil: true, meters: 2, pips: 5, done: 1 });
  assert.deepEqual(page.errors, []);
});

test('Bestiary page and the game render sigils for all five distinctives', async () => {
  const page = await chrome.open('gallery.html', { still: true });
  await page.until('window.RastreusDex');
  const gal = await page.run(() => {
    const kinds = new Set();
    RastreusPieces.forEach((p, i) => {
      document.querySelectorAll('.dex-entry')[i].click();
      if (document.querySelector('.dex-card .kind-sigil')) {
        kinds.add(document.querySelector('.dex-card').dataset.distinctive);
      }
    });
    return [...kinds].sort();
  });
  assert.deepEqual(gal, ['gravitas', 'silentium', 'somnus', 'sonus', 'vigilia']);

  const game = await openGame({ still: true });
  await game.press('b');
  await game.run(() => [...document.querySelectorAll('.dex-bar button')].find(b => b.textContent === 'Distinctives').click());
  assert.equal(await game.run('document.querySelectorAll(".dex-words .kind-sigil").length'), 5);
  assert.deepEqual(page.errors, []);
  assert.deepEqual(game.errors, []);
});

test('phone battle commands are in the frame, said once, and map to canonical choices', async () => {
  const page = await openGame({ width: 390, height: 844, touch: true, still: true });
  const checkMatches = () => page.run(() => {
    const offered = StrataGame.choices();
    const ids = offered.map(c => c.id);
    // The strip's main row is the non-aside choices, in order — the same
    // list an agent is told, so a label and its id can never drift apart.
    const buttons = offered.filter(c => !c.aside).map(c => c.label);
    return { ids, buttons };
  });

  const ow = await checkMatches();
  assert.deepEqual(ow.buttons, ['Interact', 'Party', 'Bag', 'Journal']);
  for (const id of ['interact', 'party', 'bag', 'bestiary', 'journal', 'move-up', 'move-down', 'move-left', 'move-right']) {
    assert.ok(ow.ids.includes(id), `missing overworld id ${id}`);
  }

  await page.run(() => {
    const save = JSON.parse(StrataGame.save());
    const foe = RastreusPieces[4];
    save.mode = 'Battle';
    save.flags = ['mentor_met']; // Nautilus tells of Speak, and nobody offers it before that
    save.battle = {
      enemy_id: 4, enemy_name: foe.name, enemy_hp: foe.hp, enemy_max_hp: foe.hp,
      enemy_atk: foe.attack, enemy_def: foe.defence, enemy_level: 1,
      trust: 0, tidestone_used: false, inspected: false, ward_turns: 0, soften_turns: 0,
      is_boss: false, boss_tag: null, can_flee: true, region_name: 'Shallows',
      log: ['Hippocampus Fern.'], turn_in_battle: 1, outcome: 'Ongoing', acted_history: [], spoken: false, told: []
    };
    StrataGame.load(JSON.stringify(save));
  });
  const once = await page.run(() => {
    const canvas = document.querySelector('#strata-canvas').getBoundingClientRect();
    const text = document.querySelector('#strata-text').getBoundingClientRect();
    const live = document.querySelector('#strata-live');
    const box = live.getBoundingClientRect();
    return { lettered: Math.abs(canvas.bottom - text.bottom) < 1 && Math.abs(canvas.width - text.width) < 1,
      unseen: box.width <= 1 && box.height <= 1 && getComputedStyle(live).clipPath === 'inset(50%)',
      heard: live.textContent, hidden: Boolean(live.closest('[hidden], [aria-hidden="true"], [inert]')), polite: live.getAttribute('aria-live') };
  });
  assert.deepEqual(once, { lettered: true, unseen: true, hidden: false, polite: 'polite',
    heard: 'Hippocampus Fern. HP 42/42. Trust 0/100. Your move: Act.' });
  const bt = await checkMatches();
  assert.deepEqual(bt.buttons, ['Speak', 'Fight', 'Act', 'Befriend', 'Skill', 'Item', 'Flee']);
  for (const id of ['speak', 'fight', 'act', 'befriend', 'skill', 'item', 'flee']) {
    assert.ok(bt.ids.includes(id), `missing battle id ${id}`);
  }
  assert.deepEqual(page.errors, []);
});

test('on a phone the frame says all of it, at a size to read', async () => {
  const said = async (size, load) => {
    const page = await openGame({ still: true, ...size });
    const seen = await page.run(load => {
      const save = JSON.parse(StrataGame.save());
      const words = [], write = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (text, x, y, most) {
        words.push({ text, y, size: parseFloat(this.font.match(/([\d.]+)px/)[1]) });
        return write.call(this, text, x, y, most);
      };
      const foe = RastreusPieces[4];
      Object.assign(save, load === 'battle' ? { mode: 'Battle', battle: {
        enemy_id: 4, enemy_name: foe.name, enemy_hp: foe.hp, enemy_max_hp: foe.hp, enemy_atk: foe.attack, enemy_def: foe.defence, enemy_level: 1,
        trust: 0, tidestone_used: false, inspected: false, ward_turns: 0, soften_turns: 0,
        is_boss: false, boss_tag: null, can_flee: true, region_name: 'Shallows', turn_in_battle: 1, outcome: 'Ongoing', acted_history: [], spoken: false, told: [],
        log: ['Rota Pyrite waits in the Sanctuary.', 'It locks into a steady hum and rolls neatly at your heel.', 'Lophius Geode grows to Lv. 9.',
          'HP 76 to 80, Attack 15 to 16, Defence 7 to 8.', 'Hippocampus Fern grows to Lv. 7.', 'HP 52 to 55, Attack 9 to 10, Defence 6 to 7.']
      } } : {});
      StrataGame.load(JSON.stringify(save));
      if (load === 'talk') for (let i = 0; i < 40 && StrataGame.view().mode !== 'dialogue'; i++) { words.length = 0; StrataGame.step({ Move: 'Right' }); }
      CanvasRenderingContext2D.prototype.fillText = write;
      const { battle, dialogue } = StrataGame.view();
      const want = battle ? battle.log.join(' ') : dialogue.text;
      const lines = words.filter(w => want.includes(w.text) && w.text.length > 12);
      return { whole: want.split(' ').every(w => lines.some(l => l.text.includes(w))), foot: Math.max(...lines.map(l => l.y)),
        size: Math.min(...lines.map(l => l.size)) * document.querySelector('#strata-canvas').getBoundingClientRect().width / 480 };
    }, load);
    assert.deepEqual(page.errors, []);
    return seen;
  };
  for (const load of ['talk', 'battle']) {
    const phone = await said({ width: 390, height: 844, touch: true, scale: 2 }, load);
    assert.ok(phone.whole && phone.foot < 284 && phone.size > (load === 'talk' ? 11.5 : 9.5), load + ' ' + JSON.stringify(phone));
    assert.ok((await said({}, load)).whole);
  }
});

test('the map can be walked by ear: what stops you, who is near, and L for the rest', async () => {
  const page = await openGame({ still: true });
  const live = () => page.run('document.querySelector("#strata-live").textContent');
  const at = (x, y, facing = 'Right') => page.run((px, py, facing) => {
    const save = JSON.parse(StrataGame.save());
    StrataGame.load(JSON.stringify({ ...save, toast: null, step_counter: 0, player: { ...save.player, x: px, y: py, facing } }));
  }, x, y, facing);
  // Walk into every kind of thing from the ground beside it, and hold the words to the view.
  const spots = await page.run(() => {
    const { map } = StrataGame.view();
    const open = (x, y) => '.,'.includes((map.tiles[y] || '')[x] || '#') && !map.entities.some(e => e.x === x && e.y === y);
    const beside = (x, y) => map.entities.some(e => Math.abs(e.x - x) + Math.abs(e.y - y) === 1);
    const find = want => {
      for (let y = 1; y < map.height - 1; y++) for (let x = 1; x < 27; x++) if (open(x, y) && want(x, y)) return [x, y];
    };
    const npc = map.entities.find(e => e.kind === 'npc' && open(e.x, e.y + 1));
    return {
      water: find((x, y) => map.tiles[y][x + 1] === '~' && !beside(x, y)),
      plain: find((x, y) => open(x + 1, y) && !beside(x, y) && !beside(x + 1, y) && ![-1, 0, 1, 2].some(d => [-1, 0, 1].some(e => map.tiles[y + e][x + d] === 'H'))),
      npc
    };
  });
  await at(...spots.water);
  assert.match(await live(), /^.+, Beat 1 of 12\.$/, 'a place is named on arrival');
  const turn = await page.run('StrataGame.view().player_x');
  await page.press('ArrowUp');
  assert.equal(await page.run('StrataGame.view().player_x'), turn);
  assert.equal(await live(), 'Water to the east.');
  // A look round says which way she faces now, and what is that way, before she walks into it
  await page.press('ArrowLeft');
  assert.match(await live(), /^Facing north\. ?/);
  await page.press('ArrowRight');
  assert.equal(await live(), 'Facing east. Water ahead.');
  await at(...spots.plain);
  await page.press('ArrowUp');
  assert.equal(await live(), '', 'open ground is silent, and the place is not said again');
  await at(spots.npc.x, spots.npc.y + 1);
  assert.ok((await live()).includes(spots.npc.name + ' to the north.'));

  // L says all of it, each at the way it really lies, and spends nothing.
  const before = await page.run('StrataGame.save()');
  await page.press('l');
  const said = await live();
  await page.press('l');
  assert.notEqual(await live(), said, 'asked twice, said twice');
  assert.equal((await live()).trim(), said.trim());
  assert.equal(await page.run('StrataGame.save()'), before);
  const missed = await page.run(text => {
    const v = StrataGame.view();
    return v.map.entities.filter(e => e.active).filter(e => {
      const dx = e.x - v.player_x, dy = e.y - v.player_y;
      const way = [[-dy, 'north'], [dy, 'south'], [dx, 'east'], [-dx, 'west']].filter(w => w[0] > 0).map(w => w.join(' ')).join(', ');
      return !text.includes(`${e.name}: ${way || 'here'}.`);
    }).map(e => e.name);
  }, said);
  assert.deepEqual(missed, []);
  assert.ok(said.includes('Shrine: ') || !(await page.run('StrataGame.view().map.tiles.join("").includes("H")')));
  assert.deepEqual(page.errors, []);
});

test('a saved title lets Down choose Begin instead of Continue', async () => {
  const page = await openGame({ still: true });
  await page.press('ArrowRight');
  await page.run('StrataGame.persist()');
  await page.go('game.html');
  await page.until('window.StrataGame && StrataGame.view().mode === "title"');
  assert.equal(await page.run('StrataGame.choices()[0].id'), 'continue');
  await page.press('ArrowDown');
  await page.press('Enter');
  assert.equal(await page.run('StrataGame.view().turn'), 0);
  assert.deepEqual(await page.run('[StrataGame.view().mode, StrataGame.view().map.id]'), ['dialogue', 'doorstep'], 'the crossing');
  assert.deepEqual(page.errors, []);
});

// Two companions, one of them hungry for the player's biscuits
const withCompanions = () => {
  const save = JSON.parse(StrataGame.save());
  save.party = [14, 4].map(id => ({
    species_id: id, level: 1, bond_xp: 0, hp: 20, max_hp: 20, mood: 'Calm', met_in: 'Shallows', lessons: [0, 0, 0]
  }));
  return save;
};

test('the strip forgets its place with the screen: no menu opens on a meal, no battle on Flee', async () => {
  const page = await openGame({ still: true });
  await page.run(`StrataGame.load(JSON.stringify((${withCompanions})()))`);
  const bag = () => page.run('JSON.stringify(StrataGame.view().items)');
  const before = await bag();
  await page.press('m');
  await page.press('ArrowUp'); // onto the companions' own row
  await page.press('Escape');
  await page.press('m');
  await page.press('Enter');
  await page.press('Enter');
  assert.equal(await bag(), before, 'Enter on a menu just opened spends nothing');

  await page.run('StrataGame.step("Cancel")');
  const move = () => page.run('document.querySelector("#strata-live").textContent.split("Your move: ")[1]');
  await page.run(source => {
    window.fight = () => {
      StrataGame.load(source);
      const save = JSON.parse(StrataGame.save());
      for (let state = 1; state < 400 && StrataGame.view().mode !== 'battle'; state++) {
        StrataGame.load(JSON.stringify({ ...save, step_counter: 9, rng: { state: state * 7919e9 }, player: { ...save.player, x: 13, y: 7 } }));
        StrataGame.step({ Move: 'Right' });
      }
      return StrataGame.view().mode;
    };
  }, await page.run('StrataGame.save()'));
  assert.equal(await page.run('fight()'), 'battle');
  assert.equal(await move(), 'Act.');
  await page.press('ArrowLeft');
  assert.equal(await move(), 'Fight.');
  await page.run('StrataGame.choose("speak")');
  await page.run(() => { while (StrataGame.view().mode === 'dialogue') StrataGame.step(StrataGame.view().dialogue.choices.length ? { Select: 0 } : 'Confirm'); });
  if (await page.run('StrataGame.view().mode === "battle" && StrataGame.view().battle.outcome === "ongoing"')) {
    assert.equal(await move(), 'Fight.', 'a word with the creature is still the same battle');
  }
  assert.equal(await page.run('fight()'), 'battle');
  assert.equal(await move(), 'Act.');
  assert.deepEqual(page.errors, []);
});

const SIZES = [{}, { dark: true, width: 390, height: 844, touch: true, scale: 2 }, { width: 844, height: 390, touch: true }, { width: 320, height: 568, touch: true }];

test('every page of the menu takes over the screen, inside the frame, and Down reads on through it', async () => {
  await Promise.all(SIZES.map(async size => {
    const page = await openGame({ still: true, ...size });
    // Once the Roundel has been met, and the Journal has it and the paths to show
    await page.run(() => { const save = JSON.parse(StrataGame.save()); StrataGame.load(JSON.stringify({ ...save, flags: ['called_to_adventure'] })); });
    for (const [i, tab] of ['party', 'bag', 'bestiary', 'journal'].entries()) {
      await page.run(i => { StrataGame.step({ MenuTab: i }); }, i);
      const seen = await page.run(() => {
        const box = el => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round); };
        const [l, t, r, b] = box(document.querySelector('#strata-canvas'));
        const [pl, pt, pr, pb] = box(document.querySelector('#strata-menu-panel'));
        const strip = parseFloat(document.querySelector('#strata-menu-panel').style.getPropertyValue('--strip-fraction'));
        const graph = document.querySelector('.strata-graph');
        return { covers: Math.max(Math.abs(pl - l), Math.abs(pt - t), Math.abs(pr - r)) <= 1 && Math.abs(pb - (b - strip * (b - t))) <= 2,
          map: !graph || box(graph)[3] <= pb, over: document.documentElement.scrollWidth - innerWidth,
          heard: document.querySelector('#strata-live').textContent };
      });
      assert.deepEqual(seen, { covers: true, map: true, over: 0, heard: seen.heard }, tab + JSON.stringify(size));
      assert.match(seen.heard, new RegExp('^' + tab + '\\. On the strip: ' + tab + '\\.$', 'i'));
    }
    const at = await page.run('scrollY');
    for (let i = 0; i < 3; i++) await page.press('ArrowDown');
    await page.until('document.querySelector("#strata-menu-panel").scrollTop > 60');
    assert.equal(await page.run('scrollY'), at, 'the page behind stays where it is');
    assert.equal(await page.run('StrataGame.view().menu_tab'), 3);
    await page.press('Escape');
    assert.deepEqual(await page.run('[StrataGame.view().mode, document.querySelector("#strata-menu-panel").hidden]'), ['overworld', true]);
    assert.deepEqual(page.errors, []);
  }));
});

test('all the game has to show or say is inside the frame', async () => {
  await Promise.all(SIZES.map(async size => {
    const page = await openGame({ still: true, ...size }, 0);
    // Everything in the page but its header and footer that anyone can see and read
    const outside = () => page.run(() => {
      const frame = document.querySelector('#strata-canvas').getBoundingClientRect();
      const texts = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT);
      const out = [];
      while (texts.nextNode()) {
        const node = texts.currentNode, el = node.parentElement;
        if (!node.data.trim() || el.closest('.sr-only, .game-deck, script') || !el.checkVisibility()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const box of range.getClientRects()) {
          if (box.left < frame.left - 1 || box.right > frame.right + 1) out.push(node.data.trim());
        }
        const glass = el.closest('.game-glass').getBoundingClientRect();
        if (Math.abs(glass.top - frame.top) > 1 || Math.abs(glass.bottom - frame.bottom) > 1) out.push('glass');
      }
      return out;
    });
    const words = () => page.run(() => {
      const seen = [], write = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (text, ...at) { seen.push(text); return write.call(this, text, ...at); };
      document.dispatchEvent(new Event('rastreus:themechange'));
      CanvasRenderingContext2D.prototype.fillText = write;
      return seen;
    });
    const title = await words();
    for (const word of ['Strata', 'Begin', 'Controller', 'Full Screen']) assert.equal(title.filter(t => t === word).length, 1, word);
    assert.equal(title.includes('WASD · Enter · Esc · M · B'), !size.touch, 'the keys, to whoever has them');
    assert.deepEqual(await outside(), []);

    await page.run('ashore(42)');
    assert.deepEqual((await words()).filter(t => /tide village/i.test(t)), ['TIDE VILLAGE', 'Tide Village.'], 'the bar, and the toast of arriving');
    await page.press('m');
    const menu = await words();
    for (const word of ['Save', 'Sound', 'Controller', 'Full Screen', 'Close']) assert.ok(menu.includes(word), word);
    await page.press('ArrowDown');
    await page.press('Enter');
    assert.equal(await page.run('document.querySelector("#strata-status").textContent'), 'Saved.');
    assert.deepEqual(await outside(), []);
    await page.until('!document.querySelector("#strata-status").textContent');

    // The settings are a page over the picture, and give the focus and the strip back
    await page.press('ArrowRight');
    await page.press('ArrowRight');
    await page.press('Enter');
    assert.equal(await page.run('StrataGame.screen()'), 'settings');
    assert.deepEqual(await outside(), []);
    assert.equal(await page.run('document.querySelector("#strata-pad-panel").contains(document.activeElement)'), true);
    await page.press('Escape');
    assert.deepEqual(await page.run('[StrataGame.screen(), document.activeElement.id]'), ['menu', 'strata-stage']);
    assert.deepEqual(page.errors, []);
  }));
});

// The buttons are on the body that holds the screen, right beside it, at every size
// a touch screen comes in, and the whole of it is in view once the first is pressed.
test('the screen and its buttons are one device', async () => {
  const sizes = [[390, 844], [390, 664], [375, 553], [320, 568], [320, 480], [430, 932], [768, 1024],
    [844, 390], [932, 430], [667, 375], [568, 320], [1024, 768], [1440, 900]];
  for (const full of [false, true]) {
    await Promise.all(sizes.map(async ([width, height]) => {
      const page = await openGame({ still: true, touch: true, scale: 2, width, height }, 0);
      if (full) {
        await page.run('StrataGame.press("full-screen")');
        await page.pause(300);
      }
      await page.run('document.querySelector(".deck-a").click()');
      assert.equal(await page.run('StrataGame.view().mode'), 'dialogue');
      const seen = await page.run(() => {
        const box = q => document.querySelector(q).getBoundingClientRect();
        const body = box('.game-cabinet'), screen = box('#strata-canvas');
        const buttons = [...document.querySelectorAll('.deck-btn')].map(el => el.getBoundingClientRect());
        const inside = (a, b) => a.left >= b.left && a.top >= b.top && a.right <= b.right && a.bottom <= b.bottom;
        const nav = getComputedStyle(document.querySelector('.site-nav')).position === 'fixed' && !document.querySelector('.is-theatre') ? box('.site-nav').top : innerHeight;
        // From the picture to the nearest edge of the D-pad and of A and B
        const apart = q => { const b = box(q); return Math.max(b.top - screen.bottom, b.left - screen.right, screen.left - b.right); };
        return {
          held: [screen, ...buttons].filter(b => !inside(b, body)).length,
          over: buttons.filter(b => b.left < screen.right && b.right > screen.left && b.top < screen.bottom && b.bottom > screen.top).length,
          view: body.top >= 0 && Math.floor(body.bottom) <= nav,
          apart: [apart('.deck-dpad'), apart('.deck-ab')].map(Math.round), wide: Math.round(screen.width),
          middle: Math.round(Math.abs(body.left + body.right - document.documentElement.clientWidth)),
          scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth
        };
      });
      const where = [width, height, full ? 'full' : '', JSON.stringify(seen)].join(' ');
      assert.deepEqual([seen.held, seen.over, seen.view, seen.scroll], [0, 0, true, 0], where);
      assert.ok(seen.apart.every(gap => gap >= 0 && gap <= Math.max(72, seen.wide / 10)), where);
      assert.ok(seen.middle <= 1, where);
      assert.deepEqual(page.errors, []);
    }));
  }
});

test('full screen is a choice on the strip, and so is the way back', async () => {
  for (const size of SIZES) {
    const page = await openGame({ still: true, ...size });
    await page.press('m');
    await page.press('ArrowDown');
    for (let i = 0; i < 3; i++) await page.press('ArrowRight');
    const at = () => page.run('document.querySelector("#strata-live").textContent.split("strip: ")[1]');
    assert.equal(await at(), 'Full Screen.');
    await page.press('Enter');
    const isFull = 'document.querySelector(".game-cabinet").classList.contains("is-theatre")';
    assert.equal(await page.run(isFull), true);
    await page.pause(300);
    await page.press('Enter');
    await page.until('!' + isFull);
    assert.equal(await page.run('document.querySelector(".site-header").inert'), false);
    assert.deepEqual(page.errors, []);
  }
});

test('only a click presses a chip, and a kept journey is safe from a stray one', async () => {
  const page = await openGame({ still: true });
  const mouse = async (x, y, button, types) => {
    const at = await page.run(([x, y]) => {
      const box = document.querySelector('#strata-canvas').getBoundingClientRect();
      return { x: box.left + x * box.width / 480, y: box.top + y * box.height / 320 };
    }, [x, y]);
    for (const type of types) await page.tell('Input.dispatchMouseEvent', { type, ...at, button, clickCount: 1 });
  };
  const tabs = async (button, types) => {
    for (let x = 60; x < 300; x += 12) {
      await mouse(x, 279, button, types); // the row of pages
      if (await page.run('StrataGame.view().menu_tab')) return true;
    }
    return false;
  };
  await page.press('m');
  assert.equal(await tabs('right', ['mousePressed', 'mouseReleased']), false, 'another button');
  assert.equal(await tabs('left', ['mousePressed']), false, 'a press that may yet be a scroll');
  assert.equal(await tabs('left', ['mousePressed', 'mouseReleased']), true);

  await page.run('StrataGame.persist()');
  await page.go('game.html');
  await page.until('window.StrataGame');
  await mouse(40, 60, 'left', ['mousePressed', 'mouseReleased']);
  assert.equal(await page.run('StrataGame.view().mode'), 'title', 'the art is not Begin while a journey is kept');
  const fresh = await openGame({ still: true }, 0);
  await fresh.click('#strata-canvas');
  assert.equal(await fresh.run('StrataGame.view().mode'), 'dialogue', 'with none kept, anywhere begins');
  assert.deepEqual([...page.errors, ...fresh.errors], []);
});

test('game page fits without overflow and persists theme across navigation', async () => {
  for (const [width, height, dark] of [[1440, 900, false], [1440, 900, true], [390, 844, false], [390, 844, true]]) {
    const page = await openGame({ width, height, dark, scale: 2, touch: width < 600, still: true });
    const over = await page.run('document.documentElement.scrollWidth - innerWidth');
    assert.ok(over <= 0, `${width}x${height} dark=${dark}: overflow ${over}px`);
    assert.deepEqual(page.errors, []);
  }

  // Theme toggle persists from game.html to gallery.html
  const page = await openGame({ width: 1440, height: 900, dark: false, still: true });
  await page.click('.theme-option[data-theme-value="dark"]');
  assert.equal(await page.run('localStorage.getItem("color-scheme")'), 'dark');
  await page.click('.site-nav a[href="gallery.html"]');
  await page.until('document.querySelector("#dex-filter")');
  assert.equal(await page.run('document.querySelector("meta[name=color-scheme]").content'), 'dark');
  assert.deepEqual(page.errors, []);
});

});
