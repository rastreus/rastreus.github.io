import { ball, INK, PAPER, FINE } from './shapes.mjs';
const { abs, cos, hypot, max, min, sin, sqrt, PI } = Math;

export const sky = {
  // A small heavy world, and the stones that keep to it
  'anulus-chondrite': {
    size: 128, at: [64, 62], tilt: 17, pen: FINE,
    parts: (() => {
      const lean = -14 * PI / 180, cl = cos(lean), sl = sin(lean);
      const toss = (i, k) => { const h = sin(i * 127.1 + k * 311.7) * 43758.5; return h - Math.floor(h); };
      const COUNT = 66, stones = Array.from({ length: COUNT }, (_, i) => {
        const a = (i + 0.7 * toss(i, 1)) / COUNT * 2 * PI, r = [42, 50, 57][i % 3] + 3 * (toss(i, 2) - 0.5);
        return { c: [r * cos(a), 3 * (toss(i, 3) - 0.5), r * sin(a)], r: 2.4 + 2 * toss(i, 4), dark: toss(i, 5) < 0.28 };
      });
      const flat = p => [p[0] * cl + p[1] * sl, p[1] * cl - p[0] * sl, p[2]];
      const nearest = p => {
        const q = flat(p), a = Math.atan2(q[2], q[0]) / (2 * PI) * COUNT;
        let best = Infinity, which = 0;
        for (let k = -7; k <= 7; k++) {
          const i = ((Math.round(a) + k) % COUNT + COUNT) % COUNT, s = stones[i];
          const d = hypot(q[0] - s.c[0], q[1] - s.c[1], q[2] - s.c[2]) - s.r;
          if (d < best) { best = d; which = i; }
        }
        return [best, which];
      };
      // From where a mark is in the drawing to where it is on the world
      const ct = cos(17 * PI / 180), st = sin(17 * PI / 180);
      const seen = (x, y) => { const z = sqrt(max(0, 32 * 32 - x * x - y * y)); return [x, y * ct - z * st, z * ct + y * st]; };
      const lids = [seen(-12, -2.5), seen(11, -7.3)];
      const craters = [[-16.5, -21.7, 4.3, 1], [7.3, -24.5, 5, 1], [20.5, -16.7, 4.3, 1], [16.8, 24.7, 4.3, 1], [-5.7, -27.5, 3.3], [-0.7, -18.7, 2.4],
        [-25.7, -10.7, 3.4], [-26.5, 0.5, 2.6], [26.5, -3.7, 3.3], [-7.3, 27.5, 2.8], [3.2, 27.5, 3.5]
      ].map(([x, y, r, dark]) => ({ c: seen(x, y), r, dark })).concat(Array.from({ length: 26 }, (_, i) => {
        const y = 1 - 2 * (i + 0.5) / 26, a = i * 2.399 + 0.4, r = sqrt(1 - y * y);
        return { c: [32 * r * cos(a), 32 * y, 32 * r * sin(a)], r: 2.4 + 3 * toss(i, 9), dark: i % 3 === 0 };
      }).filter(({ c }) => c[2] < -4));
      return [
        [p => hypot(...p) - 32.6, p => {
          for (const c of lids) {
            // Along the world from the middle of the eye
            const u = 32 * Math.atan2(p[0] * c[2] - p[2] * c[0], p[0] * c[0] + p[2] * c[2]), v = p[1] - c[1];
            const rim = hypot(u * 0.95, v * 1.25);
            if (p[2] > 0 && rim < 9.2) {
              if (v < -0.8) return INK; // the heavy lid
              if (hypot(u + 2.4, v - 0.6) < 1.2) return PAPER;
              if (hypot(u + 1.6, v - 0.6) < 4.6) return INK;
              return rim > 8.2 ? INK : PAPER;
            }
          }
          for (const c of craters) {
            const d = hypot(p[0] - c.c[0], p[1] - c.c[1], p[2] - c.c[2]);
            if (abs(d - c.r) < 0.6 || (c.dark && d < c.r - 2.2)) return INK;
            if (d < c.r) return -0.4;
          }
          return -0.12;
        }],
        [p => {
          const q = flat(p), h = hypot(q[0], q[2]);
          // Far from the ring its box is near enough
          const rough = hypot(max(abs(h - 51) - 12, 0), max(abs(q[1]) - 6, 0));
          return rough > 3 ? rough : nearest(p)[0] * 0.9;
        }, p => stones[nearest(p)[1]].dark ? 0.6 : -0.15],
        [p => min(ball(p, [46.5, 38, 0], [5.2, 5.2, 5.2]), ball(p, [-45.5, -33, 0], [3.3, 3.3, 3.3]), ball(p, [34.5, -45.7, 0], [2.5, 2.5, 2.5]), ball(p, [-33.5, 42, 0], [2.5, 2.5, 2.5])), () => 0]
      ];
    })()
  },
};
