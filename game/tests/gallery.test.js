// The Bestiary page in a real browser: its index, its filter, the panel, and the full-screen viewer.
// Run: node --test game/tests/gallery.test.js
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, missing } = require('./chrome.js');

const PHONE = { width: 390, height: 844, scale: 3, touch: true };
let chrome;
before(async () => { if (!missing) chrome = await launch(); });
after(async () => { if (chrome) await chrome.close(); });

// What the page shows, read from what is on it.
function look() {
  const text = sel => document.querySelector(sel).textContent;
  const panel = document.querySelector('#dex-panel');
  const entries = [...document.querySelectorAll('.dex-entry')].filter(el => el.offsetParent);
  return {
    listed: entries.length,
    first: entries.length ? entries[0].innerText.replace(/\s+/g, ' ') : null,
    count: text('#dex-count'),
    none: !document.querySelector('#dex-none').hidden,
    open: panel.open,
    sheet: panel.matches(':modal'),
    name: text('.dex-name'),
    number: text('.dex-card .dex-no'),
    art: document.querySelector('.dex-plate img').getAttribute('src'),
    marked: [...document.querySelectorAll('.dex-entry[aria-current]')].map(el => el.parentNode.id),
    hash: location.hash,
    closer: document.querySelector('#lightbox').open,
    focus: document.activeElement.closest('li')?.id || document.activeElement.id || document.activeElement.className
  };
}
function subset(page, expected) {
  return page.run(look).then(seen => {
    const picked = Object.fromEntries(Object.keys(expected).map(key => [key, seen[key]]));
    assert.deepEqual(picked, expected);
  });
}

