// The creatures that turn. A strip holds forty-eight views of one solid, cut by views.mjs.
// The drawing is where a creature rests; from it the creature turns all the way round, one
// hard cut after another, and comes back to it. Only between the drawing and the solid is
// there a dissolve: between two views of the same solid there is nothing to hide.
window.StrataViews = (function () {
  const DRAWINGS = Object.fromEntries(window.RastreusPieces
    .map(p => [p.id, p.art]));
  const ROUND = 48, EIGHTH = ROUND / 8;
  const REST = 3200, HOLD = 1800, GAZE = 1200, SLOW = 190, QUICK = 70; // milliseconds
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  function picture(src) {
    const image = new Image();
    image.src = src;
    return new Promise((resolve, reject) => {
      image.onload = () => resolve(image);
      image.onerror = reject;
    });
  }

  // `draw` is called whenever there is something new to paint. One that is `arriving` has
  // its back to you, turns round once, and stays.
  function viewer(id, draw, arriving) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    let drawing, solid, n, last, timer, returnTimer, running;
    let at = arriving ? -ROUND / 2 : 0, to = 0, quick = Boolean(arriving);
    let cover = arriving ? 0 : 16; // sixteenths of the drawing over the solid
    let settled = !arriving;
    let glanceHold = 0;

    const turned = () => (at % ROUND + ROUND) % ROUND; // which view, from 0
    const home = () => turned() === 0;
    const resting = () => !solid || cover === 16;
    const ready = () => Boolean(solid);
    const frameKey = () => solid ? (turned() + ':' + cover) : '';

    Promise.all([picture(DRAWINGS[id]), picture('game/web/views/' + id + '.png')]).then(([art, strip]) => {
      n = canvas.width = canvas.height = strip.width;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(art, 0, 0, n, n);
      drawing = ctx.getImageData(0, 0, n, n);
      solid = strip;
      draw();
      go();
    }, () => {});

    // How long the picture there is now should stand, and then what follows it
    function wait() {
      if (cover % 16) return 45;
      // Mola slows as she comes to face you, and looks out of the picture for two breaths
      const face = !quick && id === 'mola-strata' ? Math.abs(turned() - ROUND / 4) : ROUND;
      if (!face) return GAZE;
      // It is heavy: slow to leave a pose and slow to come to it
      if (at !== to) return quick ? QUICK : SLOW + 40 * Math.max(0, 4 - Math.min(face, turned(), ROUND - turned()));
      return home() ? cover ? REST : 45 : HOLD;
    }
    function advance() {
      if (at !== to) {
        if (cover) cover -= quick ? 4 : 2;
        else at += Math.sign(to - at);
      } else if (home() && cover < 16) {
        cover += 2;
      } else if (!arriving) {
        quick = false;
        to = (Math.floor(at / ROUND) + 1) * ROUND;
        return advance();
      }
      draw();
    }
    function go() {
      clearTimeout(timer);
      clearTimeout(returnTimer);
      timer = returnTimer = 0;
      if (still.matches && at !== to) { // asked to be still halfway round
        at = to = 0;
        cover = 16;
        glanceHold = 0;
        draw();
      }
      if (arriving && home() && cover === 16) settled = true;
      if (!running || !solid || still.matches || (arriving && settled && resting() && at === to && !glanceHold)) return;
      if (glanceHold && at === to && !home()) {
        const hold = glanceHold;
        returnTimer = setTimeout(() => {
          returnTimer = 0;
          glanceHold = 0;
          to = Math.round(at / ROUND) * ROUND;
          quick = true;
          advance();
          go();
        }, hold);
        return;
      }
      timer = setTimeout(() => { advance(); go(); }, wait());
    }
    function run(on) {
      if (running === on) return;
      running = on;
      if (!on) {
        clearTimeout(returnTimer);
        returnTimer = 0;
      }
      go();
    }

    // Brief turn away and back home, for battle reactions
    function glance(cuts, holdMs) {
      if (!solid || still.matches || (arriving && !settled) || !cuts) return;
      clearTimeout(returnTimer);
      returnTimer = 0;
      glanceHold = holdMs == null ? 220 : holdMs;
      quick = true;
      const base = Math.round(at / ROUND) * ROUND;
      to = base + cuts;
      advance();
      draw();
      go();
    }

    // An eighth of the way round, by hand
    function step(direction) {
      if (!solid) return;
      clearTimeout(returnTimer);
      returnTimer = 0;
      glanceHold = 0;
      to = (Math.round((quick ? to : at) / EIGHTH) + direction) * EIGHTH;
      quick = true;
      if (still.matches) {
        at = to;
        cover = home() ? 16 : 0;
      } else advance();
      draw();
      go();
    }

    function paint(colors) {
      if (!solid) return;
      const key = [at, cover, colors && colors.ink, colors && colors.bg].join();
      if (key === last) return canvas;
      last = key;
      ctx.drawImage(solid, 0, -turned() * n);
      const cut = ctx.getImageData(0, 0, n, n);
      const ink = colors ? colors.ink.match(/\d+/g).slice(0, 3).map(Number) : [0, 0, 0];
      const paper = colors ? colors.bg.match(/\d+/g).slice(0, 3).map(Number) : [255, 255, 255];
      for (let i = 0; i < n * n; i++) {
        const from = bayer[((i / n | 0) & 3) * 4 + (i % n & 3)] < cover ? drawing : cut;
        const tint = from.data[i * 4] > 127 ? paper : ink;
        cut.data.set(tint, i * 4);
        cut.data[i * 4 + 3] = 255;
      }
      ctx.putImageData(cut, 0, 0);
      return canvas;
    }
    return { canvas, step, glance, paint, run, resting, ready, frameKey };
  }

  // Over the drawing on a card. The drawing itself shows while the creature rests.
  function mount(plate, id, controls) {
    if (!DRAWINGS[id]) return;
    const turn = viewer(id, () => {
      turn.paint();
      turn.canvas.hidden = turn.resting();
    });
    turn.canvas.className = 'piece-art';
    turn.canvas.setAttribute('aria-hidden', 'true');
    turn.canvas.hidden = true;
    plate.classList.add('turns');
    plate.append(turn.canvas);
    const update = () => turn.run(!still.matches && !document.hidden);
    const push = e => {
      const box = plate.getBoundingClientRect();
      turn.step(e.clientX < box.left + box.width / 2 ? -1 : 1);
    };
    // A gallery picture already opens the lightbox. Both cards have the
    // same two buttons, with a tap on the Bestiary plate as a shortcut.
    if (plate.tagName !== 'BUTTON') plate.addEventListener('click', push);
    const left = () => turn.step(-1), right = () => turn.step(1);
    controls.firstChild.addEventListener('click', left);
    controls.lastChild.addEventListener('click', right);
    still.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      turn.run(false);
      plate.classList.remove('turns');
      plate.removeEventListener('click', push);
      controls.firstChild.removeEventListener('click', left);
      controls.lastChild.removeEventListener('click', right);
      still.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', update);
      turn.canvas.remove();
    };
  }

  return { bayer, viewer, mount, has: id => id in DRAWINGS };
})();
