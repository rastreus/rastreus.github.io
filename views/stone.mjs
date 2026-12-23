import { clamp, block, limb, INK, PAPER, RULED } from './shapes.mjs';
const { abs, cos, hypot, max, min, sin, sqrt, PI } = Math;

// The line of the drawing itself, traced and kept as waves: a mean, then a cosine and a
// sine for each turn of t. The three crossings fall where the depth is greatest.
const wind = (c, t) => { let v = c[0]; for (let k = 1; 2 * k < c.length; k++) v += c[2 * k - 1] * cos(k * t) + c[2 * k] * sin(k * t); return v; };
export const knot = {
  radius: 9.4, bands: 4,
  x: [-0.7, 5.5, -9.1, 29.5, -17.4, 0, 0.1, 1, 0.5, -5, -8.9, -0.6, 0.3],
  y: [4.3, 10.9, 5.8, -13.4, -23.3, 1.6, -2.7, 0.7, -5.6, -8.3, 5.3, -1.1, 0.7],
  spine: t => [wind(knot.x, t), wind(knot.y, t), -12.5 * cos(3 * t)]
};

export const stone = {
  // A trefoil of banded stone. The tube is found by walking the knot
  'nodus-gneiss': {
    size: 128, at: [64, 63], tilt: 7,
    // A flat knot sweeps fastest across the picture edge-on. Spend more
    // of the same 48 cuts there, keeping the quarter turns exact.
    sample: a => a + 0.13 * sin(2 * a),
    parts: (() => {
      const turn3 = 2 * PI, R = knot.radius, N = 72, on = knot.spine;
      const walk = Array.from({ length: N }, (_, i) => on(i / N * turn3));
      const near = p => {
        let best = Infinity, at = 0;
        for (let i = 0; i < N; i++) {
          const c = walk[i], d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
          if (d < best) { best = d; at = i; }
        }
        let t = at / N * turn3, step = turn3 / N / 2;
        for (let k = 0; k < 6; k++, step /= 2) for (const u of [t - step, t + step]) {
          const c = on(u), d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
          if (d < best) { best = d; t = u; }
        }
        return [sqrt(best), t];
      };
      const eye = [-24.3, -31.5, -8.6];
      return [[p => near(p)[0] - R, p => {
        const t = near(p)[1], c = on(t), e = eye;
        // The eye looks out of both faces of the knot
        const d = hypot(p[0] - e[0], p[1] - e[1]);
        if (hypot(c[0] - e[0], c[1] - e[1], c[2] - e[2]) < 14) {
          if (hypot(p[0] - e[0] - 1.6, p[1] - e[1] + 1.8) < 1.5) return PAPER;
          if (d < 5) return INK;
          if (d < 7.6) return PAPER;
          if (d < 8.8) return INK;
        }
        // The bands run along the stone, and part round paler eyes of it
        const q = on(t + 0.01), T = [q[0] - c[0], q[1] - c[1], q[2] - c[2]], k = hypot(...T);
        const o = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
        const side = [T[1] / k, -T[0] / k, 0], m = hypot(side[0], side[1]) || 1;
        const across = (o[0] * side[0] + o[1] * side[1]) / m, lens = 0.5 + 0.5 * cos(7 * t + 0.6);
        const band = Math.atan2(across, o[2]) * (knot.bands / 2) + 0.35 * sin(9 * t);
        if (abs(cos(band)) > 0.55 + 6.4 * (1 - lens)) return PAPER;
        const wave = sin(band * 2);
        return wave > 0.3 ? INK : 0.2;
      }]];
    })()
  },

  // Salt: five heads on bent arms. Each has one eye, and turns it away with the rest
  'hydra-halite': {
    size: 128, at: [64.5, 88.7], tilt: 30, rest: 45,
    parts: (() => {
      const W = 11.9, H = 11.3, L = [-1, 0], R = [0, 1]; // the eye looks out along x, or along z
      const heads = [[[0, -39.7, 0], L], [[-45.1, -18.1, -8.3], L], [[1.8, -54, -35], L], [[8.8, -13.5, 45.6], R], [[37.1, -49.7, 8.8], R]];
      return [
        [p => block(p, [0, 0, 0], [18.6, 17.9, 18.6], 0), p => {
          const [x, y, z] = p.map(abs), ring = max(min(x, y), min(y, z), min(x, z));
          return ring < 3.2 ? INK : ring < 7 ? PAPER : ring < 10.5 ? INK : ring < 14.5 ? 0 : ring < 17 ? PAPER : INK;
        }],
        [p => min(limb(p, [0, -16, 0], [0, -30, 0], 5, 5),
          block(p, [-33, 5.2, -8.3], [16.5, 4.3, 4.3], 0), block(p, [-45.1, -2, -8.3], [4.3, 9, 4.3], 0),
          block(p, [8.8, 8.5, 33], [4.3, 4.3, 16.5], 0), block(p, [8.8, 2, 45.6], [4.3, 9, 4.3], 0),
          block(p, [1.8, 5, -26], [4.8, 4.8, 13], 0), block(p, [1.8, -22, -35], [4.8, 28, 4.8], 0),
          block(p, [27, 5, 8.8], [13, 4.8, 4.8], 0), block(p, [37.1, -20, 8.8], [4.8, 28, 4.8], 0)),
          p => (abs(p[1]) + 1) % 8 < 1.2 && abs(p[1]) > 9 ? PAPER : 0],
        ...heads.map(([c, [ex, ez]]) => [p => block(p, c, [W, H, W], 0), p => {
          const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2];
          // Drawn along its edges, as salt is
          if ((abs(x) > W - 1) + (abs(y) > H - 1) + (abs(z) > W - 1) > 1) return INK;
          if (x * ex + z * ez < W - 0.3) return abs(y) > H - 0.3 ? -0.4 : 0;
          // The face it looks out of is always lit: a thick lid, and the glint high in the eye
          const u = ez ? x : z, v = y - 1, lid = hypot(u, abs(v) * 1.15 + 3.6);
          if (hypot(u + 0.8, v + 1.6) < 1.1) return PAPER;
          if (hypot(u, v) < 4) return INK;
          return lid < 9 ? PAPER : lid < (v < 0 ? 12.5 : 10.4) ? INK : PAPER;
        }])
      ];
    })()
  },

  // Leaves of mica that were one face, and are again when it comes round
  'persona-mica': {
    size: 128, at: [65, 63], tilt: 3, pen: RULED,
    parts: [[9, 4, 27, 1], [18.5, 4.5, 35, -3], [28, 4, 37.5, 3], [38.5, 5.4, 39, -2], [54, 8.8, 39, 6],
      [67, 2.9, 38, -7], [75.5, 4.4, 38, 0], [84.5, 3.4, 36, -12], [96, 6.8, 34, 3], [108, 3.9, 28, -4], [117.5, 4.4, 22, 1]
    ].map(([cy, h, r, off], i) => {
      // Stagger the leaves in depth too. Keep the mask shallow enough
      // that the gaps can be seen from the side.
      const shift = [3, -6, 5, -2, 8, -6, 2, -10, 5, -3, 1][i];
      const stretch = 2 + (i % 3) * 0.25, y0 = cy - 63;
      const wide = y => r - (y0 < -30 ? 0.8 * max(0, h - (y - y0)) : y0 > 30 ? 0.45 * max(0, h + (y - y0)) : 0);
      const own = p => [p[0] - off, p[1], (p[2] - shift) * stretch];
      return [p => {
        const q = own(p), w = wide(clamp(q[1], y0 - h, y0 + h)), flat = hypot(q[0], q[2]) - w;
        const v = abs(q[1] - y0) - h;
        return (hypot(max(flat, 0), max(v, 0)) + min(max(flat, v), 0)) / stretch;
      }, p => {
        const q = own(p), y = q[1], u = Math.atan2(q[0], q[2]) * 36;
        if (abs(y - y0) > h - 0.35) return y < y0 ? -0.2 : 1;  // the cut faces
        if (y > y0 + h - 1.6 || y < y0 - h + 1.4) return INK;
        const back = abs(u) > 62;
        if (i < 3) return sin(u * (0.85 - 0.1 * i)) > 0.45 ? INK : -0.1;
        if (i === 10) return sin(u * 1.1) > 0.3 ? INK : -0.2;
        if (back) {
          const vein = abs(u) + (y - y0) * (i % 2 ? 1 : -1);
          return sin(vein * .32 + i) > .58 ? INK : -.12;
        }
        if (i === 3) return abs(hypot(abs(u) - 19, (y + 17) * 1.5) - 11) < 3.6 && y < -17 ? INK : -0.05;
        if (i === 4) {
          const e = u + 20.5, w = u - 21, v = y + 9.5;
          if (hypot(e + 0.5, v + 1) < 1.2) return PAPER;
          if (hypot(e, v) < 5.8) return INK;
          if (hypot(e * 0.85, v) < 8.2) return PAPER;
          if (hypot(e * 0.85, v) < 9.8) return INK;
          if (abs(u) < 5 && u > -4) return INK;
          const arc = hypot(w * 0.75, v + 6) - 9.5;
          if (abs(arc) < 1.1 && v > -4) return INK;
          if (arc > 0 && arc < 4 && v > 0 && sin(w * 0.8) > 0.6) return INK;
          return u > 2 ? -0.35 : -0.1;
        }
        if (i > 4 && i < 8 && u > -3 && u < (i === 6 ? 7 : 4)) return INK;
        if (i === 8) {
          const m = hypot(u * 0.6, (y - 34) * 1.9);
          if (m < 8.5) return y > 33.2 && abs(u) < 10 && y < 36 ? (sin(u * 1.4) > 0.8 ? INK : PAPER) : INK;
        }
        return i > 7 ? -0.2 : 0;
      }];
    })
  }
};
