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
  var dexBtn = document.getElementById('strata-dex-open');

  var reducedQuery = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
  var isReduced = reducedQuery ? reducedQuery.matches : false;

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
      startLoop();
      render();
    });
  }

  var bayer4 = [
    0, 8, 2, 10,
    12, 4, 14, 6,
    3, 11, 1, 9,
    15, 7, 13, 5
  ];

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
  var animTick = 0;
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
    actionsEl.appendChild(makeBtn('New Journey', startRun, { accent: first }));
    actionsEl.appendChild(field);
    actionsEl.appendChild(makeBtn('Another Seed', function () {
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
    if (window.StrataAudio) window.StrataAudio.unlock();
    var res = engine.step(cmd);
    if (view.mode === 'title' || res.events.events.includes('new_game')) statusEl.textContent = '';
    view = res.view;
    if (window.StrataAudio && res.events && res.events.sounds) {
      for (var i = 0; i < res.events.sounds.length; i++) {
        window.StrataAudio.play(res.events.sounds[i]);
      }
    }
    if (view.mode !== 'battle') {
      battleSub = 'root';
    }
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
    render();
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

  function drawTile(ch, sx, sy, mapX, mapY, region) {
    ctx.fillStyle = colors.bg;
    ctx.fillRect(sx, sy, TILE, TILE);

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
        // Crisp pixel tree
        ctx.fillStyle = colors.ink;
        ctx.fillRect(sx + 6, sy + 2, 20, 14);
        ctx.fillRect(sx + 2, sy + 6, 28, 12);
        ctx.fillStyle = colors.bg;
        ctx.fillRect(sx + 10, sy + 6, 4, 2);
        ctx.fillRect(sx + 18, sy + 10, 4, 2);
        ctx.fillStyle = colors.ink;
        ctx.fillRect(sx + 12, sy + 18, 8, 12);
      }
    } else if (ch === '~') {
      // Bayer-dithered tide wave
      var phase = isReduced ? 0 : (animTick % 4);
      ctx.fillStyle = colors.bgSoft;
      ctx.fillRect(sx, sy, TILE, TILE);
      ctx.fillStyle = colors.ink;
      for (var wy = 0; wy < 8; wy++) {
        for (var wx = 0; wx < 8; wx++) {
          var threshold = bayer4[((wy + phase) % 4) * 4 + ((wx + mapX) % 4)] / 16;
          var wave = region === 'The Sky' ? 0.25 : 0.42;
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
      // Wild grass / spores / quiet rim moss
      ctx.fillStyle = colors.bgSoft;
      ctx.fillRect(sx, sy, TILE, TILE);
      ctx.fillStyle = colors.inkSoft;
      var sway = isReduced ? 0 : ((animTick + mapX + mapY) % 2);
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
      ctx.strokeStyle = colors.accent;
      ctx.lineWidth = 2;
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

    // Slow Bayer tide band across bottom (kept clear of subtitle)
    var phase = isReduced ? 1.4 : animTick * 0.25;
    for (var y = 224; y < VIEW_H; y += 8) {
      for (var x = 0; x < VIEW_W; x += 8) {
        var nx = (x / VIEW_W) * 2 - 1;
        var ny = (y - 224) / (VIEW_H - 224);
        var swell = 0.26 + ny * 0.62 + 0.16 * Math.sin(nx * 3.5 + phase);
        var th = bayer4[((y / 8) % 4) * 4 + ((x / 8) % 4)] / 16;
        if (swell > th) {
          ctx.fillStyle = swell > 0.92 ? colors.accent : colors.ink;
          ctx.fillRect(x, y, 8, 8);
        }
      }
    }

    // Mola Strata emblem frame
    var mola = getSprite('avatar.svg', true);
    ctx.fillStyle = colors.bg;
    ctx.fillRect(178, 18, 124, 124);
    ctx.strokeStyle = colors.line;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(178, 18, 124, 124);
    if (mola) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(mola, 180, 20, 120, 120);
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = colors.ink;
    ctx.font = 'italic 600 32px "Cormorant Garamond", Georgia, serif';
    ctx.fillText('Strata', VIEW_W / 2, 178);
    ctx.font = '600 11px "Manrope", sans-serif';
    ctx.fillStyle = colors.inkSoft;
    ctx.fillText('THE SLEEPING MOLA', VIEW_W / 2, 200);
  }

  // A decision mark: three small stones, the top one warm
  function drawMark(x, y) {
    ctx.fillStyle = colors.bg;
    ctx.fillRect(x + 4, y + 4, 24, 26);
    ctx.fillStyle = colors.ink;
    ctx.fillRect(x + 6, y + 22, 20, 6);
    ctx.fillRect(x + 9, y + 14, 14, 6);
    ctx.fillStyle = colors.accent;
    ctx.fillRect(x + 12, y + 6, 8, 6);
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

    // Entities (chests, NPCs & decision marks)
    var bob = isReduced ? 0 : (animTick % 2);
    for (var i = 0; i < map.entities.length; i++) {
      var e = map.entities[i];
      if (!e.active) continue;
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
      } else if (e.kind === 'npc' && e.svg_file) {
        var sp = getSprite(e.svg_file, false);
        ctx.fillStyle = colors.bg;
        ctx.fillRect(ex + 1, ey + 1, TILE - 2, TILE - 2);
        ctx.strokeStyle = colors.line;
        ctx.lineWidth = 1;
        ctx.strokeRect(ex + 0.5, ey + 0.5, TILE - 1, TILE - 1);
        if (sp) {
          ctx.drawImage(sp, ex + 2, ey + 2 + (i % 2 === 0 ? bob : 0), TILE - 4, TILE - 4);
        } else {
          ctx.fillStyle = colors.ink;
          ctx.fillRect(ex + 10, ey + 10, 12, 12);
        }
        if (e.beckons) {
          // One terracotta pixel: there is more to say here than usual
          ctx.fillStyle = colors.bg;
          ctx.fillRect(ex + 22, ey, 10, 10);
          ctx.fillStyle = colors.accent;
          ctx.fillRect(ex + 24, ey + 2, 6, 6);
        }
      }
    }

    // Hero
    drawHero((view.player_x - camX) * TILE, (view.player_y - camY) * TILE, view.facing, bob);

    // Compact top HUD bar
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, VIEW_W, 24);
    ctx.fillStyle = colors.line;
    ctx.fillRect(0, 23, VIEW_W, 1);
    ctx.textAlign = 'left';
    ctx.font = '600 11px "Manrope", sans-serif';
    ctx.fillStyle = colors.ink;
    ctx.fillText(map.name.toUpperCase(), 10, 16);
    ctx.textAlign = 'right';
    ctx.fillStyle = colors.inkSoft;
    ctx.fillText(
      'HP ' + view.hp + '/' + view.max_hp +
      '  SP ' + view.sp + '/' + view.max_sp +
      '  LV ' + view.level +
      '  BEAT ' + view.current_beat_index + '/12',
      VIEW_W - 10, 16
    );

    if (view.toast) {
      ctx.font = '500 11px "Manrope", sans-serif';
      var tl = wrapText(view.toast, VIEW_W - 48).slice(0, 3);
      var th = 12 + tl.length * 14;
      ctx.fillStyle = colors.bg;
      ctx.fillRect(10, VIEW_H - 8 - th, VIEW_W - 20, th);
      ctx.strokeStyle = colors.ink;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(10, VIEW_H - 8 - th, VIEW_W - 20, th);
      ctx.textAlign = 'center';
      ctx.fillStyle = colors.ink;
      for (var t = 0; t < tl.length; t++) {
        ctx.fillText(tl[t], VIEW_W / 2, VIEW_H - th + 9 + t * 14);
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
    ctx.font = 'italic 600 15px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = colors.accent;
    ctx.fillText(d.speaker, tx, by + 22);

    ctx.font = '400 12px "Manrope", sans-serif';
    ctx.fillStyle = colors.ink;
    var lines = wrapText(d.text, bx + bw - tx - 16);
    for (var i = 0; i < Math.min(lines.length, 4); i++) {
      ctx.fillText(lines[i], tx, by + 44 + i * 16);
    }

    ctx.textAlign = 'right';
    ctx.font = '600 10px "Manrope", sans-serif';
    ctx.fillStyle = colors.inkFaint;
    if (d.choices && d.choices.length > 0) {
      ctx.fillText('CHOOSE BELOW', bx + bw - 12, by + bh - 10);
    } else if (d.has_more) {
      ctx.fillText('CONTINUE ▸', bx + bw - 12, by + bh - 10);
    } else {
      ctx.fillText('OK', bx + bw - 12, by + bh - 10);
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
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // Subtle dithered ground line
    ctx.fillStyle = colors.line;
    ctx.fillRect(0, 174, VIEW_W, 1);

    // Enemy plate
    var sprite = getSprite(b.enemy_svg, true);
    var wobble = isReduced || b.outcome !== 'ongoing' ? 0 : (animTick % 2) * 2;
    ctx.fillStyle = colors.bg;
    ctx.fillRect(176, 26 + wobble, 128, 128);
    ctx.strokeStyle = b.trust >= b.trust_needed ? colors.accent : colors.ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(176, 26 + wobble, 128, 128);
    if (sprite) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sprite, 176, 26 + wobble, 128, 128);
    }

    // Enemy info (left)
    ctx.textAlign = 'left';
    ctx.font = 'italic 600 18px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = colors.ink;
    ctx.fillText(b.enemy_name, 16, 40);
    ctx.font = '600 10px "Manrope", sans-serif';
    ctx.fillStyle = colors.inkSoft;
    ctx.fillText(b.distinctive.toUpperCase() + '  ·  LV ' + b.enemy_level, 16, 56);

    ctx.fillStyle = colors.ink;
    ctx.fillText('HP ' + b.enemy_hp + '/' + b.enemy_max_hp, 16, 76);
    ctx.textAlign = 'right';
    ctx.fillStyle = colors.inkFaint;
    ctx.fillText(b.temperament.toUpperCase(), 156, 76);
    ctx.textAlign = 'left';
    drawBar(16, 82, 140, 10, b.enemy_hp / b.enemy_max_hp, colors.ink);

    ctx.fillStyle = b.trust >= b.trust_needed ? colors.accent : colors.inkSoft;
    ctx.fillText('TRUST ' + b.trust + '/' + b.trust_needed, 16, 108);
    drawBar(16, 114, 140, 10, b.trust / b.trust_needed, colors.accent);

    if (b.preferred_acts && b.preferred_acts.length > 0) {
      ctx.font = '500 10px "Manrope", sans-serif';
      ctx.fillStyle = colors.inkFaint;
      ctx.fillText('Likes: ' + b.preferred_acts.join(', '), 16, 140);
    }

    // Hero + Lead companion (right)
    ctx.textAlign = 'right';
    ctx.font = '600 10px "Manrope", sans-serif';
    ctx.fillStyle = colors.ink;
    ctx.fillText('YOU  LV ' + view.level, VIEW_W - 16, 38);
    ctx.fillStyle = colors.inkSoft;
    ctx.fillText('HP ' + view.hp + '/' + view.max_hp, VIEW_W - 16, 54);
    drawBar(VIEW_W - 156, 60, 140, 10, view.hp / view.max_hp, colors.ink);
    ctx.fillText('SP ' + view.sp + '/' + view.max_sp, VIEW_W - 16, 86);
    drawBar(VIEW_W - 156, 92, 140, 10, view.sp / view.max_sp, colors.inkSoft);

    if (view.party && view.party.length > 0) {
      var lead = view.party[0];
      var lspr = getSprite(lead.svg_file, true);
      ctx.strokeStyle = colors.line;
      ctx.lineWidth = 1;
      ctx.strokeRect(VIEW_W - 68, 112, 52, 52);
      if (lspr) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(lspr, VIEW_W - 66, 114, 48, 48);
      }
      ctx.font = '500 10px "Manrope", sans-serif';
      ctx.fillStyle = colors.ink;
      ctx.fillText(lead.name, VIEW_W - 76, 124);
      ctx.fillStyle = colors.inkSoft;
      ctx.fillText(lead.distinctive + ' · Lv.' + lead.level, VIEW_W - 76, 138);
      ctx.fillStyle = colors.inkFaint;
      ctx.fillText('HP ' + lead.hp + '/' + lead.max_hp, VIEW_W - 76, 152);
      var cue = b.strikes === 'hard' ? 'Strikes hard' : b.struck === 'hard' ? 'Struck hard' : lead.mood;
      ctx.fillStyle = cue === lead.mood ? colors.inkFaint : colors.accent;
      ctx.fillText(cue, VIEW_W - 76, 165);
    }

    // A conversation is drawn over the log, so leave its place empty.
    if (view.dialogue) return;

    // Battle log panel
    ctx.fillStyle = colors.bgSoft;
    ctx.fillRect(14, 186, VIEW_W - 28, 118);
    ctx.strokeStyle = colors.ink;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(14, 186, VIEW_W - 28, 118);

    ctx.textAlign = 'left';
    ctx.font = '400 12px "Manrope", sans-serif';
    ctx.fillStyle = colors.ink;
    var y = 210;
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

    // Subtle Bayer border
    for (var x = 0; x < VIEW_W; x += 8) {
      if ((x / 8) % 2 === 0) {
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

  function render() {
    if (!view) return;
    if (view.mode === 'title') renderTitle();
    else if (view.mode === 'overworld' || view.mode === 'menu') renderOverworld();
    else if (view.mode === 'dialogue') renderDialogue();
    else if (view.mode === 'battle') renderBattle();
    else if (view.mode === 'victory') renderVictory();
  }

  function makeBtn(label, onClick, opts) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'game-btn' + (opts && opts.accent ? ' is-accent' : '') + (opts && opts.active ? ' is-active' : '');
    b.textContent = label;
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
      return function () { battleSub = sub; syncUI(); };
    }

    if (view.mode === 'title') {
      if (hasSavedGame) add('continue', 'Continue', loadSavedGame);
    } else if (view.mode === 'overworld') {
      add('interact', 'Interact', send('Confirm'), { accent: true });
      add('party', 'Party', send({ MenuTab: 0 }));
      add('bag', 'Bag', send({ MenuTab: 1 }));
      add('bestiary', 'Bestiary (' + view.seen_count + '/64)', openDex, { aside: true });
      add('journal', 'Journal (' + view.beats_visited + '/12)', send({ MenuTab: 3 }));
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
            add('use-' + slug(it.name), it.name + ' (' + it.qty + ')', function () {
              battleSub = 'root';
              dispatch({ BattleAction: { Item: it.id } });
            }, { accent: it.id === 'Tidestone' });
          }
        });
        add('back', 'Back', turnTo('root'));
      } else if (battleSub === 'swap') {
        view.party.slice(1).forEach(function (c, offset) {
          var idx = offset + 1;
          add('swap-' + c.slug, c.name + ' (' + c.distinctive + ', ' + c.hp + '/' + c.max_hp + ')', function () {
            battleSub = 'root';
            dispatch({ BattleAction: { SwapCompanion: idx } });
          }, { disabled: c.hp === 0 });
        });
        add('back', 'Back', turnTo('root'));
      } else {
        var canBefriend = bt.trust >= bt.trust_needed;
        if (bt.can_speak) add('speak', 'Speak', send({ BattleAction: 'Speak' }));
        add('fight', 'Fight', send({ BattleAction: 'Fight' }));
        add('act', 'Act', turnTo('act'), { accent: !canBefriend });
        add('befriend', 'Befriend (' + bt.trust + '/' + bt.trust_needed + ')', send({ BattleAction: 'Befriend' }), { accent: canBefriend });
        add('skill', 'Skill (4 SP)', send({ BattleAction: 'Skill' }), { disabled: view.sp < 4 });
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
      add('keep-exploring', 'Keep Exploring', send('ContinueAfterVictory'), { accent: true });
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
    if (metaEl) {
      metaEl.textContent =
        view.mode === 'title'
          ? ''
          : view.map.region + ' — ' + view.map.name + ' · Beat ' + view.current_beat_index + '/12: ' + view.current_beat_label;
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

  function renderMenuHtml(v) {
    if (v.menu_tab === 0) {
      if (v.party.length === 0) {
        return '<p class="game-empty">No companions yet. Visit Nautilus Cairn in Tide Village.</p>';
      }
      var html = '<div class="game-party-grid">';
      v.party.forEach(function (c, i) {
        html +=
          '<div class="game-card">' +
          '<img class="game-card-sprite" src="' + c.svg_file + '" alt="' + c.name + '" width="48" height="48" />' +
          '<div class="game-card-body">' +
          '<strong>' + c.name + '</strong>' + (i === 0 ? ' <span class="game-muted">· Leading</span>' : '') + ' ' +
          '<span class="game-muted">Lv.' + c.level + ' · ' + c.distinctive + ' · ' + c.mood + '</span>' +
          '<div class="game-muted">HP ' + c.hp + '/' + c.max_hp + ' · Attack ' + c.attack + ' · Defence ' + c.defence + '</div>' +
          '<div class="game-muted">Bond ' + c.bond_xp + '/' + c.bond_next + ' · Lessons ' + c.lessons + '/' + c.lessons_max + ' · ' + c.skill_name + '</div>' +
          '<div class="game-card-acts">' +
          '<button type="button" class="game-btn-sm" data-choice="feed-' + c.slug + '">Feed</button>' +
          (i > 0
            ? '<button type="button" class="game-btn-sm" data-choice="lead-' + c.slug + '"' + (c.hp === 0 ? ' disabled' : '') + '>Lead</button>'
            : '') +
          '</div></div></div>';
      });
      html += '</div>';
      if (v.sanctuary.length > 0) {
        html += '<p class="game-subhead">Sanctuary (' + v.sanctuary.length + ')</p><div class="game-chip-row">';
        v.sanctuary.forEach(function (s) {
          html += '<button type="button" class="game-btn-sm" data-choice="swap-in-' + s.slug + '">Swap in ' + s.name + ' (Lv.' + s.level + ' · ' + s.distinctive + ')</button>';
        });
        html += '</div>';
      }
      return html;
    }
    if (v.menu_tab === 1) {
      var out = '<div class="game-bag-list">';
      v.items.forEach(function (it) {
        out +=
          '<div class="game-bag-row"><span><strong>' + it.name + '</strong> x' + it.qty +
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
      return '<p class="game-muted">Seen ' + v.seen_count + '/64 · Befriended ' + v.befriend_count + '/64</p>' +
        '<div class="game-chip-row"><button type="button" class="game-btn-sm" data-choice="bestiary">Open the Bestiary</button></div>';
    }
    var jh = '<ol class="game-journal">';
    v.beats.forEach(function (b) {
      jh += '<li class="' + (b.visited ? 'is-done' : '') + (b.current ? ' is-cur' : '') + '">' +
        '<strong>' + b.label + '</strong>' +
        (b.visited ? ' — <span class="game-muted">' + b.summary + '</span>' : ' — <span class="game-muted">Unreached</span>') +
        '</li>';
    });
    jh += '</ol><p class="game-subhead">The Roundel</p><p class="game-hum">' + v.hum + '</p>';
    jh += '<p class="game-subhead">What you decided</p>';
    if (v.decisions.length === 0) {
      return jh + '<p class="game-empty">Nothing yet. Small stacks of stones mark places that want an answer.</p>';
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
      if (view.mode === 'title' && cmd !== 'Confirm') return;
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
    if (next >= 0) focusControl(scope[next]);
    else if (dir === 'Up' || dir === 'Down') {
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
    deckEl.addEventListener('pointerup', function (e) {
      liftDeck(e);
      // Phones allow sound from a finger lifting, not from one landing.
      if (window.StrataAudio) window.StrataAudio.unlock();
    });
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

  function syncMuteUI() {
    if (!muteBtn || !window.StrataAudio) return;
    var m = window.StrataAudio.isMuted();
    muteBtn.setAttribute('aria-pressed', m ? 'true' : 'false');
    muteBtn.textContent = m ? 'Sound Off' : 'Sound On';
  }
  if (muteBtn) {
    muteBtn.addEventListener('click', function () {
      if (!window.StrataAudio) return;
      window.StrataAudio.setMuted(!window.StrataAudio.isMuted());
      syncMuteUI();
    });
  }
  syncMuteUI();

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
    if (animTimer) window.clearInterval(animTimer);
    if (!isReduced) {
      animTimer = window.setInterval(function () {
        if (document.hidden) return;
        animTick++;
        render();
      }, 600);
    }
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
