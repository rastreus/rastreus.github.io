/* strata-app.js — 1-bit canvas renderer, SVG sprite pipeline, and input controller for Strata. */
(function () {
  var canvas = document.getElementById('strata-canvas');
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');
  var SAVE_KEY = 'strata-save-v1';
  var VIEW_W = 480;
  var VIEW_H = 320;
  var TILE = 32;
  var COLS = 15;
  var ROWS = 10;

  var statusEl = document.getElementById('strata-status');
  var metaEl = document.getElementById('strata-meta');
  var actionsEl = document.getElementById('strata-actions');
  var menuPanelEl = document.getElementById('strata-menu-panel');
  var saveBtn = document.getElementById('strata-save');
  var muteBtn = document.getElementById('strata-mute');
  var fullBtn = document.getElementById('strata-full');
  var liveEl = document.getElementById('strata-live');
  var deckEl = document.getElementById('strata-deck');
  var dpadEl = document.getElementById('strata-dpad');
  var stageEl = document.getElementById('strata-stage');
  var cabinetEl = canvas.closest('.game-cabinet');
  var padPanel = window.StrataPadPanel;
  var dex = window.StrataDex;
  var audio = window.StrataAudio;
  var dexBtn = document.getElementById('strata-dex-open');

  var reducedQuery = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
  var isReduced = reducedQuery ? reducedQuery.matches : false;
  var inViewport = true;
  var bootTime = Date.now();
  var dissolveRaf = 0;
  var prevFrame = null;
  var dissolveStart = 0;
  var DISSOLVE_MS = 280;

  function breathTime() {
    return isReduced ? 0 : (Date.now() - bootTime) / 1000;
  }

  function stopDissolve() {
    if (dissolveRaf) {
      window.cancelAnimationFrame(dissolveRaf);
      dissolveRaf = 0;
    }
    prevFrame = null;
  }

  function captureFrame() {
    if (isReduced || !canvas.width || !canvas.height) return null;
    try {
      var off = document.createElement('canvas');
      off.width = VIEW_W;
      off.height = VIEW_H;
      var octx = off.getContext('2d');
      octx.imageSmoothingEnabled = false;
      octx.drawImage(canvas, 0, 0, VIEW_W, VIEW_H);
      return off;
    } catch (e) {
      return null;
    }
  }

  function startDissolve(snapshot) {
    stopDissolve();
    if (isReduced || !snapshot || document.hidden || !inViewport) return;
    prevFrame = snapshot;
    dissolveStart = performance.now();
    function tick(now) {
      dissolveRaf = 0;
      if (isReduced || !prevFrame) {
        stopDissolve();
        render();
        return;
      }
      var p = (now - dissolveStart) / DISSOLVE_MS;
      if (p >= 1) {
        stopDissolve();
        render();
        return;
      }
      renderScene();
      // Overlay remaining old pixels in 8px Bayer blocks
      var blk = 8;
      var cols = VIEW_W / blk;
      var rows = VIEW_H / blk;
      for (var gy = 0; gy < rows; gy++) {
        for (var gx = 0; gx < cols; gx++) {
          var th = (bayer4[(gy & 3) * 4 + (gx & 3)] + 0.5) / 16;
          if (th > p) {
            ctx.drawImage(prevFrame, gx * blk, gy * blk, blk, blk, gx * blk, gy * blk, blk, blk);
          }
        }
      }
      dissolveRaf = window.requestAnimationFrame(tick);
    }
    dissolveRaf = window.requestAnimationFrame(tick);
  }

  if (window.IntersectionObserver) {
    new IntersectionObserver(function (entries) {
      inViewport = entries[0].isIntersecting;
      if (!inViewport) stopDissolve();
      startLoop();
    }, { threshold: 0.01 }).observe(canvas);
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stopDissolve();
    startLoop();
  });

  // The canvas holds this many of its own pixels for each of the game's.
  function setScale(scale) {
    if (canvas.width === VIEW_W * scale) return;
    canvas.width = VIEW_W * scale;
    canvas.height = VIEW_H * scale;
    ctx.scale(scale, scale);
    render();
  }
  setScale(2);

  // Docked, the stage is whatever room is left, and the picture fits inside it.
  // Where a whole number of screen pixels to each of the game's comes close to
  // filling it, as on a TV, that is the size, so every pixel is the same size.
  function fitStage() {
    if (getComputedStyle(stageEl).display !== 'grid') {
      canvas.style.width = canvas.style.height = '';
      return setScale(2);
    }
    var dpr = window.devicePixelRatio || 1;
    var fit = Math.min((stageEl.clientWidth - 2) / VIEW_W, (stageEl.clientHeight - 2) / VIEW_H) * dpr;
    if (fit <= 0) return; // hidden behind the settings
    var whole = Math.floor(fit);
    if (whole / fit >= 0.88) fit = whole;
    canvas.style.width = VIEW_W * fit / dpr + 'px';
    canvas.style.height = VIEW_H * fit / dpr + 'px';
    setScale(Math.max(2, Math.round(fit)));
  }
  if (window.ResizeObserver) new ResizeObserver(fitStage).observe(stageEl);
  if (reducedQuery && reducedQuery.addEventListener) {
    reducedQuery.addEventListener('change', function (e) {
      isReduced = e.matches;
      if (isReduced) stopDissolve();
      startLoop();
      render();
    });
  }

  var bayer4 = StrataViews.bayer;
  var titleTurn = StrataViews.viewer('mola-strata', render);
  var arrival = null; // the creature that is turning round to meet you
  var arrivedAt = 0;

  // One with views is met from behind, and turns to face you.
  function meet() {
    if (arrival) arrival.run(false);
    var id = !isReduced && view.battle && view.battle.enemy_svg.replace(/^creature-|\.svg$/g, '');
    arrival = id && StrataViews.has(id) ? StrataViews.viewer(id, render, true) : null;
    if (!arrival) return;
    arrivedAt = Date.now();
    arrival.run(true);
  }

  // Theme token sampling (matches dither.js)
  var colors = {};
  var colorProbe = document.createElement('span');
  colorProbe.hidden = true;
  document.body.appendChild(colorProbe);

  function readToken(prop) {
    colorProbe.style.color = 'var(' + prop + ')';
    return getComputedStyle(colorProbe).color;
  }

  function readColors() {
    colors.bg = readToken('--bg');
    colors.bgSoft = readToken('--bg-soft');
    colors.ink = readToken('--ink');
    colors.inkSoft = readToken('--ink-soft');
    colors.inkFaint = readToken('--ink-faint');
    colors.line = readToken('--line');
    colors.accent = readToken('--accent');
    colors.accentSoft = readToken('--accent-soft');
    tintedCache = {};
  }

  // Lazy SVG sprite rasterizer & 1-bit token re-tint cache
  var rawImages = {};
  var rawLoading = {};
  var tintedCache = {};

  function getSprite(svgFile, opaqueBg) {
    if (!svgFile) return null;
    var key = svgFile + '|' + (opaqueBg ? 'bg' : 'tr');
    if (tintedCache[key]) return tintedCache[key];

    var img = rawImages[svgFile];
    if (!img) {
      if (!rawLoading[svgFile]) {
        rawLoading[svgFile] = true;
        var el = new Image();
        el.decoding = 'async';
        el.onload = function () {
          rawImages[svgFile] = el;
          render();
        };
        el.onerror = function () {
          rawLoading[svgFile] = false;
        };
        el.src = svgFile;
      }
      return null;
    }

    var size = svgFile === 'avatar.svg' ? 64 : 128;
    var off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    var octx = off.getContext('2d');
    octx.imageSmoothingEnabled = false;

    octx.drawImage(img, 0, 0, size, size);
    var idata = octx.getImageData(0, 0, size, size);
    var d = idata.data;
    var inkRgb = colors.ink.match(/\d+/g);
    var bgRgb = colors.bg.match(/\d+/g);

    for (var i = 0; i < d.length; i += 4) {
      var lum = d[i];
      if (d[i + 3] && lum < 140) {
        d[i] = inkRgb[0];
        d[i + 1] = inkRgb[1];
        d[i + 2] = inkRgb[2];
        d[i + 3] = 255;
      } else if (opaqueBg) {
        d[i] = bgRgb[0];
        d[i + 1] = bgRgb[1];
        d[i + 2] = bgRgb[2];
        d[i + 3] = 255;
      } else {
        d[i + 3] = 0;
      }
    }
    octx.putImageData(idata, 0, 0);
    tintedCache[key] = off;
    return off;
  }

  function drawSigil(name, x, y, scale, color) {
    var rows = window.RastreusDex && window.RastreusDex.SIGILS && window.RastreusDex.SIGILS[name];
    if (!rows) return false;
    var s = scale || 1;
    ctx.fillStyle = color || colors.ink;
    for (var ry = 0; ry < rows.length; ry++) {
      var r = rows[ry];
      for (var rx = 0; rx < r.length; rx++) {
        if (r[rx] === '#') ctx.fillRect(x + rx * s, y + ry * s, s, s);
      }
    }
    return true;
  }

  function pieceBySlug(slugName) {
    var list = window.RastreusPieces;
    if (!list || !slugName) return null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === slugName) return list[i];
    }
    return null;
  }

  function activeDistinctive(v) {
    if (!v || v.mode === 'title') return '';
    if (v.battle && (v.mode === 'battle' || v.mode === 'dialogue')) return v.battle.distinctive || '';
    if (v.mode === 'dialogue' && v.dialogue && v.dialogue.speaker_slug) {
      var sp = pieceBySlug(v.dialogue.speaker_slug);
      if (sp) return sp.distinctive;
    }
    if (v.party && v.party.length > 0) return v.party[0].distinctive || '';
    return '';
  }

  var CHIME_NAMES = ['Chime of Growth', 'Chime of Stone', 'Chime of Deep', 'Chime of Sky'];

  function drawChimeStones(x, y, chimes) {
    for (var i = 0; i < 4; i++) {
      var lit = chimes && chimes.indexOf(CHIME_NAMES[i]) >= 0;
      var cx = x + i * 8;
      if (lit) {
        ctx.fillStyle = colors.accent;
        ctx.fillRect(cx, y, 5, 5);
      } else {
        ctx.strokeStyle = colors.inkFaint;
        ctx.lineWidth = 1;
        ctx.strokeRect(cx + 0.5, y + 0.5, 4, 4);
      }
    }
  }

  // Bespoke 16x16 Hero pixel sprite (drawn at 2x = 32x32)
  var HERO_DOWN = [
    '.....######.....',
    '....########....',
    '....#......#....',
    '...##.#..#.##...',
    '...#........#...',
    '....#..##..#....',
    '....########....',
    '...###.##.###...',
    '..####.##.####..',
    '..#..######..#..',
    '.....######.....',
    '.....##..##.....',
    '....###..###....',
    '....##....##....',
    '....##....##....',
    '................'
  ];
  var HERO_UP = [
    '.....######.....',
    '....########....',
    '...##########...',
    '...##########...',
    '...##########...',
    '....########....',
    '....########....',
    '...###.##.###...',
    '..####.##.####..',
    '..#..######..#..',
    '.....######.....',
    '.....##..##.....',
    '....###..###....',
    '....##....##....',
    '....##....##....',
    '................'
  ];

  function drawHero(px, py, facing, bob) {
    var rows = facing === 'up' ? HERO_UP : HERO_DOWN;
    ctx.save();
    ctx.translate(px, py + bob);
    // Soft paper halo so hero reads clearly over dark tiles
    ctx.fillStyle = colors.bg;
    ctx.fillRect(6, 2, 20, 28);
    ctx.fillStyle = colors.ink;
    for (var y = 0; y < 16; y++) {
      var r = rows[y];
      for (var x = 0; x < 16; x++) {
        if (r[x] === '#') {
          ctx.fillRect(x * 2, y * 2, 2, 2);
        }
      }
    }
    // Small terracotta scarf pixel
    ctx.fillStyle = colors.accent;
    ctx.fillRect(10, 14, 12, 2);
    ctx.restore();
  }

  function wrapText(text, maxWidth) {
    var words = (text || '').split(/\s+/);
    var lines = [];
    var cur = '';
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      var next = cur ? cur + ' ' + w : w;
      if (ctx.measureText(next).width > maxWidth && cur) {
        lines.push(cur);
        cur = w;
      } else {
        cur = next;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  var engine = null;
  var view = null;
  var battleSub = 'root'; // 'root' | 'act' | 'item' | 'swap'
  var animTimer = 0;
  var hasSavedGame = false;
  var ENDINGS_KEY = 'strata-endings-v1';
  var nextSeed = randomSeed();

  function randomSeed() {
    return 1 + Math.floor(Math.random() * 999999);
  }

  // Which endings this browser has seen, and the last one. The last one is
  // passed to the next run, where it changes a single page of the Tide Journal.
  function readEndings() {
    try {
      var e = JSON.parse(localStorage.getItem(ENDINGS_KEY));
      if (e && Array.isArray(e.seen)) return e;
    } catch (err) {}
    return { seen: [], last: null };
  }

  function recordEnding(id) {
    var e = readEndings();
    if (e.seen.indexOf(id) < 0) e.seen.push(id);
    e.last = id;
    try {
      localStorage.setItem(ENDINGS_KEY, JSON.stringify(e));
    } catch (err) {}
  }

  function startRun() {
    var field = document.getElementById('strata-seed');
    if (field && !field.reportValidity()) return;
    beginRun(nextSeed);
  }

  function beginRun(seed) {
    nextSeed = randomSeed();
    dispatch({ NewRun: { seed: seed, echo: readEndings().last || null } });
  }

  // The seed is shown, can be typed over, and can be drawn again.
  function appendSeedControls(first) {
    var field = document.createElement('label');
    field.className = 'game-seed';
    var name = document.createElement('span');
    name.textContent = 'Seed';
    var input = document.createElement('input');
    input.type = 'text';
    input.inputMode = 'numeric';
    input.autocomplete = 'off';
    input.maxLength = 9;
    input.required = true;
    input.id = 'strata-seed';
    input.value = String(nextSeed);
    input.addEventListener('input', function () {
      input.value = input.value.replace(/[^0-9]/g, '');
      if (input.value) nextSeed = parseInt(input.value, 10);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') startRun();
    });
    field.appendChild(name);
    field.appendChild(input);
    actionsEl.appendChild(makeBtn('Begin', startRun, { accent: first }));
    actionsEl.appendChild(field);
    actionsEl.appendChild(makeBtn('Roll', function () {
      nextSeed = randomSeed();
      input.value = String(nextSeed);
    }));
  }
  var lastBeatCount = 0;
  var lastMapId = '';

  function checkSavedGame() {
    try {
      hasSavedGame = Boolean(localStorage.getItem(SAVE_KEY));
    } catch (e) {
      hasSavedGame = false;
    }
  }

  // True once the journey is stored.
  function persistSave(quiet) {
    if (!engine || view.mode === 'title') return false;
    try {
      var json = engine.save();
      if (json) {
        localStorage.setItem(SAVE_KEY, json);
        hasSavedGame = true;
        if (!quiet && statusEl) {
          statusEl.textContent = 'Saved.';
        }
        if (!quiet && audio) audio.cue('save');
        return true;
      }
    } catch (e) {
      if (statusEl) {
        statusEl.textContent = 'Save unavailable.';
      }
    }
    return false;
  }

  function restore(raw) {
    var loaded = raw && engine.load(raw);
    if (!loaded) return null;
    view = loaded;
    if (arrival) arrival.run(false);
    arrival = null;
    startLoop();
    statusEl.textContent = '';
    battleSub = 'root';
    lastBeatCount = view.beats_visited;
    lastMapId = view.map.id;
    announce();
    render();
    syncUI();
    return view;
  }

  function loadSavedGame() {
    try {
      if (restore(localStorage.getItem(SAVE_KEY))) return true;
    } catch (e) {}
    statusEl.textContent = 'Could not open this save.';
    return false;
  }

  function dispatch(cmd) {
    if (!engine) return;
    var was = view;
    var beforeMap = view ? view.map.id : '';
    var beforeMode = view ? view.mode : '';
    var snapshot = !isReduced && view ? captureFrame() : null;
    var res = engine.step(cmd);
    if (view.mode === 'title' || res.events.events.includes('new_game')) statusEl.textContent = '';
    view = res.view;
    if ((beforeMode === 'title') !== (view.mode === 'title')) startLoop();
    if (Boolean(was && was.battle) !== Boolean(view.battle)) meet();
    if (audio) audio.hear(was, view, res.events, cmd);
    if (view.mode !== 'battle') {
      battleSub = 'root';
    }
    var crossing =
      view.map.id !== beforeMap ||
      (beforeMode !== view.mode && (beforeMode === 'battle' || view.mode === 'battle' || beforeMode === 'title' || view.mode === 'victory'));
    // Auto-save on map transition, story beat advance, or victory
    var evs = (res.events && res.events.events) || [];
    var shouldSave =
      view.map.id !== lastMapId ||
      view.beats_visited > lastBeatCount ||
      evs.indexOf('victory') >= 0 ||
      evs.some(function (e) { return e.indexOf('battle_end:') === 0; });
    lastMapId = view.map.id;
    lastBeatCount = view.beats_visited;
    if (evs.indexOf('victory') >= 0 && view.ending) recordEnding(view.ending.id);
    if (shouldSave && view.mode !== 'title') {
      persistSave(true);
    }
    announce();
    if (crossing && snapshot) startDissolve(snapshot);
    else render();
    syncUI();
  }

  function announce() {
    if (!liveEl || !view) return;
    stageEl.classList.toggle('has-transcript', view.mode === 'dialogue' || view.mode === 'battle');
    if (view.mode === 'dialogue' && view.dialogue) {
      liveEl.textContent = view.dialogue.speaker + ': ' + view.dialogue.text;
      if (view.dialogue.speaker_svg && !view.battle) {
        var portrait = new Image(64, 64);
        portrait.alt = '';
        portrait.src = view.dialogue.speaker_svg;
        liveEl.prepend(portrait);
      }
    } else if (view.mode === 'battle' && view.battle) {
      var log = view.battle.log.join(' ');
      var enemy = view.battle.enemy_name;
      liveEl.textContent = (log.startsWith(enemy) ? log : enemy + ' — ' + log) +
        ' HP ' + view.hp + '/' + view.max_hp + '. Trust ' + view.battle.trust + '/' + view.battle.trust_needed + '.';
    } else if (view.mode === 'victory') {
      liveEl.textContent = view.ending ? view.ending.title + '. ' + view.ending.lines.join(' ') : 'The strata are awake.';
    } else {
      liveEl.textContent = view.toast || view.map.name + ', Beat ' + view.current_beat_index + ' of 12.';
    }
  }

  // Two-pixel cuts. Keep the screen fixed to the drawing as the camera moves.
  function stipple(x, y, density) {
    if (bayer4[((y >> 1) & 3) * 4 + ((x >> 1) & 3)] < density) ctx.fillRect(x, y, 2, 2);
  }

  // The far bank shows through breaks in the walked shelf. Two courses of
  // flat-topped stone recede at different speeds, even at a camera stop.
  function bank(sx, sy, wall) {
    var u = 10 * view.player_x;
    var v = 6 * view.player_y;
    ctx.fillStyle = colors.ink;
    for (var x = sx; x < sx + TILE; x += 2) {
      var a = x + u;
      var b = x + 2 * u;
      var crown = 48 + 6 * Math.round(2 * Math.sin(a / 41) + Math.cos(a / 13)) + 4 * Math.round(Math.sin(v / 22));
      var foot = 68 + 4 * Math.round(2 * Math.cos(b / 28) + Math.sin(b / 9)) + 6 * Math.round(Math.cos(v / 18));
      var bend = 2 * Math.round(Math.sin(b / 16));
      for (var y = sy; y < sy + TILE; y += 2) {
        var level = y < crown ? 0 : y < foot ? 2 : 5;
        if (wall) {
          var seam = (y + bend) & 15;
          level = seam < 2 ? 3 : seam < 6 ? 9 : 15;
        } else {
          level = Math.min(level, (96 - y) / 6);
        }
        stipple(x, y, level);
      }
    }
  }

  // The roots stay on the encounter tile. Taller tips lean past the walker.
  function reeds(sx, sy, mx, my) {
    var lean = Math.max(-6, Math.min(6, 2 * (mx - view.player_x)));
    for (var i = 0; i < 3; i++) {
      var root = sx + 6 + i * 10;
      var h = 4 + (mx * 7 + my * 3 + i * 2) % 5;
      var dir = (mx + i) % 2 ? 1 : -1;
      for (var j = 0; j < h; j++) {
        var x = root + 2 * Math.round((lean / 2 + dir * 2) * j * j / (h * h));
        var y = sy + 30 - 2 * j;
        ctx.fillStyle = colors.bg;
        ctx.fillRect(x - 2, y, 6, 2);
        ctx.fillStyle = colors.ink;
        ctx.fillRect(x, y, 2, 2);
        if (j < h - 1) stipple(x + dir * 2, y, 14 - j * 2);
        if (j < 3) ctx.fillRect(root - (j + 1) * dir * 2, y - 2, 2, 4);
      }
    }
  }

  // A stepped crown. The edge reaches into the row behind, at ankle height.
  function crown(sx, sy, mx, my) {
    var cx = sx + 16 + Math.max(-6, Math.min(6, (mx - view.player_x) * 2));
    var cy = sy + 6 + ((mx + my) % 3) * 2;
    var widths = [6, 10, 12, 14, 16, 16, 18, 18, 18, 18, 16, 14, 10, 6];
    for (var i = 0; i < widths.length; i++) {
      var y = cy + 2 * i - 14;
      var w = widths[i];
      ctx.fillStyle = colors.ink;
      ctx.fillRect(cx - w, y, w * 2, 2);
      if (i === 0 || i === widths.length - 1) continue;
      ctx.fillStyle = colors.bg;
      for (var dx = 2 - w; dx < w - 2; dx += 2) {
        stipple(cx + dx, y, 16 - Math.abs(dx + 6) / 2 - Math.abs(i - 3) * 1.5);
      }
    }
  }

  function drawTile(ch, sx, sy, mapX, mapY, region) {
    ctx.fillStyle = colors.bg;
    ctx.fillRect(sx, sy, TILE, TILE);

    if (!view.map.interior && ch === '#') {
      bank(sx, sy, true);
      ctx.fillRect(sx, sy + 30, TILE, 2);
      ctx.fillRect(sx + 30, sy, 2, TILE);
      return;
    }
    if (!view.map.interior && ch === '"') {
      if (sy < 96) bank(sx, sy, false);
      ctx.fillStyle = colors.ink;
      for (var blade = 0; blade < 3; blade++) {
        var bx = sx + 6 + 10 * blade;
        var by = sy + 6 + 2 * ((mapX + blade * 3 + mapY) % 4);
        ctx.fillRect(bx, by, 2, 6);
        ctx.fillRect(bx - 2, by - 2, 2, 4);
        ctx.fillRect(bx + 2, by + 2, 2, 2);
      }
      return;
    }
    if (!view.map.interior && sy < 96 && (ch === '.' || ch === ',')) {
      bank(sx, sy, false);
      return;
    }
    if (ch === '#') {
      ctx.fillStyle = colors.ink;
      ctx.fillRect(sx, sy, TILE, TILE);
      ctx.fillStyle = colors.bg;
      // Brick/strata horizontal courses
      ctx.fillRect(sx, sy + 7, TILE, 2);
      ctx.fillRect(sx, sy + 15, TILE, 2);
      ctx.fillRect(sx, sy + 23, TILE, 2);
      ctx.fillRect(sx + ((mapY % 2) * 16), sy, 2, 8);
      ctx.fillRect(sx + (((mapY + 1) % 2) * 16) + 8, sy + 8, 2, 8);
      ctx.fillRect(sx + ((mapY % 2) * 12) + 4, sy + 16, 2, 8);
      ctx.fillRect(sx + 20, sy + 24, 2, 8);
    } else if (ch === 'T') {
      ctx.fillStyle = colors.bgSoft;
      ctx.fillRect(sx, sy, TILE, TILE);
      if (view && view.map && view.map.interior) {
        // Interior bookcase / stone pillar
        ctx.fillStyle = colors.ink;
        ctx.fillRect(sx + 3, sy + 2, 26, 28);
        ctx.fillStyle = colors.bg;
        ctx.fillRect(sx + 6, sy + 5, 20, 6);
        ctx.fillRect(sx + 6, sy + 14, 20, 6);
        ctx.fillRect(sx + 6, sy + 23, 20, 4);
        ctx.fillStyle = colors.accent;
        ctx.fillRect(sx + 8, sy + 6, 3, 5);
        ctx.fillRect(sx + 18, sy + 15, 4, 5);
      } else {
        // The crown is painted on the near plane, after the walker.
        ctx.fillStyle = colors.ink;
        ctx.fillRect(sx + 12, sy + 12, 8, 18);
        ctx.fillRect(sx + 8, sy + 28, 16, 2);
        ctx.fillStyle = colors.bg;
        ctx.fillRect(sx + 14, sy + 20, 2, 6);
      }
    } else if (ch === '~') {
      // Bayer-dithered tide wave
      var t = breathTime();
      var phase = isReduced ? 0 : Math.floor(t * 1.15);
      ctx.fillStyle = colors.bgSoft;
      ctx.fillRect(sx, sy, TILE, TILE);
      ctx.fillStyle = colors.ink;
      for (var wy = 0; wy < 8; wy++) {
        for (var wx = 0; wx < 8; wx++) {
          var threshold = bayer4[((wy + phase) % 4) * 4 + ((wx + mapX) % 4)] / 16;
          var wave = (region === 'The Sky' ? 0.24 : 0.40) + (isReduced ? 0 : 0.06 * Math.sin(t * 0.7 + mapX * 0.6));
          if (wave > threshold) {
            ctx.fillRect(sx + wx * 4, sy + wy * 4, 2, 2);
          }
        }
      }
      ctx.fillStyle = colors.bg;
      if ((mapX + mapY + phase) % 3 === 0) {
        ctx.fillRect(sx + 6, sy + 12, 12, 2);
      }
    } else if (ch === '"') {
      // Wild grass / spores / quiet rim moss — passing wind front
      ctx.fillStyle = colors.bgSoft;
      ctx.fillRect(sx, sy, TILE, TILE);
      ctx.fillStyle = colors.inkSoft;
      var sway = isReduced ? 0 : Math.round(Math.sin(breathTime() * 1.3 + mapX * 0.7 + mapY * 0.4));
      ctx.fillRect(sx + 4 + sway, sy + 8, 2, 8);
      ctx.fillRect(sx + 14 - sway, sy + 14, 2, 10);
      ctx.fillRect(sx + 24 + sway, sy + 6, 2, 9);
      ctx.fillRect(sx + 8, sy + 22, 4, 2);
      ctx.fillRect(sx + 20, sy + 24, 4, 2);
    } else if (ch === ',') {
      ctx.fillStyle = colors.bgSoft;
      ctx.fillRect(sx, sy, TILE, TILE);
      ctx.fillStyle = colors.line;
      ctx.fillRect(sx + 6, sy + 6, 4, 2);
      ctx.fillRect(sx + 20, sy + 22, 4, 2);
    } else if (ch === '=') {
      ctx.fillStyle = colors.bgSoft;
      ctx.fillRect(sx, sy, TILE, TILE);
      ctx.fillStyle = colors.ink;
      ctx.fillRect(sx, sy + 2, TILE, 2);
      ctx.fillRect(sx, sy + 28, TILE, 2);
      for (var bx = 2; bx < TILE; bx += 6) {
        ctx.fillRect(sx + bx, sy + 4, 2, 24);
      }
    } else if (ch === '_') {
      ctx.fillStyle = colors.bg;
      ctx.fillRect(sx, sy, TILE, TILE);
      ctx.fillStyle = colors.line;
      ctx.fillRect(sx, sy + TILE - 1, TILE, 1);
      ctx.fillRect(sx + ((mapY % 2) * 16), sy, 1, TILE);
    } else if (ch === '+') {
      ctx.fillStyle = colors.accentSoft;
      ctx.fillRect(sx, sy, TILE, TILE);
      ctx.fillStyle = colors.accent;
      ctx.fillRect(sx + 4, sy + 4, 24, 24);
      ctx.fillStyle = colors.bg;
      ctx.fillRect(sx + 6, sy + 6, 20, 20);
      ctx.fillStyle = colors.accent;
      ctx.fillRect(sx + 10, sy + 10, 12, 12);
    } else if (ch === 'd') {
      ctx.fillStyle = colors.ink;
      ctx.fillRect(sx, sy, TILE, TILE);
      ctx.fillStyle = colors.accent;
      ctx.fillRect(sx + 4, sy + 4, 24, 24);
      ctx.fillStyle = colors.bg;
      ctx.fillRect(sx + 8, sy + 8, 16, 18);
    } else if (ch === 'H') {
      ctx.fillStyle = colors.bgSoft;
      ctx.fillRect(sx, sy, TILE, TILE);
      var hPulse = isReduced ? 0 : (Math.sin(breathTime() * 1.4) > 0.35 ? 1 : 0);
      ctx.strokeStyle = colors.accent;
      ctx.lineWidth = 1 + hPulse;
      ctx.strokeRect(sx + 5, sy + 5, 22, 22);
      ctx.fillStyle = colors.accent;
      ctx.fillRect(sx + 14, sy + 9, 4, 14);
      ctx.fillRect(sx + 9, sy + 14, 14, 4);
    } else if (ch === 'Z') {
      ctx.fillStyle = colors.ink;
      ctx.fillRect(sx + 2, sy + 2, 28, 28);
      ctx.fillStyle = colors.bg;
      ctx.fillRect(sx + 4, sy + 4, 24, 9);
      ctx.fillStyle = colors.accent;
      ctx.fillRect(sx + 4, sy + 15, 24, 13);
    } else if (ch === 'B' || ch === 'R' || ch === 'D' || ch === 'V') {
      ctx.fillStyle = colors.ink;
      ctx.fillRect(sx, sy, TILE, TILE);
      ctx.fillStyle = colors.bg;
      if (ch === 'B') {
        ctx.fillRect(sx + 2, sy + 10, 28, 4);
        ctx.fillRect(sx + 10, sy + 2, 4, 28);
      } else if (ch === 'R') {
        ctx.fillRect(sx + 14, sy + 2, 3, 12);
        ctx.fillRect(sx + 10, sy + 14, 12, 3);
        ctx.fillRect(sx + 16, sy + 17, 3, 13);
      } else {
        for (var dy = 0; dy < 32; dy += 8) {
          ctx.fillRect(sx + (dy % 16), sy + dy, 8, 2);
        }
      }
      ctx.fillStyle = colors.accent;
      ctx.fillRect(sx + 14, sy + 14, 4, 4);
    } else {
      // '.' ground
      ctx.fillStyle = colors.bg;
      ctx.fillRect(sx, sy, TILE, TILE);
      if ((mapX * 7 + mapY * 13) % 11 === 0) {
        ctx.fillStyle = colors.line;
        ctx.fillRect(sx + 10, sy + 16, 4, 2);
        ctx.fillRect(sx + 12, sy + 14, 2, 2);
      }
    }
  }

  function renderTitle() {
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // Slow tide-paced Bayer wave band across bottom
    var t = breathTime();
    var phase = isReduced ? 1.4 : t * 0.48;
    for (var y = 216; y < VIEW_H; y += 8) {
      for (var x = 0; x < VIEW_W; x += 8) {
        var nx = (x / VIEW_W) * 2 - 1;
        var ny = (y - 216) / (VIEW_H - 216);
        var swell = 0.22 + ny * 0.66 + 0.16 * Math.sin(nx * 3.4 + phase) + 0.08 * Math.cos(nx * 2.1 - phase * 0.6);
        var th = bayer4[((y / 8) % 4) * 4 + ((x / 8) % 4)] / 16;
        if (swell > th) {
          ctx.fillStyle = swell > 0.94 ? colors.accent : colors.ink;
          ctx.fillRect(x, y, 8, 8);
        }
      }
    }

    var mola = titleTurn.paint(colors) || getSprite('avatar.svg', true);
    var mBob = isReduced ? 0 : Math.round(Math.sin(t * 0.9));
    ctx.strokeStyle = colors.line;
    ctx.lineWidth = 1;
    if (mola) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(mola, 176, 20 + mBob, 128, 128);
      // Its own blink, while it is its own drawing (the eye is at [16, 28, 23, 32] of 64)
      if (!isReduced && titleTurn.resting() && t % 6.6 > 6.2) {
        ctx.fillStyle = colors.bg;
        ctx.fillRect(208, 76 + mBob, 16, 10);
        ctx.fillStyle = colors.ink;
        ctx.fillRect(208, 80 + mBob, 16, 2);
      }
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = colors.ink;
    ctx.font = 'italic 500 38px "Cormorant Garamond", Georgia, serif';
    ctx.fillText('Strata', VIEW_W / 2, 188);
  }

  // A decision mark: three small stones, the top one warm and gently breathing
  function drawMark(x, y) {
    var lift = isReduced ? 0 : (Math.sin(breathTime() * 1.6 + x * 0.1) > 0.25 ? 1 : 0);
    ctx.fillStyle = colors.bg;
    ctx.fillRect(x + 4, y + 4, 24, 26);
    ctx.fillStyle = colors.ink;
    ctx.fillRect(x + 6, y + 22, 20, 6);
    ctx.fillRect(x + 9, y + 14, 14, 6);
    ctx.fillStyle = colors.accent;
    ctx.fillRect(x + 12, y + 6 - lift, 8, 6);
    if (lift) {
      ctx.fillRect(x + 8, y + 4, 2, 2);
      ctx.fillRect(x + 22, y + 4, 2, 2);
    }
    ctx.fillStyle = colors.bg;
    ctx.fillRect(x + 8, y + 24, 4, 2);
    ctx.fillRect(x + 18, y + 16, 2, 2);
  }

  // The part of the map in the picture: its first column and row, and its size.
  function camera() {
    var map = view.map;
    // A conversation leaves only five complete rows above the text.
    var rows = view.dialogue ? 5 : ROWS;
    return {
      x: Math.max(0, Math.min(map.width - COLS, view.player_x - Math.floor(COLS / 2))),
      y: Math.max(0, Math.min(map.height - rows, view.player_y - Math.floor(rows / 2))),
      cols: COLS,
      rows: rows
    };
  }

  function renderOverworld() {
    var map = view.map;
    var cam = camera();
    var camX = cam.x;
    var camY = cam.y;

    ctx.imageSmoothingEnabled = false;
    for (var sy = 0; sy < ROWS; sy++) {
      var my = camY + sy;
      var row = map.tiles[my] || '';
      for (var sx = 0; sx < COLS; sx++) {
        var mx = camX + sx;
        var ch = row[mx] || '#';
        drawTile(ch, sx * TILE, sy * TILE, mx, my, map.region);
      }
    }

    // Entities (chests, portals, NPCs & decision marks)
    var t = breathTime();
    var bob = isReduced ? 0 : (Math.sin(t * 1.6) > 0 ? 1 : 0);
    var nearPortal = null;
    for (var i = 0; i < map.entities.length; i++) {
      var e = map.entities[i];
      if (!e.active) continue;
      if (e.kind === 'portal') {
        var dist = Math.abs(e.x - view.player_x) + Math.abs(e.y - view.player_y);
        if (dist <= 2 && (!nearPortal || dist < nearPortal.dist)) nearPortal = { name: e.name, dist: dist };
      }
      if (e.x < camX || e.x >= camX + COLS || e.y < camY || e.y >= camY + ROWS) continue;
      var ex = (e.x - camX) * TILE;
      var ey = (e.y - camY) * TILE;

      if (e.kind === 'chest') {
        ctx.fillStyle = colors.ink;
        ctx.fillRect(ex + 5, ey + 9, 22, 16);
        ctx.fillStyle = colors.accent;
        ctx.fillRect(ex + 7, ey + 11, 18, 5);
        ctx.fillStyle = colors.bg;
        ctx.fillRect(ex + 14, ey + 15, 4, 4);
      } else if (e.kind === 'mark') {
        drawMark(ex, ey);
      } else if (e.kind === 'portal') {
        // Subtle 1-bit threshold ticks marking a live route edge
        var pTick = isReduced ? 0 : (Math.sin(t * 1.8 + i) > 0.2 ? 1 : 0);
        ctx.fillStyle = colors.accent;
        ctx.fillRect(ex + 4, ey + 4 + pTick, 4, 2);
        ctx.fillRect(ex + 24, ey + 4 + pTick, 4, 2);
        ctx.fillRect(ex + 4, ey + 26 - pTick, 4, 2);
        ctx.fillRect(ex + 24, ey + 26 - pTick, 4, 2);
      } else if (e.kind === 'npc' && e.svg_file) {
        var sp = getSprite(e.svg_file, false);
        var eBob = isReduced ? 0 : (Math.sin(t * 1.2 + i * 1.3) > 0.15 ? 1 : 0);
        ctx.fillStyle = colors.bg;
        ctx.fillRect(ex + 1, ey + 1, TILE - 2, TILE - 2);
        ctx.strokeStyle = colors.line;
        ctx.lineWidth = 1;
        ctx.strokeRect(ex + 0.5, ey + 0.5, TILE - 1, TILE - 1);
        if (sp) {
          var distance = Math.abs(e.x - view.player_x) + Math.abs(e.y - view.player_y);
          var size = distance <= 2 ? 40 : distance <= 5 ? 32 : 24;
          ctx.drawImage(sp, ex + (TILE - size) / 2, ey + TILE - size + eBob, size, size);
        } else {
          ctx.fillStyle = colors.ink;
          ctx.fillRect(ex + 10, ey + 10, 12, 12);
        }
        if (e.beckons) {
          // Breathing terracotta pip: there is more to say here than usual
          var pip = isReduced ? 6 : (Math.sin(t * 2.0 + i) > 0 ? 6 : 4);
          var off = pip === 6 ? 24 : 25;
          var top = pip === 6 ? 2 : 3;
          ctx.fillStyle = colors.bg;
          ctx.fillRect(ex + 22, ey, 10, 10);
          ctx.fillStyle = colors.accent;
          ctx.fillRect(ex + off, ey + top, pip, pip);
        }
      }
    }

    // Hero
    drawHero((view.player_x - camX) * TILE, (view.player_y - camY) * TILE, view.facing, bob);

    if (!map.interior) {
      for (var rowY = 0; rowY < ROWS; rowY++) {
        var tiles = map.tiles[camY + rowY] || '';
        for (var col = 0; col < COLS; col++) {
          if (tiles[camX + col] === 'T') crown(col * TILE, rowY * TILE, camX + col, camY + rowY);
          if (tiles[camX + col] === '"') reeds(col * TILE, rowY * TILE, camX + col, camY + rowY);
        }
      }
    }

    // Compact top HUD bar: place, route edge, micro-bars, 4 chime stones, lead sigil
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, VIEW_W, 24);
    ctx.fillStyle = colors.line;
    ctx.fillRect(0, 23, VIEW_W, 1);
    ctx.textAlign = 'left';
    ctx.font = '600 11px "Manrope", sans-serif';
    ctx.fillStyle = colors.ink;
    var placeText = map.name.toUpperCase();
    ctx.fillText(placeText, 10, 16);
    if (nearPortal) {
      var px = 16 + ctx.measureText(placeText).width;
      ctx.fillStyle = colors.accent;
      ctx.font = '600 10px "Manrope", sans-serif';
      ctx.fillText('→ ' + nearPortal.name, px, 16);
    }

    // Right: lead sigil, 4 chime stones, HP/SP micro-bars
    var leadKind = view.party && view.party.length > 0 ? view.party[0].distinctive : '';
    var rightX = VIEW_W - 10;
    if (leadKind) {
      rightX -= 14;
      drawSigil(leadKind, rightX, 5, 2, colors.ink);
      rightX -= 8;
    }
    rightX -= 30;
    drawChimeStones(rightX, 9, view.chimes);
    rightX -= 10;

    // SP bar + value
    ctx.textAlign = 'right';
    ctx.font = '600 9px "Manrope", sans-serif';
    ctx.fillStyle = colors.inkSoft;
    rightX -= 36;
    drawBar(rightX, 9, 36, 6, view.sp / Math.max(1, view.max_sp), colors.inkSoft);
    ctx.fillText(String(view.sp), rightX - 4, 15);
    rightX -= 28;

    // HP bar + value
    ctx.fillStyle = colors.ink;
    rightX -= 42;
    drawBar(rightX, 9, 42, 6, view.hp / Math.max(1, view.max_hp), colors.ink);
    ctx.fillText(String(view.hp), rightX - 4, 15);

    if (view.toast) {
      ctx.font = '500 11px "Manrope", sans-serif';
      var tl = wrapText(view.toast, VIEW_W - 48).slice(0, 3);
      var th = 12 + tl.length * 14;
      ctx.fillStyle = colors.bg;
      ctx.fillRect(10, VIEW_H - 8 - th, VIEW_W - 20, th);
      ctx.strokeStyle = colors.ink;
      ctx.lineWidth = 1;
      ctx.strokeRect(10.5, VIEW_H - 8 - th + 0.5, VIEW_W - 21, th - 1);
      ctx.textAlign = 'center';
      ctx.fillStyle = colors.ink;
      for (var ti = 0; ti < tl.length; ti++) {
        ctx.fillText(tl[ti], VIEW_W / 2, VIEW_H - th + 9 + ti * 14);
      }
    }
  }

  function renderDialogue() {
    if (view.battle) renderBattle();
    else renderOverworld();
    var d = view.dialogue;
    if (!d) return;

    var bx = 12;
    var by = VIEW_H - 130;
    var bw = VIEW_W - 24;
    var bh = 118;
    ctx.fillStyle = colors.bg;
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = colors.ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, bw, bh);

    var tx = bx + 14;
    if (d.speaker_svg) {
      var portrait = getSprite(d.speaker_svg, true);
      ctx.fillStyle = colors.bg;
      ctx.fillRect(bx + 10, by + 18, 64, 64);
      ctx.strokeStyle = colors.line;
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 8.5, by + 16.5, 67, 67);
      if (portrait) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(portrait, bx + 10, by + 18, 64, 64);
      }
      tx = bx + 88;
    }

    ctx.textAlign = 'left';
    ctx.font = 'italic 600 16px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = colors.accent;
    var spPiece = d.speaker_slug ? pieceBySlug(d.speaker_slug) : null;
    var nameX = tx;
    if (spPiece && drawSigil(spPiece.distinctive, tx, by + 13, 1.5, colors.accent)) {
      nameX = tx + 15;
    }
    ctx.fillText(d.speaker, nameX, by + 23);

    ctx.font = '400 12px "Manrope", sans-serif';
    ctx.fillStyle = colors.ink;
    var lines = wrapText(d.text, bx + bw - tx - 16);
    for (var i = 0; i < Math.min(lines.length, 4); i++) {
      ctx.fillText(lines[i], tx, by + 44 + i * 16);
    }

    // Quiet 1-bit pixel indicators instead of wordy prompts
    var ix = bx + bw - 22;
    var iy = by + bh - 16;
    if (d.choices && d.choices.length > 0) {
      // Three-node fork glyph
      ctx.fillStyle = colors.accent;
      ctx.fillRect(ix, iy + 3, 2, 2);
      ctx.fillRect(ix + 2, iy + 3, 2, 1);
      ctx.fillRect(ix + 4, iy + 1, 2, 5);
      ctx.fillRect(ix + 6, iy + 1, 2, 2);
      ctx.fillRect(ix + 6, iy + 5, 2, 2);
    } else if (d.has_more) {
      // Breathing chevron
      var nud = isReduced ? 0 : (Math.sin(breathTime() * 2.4) > 0 ? 1 : 0);
      ctx.fillStyle = colors.inkSoft;
      ctx.fillRect(ix + 2 + nud, iy + 1, 2, 1);
      ctx.fillRect(ix + 3 + nud, iy + 2, 2, 1);
      ctx.fillRect(ix + 4 + nud, iy + 3, 2, 1);
      ctx.fillRect(ix + 3 + nud, iy + 4, 2, 1);
      ctx.fillRect(ix + 2 + nud, iy + 5, 2, 1);
    } else {
      // Quiet hollow stop square
      ctx.strokeStyle = colors.inkFaint;
      ctx.lineWidth = 1;
      ctx.strokeRect(ix + 3.5, iy + 1.5, 4, 4);
    }
  }

  function drawBar(x, y, w, h, ratio, color) {
    ctx.fillStyle = colors.bgSoft;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, Math.max(0, Math.round(w * Math.max(0, Math.min(1, ratio)))), h);
    ctx.strokeStyle = colors.ink;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  function renderBattle() {
    var b = view.battle;
    if (!b) return;
    var t = breathTime();
    var kind = b.distinctive;
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // Subtle ground line
    ctx.fillStyle = colors.line;
    ctx.fillRect(0, 174, VIEW_W, 1);

    // Distinctive-specific breathing posture & flat 1-bit atmosphere around the enemy plate
    var sprite = getSprite(b.enemy_svg, true);
    var px = 176;
    var py = 26;
    var pw = 128;
    var ph = 128;
    var breath = 0;
    if (!isReduced && b.outcome === 'ongoing') {
      if (kind === 'Somnus') breath = Math.round(Math.sin(t * 0.9) * 1.5);
      else if (kind === 'Sonus') breath = Math.sin(t * 1.6) > 0.3 ? -1 : 0;
      else if (kind === 'Vigilia') breath = 0;
      else if (kind === 'Silentium') breath = 0;
      else breath = Math.sin(t * 0.55) > 0.65 ? 1 : 0; // Gravitas: near-still
    }
    py += breath;

    if (kind === 'Sonus') {
      // Expanding broken pixel ripple ticks flanking the entity
      var ring = isReduced ? 0 : Math.floor((t * 1.4) % 3) * 3;
      ctx.fillStyle = colors.line;
      for (var ry = py + 12; ry < py + ph - 12; ry += 12) {
        ctx.fillRect(px - 8 - ring, ry, 2, 6);
        ctx.fillRect(px + pw + 6 + ring, ry, 2, 6);
      }
      ctx.fillStyle = colors.inkFaint;
      ctx.fillRect(px - 4, py + 48, 2, 32);
      ctx.fillRect(px + pw + 2, py + 48, 2, 32);
    } else if (kind === 'Somnus') {
      // Low Bayer mist strip along the base
      var sPhase = isReduced ? 0 : Math.floor(t * 0.9);
      ctx.fillStyle = colors.line;
      for (var mx = px - 12; mx < px + pw + 12; mx += 4) {
        for (var my = py + ph - 8; my < py + ph + 16; my += 4) {
          if (bayer4[(((my / 4) | 0) & 3) * 4 + ((((mx / 4) | 0) + sPhase) & 3)] < (my > py + ph ? 7 : 4)) {
            ctx.fillRect(mx, my, 2, 2);
          }
        }
      }
    } else if (kind === 'Gravitas') {
      // Stepped horizontal strata slabs anchoring the base
      ctx.fillStyle = colors.line;
      ctx.fillRect(px - 10, py + ph + 4, pw + 20, 2);
      ctx.fillRect(px - 2, py + ph + 9, pw + 4, 2);
      ctx.fillStyle = colors.inkSoft;
      ctx.fillRect(px + 20, py + ph + 14, pw - 40, 2);
    } else if (kind === 'Silentium') {
      // Wide held margin and a quiet outer hairline
      ctx.strokeStyle = colors.line;
      ctx.lineWidth = 1;
      ctx.strokeRect(px - 6.5, py - 6.5, pw + 13, ph + 13);
      var dotOn = isReduced || Math.sin(t * 0.7) > -0.2;
      if (dotOn) {
        ctx.fillStyle = colors.accent;
        ctx.fillRect(px + pw + 6, py - 7, 2, 2);
      }
    } else if (kind === 'Vigilia') {
      // Corner watch-reticle ticks tightening on slow pulse
      var vOff = isReduced ? 0 : (Math.sin(t * 1.1) > 0.35 ? 1 : 0);
      var g = 5 - vOff;
      ctx.fillStyle = colors.ink;
      ctx.fillRect(px - g, py - g, 8, 2); ctx.fillRect(px - g, py - g, 2, 8);
      ctx.fillRect(px + pw + g - 8, py - g, 8, 2); ctx.fillRect(px + pw + g - 2, py - g, 2, 8);
      ctx.fillRect(px - g, py + ph + g - 2, 8, 2); ctx.fillRect(px - g, py + ph + g - 8, 2, 8);
      ctx.fillRect(px + pw + g - 8, py + ph + g - 2, 8, 2); ctx.fillRect(px + pw + g - 2, py + ph + g - 8, 2, 8);
    }

    ctx.fillStyle = colors.bg;
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = b.trust >= b.trust_needed ? colors.accent : colors.ink;
    ctx.lineWidth = b.trust >= b.trust_needed ? 2 : 1;
    ctx.strokeRect(px + 0.5, py + 0.5, pw - 1, ph - 1);
    // Until its views have come the plate is empty, but not for long.
    if (arrival) sprite = arrival.paint(colors) || (Date.now() - arrivedAt < 800 ? null : sprite);
    if (sprite) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sprite, px, py, pw, ph);
    }

    // Enemy info (left)
    ctx.textAlign = 'left';
    ctx.font = 'italic 600 18px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = colors.ink;
    ctx.fillText(b.enemy_name, 16, 40);
    drawSigil(b.distinctive, 16, 48, 1.5, colors.inkSoft);
    ctx.font = '600 10px "Manrope", sans-serif';
    ctx.fillStyle = colors.inkSoft;
    ctx.fillText(b.distinctive + ' · Lv.' + b.enemy_level, 31, 57);

    ctx.fillStyle = colors.ink;
    ctx.fillText(b.enemy_hp + '/' + b.enemy_max_hp, 16, 77);
    ctx.textAlign = 'right';
    ctx.fillStyle = colors.inkFaint;
    ctx.fillText(b.temperament, 156, 77);
    ctx.textAlign = 'left';
    drawBar(16, 82, 140, 8, b.enemy_hp / Math.max(1, b.enemy_max_hp), colors.ink);

    ctx.fillStyle = b.trust >= b.trust_needed ? colors.accent : colors.inkSoft;
    ctx.fillText(b.trust + '/' + b.trust_needed, 16, 108);
    drawBar(16, 113, 140, 8, b.trust / Math.max(1, b.trust_needed), colors.accent);

    if (b.preferred_acts && b.preferred_acts.length > 0) {
      ctx.font = '500 10px "Manrope", sans-serif';
      ctx.fillStyle = colors.accent;
      ctx.fillText(b.preferred_acts.join(' · '), 16, 140);
    }

    // Hero + Lead companion (right)
    ctx.textAlign = 'right';
    ctx.font = '600 10px "Manrope", sans-serif';
    ctx.fillStyle = colors.ink;
    ctx.fillText('Lv.' + view.level, VIEW_W - 16, 38);
    ctx.fillStyle = colors.inkSoft;
    ctx.fillText('HP ' + view.hp + '/' + view.max_hp, VIEW_W - 16, 54);
    drawBar(VIEW_W - 156, 60, 140, 8, view.hp / Math.max(1, view.max_hp), colors.ink);
    ctx.fillText('SP ' + view.sp + '/' + view.max_sp, VIEW_W - 16, 84);
    drawBar(VIEW_W - 156, 90, 140, 8, view.sp / Math.max(1, view.max_sp), colors.inkSoft);

    if (view.party && view.party.length > 0) {
      var lead = view.party[0];
      var lspr = getSprite(lead.svg_file, true);
      ctx.strokeStyle = colors.line;
      ctx.lineWidth = 1;
      ctx.strokeRect(VIEW_W - 68.5, 111.5, 53, 53);
      if (lspr) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(lspr, VIEW_W - 66, 114, 48, 48);
      }
      ctx.font = '500 10px "Manrope", sans-serif';
      ctx.fillStyle = colors.ink;
      ctx.fillText(lead.name, VIEW_W - 76, 124);
      ctx.fillStyle = colors.inkSoft;
      var lNameW = ctx.measureText(lead.distinctive + ' · Lv.' + lead.level).width;
      drawSigil(lead.distinctive, Math.round(VIEW_W - 91 - lNameW), 129, 1.5, colors.inkSoft);
      ctx.fillText(lead.distinctive + ' · Lv.' + lead.level, VIEW_W - 76, 138);
      ctx.fillStyle = colors.inkFaint;
      ctx.fillText(lead.hp + '/' + lead.max_hp + ' · ' + lead.mood, VIEW_W - 76, 152);
      // 1-bit matchup chevron
      if (b.strikes === 'hard' || b.struck === 'hard') {
        var cx = VIEW_W - 83;
        var cy = 158;
        ctx.fillStyle = b.strikes === 'hard' ? colors.accent : colors.inkFaint;
        if (b.strikes === 'hard') {
          ctx.fillRect(cx + 2, cy, 2, 2);
          ctx.fillRect(cx + 1, cy + 2, 4, 2);
          ctx.fillRect(cx, cy + 4, 6, 2);
        } else {
          ctx.fillRect(cx, cy, 6, 2);
          ctx.fillRect(cx + 1, cy + 2, 4, 2);
          ctx.fillRect(cx + 2, cy + 4, 2, 2);
        }
      }
    }

    // A conversation is drawn over the log, so leave its place empty.
    if (view.dialogue) return;

    // Battle log panel
    ctx.fillStyle = colors.bgSoft;
    ctx.fillRect(14, 186, VIEW_W - 28, 118);
    ctx.strokeStyle = colors.ink;
    ctx.lineWidth = 1;
    ctx.strokeRect(14.5, 186.5, VIEW_W - 29, 117);

    ctx.textAlign = 'left';
    ctx.font = '400 12px "Manrope", sans-serif';
    ctx.fillStyle = colors.ink;
    var y = 212;
    for (var i = 0; i < b.log.length; i++) {
      var wlines = wrapText(b.log[i], VIEW_W - 56);
      for (var j = 0; j < wlines.length; j++) {
        if (y < 292) {
          ctx.fillText(wlines[j], 26, y);
          y += 17;
        }
      }
    }
  }

  function renderVictory() {
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // Slow Bayer tide border
    var vp = isReduced ? 0 : Math.floor(breathTime() * 0.9);
    for (var x = 0; x < VIEW_W; x += 8) {
      if ((((x / 8) | 0) + vp) % 2 === 0) {
        ctx.fillStyle = colors.ink;
        ctx.fillRect(x, 0, 8, 8);
        ctx.fillRect(x, VIEW_H - 8, 8, 8);
      }
    }

    var mola = getSprite('avatar.svg', true);
    var roundel = getSprite('roundel.svg', true);
    ctx.strokeStyle = colors.line;
    ctx.lineWidth = 1;
    ctx.strokeRect(163.5, 21.5, 67, 67);
    ctx.strokeRect(249.5, 21.5, 67, 67);
    ctx.imageSmoothingEnabled = false;
    if (mola) ctx.drawImage(mola, 165, 23, 64, 64);
    if (roundel) ctx.drawImage(roundel, 251, 23, 64, 64);

    var end = view.ending;
    ctx.textAlign = 'center';
    ctx.font = 'italic 600 28px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = colors.ink;
    ctx.fillText(end ? end.title : 'The strata are awake.', VIEW_W / 2, 120);

    ctx.font = '400 12px "Manrope", sans-serif';
    ctx.fillStyle = colors.inkSoft;
    var y = 144;
    (end ? end.lines : [view.ended_note || '']).forEach(function (line) {
      wrapText(line, 400).forEach(function (l) {
        ctx.fillText(l, VIEW_W / 2, y);
        y += 16;
      });
      y += 4;
    });

    ctx.font = '600 10px "Manrope", sans-serif';
    ctx.fillStyle = colors.accent;
    ctx.fillText(
      'SEED ' + view.seed + '  ·  ' + view.turn + ' TURNS' +
      (end ? '  ·  ENDINGS FOUND ' + Math.max(1, readEndings().seen.length) + ' OF ' + end.total : ''),
      VIEW_W / 2, 282
    );
    ctx.fillStyle = colors.inkFaint;
    ctx.fillText(
      'MET ' + view.seen_count + '/64  ·  BEFRIENDED ' + view.befriend_count +
      '  ·  FOUGHT ' + view.battles_won_fight + '  ·  DECIDED ' + view.decisions.length,
      VIEW_W / 2, 299
    );
  }

  function renderScene() {
    if (!view) return;
    if (view.mode === 'title') renderTitle();
    else if (view.mode === 'overworld' || view.mode === 'menu') renderOverworld();
    else if (view.mode === 'dialogue') renderDialogue();
    else if (view.mode === 'battle') renderBattle();
    else if (view.mode === 'victory') renderVictory();
  }

  function render() {
    if (dissolveRaf) return;
    renderScene();
  }

  function makeBtn(label, onClick, opts) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'game-btn' + (opts && opts.accent ? ' is-accent' : '') + (opts && opts.active ? ' is-active' : '');
    if (opts && opts.sigil && window.RastreusDex && window.RastreusDex.sigil) {
      b.appendChild(window.RastreusDex.sigil(opts.sigil, 12));
    }
    b.appendChild(document.createTextNode(label));
    if (opts && opts.disabled) b.disabled = true;
    b.addEventListener('click', onClick);
    return b;
  }

  function slug(label) {
    return label.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  // Everything the player can do on this screen, in one list. The action bar and
  // the menu panel draw it as buttons, and an agent takes a choice by its id
  // (webmcp.js), so all of them do the same thing. `aside` marks what the action
  // bar leaves out: steps, which have their keys, the Bestiary, which has its button
  // above the picture, and the menu panel's own buttons.
  function choices() {
    var list = [];
    function add(id, label, run, opts) {
      while (list.some(function (c) { return c.id === id; })) id += '-again';
      list.push(Object.assign({ id: id, label: label, run: run }, opts));
    }
    function send(cmd) {
      return function () { dispatch(cmd); };
    }
    function turnTo(sub) {
      return function () {
        battleSub = sub;
        if (audio) audio.cue(sub === 'root' ? 'back' : 'page');
        syncUI();
      };
    }

    if (view.mode === 'title') {
      if (hasSavedGame) add('continue', 'Continue', loadSavedGame);
    } else if (view.mode === 'overworld') {
      add('interact', 'Interact', send('Confirm'), { accent: true });
      add('party', 'Party', send({ MenuTab: 0 }));
      add('bag', 'Bag', send({ MenuTab: 1 }));
      add('bestiary', 'Bestiary', openDex, { aside: true });
      add('journal', 'Journal', send({ MenuTab: 3 }));
      ['Up', 'Down', 'Left', 'Right'].forEach(function (dir) {
        add('move-' + dir.toLowerCase(), 'Move ' + dir.toLowerCase(), send({ Move: dir }), { aside: true });
      });
    } else if (view.mode === 'dialogue' && view.dialogue) {
      view.dialogue.choices.forEach(function (label, idx) {
        add(slug(label), label, send({ Select: idx }), { accent: idx === view.dialogue.choice_idx });
      });
      if (!list.length) add('next', view.dialogue.has_more ? 'Next' : 'OK', send('Confirm'), { accent: true });
    } else if (view.mode === 'battle' && view.battle) {
      var bt = view.battle;
      if (bt.outcome !== 'ongoing') {
        add('continue', 'Continue', send('Confirm'), { accent: true });
      } else if (battleSub === 'act') {
        ['Inspect', 'Listen', 'Offer', 'Mirror', 'Soothe'].forEach(function (act) {
          var isPref = bt.preferred_acts.indexOf(act) >= 0;
          add(act.toLowerCase(), act + (isPref ? ' *' : ''), function () {
            battleSub = 'root';
            dispatch({ BattleAction: { Act: act } });
          }, { accent: isPref });
        });
        add('back', 'Back', turnTo('root'));
      } else if (battleSub === 'item') {
        view.items.forEach(function (it) {
          if (it.qty > 0) {
            add('use-' + slug(it.name), it.name + ' ×' + it.qty, function () {
              battleSub = 'root';
              dispatch({ BattleAction: { Item: it.id } });
            }, { accent: it.id === 'Tidestone' });
          }
        });
        add('back', 'Back', turnTo('root'));
      } else if (battleSub === 'swap') {
        view.party.slice(1).forEach(function (c, offset) {
          var idx = offset + 1;
          add('swap-' + c.slug, c.name + ' · ' + c.hp + '/' + c.max_hp, function () {
            battleSub = 'root';
            dispatch({ BattleAction: { SwapCompanion: idx } });
          }, { disabled: c.hp === 0, sigil: c.distinctive });
        });
        add('back', 'Back', turnTo('root'));
      } else {
        var canBefriend = bt.trust >= bt.trust_needed;
        if (bt.can_speak) add('speak', 'Speak', send({ BattleAction: 'Speak' }));
        add('fight', 'Fight', send({ BattleAction: 'Fight' }));
        add('act', 'Act', turnTo('act'), { accent: !canBefriend });
        add('befriend', 'Befriend', send({ BattleAction: 'Befriend' }), { accent: canBefriend });
        add('skill', 'Skill', send({ BattleAction: 'Skill' }), { disabled: view.sp < 4 });
        add('item', 'Item', turnTo('item'));
        if (view.party.length > 1) add('swap', 'Swap', turnTo('swap'));
        if (bt.can_flee) add('flee', 'Flee', send({ BattleAction: 'Flee' }));
      }
    } else if (view.mode === 'menu') {
      ['Party', 'Bag', 'Bestiary', 'Journal'].forEach(function (t, idx) {
        add(t.toLowerCase(), t, t === 'Bestiary' ? openDex : send({ MenuTab: idx }), { active: view.menu_tab === idx });
      });
      add('close', 'Close', send('Cancel'), { accent: true });
      if (view.menu_tab === 0) {
        view.party.forEach(function (c, i) {
          add('feed-' + c.slug, 'Feed ' + c.name, send({ TendCompanion: { index: i, kind: 'Feed' } }), { aside: true });
          if (i > 0) {
            add('lead-' + c.slug, 'Lead ' + c.name, send({ Lead: i }), { aside: true, disabled: c.hp === 0 });
          }
        });
        view.sanctuary.forEach(function (c, i) {
          add('swap-in-' + c.slug, 'Swap in ' + c.name, send({ SwapParty: { party_idx: 0, sanctuary_idx: i } }), { aside: true });
        });
      } else if (view.menu_tab === 1) {
        view.items.forEach(function (it) {
          if (it.qty > 0 && it.id !== 'Tidestone') add('use-' + slug(it.name), 'Use ' + it.name, send({ UseFieldItem: it.id }), { aside: true });
        });
      }
    } else if (view.mode === 'victory') {
      add('keep-exploring', 'Wander', send('ContinueAfterVictory'), { accent: true });
    }
    return list;
  }

  // The Bestiary is a drawer over the game (strata-dex.js). The game is told nothing.
  function openDex() {
    if (dex) dex.open(view);
  }

  // The choices open to an agent now. The Bestiary and the Controller settings lie
  // over the game and hold its keys, so while either is open it comes first.
  function offered() {
    if (dex && dex.isOpen()) {
      return [{ id: 'close-bestiary', label: 'Close the Bestiary', run: dex.close }];
    }
    if (padPanel && padPanel.isOpen()) {
      return [{ id: 'close-controller', label: 'Close the Controller settings', run: padPanel.toggle }];
    }
    return choices().filter(function (c) { return !c.disabled; });
  }

  // False if the choice is not on this screen, or could not be carried out.
  function choose(id) {
    var found = offered().find(function (c) { return c.id === id; });
    return Boolean(found) && found.run() !== false;
  }

  var lastMode = null;
  function syncUI() {
    if (!view) return;
    // A key, a tap on the action bar or a restored save can change the
    // screen under a held direction just as a controller button can.
    var enteringWorld = view.mode === 'overworld' && view.mode !== lastMode;
    if (view.mode !== lastMode) settlePads();
    lastMode = view.mode;
    if (audio) audio.follow(view);
    var curKind = activeDistinctive(view);
    cabinetEl.dataset.mode = view.mode;
    cabinetEl.dataset.region = slug(view.map.region);
    cabinetEl.dataset.distinctive = curKind ? curKind.toLowerCase() : '';

    if (metaEl) {
      metaEl.textContent = '';
      if (view.mode !== 'title') {
        var place = document.createElement('span');
        place.className = 'meta-place';
        place.textContent = view.map.name;
        metaEl.appendChild(place);
        if (view.map.region && view.map.region !== view.map.name) {
          var reg = document.createElement('span');
          reg.className = 'meta-region';
          reg.textContent = view.map.region;
          metaEl.appendChild(reg);
        }
        var litCount = 0;
        var chimesWrap = document.createElement('span');
        chimesWrap.className = 'hud-chimes';
        CHIME_NAMES.forEach(function (nm) {
          var on = view.chimes && view.chimes.indexOf(nm) >= 0;
          if (on) litCount++;
          var stone = document.createElement('span');
          stone.className = 'hud-chime' + (on ? ' is-lit' : '');
          chimesWrap.appendChild(stone);
        });
        chimesWrap.setAttribute('aria-label', litCount + ' of 4 chimes');
        metaEl.appendChild(chimesWrap);
        if (curKind && window.RastreusDex && window.RastreusDex.sigil) {
          var sig = window.RastreusDex.sigil(curKind, 12);
          sig.classList.add('meta-sigil');
          metaEl.appendChild(sig);
        }
      }
    }

    saveBtn.disabled = view.mode === 'title';
    cabinetEl.classList.toggle('is-title', view.mode === 'title');
    var focused = document.activeElement;
    var inActions = actionsEl.contains(focused);
    var inMenu = menuPanelEl.contains(focused);
    var menuIndex = Array.prototype.indexOf.call(menuPanelEl.querySelectorAll('button'), focused);

    // Contextual action bar
    if (actionsEl) {
      actionsEl.innerHTML = '';
      if (view.mode === 'title') appendSeedControls(true);
      choices().forEach(function (c) {
        if (!c.aside) actionsEl.appendChild(makeBtn(c.label, c.run, c));
      });
      if (view.mode === 'victory') appendSeedControls(false);
    }

    // Inline Menu Panel (only open in Menu mode)
    if (menuPanelEl) {
      if (view.mode !== 'menu') {
        menuPanelEl.hidden = true;
        menuPanelEl.innerHTML = '';
      } else {
        menuPanelEl.hidden = false;
        menuPanelEl.innerHTML = renderMenuHtml(view);
        wireMenuPanel(menuPanelEl);
      }
    }

    // A long Journal or battle can leave the picture entirely above the
    // viewport. Reposition once on return, never on each step.
    if (enteringWorld) bringIntoView();

    // Rebuilding the controls must not send keyboard users back to the page header.
    if (inActions || inMenu) {
      var next = inMenu && menuPanelEl.querySelectorAll('button')[menuIndex];
      if (!next && view.mode === 'dialogue') next = actionsEl.querySelector('.is-accent');
      if (!next) next = Array.from(actionsEl.querySelectorAll('button:enabled')).find(function (button) {
        return button.textContent === focused.textContent;
      });
      next = next || actionsEl.querySelector('.is-active, .is-accent') || actionsEl.querySelector('button:enabled');
      focusControl(next);
    }
  }

  function sigilHtml(name, size) {
    if (!window.RastreusDex || !window.RastreusDex.sigil) return '';
    return window.RastreusDex.sigil(name, size || 12).outerHTML;
  }

  function meterHtml(val, max, accent) {
    var pct = Math.max(0, Math.min(100, Math.round((val / Math.max(1, max)) * 100)));
    return '<span class="game-meter" aria-hidden="true"><span class="game-meter-fill' + (accent ? ' is-accent' : '') + '" style="width:' + pct + '%"></span></span>';
  }

  // Stratified 10-node world graph matching the real map portals
  var GRAPH_NODES = [
    { id: 'quiet_rim', label: 'Quiet Rim', x: 210, y: 20, anchor: 'middle', dy: -10 },
    { id: 'sky', label: 'Sky', x: 130, y: 58, anchor: 'end', dx: -9, dy: 4, chime: 'Chime of Sky' },
    { id: 'cottage', label: 'Cottage', x: 100, y: 108, anchor: 'end', dx: -9, dy: 4 },
    { id: 'shallows', label: 'Tide Village', x: 210, y: 108, anchor: 'middle', dy: 18 },
    { id: 'cairn_study', label: 'Study', x: 320, y: 108, anchor: 'start', dx: 9, dy: 4 },
    { id: 'stone', label: 'Stone', x: 310, y: 74, anchor: 'start', dx: 9, dy: 4, chime: 'Chime of Stone' },
    { id: 'loom_vault', label: 'Loom Vault', x: 382, y: 42, anchor: 'start', dx: 9, dy: 4 },
    { id: 'grown', label: 'Grown', x: 310, y: 148, anchor: 'start', dx: 9, dy: 4, chime: 'Chime of Growth' },
    { id: 'conservatory', label: 'Conservatory', x: 382, y: 174, anchor: 'start', dx: 9, dy: 4 },
    { id: 'deep', label: 'Deep', x: 210, y: 176, anchor: 'middle', dy: 18, chime: 'Chime of Deep' }
  ];
  var GRAPH_EDGES = [
    ['quiet_rim', 'sky', 'excubitor_open'],
    ['sky', 'shallows'],
    ['cottage', 'shallows'],
    ['shallows', 'cairn_study'],
    ['shallows', 'stone'],
    ['stone', 'loom_vault'],
    ['shallows', 'grown'],
    ['grown', 'conservatory'],
    ['shallows', 'deep'],
    ['quiet_rim', 'shallows', 'mola_awake', true]
  ];

  function worldGraphHtml(v) {
    var byId = {};
    GRAPH_NODES.forEach(function (n) { byId[n.id] = n; });
    var flags = v.flags || [];
    var chimes = v.chimes || [];
    var edges = GRAPH_EDGES.map(function (ed) {
      var a = byId[ed[0]], b = byId[ed[1]];
      var req = ed[2];
      var onlyWhen = ed[3];
      var open = !req || flags.indexOf(req) >= 0;
      if (onlyWhen && !open) return '';
      return '<line class="strata-edge' + (open ? '' : ' is-locked') + '" x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '" />';
    }).join('');
    var nodes = GRAPH_NODES.map(function (n) {
      var here = v.map.id === n.id;
      var lit = n.chime && chimes.indexOf(n.chime) >= 0;
      var cls = 'strata-node' + (here ? ' is-here' : '') + (lit ? ' is-lit' : '');
      var tx = n.x + (n.dx || 0);
      var ty = n.y + (n.dy || 0);
      return '<g class="' + cls + '" data-node="' + n.id + '">' +
        (here ? '<rect class="strata-graph-pulse" x="' + (n.x - 8) + '" y="' + (n.y - 8) + '" width="16" height="16" />' : '') +
        '<rect class="strata-node-box" x="' + (n.x - 5) + '" y="' + (n.y - 5) + '" width="10" height="10" />' +
        (n.chime ? '<rect class="strata-node-pip' + (lit ? ' is-lit' : '') + '" x="' + (n.x - 2) + '" y="' + (n.y - 2) + '" width="4" height="4" />' : '') +
        '<text x="' + tx + '" y="' + ty + '" text-anchor="' + n.anchor + '">' + n.label + '</text>' +
        '</g>';
    }).join('');
    return '<svg class="strata-graph" viewBox="0 -4 470 212" role="img" aria-label="World routes — currently at ' + v.map.name + '">' +
      edges + nodes + '</svg>';
  }

  function renderMenuHtml(v) {
    if (v.menu_tab === 0) {
      if (v.party.length === 0) {
        return '<p class="game-empty">Alone.</p>';
      }
      var html = '<div class="game-party-grid">';
      v.party.forEach(function (c, i) {
        var pips = '';
        for (var p = 0; p < c.lessons_max; p++) {
          pips += '<span class="lesson-pip' + (p < c.lessons ? ' is-done' : '') + '"></span>';
        }
        html +=
          '<div class="game-card" data-distinctive="' + c.distinctive.toLowerCase() + '">' +
          '<img class="game-card-sprite" src="' + c.svg_file + '" alt="' + c.name + '" width="48" height="48" />' +
          '<div class="game-card-body">' +
          '<div class="game-card-head"><strong>' + c.name + '</strong>' +
          (i === 0 ? ' <span class="game-lead-dot" aria-label="Leading"></span>' : '') +
          ' <span class="game-muted">Lv.' + c.level + '</span></div>' +
          '<div class="game-card-kind">' + sigilHtml(c.distinctive, 12) + '<span>' + c.distinctive + ' · ' + c.mood + '</span></div>' +
          '<div class="game-card-meter"><span class="game-muted">HP</span>' + meterHtml(c.hp, c.max_hp, false) + '<span class="game-muted">' + c.hp + '/' + c.max_hp + '</span></div>' +
          '<div class="game-card-meter"><span class="game-muted">Bond</span>' + meterHtml(c.bond_xp, c.bond_next, true) + '<span class="game-muted">Atk ' + c.attack + ' · Def ' + c.defence + '</span></div>' +
          '<div class="game-card-foot"><span class="lesson-pips" aria-label="' + c.lessons + ' of ' + c.lessons_max + ' lessons">' + pips + '</span>' +
          '<span class="game-muted">' + c.skill_name + '</span></div>' +
          '<div class="game-card-acts">' +
          '<button type="button" class="game-btn-sm" data-choice="feed-' + c.slug + '">Feed</button>' +
          (i > 0
            ? '<button type="button" class="game-btn-sm" data-choice="lead-' + c.slug + '"' + (c.hp === 0 ? ' disabled' : '') + '>Lead</button>'
            : '') +
          '</div></div></div>';
      });
      html += '</div>';
      if (v.sanctuary.length > 0) {
        html += '<p class="game-subhead">Sanctuary</p><div class="game-chip-row">';
        v.sanctuary.forEach(function (s) {
          html += '<button type="button" class="game-btn-sm" data-choice="swap-in-' + s.slug + '">' + sigilHtml(s.distinctive, 11) + ' ' + s.name + ' · Lv.' + s.level + '</button>';
        });
        html += '</div>';
      }
      return html;
    }
    if (v.menu_tab === 1) {
      var out = '<div class="game-bag-list">';
      v.items.forEach(function (it) {
        out +=
          '<div class="game-bag-row"><span><strong>' + it.name + '</strong> ×' + it.qty +
          ' — <span class="game-muted">' + it.desc + '</span></span>' +
          (it.qty > 0 && it.id !== 'Tidestone'
            ? '<button type="button" class="game-btn-sm" data-choice="use-' + slug(it.name) + '">Use</button>'
            : '') +
          '</div>';
      });
      if (v.abilities.length > 0) {
        out += '<p class="game-subhead">Abilities</p><p class="game-muted">' + v.abilities.join(' · ') + '</p>';
      }
      if (v.key_items.length > 0) {
        out += '<p class="game-subhead">Key Items</p><ul class="game-key-list">';
        v.key_items.forEach(function (k) {
          out += '<li><strong>' + k.name + '</strong> — <span class="game-muted">' + k.desc + '</span></li>';
        });
        out += '</ul>';
      }
      return out + '</div>';
    }
    if (v.menu_tab === 2) {
      // The arrow keys can stop at this page of the menu. The drawer holds the rest.
      return '<p class="game-muted">' + v.seen_count + '/64 seen · ' + v.befriend_count + '/64 befriended</p>' +
        '<div class="game-chip-row"><button type="button" class="game-btn-sm" data-choice="bestiary">Bestiary</button></div>';
    }
    var jh = worldGraphHtml(v);
    var rail = '<div class="beat-rail" aria-label="' + v.beats_visited + ' of 12">';
    v.beats.forEach(function (b) {
      rail += '<span class="beat-pip' + (b.visited ? ' is-done' : '') + (b.current ? ' is-cur' : '') + '"></span>';
    });
    rail += '</div>';
    jh += rail + '<ol class="game-journal">';
    v.beats.forEach(function (b) {
      if (!b.visited && !b.current) return;
      jh += '<li class="' + (b.visited ? 'is-done' : '') + (b.current ? ' is-cur' : '') + '">' +
        '<strong>' + b.label + '</strong> — <span class="game-muted">' + b.summary + '</span>' +
        '</li>';
    });
    jh += '</ol><p class="game-subhead">The Roundel</p><p class="game-hum">' + v.hum + '</p>';
    jh += '<p class="game-subhead">Paths</p>';
    if (v.decisions.length === 0) {
      return jh + '<p class="game-empty">None yet.</p>';
    }
    // One line per conversation: answers given in a row at one place belong together.
    var talks = [];
    v.decisions.forEach(function (d) {
      var last = talks[talks.length - 1];
      if (last && last.place === d.place && last.unpicked === d.unpicked) last.choices.push(d.choice);
      else talks.push({ place: d.place, unpicked: d.unpicked, choices: [d.choice] });
    });
    jh += '<ul class="game-decisions">';
    talks.forEach(function (t) {
      jh += '<li' + (t.unpicked ? ' class="is-unpicked"' : '') + '><strong>' + t.place + '</strong> — ' +
        '<span class="game-muted">' + t.choices.join(' · ') + (t.unpicked ? ' (unpicked)' : '') + '</span></li>';
    });
    return jh + '</ul>';
  }

  function wireMenuPanel(panel) {
    panel.querySelectorAll('[data-choice]').forEach(function (btn) {
      btn.addEventListener('click', function () { choose(btn.dataset.choice); });
    });
  }

  // Keyboard support (only captures game keys when not inside header/footer/inputs)
  window.addEventListener('keydown', function (e) {
    if (cabinetEl) cabinetEl.classList.remove('is-pad');
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // The Bestiary's keys are its own, down to the Esc that has just closed it.
    if (dex && (dex.isOpen() || (e.target.closest && e.target.closest('#strata-dex')))) return;
    if (isTheatre && e.key === 'Escape' && !(padPanel && padPanel.isOpen())) {
      e.preventDefault();
      leaveFull();
      return;
    }
    if (!engine || !view) return;
    if (padPanel && padPanel.isOpen()) {
      if (e.key === 'Escape') padPanel.escape();
      return;
    }
    var tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.target && e.target.closest && e.target.closest('header, footer, .site-nav')) return;

    var key = e.key;
    var cmd = null;
    if (key === 'ArrowUp' || key === 'w' || key === 'W') cmd = { Move: 'Up' };
    else if (key === 'ArrowDown' || key === 's' || key === 'S') cmd = { Move: 'Down' };
    else if (key === 'ArrowLeft' || key === 'a' || key === 'A') cmd = { Move: 'Left' };
    else if (key === 'ArrowRight' || key === 'd' || key === 'D') cmd = { Move: 'Right' };
    else if (key === 'Enter' || key === ' ' || key === 'z' || key === 'Z') {
      if ((tag === 'BUTTON' || tag === 'A') && (key === 'Enter' || key === ' ')) return;
      cmd = 'Confirm';
    } else if (key === 'Escape' || key === 'x' || key === 'X') cmd = 'Cancel';
    else if (key === 'm' || key === 'M') cmd = 'OpenMenu';
    else if (key === 'b' || key === 'B') {
      e.preventDefault(); // or the letter lands in the filter
      openDex();
      return;
    }
    else if (/^[1-9]$/.test(key) && view.dialogue && view.dialogue.choices.length >= +key) cmd = { Select: +key - 1 };

    if (cmd) {
      if (view.mode === 'title' && cmd !== 'Confirm') {
        if (cmd.Move === 'Left' || cmd.Move === 'Right') {
          e.preventDefault();
          titleTurn.step(cmd.Move === 'Left' ? -1 : 1);
          render();
        }
        return;
      }
      e.preventDefault();
      if (view.mode === 'title' && cmd === 'Confirm') startRun();
      else dispatch(cmd);
    }
  });

  // Controllers. The Gamepad API has no button events, so while one is connected
  // it is read every frame; with none, nothing runs. What a button means is
  // decided in strata-pad.js. This part only carries it out.
  var padReaders = {};
  var padFrame = 0;
  var padShown = null;

  function connectedPads() {
    try {
      return Array.prototype.filter.call(navigator.getGamepads(), function (p) { return p && p.connected; });
    } catch (e) {
      return []; // No Gamepad API here, or the page may not use it.
    }
  }

  function screenName() {
    if (dex && dex.isOpen()) return 'bestiary';
    if (padPanel.isOpen()) return 'settings';
    return view ? view.mode : null;
  }

  function padScope() {
    var parts = dex && dex.isOpen() ? [dex.el] : padPanel.isOpen() ? [padPanel.el] : [saveBtn.parentNode, actionsEl, menuPanelEl];
    var found = [];
    parts.forEach(function (part) {
      part.querySelectorAll('button:enabled, .pad-family').forEach(function (el) {
        if (el.offsetParent) found.push(el);
      });
    });
    return found;
  }

  function padFocused(scope) {
    var at = document.activeElement;
    return scope.indexOf((at && at.closest('.pad-family')) || at);
  }

  function pagePane() {
    return isTheatre ? cabinetEl : window;
  }

  // Upright, the buttons lie over the foot of the page. The browser does not know
  // that, so bring a control out from under them, and move no further than that.
  function focusControl(el) {
    if (!el) return;
    var isOver = deckEl.offsetHeight > 0 && !(dex && dex.isOpen()); // the drawer lies over the buttons
    (el.querySelector('input') || el).focus({ preventScroll: isOver });
  }

  // Tab and assistive navigation need the same clearance as a controller.
  cabinetEl.addEventListener('focusin', function (e) {
    if (!deckEl.offsetHeight || deckEl.contains(e.target) || (dex && dex.el.contains(e.target))) return;
    var foot = deckEl.getBoundingClientRect();
    var box = e.target.getBoundingClientRect();
    var top = parseFloat(getComputedStyle(cabinetEl).scrollMarginTop) || 8;
    if (box.bottom + 8 > foot.top) pagePane().scrollBy({ top: box.bottom + 8 - foot.top, behavior: 'instant' });
    else if (box.top < top) pagePane().scrollBy({ top: box.top - top, behavior: 'instant' });
  });

  // Where the screen puts a controller's focus: on the choice it already favours.
  function focusFavoured() {
    if (dex && dex.isOpen()) focusControl(dex.favourite());
    else if (padPanel.isOpen()) focusControl(padPanel.el.querySelector('.pad-family:has(:checked)'));
    else focusControl(actionsEl.querySelector('.is-active, .is-accent') || actionsEl.querySelector('button:enabled'));
  }

  function moveFocus(dir) {
    var scope = padScope();
    var at = padFocused(scope);
    if (at < 0) return focusFavoured();
    var next = window.StrataPad.nextBox(scope.map(function (el) { return el.getBoundingClientRect(); }), at, dir);
    if (next >= 0) {
      focusControl(scope[next]);
      if (audio) audio.cue('move', { degree: next % 8 });
    } else if (dir === 'Up' || dir === 'Down') {
      // Whichever of these is scrolling: the Bestiary, an open menu, or the page.
      var pane = dex && dex.isOpen() ? dex.body : getComputedStyle(menuPanelEl).overflowY === 'auto' && !menuPanelEl.hidden ? menuPanelEl : pagePane();
      pane.scrollBy(0, dir === 'Up' ? -120 : 120);
    }
  }

  function runPadCommand(cmd) {
    if (cmd.game) {
      // Walking rebuilds the action bar at every step. Focus left there would
      // pull the page down to it each time.
      if (view.mode === 'overworld' && actionsEl.contains(document.activeElement)) document.activeElement.blur();
      dispatch(cmd.game);
    } else if (cmd.ui === 'Focus') moveFocus(cmd.dir);
    else if (cmd.ui === 'Press') {
      if (padFocused(padScope()) >= 0) document.activeElement.click();
      else focusFavoured();
    } else if (cmd.ui === 'Bestiary') {
      if (dex && dex.isOpen()) dex.close();
      else openDex();
    } else if (cmd.ui === 'Back') {
      if (dex && dex.isOpen()) dex.back();
      else if (view.battle.outcome !== 'ongoing') dispatch('Cancel');
      else if (battleSub !== 'root') {
        battleSub = 'root';
        if (audio) audio.cue('back');
        syncUI();
      } else {
        // Point at Flee, but leave the choice to Confirm.
        focusControl(Array.from(actionsEl.children).find(function (b) { return b.textContent === 'Flee'; }));
      }
    } else if (cmd.ui === 'Save') saveBtn.click();
    else if (cmd.ui === 'Sound') muteBtn.click();
    else if (cmd.ui === 'Controls') padPanel.toggle();
  }

  function settlePads() {
    Object.keys(padReaders).forEach(function (k) { padReaders[k].settle(); });
    if (deckReader) deckReader.settle();
  }

  // Everywhere but the open country, a controller works by the focused control.
  function showPadFocus() {
    if (screenName() !== 'overworld' && padFocused(padScope()) < 0) focusFavoured();
  }

  function readPad(pad, now) {
    var reader = padReaders[pad.index] || (padReaders[pad.index] = window.StrataPad.createReader());
    var screen = screenName();
    var news = reader.read(pad, padPanel.mapFor(pad), now, window.StrataPad.paceFor(screen));
    if (!news.pressed.length && !news.actions.length) return;
    if (!document.hasFocus() || !view) return;
    padShown = pad;
    if (audio) audio.wake(); // in browsers where a controller's button counts as a touch
    cabinetEl.classList.add('is-pad');
    if (padPanel.isListening()) {
      if (news.pressed.length) {
        padPanel.bind(news.pressed[0]);
        reader.settle();
      }
      return;
    }
    runPadActions(news.actions, screen);
  }

  function runPadActions(actions, screen) {
    for (var i = 0; i < actions.length; i++) {
      if (screen === 'title' && (actions[i] === 'left' || actions[i] === 'right')) {
        titleTurn.step(actions[i] === 'left' ? -1 : 1);
        render();
      }
      var cmd = window.StrataPad.commandFor(actions[i], screen);
      if (cmd) runPadCommand(cmd);
      if (screenName() !== screen) {
        // A direction held into a new scene must not choose anything there.
        settlePads();
        break;
      }
    }
    showPadFocus();
  }

  function pollPads(now) {
    padFrame = 0;
    var pads = connectedPads();
    Object.keys(padReaders).forEach(function (k) {
      if (!pads.some(function (p) { return String(p.index) === k; })) delete padReaders[k];
    });
    var was = padShown;
    padShown = pads.find(function (p) { return was && p.index === was.index; }) || pads[0] || null;
    if (Boolean(was) !== Boolean(padShown) && !padPanel.isOpen()) {
      statusEl.textContent = padShown ? 'Controller connected.' : 'Controller disconnected.';
      if (padShown && view && document.hasFocus() && document.activeElement === document.body) {
        cabinetEl.classList.add('is-pad');
        showPadFocus();
      }
    }
    if (pads.length) padFrame = window.requestAnimationFrame(pollPads);
    pads.forEach(function (pad) { readPad(pad, now); });
    var down = [];
    if (padShown) {
      padShown.buttons.forEach(function (b, i) { if (b.pressed || b.value >= 0.5) down.push(i); });
    }
    padPanel.show(padShown, down);
  }

  if (padPanel) {
    var startPads = function () {
      if (!padFrame) padFrame = window.requestAnimationFrame(pollPads);
    };
    window.addEventListener('gamepadconnected', startPads);
    window.addEventListener('gamepaddisconnected', startPads);
    window.addEventListener('pointerdown', function (e) {
      if (deckEl.contains(e.target)) return;
      cabinetEl.classList.remove('is-pad');
      isAstray = true;
    });
    startPads();
  }

  // The on-screen buttons are one more controller (strata-touch.js). They are read
  // at each touch, so a quick tap is never missed, and every frame while held.
  var deck = null;
  var deckReader = null;
  var deckFrame = 0;
  var deckButtons = deckEl.querySelectorAll('[data-deck]');
  var coarseQuery = window.matchMedia('(pointer: coarse)');
  var isPlaced = false;
  var isAstray = false; // something other than these buttons was touched last

  // Once for each way the phone is held, the first press brings all of it on screen.
  function bringIntoView() {
    if (deckEl.hidden || padPanel.isOpen()) return;
    isPlaced = true;
    if (isTheatre) {
      cabinetEl.scrollTop = 0;
      return;
    }
    cabinetEl.scrollIntoView({ behavior: 'instant' });
  }

  function readDeck(now) {
    window.cancelAnimationFrame(deckFrame);
    deckButtons.forEach(function (btn) {
      btn.classList.toggle('is-down', deck.isDown(btn.dataset.deck));
    });
    var screen = screenName();
    var actions = deckReader.read(deck.pad(), window.StrataTouch.MAP, now, window.StrataPad.paceFor(screen)).actions;
    if (deck.isTouched()) deckFrame = window.requestAnimationFrame(readDeck);
    if (!actions.length || !view) return;
    cabinetEl.classList.add('is-pad');
    // Save, tapped a moment ago, still has the focus. A must not press it again.
    if (isAstray && saveBtn.parentNode.contains(document.activeElement)) document.activeElement.blur();
    isAstray = false;
    // A finger may have left no control focused. A then presses the favoured one.
    if (actions.indexOf('confirm') >= 0) showPadFocus();
    runPadActions(actions, screen);
  }

  function steerDeck(e) {
    var box = dpadEl.getBoundingClientRect();
    deck.steer(e.pointerId,
      (e.clientX - box.left) / box.width * 2 - 1,
      (e.clientY - box.top) / box.height * 2 - 1);
  }

  function liftDeck(e) {
    if (!deck.tracks(e.pointerId)) return;
    deck.release(e.pointerId);
    readDeck(performance.now());
  }

  function dropDeck() {
    deck.clear();
    readDeck(performance.now());
  }

  function syncDeck() {
    var shown = window.StrataTouch.isShown(padPanel.touch(), coarseQuery.matches);
    deckEl.hidden = !shown;
    cabinetEl.classList.toggle('has-deck', shown);
    dropDeck();
    fitStage();
  }

  if (padPanel && window.StrataTouch) {
    deck = window.StrataTouch.createDeck();
    deckReader = window.StrataPad.createReader();
    deckEl.addEventListener('pointerdown', function (e) {
      var btn = e.target.closest('[data-deck]');
      var onPad = dpadEl.contains(e.target);
      if ((!btn && !onPad) || e.button > 0) return;
      (onPad ? dpadEl : btn).setPointerCapture(e.pointerId);
      if (onPad) steerDeck(e);
      else deck.press(e.pointerId, btn.dataset.deck);
      readDeck(performance.now());
      if (!isPlaced) bringIntoView();
    });
    deckEl.addEventListener('pointermove', function (e) {
      if (!deck.tracks(e.pointerId)) return;
      // Capture keeps the original target even while the thumb slides.
      if (e.target === dpadEl) steerDeck(e);
      else if (e.target.matches('.deck-a, .deck-b')) {
        var under = document.elementFromPoint(e.clientX, e.clientY);
        var btn = under && under.closest('[data-deck]');
        deck.slide(e.pointerId, btn && btn.dataset.deck);
      } else return;
      readDeck(performance.now());
    });
    deckEl.addEventListener('pointerup', liftDeck);
    deckEl.addEventListener('pointercancel', liftDeck);
    deckEl.addEventListener('lostpointercapture', liftDeck);
    // Keyboard and assistive clicks have no preceding pointerdown.
    deckEl.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-deck]');
      if (!btn || e.detail !== 0) return;
      deck.press('click', btn.dataset.deck);
      readDeck(performance.now());
      deck.release('click');
      readDeck(performance.now());
    });
    // A press must not take the focus from the choice it is about, nor wake the
    // browser's own gestures: selection, the magnifier, the long-press menu.
    ['mousedown', 'touchstart', 'contextmenu'].forEach(function (type) {
      deckEl.addEventListener(type, function (e) { e.preventDefault(); }, { passive: false });
    });
    window.addEventListener('blur', dropDeck);
    document.addEventListener('visibilitychange', dropDeck);
    document.addEventListener('strata:touchchange', syncDeck);
    document.addEventListener('strata:padopen', dropDeck);
    coarseQuery.addEventListener('change', syncDeck);
    window.matchMedia('(orientation: landscape)').addEventListener('change', function () {
      isPlaced = false;
      dropDeck();
    });
    syncDeck();
  }

  // Full screen. The game takes the whole viewport first (theatre mode), then asks
  // for the screen itself. An iPhone's Safari has no way to ask, and any browser may
  // refuse; the game then stays in theatre mode, which looks the same inside the page.
  var isTheatre = false;
  var nativeFull = false;
  var covered = [];
  var locked = false;

  function fullElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  function setTheatre(on) {
    if (isTheatre === on) return;
    if (deck) dropDeck();
    isTheatre = on;
    cabinetEl.classList.toggle('is-theatre', on);
    fullBtn.textContent = on ? 'Exit' : 'Full Screen';
    // Restore only the siblings we disabled ourselves.
    if (on) {
      for (var el = cabinetEl; el !== document.body; el = el.parentNode) {
        Array.prototype.forEach.call(el.parentNode.children, function (other) {
          if (other === el || other.inert) return;
          covered.push(other);
          other.inert = true;
        });
      }
      if (!cabinetEl.contains(document.activeElement)) fullBtn.focus({ preventScroll: true });
    } else {
      covered.forEach(function (other) { other.inert = false; });
      covered = [];
    }
    fitStage();
    if (!on) cabinetEl.scrollIntoView({ behavior: 'instant' });
  }

  async function enterFull() {
    setTheatre(true);
    var ask = cabinetEl.requestFullscreen || cabinetEl.webkitRequestFullscreen;
    if (!ask || !(document.exitFullscreen || document.webkitExitFullscreen)) return;
    try {
      await ask.call(cabinetEl, { navigationUI: 'hide' });
    } catch (e) {}
  }

  async function leaveFull() {
    if (fullElement() !== cabinetEl) return setTheatre(false);
    nativeFull = true; // The first change event may still be queued.
    // A refused exit leaves the native screen up. Keep Exit available to retry.
    var exit = document.exitFullscreen || document.webkitExitFullscreen;
    try {
      await exit.call(document);
    } catch (e) {
      if (fullElement() !== cabinetEl) fullChanged();
    }
  }

  function unlockLandscape() {
    if (!locked) return;
    locked = false;
    try { screen.orientation.unlock(); } catch (e) {}
  }

  async function lockLandscape() {
    try {
      await screen.orientation.lock('landscape');
      locked = true;
      if (!nativeFull) unlockLandscape(); // Exit won the race.
    } catch (e) {} // Unsupported or refused: follow the device.
  }

  function fullChanged() {
    var active = fullElement() === cabinetEl;
    if (nativeFull === active) return; // Some browsers send both events.
    nativeFull = active;
    if (!active) {
      unlockLandscape();
      setTheatre(false);
    } else if (isTheatre) {
      lockLandscape();
    } else {
      // Exit was tapped before the request finished. Keep an exit control
      // available even if the browser refuses to undo the late entry.
      setTheatre(true);
      leaveFull();
    }
  }

  fullBtn.addEventListener('click', function () {
    if (isTheatre) leaveFull();
    else enterFull();
  });
  // Esc, a back gesture, and Exit all end here.
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(function (type) {
    document.addEventListener(type, fullChanged);
  });

  if (dex && dexBtn) {
    dexBtn.addEventListener('click', openDex);
    // A direction held as it opens or closes must not go on into what is there next.
    document.addEventListener('strata:dexchange', function () {
      settlePads();
      if (deck) dropDeck();
    });
  }

  if (saveBtn) {
    saveBtn.addEventListener('click', function () {
      persistSave(false);
    });
  }

  // The hush. It shows the sigil of whichever has the room, Sonus or Silentium, and
  // its word is its state, so it is not also a pressed button.
  function syncMuteUI() {
    var kind = audio.isMuted() ? 'Silentium' : 'Sonus';
    muteBtn.textContent = '';
    if (window.RastreusDex) muteBtn.appendChild(window.RastreusDex.sigil(kind, 7));
    muteBtn.appendChild(document.createTextNode(audio.isMuted() ? 'Muted' : 'Sound'));
  }
  if (muteBtn && audio) {
    muteBtn.addEventListener('click', function () { audio.setMuted(!audio.isMuted()); });
    // It can also be hushed from another tab.
    document.addEventListener('strata:soundchange', syncMuteUI);
    syncMuteUI();
  }

  function refreshColors() {
    readColors();
    render();
  }
  document.addEventListener('rastreus:themechange', refreshColors);
  // WebKit can run deferred scripts before the stylesheets have applied.
  // A first sample then gives the same default ink for paper and drawing.
  window.addEventListener('load', refreshColors, { once: true });

  if (stageEl) {
    stageEl.addEventListener('click', function () {
      if (view && view.mode === 'title') startRun();
    });
  }

  function startLoop() {
    if (animTimer) {
      window.clearInterval(animTimer);
      animTimer = 0;
    }
    if (!isReduced && inViewport && !document.hidden) {
      animTimer = window.setInterval(function () {
        if (document.hidden || !inViewport) return;
        render();
      }, 320);
    }
    var seen = !isReduced && inViewport && !document.hidden;
    titleTurn.run(Boolean(seen && view && view.mode === 'title'));
    if (arrival) arrival.run(seen);
  }

  // Boot WASM
  readColors();
  checkSavedGame();
  window.StrataReady = window.StrataWasm.load('game/web/strata.wasm')
    .then(function (api) {
      engine = api;
      view = engine.init(nextSeed);
      lastMapId = view.map.id;
      lastBeatCount = view.beats_visited;
      render();
      syncUI();
      startLoop();
      // Expose the same input and restore paths for browser walkthroughs.
      window.StrataGame = {
        view: function () { return view; },
        step: function (cmd) { dispatch(cmd); return view; },
        save: function () { return engine.save(); },
        load: restore,
        // For webmcp.js: the same screen, choices, and saves the player has.
        screen: screenName,
        camera: camera,
        choices: offered,
        choose: choose,
        begin: function (seed) { beginRun(seed === undefined ? nextSeed : seed); },
        persist: function () { return persistSave(false); }
      };
      return window.StrataGame;
    })
    .catch(function (err) {
      if (statusEl) statusEl.textContent = 'Could not load game module: ' + err.message;
      console.error(err);
      return null;
    });
})();
