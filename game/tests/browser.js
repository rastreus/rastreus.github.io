// Run in the console on a fresh local game.html title screen.
// Pass the JSON array from strata-cli --run PROFILE --seed N --trace FILE.
// Use a disposable browser profile because playing updates saves and endings.
function replayJourney(trace, expectedTitle, expectedTurns) {
  function check(ok, message) {
    if (!ok) throw new Error(message);
  }
  const game = window.StrataGame;
  const button = selector => document.querySelector(selector);
  check(game.view().mode === 'title', 'Start at the title');
  checkCanvas();
  check(button('#strata-save').disabled, 'Title must not overwrite a save');
  const seed = button('#strata-seed');
  seed.value = String(trace[0].NewRun.seed);
  seed.dispatchEvent(new Event('input'));
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  check(game.view().seed === Number(seed.value), 'Keyboard ignored seed');
  const initial = game.save();
  button('[data-deck="right"]').click();
  check(game.view().turn === 1, 'Pad activation must move exactly once');
  const party = button('#strata-actions button:nth-child(2)');
  party.focus();
  party.click();
  check(game.view().mode === 'menu' && document.activeElement.textContent === 'Party', 'Lost menu focus');
  check(!game.load('{}') && game.view().mode === 'menu', 'Bad load replaced game');
  check(game.load(initial).turn === 0, 'Failed to restore opening');
  // Previous endings can add pages to the journal. Replay the trace's
  // explicit echo, even if the title remembered a different ending.
  const seen = new Set();
  for (const cmd of trace) {
    const view = game.step(cmd);
    if (seen.has(view.mode)) continue;
    seen.add(view.mode);
    if (view.mode === 'battle' || view.mode === 'dialogue') {
      const live = button('#strata-live');
      check(live.textContent.length, 'Missing transcript');
      if (matchMedia('(max-width: 560px)').matches) {
        check(live.offsetHeight > 1, 'Transcript hidden on mobile');
      }
    }
    check(document.documentElement.scrollWidth <= innerWidth, 'Overflow in ' + view.mode);
    const save = game.save();
    check(game.load(save) && game.save() === save, 'Restore changed ' + view.mode);
  }
  const end = game.view();
  check(end.mode === 'victory' && end.ending.title === expectedTitle, 'Wrong ending at ' + end.mode + ' turn ' + end.turn);
  check(end.turn === expectedTurns, 'Turn count diverged');
  return [end.ending.title, end.turn, ...seen];
}

// A live game with a uniform canvas can still pass every input check.
function checkCanvas() {
  const canvas = document.querySelector('#strata-canvas');
  const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  const colors = new Uint32Array(pixels.buffer);
  if (!colors.some(color => color !== colors[0])) throw new Error('Blank game canvas');
}

// Run await checkHeldTouch() on a fresh title with Touch controls on.
// Synthetic events have no native pointer to capture. Send them directly to
// the capture target and restore its normal capture behaviour afterwards.
async function checkHeldTouch() {
  const game = window.StrataGame;
  const pad = document.querySelector('#strata-dpad');
  const right = pad.querySelector('.deck-right');
  function check(ok, message) {
    if (!ok) throw new Error(message);
  }
  function pointer(type) {
    const box = right.getBoundingClientRect();
    pad.dispatchEvent(new PointerEvent(type, {
      bubbles: true, pointerId: 17, pointerType: 'touch',
      clientX: box.left + box.width / 2, clientY: box.top + box.height / 2
    }));
  }
  check(right.offsetWidth && game.view().mode === 'title', 'Start with the buttons showing');
  game.step({ NewRun: { seed: 42, echo: null } });
  pad.setPointerCapture = () => {};
  try {
    pointer('pointerdown');
    check(right.classList.contains('is-down') && game.view().turn === 1, 'Missed press');
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true }));
    check(game.view().mode === 'menu', 'Menu did not open');
    const focus = document.activeElement;
    await new Promise(resolve => setTimeout(resolve, 500));
    check(document.activeElement === focus, 'Held direction moved into the menu');
    window.StrataPadPanel.toggle();
    check(!right.classList.contains('is-down'), 'Hidden direction still held');
    window.StrataPadPanel.toggle();
    pointer('pointermove');
    check(!right.classList.contains('is-down'), 'Stale pointer revived');
  } finally {
    pointer('pointerup');
    delete pad.setPointerCapture;
  }
}

// Run await checkFullScreen() in a disposable tab, outside native fullscreen.
// Simulate the asynchronous browser events, including a delayed orientation lock.
async function checkFullScreen() {
  const cabinet = document.querySelector('.game-cabinet');
  const button = document.querySelector('#strata-full');
  const header = document.querySelector('.site-header');
  const restore = [];
  function stub(obj, key, value) {
    const old = Object.getOwnPropertyDescriptor(obj, key);
    Object.defineProperty(obj, key, { value, configurable: true });
    restore.push(() => old ? Object.defineProperty(obj, key, old) : delete obj[key]);
  }
  function change(element) {
    stub(document, 'fullscreenElement', element);
    document.dispatchEvent(new Event('fullscreenchange'));
    document.dispatchEvent(new Event('webkitfullscreenchange'));
  }
  function check(on) {
    if (cabinet.classList.contains('is-theatre') !== on || header.inert !== on ||
        button.textContent !== (on ? 'Exit' : 'Full Screen')) throw new Error('Wrong theatre state');
  }
  let finishLock, locks = 0, unlocks = 0;
  try {
    stub(cabinet, 'requestFullscreen', () => Promise.reject(new Error('denied')));
    stub(document, 'exitFullscreen', () => change(null));
    stub(screen, 'orientation', {
      lock() { locks++; return new Promise(resolve => { finishLock = resolve; }); },
      unlock() { unlocks++; }
    });
    button.click();
    await Promise.resolve();
    check(true);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    check(false);
    if (locks) throw new Error('Tried to lock in theatre mode');

    stub(cabinet, 'requestFullscreen', () => {});
    button.click();
    button.click();
    change(cabinet);
    check(false);
    button.click();
    change(cabinet);
    check(true);
    stub(document, 'exitFullscreen', () => Promise.reject(new Error('denied')));
    button.click();
    await Promise.resolve();
    check(true);
    change(null);
    finishLock();
    await Promise.resolve();
    check(false);
    if (locks !== 1 || unlocks !== 1) throw new Error('Unbalanced landscape lock');
  } finally {
    while (restore.length) restore.pop()();
  }
}

