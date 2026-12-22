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
  var phase = stillPhase;
  var frameIntervalMs = 600; // Calm ~1.67 fps breathing tide cadence
  var phaseSpeed = 0.14; // Slow tide drift rate (~53s dominant wave period)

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

  /* ---------- Touch ----------
     A tap or click leaves a ring that spreads and is gone in under three seconds;
     a mouse crossing the plate leaves a faint wake. The ring needs quicker frames
     than the tide, but the tide itself keeps its pace. */
  var drops = []; // { x, y } in blocks, when it fell, how strong, how long it lasts
  var ringIntervalMs = 90;

  function drop(event, strength, lifeMs) {
    if (!shouldRun()) return;
    var rect = canvas.getBoundingClientRect();
    drops.push({
      x: ((event.clientX - rect.left) * (width / rect.width) - offsetX) / block - 0.5,
      y: ((event.clientY - rect.top) * (height / rect.height) - offsetY) / block - 0.5,
      at: performance.now(),
      strength: strength,
      life: lifeMs
    });
    if (drops.length > 6) drops.shift();
    clearTimeout(timerId); // answer now, not at the tide's next frame
    timerId = 0;
    if (!rafId) rafId = requestAnimationFrame(tick);
  }

  function ripple(x, y, now) {
    var sum = 0;
    for (var i = 0; i < drops.length; i++) {
      var d = drops[i];
      var age = (now - d.at) / 1000;
      var from = Math.sqrt((x - d.x) * (x - d.x) + (y - d.y) * (y - d.y)) - age * 8 - 0.5;
      var crest = Math.exp(-(from * from) / 2.6);
      var trough = Math.exp(-((from + 3.4) * (from + 3.4)) / 4);
      sum += (crest - 0.35 * trough) * d.strength * (1 - (now - d.at) / d.life);
    }
    return sum;
  }

  /* ---------- The passer-by ----------
     Watch long enough and Mola Strata swims through, one block a frame, each of
     her pixels one block of the tide. She is read from her own file. */
  var MOLA = 64;
  var firstVisit = 24; // seconds of watching, not of the page being open
  var betweenVisits = 210;
  var watched = 0;
  var nextVisit = firstVisit;
  var mola = null; // 0 not her, 1 ink, 2 paper
  var molaX = null; // her left edge, in blocks; null while she is elsewhere

  function fetchMola() {
    var img = new Image();
    img.onload = function () {
      var sheet = document.createElement('canvas');
      sheet.width = sheet.height = MOLA;
      var pen = sheet.getContext('2d');
      var data;
      pen.imageSmoothingEnabled = false;
      pen.drawImage(img, 0, 0, MOLA, MOLA);
      try {
        data = pen.getImageData(0, 0, MOLA, MOLA).data;
      } catch (e) { return; } // opened as a file: she stays away
      var body = [];
      var i;
      for (i = 0; i < MOLA * MOLA; i++) body[i] = data[i * 4] < 128 ? 1 : 2;
      // The paper around her is not her: clear inward from the corner
      var edge = [0];
      while (edge.length) {
        i = edge.pop();
        if (body[i] !== 2) continue;
        body[i] = 0;
        if (i % MOLA > 0) edge.push(i - 1);
        if (i % MOLA < MOLA - 1) edge.push(i + 1);
        if (i >= MOLA) edge.push(i - MOLA);
        if (i < MOLA * (MOLA - 1)) edge.push(i + MOLA);
      }
      // One block of clear water around her, so she reads against the tide
      mola = body.map(function (v, k) {
        if (v) return v;
        return body[k - 1] || body[k + 1] || body[k - MOLA] || body[k + MOLA] ? 2 : 0;
      });
      molaX = cols;
    };
    img.src = 'avatar.svg';
  }

  function swim(dt) {
    watched += dt;
    if (molaX !== null) {
      molaX -= dt / (frameIntervalMs / 1000);
      if (molaX < -56) {
        molaX = null;
        nextVisit = watched + betweenVisits;
      }
    } else if (watched > nextVisit) {
      nextVisit = Infinity; // until she has come and gone
      if (mola) molaX = cols;
      else fetchMola();
    }
  }

  function passing(x, y) {
    if (molaX === null) return 0;
    var mx = x - Math.floor(molaX);
    var my = y - Math.floor(rows / 2) + 29; // 29: the middle of her, crest to keel
    if (mx < 0 || mx >= MOLA || my < 0 || my >= MOLA) return 0;
    // She shuts her eye once, on her way past the middle
    if (Math.floor(molaX) === Math.floor(cols / 2) - 22 && mx > 15 && mx < 24 && my > 27 && my < 33) {
      return my === 31 ? 1 : 2;
    }
    return mola[my * MOLA + mx];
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

        // Ordered dither: rare accent ember along the highest wave crests
        var lift = drops.length ? ripple(x, y, now) : 0;
        if (v * 0.95 + lift > threshold) {
          if (v > 0.68 && ((x + y) & 1) === 0 && threshold > 0.34 && threshold < 0.78) {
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
    }, drops.length ? ringIntervalMs : frameIntervalMs);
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

  plate.addEventListener('click', function (event) { drop(event, 0.5, 2600); });
  var wake = null;
  plate.addEventListener('pointermove', function (event) {
    if (event.pointerType !== 'mouse') return; // a finger here is scrolling
    if (wake && Math.hypot(event.clientX - wake.x, event.clientY - wake.y) < 70) return;
    wake = { x: event.clientX, y: event.clientY };
    drop(event, 0.2, 1100);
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
      if (measure()) drawFrame(phase);
    });
    ro.observe(plate);
  } else {
    window.addEventListener('resize', function () {
      if (measure()) drawFrame(phase);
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
        drops = [];
        molaX = null;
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
