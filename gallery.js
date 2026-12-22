/* rastreus.com — gallery lightbox: one piece at a time, at whole-pixel scale.
   Every piece is drawn on the same 128-pixel square (Mola Strata, a 64-pixel
   sprite, doubled) and the canvas is stretched with image-rendering: pixelated,
   always so that one source pixel covers a whole number of device pixels. */
(function () {
  var box = document.getElementById('lightbox');
  var links = Array.prototype.slice.call(document.querySelectorAll('.piece-frame'));
  if (!box || !box.showModal || !links.length) return; // links still open the SVGs

  var stage = document.getElementById('lightbox-stage');
  var art = document.getElementById('lightbox-art');
  var nameEl = document.getElementById('lightbox-name');
  var zoomEl = document.getElementById('lightbox-zoom');
  var ctx = art.getContext('2d');
  var SIDE = 128;
  var ZOOMS = [1, 2, 3, 4, 6]; // multiples of the size that fits the stage
  var DETAIL = 2; // where a click lands: 3×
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
    // Device pixels per source pixel
    var fit = Math.max(1, Math.floor((Math.min(roomX, roomY) * dpr) / SIDE));
    var size = (fit * ZOOMS[level] * SIDE) / dpr;
    // Centred by hand: auto margins can land between device pixels and blur an edge
    var centre = function (room) {
      return Math.max(0, Math.floor(((room - size) / 2) * dpr) / dpr) + 'px';
    };
    art.style.width = size + 'px';
    art.style.height = size + 'px';
    art.parentNode.style.marginLeft = centre(roomX);
    art.parentNode.style.marginTop = centre(roomY);
    stage.classList.toggle('is-zoomed', level > 0);
    zoomEl.textContent = ZOOMS[level] + '×';
    button('out').setAttribute('aria-disabled', String(level === 0));
    button('in').setAttribute('aria-disabled', String(level === ZOOMS.length - 1));
  }

  // Zoom while keeping the point under (x, y) where it is; default, the centre.
  function zoomTo(next, x, y) {
    next = Math.max(0, Math.min(ZOOMS.length - 1, next));
    if (next === level) return;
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
  // 0 everywhere at once.
  function mix(from, to, p, side) {
    var now = new Uint8Array(SIDE * SIDE);
    for (var y = 0; y < SIDE; y++) {
      var by = Math.floor(y / BLOCK);
      for (var x = 0; x < SIDE; x++) {
        var bx = Math.floor(x / BLOCK);
        var far = (bx * BLOCK) / (SIDE - BLOCK);
        if (side > 0) far = 1 - far;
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

  function dissolve(to, side) {
    cancelAnimationFrame(frame);
    if (still.matches) return mix(to, to, 1, 0);
    var from = shown;
    var start = 0;
    var step = -1;
    frame = requestAnimationFrame(function tick(now) {
      start = start || now;
      var p = Math.min(1, (now - start) / DISSOLVE_MS);
      var next = Math.floor(p * 16);
      if (next !== step) mix(from, to, next / 16, side);
      step = next;
      if (p < 1) frame = requestAnimationFrame(tick);
    });
  }

  /* ---------- Pieces ---------- */
  function show(index, side) {
    current = (index + links.length) % links.length;
    level = 0;
    var link = links[current];
    nameEl.textContent = link.parentNode.querySelector('.piece-name').textContent;
    art.setAttribute('aria-label', link.querySelector('img').alt);
    layout();
    load(current, function (ink, img) {
      if (links[current] !== link) return;
      if (ink) dissolve(ink, side || 0);
      else ctx.drawImage(img, 0, 0, SIDE, SIDE);
      // The neighbours are fetched now, so the next step never waits
      [1, -1].forEach(function (d) { load(current + d, function () {}); });
    });
  }

  links.forEach(function (link, i) {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // new tab, download
      e.preventDefault();
      box.showModal();
      cancelAnimationFrame(frame);
      mix(paper, paper, 1, 0); // each visit starts from blank paper
      show(i);
      stage.focus();
    });
  });

  // Return to the piece last seen, which may not be the one that was opened.
  box.addEventListener('close', function () {
    links[current].focus();
  });

  var actions = {
    prev: function () { show(current - 1, -1); },
    next: function () { show(current + 1, 1); },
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
    var step = Math.round(stage.clientHeight / 6);
    var dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    var dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    if (dx || dy) {
      if (level > 0) stage.scrollBy(dx * step, dy * step);
      else if (dx) show(current + dx, dx);
    } else if (e.key === '+' || e.key === '=') {
      actions.in();
    } else if (e.key === '-' || e.key === '_') {
      actions.out();
    } else if (e.key === '0') {
      zoomTo(0);
    } else {
      return;
    }
    e.preventDefault();
  });

  /* ---------- Pointer ---------- */
  // Touch pans by native scrolling; a mouse or pen drags.
  var drag = null;
  var dragged = false;
  stage.addEventListener('pointerdown', function (e) {
    dragged = false;
    if (e.pointerType === 'touch' || e.button !== 0 || level === 0) return;
    drag = { x: e.clientX, y: e.clientY, left: stage.scrollLeft, top: stage.scrollTop };
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', function (e) {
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
    stage.classList.remove('is-panning');
  }
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);

  // On the piece: into the detail, or back out. Beside it: close.
  stage.addEventListener('click', function (e) {
    if (dragged) return;
    var a = art.getBoundingClientRect();
    var inside = e.clientX >= a.left && e.clientX <= a.right &&
      e.clientY >= a.top && e.clientY <= a.bottom;
    if (!inside) box.close();
    else zoomTo(level > 0 ? 0 : DETAIL, e.clientX, e.clientY);
  });

  // Trackpad pinch and Ctrl + wheel zoom the piece, not the page.
  var pinch = 0;
  stage.addEventListener('wheel', function (e) {
    if (!e.ctrlKey) return;
    e.preventDefault();
    pinch += e.deltaY;
    if (Math.abs(pinch) < 40) return;
    zoomTo(level + (pinch < 0 ? 1 : -1), e.clientX, e.clientY);
    pinch = 0;
  }, { passive: false });

  window.addEventListener('resize', layout);
})();
