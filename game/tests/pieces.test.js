// One record of the pieces, and everything that shows them in step with it.
// Run: node --test game/tests/pieces.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '../..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));

// Run page scripts with only a window to stand on.
function load(...files) {
  const page = { TextEncoder, TextDecoder, WebAssembly, BigInt };
  page.window = page;
  for (const file of files) vm.runInNewContext(read(file), page);
  return page;
}

test('what pieces.mjs writes is up to date with the species table', async () => {
  const { render } = await import('../../pieces.mjs');
  for (const [file, text] of Object.entries(render())) {
    assert.ok(text === read(file), `${file} is out of date: run node pieces.mjs`);
  }
});

test('there are eighty, each whole, each with its artwork', () => {
  const pieces = plain(load('pieces.js').RastreusPieces);
  assert.equal(pieces.length, 80);
  for (const key of ['id', 'name', 'art', 'description']) {
    assert.equal(new Set(pieces.map(p => p[key])).size, 80, key);
  }
  const keys = ['id', 'name', 'art', 'description', 'layer', 'temperament', 'distinctive', 'skill', 'effect', 'hp', 'attack', 'defence'];
  for (const piece of pieces) {
    assert.deepEqual(Object.keys(piece), keys, piece.name);
    assert.ok(Object.values(piece).every(Boolean), piece.name);
    assert.equal(piece.id, piece.name.toLowerCase().replace(' ', '-'));
    assert.ok(fs.existsSync(path.join(ROOT, piece.art)), piece.art);
  }
  const layers = pieces.map(p => p.layer);
  assert.equal(new Set(layers).size, 10);
  assert.ok(layers.every((layer, i) => layer === layers[i - i % 8]), 'eight to a layer, in order');
});

test('every one of the eighty has one of the five distinctives, and they are shared out evenly', () => {
  const page = load('pieces.js');
  const { kinds, matrix, reasons } = plain(page.RastreusDistinctives);
  const names = kinds.map(k => k.name);
  assert.deepEqual(names, ['Sonus', 'Somnus', 'Gravitas', 'Silentium', 'Vigilia']);
  assert.ok(kinds.every(k => k.english && k.gloss));
  const pieces = plain(page.RastreusPieces);
  for (const piece of pieces) assert.ok(names.includes(piece.distinctive), piece.name);
  for (const name of names) assert.equal(pieces.filter(p => p.distinctive === name).length, 16, name);
  // Three forces, no immunity, and no best one: each strikes two hard and is struck hard by two.
  assert.deepEqual([...new Set(matrix.flat())].sort(), [0.75, 1, 1.5]);
  matrix.forEach((row, i) => {
    assert.equal(row[i], 1);
    assert.equal(row.filter(x => x === 1.5).length, 2, names[i]);
    assert.equal(matrix.filter(other => other[i] === 1.5).length, 2, names[i]);
    // A clause for every cell that is not even; one clause serves both ways round.
    row.forEach((x, j) => {
      const said = reasons.filter(([over, under, why]) => why && (x > 1 ? over === names[i] && under === names[j] : over === names[j] && under === names[i]));
      assert.equal(said.length, i === j ? 0 : 1, names[i] + ' and ' + names[j]);
    });
  });
});

test('the compiled game names and draws the first sixty-four, and knows of no others', async () => {
  const page = load('pieces.js', 'game/web/strata-wasm.js');
  page.fetch = async file => new Response(fs.readFileSync(path.join(ROOT, file)));
  const engine = await page.StrataWasm.load('game/web/strata.wasm');
  const bestiary = plain(engine.init(42).bestiary);
  const pieces = plain(page.RastreusPieces);
  assert.equal(bestiary.length, 64);
  assert.deepEqual(
    bestiary.map(b => [b.slug, b.name, b.svg_file, b.temperament, b.distinctive]),
    pieces.slice(0, 64).map(p => [p.id, p.name, p.art, p.temperament, p.distinctive])
  );
  assert.ok(bestiary.every((b, i) => b.id === i && b.stratum === Math.floor(i / 8)));
  // The rest are the gallery's alone: not in the binary, a map, or a conversation.
  const assets = path.join(ROOT, 'game/crates/strata-core/assets');
  const game = [path.join(ROOT, 'game/web/strata.wasm'), ...fs.readdirSync(assets, { recursive: true }).map(f => path.join(assets, f))]
    .filter(f => fs.statSync(f).isFile()).map(f => fs.readFileSync(f, 'latin1')).join('\n');
  assert.ok(game.includes('nidus-lonsdaleite'));
  for (const [i, piece] of pieces.slice(64).entries()) {
    assert.equal(piece.layer, i < 8 ? 'The Back Step' : 'The Spare Room', piece.name);
    assert.ok(!game.includes(piece.id) && !game.includes(piece.name), piece.name);
  }
});

