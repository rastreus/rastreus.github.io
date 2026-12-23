/* rastreus.com — the gallery: an index of eighty pieces, a panel that says what is
   known of the one you choose (both from dex.js), and, for a closer look, a lightbox:
   one piece at a time, at whole-pixel scale. In the lightbox every piece is drawn on the same 128-pixel square (Mola Strata, a 64-pixel
   sprite, doubled) and the canvas is stretched with image-rendering: pixelated,
   always so that one source pixel covers a whole number of device pixels. */
(function () {
  var Dex = window.RastreusDex;
  var pieces = window.RastreusPieces;
  var box = document.getElementById('lightbox');
  var links = Array.prototype.slice.call(document.querySelectorAll('.dex-entry'));
  if (!Dex || !box || !box.showModal || !links.length) return; // links still open the SVGs

  var stage = document.getElementById('lightbox-stage');
  var art = document.getElementById('lightbox-art');
  var nameEl = document.getElementById('lightbox-name');
  var zoomEl = document.getElementById('lightbox-zoom');
  var noteEl = document.getElementById('lightbox-note');
  var metaEl = document.getElementById('lightbox-meta');
  var descEl = document.getElementById('lightbox-desc');
  var ctx = art.getContext('2d');
  var SIDE = 128;
  var ZOOMS = [1, 2, 3, 4, 6]; // multiples of the size that fits the stage
  var DETAIL = 2; // where a click lands: 3×
  var BOARD = -1; // one step back from 1×: the whole set, eight across
  var KIN = -2; // and one more: the set as Mola Strata
  var ACROSS = 8;
  var DOWN = Math.ceil(links.length / ACROSS);
  var set = document.getElementById('lightbox-set');
  var mark = document.getElementById('lightbox-mark');
  var constellationEl = document.getElementById('lightbox-constellation');
  var loupeBtn = document.getElementById('lightbox-loupe-btn');
  var loupeEl = document.getElementById('lightbox-loupe');
  var plate = art.parentNode;
  var current = 0;
  var level = 0;

  function button(act) {
    return box.querySelector('[data-act="' + act + '"]');
  }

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
    var centre = function (room, size) {
      return Math.max(0, Math.floor(((room - size) / 2) * dpr) / dpr) + 'px';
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
  function label() { // the name, and in the set, the mark on the piece it names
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
  function stamp(ctx, ink, n) { // an n × n tile, ready to put down
    var tile = ctx.createImageData(n, n);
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
  var KIN_SIDE = 64;

  // As `reduce`, for any n, keeping only the heaviest ink, so that all sixty-four
  // weigh about the same and the figure they make stays even.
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
      address();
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
  var still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var paper = new Uint8Array(SIDE * SIDE);
  var shown = paper; // what the canvas holds now
  var loaded = {};
  var frame = 0;
  var pixels = ctx.createImageData(SIDE, SIDE);
  art.width = SIDE;
  art.height = SIDE;

  function load(index, done) {
    var link = links[(index + links.length) % links.length];
    if (loaded[link.href]) return done(loaded[link.href]);
    var img = new Image();
    img.onload = function () {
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
        return done(null, img);
      }
      var ink = new Uint8Array(SIDE * SIDE);
      for (var i = 0; i < ink.length; i++) ink[i] = data[i * 4] < 128 ? 1 : 0;
      loaded[link.href] = ink;
      done(ink);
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
    var step = -1;
    frame = requestAnimationFrame(function tick(now) {
      start = start || now;
      var t = Math.min(1, (now - start) / ms);
      var next = Math.floor(t * 16);
      if (next !== step) mix(from, to, a + (b - a) * (next / 16), side);
      step = next;
      if (t < 1) frame = requestAnimationFrame(tick);
    });
  }

  /* ---------- Pieces ---------- */
  function show(index, side, whole) {
    current = (index + links.length) % links.length;
    level = 0;
    var link = links[current];
    address();
    art.setAttribute('aria-label', name(current) + ': ' + pieces[current].description);
    art.setAttribute('data-piece', idOf(current)); // for blink.js
    remember(current);
    document.dispatchEvent(new Event('rastreus:piece'));
    layout();
    load(current, function (ink, img) {
      if (links[current] !== link) return;
      if (ink) updateNote();
      if (ink && whole) mix(ink, ink, 1, 0); // coming forward from the set
      else if (ink) dissolve(shown, ink, side || 0, 0, 1);
      else ctx.drawImage(img, 0, 0, SIDE, SIDE);
      // The neighbours are fetched now, so the next step never waits
      [1, -1].forEach(function (d) { load(current + d, function () {}); });
    });
  }

  function open(index) {
    card.turning(false);
    box.showModal();
    cancelAnimationFrame(frame);
    if (index === ALL) {
      level = BOARD;
      layout();
    } else {
      mix(paper, paper, 1, 0); // each visit starts from blank paper
      show(index);
    }
    stage.focus();
  }
  function visit(index) { // opened from the page, so Back should return to it
    history.scrollRestoration = 'manual'; // on closing, the last piece seen decides
    history.pushState({ closer: true }, '', '#' + idOf(index));
    entered = true;
    open(index);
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
  var panel = document.getElementById('dex-panel');
  var wide = window.matchMedia('(min-width: 1000px)');
  var chosen = 0;
  var picked = false; // whether anyone asked for it, or it is only there to begin with
  var sheetEntered = false; // whether opening the sheet added the entry that Back removes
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
  var closeTool = Dex.tool('close', 'Close', function () { panel.close(); });
  closeTool.classList.add('dex-close');
  card.name.setAttribute('aria-live', 'polite');
  bar.append(
    Dex.tool('prev', 'Previous piece', function () { leaf(-1); }),
    Dex.tool('next', 'Next piece', function () { leaf(1); }),
    closeTool
  );
  body.appendChild(card.el);
  panel.append(bar, body);
  find.hidden = false;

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
    if (wide.matches) return settle();
    history.scrollRestoration = 'manual';
    history.pushState(null, '', '#' + idOf(i));
    sheetEntered = true;
    panel.showModal();
  }
  function leaf(d) {
    turnTo(dex.beside(chosen, d));
    settle();
  }
  function settle() { // the address of what the panel shows, or of the gallery alone
    var named = wide.matches ? picked : panel.open;
    try {
      history.replaceState(null, '', named ? '#' + idOf(chosen) : location.pathname + location.search);
    } catch (e) {}
  }
  function restoreScrolling() {
    // A reload or a return from another page should land where it was left
    setTimeout(function () { history.scrollRestoration = 'auto'; }, 300);
  }
  function seat() { // beside the index, or a sheet
    if (wide.matches) {
      if (panel.open) panel.close();
      sheetEntered = false;
      panel.setAttribute('open', '');
    } else {
      panel.removeAttribute('open');
      if (picked && !box.open) panel.showModal();
    }
  }
  wide.addEventListener('change', function () {
    seat();
    card.turning(panel.open && !box.open);
  });

  panel.addEventListener('close', function () {
    if (wide.matches) return;
    card.turning(false);
    dex.focus(chosen);
    if (sheetEntered) history.back();
    else settle();
    sheetEntered = false;
    picked = false;
    restoreScrolling();
  });
  panel.addEventListener('click', function (e) { // beside the sheet
    if (e.target === panel && !wide.matches) panel.close();
  });
  panel.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    leaf(e.key === 'ArrowLeft' ? -1 : 1);
  });

  /* ---------- Address ----------
     A piece is a place: it has its own address to share, and the Back button or
     gesture closes what lies over the index instead of leaving the gallery. The
     lightbox has the piece's address too, and marks its history entry as `closer`. */
  var entered = false; // whether opening the lightbox added the entry that Back removes
  var returning = false; // on the way back from it
  var ALL = links.length; // the board has an address too

  function idOf(index) {
    return index === ALL ? 'all' : pieces[index].id;
  }
  function address() {
    try {
      history.replaceState(history.state, '', '#' + idOf(level < 0 ? ALL : current));
    } catch (e) {} // Safari allows only so many a minute; a held arrow key can pass it
  }
  function fromAddress() {
    var id = decodeURIComponent(location.hash.slice(1));
    for (var i = 0; i <= ALL; i++) if (idOf(i) === id) return i;
    return -1;
  }
  window.addEventListener('popstate', function () {
    var at = fromAddress();
    var closer = at === ALL || (at >= 0 && Boolean(history.state && history.state.closer));
    if (returning) {
      returning = false;
      settle();
    } else if (closer) {
      if (!box.open) {
        entered = true;
        open(at);
      } else if (at === ALL) zoomTo(BOARD);
      else if (at !== current || level < 0) show(at);
    } else {
      if (box.open) {
        entered = false;
        box.close();
      }
      if (at >= 0) {
        turnTo(at);
        if (!panel.open) {
          sheetEntered = true;
          panel.showModal();
        }
      } else if (panel.open && !wide.matches) {
        sheetEntered = false;
        panel.close();
      }
    }
  });

  var all = document.getElementById('all-pieces');
  all.hidden = false;
  all.addEventListener('click', function () { visit(ALL); });

  // Return to the piece last seen, which may not be the one that was opened.
  box.addEventListener('close', function () {
    if (level < 0) {
      card.turning(panel.open);
      if (panel.open && !wide.matches) card.plate.focus();
      else all.focus();
    } else {
      turnTo(current);
      if (panel.open) card.plate.focus();
      else {
        card.turning(false);
        dex.focus(current);
      }
    }
    if (entered) {
      returning = true;
      history.back();
    } else settle();
    entered = false;
    restoreScrolling();
  });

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
    in: function () { zoomTo(level + 1); },
    close: function () { box.close(); }
  };
  Object.keys(actions).forEach(function (act) {
    button(act).addEventListener('click', actions[act]);
  });

  /* ---------- Keyboard (Esc is the dialog's own) ---------- */
  box.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var pan = Math.round(stage.clientHeight / 6);
    var dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    var dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    if (dx || dy) {
      if (level > 0) stage.scrollBy(dx * pan, dy * pan);
      else if (dx || level < 0) step(dx + dy * ACROSS);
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
      else choose(0);
    } else if (e.key === 'End') {
      if (level >= 0) show(links.length - 1, 1);
      else choose((level === KIN ? KIN_SIDE : links.length) - 1);
    } else {
      return;
    }
    e.preventDefault();
  });

  /* ---------- Pointer ---------- */
  // Touch pans by native scrolling; a mouse or pen drags.
  // In the set (1/8× and 1/64×), touching or dragging scrubs the highlight live.
  var drag = null;
  var dragged = false;
  var scrub = null;
  stage.addEventListener('pointerdown', function (e) {
    dragged = false;
    if (level < 0) {
      var hit = cellAt(e.clientX, e.clientY);
      if (hit >= 0) choose(hit);
      if (e.pointerType === 'touch') {
        scrub = { x: e.clientX, y: e.clientY };
        stage.setPointerCapture(e.pointerId);
      }
      return;
    }
    if (e.pointerType === 'touch' || e.button !== 0 || level <= 0) return;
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

  // On the piece: into the detail, or back out. Beside it: close.
  stage.addEventListener('click', function (e) {
    if (dragged) return;
    var a = (level < 0 ? set : art).getBoundingClientRect();
    var inside = e.clientX >= a.left && e.clientX <= a.right &&
      e.clientY >= a.top && e.clientY <= a.bottom;
    if (!inside) box.close();
    else if (level < 0) zoomTo(0, e.clientX, e.clientY);
    else zoomTo(level > 0 ? 0 : DETAIL, e.clientX, e.clientY);
  });

  /* ---------- Touch ----------
     At 1× a finger works the dissolve itself: drag sideways and the neighbour
     comes in under it, block by block, or goes back if you change your mind.
     Pull down and the piece dissolves away; let go and the lightbox closes. Two
     fingers zoom at any size. A zoomed piece pans by native scrolling. */
  var touch = null;
  function apart(t) {
    return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  }
  function letGo() { // put a half-turned piece back
    if (touch && touch.to) dissolve(touch.from, touch.to, touch.side, touch.p, 0);
    touch = null;
  }

  stage.addEventListener('touchstart', function (e) {
    letGo();
    if (e.touches.length === 2) {
      e.preventDefault();
      touch = { apart: apart(e.touches), range: limits() };
    } else if (e.touches.length === 1 && level === 0) {
      touch = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        at: e.timeStamp,
        from: loaded[links[current].href]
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
      touch.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : dy > 0 ? 'down' : 'none';
      cancelAnimationFrame(frame);
    }
    if (!touch.from || touch.axis === 'none') return;
    if (touch.axis === 'x') {
      touch.side = dx < 0 ? 1 : -1;
      touch.to = loaded[links[(current + touch.side + links.length) % links.length].href];
      touch.p = Math.min(1, Math.abs(dx) / (stage.clientWidth * 0.75));
      touch.far = Math.abs(dx);
    } else {
      touch.side = 2;
      touch.to = paper;
      touch.far = dy;
      touch.p = Math.max(0, Math.min(1, dy / (stage.clientHeight * 0.6)));
    }
    if (touch.to) mix(touch.from, touch.to, touch.p, touch.side);
  }, { passive: false });

  stage.addEventListener('touchend', function (e) {
    if (!touch || touch.apart || !touch.to) {
      if (!e.touches.length) touch = null;
      return;
    }
    var t = touch;
    var flick = t.far > 24 && t.far / (e.timeStamp - t.at) > 0.25; // px per ms
    if (t.p < 0.32 && !flick) return letGo();
    touch = null;
    if (t.side === 2) return box.close();
    show(current + t.side, t.side);
    dissolve(t.from, t.to, t.side, t.p, 1); // carry on from under the finger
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
  if (first === ALL) open(ALL);
})();
