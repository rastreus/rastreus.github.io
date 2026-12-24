/* rastreus.com — the Bestiary: an index of eighty pieces, a panel that says what is
   known of the one you choose (both from dex.js), and, for a closer look, a full-screen
   viewer: one piece at a time, at whole-pixel scale. Every piece is drawn on the same
   128-pixel square (Mola Strata, a 64-pixel sprite, doubled) and stretched with
   image-rendering: pixelated so one source pixel always covers a whole number of device
   pixels. */
(function () {
  var Dex = window.RastreusDex;
  var pieces = window.RastreusPieces;
  var box = document.getElementById('lightbox');
  var panel = document.getElementById('dex-panel');
  var links = Array.prototype.slice.call(document.querySelectorAll('.dex-entry'));
  if (!Dex || !box || !panel || !box.showModal || !links.length) return; // links still open the SVGs

  var stage = document.getElementById('lightbox-stage');
  var art = document.getElementById('lightbox-art');
  var numEl = document.getElementById('lightbox-num');
  var nameEl = document.getElementById('lightbox-name');
  var zoomEl = document.getElementById('lightbox-zoom');
  var noteEl = document.getElementById('lightbox-note');
  var metaEl = document.getElementById('lightbox-meta');
  var descEl = document.getElementById('lightbox-desc');
  var set = document.getElementById('lightbox-set');
  var mark = document.getElementById('lightbox-mark');
  var constellationEl = document.getElementById('lightbox-constellation');
  var loupeBtn = document.getElementById('lightbox-loupe-btn');
  var loupeEl = document.getElementById('lightbox-loupe');
  var closeBtn = box.querySelector('[data-act="close"]');
  var plate = art.parentNode;
  var ctx = art.getContext('2d');

  var SIDE = 128;
  var ZOOMS = [1, 2, 3, 4, 6]; // multiples of the size that fits the stage
  var DETAIL = 2; // where a click lands: 3×
  var BOARD = -1; // one step back from 1×: the whole set, eight across
  var KIN = -2; // and one more: the set as Mola Strata
  var ACROSS = 8;
  var DOWN = Math.ceil(links.length / ACROSS);
  var KIN_SIDE = 64;
  var ALL = links.length; // the board has an address too

  var still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var wide = window.matchMedia('(min-width: 1000px)');

  var current = 0;
  var openedFrom = 0;
  var level = 0;

  function button(act) {
    return box.querySelector('[data-act="' + act + '"]');
  }

  /* ---------- Top-layer dialog helpers & cross-browser fallbacks ---------- */
  var displayTransitionSupport;
  function canTransitionDisplay() {
    if (displayTransitionSupport !== undefined) return displayTransitionSupport;
    if (!window.CSS || !CSS.supports || !CSS.supports('transition-behavior', 'allow-discrete') || !document.body) {
      return false;
    }
    var probe = document.createElement('div');
    probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
    document.body.appendChild(probe);
    getComputedStyle(probe).display;
    probe.style.display = 'none';
    displayTransitionSupport = getComputedStyle(probe).display === 'block';
    probe.remove();
    return displayTransitionSupport;
  }

  function supportsTopLayerExit() {
    return Boolean(window.CSS && CSS.supports && CSS.supports('overlay', 'auto') && canTransitionDisplay());
  }

  function closeDialog(dialog) {
    if (!dialog.open) return;
    if (supportsTopLayerExit() || still.matches) {
      dialog.close();
      return;
    }
    if (dialog.hasAttribute('data-closing')) return;
    dialog.setAttribute('data-closing', '');
    var anims = dialog.getAnimations ? dialog.getAnimations({ subtree: true }) : [];
    if (!anims.length) {
      dialog.removeAttribute('data-closing');
      dialog.close();
      return;
    }
    var done = false;
    function finish() {
      if (done) return;
      done = true;
      if (!dialog.hasAttribute('data-closing')) return;
      dialog.removeAttribute('data-closing');
      if (dialog.open) dialog.close();
    }
    Promise.allSettled(anims.map(function (a) { return a.finished; })).then(finish);
    setTimeout(finish, 400);
  }

  function outsideDialog(e, dialog) {
    var r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  }

  function wireDialog(dialog) {
    // Route native Esc / closedby / command="close" through the exit fallback where needed.
    dialog.addEventListener('cancel', function (e) {
      if (supportsTopLayerExit() || still.matches) return;
      e.preventDefault();
      closeDialog(dialog);
    });
    dialog.addEventListener('command', function (e) {
      if (e.command !== 'close' || supportsTopLayerExit() || still.matches) return;
      e.preventDefault();
      closeDialog(dialog);
    });
    // Fallback for browsers without native closedby="any" (Safari): require both press and release outside.
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      var pressedBackdrop = false;
      dialog.addEventListener('pointerdown', function (e) {
        pressedBackdrop = dialog.matches(':modal') && outsideDialog(e, dialog);
      });
      dialog.addEventListener('pointerup', function (e) {
        if (pressedBackdrop && dialog.matches(':modal') && outsideDialog(e, dialog)) closeDialog(dialog);
        pressedBackdrop = false;
      });
      dialog.addEventListener('pointercancel', function () { pressedBackdrop = false; });
    }
  }

  function wireCloseCommand(btn, dialog) {
    if (!btn) return;
    if (!('commandForElement' in HTMLButtonElement.prototype)) {
      btn.addEventListener('click', function () { closeDialog(dialog); });
    }
  }

  wireDialog(panel);
  wireDialog(box);
  wireCloseCommand(closeBtn, box);

  /* ---------- Size ---------- */
  function layout() {
    if (!box.open) return;
    var dpr = window.devicePixelRatio || 1;
    var pad = 2 * parseFloat(getComputedStyle(stage).paddingLeft) + 2; // + hairlines
    var roomX = stage.clientWidth - pad;
    var roomY = stage.clientHeight - pad;
    var room = Math.min(roomX, roomY) * dpr;
    // Device pixels per source pixel
    var fit = Math.max(1, Math.floor(room / SIDE));
    var size = level < 0 ? drawSet(roomX * dpr, roomY * dpr) / dpr : (fit * ZOOMS[level] * SIDE) / dpr;
    var tall = level === BOARD ? (size / ACROSS) * DOWN : size;
    var face = level < 0 ? set : art;
    art.hidden = level < 0;
    set.hidden = level >= 0;
    // Centred by hand: auto margins can land between device pixels and blur an edge
    var centre = function (space, span) {
      return Math.max(0, Math.floor(((space - span) / 2) * dpr) / dpr) + 'px';
    };
    face.style.width = size + 'px';
    face.style.height = tall + 'px';
    plate.style.marginLeft = centre(roomX, size);
    plate.style.marginTop = centre(roomY, tall);
    stage.classList.toggle('is-zoomed', level > 0);
    stage.classList.toggle('is-set', level < 0);
    set.setAttribute('data-view', level === KIN ? 'kin' : 'board');
    set.setAttribute('aria-label', level === KIN
      ? 'Mola Strata, drawn with the first sixty-four pieces — one piece to each pixel'
      : 'All eighty pieces, eight across and ten down');
    var scaleText = level === KIN ? '1/64×' : level < 0 ? '1/8×' : ZOOMS[level] + '×';
    var nextLabel = level > 0
      ? 'Scale ' + scaleText + ', fit piece to screen'
      : level === 0
        ? 'Scale 1×, step back to all eighty'
        : level === BOARD
          ? 'Scale 1/8×, step back to Mola Strata'
          : 'Scale 1/64×, open highlighted piece';
    zoomEl.textContent = scaleText;
    zoomEl.setAttribute('aria-label', nextLabel);
    constellationEl.hidden = level !== KIN;
    loupeBtn.hidden = level !== KIN;
    label();
    button('out').setAttribute('aria-disabled', String(level === KIN));
    button('prev').setAttribute('aria-disabled', 'false');
    button('next').setAttribute('aria-disabled', 'false');
    button('in').setAttribute('aria-disabled', String(level === ZOOMS.length - 1));
  }

  // Zoom while keeping the point under (x, y) where it is; default, the centre.
  function zoomTo(next, x, y) {
    next = Math.max(KIN, Math.min(ZOOMS.length - 1, next));
    if (next === level) return;
    if (next < 0 || level < 0) return cross(next, x, y);
    var s = stage.getBoundingClientRect();
    if (x === undefined) {
      x = s.left + s.width / 2;
      y = s.top + s.height / 2;
    }
    var a = art.getBoundingClientRect();
    var u = (x - a.left) / a.width;
    var v = (y - a.top) / a.height;
    level = next;
    layout();
    a = art.getBoundingClientRect();
    stage.scrollLeft += a.left + u * a.width - x;
    stage.scrollTop += a.top + v * a.height - y;
  }

  /* ---------- The set ----------
     Eighty pieces make ten rows of eight. Step back from any one of them and
     it takes its place in the board; choose another and it comes forward. */
  var drawn = '';

  function name(index) {
    return pieces[index].name;
  }
  function noteText(index) {
    var body = pieces[index].description;
    return body.charAt(0).toUpperCase() + body.slice(1);
  }
  function inkPercent(ink) {
    var sum = 0;
    for (var i = 0; i < ink.length; i++) sum += ink[i];
    return Math.round((sum / ink.length) * 100) + '% ink';
  }
  function updateNote() {
    var num = Dex.numberOf(current);
    if (level === BOARD) {
      metaEl.textContent = links.length + ' pieces · ' + ACROSS + ' × ' + DOWN;
    } else if (level === KIN) {
      metaEl.textContent = num + ' / ' + KIN_SIDE + ' · x ⊕ y';
    } else {
      var ink = loaded[links[current].href];
      metaEl.textContent = num + ' / ' + links.length + (ink ? ' · ' + inkPercent(ink) : '');
    }
    descEl.textContent = noteText(current);
  }
  function drawConstellation() {
    if (level !== KIN || !constellationEl) return;
    if (constellationEl.width !== KIN_SIDE || constellationEl.height !== KIN_SIDE) {
      constellationEl.width = constellationEl.height = KIN_SIDE;
    }
    var cctx = constellationEl.getContext('2d');
    var accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#7a3b1e';
    cctx.clearRect(0, 0, KIN_SIDE, KIN_SIDE);
    cctx.fillStyle = accent;
    for (var x = 0; x < KIN_SIDE; x++) {
      cctx.fillRect(x, x ^ current, 1, 1);
    }
  }
  function drawLoupe() {
    if (level !== KIN || !loupeEl || !loupeBtn) return;
    var index = current;
    loupeBtn.setAttribute('aria-label', 'Open ' + name(index));
    load(index, function (ink, img) {
      if (level !== KIN || current !== index) return;
      var lctx = loupeEl.getContext('2d');
      lctx.fillStyle = '#fff';
      lctx.fillRect(0, 0, SIDE, SIDE);
      if (ink) lctx.putImageData(stamp(lctx, ink, SIDE), 0, 0);
      else lctx.drawImage(img, 0, 0, SIDE, SIDE);
    });
  }
  function label() { // the number, the name, and in the set, the mark on the piece it names
    var num = Dex.numberOf(current) + ' / ' + (level === KIN ? KIN_SIDE : links.length);
    if (numEl && numEl.textContent !== num) numEl.textContent = num;
    if (nameEl.textContent !== name(current)) nameEl.textContent = name(current);
    mark.hidden = level !== BOARD;
    mark.style.width = 100 / ACROSS + '%';
    mark.style.height = 100 / DOWN + '%';
    mark.style.left = (current % ACROSS) * (100 / ACROSS) + '%';
    mark.style.top = Math.floor(current / ACROSS) * (100 / DOWN) + '%';
    updateNote();
    if (level === KIN) {
      drawConstellation();
      drawLoupe();
    }
  }

  // A piece on fewer pixels: each takes the ink of the area it stands for
  function reduce(ink, n) {
    var k = SIDE / n;
    var out = new Uint8Array(n * n);
    for (var y = 0; y < n; y++) {
      for (var x = 0; x < n; x++) {
        var sum = 0;
        for (var j = 0; j < k; j++) for (var i = 0; i < k; i++) sum += ink[(y * k + j) * SIDE + x * k + i];
        out[y * n + x] = sum > (k * k) / 2 || (k === 1 && sum) ? 1 : 0;
      }
    }
    return out;
  }
  function stamp(pen, ink, n) { // an n × n tile, ready to put down
    var tile = pen.createImageData(n, n);
    for (var i = 0; i < ink.length; i++) {
      tile.data[i * 4] = tile.data[i * 4 + 1] = tile.data[i * 4 + 2] = ink[i] ? 0 : 255;
      tile.data[i * 4 + 3] = 255;
    }
    return tile;
  }

  // Draws the set to fit and returns its width, both in device pixels. A cell is
  // the piece at a whole multiple, or on screens too small for that, its half or
  // quarter, so the pixels stay even.
  function drawSet(roomX, roomY) {
    if (level === KIN) return drawKin(Math.max(4, Math.floor(Math.min(roomX, roomY) / KIN_SIDE)));
    var room = Math.min(roomX / ACROSS, roomY / DOWN); // for one cell
    var cell = Math.floor(room / SIDE) * SIDE || (room >= 64 ? 64 : 32);
    var n = Math.min(cell, SIDE);
    var key = 'board' + n;
    if (drawn !== key) {
      drawn = key;
      set.width = n * ACROSS;
      set.height = n * DOWN;
      var pen = set.getContext('2d');
      pen.fillStyle = '#fff';
      pen.fillRect(0, 0, set.width, set.height);
      links.forEach(function (link, i) {
        load(i, function (ink, img) {
          if (drawn !== key) return;
          var x = (i % ACROSS) * n;
          var y = Math.floor(i / ACROSS) * n;
          if (ink) pen.putImageData(stamp(pen, reduce(ink, n), n), x, y);
          else pen.drawImage(img, x, y, n, n);
        });
      });
    }
    return cell * ACROSS;
  }

  /* Mola Strata is sixty-four pixels square, and she is made of the first sixty-four
     pieces, the cast of the game. So each pixel of her can be one of them: white on
     black where she is ink, black on white where she is paper. Column XOR row picks
     which, and that puts every one exactly once in every row and once in every column.
     It works for sixty-four and no other number near it, so the pieces after those stay
     on the board. No new art: only the set, seen from far enough away. */
  function speck(ink, n) {
    var area = [];
    for (var y = 0; y < n; y++) {
      for (var x = 0; x < n; x++) {
        var x0 = Math.floor((x * SIDE) / n);
        var x1 = Math.floor(((x + 1) * SIDE) / n);
        var y0 = Math.floor((y * SIDE) / n);
        var y1 = Math.floor(((y + 1) * SIDE) / n);
        var sum = 0;
        for (var j = y0; j < y1; j++) for (var i = x0; i < x1; i++) sum += ink[j * SIDE + i];
        area.push(sum / ((x1 - x0) * (y1 - y0)));
      }
    }
    var floor = area.slice().sort(function (a, b) { return b - a; })[Math.floor(area.length * 0.18)];
    var least = Math.min(Math.max(floor, 0.3), 0.99); // solid ink always counts
    return area.map(function (a) { return a > least ? 1 : 0; });
  }
  function drawKin(n) {
    var key = 'kin' + n;
    if (drawn !== key) {
      drawn = key;
      set.width = set.height = n * KIN_SIDE;
      var pen = set.getContext('2d');
      pen.fillStyle = '#fff';
      pen.fillRect(0, 0, set.width, set.height);
      load(0, function (mola) {
        links.slice(0, KIN_SIDE).forEach(function (link, i) {
          load(i, function (ink) {
            if (drawn !== key || !mola || !ink) return;
            var dark = speck(ink, n);
            var onPaper = stamp(pen, dark, n);
            var onInk = stamp(pen, dark.map(function (v) { return 1 - v; }), n);
            for (var x = 0; x < KIN_SIDE; x++) {
              var y = x ^ i;
              pen.putImageData(mola[y * 2 * SIDE + x * 2] ? onInk : onPaper, x * n, y * n);
            }
          });
        });
      });
    }
    return n * KIN_SIDE;
  }

  function cellAt(x, y) { // which piece of the set is under a point; -1, none
    var r = set.getBoundingClientRect();
    if (level === KIN) {
      var kx = Math.floor(((x - r.left) / r.width) * KIN_SIDE);
      var ky = Math.floor(((y - r.top) / r.height) * KIN_SIDE);
      return kx < 0 || ky < 0 || kx >= KIN_SIDE || ky >= KIN_SIDE ? -1 : kx ^ ky;
    }
    var col = Math.floor(((x - r.left) / r.width) * ACROSS);
    var row = Math.floor(((y - r.top) / r.height) * DOWN);
    var at = row * ACROSS + col;
    return col < 0 || row < 0 || col >= ACROSS || at >= links.length ? -1 : at;
  }
  function cellRect(index) {
    var r = set.getBoundingClientRect();
    var w = r.width / ACROSS;
    return { left: r.left + (index % ACROSS) * w, top: r.top + Math.floor(index / ACROSS) * w, width: w };
  }
  function choose(index) {
    current = index;
    label();
  }

  // Between the set and one piece: the piece keeps its place while the scale changes
  function cross(next, x, y) {
    var from;
    document.dispatchEvent(new Event('rastreus:piece'));
    if (next < 0 && level < 0) { // between the board and Mola: no one piece to follow
      var nearer = next > level;
      level = next;
      if (!nearer) current = 0; // Mola is who the set makes
      layout();
      if (still.matches || !plate.animate) return;
      plate.animate([
        { transform: nearer ? 'translate(25%, 25%) scale(0.5)' : 'translate(-150%, -150%) scale(4)' },
        { transform: 'none' }
      ], { duration: 360, easing: 'cubic-bezier(0.3, 0, 0.1, 1)' });
    } else if (level < 0) {
      if (x !== undefined && cellAt(x, y) >= 0) choose(cellAt(x, y));
      if (level === KIN) {
        var r = set.getBoundingClientRect();
        var w = r.width / KIN_SIDE;
        if (x === undefined) { // by key or loupe: one of this piece's own cells near the middle
          var kx = 32;
          var ky = kx ^ current;
          x = r.left + (kx + 0.5) * w;
          y = r.top + (ky + 0.5) * w;
        }
        from = { left: x - w / 2, top: y - w / 2, width: w };
      } else {
        from = cellRect(current);
      }
      show(current, 0, true);
      travel(from, art.getBoundingClientRect());
    } else {
      from = art.getBoundingClientRect();
      level = next;
      layout();
      syncHistory();
      travel(from, cellRect(current));
    }
  }
  function travel(from, to) { // `to`, a part of the plate, starts out where `from` was
    if (still.matches || !plate.animate) return;
    var p = plate.getBoundingClientRect();
    var k = from.width / to.width;
    var dx = from.left - p.left - k * (to.left - p.left);
    var dy = from.top - p.top - k * (to.top - p.top);
    plate.animate([
      { transform: 'translate(' + dx + 'px, ' + dy + 'px) scale(' + k + ')' },
      { transform: 'none' }
    ], { duration: 360, easing: 'cubic-bezier(0.3, 0, 0.1, 1)' });
  }

  /* ---------- Ink ----------
     A piece as 128 × 128 ones and zeros. One gives way to the next the way the
     tide on the home page rises: block by block, in Bayer order, from the side
     it is coming from. Nothing fades; every frame is still 1-bit. */
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  var BLOCK = 4; // source pixels to a block of the dissolve
  var SPREAD = 0.7; // depth of the dissolving edge, as a share of the piece
  var DISSOLVE_MS = 320;
  var paper = new Uint8Array(SIDE * SIDE);
  var shown = paper; // what the canvas holds now
  var loaded = {};
  var frame = 0;
  var pixels = ctx.createImageData(SIDE, SIDE);
  art.width = SIDE;
  art.height = SIDE;

  function sampleImage(img) {
    var sheet = document.createElement('canvas');
    sheet.width = SIDE;
    sheet.height = SIDE;
    var pen = sheet.getContext('2d', { willReadFrequently: true });
    pen.imageSmoothingEnabled = false;
    pen.drawImage(img, 0, 0, SIDE, SIDE);
    var data;
    try {
      data = pen.getImageData(0, 0, SIDE, SIDE).data;
    } catch (e) { // opened as a file, the canvas cannot be read: just show it
      return null;
    }
    var ink = new Uint8Array(SIDE * SIDE);
    for (var i = 0; i < ink.length; i++) ink[i] = data[i * 4] < 128 ? 1 : 0;
    return ink;
  }

  function load(index, done) {
    var link = links[(index + links.length) % links.length];
    if (loaded[link.href]) return done(loaded[link.href]);
    // Reuse an already-decoded DOM image synchronously when available so opening never flashes blank.
    var thumb = link.querySelector('img');
    if (thumb && thumb.complete && thumb.naturalWidth) {
      var immediate = sampleImage(thumb);
      if (immediate) {
        loaded[link.href] = immediate;
        return done(immediate);
      }
    }
    var img = new Image();
    img.onload = function () {
      var ink = sampleImage(img);
      if (ink) {
        loaded[link.href] = ink;
        done(ink);
      } else {
        done(null, img);
      }
    };
    img.src = link.href;
  }

  // from → to, p of the way. side: 1 arrives from the right, -1 from the left,
  // 2 from the top, 0 everywhere at once.
  function mix(from, to, p, side) {
    var now = new Uint8Array(SIDE * SIDE);
    for (var y = 0; y < SIDE; y++) {
      var by = Math.floor(y / BLOCK);
      for (var x = 0; x < SIDE; x++) {
        var bx = Math.floor(x / BLOCK);
        var far = ((side === 2 ? by : bx) * BLOCK) / (SIDE - BLOCK);
        if (side === 1) far = 1 - far;
        var t = side ? (p * (1 + SPREAD) - far) / SPREAD : p;
        var i = y * SIDE + x;
        var v = t > (BAYER[((by & 3) << 2) | (bx & 3)] + 0.5) / 16 ? to[i] : from[i];
        now[i] = v;
        pixels.data[i * 4] = pixels.data[i * 4 + 1] = pixels.data[i * 4 + 2] = v ? 0 : 255;
        pixels.data[i * 4 + 3] = 255;
      }
    }
    shown = now;
    ctx.putImageData(pixels, 0, 0);
  }

  // Runs from a to b, both between 0 (all from) and 1 (all to).
  function dissolve(from, to, side, a, b) {
    cancelAnimationFrame(frame);
    if (still.matches) return mix(from, to, b, side);
    var ms = Math.max(1, DISSOLVE_MS * Math.abs(b - a));
    var start = 0;
    var stepNo = -1;
    frame = requestAnimationFrame(function tick(now) {
      start = start || now;
      var t = Math.min(1, (now - start) / ms);
      var next = Math.floor(t * 16);
      if (next !== stepNo) mix(from, to, a + (b - a) * (next / 16), side);
      stepNo = next;
      if (t < 1) frame = requestAnimationFrame(tick);
    });
  }

  /* ---------- Pieces ---------- */
  function show(index, side, whole) {
    current = (index + links.length) % links.length;
    level = 0;
    var link = links[current];
    syncHistory();
    art.setAttribute('aria-label', name(current) + ': ' + pieces[current].description);
    art.setAttribute('data-piece', idOf(current)); // for blink.js
    remember(current);
    document.dispatchEvent(new Event('rastreus:piece'));
    layout();
    load(current, function (ink, img) {
      if (links[current] !== link) return;
      if (ink) updateNote();
      if (ink && whole) mix(ink, ink, 1, 0); // immediate on open or coming forward from the set
      else if (ink) dissolve(shown, ink, side || 0, 0, 1);
      else ctx.drawImage(img, 0, 0, SIDE, SIDE);
      // The neighbours are fetched now, so the next step never waits
      [1, -1].forEach(function (d) { load(current + d, function () {}); });
    });
  }

  function openLightbox(index) {
    box.removeAttribute('data-closing');
    card.turning(false);
    openedFrom = index === ALL ? chosen : index;
    if (!box.open) box.showModal();
    cancelAnimationFrame(frame);
    if (index === ALL) {
      level = BOARD;
      layout();
      stage.focus({ preventScroll: true });
    } else {
      show(index, 0, true);
      if (closeBtn) closeBtn.focus({ preventScroll: true });
    }
  }

  function visit(index) { // opened from the page, so Back returns to it
    boxPushed = true;
    openLightbox(index);
    syncHistory();
  }

  function remember(index) { // for dither.js: the last one visited swims by at home
    try {
      sessionStorage.setItem('rastreus:visitor', JSON.stringify({ id: idOf(index), src: pieces[index].art }));
    } catch (e) {}
  }

  /* ---------- The panel ----------
     The index and one piece's card. Where there is room the card stands beside the
     index and is always there. Where there is not, it is a sheet over the index, and
     closing it, or Back, returns to the place it was opened from. */
  var chosen = 0;
  var picked = false; // whether anyone asked for it, or it is only there to begin with
  var card = Dex.card(visit);
  var body = Dex.make('div', 'dex-body');
  var bar = Dex.make('div', 'dex-bar');
  var find = document.getElementById('dex-find');
  var dex = Dex.index({
    list: document.getElementById('dex-index'),
    filter: document.getElementById('dex-filter'),
    count: document.getElementById('dex-count'),
    none: document.getElementById('dex-none')
  }, pick);
  var closeTool = Dex.tool('close', 'Close');
  closeTool.classList.add('dex-close');
  closeTool.setAttribute('command', 'close');
  closeTool.setAttribute('commandfor', 'dex-panel');
  wireCloseCommand(closeTool, panel);
  card.name.setAttribute('aria-live', 'polite');
  bar.append(
    Dex.tool('prev', 'Previous piece', function () { leaf(-1); }),
    Dex.tool('next', 'Next piece', function () { leaf(1); }),
    closeTool
  );
  body.appendChild(card.el);
  panel.append(bar, body);
  find.hidden = false;

  function openSheet() {
    panel.removeAttribute('data-closing');
    panel.setAttribute('closedby', 'any');
    if (!panel.open) panel.showModal();
  }

  function turnTo(i) {
    chosen = i;
    picked = true;
    card.show(i);
    card.turning(true);
    dex.mark(i);
    body.scrollTop = 0;
    remember(i);
  }

  function pick(i) { // from the index
    turnTo(i);
    if (wide.matches) return syncHistory();
    sheetPushed = true;
    openSheet();
    syncHistory();
  }

  function leaf(d) {
    turnTo(dex.beside(chosen, d));
    syncHistory();
  }

  function seat() { // beside the index, or a sheet
    if (wide.matches) {
      panel.removeAttribute('closedby');
      if (panel.open) {
        panel.removeAttribute('data-closing');
        panel.close();
      }
      sheetPushed = false;
      panel.setAttribute('open', '');
      syncHistory();
    } else {
      panel.removeAttribute('open');
      if (picked && !box.open) openSheet();
    }
  }
  wide.addEventListener('change', function () {
    seat();
    card.turning(panel.open && !box.open);
  });

  panel.addEventListener('close', function () {
    panel.removeAttribute('data-closing');
    if (wide.matches) return;
    card.turning(false);
    sheetPushed = false;
    picked = false;
    dex.focus(chosen);
    syncHistory();
  });

  panel.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    leaf(e.key === 'ArrowLeft' ? -1 : 1);
  });

  /* ---------- Address & history synchronizer ----------
     Each piece has its own shareable address, and Back closes an open sheet or
     lightbox instead of leaving the Bestiary. History depth is reconciled against
     the live overlay state so rapid open/close never races with async popstate. */
  var sheetPushed = false;
  var boxPushed = false;
  var actualDepth = (history.state && history.state.depth) || 0;
  var pendingBacks = 0;

  function idOf(index) {
    return index === ALL ? 'all' : pieces[index].id;
  }

  function fromAddress() {
    var id = decodeURIComponent(location.hash.slice(1));
    for (var i = 0; i <= ALL; i++) if (idOf(i) === id) return i;
    return -1;
  }

  function wantDepth() {
    return (sheetPushed ? 1 : 0) + (boxPushed ? 1 : 0);
  }

  function targetUrl() {
    if (box.open) return '#' + idOf(level < 0 ? ALL : current);
    if (!wide.matches && panel.open) return '#' + idOf(chosen);
    if (wide.matches && picked) return '#' + idOf(chosen);
    return location.pathname + location.search;
  }

  function targetState(depth) {
    if (box.open) return { depth: depth, closer: true };
    if (depth > 0) return { depth: depth };
    return null;
  }

  function syncHistory() {
    if (pendingBacks > 0) return;
    var want = wantDepth();
    if (want > 0) history.scrollRestoration = 'manual';
    while (actualDepth < want) {
      actualDepth++;
      try {
        history.pushState(targetState(actualDepth), '', targetUrl());
      } catch (e) { break; }
    }
    if (actualDepth > want) {
      actualDepth--;
      pendingBacks++;
      history.scrollRestoration = 'manual';
      history.back();
      return;
    }
    try {
      history.replaceState(targetState(actualDepth), '', targetUrl());
    } catch (e) {} // Safari allows only so many a minute; a held arrow key can pass it
    if (actualDepth === 0) {
      requestAnimationFrame(function () {
        if (!pendingBacks && actualDepth === 0) history.scrollRestoration = 'auto';
      });
    }
  }

  window.addEventListener('popstate', function () {
    var state = history.state || {};
    actualDepth = state.depth || 0;
    if (pendingBacks > 0) {
      pendingBacks--;
      if (pendingBacks === 0) {
        syncHistory();
        requestAnimationFrame(function () {
          if (!pendingBacks) history.scrollRestoration = 'auto';
        });
      }
      return;
    }
    var at = fromAddress();
    var isCloser = at === ALL || (at >= 0 && Boolean(state.closer));
    if (isCloser) {
      if (!box.open) {
        boxPushed = actualDepth > (sheetPushed ? 1 : 0);
        openLightbox(at);
      } else if (at === ALL) {
        zoomTo(BOARD);
      } else if (at !== current || level < 0) {
        show(at);
      }
    } else if (box.open) {
      boxPushed = false;
      closeDialog(box);
    } else if (at >= 0) {
      turnTo(at);
      if (!wide.matches && !panel.open) {
        sheetPushed = actualDepth > 0;
        openSheet();
      }
    } else if (panel.open && !wide.matches) {
      sheetPushed = false;
      closeDialog(panel);
    }
  });

  var all = document.getElementById('all-pieces');
  all.hidden = false;
  all.addEventListener('click', function () { visit(ALL); });

  // Return to the piece last seen, preserving scroll position and focus.
  box.addEventListener('close', function () {
    cancelAnimationFrame(frame);
    box.removeAttribute('data-closing');
    boxPushed = false;
    if (level < 0) {
      card.turning(panel.open);
      if (panel.open && !wide.matches) card.plate.focus({ preventScroll: true });
      else all.focus({ preventScroll: true });
    } else {
      var stepped = current !== openedFrom;
      turnTo(current);
      if (panel.open) {
        if (wide.matches && stepped) dex.reveal(current);
        card.plate.focus({ preventScroll: true });
      } else {
        card.turning(false);
        dex.focus(current);
      }
    }
    syncHistory();
  });

  /* ---------- Controls ---------- */
  function step(d) {
    var n = level === KIN ? KIN_SIDE : links.length;
    if (level < 0) choose((current + d + n) % n);
    else show(current + d, d);
  }
  var actions = {
    note: function () {
      noteEl.hidden = !noteEl.hidden;
      button('note').setAttribute('aria-expanded', String(!noteEl.hidden));
      updateNote();
      layout();
    },
    scale: function () {
      if (level > 0) zoomTo(0);
      else if (level === 0) zoomTo(BOARD);
      else if (level === BOARD) zoomTo(KIN);
      else zoomTo(0);
    },
    prev: function () { step(-1); },
    next: function () { step(1); },
    out: function () { zoomTo(level - 1); },
    in: function () { zoomTo(level + 1); }
  };
  Object.keys(actions).forEach(function (act) {
    var btn = button(act);
    if (!btn) return;
    btn.addEventListener('click', function (e) {
      if (btn.getAttribute('aria-disabled') === 'true') {
        e.preventDefault();
        return;
      }
      actions[act]();
    });
  });

  /* ---------- Keyboard (Esc is the dialog's own) ---------- */
  box.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var pan = Math.round(stage.clientHeight / 6);
    var dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    var dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    if (dx || dy) {
      if (level > 0) {
        stage.scrollBy(dx * pan, dy * pan);
      } else if (dx || level < 0) {
        step(dx + dy * ACROSS);
        if (level < 0 && document.activeElement !== stage) stage.focus({ preventScroll: true });
      }
    } else if (level < 0 && e.target === stage && (e.key === 'Enter' || e.key === ' ')) {
      zoomTo(level + 1);
    } else if (e.key === '+' || e.key === '=') {
      actions.in();
    } else if (e.key === '-' || e.key === '_') {
      actions.out();
    } else if (e.key === '0') {
      zoomTo(0);
    } else if (e.key === 'i' || e.key === 'I') {
      actions.note();
    } else if (e.key === 'b' || e.key === 'B') {
      zoomTo(level === BOARD ? 0 : BOARD);
    } else if (e.key === 'Home') {
      if (level >= 0) show(0, -1);
      else {
        choose(0);
        if (document.activeElement !== stage) stage.focus({ preventScroll: true });
      }
    } else if (e.key === 'End') {
      if (level >= 0) show(links.length - 1, 1);
      else {
        choose((level === KIN ? KIN_SIDE : links.length) - 1);
        if (document.activeElement !== stage) stage.focus({ preventScroll: true });
      }
    } else {
      return;
    }
    e.preventDefault();
  });

  /* ---------- Pointer ---------- */
  // Touch pans by native scrolling when zoomed; a mouse or pen drags.
  // Clicking the empty margin outside the artwork light-dismisses only when both
  // press and release land outside. In the set, touching or moving scrubs live.
  var drag = null;
  var dragged = false;
  var scrub = null;
  var pressedOutside = false;
  var gestureMoved = false;

  function isOnArtwork(x, y) {
    var a = (level < 0 ? set : art).getBoundingClientRect();
    return x >= a.left && x <= a.right && y >= a.top && y <= a.bottom;
  }

  stage.addEventListener('pointerdown', function (e) {
    dragged = false;
    gestureMoved = false;
    pressedOutside = (e.pointerType === 'touch' || e.button === 0) && !isOnArtwork(e.clientX, e.clientY);
    if (level < 0) {
      var hit = cellAt(e.clientX, e.clientY);
      if (hit >= 0) choose(hit);
      if (e.pointerType === 'touch' && !pressedOutside) {
        scrub = { x: e.clientX, y: e.clientY };
        stage.setPointerCapture(e.pointerId);
      }
      return;
    }
    if (e.pointerType === 'touch' || e.button !== 0 || level <= 0 || pressedOutside) return;
    drag = { x: e.clientX, y: e.clientY, left: stage.scrollLeft, top: stage.scrollTop };
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', function (e) {
    if (level < 0) { // in the set, whatever the pointer or finger is over says its name
      if (scrub && Math.hypot(e.clientX - scrub.x, e.clientY - scrub.y) > 10) dragged = true;
      var over = cellAt(e.clientX, e.clientY);
      if (over >= 0 && over !== current) choose(over);
      return;
    }
    if (!drag) return;
    var dx = e.clientX - drag.x;
    var dy = e.clientY - drag.y;
    if (!dragged && Math.abs(dx) + Math.abs(dy) < 5) return;
    dragged = true;
    stage.classList.add('is-panning');
    stage.scrollLeft = drag.left - dx;
    stage.scrollTop = drag.top - dy;
  });
  function endDrag() {
    drag = null;
    scrub = null;
    stage.classList.remove('is-panning');
  }
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);

  loupeBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    zoomTo(0);
  });
  document.addEventListener('rastreus:themechange', function () {
    if (level === KIN) drawConstellation();
  });

  // On the piece: into detail, or back out. Beside it (press + release outside): close.
  stage.addEventListener('click', function (e) {
    if (dragged || gestureMoved) {
      dragged = false;
      gestureMoved = false;
      return;
    }
    var inside = isOnArtwork(e.clientX, e.clientY);
    if (!inside && pressedOutside) closeDialog(box);
    else if (inside && !pressedOutside) {
      if (level < 0) zoomTo(0, e.clientX, e.clientY);
      else zoomTo(level > 0 ? 0 : DETAIL, e.clientX, e.clientY);
    }
  });

  /* ---------- Touch ----------
     At 1× a finger works the dissolve itself: drag sideways and the neighbour
     comes in under it, block by block, or goes back if you change your mind.
     Pull down and the piece dissolves away; let go and the viewer closes. Two
     fingers zoom at any size. A zoomed piece pans by native scrolling. */
  var touch = null;
  function apart(t) {
    return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  }
  function letGo() { // put a half-turned piece back
    if (touch && touch.from && touch.to) dissolve(touch.from, touch.to, touch.side, touch.p, 0);
    touch = null;
  }

  stage.addEventListener('touchstart', function (e) {
    letGo();
    if (e.touches.length === 2) {
      e.preventDefault();
      gestureMoved = true;
      touch = { apart: apart(e.touches), range: limits() };
    } else if (e.touches.length === 1 && level <= 0) {
      touch = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        at: e.timeStamp,
        from: level === 0 ? loaded[links[current].href] : null
      };
    }
  }, { passive: false });

  stage.addEventListener('touchmove', function (e) {
    if (!touch) return;
    if (touch.apart) {
      if (e.touches.length !== 2) return;
      e.preventDefault();
      var ratio = apart(e.touches) / touch.apart;
      if (ratio > 0.74 && ratio < 1.35) return;
      touch.apart = apart(e.touches);
      pinchBy(ratio > 1 ? 1 : -1, touch.range,
        (e.touches[0].clientX + e.touches[1].clientX) / 2,
        (e.touches[0].clientY + e.touches[1].clientY) / 2);
      return;
    }
    var dx = e.touches[0].clientX - touch.x;
    var dy = e.touches[0].clientY - touch.y;
    if (!touch.axis) {
      if (Math.hypot(dx, dy) < 8) return;
      gestureMoved = true;
      touch.axis = level === 0 && Math.abs(dx) > Math.abs(dy) ? 'x' : dy > 0 ? 'down' : 'none';
      cancelAnimationFrame(frame);
    }
    if (touch.axis === 'none') return;
    if (touch.axis === 'x') {
      touch.side = dx < 0 ? 1 : -1;
      touch.to = loaded[links[(current + touch.side + links.length) % links.length].href];
      touch.p = Math.min(1, Math.abs(dx) / (stage.clientWidth * 0.75));
      touch.far = Math.abs(dx);
    } else {
      touch.side = 2;
      touch.to = paper;
      touch.far = dy;
      touch.p = Math.max(0, Math.min(1, dy / (stage.clientHeight * 0.55)));
    }
    if (touch.from && touch.to) mix(touch.from, touch.to, touch.p, touch.side);
  }, { passive: false });

  stage.addEventListener('touchend', function (e) {
    if (!touch || touch.apart || !touch.axis || touch.axis === 'none') {
      if (!e.touches.length) touch = null;
      return;
    }
    var t = touch;
    var flick = t.far > 24 && t.far / Math.max(1, e.timeStamp - t.at) > 0.25; // px per ms
    if (t.p < 0.32 && !flick) return letGo();
    touch = null;
    if (t.side === 2) return closeDialog(box);
    show(current + t.side, t.side);
    if (t.from && t.to) dissolve(t.from, t.to, t.side, t.p, 1); // carry on from under the finger
  });
  stage.addEventListener('touchcancel', letGo);

  // One pinch stops at the whole piece; stepping back from it, or from the board
  // to a zoomed piece, takes another. From 1× or the set, it moves one step out.
  function limits() {
    return { least: level > 0 ? 0 : level - 1, most: level < 0 ? 0 : ZOOMS.length - 1 };
  }
  function pinchBy(d, range, x, y) {
    if (level + d >= range.least && level + d <= range.most) zoomTo(level + d, x, y);
  }

  // Trackpad pinch and Ctrl + wheel zoom the piece, not the page.
  var pinch = 0;
  var pinched = 0; // when the last of it came in; a pause starts a new pinch
  var range = null;
  stage.addEventListener('wheel', function (e) {
    if (!e.ctrlKey) return;
    e.preventDefault();
    if (e.timeStamp - pinched > 250) {
      range = limits();
      pinch = 0;
    }
    pinched = e.timeStamp;
    pinch += e.deltaY;
    if (Math.abs(pinch) < 40) return;
    pinchBy(pinch < 0 ? 1 : -1, range, e.clientX, e.clientY);
    pinch = 0;
  }, { passive: false });

  window.addEventListener('resize', layout);

  /* ---------- Beginning ---------- */
  var first = fromAddress();
  if (first >= 0 && first < ALL) turnTo(first);
  else {
    card.show(chosen);
    card.turning(wide.matches);
  }
  if (!picked && wide.matches) dex.mark(chosen);
  seat();
  if (first === ALL) openLightbox(ALL);
})();