test('the compiled battle engine matches the chart matrix for every distinctive pair', async () => {
  const page = load('pieces.js', 'game/web/strata-wasm.js');
  page.fetch = async file => new Response(fs.readFileSync(path.join(ROOT, file)));
  const engine = await page.StrataWasm.load('game/web/strata.wasm');
  const { kinds, matrix } = plain(page.RastreusDistinctives);
  const pieces = plain(page.RastreusPieces).slice(0, 64);
  const key = n => n === 1.5 ? 'hard' : n === 0.75 ? 'soft' : 'even';

  // Meet Hippocampus Fern (Silentium) in Cairn Study via the scripted opening.
  engine.init(42);
  engine.step({ NewRun: { seed: 42, echo: null } });
  const go = cmd => engine.step(cmd).view;
  const view = engine.init(42);
  const mapBy = (kind) => {
    const names = kinds.map(k => k.name);
    return names.indexOf(kind);
  };
  assert.ok(view);
  // Check the compiled game's bestiary distinctives against pieces.js and walk into wild encounters
  // covering multiple distinctive pairs to verify battle.strikes / battle.struck agree with MATRIX.
  let v = go({ NewRun: { seed: 42, echo: null } });
  const save = JSON.parse(engine.save());
  const byKind = Object.fromEntries(kinds.map(k => [k.name, pieces.findIndex(p => p.distinctive === k.name)]));
  const checked = new Set();
  for (const [atkName, atkId] of Object.entries(byKind)) {
    for (const [defName, defId] of Object.entries(byKind)) {
      const def = pieces[defId];
      const patched = {
        ...save,
        mode: 'Battle', dialogue: null,
        party: [{
          species_id: atkId, level: 1, bond_xp: 0, hp: pieces[atkId].hp, max_hp: pieces[atkId].hp,
          mood: 'Calm', met_in: 'Shallows', lessons: [0, 0, 0]
        }],
        battle: {
          enemy_id: defId, enemy_name: def.name, enemy_hp: def.hp, enemy_max_hp: def.hp,
          enemy_atk: def.attack, enemy_def: def.defence, enemy_level: 1,
          trust: 0, tidestone_used: false, inspected: false, ward_turns: 0, soften_turns: 0,
          is_boss: false, boss_tag: null, can_flee: true, region_name: 'Shallows',
          log: [], turn_in_battle: 1, outcome: 'Ongoing', acted_history: [], spoken: false, told: []
        }
      };
      v = engine.load(JSON.stringify(patched));
      const i = mapBy(atkName);
      const j = mapBy(defName);
      assert.equal(v.battle.strikes, key(matrix[i][j]), `${atkName} -> ${defName}`);
      assert.equal(v.battle.struck, key(matrix[j][i]), `${defName} -> ${atkName}`);
      // Verify actual Fight damage log echoes the matrix's force.
      const beforeHp = v.battle.enemy_hp;
      v = go({ BattleAction: 'Fight' });
      const log = v.battle.log.join(' ');
      if (matrix[i][j] === 1.5) assert.match(log, /It lands hard\./, `${atkName} -> ${defName}: ${log}`);
      else if (matrix[i][j] === 0.75) assert.match(log, /It barely lands\./, `${atkName} -> ${defName}: ${log}`);
      else assert.doesNotMatch(log, /It lands hard\.|It barely lands\./, `${atkName} -> ${defName}: ${log}`);
      assert.ok(v.battle.enemy_hp < beforeHp);
      checked.add(`${atkName}->${defName}`);
    }
  }
  assert.equal(checked.size, 25);
});

test('the gallery-only rows are as whole as the cast’s', () => {
  const rows = read('game/crates/strata-core/src/species.rs').split(/^    SpeciesDef \{$/m).slice(1).map(row => row.split(/^    \},$/m)[0]);
  const fields = row => [...row.matchAll(/\b([a-z_]+): (?:"([^"]+)"|\[(\w+), (\w+)\]|\w+)/g)].map(m => m[1]);
  assert.equal(rows.length, 80);
  for (const row of rows) assert.deepEqual(fields(row), fields(rows[0]));
  for (const line of ['description', 'field_note', 'inspect_hint', 'attack_line', 'happy_line', 'befriend_line', 'skill_name']) {
    assert.equal(new Set(rows.map(row => row.match(new RegExp(`${line}: "([^"]+)"`))[1])).size, 80, line);
  }
});

test('nothing else keeps a copy of a description', () => {
  const from = load('pieces.js').RastreusPieces.map(p => p.description);
  for (const file of ['gallery.html', 'game.html', 'gallery.js', 'dex.js', 'webmcp.js', 'game/web/strata-app.js']) {
    assert.ok(!from.some(text => read(file).includes(text)), file);
  }
});

test('a piece is found by any part of its name, or its number', () => {
  const { find, numberOf } = load('pieces.js', 'dex.js').RastreusDex;
  const names = query => plain(find(query)).map(i => i + 1);
  assert.equal(names('').length, 80);
  assert.equal(names('   ').length, 80);
  assert.deepEqual(names('nautilus'), [3]);
  assert.deepEqual(names('  NAUT cair '), [3]);
  assert.deepEqual(names('cairn nautilus'), [3]);
  assert.deepEqual(names('nautilus-cairn'), [3]);
  assert.deepEqual(names('strata'), [1, 2]);
  assert.deepEqual(names('003'), [3]);
  assert.deepEqual(names('#003'), [3]);
  assert.deepEqual(names('01'), [10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  assert.deepEqual(names('6'), [6, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69]);
  assert.deepEqual(names('64'), [64]);
  assert.deepEqual(names('072'), [72]);
  assert.deepEqual(names('080'), [80]);
  assert.deepEqual(names('81'), []);
  assert.deepEqual(names('nautilus 4'), []);
  assert.deepEqual([0, 9, 79].map(numberOf), ['001', '010', '080']);
});