// Run checkHandheld() on a fresh touch page in both orientations, including
// 320x480, 390x664 and 568x240. Pass the simulated bottom safe inset in px.
function checkHandheld(bottomInset = 0) {
  const get = selector => document.querySelector(selector);
  const rect = selector => get(selector).getBoundingClientRect();
  const check = (ok, message) => { if (!ok) throw new Error(message); };
  const stage = () => rect('#strata-stage');
  check(rect('.deck-a').width && window.StrataGame.view().mode === 'title', 'Start with buttons visible');
  checkCanvas();
  get('.game-cabinet').scrollIntoView({ behavior: 'instant' });
  const docked = getComputedStyle(get('#strata-stage')).display === 'grid';
  if (innerWidth >= 480 && innerWidth > innerHeight) check(docked, 'Missing landscape layout');
  if (docked) {
    check(rect('#strata-full').bottom <= rect('.deck-a').top, 'Exit overlaps A');
    check(rect('.deck-keys').bottom <= innerHeight - bottomInset, 'Keys clipped');
  }
  get('.deck-a').click();
  check(window.StrataGame.view().mode === 'overworld', 'A did not start');
  if (docked) {
    check(rect('.deck-dpad').right <= stage().left && stage().right <= rect('.deck-keys').left,
      'Controls overlap picture');
    check(Math.round(rect('#strata-actions').bottom) <= innerHeight - bottomInset, 'Actions clipped');
  } else {
    const last = get('#strata-actions').lastElementChild;
    last.focus();
    check(last.getBoundingClientRect().bottom <= rect('#strata-deck').top, 'Focus behind deck');
  }
  get('#strata-actions').lastElementChild.click();
  check(window.StrataGame.view().menu_tab === 3, 'Journal did not open');
  get('.game-journal').scrollIntoView({ behavior: 'instant' });
  get('.deck-b').click();
  check(stage().top >= 0 && stage().bottom <= innerHeight, 'Picture lost after closing Journal');
  check(document.documentElement.scrollWidth <= innerWidth, 'Horizontal overflow');
}

// Run await replayByTools(trace, title, turns) on a fresh title in Chrome with
// chrome://flags/#enable-webmcp-testing on. It plays the same trace as
// replayJourney, but only as an agent can: by the ids strata_state offers.
// Returns the ending and the longest answer, in characters.
async function replayByTools(trace, expectedTitle, expectedTurns) {
  const context = document.modelContext;
  const tools = Object.fromEntries((await context.getTools()).map(tool => [tool.name, tool]));
  let longest = 0;
  function check(ok, message) {
    if (!ok) throw new Error(message);
  }
  async function call(name, input = {}) {
    const answer = await context.executeTool(tools[name], input);
    check(!answer.startsWith('Error:'), name + ' ' + JSON.stringify(input) + ' gave ' + answer);
    longest = Math.max(longest, answer.length);
    return JSON.parse(answer);
  }
  const kebab = name => name.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase(); // PrismBiscuit
  function idFor(cmd, state) {
    const view = window.StrataGame.view();
    const ids = Object.keys(state.choices);
    if (cmd.Move) return 'move-' + cmd.Move.toLowerCase();
    if (cmd.Select !== undefined) return ids[cmd.Select];
    if (cmd.Lead !== undefined) return 'lead-' + view.party[cmd.Lead].slug;
    if (cmd.UseFieldItem) return 'use-' + kebab(cmd.UseFieldItem);
    if (cmd === 'Confirm') {
      if (state.scene === 'overworld') return 'interact';
      return ids[view.dialogue && view.dialogue.choices.length ? view.dialogue.choice_idx : 0];
    }
    const action = cmd.BattleAction;
    if (action.Act) return ['act', action.Act.toLowerCase()];
    if (action.Item) return ['item', 'use-' + kebab(action.Item)];
    if (action.SwapCompanion !== undefined) return ['swap', 'swap-' + view.party[action.SwapCompanion].slug];
    return action.toLowerCase();
  }
  check((await call('strata_state')).scene === 'title', 'Start at the title');
  let state = await call('strata_new_game', { seed: trace[0].NewRun.seed });
  for (const cmd of trace.slice(1)) {
    for (const id of [idFor(cmd, state)].flat()) state = await call('strata_choose', { id });
    // Whatever the buttons say, the agent was told.
    const told = Object.values(state.choices);
    for (const button of document.querySelectorAll('#strata-actions .game-btn:enabled')) {
      check(told.includes(button.textContent) || state.scene === 'victory', 'Untold button: ' + button.textContent);
    }
  }
  check(state.scene === 'victory' && state.text.startsWith(expectedTitle), 'Wrong ending: ' + state.text);
  check(state.turn === expectedTurns, 'Turn count diverged: ' + state.turn);
  return [expectedTitle, state.turn, longest];
}
