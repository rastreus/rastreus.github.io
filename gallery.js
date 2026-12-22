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
  function show(index, side) {
    current = (index + links.length) % links.length;
    level = 0;
    var link = links[current];
    address();
    nameEl.textContent = link.parentNode.querySelector('.piece-name').textContent;
    art.setAttribute('aria-label', link.querySelector('img').alt);
    layout();
    load(current, function (ink, img) {
      if (links[current] !== link) return;
      if (ink) dissolve(shown, ink, side || 0, 0, 1);
      else ctx.drawImage(img, 0, 0, SIDE, SIDE);
      // The neighbours are fetched now, so the next step never waits
      [1, -1].forEach(function (d) { load(current + d, function () {}); });
    });
  }

  function open(index) {
    box.showModal();
    cancelAnimationFrame(frame);
    mix(paper, paper, 1, 0); // each visit starts from blank paper
    show(index);
    stage.focus();
  }

  /* ---------- Address ----------
     An open piece is a place: it has its own address to share, and the Back
     button or gesture closes it instead of leaving the gallery. */
  var entered = false; // whether opening added the history entry that Back removes

  function idOf(index) {
    return links[index].closest('li').id;
  }
  function address() {
    try {
      history.replaceState(null, '', '#' + idOf(current));
    } catch (e) {} // Safari allows only so many a minute; a held arrow key can pass it
  }
  function fromAddress() {
    var id = decodeURIComponent(location.hash.slice(1));
    for (var i = 0; i < links.length; i++) if (idOf(i) === id) return i;
    return -1;
  }
  window.addEventListener('popstate', function () {
    var index = fromAddress();
    if (index >= 0 && !box.open) {
      entered = true;
      open(index);
    } else if (index >= 0 && index !== current) {
      show(index);
    } else if (index < 0 && box.open) {
      entered = false;
      box.close();
    }
  });

  links.forEach(function (link, i) {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // new tab, download
      e.preventDefault();
      history.scrollRestoration = 'manual'; // on closing, the last piece seen decides
      history.pushState(null, '', '#' + idOf(i));
      entered = true;
      open(i);
    });
  });

  // Return to the piece last seen, which may not be the one that was opened.
  box.addEventListener('close', function () {
    links[current].focus();
    if (entered) history.back();
    else if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    entered = false;
    // A reload or a return from another page should land where it was left
    setTimeout(function () { history.scrollRestoration = 'auto'; }, 300);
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
      touch = { apart: apart(e.touches) };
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
      zoomTo(level + (ratio > 1 ? 1 : -1),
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

  if (fromAddress() >= 0) open(fromAddress());
})();
