/* rastreus.com — gallery lightbox: one piece at a time, at whole-pixel scale.
   The piece is drawn once at its own size (64 or 128 pixels square) and the
   canvas is stretched with image-rendering: pixelated, always so that one
   source pixel covers a whole number of device pixels. */
(function () {
  var box = document.getElementById('lightbox');
  var links = Array.prototype.slice.call(document.querySelectorAll('.piece-frame'));
  if (!box || !box.showModal || !links.length) return; // links still open the SVGs

  var stage = document.getElementById('lightbox-stage');
  var art = document.getElementById('lightbox-art');
  var nameEl = document.getElementById('lightbox-name');
  var zoomEl = document.getElementById('lightbox-zoom');
  var ctx = art.getContext('2d');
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
    var grid = Number(links[current].getAttribute('data-grid'));
    var pad = 2 * parseFloat(getComputedStyle(stage).paddingLeft) + 2; // + hairlines
    var roomX = stage.clientWidth - pad;
    var roomY = stage.clientHeight - pad;
    // Device pixels per source pixel
    var fit = Math.max(1, Math.floor((Math.min(roomX, roomY) * dpr) / grid));
    var size = (fit * ZOOMS[level] * grid) / dpr;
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

  /* ---------- Pieces ---------- */
  function show(index) {
    current = (index + links.length) % links.length;
    level = 0;
    var link = links[current];
    var grid = Number(link.getAttribute('data-grid'));
    nameEl.textContent = link.parentNode.querySelector('.piece-name').textContent;
    art.setAttribute('aria-label', link.querySelector('img').alt);
    art.width = grid; // also clears the last piece
    art.height = grid;
    layout();
    var img = new Image();
    img.onload = function () {
      if (links[current] !== link) return;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0, grid, grid);
    };
    img.src = link.href;
  }

  links.forEach(function (link, i) {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // new tab, download
      e.preventDefault();
      box.showModal();
      show(i);
      stage.focus();
    });
  });

  // Return to the piece last seen, which may not be the one that was opened.
  box.addEventListener('close', function () {
    links[current].focus();
  });

  var actions = {
    prev: function () { show(current - 1); },
    next: function () { show(current + 1); },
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
      else if (dx) show(current + dx);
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