// Every test has pages of its own, so they can run side by side.
describe('Bestiary page', { skip: missing, concurrency: 4, timeout: 40000 }, () => {

test('the index is compact, and the first piece stands beside it', async () => {
  const page = await chrome.open('gallery.html');
  await subset(page, {
    listed: 80, first: '001 Mola Strata', count: '', open: true, sheet: false,
    name: 'Mola Strata', marked: ['mola-strata'], hash: ''
  });
  const seen = await page.run(() => {
    const whole = [...document.querySelectorAll('.dex-entry')].filter(el => el.getBoundingClientRect().bottom <= innerHeight);
    return { whole: whole.length, thumb: whole[0].querySelector('img').offsetWidth, big: document.querySelector('.dex-plate img').offsetWidth };
  });
  assert.ok(seen.whole >= 32, `${seen.whole} pieces whole on a laptop screen`);
  assert.equal(seen.thumb, 64);
  assert.equal(seen.big, 384, 'three screen pixels to one of the piece’s');
  assert.deepEqual(page.errors, []);
});

test('the filter works as it is typed, and Enter opens the first found', async () => {
  const page = await chrome.open('gallery.html');
  await page.click('#dex-filter');
  await page.type('ca');
  const some = await page.run(look);
  assert.ok(some.listed > 1 && some.listed < 80);
  assert.equal(some.count, `${some.listed} of 80`);
  await page.type('irn');
  await subset(page, { listed: 1, first: '003 Nautilus Cairn', count: '1 of 80', name: 'Mola Strata' });
  await page.press('Enter');
  await subset(page, { name: 'Nautilus Cairn', number: '003', art: 'creature-nautilus-cairn.svg', marked: ['nautilus-cairn'], hash: '#nautilus-cairn', focus: 'dex-filter' });
  await page.type('zz');
  await subset(page, { listed: 0, count: '0 of 80', none: true, name: 'Nautilus Cairn' });
  await page.run(() => {
    const filter = document.querySelector('#dex-filter');
    filter.value = '02';
    filter.dispatchEvent(new Event('input'));
  });
  await subset(page, { listed: 10, first: '020 Oniscus Basalt', none: false });
  // The panel's arrows keep to what was found.
  await page.press('ArrowDown');
  await page.press('Enter');
  await page.click('.dex-tool[aria-label="Previous piece"]');
  await subset(page, { name: 'Anulus Chondrite', hash: '#anulus-chondrite' });
});

test('the card says what the data says', async () => {
  const page = await chrome.open('gallery.html');
  const wrong = await page.run(() => {
    const said = sel => [...document.querySelectorAll(sel)].map(el => el.textContent);
    const { kinds, matrix } = RastreusDistinctives;
    return RastreusPieces.filter((piece, i) => {
      document.querySelectorAll('.dex-entry')[i].click();
      const its = kinds.findIndex(k => k.name === piece.distinctive);
      const hard = is => kinds.filter((k, j) => is(j) === 1.5).map(k => k.name).join(', ');
      const text = piece.description[0].toUpperCase() + piece.description.slice(1) + '.';
      return JSON.stringify([said('.dex-text'), said('.dex-facts dd')]) !== JSON.stringify([[text], [
        piece.layer, piece.temperament, `${piece.distinctive}, ${kinds[its].english}`,
        hard(j => matrix[its][j]), 'by ' + hard(j => matrix[j][its]), piece.skill + ', ' + piece.effect,
        `HP ${piece.hp} · Attack ${piece.attack} · Defence ${piece.defence}`
      ]]) || document.querySelector('.dex-name').textContent !== piece.name;
    }).map(piece => piece.id);
  });
  assert.deepEqual(wrong, []);
});

test('the index is worked by keyboard alone', async () => {
  const page = await chrome.open('gallery.html');
  await page.run('document.querySelector("#dex-filter").focus()');
  assert.equal(await page.run('document.querySelectorAll(".dex-entry[tabindex=\\"0\\"]").length'), 1, 'one stop for Tab');
  await page.press('Tab');
  await subset(page, { focus: 'mola-strata' });
  await page.press('ArrowDown');
  await subset(page, { focus: 'nodus-gneiss', name: 'Mola Strata' });
  await page.press('ArrowRight');
  await page.press('Enter');
  await subset(page, { focus: 'lacuna-chert', name: 'Lacuna Chert', hash: '#lacuna-chert' });
  await page.press('End');
  await subset(page, { focus: 'bradypus-pumice' });
  await page.press('ArrowDown');
  await subset(page, { focus: 'bradypus-pumice' });
  await page.press('Home');
  await page.press('ArrowUp');
  await subset(page, { focus: 'dex-filter' });
});

test('on a phone the panel is a sheet, and Esc, Back, and a tap beside it close it', async () => {
  const page = await chrome.open('gallery.html', PHONE);
  await subset(page, { open: false, listed: 80, marked: [] });
  const closers = {
    esc: () => page.press('Escape'),
    back: () => page.run('history.back()'),
    beside: async () => {
      for (const type of ['mousePressed', 'mouseReleased']) {
        await page.tell('Input.dispatchMouseEvent', { type, x: 195, y: 10, button: 'left', clickCount: 1 });
      }
    },
    button: () => page.click('.dex-close')
  };
  for (const [how, close] of Object.entries(closers)) {
    await page.click('#lophius-geode .dex-entry');
    await subset(page, { open: true, sheet: true, name: 'Lophius Geode', hash: '#lophius-geode' });
    await page.click('.dex-tool[aria-label="Next piece"]');
    await subset(page, { name: 'Hippocampus Fern', hash: '#hippocampus-fern' });
    await close();
    await page.until('!document.querySelector("#dex-panel").open && !location.hash').catch(() => assert.fail(how));
    await page.until('document.activeElement.closest("#hippocampus-fern")').catch(() => assert.fail(how + ' lost the place'));
    await page.pause(350); // until Back restores the scroll by itself again
  }
  assert.deepEqual(page.errors, []);
});

test('an address opens its piece, at any width', async () => {
  for (const size of [{}, PHONE]) {
    const page = await chrome.open('gallery.html#cetus-marl', size);
    await subset(page, { open: true, sheet: Boolean(size.touch), name: 'Cetus Marl', marked: ['cetus-marl'], hash: '#cetus-marl' });
    if (!size.touch) {
      await page.click('.roundel-link'); // the footer's link, from inside the gallery
      await page.until('document.querySelector(".dex-name").textContent === "Strata Roundel"');
      await page.run('history.back()');
      await page.until('document.querySelector(".dex-name").textContent === "Cetus Marl"');
    }
  }
});

test('the picture opens the lightbox, and leaving it returns to the panel', async () => {
  for (const size of [{}, PHONE]) {
    const page = await chrome.open('gallery.html#cetus-marl', size);
    for (const leave of [() => page.press('Escape'), () => page.run('history.back()')]) {
      await page.pause(300);
      await page.click('.dex-plate');
      await subset(page, { closer: true });
      await page.press('ArrowRight');
      const next = await page.run('document.querySelector("#lightbox-name").textContent');
      await leave();
      await page.until('!document.querySelector("#lightbox").open');
      await page.until(name => document.querySelector('.dex-name').textContent === name && location.hash === '#' + name.toLowerCase().replace(' ', '-'), next);
      await subset(page, { open: true, closer: false });
    }
    assert.deepEqual(page.errors, []);
  }
});

test('the whole set still opens as one board', async () => {
  const page = await chrome.open('gallery.html');
  await page.click('#all-pieces');
  await subset(page, { closer: true, hash: '#all' });
  await page.press('Escape');
  await page.until('!document.querySelector("#lightbox").open && !location.hash');
  await subset(page, { focus: 'all-pieces' });
});

test('the board holds all eighty, in cells of whole pixels', async () => {
  for (const size of [{}, { width: 1440, height: 900, scale: 2 }, PHONE, { width: 844, height: 390, scale: 3, touch: true }]) {
    const page = await chrome.open('gallery.html#all', { still: true, ...size });
    const board = await page.run(() => {
      const set = document.querySelector('#lightbox-set');
      const box = set.getBoundingClientRect();
      const stage = document.querySelector('#lightbox-stage').getBoundingClientRect();
      return { cell: Math.round(box.width / 8 * devicePixelRatio * 100) / 100, down: box.height / (box.width / 8), sheet: [set.width / 8, set.height / 10],
        fits: box.top >= stage.top && box.bottom <= stage.bottom && box.left >= stage.left && box.right <= stage.right };
    });
    assert.ok([32, 64].includes(board.cell) || board.cell % 128 === 0, JSON.stringify([size, board]));
    assert.ok(Math.abs(board.down - 10) < 0.01, JSON.stringify([size, board]));
    assert.equal(board.sheet[0], board.sheet[1]);
    assert.equal(board.fits, true, JSON.stringify([size, board]));
    // The last piece is under the last cell, and comes forward from it.
    await page.run(() => document.querySelector('#lightbox-stage').focus());
    await page.press('End');
    const [name, off] = await page.run(() => {
      const mark = document.querySelector('#lightbox-mark').getBoundingClientRect();
      const box = document.querySelector('#lightbox-set').getBoundingClientRect();
      return [document.querySelector('#lightbox-name').textContent, Math.max(Math.abs(mark.right - box.right), Math.abs(mark.bottom - box.bottom))];
    });
    assert.equal(name, 'Bradypus Pumice');
    assert.ok(off < 2, `the mark is ${off}px off the last cell`);
    await page.press('Enter');
    assert.equal(await page.run('document.querySelector("#lightbox-art").getAttribute("data-piece") + location.hash'), 'bradypus-pumice#bradypus-pumice');
    assert.deepEqual(page.errors, []);
  }
});

test('Mola is still made of the first sixty-four', async () => {
  const page = await chrome.open('gallery.html#bradypus-pumice', { still: true });
  await page.click('.dex-plate');
  await page.press('-');
  await page.press('-');
  const at = () => page.run(() => ['#lightbox-zoom', '#lightbox-name'].map(s => document.querySelector(s).textContent));
  assert.deepEqual(await at(), ['1/64×', 'Mola Strata']);
  await page.press('ArrowLeft');
  assert.deepEqual(await at(), ['1/64×', 'Nidus Lonsdaleite'], 'it goes round at sixty-four');
  await page.press('ArrowRight');
  await page.press('End');
  assert.deepEqual(await at(), ['1/64×', 'Nidus Lonsdaleite']);
  const lit = await page.run(() => {
    const c = document.querySelector('#lightbox-constellation');
    const d = c.getContext('2d').getImageData(0, 0, 64, 64).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) n += d[i] > 0;
    return n;
  });
  assert.equal(lit, 64);
  assert.deepEqual(page.errors, []);
});

test('the page is named Bestiary, and the full-screen viewer exits cleanly by every route', async () => {
  const page = await chrome.open('gallery.html', { width: 1440, height: 900, scale: 2 });
  assert.deepEqual(await page.run(() => ({
    title: document.title,
    h1: document.querySelector('h1').textContent,
    nav: document.querySelector('.site-nav a[aria-current="page"]').textContent,
    searchTag: document.querySelector('#dex-find').tagName,
    expand: Boolean(document.querySelector('.dex-plate .dex-expand'))
  })), { title: 'Bestiary — Russell Dillin', h1: 'Bestiary', nav: 'Bestiary', searchTag: 'SEARCH', expand: true });

  // Scroll mid-page, open a piece, verify every exit route preserves exact scroll and focus.
  await page.run(() => document.querySelector('#vesica-borax').scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.click('#vesica-borax .dex-entry');
  const y0 = await page.run(() => Math.round(scrollY));

  const exits = [
    ['close-btn', () => page.click('[data-act="close"]')],
    ['esc', () => page.press('Escape')],
    ['back', () => page.run('history.back()')],
    ['outside', async () => {
      // Pressing on the artwork and releasing outside must NOT dismiss.
      const r = await page.run(() => document.querySelector('#lightbox-art').getBoundingClientRect().toJSON());
      await page.tell('Input.dispatchMouseEvent', { type: 'mousePressed', x: r.left + r.width / 2, y: r.top + r.height / 2, button: 'left', clickCount: 1 });
      await page.tell('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 20, y: r.top + 50, button: 'left', clickCount: 1 });
      assert.equal(await page.run('document.querySelector("#lightbox").open'), true, 'drag from artwork must not dismiss');
      // Press and release in the empty stage margin closes immediately.
      await page.tell('Input.dispatchMouseEvent', { type: 'mousePressed', x: 20, y: r.top + 50, button: 'left', clickCount: 1 });
      await page.tell('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 20, y: r.top + 50, button: 'left', clickCount: 1 });
    }]
  ];

  for (const [how, leave] of exits) {
    await page.click('.dex-plate');
    const opened = await page.run(() => {
      const box = document.querySelector('#lightbox');
      const art = document.querySelector('#lightbox-art');
      const px = art.getContext('2d').getImageData(0, 0, art.width, art.height).data;
      let ink = 0;
      for (let i = 0; i < px.length; i += 4) if (px[i] < 128) ink++;
      return {
        open: box.open,
        closedBy: box.getAttribute('closedby'),
        heading: document.querySelector('#lightbox-name').tagName,
        num: document.querySelector('#lightbox-num').textContent,
        name: document.querySelector('#lightbox-name').textContent,
        focus: document.activeElement.getAttribute('data-act'),
        hasInk: ink > 0
      };
    });
    assert.deepEqual(opened, {
      open: true, closedBy: 'any', heading: 'H1',
      num: '060 / 80', name: 'Vesica Borax', focus: 'close', hasInk: true
    }, how);
    await leave();
    await page.until('!document.querySelector("#lightbox").open');
    await page.pause(150);
    const landed = await page.run(() => ({
      y: Math.round(scrollY),
      focus: document.activeElement.classList.contains('dex-plate'),
      sr: history.scrollRestoration,
      hash: location.hash
    }));
    assert.deepEqual(landed, { y: y0, focus: true, sr: 'auto', hash: '#vesica-borax' }, how);
  }

  // Stepping to an off-screen piece inside the viewer updates and reveals it on close.
  await page.click('.dex-plate');
  await page.press('Home');
  await page.click('[data-act="close"]');
  await page.until('!document.querySelector("#lightbox").open');
  await page.pause(150);
  const revealed = await page.run(() => {
    const r = document.querySelector('#mola-strata').getBoundingClientRect();
    return { name: document.querySelector('.dex-name').textContent, hash: location.hash, inView: r.top >= 0 && r.bottom <= innerHeight };
  });
  assert.deepEqual(revealed, { name: 'Mola Strata', hash: '#mola-strata', inView: true });
  assert.deepEqual(page.errors, []);
});

test('on a phone, pull-down and rapid sheet/viewer transitions never race or lose the place', async () => {
  // Rapid close sheet + immediately open another piece (must not clobber via stale popstate).
  const page = await chrome.open('gallery.html', PHONE);
  await page.click('#cetus-marl .dex-entry');
  await page.click('.dex-close');
  await page.click('#radix-peat .dex-entry');
  await page.pause(250);
  await subset(page, { open: true, sheet: true, name: 'Radix Peat', hash: '#radix-peat' });

  // Scroll down, open sheet -> lightbox -> step next -> pull down to dismiss -> close sheet.
  await page.click('.dex-close');
  await page.until('!document.querySelector("#dex-panel").open');
  await page.run(() => document.fonts.ready);
  await page.run(() => document.querySelector('#vesica-borax').scrollIntoView({ block: 'center', behavior: 'instant' }));
  const y0 = await page.run(() => Math.round(scrollY));
  await page.click('#vesica-borax .dex-entry');
  await page.click('.dex-plate');
  await page.click('[data-act="next"]');
  await page.tell('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: 300, id: 1 }] });
  await page.tell('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y: 450, id: 1 }] });
  await page.tell('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y: 620, id: 1 }] });
  await page.tell('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.until('!document.querySelector("#lightbox").open && document.querySelector(".dex-name").textContent === "Auris Troilite"');
  await subset(page, { open: true, sheet: true, closer: false, name: 'Auris Troilite', hash: '#auris-troilite' });
  await page.click('.dex-close');
  await page.until('!document.querySelector("#dex-panel").open && !location.hash');
  await page.pause(150);
  const landed = await page.run(() => {
    const r = document.querySelector('#auris-troilite').getBoundingClientRect();
    return {
      y: Math.round(scrollY),
      inView: r.top >= 0 && r.bottom <= innerHeight,
      focus: document.activeElement.closest('li')?.id,
      sr: history.scrollRestoration
    };
  });
  assert.ok(Math.abs(landed.y - y0) <= 10, `scroll drifted from ${y0} to ${landed.y}`);
  assert.deepEqual({ inView: landed.inView, focus: landed.focus, sr: landed.sr }, { inView: true, focus: 'auris-troilite', sr: 'auto' });
  assert.deepEqual(page.errors, []);
});

test('rapid open and close never leaks browser history entries', async () => {
  const page = await chrome.open('index.html', { width: 1440, height: 900, scale: 2, still: true });
  await page.click('.site-nav a[href="gallery.html"]');
  await page.until('location.pathname.endsWith("gallery.html")');
  await page.click('#cetus-marl .dex-entry');
  await page.click('.dex-plate');
  await page.press('Escape');
  await page.click('.dex-plate');
  await page.click('[data-act="close"]');
  await page.pause(200);
  assert.equal(await page.run('document.querySelector("#lightbox").open'), false);
  await page.run('history.back()');
  await page.until('location.pathname === "/" || location.pathname.endsWith("index.html")');
  assert.deepEqual(page.errors, []);
});

test('nothing overflows, and reduced motion moves nothing', async () => {
  const looks = [1440, 1000, 999, 720, 600, 390, 320].flatMap(width => [{ width }, { width, dark: true }]);
  await Promise.all(looks.map(async size => {
    const page = await chrome.open('gallery.html#reticulum-perovskite', { height: 800, scale: 2, still: true, ...size });
    const { over, clipped, moving } = await page.run(() => ({
      over: document.documentElement.scrollWidth - innerWidth,
      clipped: [...document.querySelectorAll('.dex-entry, .dex-card *')].filter(el => el.scrollWidth > el.clientWidth + 1 && el.clientWidth).map(el => el.className),
      moving: document.getAnimations().length
    }));
    assert.ok(over <= 0, `${size.width}px: ${over}px over`);
    assert.deepEqual(clipped, [], `${size.width}px`);
    assert.equal(moving, 0);
    // Also verify the open full-screen viewer at this width & theme has zero overflow and zero animations.
    await page.click('.dex-plate');
    const lb = await page.run(() => ({
      open: document.querySelector('#lightbox').open,
      over: document.querySelector('#lightbox').scrollWidth - document.querySelector('#lightbox').clientWidth,
      moving: document.getAnimations().length
    }));
    assert.deepEqual(lb, { open: true, over: 0, moving: 0 }, `${size.width}px dark=${Boolean(size.dark)}`);
    assert.deepEqual(page.errors, []);
  }));
});

});
