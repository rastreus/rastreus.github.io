// When Strata may be heard, in a real browser: only after a touch, never when hushed,
// and never in the way of the game. The last tests play it to a page that behaves as an
// iPhone does. Run: node --test game/tests/sound.test.js
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, missing } = require('./chrome.js');

let chrome;
before(async () => { if (!missing) chrome = await launch(); });
after(async () => { if (chrome) await chrome.close(); });

// `first` runs in the page before any of its own scripts.
async function openGame(opts = {}, first) {
  const page = await chrome.open(first ? '404.html' : 'game.html', opts);
  if (first) {
    await page.tell('Page.addScriptToEvaluateOnNewDocument', { source: `(${first})()` });
    await page.go('game.html');
  }
  await page.until('window.StrataGame');
  return page;
}
const state = page => page.run('StrataAudio.state()');
// The hush lives in the game's own menu now; its state is the label.
const label = page => page.run('StrataGame.muted() ? "Muted" : "Sound"');
const setHidden = (page, hidden) => page.run(on => {
  Object.defineProperty(document, 'hidden', { value: on, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}, hidden);

describe('Strata sound', { skip: missing, concurrency: 4, timeout: 40000 }, () => {

test('nothing sounds until the player touches the game', async () => {
  const page = await openGame();
  assert.equal(await state(page), 'none');
  // An agent, or a test, is not a player.
  await page.run(() => {
    ashore(42);
    for (let i = 0; i < 20; i++) StrataGame.choose('move-right');
    document.querySelector('#strata-canvas').click();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true }));
  });
  assert.equal(await state(page), 'none');
  await page.click('.theme-option[data-theme-value="dark"]');
  assert.equal(await state(page), 'none', 'nor is choosing a theme playing');
  await page.click('#strata-canvas');
  await page.until('StrataAudio.state() === "running"');
  assert.deepEqual(page.errors, []);
});

test('a key begins it too', async () => {
  const page = await openGame();
  await page.press('Enter');
  await page.until('StrataAudio.state() === "running"');
  assert.equal(await page.run('StrataGame.view().mode'), 'dialogue');
  await page.until('StrataAudio.clock() > 0.3');
  assert.deepEqual(page.errors, []);
});

test('the hush stops all of it, and holds across visits, pages, and tabs', async () => {
  const page = await openGame();
  assert.equal(await label(page), 'Sound');
  await page.press('Enter');
  await page.until('StrataAudio.state() === "running"');
  await page.run(() => StrataGame.toggleMute());
  assert.equal(await label(page), 'Muted');
  await page.until('StrataAudio.state() === "suspended"');
  assert.equal(await page.run('localStorage.getItem("strata-muted")'), '1');

  await page.go('gallery.html');
  await page.go('game.html');
  await page.until('window.StrataGame');
  assert.equal(await label(page), 'Muted');
  await page.press('Enter');
  await page.press('ArrowRight');
  await page.pause(200);
  assert.equal(await state(page), 'none', 'hushed, there is not even a context');

  await page.run(() => StrataGame.toggleMute());
  assert.equal(await label(page), 'Sound');
  await page.until('StrataAudio.state() === "running"');
  // Hushed in another tab
  await page.run(() => {
    localStorage.setItem('strata-muted', '1');
    window.dispatchEvent(new StorageEvent('storage', { key: 'strata-muted', newValue: '1' }));
  });
  assert.equal(await label(page), 'Muted');
  await page.until('StrataAudio.state() === "suspended"');
  assert.deepEqual(page.errors, []);
});

test('the save knows nothing of sound', async () => {
  const saves = [];
  for (const muted of [false, true]) {
    const page = await openGame();
    if (muted) await page.run(() => StrataGame.toggleMute());
    await page.run(() => ashore(42));
    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowDown', 'm', 'Escape', 'ArrowRight']) await page.press(key);
    if (!muted) await page.until('StrataAudio.state() === "running"');
    await page.run(() => StrataGame.persist());
    saves.push(await page.run('[StrataGame.save(), localStorage.getItem("strata-save-v1")]'));
    assert.deepEqual(page.errors, []);
  }
  assert.deepEqual(saves[0], saves[1]);
  assert.doesNotMatch(saves[0][0], /mute|sound|audio/i);
});

test('it stops while the page is out of sight, and comes back', async () => {
  const page = await openGame();
  await page.press('Enter');
  await page.until('StrataAudio.state() === "running"');
  await setHidden(page, true);
  await page.until('StrataAudio.state() === "suspended"');
  await setHidden(page, false);
  await page.until('StrataAudio.state() === "running"');
  assert.deepEqual(page.errors, []);
});

test('the score follows the world, and is calmer for reduced motion', async () => {
  for (const still of [false, true]) {
    const page = await openGame({ still });
    await page.press('Enter');
    await page.until('StrataAudio.state() === "running"');
    assert.equal(await page.run('StrataAudio.score().still'), still);
    assert.deepEqual(await page.run('StrataAudio.score().lit'), []);
    await page.run(() => {
      const save = JSON.parse(StrataGame.save());
      save.player.chimes = ['Growth', 'Deep'];
      save.player.map_id = 'deep';
      StrataGame.load(JSON.stringify(save));
    });
    assert.deepEqual(await page.run('[StrataAudio.score().lit, StrataAudio.score().home]'), [['Deep', 'Growth'], 'Deep']);
    await page.press('b'); // the Bestiary, and a card in it
    await page.click('#strata-dex .dex-entry');
    await page.press('ArrowRight');
    await page.press('Escape');
    assert.deepEqual(page.errors, []);
  }
});

// Played into a buffer and measured, so what is claimed of the sound is so.
test('a hard blow is far louder than a soft one, and nothing startles', async () => {
  const page = await openGame();
  const heard = await page.run(async () => {
    const view = Object.assign({}, StrataGame.view(), { mode: 'overworld' });
    async function render(cue, lit = [], mode = 'overworld') {
      const score = StrataScore.score(Object.assign({}, view, { mode, chimes: lit }));
      const notes = StrataScore.sound(cue, score);
      const rate = 22050;
      const ac = new OfflineAudioContext(1, Math.ceil(rate * (StrataScore.length(notes) + 0.5)), rate);
      const kit = StrataAudio.instrument(ac);
      kit.master.gain.value = 0.8;
      kit.play(notes, 0);
      return (await ac.startRendering()).getChannelData(0);
    }
    const peak = data => data.reduce((top, x) => Math.max(top, Math.abs(x)), 0);
    const energy = data => data.reduce((sum, x) => sum + x * x, 0);
    const out = { blows: [], peaks: {} };
    for (const kind of Object.keys(StrataScore.SIGNATURES)) {
      const [hard, soft] = [await render({ name: 'blow', by: 'us', kind, force: 'hard' }), await render({ name: 'blow', by: 'us', kind, force: 'soft' })];
      out.blows.push([kind, peak(hard) / peak(soft), energy(hard) / energy(soft)]);
      out.peaks['hard ' + kind] = peak(hard);
      out.peaks['meet ' + kind] = peak(await render({ name: 'meet', kind, boss: true }));
    }
    const all = ['Growth', 'Stone', 'Deep', 'Sky'].map(name => 'Chime of ' + name);
    for (const id of StrataScore.ENDINGS) out.peaks['ending ' + id] = peak(await render({ name: 'ending', id }, all, 'victory'));
    for (const name of ['step', 'move', 'choose', 'save', 'back', 'mark', 'begin']) out.peaks[name] = peak(await render({ name, ground: '.' }));

    // The Stone chime before its keeper is met, and after: cents from true.
    const flat = StrataScore.tuning(view).Stone.hz;
    const waking = await render({ name: 'waken', chime: 'Stone', from: flat }, ['Chime of Stone']);
    out.cents = [0.2, 2.9].map(at => {
      const from = Math.floor(at * 22050), n = 14000;
      let best = [0, 0];
      for (let cents = -80; cents <= 40; cents += 2) {
        const w = 2 * Math.PI * StrataScore.ROOT * 1.5 * Math.pow(2, cents / 1200) / 22050;
        let re = 0, im = 0;
        for (let i = 0; i < n; i++) {
          const x = waking[from + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / n));
          re += x * Math.cos(w * i);
          im += x * Math.sin(w * i);
        }
        if (Math.hypot(re, im) > best[0]) best = [Math.hypot(re, im), cents];
      }
      return best[1];
    });
    return out;
  });
  for (const [kind, louder, fuller] of heard.blows) assert.ok(louder > 2 && fuller > 10, `${kind}: ${louder}, ${fuller}`);
  for (const [name, top] of Object.entries(heard.peaks)) assert.ok(top > 0.005 && top < 0.35, `${name} peaks at ${top}`);
  assert.ok(heard.peaks.step < 0.05, 'a footstep is under everything');
  assert.ok(heard.cents[0] < -48 && Math.abs(heard.cents[1]) <= 4, 'flat, then true: ' + heard.cents);
  assert.deepEqual(page.errors, []);
});

