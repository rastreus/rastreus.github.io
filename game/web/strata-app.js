/* strata-app.js — 1-bit canvas renderer, SVG sprite pipeline, and input controller for Strata. */
(function () {
  var canvas = document.getElementById('strata-canvas');
  if (!canvas || !canvas.getContext) return;
  // Keep canvas-to-canvas reads on the same backing as the sprite and
  // crossing surfaces. Mixed backings can stall on a field full of trees.
  var glass = canvas.getContext('2d', { willReadFrequently: true });
  var ctx = glass; // what is being drawn on: the picture, or the pen below
  var textCanvas = document.getElementById('strata-text');
  var tctx = textCanvas && textCanvas.getContext ? textCanvas.getContext('2d') : null;
  var SAVE_KEY = 'strata-save-v1';
  var TRAIL_KEY = 'strata-trail-v1';
  var VIEW_W = 480;
  var VIEW_H = 320;
  var TILE = 32;
  var COLS = 15;
  var ROWS = 10;

  var statusEl = document.getElementById('strata-status');
  var menuPanelEl = document.getElementById('strata-menu-panel');
  var glassEl = document.getElementById('strata-glass');
  var liveEl = document.getElementById('strata-live');
  var deckEl = document.getElementById('strata-deck');
  var dpadEl = document.getElementById('strata-dpad');
  var stageEl = document.getElementById('strata-stage');
  var cabinetEl = canvas.closest('.game-cabinet');
  var padPanel = window.StrataPadPanel;
  var dex = window.StrataDex;
  var audio = window.StrataAudio;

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
  var ENCOUNTER_MS = 520;

  // What the page has to say for the game, on the glass for a moment. `kept` stays until
  // something else is said.
  var sayTimer = 0;
  function say(text, kept) {
    window.clearTimeout(sayTimer);
    statusEl.textContent = text;
    if (text && !kept) sayTimer = window.setTimeout(say, 3000, '');
  }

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
      var octx = off.getContext('2d', { willReadFrequently: true });
      octx.imageSmoothingEnabled = false;
      octx.drawImage(canvas, 0, 0, VIEW_W, VIEW_H);
      if (tctx) {
        // The leaving frame's words dissolve with its picture.
        octx.imageSmoothingEnabled = true;
        octx.globalAlpha = Number(textCanvas.style.opacity || 1);
        octx.drawImage(textCanvas, 0, 0, VIEW_W, VIEW_H);
        octx.imageSmoothingEnabled = false;
      }
      return off;
    } catch (e) {
      return null;
    }
  }

  // Text lives on its own layer, rasterised at the resolution the screen
  // actually shows. The picture keeps its 480x320 grain and its fixed
  // supersample; glyphs baked into that bitmap were resampled a second
  // time on the way to the screen and came out soft. The layer is sized
  // in device pixels and mapped back onto game coordinates, so call
  // sites keep their numbers and only the rasterisation moves.
  function syncTextLayer() {
    if (!tctx) return false;
    var rect = canvas.getBoundingClientRect();
    var dpr = window.devicePixelRatio || 1;
    var dw = Math.max(2, Math.round(rect.width * dpr));
    var dh = Math.max(2, Math.round(rect.height * dpr));
    var resized = textCanvas.width !== dw || textCanvas.height !== dh;
    if (resized) {
      textCanvas.width = dw;
      textCanvas.height = dh;
    }
    textCanvas.style.left = canvas.offsetLeft + 'px';
    textCanvas.style.top = canvas.offsetTop + 'px';
    textCanvas.style.width = rect.width + 'px';
    textCanvas.style.height = rect.height + 'px';
    tctx.setTransform(dw / VIEW_W, 0, 0, dh / VIEW_H, 0, 0);
    return resized;
  }

  function beginTextFrame(progress) {
    targets = [];
    ctx = glass;
    if (!tctx) return;
    syncTextLayer();
    tctx.save();
    tctx.setTransform(1, 0, 0, 1, 0, 0);
    tctx.clearRect(0, 0, textCanvas.width, textCanvas.height);
    tctx.restore();
    // While the picture dissolves, the incoming words fade in on the
    // same clock; the outgoing words leave inside the snapshot.
    textCanvas.style.opacity = progress === undefined ? '' : String(Math.max(0, Math.min(1, progress)));
  }

  function drawText(str, x, y, maxW) {
    if (!tctx) { ctx.fillText(str, x, y, maxW); return; }
    tctx.font = ctx.font;
    tctx.fillStyle = ctx.fillStyle;
    tctx.textAlign = ctx.textAlign;
    tctx.fillText(str, x, y, maxW);
  }

  // The country is thousands of small cuts, all on whole pixels of the game, and the canvas
  // spends longer on each than it takes to work out. So they are painted here, one number to
  // a pixel, and laid on the picture as one image. It has as much of a canvas as they use.
  var pen = (function () {
    var sheet = document.createElement('canvas');
    sheet.width = VIEW_W;
    sheet.height = VIEW_H;
    var to = sheet.getContext('2d', { willReadFrequently: true });
    var image = to.createImageData(VIEW_W, VIEW_H);
    var px = new Uint32Array(image.data.buffer);
    var inks = {};
    var ink = 0;
    // Let the canvas read the colour, however the token is written
    function mix(color) {
      to.fillStyle = color;
      to.fillRect(0, 0, 1, 1);
      return new Uint32Array(to.getImageData(0, 0, 1, 1).data.buffer)[0];
    }
    function fill(x, y, w, h, value) {
      if (w < 0) { x += w; w = -w; }
      if (h < 0) { y += h; h = -h; }
      var x0 = Math.max(0, x), x1 = Math.min(VIEW_W, x + w);
      var y1 = Math.min(VIEW_H, y + h) * VIEW_W;
      if (x0 >= x1) return;
      for (var row = Math.max(0, y) * VIEW_W; row < y1; row += VIEW_W) {
        if (x1 - x0 > 16) px.fill(value, row + x0, row + x1);
        else for (var i = row + x0; i < row + x1; i++) px[i] = value;
      }
    }
    return {
      set fillStyle(color) { ink = inks[color] || (inks[color] = mix(color)); },
      fillRect: function (x, y, w, h) { fill(x, y, w, h, ink); },
      clearRect: function (x, y, w, h) { fill(x, y, w, h, 0); },
      // The top rows of a square drawing whose pixels are paper, ink, or nothing
      stamp: function (from, size, rows, x, y) {
        for (var v = Math.max(0, -y); v < rows && y + v < VIEW_H; v++) {
          for (var u = Math.max(0, -x); u < size && x + u < VIEW_W; u++) {
            var value = from[v * size + u];
            if (value) px[(y + v) * VIEW_W + x + u] = value;
          }
        }
      },
      lay: function () {
        to.putImageData(image, 0, 0);
        glass.imageSmoothingEnabled = false;
        glass.drawImage(sheet, 0, 0);
      }
    };
  })();

  // Coalesce adjacent cuts. A settled row costs at most one copy.
  function partFrame(p, encounter) {
    for (var y = 0; y < VIEW_H; y += 8) {
      var start = -1;
      for (var x = 0; x <= VIEW_W; x += 8) {
        var rank = (bayer4[((y >> 3) & 3) * 4 + ((x >> 3) & 3)] + 0.5) / 16;
        // Clear the whole foe before the ridge drops. On foot the floor
        // runs ahead of the standing rows, beginning at the back wall.
        var dist = encounter ? Math.hypot(x + 4 - 240, y + 4 - 96) : 0;
        var cut = encounter ? 0.28 * rank + 0.72 * Math.max(0, (dist - 72) / 260)
                            : 0.34 * rank + 0.38 * y / VIEW_H;
        if (x < VIEW_W && p < cut) {
          if (start < 0) start = x;
        } else if (start >= 0) {
          glass.drawImage(prevFrame, start, y, x - start, 8, start, y, x - start, 8);
          start = -1;
        }
      }
    }
  }

  // Punch the holes in a band while it is still on the pen, then lay it once.
  function finishBand(fraction, first, last) {
    if (fraction <= 0) return;
    if (fraction < 1) {
      for (var y = Math.max(0, first); y < Math.min(last, VIEW_H); y += 8) {
        for (var x = 0; x < VIEW_W; x += 8) {
          if (bayer4[((y >> 3) & 3) * 4 + ((x >> 3) & 3)] + 0.5 > fraction * 16) pen.clearRect(x, y, 8, 8);
        }
      }
    }
    pen.lay();
  }

  function startDissolve(snapshot, encounter) {
    stopDissolve();
    if (isReduced || !snapshot || document.hidden || !inViewport) return;
    targets = [];
    prevFrame = snapshot;
    dissolveStart = performance.now();
    function tick(now) {
      dissolveRaf = 0;
      var p = (now - dissolveStart) / (encounter ? ENCOUNTER_MS : DISSOLVE_MS);
      if (p >= 1 || isReduced || !prevFrame || (encounter && view.mode !== 'battle')) {
        stopDissolve();
        render();
        return;
      }
      // The callback has consumed its RAF handle. Pass the clock directly,
      // matching the later reveal of the encounter's peripheral panels.
      if (encounter) {
        beginTextFrame((p - 0.35) / 0.5);
        renderBattle(p);
        if (p >= 0.85) renderStrip();
        partFrame(p, true);
      } else if (view.mode === 'overworld') {
        beginTextFrame(p);
        renderOverworld(p);
      } else {
        renderScene(p);
        partFrame(p, false);
      }
      dissolveRaf = window.requestAnimationFrame(tick);
    }
    dissolveRaf = window.requestAnimationFrame(tick);
  }

  if (window.IntersectionObserver) {
    new IntersectionObserver(function (entries) {
      inViewport = entries[0].isIntersecting;
      if (!inViewport) {
        var unfinished = prevFrame;
        stopDissolve();
        if (unfinished) render();
        stopBattleMotion();
      }
      startLoop();
    }, { threshold: 0.01 }).observe(canvas);
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      var unfinished = prevFrame;
      stopDissolve();
      if (unfinished) render();
      stopBattleMotion();
    }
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

  // The words are said once, on the picture, so on a phone they are drawn larger there:
  // prose comes to about 13 of the screen's own pixels, wherever 1 would be less.
  var reading = 1;
  function type(size, most) { return Math.round(size * Math.min(reading, most || 2) * 2) / 2; }
  function measureReading() {
    var width = canvas.getBoundingClientRect().width;
    if (!width) return false;
    var was = reading;
    reading = Math.max(1, Math.min(1.4, Math.round(13 / 12 * VIEW_W / width * 20) / 20));
    return reading !== was;
  }

  // A page of the menu, the Bestiary, or the settings covers the picture and nothing more.
  function placeGlass(docked) {
    ['Left', 'Top', 'Width', 'Height'].forEach(function (side) {
      glassEl.style[side.toLowerCase()] = docked ? canvas['offset' + side] + 'px' : '';
    });
  }

  // Docked, the stage is whatever room is left, and the picture fits inside it.
  // Where a whole number of screen pixels to each of the game's comes close to
  // filling it, as on a TV, that is the size, so every pixel is the same size.
  function fitStage() {
    if (getComputedStyle(stageEl).display !== 'grid') {
      canvas.style.width = canvas.style.height = '';
      setScale(2);
      placeGlass(false);
      if ([measureReading(), syncTextLayer()].includes(true)) render();
      return;
    }
    var dpr = window.devicePixelRatio || 1;
    var fit = Math.min((stageEl.clientWidth - 2) / VIEW_W, (stageEl.clientHeight - 2) / VIEW_H) * dpr;
    if (fit <= 0) return; // hidden behind the settings
    var whole = Math.floor(fit);
    if (whole / fit >= 0.88) fit = whole;
    canvas.style.width = VIEW_W * fit / dpr + 'px';
    canvas.style.height = VIEW_H * fit / dpr + 'px';
    placeGlass(true);
    setScale(Math.max(2, Math.round(fit)));
    if ([measureReading(), syncTextLayer()].includes(true)) render();
  }
  if (window.ResizeObserver) new ResizeObserver(fitStage).observe(stageEl);
  if (reducedQuery && reducedQuery.addEventListener) {
    reducedQuery.addEventListener('change', function (e) {
      isReduced = e.matches;
      if (isReduced) {
        stopDissolve();
        stopBattleMotion();
      }
      startLoop();
      render();
    });
  }

  var bayer4 = StrataViews.bayer;
  var titleTurn = StrataViews.viewer('mola-strata', render);
  var arrival = null; // the creature that is turning round to meet you
  var noticed = {}; // when each creature on the map first noticed you, by map and place
  var arrivedAt = 0;
  var leadTurn = null; // the lead companion in battle
  var leadSlug = '';
  var leadArrivedAt = 0;
  var battleMotion = {
    camX: 0, camY: 0, foeX: 0, foeY: 0, leadX: 0, leadY: 0,
    raf: 0, last: 0, counterTimer: 0
  };

  function stopBattleMotion() {
    if (battleMotion.raf) {
      window.cancelAnimationFrame(battleMotion.raf);
      battleMotion.raf = 0;
    }
    if (battleMotion.counterTimer) {
      window.clearTimeout(battleMotion.counterTimer);
      battleMotion.counterTimer = 0;
    }
    battleMotion.camX = battleMotion.camY = 0;
    battleMotion.foeX = battleMotion.foeY = 0;
    battleMotion.leadX = battleMotion.leadY = 0;
  }

  function kickBattleMotion() {
    if (isReduced || document.hidden || !inViewport || battleMotion.raf) return;
    battleMotion.last = performance.now();
    function tick(now) {
      battleMotion.raf = 0;
      if (isReduced || document.hidden || !inViewport || !view || !view.battle) {
        stopBattleMotion();
        render();
        return;
      }
      var dt = Math.min(50, Math.max(1, now - battleMotion.last));
      battleMotion.last = now;
      var k = Math.exp(-dt / 120);
      battleMotion.camX *= k; battleMotion.camY *= k;
      battleMotion.foeX *= k; battleMotion.foeY *= k;
      battleMotion.leadX *= k; battleMotion.leadY *= k;
      var active =
        Math.abs(battleMotion.camX) >= 0.25 || Math.abs(battleMotion.camY) >= 0.25 ||
        Math.abs(battleMotion.foeX) >= 0.25 || Math.abs(battleMotion.foeY) >= 0.25 ||
        Math.abs(battleMotion.leadX) >= 0.25 || Math.abs(battleMotion.leadY) >= 0.25;
      if (!active) {
        battleMotion.camX = battleMotion.camY = 0;
        battleMotion.foeX = battleMotion.foeY = 0;
        battleMotion.leadX = battleMotion.leadY = 0;
      }
      render();
      if (active) battleMotion.raf = window.requestAnimationFrame(tick);
    }
    battleMotion.raf = window.requestAnimationFrame(tick);
  }

  function syncLeadTurn(arriving) {
    var want = !isReduced && view && view.battle && view.party && view.party.length > 0 ? view.party[0].slug : '';
    if (!arriving && want === leadSlug) return;
    if (leadTurn) leadTurn.run(false);
    leadSlug = want;
    leadTurn = null;
    if (!want || !StrataViews.has(want)) return;
    leadArrivedAt = Date.now();
    leadTurn = StrataViews.viewer(want, render, Boolean(arriving));
    if (!isReduced && inViewport && !document.hidden) leadTurn.run(true);
  }

  // One with views is met from behind, and turns to face you.
  function meet() {
    if (arrival) arrival.run(false);
    var id = !isReduced && view.battle && view.battle.enemy_svg.replace(/^creature-|\.svg$/g, '');
    arrival = id && StrataViews.has(id) ? StrataViews.viewer(id, render, true) : null;
    if (arrival) {
      arrivedAt = Date.now();
      arrival.run(true);
    }
    syncLeadTurn(false);
  }

  function reactBattle(was, now, cmd) {
    if (isReduced || !was || !was.battle || !now.battle) return;
    if (now.battle.outcome !== 'ongoing') {
      stopBattleMotion();
      return;
    }
    if (now.mode === 'dialogue' && now.battle) {
      if (arrival && arrival.glance) arrival.glance(3, 300);
      return;
    }
    if (cmd && cmd.BattleAction && cmd.BattleAction.SwapCompanion !== undefined) {
      if (now.party && was.party && now.party[0] && was.party[0] && now.party[0].slug !== was.party[0].slug) {
        syncLeadTurn(true);
        battleMotion.leadX = 12;
        kickBattleMotion();
      }
    }
    if (now.battle.enemy_hp < was.battle.enemy_hp) {
      var hard = was.battle.strikes === 'hard';
      battleMotion.leadX = -8;
      battleMotion.leadY = -4;
      battleMotion.foeX = hard ? 10 : 6;
      battleMotion.camX = hard ? 7 : 4;
      if (leadTurn && leadTurn.glance) leadTurn.glance(-5, 180);
      if (arrival && arrival.glance) arrival.glance(hard ? 5 : 3, 200);
      kickBattleMotion();
    } else if (now.battle.trust > was.battle.trust) {
      var isInspect = (cmd && cmd.BattleAction && cmd.BattleAction.Act === 'Inspect') || (!was.battle.inspected && now.battle.inspected);
      if (isInspect) {
        if (arrival && arrival.glance) arrival.glance(7, 360);
        battleMotion.camX = -4;
      } else {
        if (arrival && arrival.glance) arrival.glance(4, 240);
        battleMotion.foeY = -2;
      }
      kickBattleMotion();
    }
    var logArr = now.battle.log || [];
    var struckBack = logArr.some(function (line) { return /\(\d+(?: \/ \d+ to [^)]+)?\)/.test(line); });
    if (struckBack) {
      if (battleMotion.counterTimer) window.clearTimeout(battleMotion.counterTimer);
      battleMotion.counterTimer = window.setTimeout(function () {
        battleMotion.counterTimer = 0;
        if (isReduced || !view || !view.battle || view.battle.outcome !== 'ongoing') return;
        battleMotion.foeX = 7;
        battleMotion.foeY = 4;
        battleMotion.leadX = 5;
        battleMotion.camX = -5;
        if (arrival && arrival.glance) arrival.glance(-4, 180);
        kickBattleMotion();
      }, 180);
    }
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
    cutoutCache = {};
  }

  // Lazy SVG sprite rasterizer & 1-bit token re-tint cache
  var rawImages = {};
  var rawLoading = {};
  var tintedCache = {};
  var cutoutCache = {};
  var cutoutCount = 0;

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

  // The same drawing as it stands in the country, a third the size. Each of its pixels is
  // the weight of nine, not one picked from them, and the paper round it is cut away.
  // It comes as numbers, for the pen.
  function getStanding(svgFile) {
    var key = svgFile + '|standing';
    if (tintedCache[key]) return tintedCache[key];
    var whole = getSprite(svgFile, false);
    if (!whole) return null;
    var n = 42;
    var off = document.createElement('canvas');
    off.width = off.height = 128;
    var octx = off.getContext('2d', { willReadFrequently: true });
    octx.imageSmoothingEnabled = false;
    octx.drawImage(whole, 0, 0, 128, 128);
    var from = octx.getImageData(0, 0, 128, 128).data;
    var out = octx.createImageData(n, n);
    var weight = [];
    for (var i = 0; i < n * n; i++) {
      weight[i] = 0;
      for (var k = 0; k < 9; k++) {
        if (from[(((i / n | 0) * 3 + 1 + (k / 3 | 0)) * 128 + (i % n) * 3 + 1 + k % 3) * 4 + 3]) weight[i]++;
      }
    }
    var ink = weight.map(function (w) { return w > 4; });
    var outside = [];
    var edge = [];
    for (i = 0; i < n; i++) edge.push(i, n * (n - 1) + i, i * n, i * n + n - 1);
    while (edge.length) {
      i = edge.pop();
      if (outside[i] || weight[i] > 2) continue;
      outside[i] = true;
      if (i % n) edge.push(i - 1);
      if (i % n < n - 1) edge.push(i + 1);
      if (i >= n) edge.push(i - n);
      if (i < n * (n - 1)) edge.push(i + n);
    }
    var tints = [colors.bg.match(/\d+/g), colors.ink.match(/\d+/g)];
    for (i = 0; i < n * n; i++) {
      if (outside[i]) continue;
      for (k = 0; k < 3; k++) out.data[i * 4 + k] = tints[+ink[i]][k];
      out.data[i * 4 + 3] = 255;
    }
    return (tintedCache[key] = new Uint32Array(out.data.buffer));
  }

  function clearExterior(data, size, bgR, bgG, bgB) {
    var total = size * size;
    var visited = new Uint8Array(total);
    var queue = new Int32Array(total);
    var head = 0, tail = 0;
    function isPaper(idx) {
      var o = idx * 4;
      return data[o + 3] < 128 ||
        (Math.abs(data[o] - bgR) <= 4 && Math.abs(data[o + 1] - bgG) <= 4 && Math.abs(data[o + 2] - bgB) <= 4);
    }
    function seed(idx) {
      if (!visited[idx] && isPaper(idx)) {
        visited[idx] = 1;
        queue[tail++] = idx;
      }
    }
    for (var i = 0; i < size; i++) {
      seed(i);
      seed((size - 1) * size + i);
      seed(i * size);
      seed(i * size + size - 1);
    }
    while (head < tail) {
      var idx = queue[head++];
      data[idx * 4 + 3] = 0;
      var x = idx % size;
      if (x > 0) seed(idx - 1);
      if (x < size - 1) seed(idx + 1);
      if (idx >= size) seed(idx - size);
      if (idx < total - size) seed(idx + size);
    }
  }

  function cacheCutout(key, canvasEl) {
    if (cutoutCount > 96) {
      cutoutCache = {};
      cutoutCount = 0;
    }
    cutoutCache[key] = canvasEl;
    cutoutCount++;
    return canvasEl;
  }

  // Exterior-transparent, interior-opaque cutout for battle entities in space.
  function cutoutSprite(src, key, size) {
    if (!src) return null;
    if (cutoutCache[key]) return cutoutCache[key];
    var bgRgb = colors.bg.match(/\d+/g);
    var off = document.createElement('canvas');
    off.width = off.height = size;
    var octx = off.getContext('2d', { willReadFrequently: true });
    octx.imageSmoothingEnabled = false;
    octx.drawImage(src, 0, 0, size, size);
    var idata = octx.getImageData(0, 0, size, size);
    clearExterior(idata.data, size, +bgRgb[0], +bgRgb[1], +bgRgb[2]);
    octx.putImageData(idata, 0, 0);
    return cacheCutout(key, off);
  }

  // Crisp 64x64 cutout for the lead companion via 2x2 ink-majority voting + exterior BFS.
  function downsampledCutout(src, key) {
    if (!src) return null;
    if (cutoutCache[key]) return cutoutCache[key];
    if (src.width <= 64) return cutoutSprite(src, key, 64);
    var bgRgb = colors.bg.match(/\d+/g);
    var inkRgb = colors.ink.match(/\d+/g);
    var br = +bgRgb[0], bg = +bgRgb[1], bb = +bgRgb[2];
    var ir = +inkRgb[0], ig = +inkRgb[1], ib = +inkRgb[2];
    var whole = document.createElement('canvas');
    whole.width = whole.height = 128;
    var wctx = whole.getContext('2d', { willReadFrequently: true });
    wctx.imageSmoothingEnabled = false;
    wctx.drawImage(src, 0, 0, 128, 128);
    var from = wctx.getImageData(0, 0, 128, 128).data;
    var off = document.createElement('canvas');
    off.width = off.height = 64;
    var octx = off.getContext('2d');
    var out = octx.createImageData(64, 64);
    var d = out.data;
    for (var y = 0; y < 64; y++) {
      for (var x = 0; x < 64; x++) {
        var ink = 0;
        for (var dy = 0; dy < 2; dy++) {
          for (var dx = 0; dx < 2; dx++) {
            var o = ((y * 2 + dy) * 128 + x * 2 + dx) * 4;
            var isPaper = from[o + 3] < 128 ||
              (Math.abs(from[o] - br) <= 4 && Math.abs(from[o + 1] - bg) <= 4 && Math.abs(from[o + 2] - bb) <= 4);
            if (!isPaper) ink++;
          }
        }
        var p = (y * 64 + x) * 4;
        if (ink >= 2) {
          d[p] = ir; d[p + 1] = ig; d[p + 2] = ib; d[p + 3] = 255;
        } else {
          d[p] = br; d[p + 1] = bg; d[p + 2] = bb; d[p + 3] = 255;
        }
      }
    }
    clearExterior(d, 64, br, bg, bb);
    octx.putImageData(out, 0, 0);
    return cacheCutout(key, off);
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
  // The walker in profile, facing right; left is this, mirrored. The hood's
  // mass sits behind, the face is a notch of paper at the front with one eye.
  var HERO_SIDE = [
    '....#######.....',
    '...##########...',
    '...##########...',
    '...#####...##...',
    '...#####..#.#...',
    '...#####...##...',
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
  // Rows 11-15 while striding, swapped at the hop's own beat: one leg out,
  // the other lifted, then the reverse. Standing uses the base rows.
  var HERO_LEGS_FRONT = [
    ['.....##..##.....', '...###....##....', '...##......#....', '..##............', '................'],
    ['.....##..##.....', '....##....###...', '....#......##...', '............##..', '................']
  ];
  var HERO_LEGS_SIDE = [
    ['.....##..##.....', '..###.....##....', '..##.......##...', '.##..........#..', '................'],
    ['.....##..##.....', '....##...###....', '....#......##...', '...........##...', '................']
  ];
  // A blink is the eye dots gone for a breath: row 3 facing front, row 4 in profile.
  var HERO_DOWN_BLINK = '...##......##...';
  var HERO_SIDE_BLINK = '...#####....#...';

  function drawHero(px, py, facing, bob, headOnly, step, blink) {
    var side = facing === 'left' || facing === 'right';
    var rows = facing === 'up' ? HERO_UP : side ? HERO_SIDE : HERO_DOWN;
    if (step >= 0) {
      rows = rows.slice(0, 11).concat((side ? HERO_LEGS_SIDE : HERO_LEGS_FRONT)[step]);
    } else if (blink) {
      rows = rows.slice();
      if (side) rows[4] = HERO_SIDE_BLINK;
      else if (facing === 'down') rows[3] = HERO_DOWN_BLINK;
    }
    function cut(x, y, w, h) {
      if (headOnly) h = Math.min(h, 16 - y);
      ctx.fillRect(px + (facing === 'left' ? TILE - x - w : x), py + bob + y, w, h);
    }
    // A rim of paper, so that it reads over dark stone, and then the walker
    [[colors.bg, 2], [colors.ink, 0]].forEach(function (coat) {
      ctx.fillStyle = coat[0];
      for (var y = 0; y < (headOnly ? 8 : 16); y++) {
        for (var x = 0; x < 16; x++) {
          if (rows[y][x] === '#') cut(x * 2 - coat[1], y * 2 - coat[1], 2 + 2 * coat[1], 2 + 2 * coat[1]);
        }
      }
    });
    // Small terracotta scarf pixel
    ctx.fillStyle = colors.accent;
    cut(10, 14, 12, 2);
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

  // A world can be carried in the link itself (?seed=461906). Nothing on the
  // page mentions it and nothing in the game asks for it: the seed is not an
  // input. It is received — printed quietly on the endings screen — and only
  // the determined carry one back in this way.
  try {
    var carried = new URLSearchParams(window.location.search).get('seed');
    if (carried && /^[0-9]{1,9}$/.test(carried)) nextSeed = parseInt(carried, 10);
  } catch (e) {}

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
    beginRun(nextSeed);
  }

  function beginRun(seed) {
    nextSeed = randomSeed();
    dispatch({ NewRun: { seed: seed, echo: readEndings().last || null } });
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
        localStorage.setItem(TRAIL_KEY, JSON.stringify(trail));
        hasSavedGame = true;
        if (!quiet) say('Saved.');
        if (!quiet && audio) audio.cue('save');
        return true;
      }
    } catch (e) {
      say('Save unavailable.');
    }
    return false;
  }

  // Where this journey has been, for the Journal's map: every place, and every way walked
  // between two of them, with the turn it was first seen. The save knows the five great
  // roads. The rest is kept beside it, and the game is never told.
  var trail = { seed: -1, seen: {} };
  function way(a, b) { return [a, b].sort().join('~'); }
  function tread(key) {
    if (!(key in trail.seen)) trail.seen[key] = view.turn;
  }

  function recallTrail() {
    var kept = trail;
    if (kept.seed !== view.seed) {
      try { kept = JSON.parse(localStorage.getItem(TRAIL_KEY)); } catch (e) {}
    }
    trail = { seed: view.seed, seen: {} };
    if (kept && kept.seed === view.seed && kept.seen) {
      Object.keys(kept.seen).forEach(function (key) {
        // An earlier save of the same journey has not been there yet.
        if (kept.seen[key] <= view.turn) trail.seen[key] = kept.seen[key];
      });
    }
    tread('shallows');
    // A save with nothing beside it still shows what could only have been done there.
    var walked = JSON.parse(engine.save()).run.walked || [];
    GRAPH_EDGES.forEach(function (edge) {
      var into = edge[0];
      if (!edge[2] || !(into === view.map.id || walked.includes(into) || view.flags.some(function (f) { return edge[2].includes(f); }))) return;
      tread(into);
      tread(way(into, edge[1]));
    });
  }

  function restore(raw) {
    var loaded = raw && engine.load(raw);
    if (!loaded) return null;
    view = loaded;
    recallTrail();
    stopDissolve();
    stopBattleMotion();
    if (arrival) arrival.run(false);
    arrival = null;
    if (leadTurn) leadTurn.run(false);
    leadTurn = null;
    leadSlug = '';
    syncLeadTurn(false);
    startLoop();
    say('');
    battleSub = 'root';
    forgetCursor();
    lastBeatCount = view.beats_visited;
    lastMapId = view.map.id;
    toldPlace = '';
    announce();
    render();
    syncUI();
    return view;
  }

  function loadSavedGame() {
    try {
      if (restore(localStorage.getItem(SAVE_KEY))) return true;
    } catch (e) {}
    say('Could not open this save.', true);
    return false;
  }

  function dispatch(cmd) {
    if (!engine) return;
    var was = view;
    var beforeMap = view ? view.map.id : '';
    var beforeMode = view ? view.mode : '';
    stopDissolve();
    var res = engine.step(cmd);
    var evs = res.events.events;
    if (beforeMode === 'title' || evs.includes('new_game')) say('');
    view = res.view;
    if (evs.includes('new_game')) trail = { seed: view.seed, seen: {} };
    if (view.map.id !== beforeMap || evs.includes('new_game')) {
      tread(view.map.id);
      // Stepped through a gate, and not carried off or traced at the desk
      if (cmd.Move && beforeMode === 'overworld') tread(way(beforeMap, view.map.id));
    }
    if ((beforeMode === 'title' || beforeMode === 'victory') !== (view.mode === 'title' || view.mode === 'victory')) startLoop();
    if (Boolean(was && was.battle) !== Boolean(view.battle)) {
      stopBattleMotion();
      meet();
    } else if (was && was.battle && view.battle) {
      reactBattle(was, view, cmd);
    }
    if (audio) audio.hear(was, view, res.events, cmd);
    if (view.mode !== 'battle') {
      battleSub = 'root';
    }
    // Speaking to a creature is still the same battle.
    if (view.mode !== beforeMode && !(was && was.battle && view.battle)) forgetCursor();
    var enteringBattle = beforeMode !== 'battle' && view.mode === 'battle';
    var shrineStep = view.mode === 'overworld' && was && beforeMap === view.map.id &&
      (was.player_x !== view.player_x || was.player_y !== view.player_y) &&
      tileAt(view.player_x, view.player_y) === 'H';
    var crossing = shrineStep || view.map.id !== beforeMap ||
      (beforeMode !== view.mode && (beforeMode === 'battle' || view.mode === 'battle' || beforeMode === 'title' || view.mode === 'victory'));
    // Auto-save on map transition, story beat advance, or victory
    var shouldSave =
      view.map.id !== lastMapId ||
      view.beats_visited > lastBeatCount ||
      evs.indexOf('victory') >= 0 ||
      evs.some(function (e) { return e.startsWith('battle_end:'); });
    lastMapId = view.map.id;
    lastBeatCount = view.beats_visited;
    if (evs.indexOf('victory') >= 0 && view.ending) recordEnding(view.ending.id);
    if (shouldSave && view.mode !== 'title') {
      persistSave(true);
    }
    var stopped = cmd.Move && beforeMode === 'overworld' && beforeMap === view.map.id &&
      was.player_x === view.player_x && was.player_y === view.player_y;
    announce(stopped && cmd.Move);
    var snapshot = crossing && !isReduced && inViewport && !document.hidden && captureFrame();
    if (snapshot) startDissolve(snapshot, enteringBattle);
    else render();
    syncUI();
  }

  // The map in words, for whoever cannot see it: what can be found here, nearest first.
  // An opened cache or a creature that has gone is nothing, as in strata-cli's look.
  function nearby() {
    var found = [];
    function add(x, y, name) {
      var dx = x - view.player_x;
      var dy = y - view.player_y;
      found.push({ name: name, dx: dx, dy: dy, far: Math.abs(dx) + Math.abs(dy) });
    }
    view.map.entities.forEach(function (e) {
      if (e.active) add(e.x, e.y, e.name);
      else if (e.kind === 'portal') add(e.x, e.y, e.name + (e.asks ? ' (asks for ' + e.asks + ')' : ' (locked)'));
    });
    view.map.tiles.forEach(function (row, y) {
      for (var x = row.indexOf('H'); x >= 0; x = row.indexOf('H', x + 1)) add(x, y, 'Shrine');
    });
    return found.sort(function (a, b) { return a.far - b.far; });
  }

  function look() {
    var found = nearby();
    var text = view.map.name + ', ' + found.length + ' to find. ' + found.map(function (f) {
      var way = [[-f.dy, 'north'], [f.dy, 'south'], [f.dx, 'east'], [-f.dx, 'west']]
        .filter(function (w) { return w[0] > 0; })
        .map(function (w) { return w[0] + ' ' + w[1]; });
      return f.name + ': ' + (way.join(', ') || 'here') + '.';
    }).join(' ');
    // Asked twice from one spot it must be said twice, and only a change is spoken.
    liveEl.textContent = liveEl.textContent === text ? text + '\u00a0' : text;
  }

  // One step in words: anything the game says, what stopped the walker, and who or what is
  // within reach. Open ground is silent, and a place is named once.
  var SOLID = { '#': 'Wall', '~': 'Water', T: 'Trees' };
  var HEADING = { Up: [0, -1, 'north'], Down: [0, 1, 'south'], Left: [-1, 0, 'west'], Right: [1, 0, 'east'] };
  var toldPlace = '';
  function surroundings(stopped) {
    var said = [];
    var place = view.map.name + ', Beat ' + view.current_beat_index + ' of 12.';
    if (view.toast) said.push(/[.!?…]$/.test(view.toast) ? view.toast : view.toast + '.');
    else if (place !== toldPlace) said.push(toldPlace = place);
    var within = nearby().filter(function (f) { return f.far === 1; });
    if (stopped && !view.toast) {
      var to = HEADING[stopped];
      var tile = (view.map.tiles[view.player_y + to[1]] || '')[view.player_x + to[0]] || '#';
      if (SOLID[tile]) said.push(SOLID[tile] + ' to the ' + to[2] + '.');
    }
    Object.keys(HEADING).forEach(function (dir) {
      var to = HEADING[dir];
      within.forEach(function (f) {
        if (f.dx === to[0] && f.dy === to[1]) said.push(f.name + ' to the ' + to[2] + '.');
      });
    });
    return said.join(' ');
  }

  // The chip the cursor rests on, by name
  function pointedAt() {
    var sel = stripSelection(stripRows());
    return sel.idx >= 0 ? sel.items[sel.idx].label : 'nothing';
  }

  // What is drawn on the picture, again, for whoever cannot see it. Nobody sees this copy.
  function announce(stopped) {
    if (!liveEl || !view) return;
    if (view.mode === 'dialogue' && view.dialogue) {
      liveEl.textContent = view.dialogue.speaker + ': ' + view.dialogue.text;
      // The choices too, marking the cursor.
      if (view.dialogue.choices.length) {
        liveEl.textContent += ' ' + view.dialogue.choices.map(function (c, i) {
          return (i === view.dialogue.choice_idx ? '› ' : '') + c;
        }).join(' · ');
      }
    } else if (view.mode === 'battle' && view.battle) {
      var log = view.battle.log.join(' ');
      var enemy = view.battle.enemy_name;
      liveEl.textContent = (log.startsWith(enemy) ? log : enemy + ' — ' + log) +
        ' HP ' + view.hp + '/' + view.max_hp + '. Trust ' + view.battle.trust + '/' + view.battle.trust_needed + '.';
      liveEl.textContent += ' Your move: ' + pointedAt() + '.';
    } else if (view.mode === 'victory') {
      liveEl.textContent = view.ending ? view.ending.title + '. ' + view.ending.lines.join(' ') : 'The strata are awake.';
    } else if (view.mode === 'overworld') {
      liveEl.textContent = surroundings(stopped);
    } else if (view.mode === 'menu') {
      liveEl.textContent = (view.toast ? view.toast + ' ' : '') + PAGES[view.menu_tab] + '. On the strip: ' + pointedAt() + '.';
    } else {
      liveEl.textContent = 'Title. On the strip: ' + pointedAt() + '.';
    }
  }

  /* ---------- One lens for the whole country ----------
     The ground is flat and seen from above. What stands on it has a height: its top is
     drawn that much further up, and leans away from the middle of the picture. So a step
     shows the side of a wall that was hidden, and near things pass over far ones. */
  var MID_X = VIEW_W / 2;
  var MID_Y = VIEW_H / 2 + 12; // the bar takes the top of the picture
  var REACH = 320;
  var grain = [0, 0]; // where the picture lies on the country, so the screen stays on the stone

  function even(n) { return 2 * Math.round(n / 2); }
  function topX(x, h) { return even(x + (x - MID_X) * h / REACH); }
  function topY(y, h) { return even(y - h + (y - MID_Y) * h / REACH); }

  // Two-pixel cuts of the one screen, from 0 (paper) to 16 (ink)
  function stippleBit(x, y, density) {
    density = 4 * Math.round(density / 4);
    return bayer4[(((y + grain[1]) >> 1) & 3) * 4 + (((x + grain[0]) >> 1) & 3)] < density;
  }
  function stipple(x, y, density) {
    if (stippleBit(x, y, density)) ctx.fillRect(x, y, 2, 2);
  }
  // The same cut with the screen slid along `phase` of its cells, for mist that moves in place
  function drift(x, y, phase, density, shift) {
    if (bayer4[(((y + grain[1]) >> 1) & 3) * 4 + ((((x + grain[0]) >> 1) + phase) & 3)] < density) ctx.fillRect(x + shift, y, 2, 2);
  }
  function toned(x, y, w, h, density) {
    density = 4 * Math.round(density / 4);
    if (density <= 0 || w <= 0 || h <= 0) return;
    if (density >= 16) {
      ctx.fillRect(x, y, (w + 1) & ~1, (h + 1) & ~1);
      return;
    }
    var gx = grain[0], gy = grain[1];
    for (var v = 0; v < h; v += 2) {
      var row = (((y + v + gy) >> 1) & 3) * 4;
      var run = -1;
      for (var u = 0; u < w; u += 2) {
        if (bayer4[row + (((x + u + gx) >> 1) & 3)] < density) {
          if (run < 0) run = x + u;
        } else if (run >= 0) {
          ctx.fillRect(run, y + v, x + u - run, 2);
          run = -1;
        }
      }
      if (run >= 0) ctx.fillRect(run, y + v, x + u - run, 2);
    }
  }

  function toss(n) { return ((n * 7 + (n * n) % 11) % 13) / 12; }
  function wave(n, period) { return Math.abs((n % period) / period * 2 - 1); }

  // One hash for the whole country, so a tile's marks are the same marks every time you
  // pass: the ground is a place, not a pattern re-rolled. Mixed, or its low bits repeat
  // every few tiles and the marks fall into rows.
  function tileHash(mx, my) {
    var h = Math.imul(mx, 73856093) ^ Math.imul(my, 19349663);
    h = Math.imul(h ^ (h >>> 13), 1540483477);
    return (h ^ (h >>> 15)) >>> 0;
  }

  // Bare rock, seen from above: beds of it, one line to each
  function strata(u, v) {
    return (v + 2 * Math.round(7 * wave(u + (v >> 5) * 26, 112))) % 24 < 2 ? 12 : 4;
  }

  // What each country is made of. `roof` and `face` are how dark its rock is on top and down
  // the side, by how far along and how far down; `house` the same for what was built there.
  // `plant` is what grows, `tall` how tall at each cut, `root` how dark at the foot, and
  // `sway` how far the wind can move it. `tide` is the water's tone, how far it swells, and
  // how fast. `fleck` is the mark its bare ground carries, here and there.
  var LAND = {
    'Shallows': { roof: strata, face: function (u, v) { return u % 14 === 0 ? 0 : u % 14 === 12 || v < 4 ? 8 : 15; },
      house: {
        roof: function (u, v) { // shingles, each course lapped half over the last
          var across = (u + (v >> 3) % 2 * 8) % 16;
          return v % 8 === 6 ? (across > 2 && across < 14 ? 16 : 0) : v % 8 === 4 ? (across === 2 || across === 14 ? 16 : 0) : across === 0 ? 16 : 0;
        },
        face: function (u, v) { return v % 6 === 4 || (u + (v / 6 | 0) * 10) % 20 === 0 ? 0 : 16; }
      },
      tide: [4, 2.5, 0.7], fleck: [[0, 2, 6, 2], [6, 0, 4, 2]],
      plant: rush, tall: function (n) { return 12 + 8 * toss(n); }, root: 4, sway: 1.6 },
    'Grown Country': { // Its one building is the Conservatory, and that is glass.
      roof: function (u, v) { return u % 16 === 0 || v % 16 === 0 ? 16 : (u + v) % 32 > 26 ? 8 : 0; },
      face: function (u, v) { return u % 8 === 0 || v < 4 ? 16 : (u + v) % 24 > 18 ? 0 : 8; },
      tide: [4, 2.5, 0.5], fleck: [[0, 4, 2, 4], [4, 0, 2, 8], [8, 2, 2, 6]],
      plant: fern, tall: function (n) { return 10 + 8 * toss(n); }, root: 4, sway: 2.4 },
    'Stone Country': { roof: strata, face: function (u, v) { return u % 10 === 0 ? 0 : u % 10 === 8 ? 8 : 15; },
      tide: [4, 2.5, 0.7], fleck: [[0, 0, 4, 2], [4, 2, 2, 4], [6, 6, 6, 2]],
      plant: shard, tall: function (n) { return 12 + 12 * toss(n); }, root: 8, sway: 0 },
    'The Deep': { roof: function () { return 12; }, face: function (u, v) { return (u * 3 + v * 7) % 46 === 0 ? 0 : 16; },
      tide: [8, 4, 0.35], fleck: [[0, 2, 2, 2], [6, 0, 2, 2], [4, 6, 2, 2]],
      plant: kelp, tall: function (n) { return 14 + 12 * wave(n, 5); }, root: 12, sway: 2.2 },
    'The Sky': { roof: function () { return 0; }, face: function (u, v) { return v < 4 ? 2 : 6; },
      tide: [1, 2.5, 0.7], fleck: [[0, 0, 12, 2], [14, 2, 4, 2]], aloft: true,
      tall: function (n) { return 10 + 9 * Math.sqrt(1 - Math.pow(wave(n, 11), 2)); }, root: 4, sway: 0.8 },
    'Quiet Rim': { roof: function () { return 4; }, face: function (u, v) { return v === 4 ? 0 : 12; },
      tide: [4, 0, 0], fleck: [[0, 0, 2, 2]], // the basin is still
      tall: function (n) { return n % 7 === 2 ? 18 : 6 * toss(n); }, root: 4, sway: 1 }
  };
  var DOOR = 28;
  var SHELF = 20;
  // Past the edge of a room there is nothing. A country goes on as it was at its edge.
  function edge(mx, my) {
    var map = view.map;
    return map.interior ? [mx, my] : [Math.max(0, Math.min(map.width - 1, mx)), Math.max(0, Math.min(map.height - 1, my))];
  }
  function tileAt(mx, my) {
    var at = edge(mx, my);
    return (view.map.tiles[at[1]] || '')[at[0]] || ' ';
  }
  // A door with no wall beside it stands on a road: the way from one country to the next.
  function isGate(mx, my) {
    return !view.map.interior && tileAt(mx, my) === 'd' && tileAt(mx - 1, my) !== '#' && tileAt(mx + 1, my) !== '#';
  }
  function heightAt(mx, my) {
    var ch = tileAt(mx, my);
    if (ch === '#') return 18;
    if (ch === 'Z') return 8;
    if (view.map.interior) return ch === 'T' ? SHELF : 0;
    if (ch === 'R') return 14;
    return ch === 'd' && !isGate(mx, my) ? DOOR : 0;
  }
  // Water, or a gap in the sky
  function isOpen(mx, my) {
    return '~V'.indexOf(tileAt(mx, my)) >= 0;
  }

  // The walls that belong to a house: all that join its door. The rest is rock.
  var housesOf = new WeakMap();
  function isHouse(mx, my) {
    var tiles = view.map.tiles;
    var walls = housesOf.get(tiles);
    if (!walls) {
      walls = new Set();
      var next = [];
      tiles.forEach(function (row, y) {
        for (var x = 0; x < row.length; x++) if (row[x] === 'd' && !isGate(x, y)) next.push([x, y]);
      });
      while (next.length) {
        var at = next.pop();
        if (walls.has(at.join()) || edge(at[0], at[1]).join() !== at.join() || '#d'.indexOf(tileAt(at[0], at[1])) < 0) continue;
        walls.add(at.join());
        next.push([at[0] - 1, at[1]], [at[0] + 1, at[1]], [at[0], at[1] - 1], [at[0], at[1] + 1]);
      }
      housesOf.set(tiles, walls);
    }
    return walls.has(edge(mx, my).join());
  }
  // The way out here, if it is shut
  function barred(mx, my) {
    return view.map.entities.find(function (e) { return e.kind === 'portal' && e.x === mx && e.y === my && !e.active; });
  }

  // How far across a tile a point is, when the lens has made the tile wider
  function along(n, from, to) { return Math.min(TILE - 2, 2 * Math.floor((n - from) / (to - from) * TILE / 2)); }

  // A standing block: its roof, and those of its sides that can be seen from here
  function block(ch, sx, sy, mx, my, land) {
    var h = heightAt(mx, my);
    if (land.house && isHouse(mx, my)) land = land.house;
    var joins = function (dx, dy) { return heightAt(mx + dx, my + dy) >= h; };
    var x0 = sx, x1 = sx + TILE, y0 = sy, y1 = sy + TILE;
    var X0 = topX(x0, h), X1 = topX(x1, h), Y0 = topY(y0, h), Y1 = topY(y1, h);
    var i, x, y;
    var south = !joins(0, 1), east = !joins(1, 0), west = !joins(-1, 0);
    ctx.fillStyle = colors.ink;
    // The lamp is high on the left: a side turned right is dark, one turned left is not
    if (east) for (x = X1; x < x1; x += 2) {
      i = (x - X1) / (x1 - X1);
      y = even(Y0 + (y0 - Y0) * i);
      ctx.fillRect(x, y, 2, even(Y1 + (y1 - Y1) * i) - y);
    }
    if (west) for (x = x0; x < X0; x += 2) {
      i = (x - x0) / (X0 - x0);
      y = even(y0 + (Y0 - y0) * i);
      var foot = even(y1 + (Y1 - y1) * i);
      ctx.fillStyle = colors.bg;
      ctx.fillRect(x, y, 2, foot - y);
      ctx.fillStyle = colors.ink;
      toned(x, y, 2, foot - y, x === x0 ? 16 : 6);
    }
    var shut = ch === 'd' && barred(mx, my);
    if (south) {
      if (ch !== 'T' && ch !== 'd') {
        ctx.fillStyle = colors.bg;
        for (y = Y1; y < y1; y += 2) {
          i = (y - Y1) / (y1 - Y1);
          var l0 = even(X0 + (x0 - X0) * i);
          ctx.fillRect(l0, y, even(X1 + (x1 - X1) * i) - l0, 2);
        }
        ctx.fillStyle = colors.ink;
        for (y = Y1; y < y1; y += 2) {
          i = (y - Y1) / (y1 - Y1);
          var l1 = even(X0 + (x0 - X0) * i);
          var r1 = even(X1 + (x1 - X1) * i);
          var run = -1;
          for (x = l1; x < r1; x += 2) {
            if (stippleBit(x, y, land.face(along(x, l1, r1) + mx * TILE, y - Y1))) {
              if (run < 0) run = x;
            } else if (run >= 0) {
              ctx.fillRect(run, y, x - run, 2);
              run = -1;
            }
          }
          if (run >= 0) ctx.fillRect(run, y, r1 - run, 2);
        }
      } else for (y = Y1; y < y1; y += 2) {
        i = (y - Y1) / (y1 - Y1);
        var l = even(X0 + (x0 - X0) * i);
        var r = even(X1 + (x1 - X1) * i);
        ctx.fillStyle = colors.bg;
        ctx.fillRect(l, y, r - l, 2);
        ctx.fillStyle = colors.ink;
        for (x = l; x < r; x += 2) {
          var u = along(x, l, r);
          // Sample the fittings on the exposed face, including its lean.
          var v = even(i * h);
          if (ch === 'T' && u >= 4 && u < 28 && v % 10 >= 2 && v % 10 <= 6) {
            if (u === 8 && v < 10) ctx.fillStyle = colors.accent;
            if (u % 4 === 0 && v % 10 >= 2 + (u / 2 + mx + my) % 5) ctx.fillRect(x, y, 2, 2);
            ctx.fillStyle = colors.ink;
          } else if (ch === 'd' && v >= 4 && u >= 6 && u < 26) {
            if (shut && v >= 8 && u >= 10 && u < 22) {
              stipple(x, y, v === 16 ? 16 : 8);
            } else if (v < 8 || u < 10 || u >= 22) {
              ctx.fillStyle = colors.accent;
              ctx.fillRect(x, y, 2, 2);
              ctx.fillStyle = colors.ink;
            }
          } else stipple(x, y, land.face(u + mx * TILE, y - Y1));
        }
      }
    }
    ctx.fillStyle = colors.bg;
    ctx.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
    ctx.fillStyle = colors.ink;
    // Fallen rock is bare, so that the way through it can be told from the rest
    if (ch === '#' || ch === 'd') {
      for (y = Y0; y < Y1; y += 2) {
        var rStart = -1;
        var ry = my * TILE + along(y, Y0, Y1);
        for (x = X0; x < X1; x += 2) {
          if (stippleBit(x, y, land.roof(mx * TILE + along(x, X0, X1), ry))) {
            if (rStart < 0) rStart = x;
          } else if (rStart >= 0) {
            ctx.fillRect(rStart, y, x - rStart, 2);
            rStart = -1;
          }
        }
        if (rStart >= 0) ctx.fillRect(rStart, y, X1 - rStart, 2);
      }
    }
    if (!joins(0, -1)) ctx.fillRect(X0, Y0, X1 - X0, 2);
    if (south) ctx.fillRect(X0, Y1 - 2, X1 - X0, 2);
    if (east) ctx.fillRect(X1 - 2, Y0, 2, Y1 - Y0);
    if (west) ctx.fillRect(X0, Y0, 2, Y1 - Y0);

    if (ch === 'Z') {
      ctx.fillStyle = colors.bg;
      ctx.fillRect(X0 + 2, Y0 + 2, X1 - X0 - 4, 10);
      ctx.fillStyle = colors.accent;
      ctx.fillRect(X0 + 2, Y0 + 14, X1 - X0 - 4, Y1 - Y0 - 16);
    } else if (ch === 'R') {
      for (y = Y0; y < Y1; y += 2) {
        ctx.fillRect(X0 + (y < Y0 + 14 ? 12 : 18), y, 4, 2);
      }
      ctx.fillStyle = colors.accent;
      ctx.fillRect(X0 + 12, Y0 + 14, 10, 4);
    }
  }

  // Two clumps per half row. Keep paper between the stems so the next
  // row can be seen moving through it. The seed belongs to the ground.
  function rush(x, y, j, h, seed) {
    ctx.fillRect(x, y, 2, 2);
    if (j >= h - 6 && seed % 3 === 0) ctx.fillRect(x - 2, y, 4, 2);
    if (j < 8) ctx.fillRect(x - 2 - even(j / 2), y, 2, 2);
    if (j < 6) ctx.fillRect(x + j + 2, y, 2, 2);
  }
  function fern(x, y, j, h) {
    ctx.fillRect(x, y, 2, 2);
    var reach = Math.min(4, h - j - 2);
    if (j && reach) ctx.fillRect(j % 4 ? x + 2 : x - reach, y, reach, 2);
  }
  // Sculpted faceted mineral spires for Stone Country: high-left lit, shaded right.
  function shard(x, y, j, h, seed) {
    var w = Math.max(2, even((seed % 2 ? 10 : 8) * (1 - j / Math.max(2, h))));
    var left = x - even(w / 2);
    if (j === h - 2 || w <= 2) {
      ctx.fillStyle = colors.ink;
      ctx.fillRect(x, y, 2, 2);
      return;
    }
    ctx.fillStyle = colors.bg;
    ctx.fillRect(left, y, w, 2);
    ctx.fillStyle = colors.ink;
    ctx.fillRect(left, y, 2, 2);
    ctx.fillRect(left + w - 2, y, 2, 2);
    for (var u = 2; u < w - 2; u += 2) {
      stipple(left + u, y, u < w / 2 ? 4 : 12);
    }
    // Crisp interior ridge offset toward the lamp
    if (w >= 6 && j < h - 4) ctx.fillRect(left + 2, y, 2, 2);
  }

  // Undulating kelp fronds for The Deep: paper air between fronds, dark root.
  function kelp(x, y, j, h, seed) {
    var curve = (seed % 2 ? 1 : -1) * Math.round(Math.sin(j * 0.45 + seed) * 2);
    var u = x + even(curve);
    ctx.fillStyle = colors.bg;
    ctx.fillRect(u - 2, y, 4, 2);
    ctx.fillStyle = colors.ink;
    stipple(u - 2, y, 4);
    ctx.fillRect(u, y, 2, 2);
    if (j > 2 && j < h - 2 && (j + seed) % 6 === 0) {
      ctx.fillRect(seed % 2 ? u - 4 : u + 2, y, 2, 2);
    }
  }

  function clumps(sx, base, mx, my, land, part, behind, sway) {
    for (var i = 0; i < 2; i++) {
      var seed = mx * 2 + my * 43 + i + (behind ? 17 : 0);
      // The near row stands in the gaps of the far one, so the bed has air in it
      var x = sx + (behind ? 2 : 10) + 16 * i + even(6 * toss(seed + 3)) - 2;
      var y = base - even(4 * toss(seed + 7));
      var fullH = Math.min(20, y - topY(y, land.tall(seed)));
      var h = Math.max(4, even(fullH + (8 - fullH) * part));
      if (part >= 0.95) h = Math.min(8, y - (base - 16));
      var lean = topX(x, h) - x + sway + 6 * toss(seed + 1) - 3;
      ctx.fillStyle = colors.ink;
      toned(x - 6, y - 2, 14, 4, land.root || 4);
      for (var j = 0; j < h; j += 2) {
        land.plant(x + even(lean * j / h), y - j - 2, j, h, seed);
      }
    }
  }

  // What grows, in two rows a tile: one behind whoever stands in it and one before. Each
  // row is a body, its tips drawn, light under them and dark at the root, and taller than
  // the way to the next, whose dark it breaks. It parts smoothly before a walker (`part` 0..1)
  function growth(sx, base, mx, my, land, part, behind) {
    var sway = isReduced ? 0 : land.sway * Math.sin(breathTime() * 1.3 + mx * 0.7 + my * 0.4);
    var p = typeof part === 'number' ? Math.max(0, Math.min(1, part)) : (part ? 1 : 0);
    if (land.plant) return clumps(sx, base, mx, my, land, p, behind, sway);
    for (var c = 0; c < TILE; c += 4) {
      var n = mx * 16 + c / 2 + my * 37 + (behind ? 5 : 0);
      var seed = Math.floor(n / 6) + my * 13;
      var foot = base - even(4 * toss(seed));
      var h = land.tall(n) * (0.8 + 0.4 * toss(seed + 5));
      var fullH = Math.max(2, Math.min(26, foot - topY(foot, h)));
      var tall = Math.max(2, even(fullH + (8 - fullH) * p));
      if (p >= 0.95) tall = Math.min(8, foot - (base - 16));
      var tip = topX(sx + c, tall) - sx - c + sway;
      ctx.fillStyle = colors.bg;
      for (var j = 0; j < tall; j += 2) {
        var x = sx + c + even(tip * (j / tall) * (j / tall));
        ctx.fillRect(x, foot - j - 2, 2, 2);
      }
      ctx.fillStyle = colors.ink;
      for (j = 0; j < tall; j += 2) {
        x = sx + c + even(tip * (j / tall) * (j / tall));
        stipple(x, foot - j - 2, j === tall - 2 ? 16 : land.root * (1 - j / tall));
      }
    }
  }

  // Standing brambles (B) and dark mist (D), projected across full tile depth under the country lens.
  function barrier(ch, sx, sy, mx, my) {
    var t = breathTime();
    for (var row = 0; row < 2; row++) {
      var base = sy + (row ? 26 : 14);
      if (ch === 'B') {
        // Two staggered rows of arched/crossed thorny canes with high-left catch-light and rare thorn-buds
        for (var i = 0; i < 3; i++) {
          var seed = mx * 7 + my * 13 + row * 11 + i * 5;
          var rx = sx + 4 + i * 10 + (row ? 2 : -2);
          var h = 14 + even(10 * toss(seed));
          var tipX = topX(rx, h) + (i % 2 ? -4 : 4);
          var tipY = topY(base, h);
          var rise = Math.max(4, base - tipY);
          for (var j = 0; j < rise; j += 2) {
            var frac = j / rise;
            var u = rx + even((tipX - rx) * frac + Math.sin(frac * Math.PI) * (i % 2 ? 4 : -4));
            var v = base - j;
            ctx.fillStyle = colors.ink;
            ctx.fillRect(u, v, 4, 2);
            // High-left paper catch-light on the cane
            if (j % 4 === 0 && j < rise - 2) {
              ctx.fillStyle = colors.bg;
              ctx.fillRect(u, v, 2, 2);
            }
            // Cross-thorns
            if (j > 2 && j < rise - 2 && (j + seed) % 6 === 0) {
              ctx.fillStyle = colors.ink;
              ctx.fillRect(u + (i % 2 ? -2 : 4), v, 2, 2);
            }
          }
          // Terracotta thorn-bud at upper junction
          if ((seed % 3) === 0) {
            ctx.fillStyle = colors.accent;
            ctx.fillRect(tipX, tipY + 2, 2, 2);
          }
        }
      } else {
        // Rising stratified mist columns shaded in the 5 Bayer weaves, drifting softly
        var sway = isReduced ? 0 : Math.round(Math.sin(t * 0.9 + mx * 0.8 + row) * 2);
        for (var c = 0; c < TILE; c += 4) {
          var mseed = mx * 11 + my * 17 + row * 7 + c;
          var h = 16 + even(10 * wave(mseed, 16));
          var top = topY(base, h);
          var tip = topX(sx + c, h) + sway;
          var rise = Math.max(4, base - top);
          for (var j = 0; j < rise; j += 2) {
            var frac = j / rise;
            var u = sx + c + even((tip - (sx + c)) * frac);
            var v = base - j;
            var density = (1 - frac) * 14 + (c > 16 ? 4 : 0) + (row ? 2 : 0);
            ctx.fillStyle = colors.bg;
            if (density >= 4) ctx.fillRect(u, v, 4, 2);
            ctx.fillStyle = colors.ink;
            stipple(u, v, density);
            stipple(u + 2, v, density);
          }
        }
        // Subtle lantern-glint core tucked inside the near mist bank
        if (row === 1) {
          ctx.fillStyle = colors.accent;
          ctx.fillRect(sx + 14 + even(sway / 2), base - 10, 2, 2);
        }
      }
    }
  }

  // A trunk, and a crown lit from the high left. No two neighbours stand quite in line.
  var CROWNS = [
    [6, 10, 12, 14, 16, 16, 18, 18, 18, 18, 16, 14, 10, 6],
    [4, 8, 10, 12, 14, 14, 16, 16, 16, 14, 14, 12, 8, 4],
    [4, 6, 8, 10, 10, 12, 12, 14, 14, 16, 16, 16, 14, 8]
  ];
  function tree(sx, sy, mx, my) {
    var own = tileHash(mx, my);
    var crown = CROWNS[own % 3];
    var h = 20 + ((own >> 2) % 5) * 2;
    var x = sx + 12 + ((own >> 5) % 5) * 2;
    var y = sy + 26 + ((own >> 8) % 3) * 2;
    var cx = topX(x, h), cy = topY(y - 2, h);
    ctx.fillStyle = colors.ink;
    for (var v = cy; v < y + 2; v += 2) ctx.fillRect(even(cx + (x - cx) * (v - cy) / (y + 2 - cy)) - 4, v, 8, 2);
    ctx.fillRect(x - 8, y, 16, 2);
    for (var i = 0; i < crown.length; i++) {
      var w = crown[i];
      ctx.fillRect(cx - w, cy + 2 * i - 14, w * 2, 2);
    }
    ctx.fillStyle = colors.bg;
    for (var i = 1; i < crown.length - 1; i++) {
      var w = crown[i];
      v = cy + 2 * i - 14;
      var run = -1;
      for (var dx = 2 - w; dx < w - 2; dx += 2) {
        if (stippleBit(cx + dx, v, 16 - Math.abs(dx + 6) / 2 - Math.abs(i - 3) * 1.5)) {
          if (run < 0) run = cx + dx;
        } else if (run >= 0) {
          ctx.fillRect(run, v, cx + dx - run, 2);
          run = -1;
        }
      }
      if (run >= 0) ctx.fillRect(run, v, cx + w - 2 - run, 2);
    }
  }

  // The deck stays underfoot. Only the piles at its edges rise above it.
  function piling(x, y) {
    var cap = topY(y, 16), tip = topX(x, 16);
    ctx.fillStyle = colors.bg;
    ctx.fillRect(tip - 8, cap - 6, 16, 12);
    ctx.fillStyle = colors.ink;
    for (var v = cap; v <= y; v += 2) {
      var u = even(tip + (x - tip) * (v - cap) / (y - cap));
      ctx.fillRect(u - 4, v, 8, 2);
      ctx.fillStyle = colors.bg;
      if (v < y - 2) ctx.fillRect(u - 2, v, 2, 2);
      ctx.fillStyle = colors.ink;
    }
    ctx.fillRect(tip - 6, cap - 4, 12, 8);
    ctx.fillStyle = colors.bg;
    ctx.fillRect(tip - 4, cap - 2, 8, 2);
  }

  // One upright, lit down its left side
  function post(x, y, h) {
    var tip = topX(x, h), top = topY(y, h);
    for (var v = top; v <= y; v += 2) {
      var u = even(tip + (x - tip) * (v - top) / (y - top));
      ctx.fillStyle = colors.ink;
      ctx.fillRect(u - 4, v, 8, 2);
      ctx.fillStyle = colors.bg;
      ctx.fillRect(u - 2, v, 2, 2);
    }
  }

  // The way into the next country: two posts and a beam across the road, warm at its ends,
  // and barred until it opens. One reached from behind is low, to hide less of who is there.
  function gate(sx, sy, mx, my) {
    var y = sy + 26, h = isRoad(mx, my + 1) ? 34 : 22;
    post(sx, y, h);
    post(sx + TILE, y, h);
    var left = topX(sx, h), right = topX(sx + TILE, h), beam = topY(y, h);
    ctx.fillStyle = colors.ink;
    ctx.fillRect(left - 10, beam - 8, right - left + 20, 8);
    ctx.fillStyle = colors.bg;
    ctx.fillRect(left - 8, beam - 6, right - left + 16, 2);
    ctx.fillStyle = colors.accent;
    ctx.fillRect(left - 8, beam - 4, 4, 4);
    ctx.fillRect(right + 4, beam - 4, 4, 4);
    var shut = barred(mx, my);
    if (!shut) return;
    ctx.fillStyle = colors.ink;
    for (var bar = 6; bar <= 22; bar += 8) ctx.fillRect(topX(sx, bar), topY(y, bar), topX(sx + TILE, bar) - topX(sx, bar), 2);
    ask(shut, even((left + right) / 2), beam - 8);
  }

  // What a shut way asks of the lead, on a board above it, clear of whoever stands below
  function ask(shut, x, foot) {
    if (!shut || !shut.asks) return;
    ctx.fillStyle = colors.ink;
    ctx.fillRect(x - 12, foot - 22, 24, 24);
    ctx.fillStyle = colors.bg;
    ctx.fillRect(x - 10, foot - 20, 20, 20);
    drawSigil(shut.asks, x - 7, foot - 17, 2, colors.ink);
  }

  // An open shrine. The cross on the floor stays visible through the arch.
  function shrine(x, y, half, h) {
    var lintel = topY(y, h);
    post(x - half, y, h);
    post(x + half, y, h);
    var mid = topX(x, h);
    var span = topX(x + half, h) - topX(x - half, h);
    var left = topX(x - half, h);
    ctx.fillStyle = colors.ink;
    ctx.fillRect(left - 6, lintel - 6, span + 12, 8);
    ctx.fillRect(left, lintel - 10, span, 4);
    ctx.fillStyle = colors.bg;
    ctx.fillRect(left - 4, lintel - 4, span + 8, 2);
    ctx.fillStyle = colors.accent;
    ctx.fillRect(mid - 2, lintel, 4, 6);
  }

  // What stands leaves a shade to the lower right
  function shade(x, y, w) {
    ctx.fillStyle = colors.ink;
    for (var i = 0; i < 4; i++) toned(even(x) + 4 * i, even(y) + 2 * i, w - 2 * i, 2, 5);
  }

  // How dark the water is along one line of it. The crest moves over a fixed screen, so
  // only the density changes.
  function swell(land, mx, y) {
    return land.tide[0] + land.tide[1] * Math.sin(breathTime() * land.tide[2] + mx * 0.6 + y * 0.21);
  }

  function water(sx, sy, mx, my, land) {
    var x, y;
    ctx.fillStyle = colors.ink;
    for (y = 0; y < TILE; y += 2) toned(sx, sy + y, TILE, 2, swell(land, mx, my * TILE + y));
    // It lies lower than the land, so the bank it is cut from shows
    if (tileAt(mx, my - 1) === '=') toned(sx, sy, TILE, 6, 12); // the shade of a deck
    else if (!isOpen(mx, my - 1)) {
      for (x = 0; x < TILE; x += 2) {
        // In the sky there is nothing under the land, and its underside hangs ragged
        var depth = land.aloft ? 10 + even(16 * toss((mx * 16 + x / 2 >> 1) + my * 5)) : topY(sy, -10) - sy;
        ctx.fillStyle = colors.bg;
        ctx.fillRect(sx + x, sy, 2, depth);
        ctx.fillStyle = colors.ink;
        var worn = x < CAPE && isWorn(mx, my - 1, -1, 1) || x >= TILE - CAPE && isWorn(mx, my - 1, 1, 1);
        for (y = 0; y < depth; y += 2) {
          var tone = land.aloft ? (y >= depth - 2 ? 16 : 4 + 8 * y / depth) : land.face(mx * TILE + x, y);
          stipple(sx + x, sy + y, y === 0 && !worn ? 16 : tone);
        }
      }
    }
    ctx.fillStyle = colors.ink;
    // Each edge stops short where the land at its end is worn away
    var a, b;
    if (!isOpen(mx - 1, my)) {
      a = isWorn(mx - 1, my, 1, -1) ? CAPE : 0;
      b = isWorn(mx - 1, my, 1, 1) ? CAPE : 0;
      ctx.fillRect(sx, sy + a, Math.max(2, topX(sx, -10) - sx), TILE - a - b);
    }
    if (!isOpen(mx + 1, my)) {
      a = isWorn(mx + 1, my, -1, -1) ? CAPE : 0;
      b = isWorn(mx + 1, my, -1, 1) ? CAPE : 0;
      var rim = Math.min(sx + TILE - 2, topX(sx + TILE, -10));
      ctx.fillRect(rim, sy + a, sx + TILE - rim, TILE - a - b);
    }
    // The near bank hides its own face. Only its edge is seen.
    if (!isOpen(mx, my + 1) && tileAt(mx, my + 1) !== '=') {
      a = isWorn(mx, my + 1, -1, -1) ? CAPE : 0;
      b = isWorn(mx, my + 1, 1, -1) ? CAPE : 0;
      ctx.fillRect(sx + a, sy + TILE - 2, TILE - a - b, 2);
    }
  }

  // Open land that runs out between two shores has its corner worn off. Which corner is
  // told by which way it points, [right, down].
  var CAPE = 12;
  function isWorn(mx, my, right, down) {
    return '."'.indexOf(tileAt(mx, my)) >= 0 && isOpen(mx + right, my) && isOpen(mx, my + down) && isOpen(mx + right, my + down);
  }
  function capes(sx, sy, mx, my, land) {
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) {
      if (!isWorn(mx, my, c[0], c[1])) return;
      for (var v = 0; v < CAPE; v += 2) {
        var y = c[1] < 0 ? v : TILE - 2 - v;
        for (var u = 0; u < CAPE - v; u += 2) {
          var x = c[0] < 0 ? u : TILE - 2 - u;
          ctx.fillStyle = colors.bg;
          ctx.fillRect(sx + x, sy + y, 2, 2);
          ctx.fillStyle = colors.ink;
          stipple(sx + x, sy + y, u + v === CAPE - 2 ? 16 : c[1] > 0 ? land.face(mx * TILE + x, 6) : swell(land, mx, my * TILE + y));
        }
      }
    });
  }

  function isRoad(mx, my) { return ',=dH'.indexOf(tileAt(mx, my)) >= 0; }

  // A pale track, worn round at its turns, with a broken verge of small stones
  function road(sx, sy, mx, my) {
    var own = tileHash(mx, my);
    ctx.fillStyle = colors.bgSoft;
    ctx.fillRect(sx, sy, TILE, TILE);
    var n = !isRoad(mx, my - 1), s = !isRoad(mx, my + 1), w = !isRoad(mx - 1, my), e = !isRoad(mx + 1, my);
    ctx.fillStyle = colors.bg;
    for (var v = 0; v < 10; v += 2) {
      if (n && w) ctx.fillRect(sx, sy + v, 10 - v, 2);
      if (n && e) ctx.fillRect(sx + TILE - 10 + v, sy + v, 10 - v, 2);
      if (s && w) ctx.fillRect(sx, sy + TILE - 2 - v, 10 - v, 2);
      if (s && e) ctx.fillRect(sx + TILE - 10 + v, sy + TILE - 2 - v, 10 - v, 2);
    }
    ctx.fillStyle = colors.ink;
    for (var k = 0; k < 3; k++) {
      var at = 6 + 8 * k + (own >> 3 * k) % 3 * 2, inset = (own >> 9 + k) % 2 * 2;
      if (n && own >> k & 1) ctx.fillRect(sx + at, sy + inset, 2, 2);
      if (s && own >> k + 3 & 1) ctx.fillRect(sx + at + 2, sy + TILE - 2 - inset, 2, 2);
      if (w && own >> k + 6 & 1) ctx.fillRect(sx + inset, sy + at, 2, 2);
      if (e && own >> k + 9 & 1) ctx.fillRect(sx + TILE - 2 - inset, sy + at + 2, 2, 2);
    }
    ctx.fillStyle = colors.line;
    ctx.fillRect(sx + 4 + own % 4 * 3, sy + 7 + (own >> 3) % 3 * 4, 4, 2);
    ctx.fillRect(sx + 16 + (own >> 5) % 3 * 3, sy + 19 + (own >> 7) % 2 * 5, 4, 2);
  }

  // The road under a gate goes on out of sight
  function threshold(sx, sy, mx, my) {
    var fromBelow = isRoad(mx, my + 1);
    ctx.fillStyle = colors.bgSoft;
    ctx.fillRect(sx, sy, TILE, TILE);
    ctx.fillStyle = colors.ink;
    for (var y = 0; y < TILE; y += 2) toned(sx, sy + y, TILE, 2, (fromBelow ? TILE - y : y) / 2 - 2);
  }

  // The line round a shrine's cross is half a pixel off the game's grid, so the pen cannot
  // rule it. It waits here for the ground to be laid.
  var rings = [];

  // The ground itself, and what lies flat on it
  function drawTile(ch, sx, sy, mapX, mapY, region) {
    ctx.fillStyle = colors.bg;
    ctx.fillRect(sx, sy, TILE, TILE);
    if (heightAt(mapX, mapY) || ch === ' ') return;

    var land = LAND[region] || LAND.Shallows;
    if (ch === 'T') {
      shade(sx + 14, sy + 26, 20);
    } else if (ch === '~') water(sx, sy, mapX, mapY, land);
    else if (ch === ',') road(sx, sy, mapX, mapY);
    else if (ch === 'd' && isGate(mapX, mapY)) threshold(sx, sy, mapX, mapY);
    else if (ch === '.' || ch === '"') { // what grows on the wild ground stands, in growth()
      var own = tileHash(mapX, mapY);
      if (ch === '.' && own % 5 === 0) {
        ctx.fillStyle = colors.ink;
        land.fleck.forEach(function (f) { ctx.fillRect(sx + 4 + (own >> 4) % 4 * 2 + f[0], sy + 6 + (own >> 7) % 6 * 2 + f[1], f[2], f[3]); });
      }
      capes(sx, sy, mapX, mapY, land);
    } else if (ch === '=') {
      ctx.fillStyle = colors.bgSoft;
      ctx.fillRect(sx, sy, TILE, TILE);
      ctx.fillStyle = colors.ink;
      for (var board = 0; board < TILE; board += 8) {
        ctx.fillRect(sx, sy + board, TILE, 2);
        ctx.fillRect(sx + (board % 16 ? 6 : 24), sy + board + 4, 2, 2);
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
      rings.push([sx + 5, sy + 5, 1 + hPulse]);
      ctx.fillStyle = colors.accent;
      ctx.fillRect(sx + 14, sy + 9, 4, 14);
      ctx.fillRect(sx + 9, sy + 14, 14, 4);
    } else if (ch === 'B' || ch === 'D') {
      ctx.fillStyle = colors.bgSoft;
      ctx.fillRect(sx, sy, TILE, TILE);
      ctx.fillStyle = colors.ink;
      toned(sx, sy + 6, TILE, 22, ch === 'D' ? 8 : 4);
      ctx.fillStyle = colors.accent;
      ctx.fillRect(sx + 14, sy + 24, 4, 2);
    } else if (ch === 'V') {
      ctx.fillStyle = colors.ink;
      ctx.fillRect(sx, sy, TILE, TILE);
      ctx.fillStyle = colors.bg;
      for (var dy = 0; dy < 32; dy += 8) {
        ctx.fillRect(sx + (dy % 16), sy + dy, 8, 2);
      }
      ctx.fillStyle = colors.accent;
      ctx.fillRect(sx + 14, sy + 14, 4, 4);
    }
  }

  // The slow Bayer tide along the foot of the title and of every ending, from `top` down
  function tide(top, level, rise) {
    var phase = isReduced ? 1.4 : breathTime() * 0.48;
    for (var y = top; y < VIEW_H; y += 8) {
      for (var x = 0; x < VIEW_W; x += 8) {
        var nx = (x / VIEW_W) * 2 - 1;
        var ny = (y - top) / (VIEW_H - top);
        var dark = level + ny * rise + 0.16 * Math.sin(nx * 3.4 + phase) + 0.08 * Math.cos(nx * 2.1 - phase * 0.6);
        if (dark <= bayer4[((y / 8) % 4) * 4 + ((x / 8) % 4)] / 16) continue;
        ctx.fillStyle = dark > 0.94 ? colors.accent : colors.ink;
        ctx.fillRect(x, y, 8, 8);
      }
    }
  }

  // Mola's own blink, while she is her own drawing (the eye is at [16, 28, 23, 32] of 64)
  function blinkMola(x, y, scale) {
    if (isReduced || !titleTurn.resting() || breathTime() % 6.6 <= 6.2) return;
    ctx.fillStyle = colors.bg;
    ctx.fillRect(x + 16 * scale, y + 28 * scale, 8 * scale, 5 * scale);
    ctx.fillStyle = colors.ink;
    ctx.fillRect(x + 16 * scale, y + 30 * scale, 8 * scale, scale);
  }

  function renderTitle() {
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    var t = breathTime();
    tide(216, 0.22, 0.66);

    var mola = titleTurn.paint(colors) || getSprite('avatar.svg', true);
    var mBob = isReduced ? 0 : Math.round(Math.sin(t * 0.9));
    ctx.strokeStyle = colors.line;
    ctx.lineWidth = 1;
    if (mola) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(mola, 176, 20 + mBob, 128, 128);
      blinkMola(176, 20 + mBob, 2);
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = colors.ink;
    ctx.font = 'italic 500 38px "Cormorant Garamond", Georgia, serif';
    drawText('Strata', VIEW_W / 2, 188);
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

  function drawChest(x, y) {
    shade(x + 8, y + 24, 22);
    ctx.fillStyle = colors.ink;
    var lid = topX(x + 16, 10), rim = topY(y + 24, 10);
    for (var v = rim; v <= y + 24; v += 2) {
      ctx.fillRect(even(lid + (x + 16 - lid) * (v - rim) / (y + 24 - rim)) - 11, v, 22, 2);
    }
    ctx.fillRect(lid - 11, rim - 8, 22, 10);
    ctx.fillStyle = colors.accent;
    ctx.fillRect(lid - 9, rim - 6, 18, 4);
    ctx.fillStyle = colors.bg;
    ctx.fillRect(lid - 2, rim - 2, 4, 4);
  }

  // The gap between the posts stays level, even at the room exit.
  function drawPosts(x, y, e) {
    for (var side = 4; side <= 28; side += 24) {
      piling(x + side, y + 24);
      ctx.fillStyle = colors.accent;
      ctx.fillRect(topX(x + side, 16) - 2, topY(y + 24, 16), 4, 4);
    }
    if (e.active) return;
    ctx.fillStyle = colors.ink;
    for (var bar = 6; bar <= 12; bar += 6) ctx.fillRect(topX(x + 4, bar), topY(y + 24, bar), topX(x + 28, bar) - topX(x + 4, bar), 2);
    ask(e, x + TILE / 2, y + 52); // you come to the pier's end from behind, so it stands beyond
  }

  // Each creature keeps its own time. The hash of its drawing names the rhythm: some bob,
  // some sway, some hold still.
  var tempers = {};
  function temper(svgFile) {
    if (tempers[svgFile] === undefined) {
      var h = 0;
      for (var i = 0; i < svgFile.length; i++) h = (h * 31 + svgFile.charCodeAt(i)) | 0;
      tempers[svgFile] = Math.abs(h);
    }
    return tempers[svgFile];
  }

  // Where that has it now, [right, down]. All of them hop once when you first come near,
  // then attend while you stand close.
  function bearing(e, t) {
    if (isReduced) return [0, 0];
    var near = Math.abs(e.x - view.player_x) + Math.abs(e.y - view.player_y);
    var key = view.map.id + ':' + e.id;
    if (near <= 2 && noticed[key] === undefined) noticed[key] = t;
    if (near > 3) delete noticed[key];
    var since = noticed[key] === undefined ? Infinity : t - noticed[key];
    if (since < 0.35) return [0, -Math.round(2 * Math.sin(Math.PI * since / 0.35))];
    if (near <= 1) return [0, 0];
    var own = temper(e.svg_file), phase = (own % 628) / 100;
    if (own % 3 === 0) return [0, Math.round(Math.sin(t * 2.0 + phase))];
    if (own % 3 === 1) return [Math.round(Math.sin(t * 1.45 + phase)), 0];
    return [0, 0];
  }

  // `upper` draws only the face and shoulders, for one that a wall would otherwise cover.
  function drawCreature(e, x, y, t, upper) {
    var sprite = getStanding(e.svg_file);
    var at = bearing(e, t);
    if (!upper) shade(x + 6, y + 24, 30);
    if (!sprite) {
      ctx.fillStyle = colors.ink;
      ctx.fillRect(x + 10, y + 10, 12, 12);
    } else pen.stamp(sprite, 42, upper ? 27 : 42, x - 5 + at[0], y - 11 + at[1]);
    if (!e.beckons) return;
    // Breathing terracotta pip: there is more to say here than usual
    var pip = isReduced ? 6 : (Math.sin(t * 2.0 + temper(e.svg_file) % 7) > 0 ? 6 : 4);
    var inset = (6 - pip) / 2;
    ctx.fillStyle = colors.bg;
    ctx.fillRect(x + 26, y - 14, 10, 10);
    ctx.fillStyle = colors.accent;
    ctx.fillRect(x + 28 + inset, y - 12 + inset, pip, pip);
  }

  function drawEntity(e, x, y, t) {
    if (e.kind === 'chest') drawChest(x, y);
    else if (e.kind === 'mark') drawMark(x, y);
    else if (e.kind === 'portal') {
      if (view.map.interior || tileAt(e.x, e.y) !== 'd') drawPosts(x, y, e); // a doorway says it itself
    } else if (e.kind === 'npc' && e.svg_file) drawCreature(e, x, y, t);
  }

  // A step is taken at once by the game; the picture walks after it.
  var eye = null;
  var glideRaf = 0;
  function follow() {
    var cam = camera();
    var now = performance.now();
    var want = [cam.x, cam.y, view.player_x, view.player_y].map(function (n) { return n * TILE; });
    // Keep camera() in map coordinates for the tools. Only the picture has margins.
    if (view.map.width < COLS) want[0] = (view.map.width - COLS) * TILE / 2;
    var off = function (w, i) { return Math.abs(w - eye.at[i]); };
    if (isReduced || !eye || eye.map !== view.map.id || Math.max.apply(null, want.map(off)) > 3 * TILE) {
      eye = { map: view.map.id, at: want, walking: false };
    } else {
      var dt = eye.walking ? Math.min(now - eye.then, 50) : 16;
      eye.at = eye.at.map(function (at, i) {
        // A tile in 140 ms, and faster the further behind it is
        var most = Math.max(TILE, Math.abs(want[i] - at)) * dt / 140;
        return at + Math.max(-most, Math.min(most, want[i] - at));
      });
      eye.walking = eye.at.some(function (at, i) { return at !== want[i]; });
      if (eye.walking && !glideRaf) {
        glideRaf = window.requestAnimationFrame(function () {
          glideRaf = 0;
          render();
        });
      }
    }
    eye.then = now;
    return eye.at.map(even);
  }

  // An opaque reading surface: one flat ground and a ruled edge
  function panel(x, y, w, h, fill, line) {
    var inset = line === 2 ? 0 : 0.5;
    ctx.fillStyle = fill || colors.bg;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = colors.ink;
    ctx.lineWidth = line || 1;
    ctx.strokeRect(x + inset, y + inset, w - 2 * inset, h - 2 * inset);
  }

  // The near edge of an opaque reading surface. Project its foot back
  // from the fixed lip, so the type never moves. Grain belongs to the frame.
  function ledge(x, y, width, height) {
    var left = topX(x, -height), right = topX(x + width, -height);
    var bottom = topY(y, -height);
    var country = grain;
    grain = [0, 0];
    for (var row = y; row < bottom; row += 2) {
      var f = (row - y) / (bottom - y);
      var l = even(x + (left - x) * f), r = even(x + width + (right - x - width) * f);
      ctx.fillStyle = colors.bg;
      ctx.fillRect(l, row, r - l, 2);
      ctx.fillStyle = colors.ink;
      if (row === bottom - 2) ctx.fillRect(l, row, r - l, 2);
      else toned(l, row, r - l, 2, 4 + f * 8);
    }
    grain = country;
  }

  function renderOverworld(progress) {
    var map = view.map;
    var at = follow();
    var left = Math.floor(at[0] / TILE);
    var top = Math.floor(at[1] / TILE);
    grain = [at[0], at[1]];

    ctx = pen;
    rings = [];
    // One row and column more than fit, and two more below, for what reaches up into view
    function each(my, draw) {
      for (var mx = left - 2; mx <= left + COLS + 1; mx++) draw(tileAt(mx, my), mx * TILE - at[0], my * TILE - at[1], mx, my);
    }
    var my;
    for (my = top; my <= top + ROWS; my++) {
      each(my, function (ch, sx, sy, mx, my) { drawTile(ch, sx, sy, mx, my, map.region); });
    }

    var crossing = progress !== undefined;
    if (crossing || rings.length) {
      pen.lay();
      glass.strokeStyle = colors.accent;
      rings.forEach(function (r) {
        glass.lineWidth = r[2];
        glass.strokeRect(r[0], r[1], 22, 22);
      });
      if (crossing) partFrame(progress, false);
      pen.clearRect(0, 0, VIEW_W, VIEW_H);
    }
    var settled = !crossing || progress >= 0.9;
    var band = -1, first, fraction;

    // Then all that stands, from the far row to the near one
    var t = breathTime();
    var land = LAND[map.region] || LAND.Shallows;
    var hop = eye.walking ? -2 * (Math.floor((at[2] + at[3]) / 16) & 1) : isReduced ? 0 : (Math.sin(t * 1.6) > 0 ? 1 : 0);
    // The stride swaps legs on the hop's own beat; standing still, she blinks.
    var step = eye.walking ? (Math.floor((at[2] + at[3]) / 16) & 1) : -1;
    var blink = !isReduced && !eye.walking && (t % 4.3) >= 4.16;
    var heroRow = Math.round(at[3] / TILE + 0.2);
    var nearPortal = null;
    var npcTiles = {};
    map.entities.forEach(function (e) {
      if (e.active && e.kind !== 'portal') npcTiles[e.x + ',' + e.y] = true;
      if (!e.active || e.kind !== 'portal') return;
      var dist = Math.abs(e.x - view.player_x) + Math.abs(e.y - view.player_y);
      if (dist <= 2 && (!nearPortal || dist < nearPortal.dist)) nearPortal = { name: e.name, dist: dist };
    });
    function partFor(mx, my) {
      var npcPart = npcTiles[mx + ',' + my] ? 1 : 0;
      var heroDist = Math.hypot(mx * TILE - at[2], my * TILE - at[3]);
      var heroPart = Math.max(0, Math.min(1, 1 - heroDist / (TILE * 0.95)));
      return Math.max(npcPart, heroPart);
    }
    for (my = top; my <= top + ROWS + 1; my++) {
      if (crossing) {
        var next = Math.max(0, Math.min(2, Math.floor((my * TILE - at[1] + 16) * 3 / VIEW_H)));
        if (next !== band) {
          // A crown can reach two rows above its foot.
          var row = Math.floor((my * TILE - at[1]) / 8) * 8;
          if (band >= 0) {
            finishBand(fraction, first, row + 16);
            pen.clearRect(0, 0, VIEW_W, VIEW_H);
          }
          band = next;
          first = row - 64;
          fraction = (progress - 0.12 - 0.18 * band) / (0.5 - 0.04 * band);
        }
      }
      each(my, function (ch, sx, sy, mx, my) {
        if (ch === 'B' || ch === 'D') barrier(ch, sx, sy, mx, my);
        else if (ch === 'H' && tileAt(mx - 1, my) !== 'H') {
          var width = tileAt(mx + 1, my) === 'H' ? TILE * 2 : TILE;
          // In a room the first row is against the wall under the HUD.
          var lowArch = map.interior && my === 1;
          shrine(sx + width / 2, sy + 24, width / 2 - 2, lowArch ? 14 : 24);
        } else if (ch === '=') {
          if (tileAt(mx - 1, my) !== '=') piling(sx, sy + 24);
          if (tileAt(mx + 1, my) !== '=') piling(sx + TILE, sy + 24);
        } else if (ch === 'd' && isGate(mx, my)) gate(sx, sy, mx, my);
        else if (heightAt(mx, my)) {
          block(ch, sx, sy, mx, my, land);
          if (ch === 'd') ask(barred(mx, my), topX(sx + TILE / 2, DOOR), topY(sy + TILE, DOOR) - 4);
        }
        else if (ch === '"') growth(sx, sy + 16, mx, my, land, 0, true);
      });
      map.entities.forEach(function (e) {
        // Restore the far row's faces over high stone walls, never over open shrine arches.
        if (e.active && e.y === my - 1 && e.kind === 'npc' && e.svg_file &&
            heightAt(e.x, my) > 0 &&
            e.x >= left - 1 && e.x <= left + COLS + 1) {
          drawCreature(e, e.x * TILE - at[0], e.y * TILE - at[1], t, true);
        }
      });
      map.entities.forEach(function (e) {
        if ((e.active || e.kind === 'portal') && e.y === my && e.x >= left - 1 && e.x <= left + COLS + 1) drawEntity(e, e.x * TILE - at[0], e.y * TILE - at[1], t);
      });
      if (my === heroRow) {
        shade(at[2] - at[0] + 10, at[3] - at[1] + 24, 20);
        if (settled) drawHero(at[2] - at[0], at[3] - at[1], view.facing, hop, false, step, blink);
      }
      each(my, function (ch, sx, sy, mx, my) {
        if (ch === 'T' && !map.interior) tree(sx, sy, mx, my);
        else if (ch === '"') growth(sx, sy + 32, mx, my, land, partFor(mx, my));
      });
    }

    if (crossing) {
      finishBand(fraction, first, VIEW_H);
      ctx = glass;
    }

    // Let the foreground take the legs, never the face or the scarf.
    drawHero(at[2] - at[0], at[3] - at[1], view.facing, hop, settled, step, blink);
    renderBarPlate();
    if (!crossing) pen.lay();
    ctx = glass;

    renderBar(nearPortal);
    if (view.mode === 'overworld' && view.toast) renderToast();
  }

  function leadKind() {
    return view.party && view.party.length > 0 ? view.party[0].distinctive : '';
  }

  // The bar across the top is whole pixels too, up to its lines and words: its plate, and
  // the lead's sigil in a deeper seat. Only the underside breathes.
  function renderBarPlate() {
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, VIEW_W, 24);
    ledge(0, 20, VIEW_W, 4);
    if (!leadKind()) return;
    var x = VIEW_W - 24;
    var lift = !isReduced && Math.sin(breathTime() * 1.2) > 0.35 ? 2 : 0;
    ctx.fillStyle = colors.bg;
    ctx.fillRect(x - 6, 0, VIEW_W - x + 6, 22);
    ledge(x - 6, 22, VIEW_W - x + 6, 4 + lift);
    drawSigil(leadKind(), x, 5, 2, colors.ink);
  }

  // And what stands on it: place, the way out nearby, hairline meters, chime stones
  function renderBar(nearPortal) {
    var rightX = VIEW_W - (leadKind() ? 62 : 40);
    drawChimeStones(rightX, 9, view.chimes);
    rightX -= 10;

    // SP bar + value
    ctx.textAlign = 'right';
    ctx.font = '600 ' + type(9, 1.25) + 'px "Manrope", sans-serif';
    ctx.fillStyle = colors.inkSoft;
    rightX -= 36;
    drawBar(rightX, 9, 36, 6, view.sp / Math.max(1, view.max_sp), colors.inkSoft);
    drawText(String(view.sp), rightX - 4, 15);
    rightX -= 28;

    // HP bar + value
    ctx.fillStyle = colors.ink;
    rightX -= 42;
    drawBar(rightX, 9, 42, 6, view.hp / Math.max(1, view.max_hp), colors.ink);
    drawText(String(view.hp), rightX - 4, 15);

    ctx.textAlign = 'left';
    ctx.font = '600 ' + type(11, 1.25) + 'px "Manrope", sans-serif';
    ctx.fillStyle = colors.ink;
    var placeText = view.map.name.toUpperCase();
    drawText(placeText, 10, 16);
    if (nearPortal) {
      var px = 16 + ctx.measureText(placeText).width;
      ctx.fillStyle = colors.accent;
      ctx.font = '600 ' + type(10, 1.25) + 'px "Manrope", sans-serif';
      drawText('→ ' + nearPortal.name, px, 16, rightX - 30 - px);
    }

  }

  function renderToast() {
    var size = type(11), line = Math.round(size * 14 / 11);
    ctx.font = '500 ' + size + 'px "Manrope", sans-serif';
    var tl = wrapText(view.toast, VIEW_W - 48).slice(0, 3);
    var th = 12 + tl.length * line;
    ledge(10, VIEW_H - 8, VIEW_W - 20, 8);
    panel(10, VIEW_H - 8 - th, VIEW_W - 20, th);
    ctx.textAlign = 'center';
    ctx.fillStyle = colors.ink;
    for (var ti = 0; ti < tl.length; ti++) {
      drawText(tl[ti], VIEW_W / 2, VIEW_H - th - 2 + size + ti * line);
    }
  }

  function renderDialogue() {
    if (view.battle) renderBattle();
    else renderOverworld();
    var d = view.dialogue;
    if (!d) return;

    var bx = 12;
    var bw = VIEW_W - 24;
    var tx = bx + (d.speaker_svg ? 88 : 14);
    // Set at reading size, or as near it as leaves the speakers in sight above the box.
    var size, line, lines, rows, bh;
    for (var r = reading; ; r -= 0.05) {
      size = Math.round(24 * r) / 2;
      line = Math.round(16 * r);
      ctx.font = '400 ' + size + 'px "Manrope", sans-serif';
      lines = wrapText(d.text, bx + bw - tx - 16);

      // Reserve the selected weight for every answer. Moving the cursor
      // must never rewrap its neighbours or shift their touch targets.
      rows = [];
      var rx = tx;
      ctx.font = '600 ' + size + 'px "Manrope", sans-serif';
      d.choices.forEach(function (label, idx) {
        var w = Math.min(bx + bw - tx - 16, Math.ceil(ctx.measureText(label).width) + 11);
        if (!rows.length || rx + w > bx + bw - 16) {
          rows.push([]);
          rx = tx;
        }
        rows[rows.length - 1].push({ label: label, idx: idx, x: rx, w: w });
        rx += w + 14;
      });
      bh = Math.max(118, 30 + (1 + lines.length + rows.length) * line);
      if (bh <= 178 || r < 1.05) break;
    }
    // Grow upwards from the same foot when prose and choices need more lines.
    var by = VIEW_H - 12 - bh;
    ledge(bx, by + bh, bw, 12);
    panel(bx, by, bw, bh, colors.bg, 2);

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
    }

    ctx.textAlign = 'left';
    ctx.font = 'italic 600 ' + line + 'px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = colors.accent;
    var spPiece = d.speaker_slug ? pieceBySlug(d.speaker_slug) : null;
    var nameX = tx;
    if (spPiece && drawSigil(spPiece.distinctive, tx, by + 13, 1.5, colors.accent)) {
      nameX = tx + 15;
    }
    drawText(d.speaker, nameX, by + 7 + line);

    ctx.font = '400 ' + size + 'px "Manrope", sans-serif';
    ctx.fillStyle = colors.ink;
    for (var i = 0; i < lines.length; i++) {
      drawText(lines[i], tx, by + 28 + (i + 1) * line);
    }

    if (rows.length) {
      var cy = by + bh - 12;
      rows.forEach(function (row, ri) {
        var ry = cy - (rows.length - 1 - ri) * line;
        row.forEach(function (cell) {
          var on = cell.idx === d.choice_idx;
          if (on) {
            ctx.fillStyle = colors.accent;
            ctx.fillRect(cell.x, ry - Math.round(size / 3) - 5, 5, 5);
          }
          ctx.font = (on ? '600 ' : '400 ') + size + 'px "Manrope", sans-serif';
          ctx.fillStyle = on ? colors.accent : colors.ink;
          drawText(cell.label, cell.x + 11, ry, cell.w - 11);
          targets.push({ x: cell.x, y: ry - line + 4, w: cell.w, h: line - 1, press: function () { dispatch({ Select: cell.idx }); } });
        });
      });
    }

    // A tap anywhere on the box turns its page. With choices up, only a choice does.
    if (!d.choices.length) targets.push({ x: bx, y: by, w: bw, h: bh, press: function () { dispatch('Confirm'); } });

    // Quiet 1-bit pixel indicators instead of wordy prompts
    var ix = bx + bw - 22;
    var iy = by + bh - 16;
    if (d.choices && d.choices.length > 0) {
      // The drawn choices are the prompt now; no fork glyph.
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

  // A low plinth through either lens, the country's or the battle stage's, with its top left
  // paper so that whoever stands on it keeps a clean foot
  function slab(lensX, lensY, x0, y0, w, d, h, southTone) {
    var x1 = x0 + w, y1 = y0 + d;
    var X0 = lensX(x0, h), X1 = lensX(x1, h), Y0 = lensY(y0, h), Y1 = lensY(y1, h);
    var i, x, y, l, r;
    if (X1 < x1) {
      ctx.fillStyle = colors.ink;
      for (x = X1; x < x1; x += 2) {
        i = (x - X1) / Math.max(1, x1 - X1);
        y = even(Y0 + (y0 - Y0) * i);
        ctx.fillRect(x, y, 2, Math.max(2, even(Y1 + (y1 - Y1) * i) - y));
      }
    }
    if (x0 < X0) {
      for (x = x0; x < X0; x += 2) {
        i = (x - x0) / Math.max(1, X0 - x0);
        y = even(y0 + (Y0 - y0) * i);
        var foot = even(y1 + (Y1 - y1) * i);
        ctx.fillStyle = colors.bg;
        ctx.fillRect(x, y, 2, Math.max(2, foot - y));
        ctx.fillStyle = colors.ink;
        toned(x, y, 2, Math.max(2, foot - y), x === x0 ? 16 : 4);
      }
    }
    // Solid architectural south face bounded cleanly between projected top and ground foot
    if (Y1 < y1) {
      for (y = Y1; y < y1; y += 2) {
        i = (y - Y1) / Math.max(1, y1 - Y1);
        l = even(X0 + (x0 - X0) * i);
        r = even(X1 + (x1 - X1) * i);
        ctx.fillStyle = colors.bg;
        ctx.fillRect(l, y, Math.max(2, r - l), 2);
        ctx.fillStyle = colors.ink;
        toned(l, y, Math.max(2, r - l), 2, southTone);
        ctx.fillRect(l, y, 2, 2);
        ctx.fillRect(Math.max(l, r - 2), y, 2, 2);
      }
      ctx.fillStyle = colors.ink;
      ctx.fillRect(x0, y1 - 2, w, 2);
    }
    ctx.fillStyle = colors.bg;
    ctx.fillRect(X0, Y0, Math.max(2, X1 - X0), Math.max(2, Y1 - Y0));
    ctx.fillStyle = colors.ink;
    ctx.fillRect(X0, Y0, Math.max(2, X1 - X0), 2);
    ctx.fillRect(X0, Y1 - 2, Math.max(2, X1 - X0), 2);
    ctx.fillRect(X0, Y0, 2, Math.max(2, Y1 - Y0));
    ctx.fillRect(X1 - 2, Y0, 2, Math.max(2, Y1 - Y0));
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

  function renderBattle(encP) {
    var b = view.battle;
    if (!b) return;
    var enc = typeof encP === 'number' ? Math.max(0, Math.min(1, encP)) : 1;
    var t = breathTime();
    var kind = b.distinctive;
    var trustReady = b.trust >= b.trust_needed;
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // Stage lens shares the country's height projection: one lamp (high-left), five Bayer weaves.
    var swayX = (!isReduced && b.outcome === 'ongoing') ? Math.sin(t * 0.7) * 3 : 0;
    var swayY = (!isReduced && b.outcome === 'ongoing') ? Math.cos(t * 0.45) * 1.5 : 0;
    var encCamY = enc < 1 ? -10 * (1 - enc) : 0;
    var camX = isReduced ? 0 : (swayX + battleMotion.camX);
    var camY = isReduced ? 0 : (swayY + battleMotion.camY + encCamY);
    var stageMidX = 240 + camX;
    var stageMidY = 116 + camY;
    var STAGE_REACH = 260;
    function sX(x, h) { return even(x + (x - stageMidX) * h / STAGE_REACH); }
    function sY(y, h) { return even(y - h + (y - stageMidY) * h / STAGE_REACH); }

    var savedGrain = grain;
    grain = [even(camX), 0];

    // Crisp upright column matching shrine() / piling(): solid ink shaft, high-left paper catch-light, flat cap.
    function stagePillar(cx, footY, halfW, h, capH) {
      var capY = sY(footY, h);
      var tipX = sX(cx, h);
      var w = halfW * 2;
      var cH = capH || 4;
      for (var v = capY; v <= footY; v += 2) {
        var frac = (v - capY) / Math.max(1, footY - capY);
        var u = even(tipX + (cx - tipX) * frac);
        ctx.fillStyle = colors.ink;
        ctx.fillRect(u - halfW, v, w, 2);
        // High-left paper catch-light
        ctx.fillStyle = colors.bg;
        if (v < footY - 2 && w >= 6) ctx.fillRect(u - halfW + 2, v, 2, 2);
      }
      ctx.fillStyle = colors.ink;
      ctx.fillRect(tipX - halfW - 2, capY - cH, w + 4, cH + 2);
      ctx.fillStyle = colors.bg;
      ctx.fillRect(tipX - halfW, capY - cH + 2, w, Math.max(2, cH - 2));
      return { tipX: tipX, capY: capY - cH };
    }

    function drawDistinctiveBack(px, py, pw, ph) {
      var bx = 176, by = 152;
      if (kind === 'Sonus') {
        // Stepped acoustic baffle columns flanking behind the entity + pulsing floor ripples
        stagePillar(bx - 16, 150, 5, 28, 6);
        stagePillar(bx + pw + 16, 150, 5, 28, 6);
        var ring = isReduced ? 0 : Math.floor((t * 1.4) % 3) * 4;
        ctx.fillStyle = colors.inkFaint;
        ctx.fillRect(bx - 22 - ring, 152, 6, 2);
        ctx.fillRect(bx + pw + 16 + ring, 152, 6, 2);
        ctx.fillStyle = colors.line;
        ctx.fillRect(bx - 32 - ring, 158, 12, 2);
        ctx.fillRect(bx + pw + 20 + ring, 158, 12, 2);
        ctx.fillRect(bx - 10, 146, pw + 20, 1);
      } else if (kind === 'Somnus') {
        // Calm stratified Bayer mist bank rising behind the entity
        var sPhase = isReduced ? 0 : Math.floor(t * 1.3);
        var mLeft = bx - 18, mRight = bx + pw + 18;
        var mTop = sY(148, 22);
        ctx.fillStyle = colors.ink;
        for (var my = mTop; my < 170; my += 2) {
          var frac = (my - mTop) / Math.max(1, 170 - mTop);
          var shift = sX(mLeft, Math.round(20 * (1 - frac))) - mLeft;
          for (var mx = mLeft; mx < mRight; mx += 2) {
            var edgeFade = Math.min(1, Math.min(mx - mLeft, mRight - mx) / 22);
            var dens = (frac * 9 + (mx > 240 ? 2 : 0)) * edgeFade;
            var q = dens >= 10 ? 12 : dens >= 6 ? 8 : dens >= 2 ? 4 : 0;
            drift(mx, my, sPhase, q, shift);
          }
        }
      } else if (kind === 'Gravitas') {
        // Recessed monolith terrace and raised stone plinth (paper top keeps tentacles crisp)
        slab(sX, sY, bx - 20, 140, pw + 40, 16, 10, 8);
        slab(sX, sY, bx - 8, by - 2, pw + 16, 14, 6, 12);
      } else if (kind === 'Silentium') {
        // Slender sanctuary stelae framing a wide quiet paper margin
        stagePillar(bx - 16, 148, 4, 30, 4);
        var rStele = stagePillar(bx + pw + 16, 148, 4, 30, 4);
        ctx.fillStyle = colors.line;
        ctx.fillRect(bx - 12, 146, pw + 24, 1);
        ctx.fillRect(bx - 16, 148, 1, 20);
        ctx.fillRect(bx + pw + 16, 148, 1, 20);
        var dotOn = isReduced || Math.sin(t * 0.7) > -0.2;
        if (dotOn) {
          ctx.fillStyle = colors.accent;
          ctx.fillRect(rStele.tipX - 1, rStele.capY - 4, 2, 2);
        }
      } else if (kind === 'Vigilia') {
        // Rear corner watch-pylons with floor sight-rails and inward notches
        var lPylon = stagePillar(bx - 16, 146, 4, 32, 6);
        var rPylon = stagePillar(bx + pw + 16, 146, 4, 32, 6);
        ctx.fillStyle = colors.line;
        ctx.fillRect(bx - 16, 146, 1, 24);
        ctx.fillRect(bx + pw + 16, 146, 1, 24);
        ctx.fillStyle = colors.ink;
        ctx.fillRect(lPylon.tipX + 6, lPylon.capY + 4, 6, 2);
        ctx.fillRect(rPylon.tipX - 12, rPylon.capY + 4, 6, 2);
      }
    }

    function drawDistinctiveFront(px, py, pw, ph) {
      var bx = 176;
      if (kind === 'Sonus') {
        // Low foreground resonance posts and front floor ticks
        stagePillar(bx - 14, 170, 4, 10, 4);
        stagePillar(bx + pw + 14, 170, 4, 10, 4);
        var tick = isReduced ? 0 : Math.floor((t * 1.4) % 3) * 3;
        ctx.fillStyle = colors.inkSoft;
        ctx.fillRect(bx - 4 - tick, 168, 6, 2);
        ctx.fillRect(bx + pw - 2 + tick, 168, 6, 2);
      } else if (kind === 'Somnus') {
        // Low curling Bayer mist veil across the very foot (never above py + ph - 12)
        var sPhase = isReduced ? 0 : Math.floor(t * 1.3);
        var baseTop = Math.max(py + ph - 10, 148);
        ctx.fillStyle = colors.ink;
        for (var my = baseTop; my < 172; my += 2) {
          var dens = my > 162 ? 8 : 4;
          for (var mx = bx - 14; mx < bx + pw + 14; mx += 2) {
            drift(mx, my, -sPhase, dens, 0);
          }
        }
      } else if (kind === 'Gravitas') {
        // Low foreground corner counter-slabs framing the plinth rim
        slab(sX, sY, bx - 16, 160, 14, 10, 8, 12);
        slab(sX, sY, bx + pw + 2, 160, 14, 10, 8, 12);
      } else if (kind === 'Silentium') {
        // Quiet low threshold stones anchoring the kept margin
        stagePillar(bx - 16, 170, 4, 8, 4);
        stagePillar(bx + pw + 16, 170, 4, 8, 4);
      } else if (kind === 'Vigilia') {
        // Low front corner watch-pylons with pulsing inward sighting ticks
        var vOff = isReduced ? 0 : (Math.sin(t * 1.1) > 0.35 ? 2 : 0);
        var fl = stagePillar(bx - 16, 170, 4, 12, 4);
        var fr = stagePillar(bx + pw + 16, 170, 4, 12, 4);
        ctx.fillStyle = colors.accent;
        ctx.fillRect(fl.tipX + 6 + vOff, fl.capY + 4, 6, 2);
        ctx.fillRect(fr.tipX - 12 - vOff, fr.capY + 4, 6, 2);
      }

      // Trust-ready projected terracotta threshold bar across the front plinth edge
      if (trustReady) {
        var tx0 = sX(bx + 14, 4), tx1 = sX(bx + pw - 14, 4), ty0 = sY(170, 4);
        ctx.fillStyle = colors.accent;
        ctx.fillRect(tx0, ty0, tx1 - tx0, 4);
        ctx.fillStyle = colors.bg;
        ctx.fillRect(tx0 + 4, ty0 + 2, Math.max(0, tx1 - tx0 - 8), 2);
      }
    }

    // Quiet floor plane anchored to the ground (no sliding planes)
    ctx.fillStyle = colors.line;
    ctx.fillRect(0, 174, VIEW_W, 1);
    for (var fi = 0; fi < 4; fi++) {
      var fx = 152 + fi * 58;
      ctx.fillRect(fx, 146, 1, 28);
    }

    // Distinctive-specific breathing posture
    var pw = 128;
    var ph = 128;
    var breath = 0;
    if (!isReduced && b.outcome === 'ongoing') {
      if (kind === 'Somnus') breath = Math.round(Math.sin(t * 0.9) * 1.5);
      else if (kind === 'Sonus') breath = Math.sin(t * 1.6) > 0.3 ? -1 : 0;
      else if (kind === 'Vigilia' || kind === 'Silentium') breath = 0;
      else breath = Math.sin(t * 0.55) > 0.65 ? 1 : 0; // Gravitas: near-still
    }
    var encFoeY = enc < 1 ? even(-14 * Math.pow(1 - Math.min(1, enc / 0.72), 2)) : 0;
    var px = 176 + (isReduced ? 0 : even(battleMotion.foeX));
    var py = 26 + breath + encFoeY + (isReduced ? 0 : even(battleMotion.foeY));

    // 1. Back distinctive architecture
    drawDistinctiveBack(px, py, pw, ph);

    // 2. Ground cast shade from the high-left lamp
    shade(px + 28, 160, 72);

    // 3. Foe entity cutout in space (no card border, never resized)
    var foeSource = getSprite(b.enemy_svg, true);
    var foeKey = b.enemy_svg + '|svg';
    // Until its views have come the place is empty, but not for long. One whose views are
    // late has been seen as it is drawn, and does not turn its back after that.
    if (arrival) {
      var turning = arrival.paint(colors);
      if (turning || Date.now() - arrivedAt < 800) {
        foeSource = turning;
        foeKey = b.enemy_svg + '|' + (arrival.frameKey ? arrival.frameKey() : 't');
      } else {
        arrival.run(false);
        arrival = null;
      }
    }
    if (foeSource) {
      var cutSize = foeSource.width === 64 ? 64 : 128;
      var foeCut = cutoutSprite(foeSource, foeKey + '|cut|' + cutSize, cutSize);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(foeCut, px, py, pw, ph);
    }

    // 4. Front distinctive elements (strictly lower base only — face stays clear)
    drawDistinctiveFront(px, py, pw, ph);

    // 5. Encounter lowering strata ridge: the material of the country just left
    if (enc < 0.78) {
      var ridgeH = even(68 * Math.pow(1 - enc / 0.78, 1.5));
      if (ridgeH >= 2) {
        var land = LAND[view.map.region] || LAND.Shallows;
        var rTop = 174 - ridgeH;
        var rL = 132, rR = 348;
        ctx.fillStyle = colors.bg;
        ctx.fillRect(rL, rTop, rR - rL, ridgeH);
        ctx.fillStyle = colors.ink;
        ctx.fillRect(rL, rTop, rR - rL, 2);
        for (var ry = rTop + 2; ry < 174; ry += 2) {
          for (var rx = rL; rx < rR; rx += 2) {
            stipple(rx, ry, land.face(rx, ry - rTop));
          }
        }
      }
    }

    // 6. Lead companion standing in the foreground-right plane
    var hasLead = view.party && view.party.length > 0;
    var lead = hasLead ? view.party[0] : null;
    if (lead) {
      var lKind = lead.distinctive;
      var lBreath = 0;
      if (!isReduced && b.outcome === 'ongoing') {
        if (lKind === 'Somnus') lBreath = Math.round(Math.sin(t * 0.9 + 1.2) * 1.2);
        else if (lKind === 'Sonus') lBreath = Math.sin(t * 1.6 + 0.8) > 0.35 ? -1 : 0;
      }
      var lx = 402 + (isReduced ? 0 : even(battleMotion.leadX));
      var ly = 100 + lBreath + (isReduced ? 0 : even(battleMotion.leadY));
      shade(lx + 10, 162, 42);
      ctx.fillStyle = colors.line;
      ctx.fillRect(lx - 2, 171, 68, 1);

      var leadSource = getSprite(lead.svg_file, true);
      var leadKey = lead.svg_file + '|svg';
      if (leadTurn) {
        var lTurning = leadTurn.paint(colors);
        if (lTurning || Date.now() - leadArrivedAt < 800) {
          leadSource = lTurning;
          leadKey = lead.svg_file + '|' + (leadTurn.frameKey ? leadTurn.frameKey() : 't');
        } else {
          leadTurn.run(false);
          leadTurn = null;
        }
      }
      if (leadSource) {
        var leadCut = downsampledCutout(leadSource, leadKey + '|lead64');
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(leadCut, lx, ly, 64, 64);
      }
    }

    grain = savedGrain;

    var small = '600 ' + type(10, 1.25) + 'px "Manrope", sans-serif';
    // Enemy info (left, cleanly clear of the stage pillars)
    ctx.textAlign = 'left';
    ctx.font = 'italic 600 18px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = colors.ink;
    drawText(b.enemy_name, 16, 40, 118);
    drawSigil(b.distinctive, 16, 48, 1.5, colors.inkSoft);
    ctx.font = small;
    ctx.fillStyle = colors.inkSoft;
    drawText(b.distinctive + ' · Lv.' + b.enemy_level, 31, 57, 102);

    ctx.fillStyle = colors.ink;
    drawText(b.enemy_hp + '/' + b.enemy_max_hp, 16, 77);
    ctx.textAlign = 'right';
    ctx.fillStyle = colors.inkFaint;
    drawText(b.temperament, 130, 77);
    ctx.textAlign = 'left';
    drawBar(16, 82, 114, 8, b.enemy_hp / Math.max(1, b.enemy_max_hp), colors.ink);

    ctx.fillStyle = trustReady ? colors.accent : colors.inkSoft;
    drawText(b.trust + '/' + b.trust_needed, 16, 108);
    drawBar(16, 113, 114, 8, b.trust / Math.max(1, b.trust_needed), colors.accent);

    if (b.preferred_acts && b.preferred_acts.length > 0) {
      ctx.font = '500 ' + type(10, 1.25) + 'px "Manrope", sans-serif';
      ctx.fillStyle = colors.accent;
      drawText(b.preferred_acts.join(' · '), 16, 140, 114);
    }

    // Hero HP/SP (top-right, clear of stage) & Lead stats (name above, compact facts beside)
    ctx.textAlign = 'right';
    ctx.font = small;
    ctx.fillStyle = colors.ink;
    drawText('Lv.' + view.level + '  ·  HP ' + view.hp + '/' + view.max_hp, VIEW_W - 16, 32);
    drawBar(VIEW_W - 130, 38, 114, 7, view.hp / Math.max(1, view.max_hp), colors.ink);
    ctx.fillStyle = colors.inkSoft;
    drawText('SP ' + view.sp + '/' + view.max_sp, VIEW_W - 16, 58);
    drawBar(VIEW_W - 130, 64, 114, 7, view.sp / Math.max(1, view.max_sp), colors.inkSoft);

    if (lead) {
      ctx.font = small;
      ctx.fillStyle = colors.ink;
      drawText(lead.name, VIEW_W - 16, 92, 128);
      var lTextX = 396;
      ctx.font = '500 ' + type(9.5, 1.25) + 'px "Manrope", sans-serif';
      ctx.fillStyle = colors.inkSoft;
      var lKindW = Math.min(48, ctx.measureText(lead.distinctive).width);
      drawSigil(lead.distinctive, Math.round(lTextX - 13 - lKindW), 110, 1.5, colors.inkSoft);
      drawText(lead.distinctive, lTextX, 119, 48);
      ctx.fillStyle = colors.inkFaint;
      drawText('Lv.' + lead.level + ' · ' + lead.mood, lTextX, 133, 60);
      drawText(lead.hp + '/' + lead.max_hp, lTextX, 146, 60);
      // 1-bit matchup chevron
      if (b.strikes === 'hard' || b.struck === 'hard') {
        var cx = lTextX - 7;
        var cy = 153;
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
    if (!view.dialogue) {
      // Battle log panel (its foot leaves room for the command strip). All of it is said:
      // a long one is set smaller, and then climbs over the plinth, no higher than the feet.
      var logSize, logLine, said, logH;
      for (var r = reading; ; r -= 0.05) {
        logSize = Math.round(24 * r) / 2;
        logLine = Math.round(17 * r);
        ctx.font = '400 ' + logSize + 'px "Manrope", sans-serif';
        said = b.log.flatMap(function (entry) { return wrapText(entry, VIEW_W - 56); });
        logH = Math.max(98, 21 + Math.ceil(logSize) + (said.length - 1) * logLine);
        if (logH <= 98 || (r < 1.2 && logH <= 140) || r < 1.05) break;
      }
      ledge(14, 284, VIEW_W - 28, 8);
      panel(14, 284 - logH, VIEW_W - 28, logH, colors.bgSoft);
      ctx.textAlign = 'left';
      ctx.fillStyle = colors.ink;
      said.forEach(function (words, i) {
        drawText(words, 26, 298 - logH + logSize + i * logLine);
      });
    }

    // Peripheral HUD & log settle in after the creature emerges from depth
    if (enc < 0.85) {
      var hudP = Math.max(0, Math.min(1, (enc - 0.35) / 0.5));
      var hBlk = 8;
      ctx.fillStyle = colors.bg;
      var zones = [
        [0, 0, 140, 174],
        [338, 0, 142, 174],
        [0, 176, VIEW_W, VIEW_H - 176]
      ];
      for (var zi = 0; zi < zones.length; zi++) {
        var zx0 = zones[zi][0], zy0 = zones[zi][1], zw = zones[zi][2], zh = zones[zi][3];
        for (var gy = zy0; gy < zy0 + zh; gy += hBlk) {
          for (var gx = zx0; gx < zx0 + zw; gx += hBlk) {
            var hTh = (bayer4[((gy / hBlk) & 3) * 4 + ((gx / hBlk) & 3)] + 0.5) / 16;
            if (hTh > hudP) ctx.fillRect(gx, gy, hBlk, hBlk);
          }
        }
      }
    }
  }

  function renderVictory() {
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    var t = breathTime();
    var savedGrain = grain;
    grain = [0, 0];

    // Projected sanctuary plinth under the country's lens
    slab(topX, topY, 152, 76, 176, 14, 6, 8);
    var X0 = topX(152, 6), X1 = topX(328, 6), Y1 = topY(90, 6);
    // Terracotta threshold inlay along the plinth's front edge for the four awakened chimes
    ctx.fillStyle = colors.accent;
    ctx.fillRect(X0 + 18, Y1 - 2, Math.max(0, (X1 - X0) - 36), 2);

    // Cast ground shade and open-space cutouts (no card borders)
    shade(174, 78, 44);
    shade(258, 78, 44);
    ctx.imageSmoothingEnabled = false;
    var molaSrc = titleTurn.paint(colors) || getSprite('avatar.svg', true);
    if (molaSrc) {
      var molaKey = titleTurn.ready && titleTurn.ready() ? ('avatar.svg|' + titleTurn.frameKey()) : 'avatar.svg|svg';
      var molaCut = cutoutSprite(molaSrc, molaKey + '|cut|64', 64);
      ctx.drawImage(molaCut, 166, 18, 64, 64);
      blinkMola(166, 18, 1);
    }
    var roundelSrc = getSprite('roundel.svg', true);
    if (roundelSrc) {
      var roundelCut = downsampledCutout(roundelSrc, 'roundel.svg|lead64');
      ctx.drawImage(roundelCut, 250, 18, 64, 64);
    }
    grain = savedGrain;

    var end = view.ending;
    ctx.textAlign = 'center';
    ctx.font = 'italic 600 28px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = colors.ink;
    drawText(end ? end.title : 'The strata are awake.', VIEW_W / 2, 118);

    ctx.font = '400 ' + type(12, 1.25) + 'px "Manrope", sans-serif';
    ctx.fillStyle = colors.inkSoft;
    var measure = type(400, 1.12);
    var ly = 140;
    (end ? end.lines : [view.ended_note || '']).forEach(function (line) {
      // Balance a couplet without adding a line above the statistics.
      var lines = wrapText(line, measure);
      if (lines.length === 2) {
        var width = ctx.measureText(line).width / 2;
        while (width < measure) {
          var pair = wrapText(line, width);
          if (pair.length === 2) { lines = pair; break; }
          width += 8;
        }
      }
      lines.forEach(function (l) {
        drawText(l, VIEW_W / 2, ly);
        ly += Math.round(type(15, 1.25));
      });
      ly += 4;
    });

    ctx.font = '600 ' + type(10, 1.25) + 'px "Manrope", sans-serif';
    ctx.fillStyle = colors.accent;
    drawText(
      view.turn + ' TURNS' +
      (end ? '  ·  ENDINGS FOUND ' + Math.max(1, readEndings().seen.length) + ' OF ' + end.total : ''),
      VIEW_W / 2, 264
    );
    // The seed is received here, not entered anywhere: one quiet line among
    // the run's statistics, kept for whoever wants to carry the world back.
    ctx.fillStyle = colors.inkFaint;
    drawText(
      'MET ' + view.seen_count + '/64  ·  BEFRIENDED ' + view.befriend_count +
      '  ·  FOUGHT ' + view.battles_won_fight + '  ·  DECIDED ' + view.decisions.length +
      '  ·  SEED ' + view.seed,
      VIEW_W / 2, 280, VIEW_W - 32
    );

    tide(296, 0.24, 0.64);
  }

  function renderScene(progress) {
    if (!view) return;
    beginTextFrame(progress);
    if (view.mode === 'title') renderTitle();
    else if (view.mode === 'overworld') renderOverworld();
    else if (view.mode === 'menu') {
      // Its page lies over the whole picture, but for the strip.
      ctx.fillStyle = colors.bg;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    else if (view.mode === 'dialogue') renderDialogue();
    else if (view.mode === 'battle') renderBattle();
    else if (view.mode === 'victory') renderVictory();
    if (view.mode !== 'overworld' && view.mode !== 'dialogue') renderStrip();
  }

  function render() {
    if (prevFrame) return;
    renderScene();
  }

  var PAGES = ['Party', 'Bag', 'Bestiary', 'Journal'];

  function slug(label) {
    return label.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  // Everything the player can do on this screen, in one list. The command
  // strip draws it on the picture, and an agent takes a choice by its id
  // (webmcp.js), so both of them do the same thing. `aside` marks what the
  // strip's main row leaves to the second row or another surface: steps,
  // which have their keys, and the menu's per-card actions.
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
        announce();
        render();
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
      PAGES.forEach(function (t, idx) {
        add(t.toLowerCase(), t, t === 'Bestiary' ? openDex : send({ MenuTab: idx }), { active: view.menu_tab === idx });
      });
      add('close', 'Close', send('Cancel'));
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

  // ——— The command strip ———
  // The game's controls live in the game: the choices for this screen are
  // drawn on the picture itself as a row of chips on a seated plate, and the
  // keyboard, a controller, the touch deck and a finger on the glass all move
  // the same cursor over them. Nothing that plays the game is a page button.
  function stripFont() { return '600 ' + type(12, 1.25) + 'px "Manrope", sans-serif'; }
  var hudRow = -1; // which strip row holds the cursor: -1 is the screen's own first
  var hudSelMem = {}; // context key -> the choice id the cursor last rested on
  // Everything on the picture that can be pressed, as last drawn: { x, y, w, h, press, rest }.
  // `rest` points the cursor there without pressing it.
  var targets = [];

  // The cursor remembers its place for as long as a screen is up, and no longer. Kept past
  // that, a menu would open on the last companion fed, and a battle on the last one's Flee.
  function forgetCursor() {
    hudRow = -1;
    hudSelMem = {};
  }

  function restOn(item, row) {
    hudRow = row;
    hudSelMem[stripContext() + '|' + row] = item.id;
  }

  function stripContext() {
    if (!view) return '';
    var key = view.mode;
    if (view.mode === 'battle') key += '|' + battleSub + '|' + (view.battle ? view.battle.outcome : '');
    if (view.mode === 'menu') key += '|' + view.menu_tab;
    return key;
  }

  // What is the page's to do for the game: on the title, and in the menu.
  function pageChips() {
    return [
      { id: 'controller', label: 'Controller', run: padPanel.toggle },
      { id: 'full-screen', label: isTheatre ? 'Small Screen' : 'Full Screen', run: toggleFull }
    ];
  }

  // The rows of chips for this screen. Row 0 is the lowest on the picture. In the menu that
  // is what the game does for itself, then the pages, then what can be done on this one.
  function stripRows() {
    if (!view) return [];
    var list = choices();
    var main = list.filter(function (c) { return !c.aside; });
    if (view.mode === 'title') {
      main.push({ id: 'begin', label: 'Begin', run: startRun, accent: !hasSavedGame });
      return [main.concat(pageChips())];
    }
    if (view.mode === 'victory') {
      main.push({ id: 'begin', label: 'Begin', run: startRun });
      return [main];
    }
    if (view.mode === 'battle') return [main];
    if (view.mode === 'menu') {
      var close = main.pop();
      var acts = list.filter(function (c) { return c.aside; });
      return [[
        { id: 'save', label: 'Save', run: function () { persistSave(false); } },
        { id: 'sound', label: audio && audio.isMuted() ? 'Muted' : 'Sound', run: toggleMute }
      ].concat(pageChips(), close), main].concat(acts.length ? [acts] : []);
    }
    return [];
  }

  function stripSelection(rows) {
    if (hudRow >= rows.length) hudRow = rows.length - 1;
    if (hudRow < 0) hudRow = view.mode === 'menu' ? 1 : 0;
    var items = rows[hudRow] || [];
    var remembered = hudSelMem[stripContext() + '|' + hudRow];
    var idx = items.findIndex(function (c) { return c.id === remembered && !c.disabled; });
    if (idx < 0) idx = items.findIndex(function (c) { return c.active && !c.disabled; });
    if (idx < 0) idx = items.findIndex(function (c) { return c.accent && !c.disabled; });
    if (idx < 0) idx = items.findIndex(function (c) { return !c.disabled; });
    return { items: items, idx: idx };
  }

  function stripMove(dir) {
    var rows = stripRows();
    if (!rows.length) return;
    // Title choices stack vertically within one plate.
    if (view.mode === 'title') dir = dir === 'Up' ? 'Left' : 'Right';
    if (dir === 'Up' || dir === 'Down') {
      stripSelection(rows); // or a menu just opened has no row yet
      var next = hudRow + (dir === 'Up' ? 1 : -1);
      if (next < 0 || next >= rows.length) {
        // Past the last row lies the menu's page, which can be longer than the screen.
        if (view.mode === 'menu') scrollPane(menuPanelEl, dir);
        return;
      }
      hudRow = next;
    } else {
      var sel = stripSelection(rows);
      if (sel.idx < 0) return;
      var step = dir === 'Left' ? -1 : 1;
      var idx = sel.idx;
      for (var n = 0; n < sel.items.length; n++) {
        idx = (idx + step + sel.items.length) % sel.items.length;
        if (!sel.items[idx].disabled) break;
      }
      if (idx === sel.idx) return;
      restOn(sel.items[idx], hudRow);
    }
    if (audio) audio.cue('move', { degree: 2 });
    announce();
    render();
  }

  function stripActivate() {
    var rows = stripRows();
    if (!rows.length) return false;
    var sel = stripSelection(rows);
    if (sel.idx < 0) return false;
    restOn(sel.items[sel.idx], hudRow);
    sel.items[sel.idx].run();
    render();
    return true;
  }

  function toggleMute() {
    if (audio) audio.setMuted(!audio.isMuted());
    render();
  }

  // Back, as the strip understands it: out of a battle submenu, or out of
  // the menu. Anything deeper belongs to the engine's own Cancel.
  function stripBack() {
    if (!view) return false;
    if (view.mode === 'battle' && battleSub !== 'root') {
      battleSub = 'root';
      announce();
      if (audio) audio.cue('back');
      syncUI();
      render();
      return true;
    }
    if (view.mode === 'menu') {
      dispatch('Cancel');
      return true;
    }
    return false;
  }

  function chipWidth(item) {
    ctx.font = stripFont();
    return Math.ceil(ctx.measureText(item.label).width) + (item.sigil ? 26 : 16) - (reading > 1 ? 4 : 0);
  }

  // Lay one row of chips at height y (chip height 20). When the row is wider
  // than the picture it windows around the selected chip; `more` says which
  // edges hide further chips.
  function layoutRow(items, selIdx, y) {
    var widths = items.map(chipWidth);
    var gap = reading > 1 ? 5 : 8; // closer where the words are larger
    var total = widths.reduce(function (a, b) { return a + b; }, 0) + gap * Math.max(0, items.length - 1);
    var placed = [];
    var more = { left: false, right: false };
    if (total <= VIEW_W - 16) {
      var x = Math.round((VIEW_W - total) / 2);
      items.forEach(function (c, i) {
        placed.push({ item: c, x: x, y: y, w: widths[i] });
        x += widths[i] + gap;
      });
    } else {
      var focus = Math.max(0, selIdx);
      var selCenter = 0;
      for (var i = 0; i <= focus && i < items.length; i++) selCenter += widths[i] + gap;
      selCenter -= gap + widths[Math.min(focus, items.length - 1)] / 2;
      var offset = Math.max(0, Math.min(total - (VIEW_W - 16), Math.round(selCenter - VIEW_W / 2)));
      var px = 8 - offset;
      items.forEach(function (c, j) {
        if (px + widths[j] > 0 && px < VIEW_W) placed.push({ item: c, x: px, y: y, w: widths[j] });
        px += widths[j] + gap;
      });
      more.left = offset > 0;
      more.right = offset < total - (VIEW_W - 16);
    }
    return { placed: placed, more: more };
  }

  function drawChip(p, selected) {
    var c = p.item;
    if (selected) {
      ctx.fillStyle = c.accent ? colors.accent : colors.ink;
      ctx.fillRect(p.x, p.y, p.w, 20);
    } else if (c.active) {
      // The page already open (a menu tab): a rule under its name.
      ctx.fillStyle = colors.ink;
      ctx.fillRect(p.x + 6, p.y + 17, p.w - 12, 2);
    }
    var ink = selected ? colors.bg : c.disabled ? colors.inkFaint : c.accent ? colors.accent : colors.ink;
    var tx = p.x + p.w / 2;
    if (c.sigil && drawSigil(c.sigil, p.x + 6, p.y + 4, 1.5, ink)) tx += 7;
    ctx.font = stripFont();
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    drawText(c.label, tx, p.y + (reading > 1 ? 15 : 14));
  }

  // Draw one row's chips where they were laid, and let them be pressed there.
  function drawChips(placed, row, selected) {
    placed.forEach(function (p) {
      drawChip(p, row === hudRow && p.item === selected);
      if (p.item.disabled) return;
      targets.push({
        x: p.x, y: p.y, w: p.w, h: 20,
        rest: function () { restOn(p.item, row); },
        press: function () { restOn(p.item, row); p.item.run(); }
      });
    });
  }

  function renderStrip() {
    if (!view || (dex && dex.isOpen()) || (padPanel && padPanel.isOpen())) return;
    var rows = stripRows();
    if (!rows.length || !rows[0].length) return;
    var sel = stripSelection(rows);
    var selected = sel.items[sel.idx];
    if (view.mode === 'title') {
      // A short list on its own plate, under the name, over the tide. The page's own two lie
      // at the foot, beside the keys, which are only said to whoever has some.
      var journeys = rows[0].slice(0, -2);
      var widths = journeys.map(chipWidth);
      var plateW = Math.max.apply(null, widths) + 28;
      var plateX = Math.round((VIEW_W - plateW) / 2);
      var plateY = 198;
      var plateH = journeys.length * 26 + 10;
      panel(plateX, plateY, plateW, plateH);
      ledge(plateX, plateY + plateH, plateW, 8);
      drawChips(journeys.map(function (c, i) {
        return { item: c, x: Math.round((VIEW_W - widths[i]) / 2), y: plateY + 6 + i * 26, w: widths[i] };
      }), 0, selected);
      var keys = deckEl.hidden ? 'WASD · Enter · Esc · M · B' : '';
      ctx.font = '500 11px "Manrope", sans-serif';
      var keysW = keys && Math.ceil(ctx.measureText(keys).width) + 14;
      var foot = layoutRow(rows[0].slice(-2), -1, VIEW_H - 25).placed;
      foot.forEach(function (p) { p.x += Math.round(keysW / 2); });
      var footX = foot[0].x - 10 - keysW;
      var footW = foot[1].x + foot[1].w + 10 - footX;
      panel(footX, VIEW_H - 32, footW, 30);
      ledge(footX, VIEW_H - 32, footW, 5);
      if (keys) {
        ctx.font = '500 11px "Manrope", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillStyle = colors.inkSoft;
        drawText(keys, footX + 12, VIEW_H - 11);
      }
      drawChips(foot, 0, selected);
      return;
    }
    var bandH = rows.length * 26 + 6;
    var bandY = VIEW_H - bandH;
    if (view.mode === 'victory') {
      // A small plate of its own, so the endings' tide keeps breathing
      // around it on every side.
      var placed = layoutRow(rows[0], sel.idx, VIEW_H - 25).placed;
      var last = placed[placed.length - 1];
      var x = placed[0].x - 10;
      var w = last.x + last.w - x + 10;
      panel(x, bandY, w, bandH - 2);
      ledge(x, bandY, w, 5);
      drawChips(placed, 0, selected);
      return;
    }
    if (view.mode === 'menu') {
      menuPanelEl.style.setProperty('--strip-fraction', String(bandH / VIEW_H));
    }
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, bandY, VIEW_W, bandH);
    ledge(0, bandY, VIEW_W, 6);
    rows.forEach(function (items, r) {
      var y = VIEW_H - 25 - r * 26;
      var laid = layoutRow(items, r === hudRow ? sel.idx : -1, y);
      drawChips(laid.placed, r, selected);
      ctx.fillStyle = colors.inkSoft;
      if (laid.more.left) {
        ctx.fillRect(2, y + 8, 2, 4);
        ctx.fillRect(4, y + 9, 2, 2);
      }
      if (laid.more.right) {
        ctx.fillRect(VIEW_W - 4, y + 8, 2, 4);
        ctx.fillRect(VIEW_W - 6, y + 9, 2, 2);
      }
    });
  }

  var lastMode = null;
  function syncUI() {
    if (!view) return;
    // A key, a tap on the picture or a restored save can change the
    // screen under a held direction just as a controller button can.
    var enteringWorld = view.mode === 'overworld' && view.mode !== lastMode;
    if (view.mode !== lastMode) settlePads();
    lastMode = view.mode;
    if (audio) audio.follow(view);
    var curKind = activeDistinctive(view);
    cabinetEl.dataset.mode = view.mode;
    cabinetEl.dataset.region = slug(view.map.region);
    cabinetEl.dataset.distinctive = curKind ? curKind.toLowerCase() : '';

    cabinetEl.classList.toggle('is-title', view.mode === 'title');

    // The menu's page takes over the screen. It shows; the command strip
    // under it is where its actions are taken.
    if (view.mode !== 'menu') {
      menuPanelEl.hidden = true;
      menuPanelEl.innerHTML = '';
    } else {
      var page = PAGES[view.menu_tab];
      menuPanelEl.hidden = false;
      menuPanelEl.innerHTML = renderMenuHtml(view);
      if (menuPanelEl.getAttribute('aria-label') !== page) menuPanelEl.scrollTop = 0;
      menuPanelEl.setAttribute('aria-label', page);
    }

    // A long Journal or battle can leave the picture entirely above the
    // viewport. Reposition once on return, never on each step.
    if (enteringWorld) bringIntoView();
  }

  function sigilHtml(name, size) {
    if (!window.RastreusDex || !window.RastreusDex.sigil) return '';
    return window.RastreusDex.sigil(name, size || 12).outerHTML;
  }

  function meterHtml(val, max, accent) {
    var pct = Math.max(0, Math.min(100, Math.round((val / Math.max(1, max)) * 100)));
    return '<span class="game-meter" aria-hidden="true"><span class="game-meter-fill' + (accent ? ' is-accent' : '') + '" style="width:' + pct + '%"></span></span>';
  }

  // The ten places of the world, where the map draws them once they have been seen
  var GRAPH_NODES = [
    // Feet on the chart. Lift the caps and the roads together.
    { id: 'quiet_rim', label: 'Quiet Rim', x: 178, y: 80, h: 22, anchor: 'middle' },
    { id: 'loom_vault', label: 'Loom Vault', x: 300, y: 82, h: 12, anchor: 'start' },
    { id: 'sky', label: 'Sky', x: 96, y: 108, h: 26, anchor: 'end', chime: 'Chime of Sky' },
    { id: 'stone', label: 'Stone', x: 252, y: 118, h: 18, anchor: 'start', chime: 'Chime of Stone' },
    { id: 'cottage', label: 'Cottage', x: 86, y: 154, h: 8, anchor: 'end' },
    { id: 'shallows', label: 'Tide Village', x: 178, y: 154, h: 12, anchor: 'end', dy: 32 },
    { id: 'cairn_study', label: 'Study', x: 278, y: 154, h: 8, anchor: 'start' },
    { id: 'grown', label: 'Grown', x: 252, y: 198, h: 12, anchor: 'start', chime: 'Chime of Growth' },
    { id: 'conservatory', label: 'Conservatory', x: 288, y: 234, h: 8, anchor: 'start' },
    { id: 'deep', label: 'Deep', x: 178, y: 254, h: 6, anchor: 'end', chime: 'Chime of Deep' }
  ];
  // The far end first, then the near one, and what is only ever done at the far end. The
  // last way opens from the Rim, and nothing but walking it shows that it was walked.
  var GRAPH_EDGES = [
    ['sky', 'shallows', []],
    ['quiet_rim', 'sky', []],
    ['cottage', 'shallows', ['cottage_chest', 'lingered']],
    ['cairn_study', 'shallows', ['study_chest', 'mentor_met']],
    ['stone', 'shallows', []],
    ['loom_vault', 'stone', ['vault_chest', 'vault_secret_chest', 'tessera_done', 'libra_settled', 'trade_3_done']],
    ['grown', 'shallows', []],
    ['conservatory', 'grown', ['conservatory_chest', 'spore_taken']],
    ['deep', 'shallows', []],
    ['quiet_rim', 'shallows']
  ];

  // Only where this journey has been. What it has not seen is absent, not outlined.
  function worldGraphHtml(v) {
    var byId = {};
    var chimes = v.chimes || [];
    var been = GRAPH_NODES.filter(function (n) { return n.id in trail.seen; });
    var supports = been.map(function (n) {
      var x = topX(n.x, n.h), y = topY(n.y, n.h);
      byId[n.id] = { x: x, y: y };
      var side = x < n.x ? 12 : -12;
      return '<g class="strata-pier"><path d="M' + (x - 12) + ' ' + y +
        'h24l' + (n.x - x) + ' ' + (n.y - y) + 'h-24Z"/>' +
        '<path fill="currentColor" d="M' + (x + side) + ' ' + y + 'V' + n.y +
        'H' + (n.x + side) + 'Z"/></g>';
    }).join('');
    var edges = GRAPH_EDGES.map(function (ed) {
      if (!(way(ed[0], ed[1]) in trail.seen)) return '';
      var a = byId[ed[0]], b = byId[ed[1]];
      var span = 'M' + a.x + ' ' + a.y + 'L' + b.x + ' ' + b.y;
      return '<g class="strata-edge" data-way="' + way(ed[0], ed[1]) + '">' +
        '<path transform="translate(0 2)" d="' + span + '"/><path d="' + span + '"/></g>';
    }).join('');
    var nodes = been.map(function (n) {
      var here = v.map.id === n.id;
      var lit = n.chime && chimes.indexOf(n.chime) >= 0;
      var cls = 'strata-node' + (here ? ' is-here' : '') + (lit ? ' is-lit' : '');
      var x = byId[n.id].x, y = byId[n.id].y;
      var tx = x + (n.anchor === 'middle' ? 0 : n.anchor === 'start' ? 18 : -18);
      var ty = y + (n.dy || (n.anchor === 'middle' ? -14 : 5));
      var cap = '<rect class="strata-cap" x="' + (x - 12) + '" y="' + (y - 6) + '" width="24" height="12"/>';
      return '<g class="' + cls + '" data-node="' + n.id + '">' +
        cap +
        (here ? '<rect class="strata-graph-pulse" x="' + (x - 8) + '" y="' + (y - 8) + '" width="16" height="16" />' : '') +
        '<rect class="strata-node-box" x="' + (x - 5) + '" y="' + (y - 5) + '" width="10" height="10" />' +
        (n.chime ? '<rect class="strata-node-pip' + (lit ? ' is-lit' : '') + '" x="' + (x - 2) + '" y="' + (y - 2) + '" width="4" height="4" />' : '') +
        '<text x="' + tx + '" y="' + ty + '" text-anchor="' + n.anchor + '">' + n.label + '</text>' +
        '</g>';
    }).join('');
    return '<svg class="strata-graph" viewBox="0 0 400 270" role="img" aria-label="World routes. Been to: ' + been.map(function (n) {
      return n.label + (n.chime && chimes.indexOf(n.chime) >= 0 ? ' (its chime awake)' : '');
    }).join(', ') + '. Here: ' + v.map.name + '.">' +
      '<defs><pattern id="route-weave" width="4" height="4" patternUnits="userSpaceOnUse">' +
      '<path fill="currentColor" d="M0 0h2v2H0zM2 2h2v2H2z"/></pattern></defs>' +
      supports + edges + nodes + '</svg>';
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
          (c.roads && c.roads.length ? '<div class="game-muted">Roads · ' + c.roads.join(' · ') + '</div>' : '') +
          '<div class="game-card-meter"><span class="game-muted">HP</span>' + meterHtml(c.hp, c.max_hp, false) + '<span class="game-muted">' + c.hp + '/' + c.max_hp + '</span></div>' +
          '<div class="game-card-meter"><span class="game-muted">Bond</span>' + meterHtml(c.bond_xp, c.bond_next, true) + '<span class="game-muted">Atk ' + c.attack + ' · Def ' + c.defence + '</span></div>' +
          '<div class="game-card-foot"><span class="lesson-pips" aria-label="' + c.lessons + ' of ' + c.lessons_max + ' lessons">' + pips + '</span>' +
          '<span class="game-muted">' + c.skill_name + '</span></div>' +
          '</div></div>';
      });
      html += '</div>';
      if (v.sanctuary.length > 0) {
        html += '<p class="game-subhead">Sanctuary</p><div class="game-chip-row">';
        v.sanctuary.forEach(function (s) {
          html += '<span class="game-chip">' + sigilHtml(s.distinctive, 11) + ' ' + s.name + ' · Lv.' + s.level + '</span>';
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
          ' — <span class="game-muted">' + it.desc + '</span></span></div>';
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
      // The strip's Bestiary chip opens the drawer; this page only counts.
      return '<p class="game-muted">' + v.seen_count + '/64 seen · ' + v.befriend_count + '/64 befriended</p>';
    }
    var jh = worldGraphHtml(v) + '<p class="game-subhead">' + v.act + '</p>';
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
    } else if (key === 'l' || key === 'L') {
      if (view.mode === 'overworld') look();
      return;
    }
    else if (/^[1-9]$/.test(key) && view.dialogue && view.dialogue.choices.length >= +key) cmd = { Select: +key - 1 };

    if (cmd) {
      // On the screens that carry the command strip, the arrows walk its
      // cursor and Enter presses the chip it rests on. The world keeps the
      // arrows; a conversation keeps them too (the engine holds its cursor).
      if (view.mode === 'title') {
        if (cmd.Move === 'Left' || cmd.Move === 'Right') {
          e.preventDefault();
          titleTurn.step(cmd.Move === 'Left' ? -1 : 1);
          render();
        } else if (cmd.Move) {
          e.preventDefault();
          stripMove(cmd.Move);
        } else if (cmd === 'Confirm') {
          e.preventDefault();
          stripActivate();
        }
        return;
      }
      if (view.mode === 'battle' || view.mode === 'menu' || view.mode === 'victory') {
        if (cmd.Move) {
          e.preventDefault();
          stripMove(cmd.Move);
          return;
        }
        if (cmd === 'Confirm') {
          e.preventDefault();
          stripActivate();
          return;
        }
        if (cmd === 'Cancel' && stripBack()) {
          e.preventDefault();
          return;
        }
      }
      e.preventDefault();
      dispatch(cmd);
    }
  });

  // A finger or a mouse on the picture works what is drawn there directly: the
  // controls are in the game, so they are pressed in the game. (The text layer
  // above the canvas lets every touch through.)
  function targetAt(e) {
    if (!view || (dex && dex.isOpen()) || (padPanel && padPanel.isOpen())) return null;
    var rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    var x = (e.clientX - rect.left) * VIEW_W / rect.width;
    var y = (e.clientY - rect.top) * VIEW_H / rect.height;
    return targets.find(function (t) { return x >= t.x && x < t.x + t.w && y >= t.y && y < t.y + t.h; }) || null;
  }

  // A click, not the first touch: a thumb that lands here to scroll the page, or another
  // mouse button, has chosen nothing.
  stageEl.addEventListener('click', function (e) {
    if (e.target !== canvas && e.target !== stageEl) return; // what lies over the picture has its own
    var target = targetAt(e);
    if (target) {
      target.press();
      render();
    } else if (view && view.mode === 'title' && !hasSavedGame) startRun(); // a kept journey is left alone
  });

  canvas.addEventListener('pointermove', function (e) {
    var target = e.pointerType === 'mouse' ? targetAt(e) : null;
    if (!target || !target.rest) return;
    var was = hudRow + JSON.stringify(hudSelMem);
    target.rest();
    if (was !== hudRow + JSON.stringify(hudSelMem)) {
      announce();
      render();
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

  // DOM focus is only a controller's business inside the two overlays that
  // are still page furniture — the Bestiary drawer and the Controller
  // settings. The game itself is worked by the command strip's cursor.
  function padScope() {
    var parts = dex && dex.isOpen() ? [dex.el] : padPanel.isOpen() ? [padPanel.el] : [];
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

  function scrollPane(pane, dir) {
    pane.scrollBy(0, dir === 'Up' ? -120 : 120);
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
      scrollPane(dex && dex.isOpen() ? dex.body : pagePane(), dir);
    }
  }

  function runPadCommand(cmd) {
    if (cmd.game) {
      dispatch(cmd.game);
    } else if (cmd.ui === 'Choose') stripMove(cmd.dir);
    else if (cmd.ui === 'Activate') stripActivate();
    else if (cmd.ui === 'Focus') moveFocus(cmd.dir);
    else if (cmd.ui === 'Press') {
      if (padFocused(padScope()) >= 0) document.activeElement.click();
      else focusFavoured();
    } else if (cmd.ui === 'Bestiary') {
      if (dex && dex.isOpen()) dex.close();
      else openDex();
    } else if (cmd.ui === 'Back') {
      if (dex && dex.isOpen()) dex.back();
      else if (view.battle && view.battle.outcome !== 'ongoing') dispatch('Cancel');
      else if (stripBack()) { /* the strip stepped out */ }
      else if (view.mode === 'battle') {
        // Point at Flee, but leave the choice to Confirm.
        restOn({ id: 'flee' }, hudRow);
        if (audio) audio.cue('move', { degree: 2 });
        render();
      } else if (view.mode === 'victory') dispatch('Cancel');
    } else if (cmd.ui === 'Save') persistSave(false);
    else if (cmd.ui === 'Sound') toggleMute();
    else if (cmd.ui === 'Controls') padPanel.toggle();
  }

  function settlePads() {
    Object.keys(padReaders).forEach(function (k) { padReaders[k].settle(); });
    if (deckReader) deckReader.settle();
  }

  // Everywhere but the open country, a controller works by the focused control.
  function showPadFocus() {
    var screen = screenName();
    if ((screen === 'bestiary' || screen === 'settings') && padFocused(padScope()) < 0) focusFavoured();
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
      say(padShown ? 'Controller connected.' : 'Controller disconnected.');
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
    // A page control tapped a moment ago may still hold the focus; the deck
    // speaks to the game, not to it.
    if (isAstray && document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    isAstray = false;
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
    document.addEventListener('strata:padchange', function () {
      dropDeck();
      if (view) render(); // the strip comes and goes with it
    });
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
    // Restore only the siblings we disabled ourselves.
    if (on) {
      for (var el = cabinetEl; el !== document.body; el = el.parentNode) {
        Array.prototype.forEach.call(el.parentNode.children, function (other) {
          if (other === el || other.inert) return;
          covered.push(other);
          other.inert = true;
        });
      }
      if (!cabinetEl.contains(document.activeElement)) stageEl.focus({ preventScroll: true });
    } else {
      covered.forEach(function (other) { other.inert = false; });
      covered = [];
    }
    fitStage();
    if (view) render(); // the strip says what the choice does now
    if (!on) cabinetEl.scrollIntoView({ behavior: 'instant' });
  }

  async function enterFull() {
    setTheatre(true);
    var ask = cabinetEl.requestFullscreen || cabinetEl.webkitRequestFullscreen;
    if (!ask || !(document.exitFullscreen || document.webkitExitFullscreen)) return;
    try {
      await ask.call(cabinetEl, { navigationUI: 'hide' });
    } catch (e) {
      // A browser counts a finger's press only once it lifts, and A acts as it lands.
      if (!deck || !deck.isTouched()) return;
      window.addEventListener('pointerup', function () {
        if (isTheatre && !nativeFull) Promise.resolve(ask.call(cabinetEl, { navigationUI: 'hide' })).catch(function () {});
      }, { once: true });
    }
  }

  async function leaveFull() {
    if (fullElement() !== cabinetEl) return setTheatre(false);
    nativeFull = true; // The first change event may still be queued.
    // A refused exit leaves the native screen up. The choice stays, to try again.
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

  function toggleFull() {
    if (isTheatre) leaveFull();
    else enterFull();
  }
  // Esc, a back gesture, and Exit all end here.
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(function (type) {
    document.addEventListener(type, fullChanged);
  });

  if (dex) {
    // A direction held as it opens or closes must not go on into what is there next.
    document.addEventListener('strata:dexchange', function () {
      settlePads();
      if (deck) dropDeck();
    });
  }

  function refreshColors() {
    readColors();
    render();
  }
  document.addEventListener('rastreus:themechange', refreshColors);
  // WebKit can run deferred scripts before the stylesheets have applied.
  // A first sample then gives the same default ink for paper and drawing.
  window.addEventListener('load', refreshColors, { once: true });
  // Words are drawn, so a typeface that comes after a still picture has to be drawn again
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', function () { if (view) render(); });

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
    titleTurn.run(Boolean(seen && view && (view.mode === 'title' || view.mode === 'victory')));
    if (arrival) arrival.run(seen);
    if (leadTurn) leadTurn.run(seen);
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
        // Press a chip of the strip, or one of the page's own, by its id
        press: function (id) {
          var chip = stripRows().flat().concat(pageChips()).find(function (c) { return c.id === id; });
          if (chip) chip.run();
          render();
          return Boolean(chip);
        },
        begin: function (seed) { beginRun(seed === undefined ? nextSeed : seed); },
        persist: function () { return persistSave(false); },
        toggleMute: function () { toggleMute(); },
        muted: function () { return audio ? audio.isMuted() : false; }
      };
      return window.StrataGame;
    })
    .catch(function (err) {
      say('Could not load game module: ' + err.message, true);
      console.error(err);
      return null;
    });
})();
