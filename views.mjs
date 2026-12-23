// Cuts the turning creatures. Each is one solid, described below, and every view of it is
// a slice of that same solid under the same lamp, so nothing can drift between two views.
//   node views.mjs [id …]      by hand; no packages. Writes game/web/views/<id>.png:
// one bit a pixel, the views stacked from the resting pose round, a whole revolution.
import { deflateSync } from 'node:zlib';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const VIEWS = 48;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

// ---- Shapes. x runs from nose to tail, y down, z towards you in the resting pose. ----
const { abs, cos, hypot, max, min, sin, sqrt, PI } = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const blend = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k / 4; };

const ball = (p, c, r) => {
  const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2];
  const k = hypot(x, y, z);
  return k === 0 ? -min(...r) : k * (k - 1) / hypot(x / r[0], y / r[1], z / r[2]);
};
const block = (p, c, h, r) => {
  const x = abs(p[0] - c[0]) - h[0] + r, y = abs(p[1] - c[1]) - h[1] + r, z = abs(p[2] - c[2]) - h[2] + r;
  return hypot(max(x, 0), max(y, 0), max(z, 0)) + min(max(x, y, z), 0) - r;
};
// A limb from a to b, as thick as ra at one end and rb at the other
const limb = (p, a, b, ra, rb) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy + (p[2] - a[2]) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
  return hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t, p[2] - a[2] - dz * t) - ra - (rb - ra) * t;
};
// A flat outline in x and y
const outline = (x, y, v) => {
  let d = Infinity, s = 1;
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
    const ex = v[j][0] - v[i][0], ey = v[j][1] - v[i][1], wx = x - v[i][0], wy = y - v[i][1];
    const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1);
    d = min(d, hypot(wx - ex * t, wy - ey * t));
    if ((y >= v[i][1]) !== (y >= v[j][1]) && (ex * wy > ey * wx) === (ey > 0)) s = -s;
  }
  return s * d;
};
const slab = (flat, z, half) => max(flat, abs(z) - half);

// ---- The creatures ----
// A part is [distance, paint]. Paint takes the point and returns the darkness it is born
// with, 0 to 1, added to the shade; INK and PAPER are drawn marks no lamp can change.
const INK = 9, PAPER = -9;

// The pen. A line is as wide as the drawing has it: one pixel, two, or, where the drawing
// is ruled in thin leaves, two at the sides and one between them
const FINE = [[1, 0], [-1, 0], [0, 1], [0, -1]], RULED = [...FINE, [2, 0], [-2, 0]];
const BROAD = [...RULED, [1, 1], [-1, 1], [1, -1], [-1, -1], [0, 2], [0, -2]];

const EYE = [
  '....#####',
  '#####.#..',
  '##.##..#.',
  '.####..#.',
  '.####.#..',
  '...###...'
];
const SAIL = [[-7, -8], [-5, -17], [1, -23], [7, -26], [5, -20], [12, -23], [10, -16], [17, -18], [14, -11],
  [21, -11], [17, -6], [21, -4], [15, 2], [6, -4]];

// The line of the drawing itself, traced and kept as waves: a mean, then a cosine and a
// sine for each turn of t. The three crossings fall where the depth is greatest.
const wind = (c, t) => { let v = c[0]; for (let k = 1; 2 * k < c.length; k++) v += c[2 * k - 1] * cos(k * t) + c[2 * k] * sin(k * t); return v; };
export const knot = {
  radius: 9.4, bands: 4,
  x: [-0.7, 5.5, -9.1, 29.5, -17.4, 0, 0.1, 1, 0.5, -5, -8.9, -0.6, 0.3],
  y: [4.3, 10.9, 5.8, -13.4, -23.3, 1.6, -2.7, 0.7, -5.6, -8.3, 5.3, -1.1, 0.7],
  spine: t => [wind(knot.x, t), wind(knot.y, t), -12.5 * cos(3 * t)]
};

