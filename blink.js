/* rastreus.com — the creatures blink.
   One at a time, seldom, only while on screen, and never when the visitor asks
   for less motion. The artwork is not touched: a lid is drawn on its own canvas
   over the piece, on the piece's own pixels, for a fifth of a second, then
   removed. */
(function () {
  var still = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* Where the eyes are: [left, top, right, bottom] in source pixels, inclusive,
     and a 1 where the skin around the eye is ink and not paper. */
  var EYES = {
    'mola-strata': [[16, 28, 23, 32]],
    'chorus-tufa': [[59, 31, 71, 37, 1]],
    'cetus-marl': [[17, 53, 34, 63]],
    'custos-pallasite': [[66, 19, 71, 21]],
    'radix-peat': [[50, 48, 79, 60]],
    'mark-moose': [[24, 20, 27, 23], [36, 20, 39, 23]],
    'mark-norm': [[21, 37, 27, 44], [36, 37, 42, 44]]
  };
  var GRID = { 'mola-strata': 64, 'mark-moose': 64, 'mark-norm': 64 }; // the rest are 128
  window.rastreusEyes = { eyes: EYES, grid: GRID };

  // Lid and lash, half way down or shut
  function drawLids(ctx, eyes, shut) {
    eyes.forEach(function (eye) {
      var cx = (eye[0] + eye[2]) / 2;
      var cy = (eye[1] + eye[3]) / 2;
      var rx = (eye[2] - eye[0] + 1) / 2;
      var ry = (eye[3] - eye[1] + 1) / 2;
      var skin = eye[4] ? '#000' : '#fff';
      var lash = eye[4] ? '#fff' : '#000';
      var thick = ry >= 5 ? 2 : 1;
      var round = ry < 4 ? 6 : 2.6; // small eyes are nearly square on this grid
      for (var x = eye[0]; x <= eye[2]; x++) {
        var u = Math.abs((x - cx) / rx);
        var half = ry * Math.pow(1 - Math.pow(u, round), 1 / round);
        var top = Math.round(cy - half + 0.5);
        var end = Math.round(cy + half - 0.5);
        var line = Math.round(cy + (shut ? 0.32 : -0.1) * half);
        ctx.fillStyle = skin;
        ctx.fillRect(x, top, 1, (shut ? end : line) - top + 1);
        ctx.fillStyle = lash;
        ctx.fillRect(x, line, 1, Math.min(thick, end - line + 1));
      }
    });
  }

  /* ---------- One blink ---------- */
  var busy = null;
  var timers = [];

  function clear() {
    while (timers.length) clearTimeout(timers.pop());
    if (busy) busy.remove();
    busy = null;
  }

  function blink(art, piece, twice) {
    if (still.matches || busy || !EYES[piece]) return;
    var lid = document.createElement('canvas');
    var ctx = lid.getContext('2d');
    lid.width = lid.height = GRID[piece] || 128;
    lid.className = art.className + ' lid';
    lid.setAttribute('aria-hidden', 'true');
    drawLids(ctx, EYES[piece], false);
    art.parentNode.appendChild(lid);
    busy = lid;
    timers.push(setTimeout(function () { drawLids(ctx, EYES[piece], true); }, 60));
    timers.push(setTimeout(function () {
      ctx.clearRect(0, 0, lid.width, lid.height);
      drawLids(ctx, EYES[piece], false);
    }, 170));
    timers.push(setTimeout(function () {
      if (busy === lid) clear();
      if (twice) timers.push(setTimeout(function () { blink(art, piece); }, 90));
    }, 230));
  }

  /* ---------- Who, and when ---------- */
  function pieceOf(img) {
    var file = img.getAttribute('src').split('/').pop();
    if (/^avatar/.test(file)) return 'mola-strata';
    return file.replace(/^creature-/, '').replace(/(-\d+)?\.\w+$/, '');
  }

  var arts = Array.prototype.slice.call(
    document.querySelectorAll('.brand-avatar, .piece-art, .not-found-entity, .link-mark')
  ).filter(function (img) { return EYES[pieceOf(img)]; });
  var seen = [];
  if (!arts.length || !('IntersectionObserver' in window)) return;

  var watcher = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      var at = seen.indexOf(entry.target);
      if (entry.isIntersecting && at < 0) seen.push(entry.target);
      else if (!entry.isIntersecting && at >= 0) seen.splice(at, 1);
    });
  }, { threshold: 0.7 });
  arts.forEach(function (img) { watcher.observe(img); });

  function someone(twice) {
    if (document.hidden) return;
    var img = seen[Math.floor(Math.random() * seen.length)];
    if (img) blink(img, pieceOf(img), twice);
  }
  (function wait() {
    setTimeout(function () {
      someone(Math.random() < 0.2);
      wait();
    }, 2600 + Math.random() * 4400);
  })();

  // Linger on one and it notices you
  arts.forEach(function (img) {
    var host = img.closest('a');
    var timer = 0;
    if (!host) return;
    function notice() {
      clearTimeout(timer);
      timer = setTimeout(function () { blink(img, pieceOf(img)); }, 420);
    }
    host.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'touch') notice(); });
    host.addEventListener('pointerleave', function () { clearTimeout(timer); });
    host.addEventListener('focus', notice);
    host.addEventListener('blur', function () { clearTimeout(timer); });
  });
})();
