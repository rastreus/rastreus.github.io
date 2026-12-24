// The Bestiary in a real browser: the Bestiary's index and cards, over the running game.
// Run: node --test game/tests/bestiary.test.js
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, missing } = require('./chrome.js');

const PHONE = { width: 390, height: 844, scale: 3, touch: true };
const OPEN = 'document.querySelector("#strata-dex").open';
let chrome;
before(async () => { if (!missing) chrome = await launch(); });
after(async () => { if (chrome) await chrome.close(); });

async function start(size, seed = 42) {
  const page = await chrome.open('game.html', size);
  await page.until('window.StrataGame');
  if (seed) await page.run(s => { StrataGame.begin(s); }, seed);
  // Every command the page sends the game from here on is counted.
  await page.run(() => {
    window.sent = 0;
    const of = JSON.stringify;
    JSON.stringify = function (value) {
      if (new Error().stack.includes('strata-wasm.js')) window.sent++;
      return of.apply(this, arguments);
    };
  });
  return page;
}

// All there is to the game: its save, what it shows, and how often it was told anything.
const whole = page => page.run(() => ({
  save: StrataGame.save(), view: JSON.stringify(StrataGame.view()), sent,
  stored: localStorage.getItem('strata-save-v1'), at: location.href, entries: history.length
}));

const look = page => page.run(() => {
  const drawer = document.querySelector('#strata-dex');
  const card = drawer.querySelector('.dex-card');
  return {
    open: drawer.open,
    listed: [...drawer.querySelectorAll('.dex-entry')].filter(el => el.offsetParent).length,
    card: card && card.offsetParent ? card.querySelector('.dex-name').textContent : null,
    state: card && card.querySelector('.dex-state').textContent,
    focus: document.activeElement.closest('.dex-entry')?.querySelector('.piece-name').textContent ||
      document.activeElement.id || document.activeElement.textContent.trim()
  };
});

// Bring the game to a scene, by its own commands.
const SCENES = {
  title: () => {},
  overworld: () => { StrataGame.step({ Move: 'Right' }); },
  menu: () => { StrataGame.step({ MenuTab: 1 }); },
  dialogue: () => {
    for (let i = 0; i < 40 && StrataGame.view().mode !== 'dialogue'; i++) StrataGame.step({ Move: 'Right' });
  },
  battle: () => {
    // Walk south into the reed bed, then pace between two wild tiles.
    for (let i = 0; i < 100 && StrataGame.view().mode !== 'battle'; i++) {
      StrataGame.step({ Move: i < 3 ? 'Down' : i % 2 ? 'Right' : 'Left' });
    }
  }
};