test('an agent’s twenty steps are not twenty footfalls', async () => {
  const page = await openGame({}, () => {
    const start = AudioScheduledSourceNode.prototype.start;
    window.starts = 0;
    AudioScheduledSourceNode.prototype.start = function (...args) { window.starts++; return start.apply(this, args); };
    for (const type of [OscillatorNode, AudioBufferSourceNode]) {
      const own = type.prototype.start;
      if (own !== AudioScheduledSourceNode.prototype.start) type.prototype.start = function (...args) { window.starts++; return own.apply(this, args); };
    }
  });
  await page.press('Enter');
  await page.until('StrataAudio.state() === "running"');
  await page.pause(400);
  const started = await page.run(() => {
    while (StrataGame.view().mode === 'dialogue') StrataGame.step('Confirm'); // off the boat
    const before = window.starts;
    for (let i = 0; i < 20; i++) StrataGame.choose(i % 2 ? 'move-left' : 'move-right');
    return [before, window.starts - before];
  });
  assert.ok(started[0] > 0, 'the beginning was heard');
  assert.ok(started[1] > 0 && started[1] <= 6, started[1] + ' sources for twenty steps');
});

// Without WebAudio at all, and with the only kind an old iPhone has.
test('a browser with no WebAudio plays the game in silence', async () => {
  const page = await openGame({}, () => { delete window.AudioContext; delete window.webkitAudioContext; });
  await page.press('Enter');
  const told = await page.run(() => { while (StrataGame.view().mode === 'dialogue') StrataGame.step('Confirm'); return StrataGame.view().turn; });
  await page.press('ArrowUp');
  await page.press('b');
  await page.click('#strata-dex .dex-entry');
  await page.press('Escape');
  await page.press('Escape');
  await page.run(() => StrataGame.toggleMute());
  assert.equal(await label(page), 'Muted');
  assert.equal(await page.run('StrataGame.view().turn'), told + 1);
  assert.deepEqual(page.errors, []);
});

