// The strip is the master for the turn. Decode only the creature being looked at.
window.StrataViews = (function () {
  const sets = new Set(['mola-strata', 'nautilus-cairn', 'lophius-geode', 'hippocampus-fern',
    'saturnia-shale', 'corvus-flint', 'strix-burl', 'nodus-gneiss']);
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  function viewer(id, ready) {
    const image = new Image();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    let frames, pixels, last, offset = id === 'mola-strata' ? 0 : 2;
    let epoch = performance.now();
    image.onload = () => {
      const n = image.height;
      canvas.width = canvas.height = n;
      // Mola has two profiles and a common face. Reflect the two flank drawings.
      frames = (id === 'mola-strata' ? [0, 1, 2, 1, 0] : [0, 1, 2, 3, 4]).map((i, pose) => {
        ctx.save();
        if (id === 'mola-strata' && pose > 2) {
          ctx.translate(n, 0);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(image, -i * n, 0);
        ctx.restore();
        return ctx.getImageData(0, 0, n, n).data;
      });
      pixels = ctx.createImageData(n, n);
      ready();
    };
    image.src = 'game/web/views/' + id + '.png';

    // Eight beats out and back. Dwell on each cut before the short crossing.
    function phase() {
      return offset + (still.matches ? 0 : Math.max(0, performance.now() - epoch) / 1600);
    }
    function step(direction) {
      offset = (Math.round(phase()) + direction + 8) % 8;
      epoch = performance.now() + 1200;
    }
    function paint(colors) {
      if (!frames) return;
      const beat = phase() % 8;
      const t = Math.floor(beat) + Math.max(0, (beat % 1 - 0.6) / 0.4);
      const sample = Math.round((4 - Math.abs(4 - t)) * 16);
      const key = sample + (colors ? colors.ink + colors.bg : '');
      if (key === last) return canvas;
      last = key;
      const a = frames[sample >> 4], b = frames[(sample >> 4) + 1];
      const ink = colors && colors.ink.match(/\d+/g);
      const paper = colors && colors.bg.match(/\d+/g);
      for (let i = 0; i < pixels.data.length; i += 4) {
        const x = i / 4, y = Math.floor(x / canvas.width);
        const value = (bayer[(y & 3) * 4 + (x & 3)] < (sample & 15) ? b : a)[i];
        const rgb = value ? paper : ink;
        for (let k = 0; k < 3; k++) pixels.data[i + k] = rgb ? rgb[k] : value;
        pixels.data[i + 3] = 255;
      }
      ctx.putImageData(pixels, 0, 0);
      return canvas;
    }
    return { canvas, step, paint };
  }

  function mount(plate, id) {
    if (!sets.has(id)) return;
    let timer, disposed;
    const turn = viewer(id, () => {
      if (disposed) return;
      turn.canvas.className = 'piece-art';
      turn.canvas.setAttribute('aria-hidden', 'true');
      plate.append(turn.canvas);
      update();
    });
    function update() {
      clearInterval(timer);
      turn.paint();
      if (!still.matches && !document.hidden) timer = setInterval(() => turn.paint(), 100);
    }
    turn.canvas.onclick = e => {
      turn.step(e.offsetX < turn.canvas.clientWidth / 2 ? -1 : 1);
      turn.paint();
    };
    still.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      disposed = true;
      clearInterval(timer);
      still.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', update);
      turn.canvas.remove();
    };
  }
  return { bayer, viewer, mount };
})();
