/* rastreus.com — the creatures blink.
   One at a time, seldom, only while on screen, and never when the visitor asks
   for less motion. The artwork is not touched: a lid is drawn on its own canvas
   over the piece, on the piece's own pixels, for a fifth of a second, then
   removed. */
(function () {
  var still = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* Where the eyes are: [left, top, right, bottom] in source pixels, inclusive,
     and a 1 where the skin around the eye is ink and not paper. Pieces with no
     entry have no eyes, or keep them shut: Talpa and Sopor are asleep. */
  var EYES = {
    'mola-strata': [[16, 28, 23, 32]],
    'nautilus-cairn': [[35, 72, 50, 78]],
    'lophius-geode': [[33, 45, 45, 51]],
    'hippocampus-fern': [[47, 25, 60, 36]],
    'saturnia-shale': [[56, 34, 63, 40], [65, 34, 72, 40]],
    'corvus-flint': [[44, 22, 58, 32]],
    'strix-burl': [[39, 30, 56, 44], [73, 30, 90, 44]],
    'nodus-gneiss': [[33, 27, 46, 37]],
    'lacuna-chert': [[57, 22, 66, 32]],
    'rota-pyrite': [[52, 58, 77, 69]],
    'arcus-karst': [[50, 58, 71, 71]],
    'persona-mica': [[43, 48, 61, 61]],
    'chorus-tufa': [[59, 31, 71, 37, 1]],
    'hydra-halite': [[27, 28, 38, 39], [50, 53, 62, 64], [101, 35, 111, 46], [13, 85, 25, 97], [106, 89, 117, 101]],
    'cetus-marl': [[17, 53, 34, 63]],
    'stilla-calcite': [[54, 90, 63, 96], [69, 90, 78, 96]],
    'oniscus-basalt': [[47, 20, 58, 30], [69, 20, 80, 30]],
    'catena-opal': [[9, 55, 23, 63]],
    'polypus-agate': [[52, 57, 73, 69]],
    'fumus-barite': [[49, 26, 61, 36, 1], [64, 26, 76, 38, 1]],
    'ala-selenite': [[57, 46, 62, 50], [65, 46, 71, 50]],
    'cometes-rime': [[29, 77, 39, 83]],
    'ovum-regolith': [[71, 34, 86, 46, 1], [89, 40, 102, 50, 1]],
    'eclipsis-tektite': [[41, 59, 62, 70, 1], [67, 59, 88, 70, 1]],
    'anulus-chondrite': [[44, 53, 60, 66], [67, 49, 83, 61]],
    'grus-iolite': [[16, 42, 21, 45]],
    'satelles-kamacite': [[42, 29, 61, 44]],
    'custos-pallasite': [[66, 19, 71, 21]],
    'agaricus-jasper': [[51, 72, 60, 77], [69, 72, 78, 77]],
    'filix-malachite': [[53, 32, 68, 47]],
    'radix-peat': [[50, 48, 79, 60]],
    'drosera-amber': [[46, 44, 70, 56]],
    'physarum-ochre': [[11, 41, 20, 50], [31, 24, 42, 35], [58, 17, 71, 30], [86, 27, 99, 39], [104, 54, 117, 66]],
    'lycoperdon-chalk': [[76, 13, 84, 21], [95, 13, 102, 20]],
    'clathrus-cinnabar': [[51, 75, 57, 80, 1], [67, 75, 73, 80, 1]],
    'arum-onyx': [[55, 42, 66, 47, 1], [81, 42, 91, 47, 1]],
    'trigon-beryl': [[41, 107, 60, 114]],
    'furca-rutile': [[37, 34, 52, 42], [59, 34, 74, 42]],
    'plica-talc': [[41, 13, 50, 18]],
    'tessera-slate': [[106, 14, 117, 24, 1]],
    'stella-galena': [[53, 50, 78, 66]],
    'vortex-bismuth': [[56, 60, 62, 64, 1], [65, 61, 72, 66, 1]],
    'libra-zircon': [[20, 51, 44, 63], [90, 53, 111, 65]],
    'umbra-graphite': [[41, 35, 58, 46, 1], [65, 37, 82, 48, 1]],
    'portitor-lignite': [[79, 33, 95, 43, 1]],
    'textrix-chrysotile': [[22, 94, 37, 102, 1], [45, 94, 59, 102, 1], [68, 94, 83, 102, 1]],
    'limen-travertine': [[45, 27, 58, 33]],
    'vigil-dolerite': [[58, 12, 71, 19], [47, 20, 57, 27], [72, 20, 82, 27]],
    'excubitor-porphyry': [[22, 53, 35, 60]],
    'cervus-fulgurite': [[50, 58, 58, 64], [69, 58, 77, 64]],
    'baiulus-dunite': [[20, 59, 32, 65]],
    'claviger-hematite': [[51, 20, 75, 33, 1]],
    'tripus-taenite': [[15, 27, 30, 38], [99, 22, 114, 35], [65, 77, 82, 91]],
    'instar-olivine': [[43, 19, 63, 30, 1], [66, 19, 86, 30, 1]],
    'scissio-breccia': [[27, 54, 46, 72], [83, 54, 102, 72]],
    'vesica-borax': [[15, 93, 26, 104]],
    'auris-troilite': [[20, 107, 26, 114, 1]],
    'lingua-suevite': [[95, 44, 110, 57]],
    'reticulum-perovskite': [[60, 18, 70, 27], [12, 43, 26, 56], [91, 43, 103, 56], [35, 66, 45, 76], [94, 66, 104, 76], [55, 102, 68, 114]],
    'nidus-lonsdaleite': [[54, 58, 71, 70, 1], [83, 96, 99, 109, 1]],
    'giraffa-septaria': [[91, 76, 100, 84]],
    'canis-vermiculite': [[17, 33, 24, 42]],
    'bufo-hiddenite': [[24, 21, 43, 37, 1], [84, 21, 103, 37, 1]],
    'erinaceus-ozokerite': [[22, 90, 32, 101]],
    'cuculus-quartz': [[46, 57, 62, 68]],
    'pagurus-kaolin': [[47, 26, 58, 37], [70, 26, 81, 37]],
    'milvus-aerinite': [[38, 15, 46, 23]],
    'felis-bitumen': [[92, 97, 102, 105, 1], [108, 97, 117, 105, 1]],
    'helix-coquina': [[4, 30, 17, 43], [25, 24, 40, 39]],
    'spheniscus-cryolite': [[34, 16, 45, 28], [50, 16, 61, 28]],
    'equus-wollastonite': [[46, 19, 58, 31]],
    'crocodilus-phonolite': [[81, 18, 94, 30]],
    'lepus-mirabilite': [[28, 39, 38, 51], [47, 39, 57, 51]],
    'cygnus-steatite': [[38, 27, 47, 36]],
    'anguis-electrum': [[34, 17, 51, 34]],
    'bradypus-pumice': [[49, 50, 58, 58], [70, 50, 79, 58]],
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

  // Over `art`, or over `cell` of it: [left, top, width, height] as shares of its own
  function blink(art, piece, cell, twice) {
    if (art.closest('#strata-dex .dex-plate')?.querySelector('canvas:not([hidden], .lid)')) return;
    if (still.matches || busy || !EYES[piece]) return;
    var lid = document.createElement('canvas');
    var ctx = lid.getContext('2d');
    lid.width = lid.height = GRID[piece] || 128;
    lid.className = art.className + ' lid';
    lid.setAttribute('aria-hidden', 'true');
    if (cell) {
      lid.style.left = cell[0] * 100 + '%';
      lid.style.top = cell[1] * 100 + '%';
      lid.style.width = cell[2] * 100 + '%';
      lid.style.height = cell[3] * 100 + '%';
    }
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
      if (twice) timers.push(setTimeout(function () { blink(art, piece, cell); }, 90));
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

  var box = document.getElementById('lightbox');
  var one = document.getElementById('lightbox-art');
  var set = document.getElementById('lightbox-set');

  function someone(twice) {
    if (document.hidden) return;
    if (box && box.open) {
      if (!one.hidden) blink(one, one.getAttribute('data-piece'), null, twice);
      else if (set.getAttribute('data-view') === 'board') {
        var all = document.querySelectorAll('.dex-entry .piece-art');
        var i = Math.floor(Math.random() * all.length);
        var down = Math.ceil(all.length / 8);
        blink(set, pieceOf(all[i]), [(i % 8) / 8, Math.floor(i / 8) / down, 1 / 8, 1 / down]);
      }
      return;
    }
    var img = seen[Math.floor(Math.random() * seen.length)];
    if (img) blink(img, pieceOf(img), null, twice);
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

  // In the lightbox, and on its card, each piece looks up once it has settled
  var greet = 0;
  document.addEventListener('rastreus:piece', function () {
    clear();
    clearTimeout(greet);
    greet = setTimeout(function () {
      if (box && box.open) {
        if (!one.hidden) someone(false);
        return;
      }
      var chosen = document.querySelector('.dex-plate .piece-art');
      if (chosen && chosen.offsetParent) blink(chosen, pieceOf(chosen));
    }, 1100);
  });
  if (box) {
    box.addEventListener('close', function () {
      clearTimeout(greet);
      clear();
    });
  }
})();