export const MODELS = {
  'mola-strata': {
    size: 64, at: [30, 31], tilt: 13, rest: 12, looks: 3, pen: FINE,
    // She rests twelve degrees off profile. Let the two end views be
    // square to the eye without changing the drawing she leaves from.
    sample: (a, rest) => a - rest * PI / 180 * sin(a) ** 2,
    parts: [
      // The body: a sunfish, blunt in front, dark towards the tail
      [p => blend(ball(p, [-1, 0, 0], [17, 12, 12]), ball(p, [-12, 2, 0], [7.5, 5, 8]), 6), p => {
        const side = abs(p[2]);
        // The eyes sit on the turn of the face, and look half ahead
        const u = 0.72 * (p[0] + 14.6 + side - 5.8), v = p[1] + 4;
        const mark = EYE[Math.floor(v + 3)]?.[Math.floor(u + 4)];
        if (mark === '#') return INK;
        if (mark === '.') return PAPER;
        if (p[0] < -10 && abs(p[1] - 1.8 + 0.035 * side * side) < 0.6 && side < 5.5) return INK;
        if (abs(hypot(p[0] + 7, p[1]) - 9) < 0.6 && p[0] > -1) return INK;
        return 0.6 * smooth(1, 12, p[0]) - 0.22;
      }],
      // The basalt keel, in two slabs
      [p => min(block(p, [-3, 17.5, 0], [8, 4.6, 8], 1), block(p, [11.3, 16.5, 0], [5.3, 5.6, 9], 1.5)), p => {
        if (abs(p[0] - 5.4) < 0.7) return PAPER;
        if (p[1] > 13.6 && p[1] < 14.8 && p[0] < 5) return PAPER;
        const h = sin(Math.floor(p[0] / 2) * 12.9 + Math.floor(p[1] / 2) * 78.2 + Math.floor(p[2] / 2) * 37.7) * 43758.5;
        return h - Math.floor(h) > 0.95 ? PAPER : 0.72;
      }],
      // The sail, ruffled along its battens so that it is never only a line
      [p => {
        const a = Math.atan2(p[1] - 4, p[0] + 2), up = hypot(p[0] + 2, p[1] - 4);
        return slab(outline(p[0], p[1], SAIL), p[2] - 0.16 * up * sin(a * 7), 1.3) * 0.7;
      }, p => abs(sin(Math.atan2(p[1] - 4, p[0] + 2) * 7)) < 0.16 ? INK : 0.3],
      // Chanterelle brow-horns
      [p => {
        const q = [p[0], p[1], abs(p[2])];
        return min(limb(q, [-5, -9, 5], [-7, -16, 7.5], 1.5, 1.8), limb(q, [-7, -16, 7.5], [-13, -17, 9.5], 1.8, 3.4),
          limb(q, [-13, -17, 9.5], [-18, -13, 10.5], 3.4, 1.7));
      }, () => 0.08],
      // The fins at its sides
      [p => {
        const q = [p[0] - 7, p[1] - 1, abs(p[2]) - 14.5], k = 0.72;
        const out = q[0] * k + q[2] * k, off = q[2] * k - q[0] * k;
        return slab(outline(out, q[1], [[-6, 1], [0, -3.5], [6, -5], [4, -1], [7, 1], [3.5, 2], [4, 5], [-2, 3.5]]), off, 1);
      }, () => 0.2]
    ]
  },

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

  // Leaves of mica that were one face, and are again when it comes round
  'persona-mica': {
    size: 128, at: [65, 63], tilt: 3, pen: RULED,
    parts: a => [[9, 4, 27, 1], [18.5, 4.5, 35, -3], [28, 4, 37.5, 3], [38.5, 5.4, 39, -2], [54, 8.8, 39, 6],
      [67, 2.9, 38, -7], [75.5, 4.4, 38, 0], [84.5, 3.4, 36, -12], [96, 6.8, 34, 3], [108, 3.9, 28, -4], [117.5, 4.4, 22, 1]
    ].map(([cy, h, r, off], i) => {
      const slip = 0.6 * (sin(a + i * 1.1) - sin(i * 1.1)), cs = cos(slip), sn = sin(slip), y0 = cy - 63;
      const wide = y => r - (y0 < -30 ? 0.8 * max(0, h - (y - y0)) : y0 > 30 ? 0.45 * max(0, h + (y - y0)) : 0);
      const own = p => { const x = p[0] - off; return [x * cs + p[2] * sn, p[1], p[2] * cs - x * sn]; };
      return [p => {
        const q = own(p), w = wide(clamp(q[1], y0 - h, y0 + h)), flat = hypot(q[0], q[2] * 1.12) - w;
        const v = abs(q[1] - y0) - h;
        return (hypot(max(flat, 0), max(v, 0)) + min(max(flat, v), 0)) * 0.85;
      }, p => {
        const q = own(p), y = q[1], u = Math.atan2(q[0], q[2]) * 36;
        if (abs(y - y0) > h - 0.35) return y < y0 ? -0.2 : 1;  // the cut faces
        if (y > y0 + h - 1.6 || y < y0 - h + 1.4) return INK;
        const back = abs(u) > 62;
        if (i < 3) return sin(u * (0.85 - 0.1 * i)) > 0.45 ? INK : -0.1;
        if (i === 10) return sin(u * 1.1) > 0.3 ? INK : -0.2;
        if (back) return sin(u * 0.85) > 0.6 ? INK : i > 7 ? -0.15 : 0.05;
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

// ---- The one lamp, the one lens ----
const LAMP = (v => v.map(n => n / hypot(...v)))([-0.6, -0.7, 0.42]);

export function cut(model, view) {
  const n = model.size, K = model.looks || 2; // two by two looks a pixel, three by three for the small one
  const phase = view / VIEWS * 2 * PI;
  const angle = model.sample ? model.sample(phase, model.rest) : phase;
  const degrees = model.sample ? angle * 180 / PI : view / VIEWS * 360;
  const a = -(degrees + (model.rest || 0)) * PI / 180, ca = cos(a), sa = sin(a);
  const parts = typeof model.parts === 'function' ? model.parts(angle) : model.parts;
  const ct = cos(model.tilt * PI / 180), st = sin(model.tilt * PI / 180);
  // From the picture into the creature
  const turn = (x, y, z) => { const y1 = y * ct - z * st, z1 = z * ct + y * st; return [x * ca + z1 * sa, y1, z1 * ca - x * sa]; };
  const lamp = turn(...LAMP), ahead = turn(0, 0, -1);
  const field = p => { let d = Infinity; for (const [f] of parts) d = min(d, f(p)); return d; };
  const part = new Int8Array(n * n).fill(-1), depth = new Float64Array(n * n).fill(1e3), tone = new Float64Array(n * n);
  const far = n * 0.75;
  function look(px, py) {
    const o = turn(px - model.at[0], py - model.at[1], far);
    for (let t = 0, i = 0; t < 2 * far && i < 160; i++) {
      const p = [o[0] + ahead[0] * t, o[1] + ahead[1] * t, o[2] + ahead[2] * t];
      const d = field(p);
      if (d < 0.02) {
        const e = 0.05, dx = field([p[0] + e, p[1], p[2]]) - d, dy = field([p[0], p[1] + e, p[2]]) - d, dz = field([p[0], p[1], p[2] + e]) - d;
        const k = hypot(dx, dy, dz) || 1;
        let which = 0, best = Infinity;
        parts.forEach(([f], i) => { const v = f(p); if (v < best) { best = v; which = i; } });
        const lit = (dx * lamp[0] + dy * lamp[1] + dz * lamp[2]) / k;
        const paint = parts[which][1](p);
        return [which, t, paint === INK ? 1 : paint === PAPER ? 0 : clamp(0.55 - 0.9 * lit + paint, 0, 1), abs(paint) === 9];
      }
      t += max(d * 0.8, 0.02);
    }
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, mid = look(x + 0.5, y + 0.5);
    if (!mid) continue;
    part[i] = mid[0]; depth[i] = mid[1];
    if (mid[3]) { tone[i] = mid[2]; continue; } // a mark is a mark
    let sum = 0, seen = 0;
    for (let v = 0; v < K; v++) for (let u = 0; u < K; u++) {
      const s = look(x + (u + 0.5) / K, y + (v + 0.5) / K);
      if (s && s[0] === mid[0] && !s[3]) { sum += s[2]; seen++; }
    }
    tone[i] = seen ? sum / seen : mid[2];
  }
  const ink = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    if (part[i] < 0) continue;
    // An edge is drawn once: on the last pixel of a thing, or where it passes behind another.
    // Only a break in the depth is an edge; a face that leans steadily away is not
    let edge = false;
    for (const [u, v] of model.pen || BROAD) {
      const j = (y + v) * n + x + u, k = (y - v) * n + x - u;
      if (x + u < 0 || y + v < 0 || x + u >= n || y + v >= n || part[j] < 0) edge = true;
      else if (depth[i] - depth[j] > 2.5 && (part[k] < 0 || depth[i] - depth[j] - abs(depth[k] - depth[i]) > 2.5)) edge = true;
    }
    // Five tones, each a clean weave of the same screen
    const level = 4 * Math.round(tone[i] * 4);
    ink[i] = edge || BAYER[(y & 3) * 4 + (x & 3)] < level ? 1 : 0;
  }
  return ink;
}

// ---- The seam ----
// How much of the outline a creature rests in is still its outline when it leaves its
// drawing: 1 is all of it. Lines a pixel or two apart count as closed.
export function drawing(id) {
  const svg = readFileSync(new URL(id === 'mola-strata' ? 'avatar.svg' : `creature-${id}.svg`, import.meta.url), 'utf8');
  const n = +svg.match(/viewBox="0 0 (\d+)/)[1], ink = new Uint8Array(n * n);
  for (const box of [...svg.matchAll(/M(\d+) (\d+)h(\d+)v(\d+)h-\3z/g), ...svg.matchAll(/<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"/g)]) {
    const [x, y, w, h] = box.slice(1, 5).map(Number);
    for (let j = y; j < y + h; j++) ink.fill(1, j * n + x, j * n + x + w);
  }
  return ink;
}
function filled(ink) {
  const n = sqrt(ink.length), m = n + 8, near = [];
  for (let v = -2; v <= 2; v++) for (let u = abs(v) - 2; u <= 2 - abs(v); u++) near.push(v * m + u);
  const closed = new Uint8Array(m * m), paper = new Uint8Array(m * m), body = new Uint8Array(m * m).fill(1);
  ink.forEach((on, i) => { if (on) for (const k of near) closed[(Math.floor(i / n) + 4) * m + i % n + 4 + k] = 1; });
  for (const queue = [0]; queue.length;) {
    const i = queue.pop();
    if (i < 0 || i >= m * m || paper[i] || closed[i]) continue;
    paper[i] = 1;
    for (const k of near) if (body[i + k]) body[i + k] = 0;
    queue.push(i - m, i + m);
    if (i % m) queue.push(i - 1);
    if (i % m < m - 1) queue.push(i + 1);
  }
  return body;
}
export function agreement(id, view = cut(MODELS[id], 0)) {
  const a = filled(drawing(id)), b = filled(view);
  let both = 0, either = 0;
  a.forEach((on, i) => { both += on & b[i]; either += on | b[i]; });
  return both / either;
}

// ---- A one-bit PNG ----
const CRC = Array.from({ length: 256 }, (_, c) => { for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
  let c = 0xffffffff;
  for (const b of body) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE((c ^ 0xffffffff) >>> 0, body.length + 4);
  return out;
}
function png(cuts, n) {
  const row = n / 8 + 1, raw = Buffer.alloc(row * n * cuts.length);
  cuts.forEach((ink, f) => ink.forEach((on, i) => {
    if (!on) raw[(f * n + Math.floor(i / n)) * row + 1 + ((i % n) >> 3)] |= 128 >> (i & 7);
  }));
  const head = Buffer.alloc(13);
  head.writeUInt32BE(n, 0); head.writeUInt32BE(n * cuts.length, 4); head[8] = 1;
  return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', head),
    chunk('IDAT', deflateSync(raw, { level: 9, memLevel: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

if (import.meta.main ?? process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = new URL('game/web/views/', import.meta.url);
  mkdirSync(out, { recursive: true });
  for (const id of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(MODELS)) {
    const model = MODELS[id];
    const cuts = Array.from({ length: VIEWS }, (_, v) => cut(model, v)), file = png(cuts, model.size);
    writeFileSync(new URL(id + '.png', out), file);
    console.log(id, file.length, 'bytes,', Math.round(agreement(id, cuts[0]) * 100) + '% of its outline kept');
  }
}
