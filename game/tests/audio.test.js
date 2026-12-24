// The score without a browser: what the world's state and the game's verbs become as
// notes. Run: node --test game/tests/audio.test.js
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Score = require('../web/strata-score.js');

const ROOT = path.join(__dirname, '../..');
const page = {};
new Function('window', fs.readFileSync(path.join(ROOT, 'pieces.js'), 'utf8'))(page);
const five = page.RastreusDistinctives;
const KINDS = five.kinds.map(kind => kind.name);
const ALL = ['Chime of Deep', 'Chime of Stone', 'Chime of Growth', 'Chime of Sky'];

function world(more = {}, map = {}) {
  return {
    mode: 'overworld', seed: 42, beats_visited: 0, chimes: [], flags: [], party: [], sanctuary: [],
    bestiary: [], battle: null, dialogue: null, ending: null,
    map: { id: 'shallows', interior: false, tiles: ['.....'], ...map }, player_x: 1, player_y: 0, ...more
  };
}
const facing = (kind, more = {}) => world({
  mode: 'battle', battle: { distinctive: kind, outcome: 'ongoing', trust: 0, trust_needed: 80, ...more }
});
const ending = id => world({ mode: 'victory', beats_visited: 12, chimes: ALL, ending: { id } });
const mean = list => list.reduce((a, b) => a + b, 0) / list.length;
const phrases = (view, still, n = 60) => {
  const score = Score.score(view, still);
  return Array.from({ length: n }, (_, i) => Score.phrase(score, i, 42));
};

let engine;
before(async () => {
  const src = fs.readFileSync(path.join(ROOT, 'game/web/strata-wasm.js'), 'utf8');
  const wasm = fs.readFileSync(path.join(ROOT, 'game/web/strata.wasm'));
  const win = {};
  new Function('window', 'fetch', src)(win, async () => new Response(wasm, { headers: { 'Content-Type': 'application/wasm' } }));
  engine = await win.StrataWasm.load('strata.wasm');
});

test('the four chimes begin flat, each by its own amount', () => {
  const tuned = Score.tuning(world());
  const cents = Score.ORDER.map(name => tuned[name].cents);
  assert.ok(cents.every(c => c <= -25 && c >= -70), cents.join());
  assert.equal(new Set(cents).size, 4);
  assert.ok(Score.ORDER.every(name => !tuned[name].lit));
});

test('the journey brings a sleeping chime nearer, but only its keeper brings it true', () => {
  for (const name of Score.ORDER) {
    const at = beats => Score.tuning(world({ beats_visited: beats }))[name].cents;
    assert.ok(at(0) < at(6) && at(6) < at(12) && at(12) < -10, name);
    const tuned = Score.tuning(world({ chimes: ['Chime of ' + name] }));
    assert.equal(tuned[name].cents, 0);
    assert.equal(Score.ORDER.filter(other => tuned[other].lit).length, 1);
  }
});

test('the accompaniment is sparse at first, and settles as the chimes are heard', () => {
  let last = null;
  for (let lit = 0; lit <= 4; lit++) {
    const view = world({ chimes: ALL.slice(0, lit), beats_visited: lit * 2 + 1 });
    const score = Score.score(view);
    const played = phrases(view).filter(p => !p.held);
    const now = { settled: score.settled, rest: mean(played.map(p => p.rest)), notes: mean(played.map(p => p.notes.length)) };
    if (last) {
      assert.ok(now.settled > last.settled);
      assert.ok(now.rest < last.rest, `rests at ${lit}`);
      assert.ok(now.notes >= last.notes - 0.35, `notes at ${lit}`);
    }
    last = now;
  }
  const early = phrases(world()).filter(p => !p.held);
  assert.ok(early.every(p => p.notes.length <= 2 && p.rest >= 18));
  assert.ok(early.every(p => p.notes.every(n => n.asleep)), 'nothing is true yet');
});

test('a layer is heard by its own chime first', () => {
  for (const [map, name] of [['grown', 'Growth'], ['stone', 'Stone'], ['deep', 'Deep'], ['sky', 'Sky']]) {
    const view = world({}, { id: map });
    const home = Score.tuning(view)[name].hz;
    assert.ok(phrases(view).filter(p => !p.held).every(p => p.notes[0].hz === home), map);
  }
});