/* An iPhone, as far as one can be described from outside: only webkitAudioContext; born
   suspended; opened only inside a lifted finger or a click; "interrupted" by a call,
   when resume() is refused; and now and then "running" with its clock stopped. */
function iphone() {
  const Real = window.AudioContext;
  delete window.AudioContext;
  window.phone = { made: 0, refused: 0, type: '', calling: false };
  let touching = false;
  for (const type of ['touchend', 'click']) {
    window.addEventListener(type, () => { touching = true; setTimeout(() => { touching = false; }, 0); }, true);
  }
  Object.defineProperty(navigator, 'userActivation', { value: undefined });
  Object.defineProperty(navigator, 'audioSession', { value: { set type(t) { window.phone.type = t; }, get type() { return window.phone.type; } } });
  window.webkitAudioContext = class extends Real {
    constructor(...args) {
      super(...args);
      window.phone.made++;
      window.phone.ac = this;
      this.open = false;
      this.say = 'suspended';
      super.suspend();
    }
    get state() { return this.say; }
    set onstatechange(run) { this.told = run; }
    get currentTime() { return window.phone.frozen === this ? 1 : super.currentTime; }
    turn(to) { this.say = to; if (this.told) this.told(); }
    async resume() {
      if (window.phone.calling || !(this.open || touching)) {
        window.phone.refused++;
        throw new DOMException('refused', 'InvalidStateError');
      }
      this.open = true;
      await super.resume();
      this.turn('running');
    }
    async suspend() { await super.suspend(); this.turn('suspended'); }
  };
}
const PHONE = { width: 390, height: 844, scale: 3, touch: true };
async function touch(page, selector) {
  const at = await page.run(sel => {
    const el = document.querySelector(sel);
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    const box = el.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  }, selector);
  await page.tell('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
  await page.tell('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test('as on an iPhone: scrolling past is not playing', async () => {
  const page = await openGame(PHONE, iphone);
  const at = (x, y) => ({ touchPoints: [{ x, y }] });
  const from = await page.run('document.querySelector(".game-cabinet").getBoundingClientRect().bottom + 40'); // the page under the device
  await page.tell('Input.dispatchTouchEvent', { type: 'touchStart', ...at(200, from) });
  for (const by of [30, 80, 140]) await page.tell('Input.dispatchTouchEvent', { type: 'touchMove', ...at(200, from - by) });
  await page.tell('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.pause(100);
  assert.equal(await state(page), 'none');
  await touch(page, '#strata-canvas');
  await page.until('StrataAudio.state() === "running"');
  assert.deepEqual(page.errors, []);
});

test('as on an iPhone: a finger lifting opens it, from the drawn buttons too', async () => {
  const page = await openGame(PHONE, iphone);
  assert.equal(await page.run('phone.made'), 0);
  await touch(page, '.deck-a');
  await page.until('StrataAudio.state() === "running"');
  assert.equal(await page.run('phone.type'), 'ambient', 'beside the visitor’s own music');
  assert.equal(await page.run('StrataGame.view().mode'), 'dialogue');
  await touch(page, '.deck-right');
  await touch(page, '.deck-start');
  assert.equal(await page.run('phone.made'), 1, 'one context for all of it');
  assert.deepEqual(page.errors, []);
});

test('as on an iPhone: a call interrupts it, and it comes back by itself or at a touch', async () => {
  const page = await openGame(PHONE, iphone);
  await touch(page, '.deck-a');
  await page.until('StrataAudio.state() === "running"');
  // A call: refused while it lasts, then only suspended.
  await page.run(() => { phone.calling = true; phone.ac.turn('interrupted'); });
  await setHidden(page, true);
  await setHidden(page, false);
  assert.equal(await state(page), 'interrupted');
  await page.run(() => { phone.calling = false; phone.ac.turn('suspended'); });
  await page.until('StrataAudio.state() === "running"');
  // Refused even then: the next touch is asked instead.
  await page.run(() => { phone.ac.open = false; phone.ac.turn('interrupted'); phone.ac.turn('suspended'); });
  await page.pause(50);
  assert.equal(await state(page), 'suspended');
  await touch(page, '.deck-right');
  await page.until('StrataAudio.state() === "running"');
  assert.equal(await page.run('phone.made'), 1);
  assert.deepEqual(page.errors, []);
});

test('as on an iPhone: a clock that has stopped is started afresh at a touch', async () => {
  const page = await openGame(PHONE, iphone);
  await touch(page, '.deck-a');
  await page.until('StrataAudio.state() === "running"');
  await page.run(() => { phone.frozen = phone.ac; });
  await page.pause(3200);
  await touch(page, '.deck-right');
  await page.until('phone.made === 2 && StrataAudio.state() === "running"');
  await page.until('StrataAudio.clock() > 0');
  assert.deepEqual(page.errors, []);
});

});
