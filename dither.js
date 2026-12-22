/* rastreus.com — home hero Bayer ordered dither canvas */
(function () {
  var plate = document.getElementById('dither-plate');
  var canvas = document.getElementById('dither-canvas');
  var toggle = document.getElementById('dither-toggle');
  if (!plate || !canvas || !canvas.getContext) return;

  var ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return;

  // 4x4 Bayer ordered dithering matrix (normalized to [0, 1))
  var bayer4 = [
    0, 8, 2, 10,
    12, 4, 14, 6,
    3, 11, 1, 9,
    15, 7, 13, 5
  ];

  var reducedQuery = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

  var isReduced = reducedQuery ? reducedQuery.matches : false;
  var userPaused = isReduced;
  var inViewport = true;
  var isSkipped = false;
  var isPageVisible = !document.hidden;

  var timerId = 0;
  var rafId = 0;
  var lastTick = 0;
  var stillPhase = 1.65; // Curated calm opening frame, also the reduced-motion still
  var frameIntervalMs = 600; // Calm ~1.67 fps breathing tide cadence
  var phaseSpeed = 0.14; // Slow tide drift rate (~53s dominant wave period)
  var phase = isReduced ? stillPhase : ((Date.now() / 1000) * phaseSpeed) % (Math.PI * 200);

  var width = 0;
  var height = 0;
  var dpr = 1;
  var cols = 0;
  var rows = 0;
  var block = 10;
  var offsetX = 0;
  var offsetY = 0;
  var colors = { bg: '#fcfcfa', ink: '#161613', accent: '#7a3b1e' };

  var colorProbe = null;
  function readTokenColor(prop, fallback) {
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
    colors.bg = readTokenColor('--bg', isDark ? '#000000' : '#fcfcfa');
    colors.ink = readTokenColor('--ink', isDark ? '#f0efe9' : '#161613');
    colors.accent = readTokenColor('--accent', isDark ? '#d89b6a' : '#7a3b1e');
  }

  function updateToggleLabel() {
    if (!toggle) return;
    toggle.hidden = false;
    var label = userPaused ? 'Play' : 'Pause';
    toggle.textContent = label;
    toggle.setAttribute('aria-label', label + ' animation');
  }

  function measure() {
    var rect = plate.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.round(rect.width * dpr);
    height = Math.round(rect.height * dpr);

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    // Coarse, blocky, pixely cell size tuned to viewport width, with whole unclipped blocks
    var targetCssBlock = rect.width < 500 ? 10 : rect.width < 900 ? 12 : 15;
    var pad = Math.round(targetCssBlock * 0.5 * dpr);
    block = Math.max(8, Math.round(targetCssBlock * dpr));
    cols = Math.max(16, Math.floor((width - pad * 2) / block));
    rows = Math.max(10, Math.floor((height - pad * 2) / block));
    offsetX = Math.floor((width - cols * block) / 2);
    offsetY = Math.floor((height - rows * block) / 2);
    return true;
  }

  function field(nx, ny, t) {
    // Aspect-corrected coordinates with a slow drifting focal swell
    var cx = Math.sin(t * 0.27) * 0.26;
    var cy = Math.cos(t * 0.19) * 0.14;
    var dx = nx - cx;
    var dy = (ny - cy) * 1.1;
    var r = Math.sqrt(dx * dx + dy * dy);

    // Layered low-frequency abstract interference (quiet tide / eclipse horizon)
    var swell =
      0.46 * Math.sin(r * 4.2 - t * 0.85) +
      0.30 * Math.cos(nx * 2.6 + ny * 1.5 + t * 0.42) +
      0.24 * Math.sin(ny * 4.0 - nx * 1.5 - t * 0.31);

    // Normalize [-1, 1] -> [0, 1]
    var v = swell * 0.5 + 0.5;

    // Sculpted fade toward the margins so the form breathes inside the frame
    var edgeX = Math.abs(nx) * 0.92;
    var edgeY = Math.abs(ny);
    var vignette = 1 - Math.pow(edgeX, 2.2) * 0.34 - Math.pow(edgeY, 2.0) * 0.34;

    v = (v - 0.10) * vignette;
    if (v < 0) return 0;
    if (v > 1) return 1;
    return v;
  }

  /* ---------- Touch & Tide Well ----------
     A tap or click leaves a ring that spreads and is gone in under three seconds;
     a press-and-hold gathers the tide into a quiet well before releasing a deeper
     embered crest; a mouse crossing the plate leaves a faint wake. The tide's own
     pace never changes. */
  var drops = []; // { x, y, at, strength, life, ember }
  var ringIntervalMs = 90;
  var hold = null; // { id, x, y, clientX, clientY, at }
  var suppressClick = false;
  var holdDelayMs = 220;

  function blockCoords(event) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) * (width / rect.width) - offsetX) / block - 0.5,
      y: ((event.clientY - rect.top) * (height / rect.height) - offsetY) / block - 0.5
    };
  }

  function pushDrop(bx, by, strength, lifeMs, ember) {
    if (!shouldRun()) return;
    drops.push({
      x: bx,
      y: by,
      at: performance.now(),
      strength: strength,
      life: lifeMs,
      ember: Boolean(ember)
    });
    if (drops.length > 6) drops.shift();
    clearTimeout(timerId); // answer now, not at the tide's next frame
    timerId = 0;
    if (!rafId) rafId = requestAnimationFrame(tick);
  }

  function drop(event, strength, lifeMs, ember) {
    var pos = blockCoords(event);
    pushDrop(pos.x, pos.y, strength, lifeMs, ember);
  }

  function ripple(x, y, now) {
    var sum = 0;
    var ember = 0;
    for (var i = 0; i < drops.length; i++) {
      var d = drops[i];
      var age = (now - d.at) / 1000;
      var from = Math.sqrt((x - d.x) * (x - d.x) + (y - d.y) * (y - d.y)) - age * 8 - 0.5;
      var crest = Math.exp(-(from * from) / 2.6);
      var trough = Math.exp(-((from + 3.4) * (from + 3.4)) / 4);
      var fade = 1 - (now - d.at) / d.life;
      sum += (crest - 0.35 * trough) * d.strength * fade;
      if (d.ember && crest * fade > ember) ember = crest * fade;
    }
    if (hold && now - hold.at > holdDelayMs) {
      var depth = Math.min(1, (now - hold.at - holdDelayMs) / 1180);
      var dist = Math.hypot(x - hold.x, y - hold.y);
      var pull = Math.exp(-(dist * dist) / (10 + depth * 28));
      var rim = Math.exp(-Math.pow(dist - (3.5 + depth * 4.5), 2) / 3.5);
      sum += (rim * 0.42 - pull * 0.18) * (0.45 + 0.55 * depth);
      if (rim * depth > ember) ember = rim * depth * 0.9;
    }
    return { lift: sum, ember: ember };
  }

  /* ---------- The passer-by ----------
     Watch long enough and Mola Strata swims through — or, if you visited a
     creature in the gallery during this tab session, it follows you back to the
     tide first. Swimmers scale to fit whole inside any viewport with clear water
     above and below, and shut their real eye(s) on passing or when tapped. */
  function readVisitor() {
    try {
      var raw = sessionStorage.getItem('rastreus:visitor');
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.id !== 'string' || typeof parsed.src !== 'string') return null;
      if (parsed.id === 'mola-strata' || parsed.id === 'strata-roundel') return null;
      if (!/^creature-[a-z0-9-]+\.svg$/.test(parsed.src)) return null;
      return parsed;
    } catch (e) { return null; }
  }

  var visitor = readVisitor();
  var MOLA_SRC = 'avatar.svg';
  var firstVisit = visitor ? 14 : 24; // seconds of watching, not of the page being open
  var betweenVisits = 210;
  var watched = 0;
  var nextVisit = firstVisit;
  var nextSwimmer = visitor || { id: 'mola-strata', src: MOLA_SRC };
  var rawSwimmers = {};
  var swimmer = null; // baked for current rows: { id, w, h, data, eyes, midY }
  var swimmerX = null; // left edge in blocks; null while away
  var startleFrames = 0;
  var loadingSrc = null;

  function bakeSwimmer(raw) {
    var S = raw.S;
    var spanY = Math.max(1, raw.maxY - raw.minY + 1);
    var availRows = Math.max(12, rows - 4);
    var stride = Math.max(1, Math.ceil((spanY + 4) / availRows));
    var padSrc = stride;
    var x0 = Math.max(0, raw.minX - padSrc);
    var y0 = Math.max(0, raw.minY - padSrc);
    var x1 = Math.min(S - 1, raw.maxX + padSrc);
    var y1 = Math.min(S - 1, raw.maxY + padSrc);
    var w = Math.max(1, Math.ceil((x1 - x0 + 1) / stride));
    var h = Math.max(1, Math.ceil((y1 - y0 + 1) / stride));
    var core = new Uint8Array(w * h);
    var inkMinY = h;
    var inkMaxY = 0;

    for (var sy = 0; sy < h; sy++) {
      for (var sx = 0; sx < w; sx++) {
        var inks = 0;
        var solids = 0;
        var total = 0;
        for (var j = 0; j < stride; j++) {
          var py = y0 + sy * stride + j;
          if (py >= S) continue;
          for (var i = 0; i < stride; i++) {
            var px = x0 + sx * stride + i;
            if (px >= S) continue;
            var cell = raw.body[py * S + px];
            if (cell) solids++;
            if (cell === 1) inks++;
            total++;
          }
        }
        var threshold = stride === 1 ? 0.5 : 0.30;
        var v = total > 0 && inks / total >= threshold ? 1 : total > 0 && solids / total >= 0.45 ? 2 : 0;
        core[sy * w + sx] = v;
        if (v) {
          if (sy < inkMinY) inkMinY = sy;
          if (sy > inkMaxY) inkMaxY = sy;
        }
      }
    }

    // One block of clear water around the swimmer, without wrapping across rows
    var data = new Uint8Array(w * h);
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var idx = y * w + x;
        if (core[idx]) {
          data[idx] = core[idx];
        } else if (
          (x > 0 && core[idx - 1]) ||
          (x < w - 1 && core[idx + 1]) ||
          (y > 0 && core[idx - w]) ||
          (y < h - 1 && core[idx + w])
        ) {
          data[idx] = 2;
        }
      }
    }

    var eyeMap = window.rastreusEyes && window.rastreusEyes.eyes;
    var srcEyes = (eyeMap && eyeMap[raw.id]) || (raw.id === 'mola-strata' ? [[16, 28, 23, 32]] : []);
    var eyes = srcEyes.map(function (e) {
      return {
        x0: Math.max(0, Math.floor((e[0] - x0) / stride)),
        y0: Math.max(0, Math.floor((e[1] - y0) / stride)),
        x1: Math.min(w - 1, Math.floor((e[2] - x0) / stride)),
        y1: Math.min(h - 1, Math.floor((e[3] - y0) / stride)),
        dark: Boolean(e[4])
      };
    });

    return {
      id: raw.id,
      src: raw.src,
      w: w,
      h: h,
      data: data,
      eyes: eyes,
      midY: Math.round((inkMinY + inkMaxY) / 2),
      stride: stride
    };
  }

  function fetchSwimmer(target) {
    if (loadingSrc === target.src) return;
    if (rawSwimmers[target.src]) {
      swimmer = bakeSwimmer(rawSwimmers[target.src]);
      swimmerX = cols;
      return;
    }
    loadingSrc = target.src;
    var img = new Image();
    img.onload = function () {
      loadingSrc = null;
      var S = target.id === 'mola-strata' ? 64 : 128;
      var sheet = document.createElement('canvas');
      sheet.width = sheet.height = S;
      var pen = sheet.getContext('2d');
      var data;
      pen.imageSmoothingEnabled = false;
      pen.fillStyle = '#fff';
      pen.fillRect(0, 0, S, S);
      pen.drawImage(img, 0, 0, S, S);
      try {
        data = pen.getImageData(0, 0, S, S).data;
      } catch (e) { return; } // opened as a file: swimmers stay away
      var body = new Uint8Array(S * S);
      var i;
      for (i = 0; i < S * S; i++) body[i] = data[i * 4] < 128 ? 1 : 2;
      // Clear exterior paper inward from all four border edges
      var stack = [];
      for (i = 0; i < S; i++) {
        if (body[i] === 2) stack.push(i);
        if (body[(S - 1) * S + i] === 2) stack.push((S - 1) * S + i);
        if (body[i * S] === 2) stack.push(i * S);
        if (body[i * S + S - 1] === 2) stack.push(i * S + S - 1);
      }
      while (stack.length) {
        i = stack.pop();
        if (body[i] !== 2) continue;
        body[i] = 0;
        var cx = i % S;
        var cy = (i - cx) / S;
        if (cx > 0 && body[i - 1] === 2) stack.push(i - 1);
        if (cx < S - 1 && body[i + 1] === 2) stack.push(i + 1);
        if (cy > 0 && body[i - S] === 2) stack.push(i - S);
        if (cy < S - 1 && body[i + S] === 2) stack.push(i + S);
      }
      var minX = S, maxX = 0, minY = S, maxY = 0;
      for (var y = 0; y < S; y++) {
        for (var x = 0; x < S; x++) {
          if (body[y * S + x] === 1) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX < minX || maxY < minY) return;
      var raw = { id: target.id, src: target.src, S: S, body: body, minX: minX, maxX: maxX, minY: minY, maxY: maxY };
      rawSwimmers[target.src] = raw;
      swimmer = bakeSwimmer(raw);
      swimmerX = cols;
    };
    img.onerror = function () {
      loadingSrc = null;
      if (target.src !== MOLA_SRC) fetchSwimmer({ id: 'mola-strata', src: MOLA_SRC });
    };
    img.src = target.src;
  }

  function swim(dt) {
    watched += dt;
    if (startleFrames > 0) startleFrames--;
    if (swimmerX !== null && swimmer) {
      swimmerX -= dt / (frameIntervalMs / 1000);
      if (swimmerX < -swimmer.w - 2) {
        swimmerX = null;
        if (visitor && swimmer.id === visitor.id) {
          nextSwimmer = { id: 'mola-strata', src: MOLA_SRC };
        } else if (visitor) {
          nextSwimmer = visitor;
        } else {
          nextSwimmer = { id: 'mola-strata', src: MOLA_SRC };
        }
        nextVisit = watched + betweenVisits;
      }
    } else if (watched > nextVisit) {
      nextVisit = Infinity; // until it has come and gone
      fetchSwimmer(nextSwimmer);
    }
  }

  function swimmerTop() {
    return swimmer ? Math.floor(rows / 2) - swimmer.midY : 0;
  }

  function passing(x, y) {
    if (swimmerX === null || !swimmer) return 0;
    var left = Math.floor(swimmerX);
    var mx = x - left;
    var my = y - swimmerTop();
    if (mx < 0 || mx >= swimmer.w || my < 0 || my >= swimmer.h) return 0;
    var blinking = startleFrames > 0 || left === Math.floor(cols / 2) - Math.floor(swimmer.w * 0.4);
    if (blinking && swimmer.eyes.length) {
      for (var k = 0; k < swimmer.eyes.length; k++) {
        var e = swimmer.eyes[k];
        if (mx >= e.x0 && mx <= e.x1 && my >= e.y0 && my <= e.y1) {
          var lidY = Math.round((e.y0 + e.y1) / 2);
          if (e.dark) return my === lidY ? 2 : 1;
          return my === lidY ? 1 : 2;
        }
      }
    }
    return swimmer.data[my * swimmer.w + mx];
  }

  function hitSwimmer(bx, by) {
    if (swimmerX === null || !swimmer) return false;
    var left = Math.floor(swimmerX);
    var top = swimmerTop();
    return bx >= left && bx < left + swimmer.w && by >= top && by < top + swimmer.h &&
      swimmer.data[Math.floor(by - top) * swimmer.w + Math.floor(bx - left)] !== 0;
  }

  function drawFrame(t) {
    var now = performance.now();
    drops = drops.filter(function (d) { return now - d.at < d.life; });
    if (width <= 0 || height <= 0) {
      if (!measure()) return;
    }

    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, width, height);

    var aspect = cols / rows;
    var inkPath = [];
    var accentPath = [];

    for (var y = 0; y < rows; y++) {
      var ny = ((y + 0.5) / rows) * 2 - 1;
      var by = (y & 3) << 2;
      var py = offsetY + y * block;

      for (var x = 0; x < cols; x++) {
        var her = passing(x, y);
        if (her) {
          if (her === 1) inkPath.push(offsetX + x * block, py);
          continue;
        }
        var nx = (((x + 0.5) / cols) * 2 - 1) * (aspect * 0.58);
        var v = field(nx, ny, t);
        var threshold = (bayer4[by | (x & 3)] + 0.5) / 16;

        // Ordered dither: rare accent ember along the highest wave crests (or embered ripples/wells)
        var r = (drops.length || hold) ? ripple(x, y, now) : { lift: 0, ember: 0 };
        if (v * 0.95 + r.lift > threshold) {
          var isCrestEmber = v > 0.68 && ((x + y) & 1) === 0 && threshold > 0.34 && threshold < 0.78;
          var isRippleEmber = r.ember > 0.42 && ((x + y) & 1) === 0 && threshold > 0.25 && threshold < 0.72;
          if (isCrestEmber || isRippleEmber) {
            accentPath.push(offsetX + x * block, py);
          } else {
            inkPath.push(offsetX + x * block, py);
          }
        }
      }
    }

    ctx.fillStyle = colors.ink;
    for (var i = 0; i < inkPath.length; i += 2) {
      ctx.fillRect(inkPath[i], inkPath[i + 1], block, block);
    }

    if (accentPath.length > 0) {
      ctx.fillStyle = colors.accent;
      for (var j = 0; j < accentPath.length; j += 2) {
        ctx.fillRect(accentPath[j], accentPath[j + 1], block, block);
      }
    }
  }

  function shouldRun() {
    return !userPaused && inViewport && !isSkipped && isPageVisible;
  }

  function stopLoop() {
    if (timerId) {
      clearTimeout(timerId);
      timerId = 0;
    }
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastTick = 0;
  }

  function scheduleNext() {
    if (!shouldRun() || timerId || rafId) return;
    timerId = setTimeout(function () {
      timerId = 0;
      if (!shouldRun()) return;
      rafId = requestAnimationFrame(tick);
    }, (drops.length || hold) ? ringIntervalMs : frameIntervalMs);
  }

  function tick(now) {
    rafId = 0;
    if (!shouldRun()) return;

    var dt = lastTick
      ? Math.min((now - lastTick) / 1000, 1.0)
      : frameIntervalMs / 1000;
    lastTick = now;
    phase += dt * phaseSpeed;
    swim(dt);
    drawFrame(phase);

    scheduleNext();
  }

  function syncLoop() {
    if (shouldRun()) {
      scheduleNext();
    } else {
      stopLoop();
    }
  }

  // Initial static paint
  readColors();
  updateToggleLabel();
  measure();
  drawFrame(phase);
  syncLoop();

  if (toggle) {
    toggle.addEventListener('click', function () {
      userPaused = !userPaused;
      updateToggleLabel();
      syncLoop();
    });
  }

  plate.addEventListener('click', function (event) {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    var pos = blockCoords(event);
    if (hitSwimmer(pos.x, pos.y)) {
      if (swimmer.eyes.length) startleFrames = 2;
      pushDrop(pos.x, pos.y, 0.56, 2800, true);
    } else {
      pushDrop(pos.x, pos.y, 0.5, 2600, false);
    }
  });
  plate.addEventListener('pointerdown', function (event) {
    if (event.button !== 0 || !shouldRun()) return;
    suppressClick = false;
    var pos = blockCoords(event);
    hold = {
      id: event.pointerId,
      x: pos.x,
      y: pos.y,
      clientX: event.clientX,
      clientY: event.clientY,
      at: performance.now()
    };
    clearTimeout(timerId);
    timerId = 0;
    if (!rafId) rafId = requestAnimationFrame(tick);
  });
  var endHold = function (event) {
    if (!hold || (event && event.pointerId !== hold.id)) return;
    var h = hold;
    hold = null;
    var heldMs = performance.now() - h.at;
    if (heldMs > holdDelayMs) {
      suppressClick = true;
      var depth = Math.min(1, (heldMs - holdDelayMs) / 1180);
      pushDrop(h.x, h.y, 0.55 + depth * 0.30, 3200, true);
    }
  };
  plate.addEventListener('pointerup', endHold);
  plate.addEventListener('pointercancel', endHold);
  var wake = null;
  plate.addEventListener('pointermove', function (event) {
    if (hold && event.pointerId === hold.id) {
      if (Math.hypot(event.clientX - hold.clientX, event.clientY - hold.clientY) > 12) {
        hold = null;
      }
    }
    if (event.pointerType !== 'mouse') return; // a finger here is scrolling
    if (wake && Math.hypot(event.clientX - wake.x, event.clientY - wake.y) < 70) return;
    wake = { x: event.clientX, y: event.clientY };
    drop(event, 0.2, 1100, false);
  });

  // Pause when tab is hidden
  document.addEventListener('visibilitychange', function () {
    isPageVisible = !document.hidden;
    syncLoop();
  });

  // Pause via content-visibility lifecycle when browser skips rendering
  plate.addEventListener('contentvisibilityautostatechange', function (event) {
    isSkipped = Boolean(event.skipped);
    syncLoop();
  });

  // Pause immediately when scrolled off-screen (and fallback where c-v is absent)
  if ('IntersectionObserver' in window) {
    var observer = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        inViewport = entries[i].isIntersecting;
      }
      syncLoop();
    }, { rootMargin: '60px' });
    observer.observe(plate);
  }

  // Keep pixel grid razor-sharp on resize / orientation change
  if ('ResizeObserver' in window) {
    var ro = new ResizeObserver(function () {
      if (measure()) {
        if (swimmer && rawSwimmers[swimmer.src]) swimmer = bakeSwimmer(rawSwimmers[swimmer.src]);
        drawFrame(phase);
      }
    });
    ro.observe(plate);
  } else {
    window.addEventListener('resize', function () {
      if (measure()) {
        if (swimmer && rawSwimmers[swimmer.src]) swimmer = bakeSwimmer(rawSwimmers[swimmer.src]);
        drawFrame(phase);
      }
    });
  }

  // React live if reduced-motion preference changes
  if (reducedQuery) {
    var onMotionChange = function (e) {
      isReduced = e.matches;
      userPaused = isReduced;
      updateToggleLabel();
      if (isReduced) {
        stopLoop();
        hold = null;
        drops = [];
        startleFrames = 0;
        swimmerX = null;
        nextVisit = watched + betweenVisits;
        phase = stillPhase;
        drawFrame(phase);
      } else {
        syncLoop();
      }
    };
    if (reducedQuery.addEventListener) {
      reducedQuery.addEventListener('change', onMotionChange);
    } else if (reducedQuery.addListener) {
      reducedQuery.addListener(onMotionChange);
    }
  }

  // Redraw immediately when theme.js switches light/auto/dark or OS appearance shifts
  document.addEventListener('rastreus:themechange', function () {
    readColors();
    drawFrame(phase);
  });
})();