test('silence is written in: held phrases, the ebb, and the breath before a choice', () => {
  for (const view of [world(), world({ chimes: ALL, beats_visited: 11 })]) {
    const all = phrases(view);
    const held = all.filter(p => p.held);
    assert.equal(held.length, 15);
    assert.ok(held.every(p => !p.notes.length && p.rest >= 18));
    // Even at its fullest, more of it is rest than playing.
    const playing = all.reduce((sum, p) => sum + (p.notes.length ? p.notes.at(-1).at : 0), 0);
    assert.ok(playing < all.reduce((sum, p) => sum + p.rest, 0));
  }
  const kept = world({ party: [{ distinctive: 'Silentium', hp: 10 }] });
  assert.equal(phrases(kept).filter(p => p.held).length, 30, 'Silentium leading holds every second one');

  const levels = Array.from({ length: 530 }, (_, i) => Score.tide(i * 100));
  const still = levels.filter(l => l === 0).length / levels.length;
  assert.ok(still > 0.15 && still < 0.35, 'the tide is out for ' + still);
  assert.ok(Math.max(...levels) > 0.95 && Math.max(...levels) <= 1);

  const asked = world({ mode: 'dialogue', dialogue: { choices: ['Yes', 'No'], choice_idx: 0 } });
  assert.equal(Score.score(asked).scene, 'choice');
  assert.ok(phrases(asked).every(p => p.held && !p.notes.length));
  assert.ok(Score.score(asked).tide.level < Score.score(world()).tide.level / 3);
  assert.equal(Score.score(facing('Silentium')).tide.level, 0);
});

test('reduced motion is calmer, not silent', () => {
  for (const view of [world(), world({ chimes: ALL, beats_visited: 11 }), facing('Sonus')]) {
    const usual = phrases(view), calm = phrases(view, true);
    assert.ok(calm.some(p => p.notes.length));
    assert.ok(mean(calm.map(p => p.rest)) > mean(usual.map(p => p.rest)) * 1.25);
    assert.ok(mean(calm.map(p => p.notes.length)) <= mean(usual.map(p => p.notes.length)));
  }
});

test('the same seed is the same music, and another is not', () => {
  const score = Score.score(world({ chimes: ALL }));
  assert.deepEqual(Score.phrase(score, 5, 7), Score.phrase(score, 5, 7));
  assert.notDeepEqual(Score.phrase(score, 5, 7), Score.phrase(score, 5, 8));
});

test('each distinctive has a voice, an interval, and notes of its own', () => {
  assert.deepEqual(Object.keys(Score.SIGNATURES), KINDS);
  const own = KINDS.map(kind => Score.SIGNATURES[kind]);
  assert.equal(new Set(own.map(s => s.voice)).size, 5);
  assert.equal(new Set(own.map(s => s.interval)).size, 5);
  assert.equal(new Set(KINDS.map(kind => JSON.stringify(Score.signature(kind, 1)))).size, 5);
  const low = kind => Math.min(...Score.signature(kind, 1).filter(n => n.hz).map(n => n.hz));
  assert.ok(low('Gravitas') < low('Somnus') && low('Somnus') < low('Silentium') && low('Silentium') < low('Sonus') && low('Sonus') < low('Vigilia'));
  // Silentium is mostly breath, says one short thing, and waits the longest.
  const kept = Score.signature('Silentium', 1);
  assert.deepEqual(kept.map(n => n.voice), ['breath', 'damped']);
  assert.ok(kept[1].ring < 0.3);
  assert.equal(Math.max(...own.map(s => s.rest)), Score.SIGNATURES.Silentium.rest);
});

test('in a battle the creature is what is heard, and Trust puts the root under it', () => {
  for (const kind of KINDS) {
    const shape = p => p.notes.map(n => [n.voice, n.hz]);
    const own = Score.signature(kind, 1).map(n => [n.voice, n.hz]);
    assert.deepEqual(shape(phrases(facing(kind))[0]), own);
    const won = shape(phrases(facing(kind, { trust: 80 }))[0]);
    assert.deepEqual(won.slice(0, -1), own);
    assert.deepEqual(won.at(-1), ['lull', Score.ROOT]);
  }
});