describe('Bestiary', { skip: missing, concurrency: 4, timeout: 40000 }, () => {

for (const [scene, reach] of Object.entries(SCENES)) {
  test(`opened over the ${scene}, looked through, and closed, it changes nothing`, async () => {
    const page = await start({}, scene === 'title' ? 0 : 42);
    await page.run(reach);
    assert.equal(await page.run('StrataGame.view().mode'), scene);
    const before = await whole(page);
    await page.press('b');
    let seen = await look(page);
    assert.equal(seen.open, true);
    const facing = await page.run(() => {
      const v = StrataGame.view();
      return v.battle ? v.battle.enemy_name : v.dialogue && v.dialogue.speaker_slug ? v.dialogue.speaker : null;
    });
    assert.equal(seen.card, facing, 'the creature in front of the player comes first');
    assert.equal(seen.listed, facing ? 0 : 80);
    if (facing) await page.click('#strata-dex .dex-bar .game-btn-sm');
    // Every key the game listens for
    for (const key of ['ArrowRight', 'ArrowDown', 'Enter', 'ArrowRight', 'Escape', 'm', 'x', 'z', 'w', '1', ' ']) await page.press(key);
    assert.deepEqual(await whole(page), before);
    await page.click('#strata-dex .dex-close');
    assert.equal(await page.run(OPEN), false);
    assert.deepEqual(await whole(page), before);
    assert.equal(await page.run('!document.querySelector("#strata-dex").contains(document.activeElement)'), true, 'focus is not stranded in the closed Bestiary');
    // And the game goes on from there.
    if (scene === 'overworld') {
      await page.press('ArrowDown'); // a step back; a look to the side is no step
      assert.equal(await page.run('sent'), before.sent + 1);
      assert.equal(await page.run('StrataGame.view().turn'), JSON.parse(before.view).turn + 1);
    }
    assert.deepEqual(page.errors, []);
  });
}

test('B opens it, Esc goes from a card to the list to the game', async () => {
  const page = await start();
  await page.press('b');
  assert.deepEqual(await look(page), { open: true, listed: 80, card: null, state: '', focus: 'Mola Strata' });
  await page.press('ArrowDown'); // eight across, so the ninth
  await page.press('Enter');
  let seen = await look(page);
  assert.deepEqual([seen.card, seen.state, seen.focus], ['Nodus Gneiss', 'Not yet seen', 'All 80']);
  await page.press('ArrowRight');
  assert.equal((await look(page)).card, 'Lacuna Chert');
  await page.press('Escape');
  seen = await look(page);
  assert.deepEqual([seen.open, seen.card, seen.focus], [true, null, 'Lacuna Chert']);
  await page.press('Escape');
  assert.equal((await look(page)).open, false);
  assert.equal(await page.run('sent'), 0);
});

test('typing over the list filters it', async () => {
  const page = await start();
  await page.press('b');
  await page.type('marl');
  assert.deepEqual(await page.run(() => [
    document.querySelector('#strata-dex .dex-filter').value,
    document.querySelector('#strata-dex .dex-count').textContent
  ]), ['marl', '1 of 80']);
  await page.press('Enter');
  assert.equal((await look(page)).card, 'Cetus Marl');
});

test('it marks who has been seen and befriended, as the game has it', async () => {
  const page = await start();
  await page.run(SCENES.battle);
  await page.press('b');
  assert.equal((await look(page)).state, 'Seen');
  const [marked, met, tally] = await page.run(() => [
    [...document.querySelectorAll('#strata-dex .dex-entry')].filter(el => el.querySelector('.sr-only').textContent).map(el => el.querySelector('.piece-name').textContent),
    StrataGame.view().bestiary.filter(b => b.seen).map(b => b.name),
    document.querySelector('.dex-tally').textContent
  ]);
  assert.ok(met.length >= 2);
  assert.deepEqual(marked, met);
  assert.match(tally, new RegExp(`^Seen ${met.length}/64 · Befriended \\d+/64$`));
});

test('the pieces the game has not met can be looked up, and are never counted', async () => {
  const page = await start();
  await page.press('b');
  const strays = await page.run(() => [...document.querySelectorAll('#strata-dex .dex-entry')].slice(64).map(entry => {
    entry.click();
    const said = s => document.querySelector('#strata-dex ' + s).textContent;
    return [said('.dex-name'), said('.dex-state'), said('.dex-facts dd'), entry.querySelector('.sr-only').textContent];
  }));
  const layers = {
    'The Back Step': ['Giraffa Septaria', 'Canis Vermiculite', 'Bufo Hiddenite', 'Erinaceus Ozokerite', 'Cuculus Quartz', 'Pagurus Kaolin', 'Milvus Aerinite', 'Felis Bitumen'],
    'The Spare Room': ['Helix Coquina', 'Spheniscus Cryolite', 'Equus Wollastonite', 'Crocodilus Phonolite', 'Lepus Mirabilite', 'Cygnus Steatite', 'Anguis Electrum', 'Bradypus Pumice']
  };
  assert.deepEqual(strays, Object.entries(layers).flatMap(([layer, names]) => names.map(name => [name, 'Only in the Bestiary', layer, ''])));
  assert.match(await page.run('document.querySelector(".dex-tally").textContent'), /^Seen \d+\/64 · Befriended \d+\/64$/);
  assert.deepEqual(page.errors, []);
});

test('its cards are the Bestiary page’s cards', async () => {
  const cards = async (url, ready, list) => {
    const page = await chrome.open(url);
    await page.until(ready);
    return page.run(sel => {
      const root = document.querySelector(sel);
      if (sel === '#strata-dex') document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', bubbles: true }));
      const entries = [...document.querySelectorAll(sel === '#strata-dex' ? sel + ' .dex-entry' : '#dex-index .dex-entry')];
      return entries.map(entry => {
        entry.click();
        return [entry.innerText, ...['.dex-name', '.dex-text', '.dex-facts'].map(s => root.querySelector(s).textContent), root.querySelector('.dex-plate img').getAttribute('src')]
          .slice(1);
      });
    }, list);
  };
  const [gallery, game] = await Promise.all([
    cards('gallery.html', 'window.RastreusDex', '#dex-panel'), cards('game.html', 'window.StrataGame', '#strata-dex')
  ]);
  assert.equal(game.length, 80);
  assert.deepEqual(game, gallery);
});

test('a raised and trained companion shows its Yours row, and unowned creatures do not', async () => {
  const page = await start();
  await page.run(() => {
    const save = JSON.parse(StrataGame.save());
    const fern = RastreusPieces.findIndex(p => p.id === 'hippocampus-fern');
    save.bestiary[fern] = { seen: true, befriended: true, defeated: false };
    save.party = [{
      species_id: fern, level: 5, bond_xp: 10, hp: 40, max_hp: 40,
      mood: 'Calm', met_in: 'Cairn Study', lessons: [1, 2, 0]
    }];
    StrataGame.load(JSON.stringify(save));
  });
  await page.press('b');
  await page.click('#strata-dex li:nth-child(5) .dex-entry'); // Hippocampus Fern
  const fernCard = await page.run(() => {
    const rows = [...document.querySelectorAll('#strata-dex .dex-facts div')];
    return rows.map(r => [r.querySelector('dt').textContent, r.querySelector('dd').textContent]);
  });
  assert.equal(fernCard.length, 8);
  assert.equal(fernCard[7][0], 'Yours');
  assert.match(fernCard[7][1], /^Lv\. 5 · HP \d+ \(\+\d+\) · Attack \d+ \(\+\d+\) · Defence \d+ \(\+\d+\) · 3\/5 lessons$/);

  await page.press('ArrowRight'); // Saturnia Shale (unowned)
  const shaleRows = await page.run(() => [...document.querySelectorAll('#strata-dex .dex-facts dt')].map(dt => dt.textContent));
  assert.equal(shaleRows.length, 7);
  assert.ok(!shaleRows.includes('Yours'));
  assert.deepEqual(page.errors, []);
});

test('the chart of the five is the matrix, cell for cell, at every size and in both themes', async () => {
  await Promise.all([[1440, 900, false], [390, 844, true], [320, 568, true], [568, 320, false]].map(async ([width, height, dark]) => {
    const page = await start({ width, height, dark, scale: 2, touch: width < 1000, still: true });
    await page.press('b');
    await page.run(() => [...document.querySelectorAll('.dex-bar button')].find(b => b.textContent === 'Distinctives').click());
    const seen = await page.run(() => {
      const chart = document.querySelector('.dex-chart');
      const rows = [...chart.querySelectorAll('tbody tr')];
      const ink = el => getComputedStyle(el).backgroundColor;
      return {
        across: [...chart.querySelectorAll('thead th')].map(th => th.textContent),
        down: rows.map(r => r.querySelector('th').textContent),
        cells: rows.map(r => [...r.querySelectorAll('td')].map(td => Number(td.textContent.replace('×', '')))),
        // What is dark at a glance is what is struck hard.
        dark: rows.map(r => [...r.querySelectorAll('td')].map(td => ink(td) === getComputedStyle(document.body).color)),
        matrix: RastreusDistinctives.matrix, names: RastreusDistinctives.kinds.map(k => k.name),
        broken: [...chart.querySelectorAll('th')].filter(th => th.scrollWidth > th.clientWidth || th.offsetHeight > 50).map(th => th.textContent),
        over: document.querySelector('.dex-body').scrollWidth - document.querySelector('.dex-body').clientWidth,
        words: chart.querySelector('.dex-words').textContent
      };
    });
    assert.deepEqual(seen.across, seen.names);
    assert.deepEqual(seen.down, seen.names);
    assert.deepEqual(seen.cells, seen.matrix);
    assert.deepEqual(seen.dark, seen.matrix.map(row => row.map(x => x === 1.5)));
    assert.deepEqual([seen.broken, seen.over], [[], 0], width + 'x' + height);
    assert.ok(await page.run(() => RastreusDistinctives.kinds.every(k => document.querySelector('.dex-words').textContent.includes(k.gloss)) &&
      RastreusDistinctives.reasons.every(r => document.querySelector('.dex-words').textContent.includes(r[2]))));
    assert.deepEqual(page.errors, []);
  }));
});

test('a card opens the chart at its own distinctive, and Esc steps back to it', async () => {
  const page = await start();
  await page.press('b');
  await page.click('#strata-dex li:nth-child(5) .dex-entry');
  await page.click('#strata-dex .dex-kind');
  const its = () => [...document.querySelectorAll('.dex-chart th.is-its')].map(th => th.textContent);
  assert.deepEqual(await page.run(its), ['Silentium', 'Silentium']);
  assert.equal((await look(page)).card, null);
  await page.press('Escape');
  const seen = await look(page);
  assert.deepEqual([seen.card, seen.focus], ['Hippocampus Fern', 'Silentium, silence']);
  await page.press('Escape');
  assert.equal((await look(page)).listed, 80);
  assert.equal(await page.run('sent'), 0);
});

test('the menu’s own Bestiary page leads to it', async () => {
  const page = await start();
  await page.press('m');
  await page.press('ArrowRight');
  await page.press('ArrowRight');
  // Moving the strip cursor leaves Party open until activation.
  assert.equal(await page.run('StrataGame.view().menu_tab'), 0);
  await page.press('Enter');
  assert.equal((await look(page)).listed, 80);
  await page.press('Escape');
  assert.equal(await page.run('StrataGame.view().mode'), 'menu');
});

test('an agent opens and closes it by the same choices', async () => {
  const page = await start();
  assert.deepEqual(await page.run(() => {
    const turn = StrataGame.view().turn;
    const did = [StrataGame.choose('bestiary'), StrataGame.screen(), StrataGame.choices().map(c => c.id), StrataGame.choose('move-right')];
    return [...did, StrataGame.choose('close-bestiary'), StrataGame.screen(), StrataGame.view().turn - turn];
  }), [true, 'bestiary', ['close-bestiary'], false, true, 'overworld', 0]);
});

test('the on-screen buttons work it, from under the frame', async () => {
  const page = await start({ ...PHONE, still: true });
  const tap = button => page.run(name => {
    const el = document.querySelector(`[data-deck="${name}"]`), box = el.getBoundingClientRect();
    if (!el.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))) throw Error(name + ' is covered');
    el.click();
  }, button);
  const seen = () => page.run(() => {
    const at = document.activeElement.getBoundingClientRect(), box = document.querySelector('.dex-body').getBoundingClientRect();
    const frame = document.querySelector('#strata-canvas').getBoundingClientRect(), bar = document.querySelector('.dex-bar').getBoundingClientRect();
    return at.top >= box.top - 1 && at.bottom <= box.bottom + 1 && Math.abs(bar.top - frame.top) <= 1;
  });
  await page.press('b');
  for (const way of ['down', 'down', 'right']) {
    await tap(way);
    assert.ok(await seen(), 'what is pointed at is in the frame, and the frame has not moved');
  }
  const { focus } = await look(page);
  await tap('a');
  assert.equal((await look(page)).card, focus);
  await tap('b');
  assert.equal((await look(page)).listed, 80);
  await tap('b');
  assert.equal((await look(page)).open, false);
  assert.equal(await page.run('sent'), 0);
  assert.deepEqual(page.errors, []);
});

