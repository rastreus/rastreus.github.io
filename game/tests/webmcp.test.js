// The agent tools without a browser. Run: node --test game/tests/webmcp.test.js
// The same tools in a real browser: replayByTools in browser.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '../..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const SITE = 'https://rastreus.com/';
const SHARED = ['get_current_page', 'go_to_page'];
const PAGES = {
  home: 'index.html', writings: 'writing.html', links: 'links.html',
  bestiary: 'gallery.html', game: 'game.html', about: 'about.html'
};

// A stand-in for document.modelContext that keeps what is registered.
function createContext(refuse) {
  const tools = {};
  return {
    tools,
    async registerTool(tool, { signal }) {
      if (tool.name === refuse) throw new Error('refused');
      tools[tool.name] = tool;
      signal.addEventListener('abort', () => delete tools[tool.name]);
    }
  };
}

// Open a page as webmcp.js sees one, and return its tools and where it was sent.
async function open(url, extra = {}, context = createContext()) {
  const sent = [];
  const page = {
    URL, AbortController, console,
    setTimeout: run => run(),
    location: Object.assign(new URL(url, SITE), { assign: to => sent.push(to) }),
    document: { title: 'A title', modelContext: context, currentScript: { src: SITE + 'webmcp.js' } },
    ...extra
  };
  page.window = page;
  vm.runInNewContext(read('webmcp.js'), page);
  await new Promise(resolve => setImmediate(resolve));
  const call = async (name, input) => plain(await context.tools[name].execute(input));
  return { tools: context.tools, call, sent };
}

// Answers come from another realm; compare them as the JSON an agent receives.
const plain = value => JSON.parse(JSON.stringify(value));

function isError(answer, pattern) {
  assert.equal(typeof answer, 'string');
  assert.match(answer, /^Error: /);
  assert.match(answer, pattern);
}

/* ---------- The check every visitor's browser makes ---------- */

function runTheme(modelContext) {
  const added = [];
  const noises = [];
  const noise = kind => (...args) => noises.push([kind, ...args]);
  const document = {
    currentScript: { src: SITE + 'theme.js' },
    getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
    createElement: tag => ({ tag }), dispatchEvent() {},
    head: { appendChild: el => added.push(el) }
  };
  if (modelContext !== undefined) document.modelContext = modelContext;
  const page = {
    URL, document, localStorage: { getItem: () => null },
    addEventListener() {}, console: { log: noise('log'), warn: noise('warn'), error: noise('error') }
  };
  page.window = page;
  vm.runInNewContext(read('theme.js'), page);
  return { added, noises };
}

test('without WebMCP nothing is fetched, added, or said', () => {
  for (const missing of [undefined, null, {}, { registerTool: 'soon' }]) {
    assert.deepEqual(runTheme(missing), { added: [], noises: [] });
  }
});

test('with WebMCP the tools are fetched once, from beside theme.js', () => {
  const waits = [];
  const { added } = runTheme({ registerTool() {}, waitForToolsUntil: promise => waits.push(promise) });
  assert.deepEqual(added.map(el => [el.tag, el.src]), [['script', SITE + 'webmcp.js']]);
  assert.equal(waits.length, 1);
});

test('a changed draft cannot break the page', () => {
  const broken = { registerTool() {}, waitForToolsUntil() { throw new Error('changed'); } };
  assert.deepEqual(runTheme(broken).noises, []);
});