test('a hard hit and a soft one follow the matrix, and are not the same sound', () => {
  const score = Score.score(facing('Sonus'));
  const loud = notes => notes.reduce((sum, n) => sum + n.gain, 0);
  KINDS.forEach((a, i) => KINDS.forEach((b, j) => {
    const times = five.matrix[i][j];
    assert.equal(Score.force(five, a, b), times > 1 ? 'hard' : times < 1 ? 'soft' : 'even');
  }));
  assert.equal(Score.force(five, '', 'Sonus'), 'even', 'alone, nothing favours you');
  for (const kind of KINDS) {
    for (const by of ['us', 'them']) {
      const hit = force => Score.sound({ name: 'blow', by, kind, force }, score);
      assert.ok(loud(hit('hard')) > loud(hit('even')) && loud(hit('even')) > loud(hit('soft')), kind);
      const tuned = notes => notes.filter(n => n.voice === Score.SIGNATURES[kind].voice).length;
      assert.deepEqual([tuned(hit('hard')), tuned(hit('even')), tuned(hit('soft'))], [2, 1, 0]);
      assert.ok(Score.length(hit('soft')) < Score.length(hit('hard')) / (kind === 'Silentium' ? 1 : 2));
    }
  }
});

test('a chime that wakes is struck flat and drawn up until it is true', () => {
  const was = world({ mode: 'battle', battle: { distinctive: 'Sonus', outcome: 'ongoing', trust: 90, trust_needed: 80, enemy_hp: 9, log: [] } });
  const now = { ...was, chimes: ['Chime of Stone'], battle: { ...was.battle, outcome: 'won_befriend' } };
  const cues = Score.cues(was, now, { sounds: ['tame'], events: ['battle_end:WonBefriend'] }, { BattleAction: 'Befriend' }, five);
  assert.deepEqual(cues.map(c => c.name), ['befriend', 'waken']);
  const [note, ...others] = Score.sound(cues[1], Score.score(now));
  assert.equal(note.hz, Score.ROOT * 1.5);
  assert.ok(Math.abs(1200 * Math.log2(note.from / note.hz) - Score.CHIMES.Stone.flat) < 0.01);
  assert.equal(others.length, 1, 'then those already awake');
});

test('each of the five endings has its own close, and all of them are in tune', () => {
  const graph = fs.readFileSync(path.join(ROOT, 'game/crates/strata-core/assets/graph/endings.graph'), 'utf8');
  const ids = [...graph.matchAll(/^@ending (\w+)/gm)].map(m => m[1]);
  assert.deepEqual([...Score.ENDINGS].sort(), ids.sort());
  const closes = ids.map(id => {
    const now = ending(id);
    const cues = Score.cues(world(), now, { sounds: ['victory'], events: ['victory'] }, 'Confirm', five);
    assert.deepEqual(cues, [{ name: 'ending', id }]);
    const notes = Score.sound(cues[0], Score.score(now));
    assert.ok(notes.every(n => !n.asleep));
    return JSON.stringify(notes);
  });
  assert.equal(new Set(closes).size, 5);
  // Mola Strata's tone belongs to her waking.
  const mola = Score.ROOT * 5 / 3;
  assert.ok(Score.sound({ name: 'ending', id: 'chord' }, Score.score(ending('chord'))).some(n => n.hz === mola));
  assert.ok(phrases(world({ chimes: ALL })).every(p => p.notes.every(n => n.hz !== mola)));
  assert.ok(phrases(world({ chimes: ALL, flags: ['mola_awake'] })).some(p => p.notes.some(n => n.hz === mola)));
  // The Open Quiet stays quiet.
  assert.ok(phrases(ending('quiet')).every(p => !p.notes.length));
});

test('an option is pointed at and chosen on the same tone', () => {
  const s = Score.score(world());
  const touched = [0, 1, 2, 3, 4, 5].map(degree => Score.sound({ name: 'move', degree }, s)[0].hz);
  assert.ok(touched.every((hz, i) => !i || hz > touched[i - 1]), 'each option stands higher');
  const chosen = Score.sound({ name: 'choose', degree: 2 }, s);
  assert.equal(chosen[0].hz, touched[2]);
  assert.equal(chosen[1].hz, touched[2]);
  assert.ok(Score.length(Score.sound({ name: 'choose', degree: 2, road: true }, s)) > Score.length(chosen), 'a road taken rings on');
});