test('a controller walks it, and a held direction does not walk on in the game', async () => {
  const page = await start();
  await page.run(() => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
    window.pad = { index: 0, id: 'Xbox (Vendor: 045e)', connected: true, mapping: 'standard', axes: [0, 0], buttons };
    navigator.getGamepads = () => [pad];
    window.dispatchEvent(new Event('gamepadconnected'));
  });
  // What is already down when a controller is first read is not a press.
  await page.until('document.querySelector("#strata-status").textContent === "Controller connected."');
  const hold = (n, on) => page.run((i, v) => new Promise(done => {
    pad.buttons[i] = { pressed: v, value: +v };
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)));
  }), n, on);
  // pollPads is already queued. Release after one poll, before a slow
  // frame or a round trip to Node can turn a tap into a repeating hold.
  const tap = n => page.run(i => new Promise(done => {
    pad.buttons[i] = { pressed: true, value: 1 };
    requestAnimationFrame(() => {
      pad.buttons[i] = { pressed: false, value: 0 };
      requestAnimationFrame(done);
    });
  }), n);
  await tap(6); // LT: the Bestiary
  assert.equal((await look(page)).open, true);
  await tap(13);
  await tap(15);
  assert.equal((await look(page)).focus, 'Lacuna Chert');
  await tap(0);
  assert.equal((await look(page)).card, 'Lacuna Chert');
  await tap(1);
  assert.equal((await look(page)).listed, 80);
  await hold(13, true);
  await tap(1);
  assert.equal((await look(page)).open, false);
  await page.pause(600);
  assert.equal(await page.run('sent'), 0);
});