test('no page names the tools itself, so no visitor fetches them unasked', () => {
  for (const file of [...Object.values(PAGES), '404.html']) {
    assert.ok(!read(file).includes('webmcp.js'), file);
    assert.match(read(file), /theme\.js" defer/, file);
  }
});

/* ---------- What each page offers ---------- */

const EXPECTED = {
  '': SHARED, 'index.html': SHARED, 'writing.html': SHARED, 'links.html': SHARED, 'about.html': SHARED,
  'no/such/page': SHARED, 'deep/gallery.html': SHARED,
  'gallery.html': [...SHARED, 'get_bestiary_piece'], 'gallery': [...SHARED, 'get_bestiary_piece'],
  'game.html': [...SHARED, 'strata_state', 'strata_choose', 'strata_new_game', 'strata_save']
};

test('each page registers exactly its own tools, eight at most in all', async () => {
  const all = new Set();
  for (const [url, names] of Object.entries(EXPECTED)) {
    const { tools } = await open(url);
    assert.deepEqual(Object.keys(tools), names, url || 'home');
    names.forEach(name => all.add(name));
  }
  assert.ok(all.size <= 8, String(all.size));
});

test('schemas and hints', async () => {
  const tools = { ...(await open('gallery.html')).tools, ...(await open('game.html')).tools };
  const none = { type: 'object', properties: {} };
  // Each tool's inputs with the prose left out, then its hints.
  const shape = {
    get_current_page: [none, { readOnlyHint: true }],
    go_to_page: [{ type: 'object', properties: { page: { type: 'string', enum: Object.keys(PAGES) } }, required: ['page'] }, {}],
    get_bestiary_piece: [{ type: 'object', properties: { number: { type: 'integer', minimum: 1, maximum: 80 } } }, { readOnlyHint: true }],
    strata_state: [none, { readOnlyHint: true }],
    strata_choose: [{
      type: 'object', required: ['id'],
      properties: { id: { type: 'string' }, steps: { type: 'integer', minimum: 1, maximum: 20 } }
    }, {}],
    strata_new_game: [{ type: 'object', properties: { seed: { type: 'integer', minimum: 0, maximum: 999999999 } } }, { consequentialHint: true }],
    strata_save: [none, {}]
  };
  assert.deepEqual(Object.keys(tools).sort(), Object.keys(shape).sort());
  for (const [name, tool] of Object.entries(tools)) {
    const schema = plain(tool.inputSchema);
    // The budgets in Chrome's guidance: 30, 500, and 150 characters.
    assert.ok(name.length <= 30 && tool.description.length <= 500, name);
    for (const [key, value] of Object.entries(schema.properties)) {
      assert.ok(value.description && value.description.length <= 150, `${name}.${key}`);
      delete value.description;
    }
    assert.deepEqual([schema, plain(tool.annotations)], shape[name], name);
  }
});

test('a refused tool takes the whole set back', async () => {
  for (const refuse of ['get_current_page', 'strata_save']) {
    const { tools } = await open('game.html', {}, createContext(refuse));
    assert.deepEqual(Object.keys(tools), [], refuse);
  }
});

/* ---------- Pages ---------- */

test('get_current_page knows every address a page answers to', async () => {
  for (const [name, file] of Object.entries(PAGES)) {
    for (const url of [file, file.replace('.html', ''), file + '?a=1#b'].concat(name === 'home' ? '' : [])) {
      const here = await (await open(url)).call('get_current_page');
      assert.equal(here.page, name, url);
      assert.equal(here.title, 'A title');
      assert.equal(here.url, new URL(url, SITE).href);
      assert.ok(here.purpose);
      assert.deepEqual(here.pages.map(p => p.name), Object.keys(PAGES));
    }
  }
  assert.equal((await (await open('gone')).call('get_current_page')).page, 'not found');
});

test('go_to_page opens every page, from any depth', async () => {
  for (const [name, file] of Object.entries(PAGES)) {
    const { call, sent } = await open('lost/deep');
    assert.equal(await call('go_to_page', { page: name }), `Opening the ${name} page.`);
    assert.deepEqual(sent, [SITE + (name === 'home' ? '' : file)]);
    assert.ok(fs.existsSync(path.join(ROOT, file)));
  }
});

test('go_to_page stays put on the open page or an unknown one', async () => {
  const { call, sent } = await open('game.html');
  assert.equal(await call('go_to_page', { page: 'game' }), 'The game page is already open.');
  for (const input of [{ page: 'shop' }, { page: 'https://example.com' }, {}, undefined]) {
    isError(await call('go_to_page', input), /home, writings, links, bestiary, game, about/);
  }
  assert.deepEqual(sent, []);
});

/* ---------- Bestiary ---------- */

test('get_bestiary_piece reads the data the Bestiary page loads', async () => {
  // As the page does it: pieces.js first, then the tools.
  const page = {};
  page.window = page;
  vm.runInNewContext(read('pieces.js'), page);
  const { RastreusPieces } = page;
  const { call } = await open('gallery.html', { RastreusPieces });
  assert.deepEqual(await call('get_bestiary_piece', { number: 3 }), {
    number: 3, name: 'Nautilus Cairn',
    description: 'a chambered nautilus with one heavy-lidded eye and suckered arms, its striped shell balanced on three stacked river stones',
    layer: 'Shallows', temperament: 'Ancient', distinctive: 'Gravitas', skill: 'Stone Ledger, reveals what a creature likes and lifts Trust',
    base: { hp: 40, attack: 7, defence: 5 },
    url: SITE + 'gallery.html#nautilus-cairn', art: SITE + 'creature-nautilus-cairn.svg'
  });
  const list = (await call('get_bestiary_piece', {})).split('; ');
  assert.equal(list.length, 80);
  assert.equal(list[63], '64 Nidus Lonsdaleite');
  assert.equal(list[71], '72 Felis Bitumen');
  assert.equal(list[79], '80 Bradypus Pumice');
  for (let number = 1; number <= 80; number++) {
    const piece = await call('get_bestiary_piece', { number });
    const { name, description, layer, temperament } = RastreusPieces[number - 1];
    assert.deepEqual([piece.name, piece.description, piece.layer, piece.temperament], [name, description, layer, temperament]);
    assert.ok(fs.existsSync(path.join(ROOT, new URL(piece.art).pathname)), piece.art);
  }
  for (const number of [0, 81, 1.5, '1', null, NaN]) {
    isError(await call('get_bestiary_piece', { number }), /from 1 to 80/);
  }
  isError(await (await open('gallery.html')).call('get_bestiary_piece', { number: 1 }), /not ready/);
});

/* ---------- Strata ---------- */

// A corridor with a wall at x = 6 and Nautilus Cairn to talk to past the door at 5.
function scriptGame({ mode = 'overworld', stored = true } = {}) {
  const log = [];
  let settings = false;
  let x = 1;
  let toast = null;
  let talk = null;
  let seed = 7;
  const companion = {
    name: 'Hippocampus Fern', distinctive: 'Silentium', level: 2, hp: 9, max_hp: 20,
    attack: 7, defence: 5, lessons: 1, lessons_max: 5, roads: ['Vigilia'], mood: 'Eager', skill_name: 'Fern Veil'
  };
  const view = () => ({
    mode, turn: log.length, seed, toast,
    map: {
      id: 'village', name: 'Tide Village', region: 'Shallows', interior: false, tiles: ['#######', '#.,"_d#', '#######'],
      entities: [
        { kind: 'npc', name: 'Nautilus Cairn', x: 5, y: 1, active: true, beckons: true },
        { kind: 'mark', name: 'A secret title', x: 2, y: 1, active: true },
        { kind: 'chest', name: 'Cache', x: 4, y: 1, active: false },
        { kind: 'portal', name: 'A place not yet seen', x: 5, y: 1, active: true },
        { kind: 'portal', name: 'Another not yet seen', x: 3, y: 1, active: false, asks: 'Sonus' }
      ]
    },
    player_x: x, player_y: 1, facing: 'right', hp: 30, max_hp: 42, sp: 3, max_sp: 18, level: 3,
    act: 'I · The shore', current_beat_index: 2, current_beat_label: 'Call to Adventure', party: [companion],
    dialogue: talk, battle: null, ending: null
  });
  const run = {
    'move-right'() {
      if (x === 4) {
        mode = 'dialogue';
        talk = { speaker: 'Nautilus Cairn', text: 'Hold the lantern?' };
      } else x++;
    },
    'move-left'() { if (x > 1) x--; },
    'hold-it'() { mode = 'overworld'; talk = null; toast = 'You hold it.'; },
    'close-controller'() { settings = false; },
    continue: () => false
  };
  const ids = () => settings ? ['close-controller']
    : { title: stored ? ['continue'] : [], overworld: ['move-left', 'move-right'], dialogue: ['hold-it'] }[mode];
  return {
    log,
    open: () => { settings = true; },
    view,
    screen: () => settings ? 'settings' : mode,
    camera: () => ({ x: 0, y: 0, cols: 15, rows: 3 }),
    choices: () => ids().map(id => ({ id, label: id.toUpperCase(), run() {} })),
    choose(id) {
      toast = null;
      log.push(id);
      return run[id]() !== false;
    },
    begin(chosen) { log.push(['begin', chosen]); seed = chosen ?? 99; mode = 'overworld'; },
    persist() { log.push('persist'); return stored; }
  };
}

const play = async game => (await open('game.html', { StrataReady: Promise.resolve(game) })).call;

test('strata_state tells what the player sees, and no more', async () => {
  const call = await play(scriptGame());
  const state = await call('strata_state');
  assert.deepEqual(state, {
    scene: 'overworld', place: 'Shallows, Tide Village', act: 'I · The shore', beat: '2/12 Call to Adventure', seed: 7, turn: 0,
    you: { hp: '30/42', sp: '3/18', level: 3 },
    party: [{
      name: 'Hippocampus Fern', distinctive: 'Silentium', level: 2, hp: '9/20',
      attack: 7, defence: 5, lessons: '1/5', roads: ['Vigilia'], mood: 'Eager', skill: 'Fern Veil'
    }],
    map: {
      position: [1, 1], facing: 'right', rows: ['#######', '#@,"_d#', '#######'],
      legend: {
        '@': 'you', '#': 'wall', '.': 'ground', ',': 'path', '"': 'wild growth, where creatures appear', _: 'floor', d: 'door'
      },
      near: [
        { where: '4 right', what: 'Nautilus Cairn', beckons: true },
        { where: '1 right', what: 'stack of stones: stand on it and interact' },
        { where: '2 right', what: 'barred way, marked Sonus' }
      ]
    },
    choices: { 'move-left': 'MOVE-LEFT', 'move-right': 'MOVE-RIGHT' }
  });
  assert.doesNotMatch(JSON.stringify(state), /secret|not yet seen/);
});

test('strata_state exposes distinctive matchups and enemy level in battle', async () => {
  const game = scriptGame({ mode: 'battle' });
  const baseView = game.view;
  game.view = () => ({
    ...baseView(),
    battle: {
      enemy_name: 'Cetus Marl', enemy_level: 4, enemy_hp: 60, enemy_max_hp: 96,
      temperament: 'Ancient', distinctive: 'Somnus', strikes: 'soft', struck: 'hard',
      trust: 20, trust_needed: 100, outcome: 'ongoing', preferred_acts: ['Listen'], log: ['Cetus Marl appears!']
    }
  });
  game.choices = () => [{ id: 'fight', label: 'Fight' }];
  const call = await play(game);
  const state = await call('strata_state');
  assert.deepEqual(state.battle, {
    enemy: 'Cetus Marl', level: 4, hp: '60/96', temperament: 'Ancient',
    distinctive: 'Somnus', strikes: 'soft', struck: 'hard',
    trust: '20/100', outcome: 'ongoing', likes: ['Listen']
  });
});

test('strata_choose takes one choice through the game and returns what follows', async () => {
  const game = scriptGame();
  const call = await play(game);
  const state = await call('strata_choose', { id: 'move-right' });
  assert.deepEqual(state.map.position, [2, 1]);
  assert.deepEqual(game.log, ['move-right']);
});

test('a walk stops at a blocked way, a new scene, or its last step', async () => {
  const game = scriptGame();
  const call = await play(game);
  assert.deepEqual((await call('strata_choose', { id: 'move-right', steps: 2 })).map.position, [3, 1]);
  assert.deepEqual((await call('strata_choose', { id: 'move-left', steps: 9 })).map.position, [1, 1]);
  assert.equal(game.log.length, 5, 'two right, two left, and one against the wall');
  const met = await call('strata_choose', { id: 'move-right', steps: 20 });
  assert.equal(met.scene, 'dialogue');
  assert.equal(met.text, 'Nautilus Cairn: Hold the lantern?');
  assert.equal(game.log.length, 9, 'no step is taken inside the conversation');
  const after = await call('strata_choose', { id: 'hold-it' });
  assert.deepEqual([after.scene, after.text], ['overworld', 'You hold it.']);
});

test('a choice that is not open, or badly put, changes nothing', async () => {
  const game = scriptGame();
  const call = await play(game);
  for (const input of [{ id: 'hold-it' }, { id: 3 }, { id: 'toString' }, {}, undefined]) {
    isError(await call('strata_choose', input), /not open now\. Open: move-left, move-right\./);
  }
  for (const steps of [0, 21, 1.5, '2', null]) {
    isError(await call('strata_choose', { id: 'move-right', steps }), /from 1 to 20/);
  }
  assert.deepEqual(game.log, []);
  isError(await (await play(scriptGame({ mode: 'dialogue' })))('strata_choose', { id: 'hold-it', steps: 2 }), /only for the move/);
});

test('on the title screen only a saved journey can be chosen', async () => {
  const call = await play(scriptGame({ mode: 'title', stored: false }));
  const state = await call('strata_state');
  assert.deepEqual(Object.keys(state), ['scene', 'text', 'choices']);
  assert.match(state.text, /strata_new_game/);
  isError(await call('strata_choose', { id: 'continue' }), /strata_new_game/);
  isError(await call('strata_save'), /no journey to save/);
  isError(await (await play(scriptGame({ mode: 'title' })))('strata_choose', { id: 'continue' }), /did not work/);
});

test('strata_new_game begins on the seed given, or the game’s own', async () => {
  const game = scriptGame({ mode: 'title' });
  const call = await play(game);
  assert.deepEqual([(await call('strata_new_game', { seed: 0 })).seed, (await call('strata_new_game')).seed], [0, 99]);
  for (const seed of [-1, 1.5, 1e9, '42', null]) isError(await call('strata_new_game', { seed }), /whole number/);
  assert.deepEqual(game.log, [['begin', 0], ['begin', undefined]]);
});

test('the Controller settings hold the game until they are closed', async () => {
  const game = scriptGame();
  const call = await play(game);
  game.open();
  assert.equal((await call('strata_state')).scene, 'settings');
  isError(await call('strata_choose', { id: 'move-right' }), /Open: close-controller\./);
  isError(await call('strata_new_game'), /close-controller/);
  assert.equal((await call('strata_choose', { id: 'close-controller' })).scene, 'overworld');
  assert.deepEqual(game.log, ['close-controller']);
});

test('the Bestiary holds the game until it is closed, and says who has been met', async () => {
  const game = scriptGame();
  const view = game.view;
  let open = true;
  game.view = () => ({ ...view(), bestiary: [
    { name: 'Mola Strata', seen: true }, { name: 'Corvus Flint', seen: true, befriended: true }, { name: 'Talpa Anthracite' }
  ] });
  const { screen, choices, choose } = game;
  game.screen = () => open ? 'bestiary' : screen();
  game.choices = () => open ? [{ id: 'close-bestiary', label: 'Close the Bestiary' }] : choices();
  game.choose = id => id === 'close-bestiary' ? !(open = false) : choose(id);
  const call = await play(game);
  const state = await call('strata_state');
  assert.deepEqual([state.scene, state.menu], ['bestiary', { page: 'bestiary', befriended: 'Corvus Flint', onlySeen: 'Mola Strata' }]);
  assert.doesNotMatch(JSON.stringify(state), /Talpa/);
  isError(await call('strata_choose', { id: 'move-right' }), /Open: close-bestiary\./);
  isError(await call('strata_new_game'), /close-bestiary/);
  assert.equal((await call('strata_choose', { id: 'close-bestiary' })).scene, 'overworld');
  assert.deepEqual(game.log, []);
});

test('strata_save says whether the browser kept it', async () => {
  assert.equal(await (await play(scriptGame()))('strata_save'), 'Saved in this browser.');
  isError(await (await play(scriptGame({ stored: false })))('strata_save'), /would not store/);
});

test('a game that is late, absent, or broken is an answer, never a throw', async () => {
  for (const name of EXPECTED['game.html'].slice(2)) {
    const input = { id: 'move-right' };
    isError(await (await open('game.html')).call(name, input), /has not started/);
    isError(await (await play(null))(name, input), /could not load/);
    const broken = new Proxy({}, { get: (_, key) => key === 'then' ? undefined : () => { throw new Error('boom'); } });
    isError(await (await play(broken))(name, input), /boom/);
  }
});