test('a lesson has as many notes as lessons taken', () => {
  const s = Score.score(world());
  for (let count = 1; count <= 5; count++) assert.equal(Score.sound({ name: 'lesson', kind: 'Somnus', count }, s).length, count);
});

// A few thousand commands at the real game, chosen badly.
test('whatever the game calls a sound is heard, within bounds, and the game is untouched', () => {
  const known = new Set(Score.CUES);
  const heard = new Set();
  for (const seed of [42, 7, 1234]) {
    let view = engine.init(seed);
    let roll = seed;
    const pick = list => list[(roll = (Math.imul(roll, 1103515245) + 12345) >>> 0) % 65536 % list.length];
    const step = cmd => {
      const was = JSON.stringify(view);
      const { view: now, events } = engine.step(cmd);
      const after = JSON.stringify(now), save = engine.save();
      const cues = Score.cues(view, now, events, cmd, five);
      if (events.sounds.length) assert.ok(cues.length, `nothing heard of ${events.sounds} from ${JSON.stringify(cmd)}`);
      const score = Score.score(now);
      for (const cue of cues) {
        assert.ok(known.has(cue.name), cue.name);
        heard.add(cue.name);
        for (const n of Score.sound(cue, score)) {
          assert.ok(n.at >= 0 && n.gain > 0 && n.gain <= 0.25, `${cue.name}: ${JSON.stringify(n)}`);
          if (n.voice === 'breath') assert.ok(n.from > 0 && n.to > 0 && n.dur > 0);
          else assert.ok(n.hz > 40 && n.hz < 4000 && n.ring > 0, `${cue.name}: ${JSON.stringify(n)}`);
        }
      }
      assert.equal(JSON.stringify(view), was, 'the view before is only read');
      assert.equal(JSON.stringify(now), after, 'and the view after');
      assert.equal(engine.save(), save);
      view = now;
    };
    step({ NewRun: { seed, echo: null } });
    // Off the boat and into the village, with everything there to walk into
    const save = JSON.parse(engine.save());
    view = engine.load(JSON.stringify({ ...save, mode: 'Overworld', dialogue: null, player: { ...save.player, map_id: 'shallows', x: 7, y: 11 } }));
    for (let i = 0; i < 1500; i++) {
      const v = view;
      if (v.mode === 'battle' && v.battle.outcome === 'ongoing') {
        const befriend = v.battle.trust >= v.battle.trust_needed ? ['Befriend'] : [];
        step({ BattleAction: pick(befriend.length ? befriend : ['Fight', 'Fight', { Act: 'Soothe' }, { Act: 'Listen' }, { Act: 'Offer' }, 'Skill', { SwapCompanion: 1 }]) });
      } else if (v.mode === 'dialogue') step(pick(v.dialogue.choices.length ? ['Confirm', 'Confirm', { Move: 'Down' }] : ['Confirm']));
      else if (v.mode === 'overworld') step(pick([...['Up', 'Down', 'Left', 'Right', 'Right'].map(d => ({ Move: d })), ...(i % 40 ? [] : ['OpenMenu'])]));
      else step(pick(['Cancel', { MenuTab: 1 }]));
    }
  }
  for (const name of ['begin', 'step', 'stopped', 'move', 'choose', 'page', 'back', 'meet', 'blow', 'yield']) assert.ok(heard.has(name), name);
});

test('there are no sound files, and none are asked for', () => {
  const tracked = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? (['.git', 'target', 'node_modules'].includes(e.name) ? [] : tracked(path.join(dir, e.name))) : [e.name]);
  assert.deepEqual(tracked(ROOT).filter(name => /\.(mp3|ogg|wav|m4a|aac|flac|opus|mid)$/i.test(name)), []);
  const src = fs.readFileSync(path.join(ROOT, 'game/web/strata-audio.js'), 'utf8');
  assert.doesNotMatch(src, /fetch\(|new Audio|XMLHttpRequest|decodeAudioData/);
});