test('it works in full screen, where the rest of the page is out of reach', async () => {
  const page = await start(PHONE);
  await page.run('StrataGame.press("full-screen")');
  await page.press('b');
  await page.click('#strata-dex li:nth-child(3) .dex-entry');
  assert.equal((await look(page)).card, 'Nautilus Cairn');
  await page.press('Escape');
  await page.press('Escape');
  assert.deepEqual(await page.run(`[${OPEN}, document.querySelector('.game-cabinet').classList.contains('is-theatre')]`), [false, true]);
});

test('at every size it fits and opens by touch', async () => {
  const sizes = [[1440, 900], [1024, 768], [844, 390], [667, 375], [568, 320], [430, 932], [390, 664], [360, 740], [320, 568], [320, 480]];
  await Promise.all(sizes.map(async ([width, height]) => {
    const page = await start({ width, height, scale: 2, touch: width < 1000, still: true });
    const size = width + 'x' + height;
    await page.press('b');
    const list = await page.run(() => {
      const drawer = document.querySelector('#strata-dex');
      const box = drawer.getBoundingClientRect();
      const frame = document.querySelector('#strata-canvas').getBoundingClientRect();
      return { in: ['left', 'top', 'right', 'bottom'].every(side => Math.abs(box[side] - frame[side]) <= 1),
        over: document.documentElement.scrollWidth - innerWidth, wide: drawer.querySelector('.dex-body').scrollWidth - drawer.querySelector('.dex-body').clientWidth,
        moving: document.getAnimations().length };
    });
    assert.deepEqual(list, { in: true, over: 0, wide: 0, moving: 0 }, size);
    await page.click('#strata-dex li:nth-child(63) .dex-entry');
    const seen = await look(page);
    assert.equal(seen.card, 'Reticulum Perovskite', size);
    assert.ok(await page.run('document.querySelector("#strata-dex .dex-plate img").offsetWidth') >= 128, size);
    assert.deepEqual(page.errors, []);
  }));
});

});
