/* strata-app.js — 1-bit canvas renderer, SVG sprite pipeline, and input controller for Strata. */
(function () {
  var canvas = document.getElementById('strata-canvas');
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');
  var SCALE = 2;
  canvas.width = 480 * SCALE;
  canvas.height = 320 * SCALE;
  ctx.scale(SCALE, SCALE);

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
  var liveEl = document.getElementById('strata-live');
  var deckEl = document.getElementById('strata-deck');
  var stageEl = document.getElementById('strata-stage');

  var reducedQuery = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
  var isReduced = reducedQuery ? reducedQuery.matches : false;
  if (reducedQuery && reducedQuery.addEventListener) {
    reducedQuery.addEventListener('change', function (e) {
      isReduced = e.matches;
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
  var colors = {
    bg: '#fcfcfa',
    bgSoft: '#f3f2ee',
    ink: '#161613',
    inkSoft: '#55554e',
    inkFaint: '#6e6d65',
    line: '#e3e1d8',
    accent: '#7a3b1e',
    accentSoft: '#f0e6dd'
  };
  var colorProbe = null;
  var themeEpoch = 0;

  function parseRgb(str, fallback) {
    var m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(str || '');
    if (m) return [parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10)];
    var h = /^#([0-9a-f]{6})$/i.exec(fallback || '#161613');
    if (h) {
      return [
        parseInt(h[1].slice(0, 2), 16),
        parseInt(h[1].slice(2, 4), 16),
        parseInt(h[1].slice(4, 6), 16)
      ];
    }
    return [22, 22, 19];
  }

  function readToken(prop, fallback) {
    if (!colorProbe) {
      colorProbe = document.createElement('span');
      colorProbe.setAttribute('aria-hidden', 'true');
      colorProbe.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;visibility:hidden;pointer-events:none;transition:none';
      (document.body || document.documentElement).appendChild(colorProbe);
    }
    colorProbe.style.color = 'var(' + prop + ')';
    var resolved = getComputedStyle(colorProbe).color;
    return resolved && resolved !== 'rgba(0, 0, 0, 0)' ? resolved : fallback;
  }

  function readColors() {
    var isDark = getComputedStyle(document.documentElement).getPropertyValue('--color-scheme').trim() === 'dark';
    colors.bg = readToken('--bg', isDark ? '#000000' : '#fcfcfa');
    colors.bgSoft = readToken('--bg-soft', isDark ? '#0e0e0c' : '#f3f2ee');
    colors.ink = readToken('--ink', isDark ? '#f0efe9' : '#161613');
    colors.inkSoft = readToken('--ink-soft', isDark ? '#b3b1a6' : '#55554e');
    colors.inkFaint = readToken('--ink-faint', isDark ? '#8f8d82' : '#6e6d65');
    colors.line = readToken('--line', isDark ? '#242420' : '#e3e1d8');
    colors.accent = readToken('--accent', isDark ? '#d89b6a' : '#7a3b1e');
    colors.accentSoft = readToken('--accent-soft', isDark ? '#211710' : '#f0e6dd');
    themeEpoch++;
    tintedCache = {};
  }

  // Lazy SVG sprite rasterizer & 1-bit token re-tint cache
  var rawImages = {};
  var rawLoading = {};
  var tintedCache = {};

  function getSprite(svgFile, opaqueBg) {
    if (!svgFile) return null;
    var key = svgFile + '|' + (opaqueBg ? 'bg' : 'tr') + '|' + themeEpoch;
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
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, size, size);
    octx.drawImage(img, 0, 0, size, size);
    var idata = octx.getImageData(0, 0, size, size);
    var d = idata.data;
    var inkRgb = parseRgb(colors.ink, '#161613');
    var bgRgb = parseRgb(colors.bg, '#fcfcfa');

    for (var i = 0; i < d.length; i += 4) {
      var lum = d[i];
      if (lum < 140) {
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
  var lastBeatCount = 0;
  var lastMapId = '';

  function checkSavedGame() {
    try {
      hasSavedGame = Boolean(localStorage.getItem(SAVE_KEY));
    } catch (e) {
      hasSavedGame = false;
    }
  }

  function persistSave(quiet) {
    if (!engine) return;
    try {
      var json = engine.save();
      if (json) {
        localStorage.setItem(SAVE_KEY, json);
        hasSavedGame = true;
        if (!quiet && statusEl) {
          statusEl.textContent = 'Saved.';
        }
      }
    } catch (e) {
      if (!quiet && statusEl) {
        statusEl.textContent = 'Save unavailable.';
      }
    }
  }

  function loadSavedGame() {
    if (!engine) return false;
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      var loaded = engine.load(raw);
      if (loaded) {
        view = loaded;
        battleSub = 'root';
        lastBeatCount = view.beats_visited;
        lastMapId = view.map.id;
        announce();
        render();
        syncUI();
        return true;
      }
    } catch (e) {}
    return false;
  }

  function dispatch(cmd) {
    if (!engine) return;
    if (window.StrataAudio) window.StrataAudio.unlock();
    var res = engine.step(cmd);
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
    if (shouldSave && view.mode !== 'title') {
      persistSave(true);
    }
    announce();
    render();
    syncUI();
  }

  function announce() {
    if (!liveEl || !view) return;
    if (view.mode === 'dialogue' && view.dialogue) {
      liveEl.textContent = view.dialogue.speaker + ': ' + view.dialogue.text;
    } else if (view.mode === 'battle' && view.battle) {
      liveEl.textContent = view.battle.enemy_name + ' — ' + view.battle.log.join(' ');
    } else if (view.toast) {
      liveEl.textContent = view.toast;
    } else if (view.mode === 'victory') {
      liveEl.textContent = 'The strata are awake. Return with the Elixir complete.';
    } else {
      liveEl.textContent = view.map.name + ', Beat ' + view.current_beat_index + ' of 12.';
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
    ctx.fillText('THE SLEEPING MOLA  ·  64 CREATURES  ·  RUST / WASM', VIEW_W / 2, 200);
  }

  function renderOverworld() {
    var map = view.map;
    var camX = Math.max(0, Math.min(map.width - COLS, view.player_x - Math.floor(COLS / 2)));
    var camY = Math.max(0, Math.min(map.height - ROWS, view.player_y - Math.floor(ROWS / 2)));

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

    // Entities (chests & NPCs)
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
      ctx.fillStyle = colors.bg;
      ctx.fillRect(10, VIEW_H - 34, VIEW_W - 20, 26);
      ctx.strokeStyle = colors.ink;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(10, VIEW_H - 34, VIEW_W - 20, 26);
      ctx.textAlign = 'center';
      ctx.font = '500 11px "Manrope", sans-serif';
      ctx.fillStyle = colors.ink;
      ctx.fillText(view.toast.slice(0, 64), VIEW_W / 2, VIEW_H - 17);
    }
  }

  function renderDialogue() {
    renderOverworld();
    var d = view.dialogue;
    if (!d) return;

    var bx = 12;
    var by = VIEW_H - 114;
    var bw = VIEW_W - 24;
    var bh = 102;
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
      ctx.strokeRect(bx + 10, by + 18, 64, 64);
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
    ctx.fillText(b.temperament.toUpperCase() + '  ·  LV ' + b.enemy_level, 16, 56);

    ctx.fillStyle = colors.ink;
    ctx.fillText('HP ' + b.enemy_hp + '/' + b.enemy_max_hp, 16, 76);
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
      ctx.fillStyle = colors.inkSoft;
      ctx.fillText(lead.name, VIEW_W - 76, 134);
      ctx.fillStyle = colors.inkFaint;
      ctx.fillText(lead.mood + ' · ' + lead.skill_name, VIEW_W - 76, 148);
    }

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
    ctx.lineWidth = 2;
    ctx.strokeRect(118, 30, 108, 108);
    ctx.strokeRect(254, 30, 108, 108);
    if (mola) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(mola, 122, 34, 100, 100);
    }
    if (roundel) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(roundel, 258, 34, 100, 100);
    }

    ctx.textAlign = 'center';
    ctx.font = 'italic 600 28px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = colors.ink;
    ctx.fillText('The strata are awake.', VIEW_W / 2, 178);

    ctx.font = '600 11px "Manrope", sans-serif';
    ctx.fillStyle = colors.accent;
    ctx.fillText(
      'BEATS ' + view.beats_visited + '/12  ·  LV ' + view.level + '  ·  TURNS ' + view.turn,
      VIEW_W / 2, 208
    );

    ctx.font = '400 12px "Manrope", sans-serif';
    ctx.fillStyle = colors.inkSoft;
    ctx.fillText(
      'Met ' + view.seen_count + '/64  ·  Befriended ' + view.battles_won_befriend +
      '  ·  Fought ' + view.battles_won_fight,
      VIEW_W / 2, 234
    );
    ctx.fillText(
      'Trading chain: ' + (view.trading_complete ? 'Complete' : 'In progress') +
      '  ·  Chimes: ' + view.chimes.length + '/4',
      VIEW_W / 2, 256
    );
    ctx.font = 'italic 14px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = colors.ink;
    ctx.fillText('Thank you for listening to the quiet.', VIEW_W / 2, 288);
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

  function syncUI() {
    if (!view) return;
    if (metaEl) {
      metaEl.textContent =
        view.mode === 'title'
          ? '64 creatures · 12 Hero’s Journey beats · Seed ' + view.seed
          : view.map.region + ' — ' + view.map.name + ' · Beat ' + view.current_beat_index + '/12: ' + view.current_beat_label;
    }

    // Contextual action bar
    if (actionsEl) {
      actionsEl.innerHTML = '';
      if (view.mode === 'title') {
        actionsEl.appendChild(makeBtn('New Journey', function () { dispatch('NewGame'); }, { accent: true }));
        if (hasSavedGame) {
          actionsEl.appendChild(makeBtn('Continue', function () { loadSavedGame(); }));
        }
      } else if (view.mode === 'overworld') {
        actionsEl.appendChild(makeBtn('Interact', function () { dispatch('Confirm'); }, { accent: true }));
        actionsEl.appendChild(makeBtn('Party', function () { dispatch({ MenuTab: 0 }); }));
        actionsEl.appendChild(makeBtn('Bag', function () { dispatch({ MenuTab: 1 }); }));
        actionsEl.appendChild(makeBtn('Bestiary (' + view.seen_count + '/64)', function () { dispatch({ MenuTab: 2 }); }));
        actionsEl.appendChild(makeBtn('Journal (' + view.beats_visited + '/12)', function () { dispatch({ MenuTab: 3 }); }));
      } else if (view.mode === 'dialogue' && view.dialogue) {
        if (view.dialogue.choices && view.dialogue.choices.length > 0) {
          view.dialogue.choices.forEach(function (label, idx) {
            actionsEl.appendChild(makeBtn(label, function () { dispatch({ Select: idx }); }, { accent: idx === 0 }));
          });
        } else {
          actionsEl.appendChild(makeBtn(view.dialogue.has_more ? 'Next' : 'OK', function () { dispatch('Confirm'); }, { accent: true }));
        }
      } else if (view.mode === 'battle' && view.battle) {
        var bt = view.battle;
        if (bt.outcome !== 'ongoing') {
          actionsEl.appendChild(makeBtn('Continue', function () { dispatch('Confirm'); }, { accent: true }));
        } else if (battleSub === 'act') {
          ['Inspect', 'Listen', 'Offer', 'Mirror', 'Soothe'].forEach(function (act) {
            var isPref = bt.preferred_acts && bt.preferred_acts.indexOf(act) >= 0;
            actionsEl.appendChild(makeBtn(act + (isPref ? ' *' : ''), function () {
              battleSub = 'root';
              dispatch({ BattleAction: { Act: act } });
            }, { accent: isPref }));
          });
          actionsEl.appendChild(makeBtn('Back', function () { battleSub = 'root'; syncUI(); }));
        } else if (battleSub === 'item') {
          view.items.forEach(function (it) {
            if (it.qty > 0) {
              actionsEl.appendChild(makeBtn(it.name + ' (' + it.qty + ')', function () {
                battleSub = 'root';
                dispatch({ BattleAction: { Item: it.id } });
              }, { accent: it.id === 'Tidestone' }));
            }
          });
          actionsEl.appendChild(makeBtn('Back', function () { battleSub = 'root'; syncUI(); }));
        } else {
          var canBefriend = bt.trust >= bt.trust_needed;
          actionsEl.appendChild(makeBtn('Fight', function () { dispatch({ BattleAction: 'Fight' }); }));
          actionsEl.appendChild(makeBtn('Act', function () { battleSub = 'act'; syncUI(); }, { accent: !canBefriend }));
          actionsEl.appendChild(makeBtn('Befriend (' + bt.trust + '/' + bt.trust_needed + ')', function () {
            dispatch({ BattleAction: 'Befriend' });
          }, { accent: canBefriend }));
          actionsEl.appendChild(makeBtn('Skill (4 SP)', function () { dispatch({ BattleAction: 'Skill' }); }, { disabled: view.sp < 4 }));
          actionsEl.appendChild(makeBtn('Item', function () { battleSub = 'item'; syncUI(); }));
          if (bt.can_flee) {
            actionsEl.appendChild(makeBtn('Flee', function () { dispatch({ BattleAction: 'Flee' }); }));
          }
        }
      } else if (view.mode === 'menu') {
        ['Party', 'Bag', 'Bestiary', 'Journal'].forEach(function (t, idx) {
          actionsEl.appendChild(makeBtn(t, function () { dispatch({ MenuTab: idx }); }, { active: view.menu_tab === idx }));
        });
        actionsEl.appendChild(makeBtn('Close', function () { dispatch('Cancel'); }, { accent: true }));
      } else if (view.mode === 'victory') {
        actionsEl.appendChild(makeBtn('Keep Exploring', function () { dispatch('ContinueAfterVictory'); }, { accent: true }));
        actionsEl.appendChild(makeBtn('New Journey', function () { dispatch('NewGame'); }));
      }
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

    if (deckEl) {
      deckEl.hidden = view.mode === 'title' || view.mode === 'victory';
    }
  }

  function renderMenuHtml(v) {
    if (v.menu_tab === 0) {
      if (v.party.length === 0) {
        return '<p class="game-empty">No companions yet. Visit Nautilus Cairn in Tide Village or befriend creatures in battle.</p>';
      }
      var html = '<div class="game-party-grid">';
      v.party.forEach(function (c, i) {
        html +=
          '<div class="game-card">' +
          '<img class="game-card-sprite" src="' + c.svg_file + '" alt="' + c.name + '" width="48" height="48" />' +
          '<div class="game-card-body">' +
          '<strong>' + c.name + '</strong> ' +
          '<span class="game-muted">Lv.' + c.level + ' · ' + c.mood + ' · ' + c.skill_name + '</span>' +
          '<div class="game-muted">HP ' + c.hp + '/' + c.max_hp + ' · Bond ' + c.bond_xp + '/' + c.bond_next + '</div>' +
          '<div class="game-card-acts">' +
          '<button type="button" class="game-btn-sm" data-tend="Feed" data-idx="' + i + '">Feed</button>' +
          '<button type="button" class="game-btn-sm" data-tend="Train" data-idx="' + i + '">Train</button>' +
          '<button type="button" class="game-btn-sm" data-tend="Rest" data-idx="' + i + '">Rest</button>' +
          '</div></div></div>';
      });
      html += '</div>';
      if (v.sanctuary.length > 0) {
        html += '<p class="game-subhead">Sanctuary (' + v.sanctuary.length + ')</p><div class="game-chip-row">';
        v.sanctuary.forEach(function (s, si) {
          html += '<button type="button" class="game-btn-sm" data-swap="' + si + '">Swap in ' + s.name + '</button>';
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
            ? '<button type="button" class="game-btn-sm" data-use="' + it.id + '">Use</button>'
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
      var bh = '<p class="game-muted">Seen ' + v.seen_count + '/64 · Befriended ' + v.befriend_count + '/64. Discovered creatures link to the gallery.</p><div class="game-bestiary">';
      v.bestiary.forEach(function (b) {
        var mark = b.befriended ? ' *' : '';
        if (b.seen) {
          bh += '<a class="game-best-cell is-seen" href="gallery.html#' + b.slug + '" title="' + b.name + '">' +
            '<img src="' + b.svg_file + '" alt="' + b.name + '" width="32" height="32" loading="lazy" />' +
            '<span>' + b.name + mark + '</span></a>';
        } else {
          bh += '<span class="game-best-cell">?</span>';
        }
      });
      return bh + '</div>';
    }
    var jh = '<ol class="game-journal">';
    v.beats.forEach(function (b) {
      jh += '<li class="' + (b.visited ? 'is-done' : '') + (b.current ? ' is-cur' : '') + '">' +
        '<strong>' + b.label + '</strong>' +
        (b.visited ? ' — <span class="game-muted">' + b.summary + '</span>' : ' — <span class="game-muted">Unreached</span>') +
        '</li>';
    });
    return jh + '</ol>';
  }

  function wireMenuPanel(panel) {
    panel.querySelectorAll('[data-tend]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        dispatch({ TendCompanion: { index: parseInt(btn.getAttribute('data-idx'), 10), kind: btn.getAttribute('data-tend') } });
      });
    });
    panel.querySelectorAll('[data-swap]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        dispatch({ SwapParty: { party_idx: 0, sanctuary_idx: parseInt(btn.getAttribute('data-swap'), 10) } });
      });
    });
    panel.querySelectorAll('[data-use]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        dispatch({ UseFieldItem: btn.getAttribute('data-use') });
      });
    });
  }

  // Keyboard support (only captures game keys when not inside header/footer/inputs)
  window.addEventListener('keydown', function (e) {
    if (!engine || !view) return;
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
      if (tag === 'BUTTON' || tag === 'A') return;
      cmd = 'Confirm';
    } else if (key === 'Escape' || key === 'x' || key === 'X') cmd = 'Cancel';
    else if (key === 'm' || key === 'M') cmd = 'OpenMenu';

    if (cmd) {
      e.preventDefault();
      dispatch(cmd);
    }
  });

  // Touch D-pad & A/B/Menu buttons
  function bindPadButton(btn, cmd) {
    var repeatId = 0;
    function stop() {
      if (repeatId) {
        window.clearInterval(repeatId);
        repeatId = 0;
      }
    }
    btn.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      dispatch(cmd);
      if (typeof cmd === 'object' && cmd.Move) {
        stop();
        repeatId = window.setInterval(function () { dispatch(cmd); }, 190);
      }
    });
    btn.addEventListener('pointerup', stop);
    btn.addEventListener('pointerleave', stop);
    btn.addEventListener('pointercancel', stop);
  }

  document.querySelectorAll('[data-pad-dir]').forEach(function (btn) {
    bindPadButton(btn, { Move: btn.getAttribute('data-pad-dir') });
  });
  document.querySelectorAll('[data-pad-cmd]').forEach(function (btn) {
    bindPadButton(btn, btn.getAttribute('data-pad-cmd'));
  });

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

  document.addEventListener('rastreus:themechange', function () {
    readColors();
    render();
  });

  if (stageEl) {
    stageEl.addEventListener('click', function () {
      if (view && view.mode === 'title') dispatch('NewGame');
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
  window.StrataWasm.load('game/web/strata.wasm')
    .then(function (api) {
      engine = api;
      var seed = 42;
      view = engine.init(seed);
      lastMapId = view.map.id;
      lastBeatCount = view.beats_visited;
      if (statusEl) statusEl.textContent = hasSavedGame ? 'Saved journey ready.' : 'Ready.';
      render();
      syncUI();
      startLoop();
      // Expose read-only inspection & testing hook on window
      window.StrataGame = {
        view: function () { return view; },
        step: function (cmd) { dispatch(cmd); return view; },
        save: function () { return engine.save(); },
        load: function (json) {
          var v = engine.load(json);
          if (v) {
            view = v;
            battleSub = 'root';
            lastMapId = view.map.id;
            lastBeatCount = view.beats_visited;
            render();
            syncUI();
          }
          return view;
        }
      };
    })
    .catch(function (err) {
      if (statusEl) statusEl.textContent = 'Could not load game module: ' + err.message;
      console.error(err);
    });
})();
