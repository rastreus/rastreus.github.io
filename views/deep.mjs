import { clamp, smooth, blend, ball, block, limb, INK, PAPER, FINE, BROAD } from './shapes.mjs';
import { drawn, worn, within, chain, along, blade, line, facets, toss } from './build.mjs';
const { abs, atan2, cos, floor, hypot, max, min, sin, sqrt, PI } = Math;

export const deep = {};

// Broken coal, with everything the mole has held out in front of it
{
  const model = { at: [64, 66], tilt: 9, pen: FINE, calm: 2 };
  const lids = worn('talpa-anthracite', [[39, 31, 53, 38], [76, 31, 91, 38]], model);
  const heap = p => blend(ball(p, [64, 54, 0], [37, 47, 32]), ball(p, [64, 102, 0], [46, 24, 38]), 14);
  // The pale faces are where they are drawn; the rest of the heap is broken by chance
  const seeds = [[50, 17, 22, .3], [66, 13, 18, 0], [38, 26, 18, .05], [35, 35, 22, .05], [83, 21, 20, .5], [35, 53, 26, .5],
    [54, 105, 38, .02], [67, 97, 38, .3], [88, 58, 30, .5], [80, 80, 36, .55], [64, 30, 30, 9], [47, 42, 34, 9], [84, 40, 30, 9], [40, 74, 34, 9],
    [60, 80, 36, 9], [38, 98, 36, 9], [88, 100, 36, 9], [64, 60, 34, 9], [46, 33, 31, 9]];
  for (let i = 0; i < 30; i++) {
    const v = 1 - 1.75 * (i + .5) / 30, a = PI + (i * 2.399 % PI), r = sqrt(max(0, 1 - v * v));
    seeds.push([64 + 40 * r * cos(a), 62 - 52 * v, 36 * r * sin(a), toss(i, 5) < .42 ? 9 : [-.2, .3, .3][i % 3]]);
  }
  const facet = facets(seeds);
  const rays = Array.from({ length: 18 }, (_, i) => {
    const a = (i + .5) / 18 * 2 * PI, long = 18 + 2.5 * sin(i * 2.7), near = i % 2 ? 2.2 : 0;
    return [[64.5 + 4 * cos(a), 59 + 4 * sin(a), 40], [64.5 + .62 * long * cos(a), 58.5 + .62 * long * sin(a), 42 + near], [64.5 + long * cos(a), 58.5 + long * sin(a), 38 + near]];
  });
  const rocks = [[4, 119, 14, 4], [15, 114, 22, 7.5], [32, 117.5, 33, 8], [49.5, 118, 39, 6.4], [67.5, 118, 41, 7.2], [88, 117, 36, 8], [106, 114.5, 24, 8.4], [120, 119, 12, 5]]
    .map(([x, y, z, r]) => [x, 66 + (y - 66 - z * sin(9 * PI / 180)) / cos(9 * PI / 180), z, r])
    .concat(Array.from({ length: 6 }, (_, i) => { const a = -.1 - (i + .5) / 6 * (PI - .2); return [64 + 52 * cos(a), 113, 36 * sin(a), 6 + 3.5 * toss(i, 3)]; }));
  const side = p => [abs(p[0] - 64.3), p[1], p[2]];
  deep['talpa-anthracite'] = drawn(model, [
    [p => max(heap(p), p[1] - 116), p => {
      if (p[2] > 0) { const lid = lids(p); if (lid) return lid; }
      const [which, gap] = facet(p), tone = seeds[which][3];
      return tone === 9 || gap < 1.2 && p[2] > 0 ? INK : tone;
    }],
    [within([64.5, 59, 38], 24, p => {
      let d = ball(p, [64.5, 59, 42], [5.4, 5.4, 4.5]);
      for (const [a, b, c] of rays) d = min(d, limb(p, a, b, 1.6, 2.4), limb(p, b, c, 2.4, 2.1));
      return d;
    }), p => {
      const u = p[0] - 64.5, v = p[1] - 59, r = hypot(u, v);
      if (r < 5.5) return abs(abs(u - .3) - 2) < .9 && abs(v - .5) < 1.2 && p[2] > 42 ? INK : PAPER;
      const k = atan2(v + .5, u) / (2 * PI) * 18;
      return abs(k - Math.round(k)) * r * .349 < .42 ? INK : PAPER;
    }],
    [within([64, 78, 14], 76, p => {
      const q = side(p);
      return min(blend(ball(q, [45, 80, 24], [13.5, 13, 8]), limb(q, [40, 88, 22], [30, 90, 8], 6, 9), 5),
        limb(q, [42, 72, 25], [47.5, 49.5, 28], 4.2, 1.6), limb(q, [47, 73, 25], [57.5, 54, 27], 4.4, 1.8), limb(q, [50, 76, 25], [59.5, 65, 27], 4.2, 2.2),
        limb(q, [50, 79, 25], [60.5, 75.5, 26], 4, 2.6), limb(q, [38, 74, 25], [36.5, 53, 28], 3.6, 1.6));
    }), p => {
      const q = side(p);
      return q[0] < 34 || p[2] < 14 ? INK : -.3;
    }],
    [p => {
      let d = Infinity;
      for (const [x, y, z, r] of rocks) d = min(d, ball(p, [x, y, z], [r * 1.12, r * .85, r]));
      return d;
    }, p => {
      let best = Infinity, rock;
      for (const r of rocks) { const d = hypot(p[0] - r[0], p[1] - r[1], p[2] - r[2]) - r[3]; if (d < best) { best = d; rock = r; } }
      return p[1] - rock[1] + .3 * (p[0] - rock[0]) < -.3 * rock[3] ? -.1 : INK;
    }]
  ]);
}

// A whale bedded like the floor it lies on. Its one eye is on the side it is drawn from;
// what the far side has is an older sea
{
  const model = { at: [62, 62], tilt: 6, pen: FINE, calm: 1 };
  const marks = worn('cetus-marl', [[15, 51, 36, 68], [47, 50, 60, 62], [62, 52, 79, 59]], model);
  const top = line([[4, 50], [6, 45], [10, 40], [15, 36.5], [20, 34], [30, 31.5], [40, 30.2], [55, 30.3], [65, 32], [75, 36], [85, 41], [95, 46], [104, 50], [112, 52]]);
  const low = line([[4, 74], [6, 80], [10, 84.5], [15, 88.5], [22, 91.5], [32, 93.3], [44, 93.4], [52, 91.5], [60, 88], [70, 83.3], [80, 77.5], [90, 71], [98, 65.5], [106, 60], [112, 57]]);
  const at = x => { const a = top(x), b = low(x); return [(a + b) / 2, (b - a) / 2]; };
  const lilies = [[52, 30, 3, 51, 15.5], [58.5, 31, -9, 58.5, 20.5], [80.5, 39, 2, 80, 24.5]];
  deep['cetus-marl'] = drawn(model, [
    [p => {
      const [y, r] = at(p[0]), d = (hypot(p[1] - y, p[2] / .86) - r) * .8;
      return max(d, 4 - p[0], p[0] - 111);
    }, p => {
      if (p[2] > 0) { const mark = marks(p); if (mark) return mark; }
      const [y, r] = at(p[0]), v = (p[1] - y) / r, x = p[0];
      const wave = .06 * sin(x * .13) + .04 * sin(x * .31 + 1);
      if (v < -.62 + wave) return abs((x + 9 * v + 60) % 14 - 7) < .9 && v > -.86 && x > 20 && x < 74 ? PAPER : INK;
      if (v < -.52 + wave) return PAPER;
      if (v < -.36 + wave) return .5;
      if (v < -.16 + wave * 1.6) return .24;
      // The mouth, and under it the pleats of the throat
      const lip = 77 - .012 * (x - 24) ** 2 - max(0, x - 34) * .55;
      if (x < 45 && abs(p[1] - lip) < 1.2) return INK;
      if (x < 40 && abs(p[1] - (66.5 + .14 * x + (x > 30 ? (x - 30) * .1 : 0))) < .9) return INK;
      if (p[2] < 0) {
        // An ammonite as large as the eye, and the ribs of something longer
        const u = 61 - x, w = p[1] - 56, d = hypot(u, w), t = atan2(w, u) / (2 * PI);
        if (d < 13) { const s = d / 3.6 - t; return d > 11.6 || abs(s - Math.round(s)) < .17 || (d > 7 && abs((t * 14 + 14) % 1 - .5) < .1) ? INK : PAPER; }
        if (x > 74 && x < 98 && abs(w + .15 * (x - 86) + 2) < 4.6 - .14 * (x - 74)) return abs(w + .15 * (x - 86) + 2) < .7 || (x + abs(w)) % 4 < 1.1 ? INK : PAPER;
      }
      const belly = x < 45 ? p[1] > lip + 1 : p[1] > 71 - .11 * (x - 45);
      if (!belly) return -.2;
      const pleat = x < 48 ? p[1] + .012 * (x - 20) ** 2 : p[1] + .32 * x;
      return (pleat + 60) % 3.7 < .95 ? INK : -.22;
    }],
    // One near fin and one far, held low
    [within([64, 88, 0], 44, p => {
      const q = [p[0], p[1], abs(p[2])];
      return min(blade([53, 75, 18], [66, 93, 29], [.62, -.35, .7], t => 6.5 + 1.8 * sin(t * PI), 1.8)(q), blade([66, 93, 29], [77, 104, 33], [.62, -.35, .7], t => 6.6 - 4 * t * t, 1.6)(q));
    }), () => .42],
    [within([110, 40, 0], 34, p => min(
      chain([[109, 55, 0, 3.6], [113, 48, 0, 4.4], [112, 37, -4, 4.6], [105, 28, -13, 4.8], [97, 25.5, -20, 2.4]])(p),
      chain([[110, 55.5, 0, 4], [116.5, 49, 4, 4.6], [120.5, 41, 11, 4.4], [122.5, 34, 18, 2.6]])(p))), () => .26],
    [p => {
      let d = Infinity;
      for (const [x, y, z, u, v] of lilies) {
        d = min(d, limb(p, [x, y, z], [u, v, z], .75, .75));
        if (hypot(p[0] - u, p[1] - v) < 12) for (let k = 0; k < 6; k++) {
          const a = k / 6 * 2 * PI + .5;
          d = min(d, limb(p, [u, v, z], [u + 4.2 * cos(a), v - 1.8, z + 4.2 * sin(a)], .7, .6), limb(p, [u + 4.2 * cos(a), v - 1.8, z + 4.2 * sin(a)], [u + 4.8 * cos(a), v - 4, z + 4.8 * sin(a)], .6, .6));
        }
      }
      return d;
    }, () => INK]
  ]);
}

// A cave no thicker than a book, cut in relief on both faces. Its two beings are asleep and
// awake on one, and from behind they are only what the water has laid down
{
  const model = { at: [64.5, 64], tilt: 4, pen: FINE, calm: 1 }, T = 13, FLOOR = 4;
  const face = worn('stilla-calcite', [[55, 30, 64, 36], [68, 30, 77, 36], [61, 40, 70, 44], [52, 89, 63, 99], [68, 89, 79, 99], [62, 99, 69, 102], [66, 60, 69, 65]], model);
  const left = line([[2, 24], [6, 21], [12, 19.5], [22, 18], [36, 19.5], [50, 20.5], [62, 18.5], [72, 17], [84, 18.5], [95, 19.8], [108, 18.5], [120, 20], [126, 26]]);
  const right = line([[2, 99], [6, 104], [12, 108], [30, 110], [48, 108], [62, 109.5], [72, 112], [84, 111], [96, 109], [112, 112], [120, 110], [126, 98]]);
  const wall = (p, d) => max(left(p[1]) + d - p[0], p[0] - right(p[1]) + d, 3.5 + d - p[1], p[1] - 124 + d);
  const hands = [[[56, 18, 5, 3.6], [47, 25, 8, 3.6], [42.5, 35, 9, 3.4], [44, 46, 9, 3.2], [51, 54, 9, 2.6], [58, 57, 8, 1.8]],
    [[75, 18, 5, 3.6], [84, 25, 8, 3.6], [89, 35, 9, 3.4], [87.5, 45, 9, 3.2], [80, 54, 9, 2.6], [72.5, 57, 8, 1.8]],
    [[50, 101, 6, 3.8], [41, 95, 9, 3.6], [38, 85, 10, 3.6], [43, 75, 10, 3.4], [51, 69, 9, 2.8], [58, 66, 8, 1.8]],
    [[82, 101, 6, 3.8], [90, 95, 9, 3.6], [93.5, 85, 10, 3.6], [88, 75, 10, 3.4], [80, 69, 9, 2.8], [73, 66, 8, 1.8]]].map(chain);
  const spikes = [[27, 4, 27, 25, 3.8], [37, 4, 37, 16, 2.6], [93, 4, 93, 20, 3], [103, 4, 103, 33, 3.6], [28.5, 124, 29, 102, 4.6], [99, 124, 99.5, 96, 4.8]];
  const back = f => p => f([p[0], p[1], abs(p[2])]);
  const above = line([[3, 31], [8, 26], [14, 17], [19, 11], [23, 8]]), below = line([[102, 17], [108, 22], [114, 28], [120, 34], [126, 38]]);
  deep['stilla-calcite'] = drawn(model, [
    [p => {
      const side = wall(p, 0), hollow = max(wall(p, 5), FLOOR - abs(p[2]));
      return max(side * .9, abs(p[2]) - T, -hollow);
    }, p => {
      const deepest = wall(p, 5), side = wall(p, 0);
      if (side > -.6 && abs(p[2]) < T - .4) return sin(p[1] * .8 + .9 * sin(p[0] * .1 + p[2] * .2)) > .72 ? INK : -.05;
      if (deepest > -.6 && abs(p[2]) < T - .4) return .1;
      const u = floor(p[0]), v = floor(p[1]);
      return toss(u, v) > .9985 && abs(p[2]) < FLOOR + .5 ? PAPER : INK;
    }],
    // The one that hangs, with its hair of dripstone, and the one that has risen
    [back(p => min(max(hypot(p[0] - 65.5, max(0, p[2] - 2) * 1.6) - above(p[1]), p[1] - 23, 4 - p[1]) * .7,
      blend(ball(p, [65, 29, 6], [12.6, 12, 11]), limb(p, [65, 34, 7], [65.5, 46, 7], 8.5, 3), 5))), p => {
      if (p[2] > 0) { const mark = face(p); if (mark) return mark; }
      if (p[1] < 23 || p[2] < 0) return (p[1] + 60 - .012 * (p[0] - 65) ** 2 * (p[1] < 23 ? -1 : 1)) % 4.8 < 1 ? INK : -.2;
      return -.16;
    }],
    [back(p => min(max(hypot(p[0] - 65.5, max(0, p[2] - 2) * 2) - below(p[1]), 102 - p[1], p[1] - 122) * .7, ball(p, [65, 95, 6], [15.5, 17, 12]))), p => {
      if (p[2] > 0) { const mark = face(p); if (mark) return mark; }
      if (p[1] > 103 || p[2] < 0) return (p[1] + 60 - .006 * (p[0] - 65) ** 2) % 4.8 < 1 ? INK : -.2;
      return -.16;
    }],
    [back(p => { let d = Infinity; for (const f of hands) d = min(d, f(p)); return d; }), () => 0],
    [back(within([65.5, 62, 7], 9, p => min(ball(p, [65.5, 63.5, 7], [4.2, 4.6, 4.2]), limb(p, [65.5, 62, 7], [65.5, 56, 7], 3, .8)))), p => (p[2] > 0 && face(p)) || PAPER],
    [back(p => { let d = Infinity; for (const [x, y, u, v, r] of spikes) d = min(d, limb(p, [x, y, 6], [u, v, 6], r, .9)); return max(d, wall(p, 1.5)); }), () => .06]
  ]);
}

// A pavement that walks. Seen from above at rest; what it stands on is behind it
{
  const model = { at: [64, 66], tilt: 0, pen: BROAD, calm: 1 };
  const eyes = worn('oniscus-basalt', [[46, 19, 60, 31], [69, 19, 82, 31]], model);
  const wide = line([[30, 21], [34, 24], [40, 27], [50, 29.4], [62, 29.8], [74, 29.6], [84, 28], [92, 25.5], [98, 21.5], [103, 15], [106, 8]]);
  const cell = p => {
    let a = Infinity, b = Infinity, id = 0;
    const row = Math.round((p[1] - 45) / 10.7);
    for (let j = row - 1; j <= row + 1; j++) for (let k = -4; k <= 4; k++) {
      const u = 64 + 12 * k + (j % 2 ? 6 : 0), v = 45 + 10.7 * j, d = hypot(p[0] - u, (p[1] - v) * 1.05);
      if (d < a) { b = a; a = d; id = j * 16 + k + 4; } else if (d < b) b = d;
    }
    return [id, b - a];
  };
  // Read off the drawing: the pale columns, the dark one, and the rest between
  const tone = id => ({ 3: -.4, 4: -.4, 5: -.4, 19: 0, 20: 0, 36: 0, 51: -.4, 52: -.4, 67: 0, 68: .6, 69: 0 })[id] ?? .22;
  const legs = [[[38, 38], [32, 31], [28, 27.5]], [[37, 48], [32, 42.5], [26, 47]], [[36, 60], [31, 56], [25, 65]], [[36, 74], [31, 69], [25, 80]],
    [[37, 87], [32, 84], [28, 95]], [[41, 96], [35, 95], [32, 109]]];
  const reach = legs.map((leg, i) => chain(leg.map(([x, y], k) => [x, y, -[4, 5, 15 + 1.5 * (i % 2)][k], [2.8, 2.5, .8][k]])));
  const side = p => [64 - abs(p[0] - 64), p[1], p[2]];
  const feelers = min2([[55, 14, 6, 2.2], [48, 8.6, 9, 2.1], [40, 7.6, 13, 1.7], [32, 10.5, 17, 1.4], [27.5, 18, 19, 1.3], [25, 28, 19, 1.2], [24.4, 38, 17, 1.1]],
    [[58.5, 14, 7, .8], [56.6, 10, 10, .7], [57.2, 6, 12, .7], [59, 3.6, 13, .7]]);
  function min2(a, b) { const f = chain(a), g = chain(b); return p => min(f(p), g(p)); }
  deep['oniscus-basalt'] = drawn(model, [
    [p => {
      const w = wide(p[1]), u = (p[0] - 64) / w, up = sqrt(max(0, 1 - u * u));
      const end = sqrt(clamp(min(p[1] - 26, 107 - p[1]) / 24, 0, 1));
      const front = 6 + 15 * up * end + (p[2] > 4 && cell(p)[1] > 1.5 ? 1.8 * toss(cell(p)[0], 7) : 0);
      return max(abs(p[0] - 64) - w, 31 - p[1], p[1] - 106, p[2] - front, -5 - 5 * up * end - p[2]) * .6;
    }, p => {
      if (p[2] > 1) { const [id, gap] = cell(p); return gap < 1.7 ? INK : tone(id); }
      if (p[2] > -4) return .45;
      // The belly: seven plates, hinged down the middle
      const v = (p[1] - 32 + .012 * (p[0] - 64) ** 2) % 10.4;
      return v < 1.5 || abs(p[0] - 64) < 1 && v < 6 ? INK : abs(p[0] - 64) > 20 ? .3 : -.25;
    }],
    [p => max(ball(p, [64, 26, 6], [20.6, 11.6, 11]), p[1] - 34), p => {
      if (p[2] > 0) { const eye = eyes(p); if (eye) return eye; }
      return p[1] > 32 && p[2] > 0 ? .3 : p[2] < 0 && abs(p[0] - 64) < 7 && abs((p[1] + 1) % 5 - 2) < .8 ? INK : -.25;
    }],
    [p => { const q = side(p); let d = Infinity; for (const leg of reach) d = min(d, leg(q)); return min(d, feelers(q)); }, () => INK],
    [p => { const q = side(p); return min(blade([50, 101, -2], [44, 117, 0], [.35, 0, 1], t => 3 + 3.4 * t, 1.4)(q), blade([59, 101, 0], [58, 113, 1], [0, 0, 1], t => 7 - 5 * t, 1.6)(q), blade([64, 101, 1], [64, 120, 2], [0, 0, 1], t => 6 - 4.6 * t, 1.8)(q)); },
      p => abs(p[0] - 64) > 12 ? .45 : abs(p[0] - 64) < 1 && p[1] > 107 ? INK : -.05]
  ]);
}

// One long spiral, hung in depth as well: the bell leads and the smallest bead is furthest off
{
  const model = { at: [60, 62], tilt: 8, pen: FINE, calm: 1 }, st = sin(8 * PI / 180), ct = cos(8 * PI / 180);
  const eye = worn('catena-opal', [[9, 53, 24, 66]], model);
  const beads = [[31, 26, 5], [41.5, 20.5, 5], [52.5, 17, 5], [64.5, 16, 5.2], [76, 17, 5], [87, 20.5, 5], [96, 26, 5], [104, 35, 5], [110, 44, 5], [113, 55, 4.6],
    [113, 66, 4.6], [109.5, 76, 4.8], [103.5, 86, 4.6], [95, 93, 4.5], [85.5, 99, 4.5], [74.5, 101.5, 4.6], [63.5, 100.5, 4.5], [53, 98, 4.4], [44, 93.5, 4.2], [36, 87, 4.2],
    [31, 78, 4], [29, 68, 3.6], [30, 58, 3.6], [33, 49, 3.7], [38.5, 41, 3.7], [47, 36, 3.7], [55, 32.5, 3.7], [64.5, 31, 3.8], [73.5, 33, 3.4], [81.5, 37, 3.4],
    [88.5, 42, 3.4], [93.5, 50, 3.5], [95.5, 58, 3.3], [94.5, 66.5, 3.3], [91, 74.5, 3.3], [85, 79.5, 3.1], [77.5, 83.5, 3.1], [70, 84.5, 3], [62, 84, 2.9], [55, 80, 2.9],
    [50, 75, 2.8], [47.5, 68, 2.6], [47, 61, 2.5], [51, 54, 2.4], [56, 50.5, 2.3], [62.5, 48.5, 2.2], [69, 50, 2.1], [74.5, 54, 2], [76.5, 60, 1.8], [74, 65, 1.7], [69, 67, 1.6]]
    .map(([x, y, r], i) => { const z = 27 - 1.12 * i; return [x, 62 + (y - 62 - z * st) / ct, z, r]; });
  const line3 = beads.map(([x, y, z]) => [x, y, z, .7]);
  // Loose threads under every other bead, each with its own drift
  const threads = beads.flatMap(([x, y, z, r], i) => i > 34 || i % 2 && i > 9 || [21, 22].includes(i) ? [] : [(() => {
    const long = i < 11 ? 11 : i < 21 ? 14 + 8 * toss(i, 2) : 9;
    return within([x, y + r + long / 2, z], long / 2 + 3, chain([0, 1, 2, 3, 4].map(k => [x + 1.5 * sin(k * 1.9 + i), y + r + 1 + long * k / 4, z + 1.5 * cos(k * 1.7 + i), .62])));
  })()]);
  const trail = [[5.5, 91], [11, 100], [17, 95], [23, 104], [8, 86], [20, 92]].map(([x, y], i) => chain([0, 1, 2, 3, 4, 5].map(k => [x + 1.9 * sin(k * 1.6 + i), 65 + (y - 65) * k / 5, 25 + (i < 4 ? 8 : -5) - (i % 2) * 6 + 1.6 * cos(k * 1.4 + i), 1.1 - .08 * k])));
  const nearest = p => { let best = Infinity, which = 0; for (let i = 0; i < beads.length; i++) { const b = beads[i], d = hypot(p[0] - b[0], p[1] - b[1], p[2] - b[2]) - b[3]; if (d < best) { best = d; which = i; } } return [best, which]; };
  deep['catena-opal'] = drawn(model, [
    [p => nearest(p)[0], p => {
      const [, i] = nearest(p), b = beads[i];
      // Opal: each fourth bead is dark, and the light goes through all of them to the far side
      const far = (p[0] - b[0]) * .6 + (p[1] - b[1]) * .7;
      return i > 40 ? INK : i % 4 === 3 ? (far > -.4 ? INK : PAPER) : -.4;
    }],
    [within([15.5, 57, 25], 18, p => max(ball(p, [15.5, 64, 25], [13, 22, 13]), p[1] - 64.5)), p => {
      if (p[2] > 25) { const mark = eye(p); if (mark) return mark; }
      return p[1] > 63.6 ? .4 : p[1] > 60.5 ? .3 : -.18;
    }],
    [p => { let d = Infinity; for (const t of threads) d = min(d, t(p)); return d; }, () => INK, true],
    [within([15, 80, 26], 30, p => { let d = Infinity; for (const t of trail) d = min(d, t(p)); return d; }), () => INK, true],
    [chain([[18, 41, 25, 1.4], [23, 33, 26, 1.4], [28, 27, 27, 1.2]]), () => INK]
  ]);
}

// Asleep inside the hill. From behind there is no giant, only the hill
{
  const model = { at: [64, 66], tilt: 8, pen: BROAD, calm: 1 };
  const face = worn('sopor-granite', [[19, 56, 37, 81]], model);
  const st = sin(8 * PI / 180), ct = cos(8 * PI / 180);
  const put = (x, y, z) => [x, 66 + (y - 66 - z * st) / ct, z]; // from where it is drawn
  const height = line([[0, 47], [6, 46.5], [12, 45], [20, 42.5], [34, 42], [42, 38], [50, 31.5], [58, 28.5], [66, 27.5], [73, 25], [80, 25], [88, 31], [96, 37.5], [104, 40], [111, 40.5], [118, 44], [126, 48]]);
  const ground = (x, z) => height(x) + .011 * min(0, z + 2) ** 2 + .8 * sin(x * .19 + z * .25) - 1;
  const stones = [[41, 104, 6, 4], [65, 111, 5, 3], [90, 107, 4, 3.6], [36, 78, -26, 5], [60, 92, -26, 6], [84, 76, -29, 4], [74, 62, -32, 3.4], [98, 72, -24, 5], [50, 64, -31, 3]].map(([x, y, z, r]) => [...put(x, y, z), r]);
  const trees = [[24.5, 34.5, 7, -2], [53, 21, 9, 5], [60.5, 15, 13, 0], [70.5, 11, 15, 3], [78.5, 14, 11, -4], [90.5, 22, 10, 3], [108.5, 32, 8, -3], [92, 0, 13, -21]]
    .map(([x, y, h, z]) => { const foot = ground(x, z) + 1; return [x, y ? min(put(x, y, z)[1], foot - 7) : foot - h, z, foot]; });
  const giant = [
    p => ball(p, put(77, 62, 4), [30, 28.5, 23]),
    p => ball(p, put(91, 76, 13), [17, 13, 13]),
    chain([[...put(56, 85, 14), 7], [...put(72, 93, 14), 6.5], [...put(90, 95, 13), 7], [...put(105, 87, 9), 5.5]]),
    chain([[...put(51.5, 59, 20), 7], [...put(56, 68, 24), 6.2], [...put(64, 77, 25), 5], [...put(73, 84, 25), 5.4]])
  ];
  const head = put(31, 67, 12);
  const grain = p => toss(floor(p[0] / 1.6) + 40 * floor(p[1] / 1.6), floor(p[2] / 1.6)) > .985 ? INK : -.3;
  deep['sopor-granite'] = drawn(model, [
    [p => {
      const up = ground(p[0], p[2]), lump = 1.8 * sin(p[0] * .45 + 1) * cos(p[2] * .3) ;
      const bowl = ball(p, [64, 46, -4], [61.5, 71 + lump, 34]);
      return max(bowl, (up - p[1]) * .7, p[2] - 15, min(p[2] - 1, (p[1] - up - 8) * .7) * .9);
    }, p => {
      const deep = p[1] - ground(p[0], p[2]);
      if (deep < .5) return .16;
      if (deep < 3.4) return INK;
      if (deep < 4.6) return PAPER;
      if (deep < 9.5) return .1;
      if (deep < 11) return PAPER;
      if (deep < 17 && p[2] < 0) return .42;
      return INK;
    }],
    [p => { let d = Infinity; for (const f of giant) d = min(d, f(p)); return d; }, p => {
      const [a, b] = giant.map(f => f(p)).sort((a, b) => a - b); // a line where one limb lies on another
      return b < 1.1 ? INK : grain(p);
    }],
    [p => ball(p, head, [16.8, 16.8, 14.5]), p => (p[2] > 12 && face(p)) || grain(p)],
    [p => { let d = Infinity; for (const [x, y, z, r] of stones) d = min(d, ball(p, [x, y, z], [r * 1.1, r * .9, r])); return d; }, () => -.3],
    [p => {
      let d = Infinity;
      for (const [x, y, z, foot] of trees) {
        const v = p[1] - y, tall = foot - y - 2, r = hypot(p[0] - x, p[2] - z), tier = tall / 3;
        const skirt = 1 + (v % tier + tier) % tier / tier * 1.8 + v / tall * 2.4;
        d = min(d, max((r - skirt) * .6, -v, v - tall), max(r - .9, -v, v - tall - 3));
      }
      return d;
    }, () => INK]
  ]);
}

// Eight arms cut from one curl, reaching by turns forward and back
{
  const model = { at: [64.5, 64.5], tilt: 0, pen: BROAD, calm: 3 };
  const eye = worn('polypus-agate', [[51, 55, 78, 75]], model);
  // An arm as it is drawn at the top, from the middle of the creature
  const curl = [[-5, -18, 0, 9.4], [-9.4, -27, .2, 8.6], [-10.6, -37, .55, 8.2], [-8, -46, .85, 7.6], [-4.8, -52.5, 1, 7], [1.5, -55.5, 1, 6.2], [7, -52.5, .9, 5.6], [7.4, -46, .75, 5.2], [2.2, -43.6, .6, 4.2], [-.8, -46.6, .5, 2.8]];
  const place = [[0, 1], [47, .97], [92, .99], [136, .99], [181, .97], [226, 1], [272, 1], [316, .97]];
  const arms = place.map(([turn, size], i) => {
    const a = turn * PI / 180, c = cos(a) * size, s = sin(a) * size, way = i % 2 ? -11 : 10;
    return curl.map(([x, y, z, r]) => [64.5 + x * c - y * s, 64.5 + y * c + x * s, z * way, r * size]);
  });
  const reach = arms.map(arm => {
    const mid = arm.reduce((m, q) => m.map((v, i) => v + q[i] / arm.length), [0, 0, 0]);
    return within(mid, max(...arm.map(q => hypot(q[0] - mid[0], q[1] - mid[1], q[2] - mid[2]) + q[3])), along(arm));
  });
  const which = p => {
    let best = Infinity, arm = 0, at = 0;
    reach.forEach((f, i) => { const d = f(p), [v, k] = d.length ? d : [d, 0]; if (v < best) { best = v; arm = i; at = k; } });
    return [best, arm, at];
  };
  // Eight-sided, as the rings round the eye are drawn
  const sided = (x, y) => { return hypot(x, y) * (1 + .06 * cos(8 * atan2(y, x))); };
  deep['polypus-agate'] = drawn(model, [
    [p => which(p)[0], p => {
      const [, i, k] = which(p), a = arms[i][k], b = arms[i][k + 1] || a, d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], long = hypot(...d) || 1;
      const t = clamp(((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / long ** 2, 0, 1);
      const o = [p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t, p[2] - a[2] - d[2] * t], r = a[3] + (b[3] - a[3]) * t;
      const flat = hypot(d[0], d[1]) || 1, across = abs(o[0] * d[1] - o[1] * d[0]) / flat / r;
      // Banded lengthwise on the side the eye is on
      return o[2] > 0 && k < 7 && across < .24 ? INK : o[2] > 0 ? -.34 : .24;
    }],
    [p => ball(p, [64.5, 64.5, 0], [27.5, 27.5, 13]), p => {
      const x = p[0] - 64.5, y = p[1] - 64.5, r = sided(x, y);
      if (p[2] > 0) {
        const mark = eye(p);
        if (mark && hypot(x / 13.5, y / 9.6) < 1) return mark;
        return r < 14.5 ? .1 : r < 16 ? PAPER : r < 19 ? INK : r < 20.5 ? PAPER : -.3;
      }
      // Behind there is no eye, only the rings of the stone, closing on nothing
      const band = r < 3 ? 9 : r < 6 ? -9 : r < 7.4 ? 9 : r < 11 ? -9 : r < 12.4 ? 9 : .24;
      return band;
    }]
  ]);
}

// Smoke with a mind to lean, over the vent it comes from
{
  const model = { at: [66, 66], tilt: 5, pen: BROAD, calm: 1 };
  const eyes = worn('fumus-barite', [[50, 27, 60, 36], [63, 27, 74, 39]], model);
  const puffs = [[62, 32, 2, 21, 12, 17], [50, 33, 0, 12, 9.5, 12], [77, 32, -2, 11, 9.5, 12], [54, 18, 0, 13, 10, 12], [66, 15, -2, 13, 8, 12], [79, 17, -5, 11, 6.5, 9],
    [63, 48, 3, 14, 11, 14], [45, 47.5, 4, 11, 7.6, 9], [80, 47, 1, 11, 8, 10], [58, 61, 6, 12.5, 11, 12], [71, 60, 0, 12, 11, 12], [63, 70, 2, 10, 7, 9]];
  const wisps = [[[79, 17, -5, 6.5], [91, 13.5, -10, 5.6], [102, 12.5, -15, 4.4], [109, 15, -19, 2.2]],
    [[46, 49, 4, 7], [37, 55, 9, 7], [31, 62, 13, 6], [28, 70, 16, 5], [29.5, 77, 18, 2.6]], [[32, 82.5, 20, 1.8], [32.4, 83.5, 20, 1.8]], [[35, 87, 22, 1.1], [35.2, 87.2, 22, 1.1]],
    [[80, 46, 1, 7.6], [92, 48, 4, 8], [102, 54, 5, 7], [108.5, 63, 4, 5], [109, 70, 2, 4], [105, 76, 1, 2.2], [102, 80, 1, 1]],
    [[63, 69, 2, 8], [61, 75, 1, 5.4], [61.5, 82, 0, 5.6]]].map(chain);
  const wide = line([[79, 7], [84, 10.4], [90, 10.8], [93, 12.6], [97, 15], [103, 15], [106, 19], [112, 22], [118, 25], [123, 27]]);
  const mid = line([[79, 61.5], [92, 61.5], [104, 61.5], [110, 62.5], [123, 64]]);
  const worms = [[23, 109, 9], [28, 102.5, -4], [37.5, 109, 13], [95, 104, 10], [100.5, 97, -6], [107.5, 109, 4]];
  const smoke = p => {
    let d = Infinity;
    for (const [x, y, z, a, b, c] of puffs) d = blend(d, ball(p, [x, y, z], [a, b, c]), 2.5);
    for (const f of wisps) d = blend(d, f(p), 2);
    return d;
  };
  deep['fumus-barite'] = drawn(model, [
    [p => smoke(p) + 1.1 * sin(p[0] * .42 + 1) * sin(p[1] * .5 + 1) * sin(p[2] * .45 + 1), p => {
      if (p[2] > 6 && p[1] < 40) { const eye = eyes(p); if (eye) return eye; }
      return .62;
    }],
    [p => {
      const t = atan2(p[2], p[0] - 64), r = hypot(p[0] - mid(p[1]), p[2] * 1.15);
      return max((r - wide(p[1]) - 1.1 * sin(3 * t + floor((p[1] - 79) / 13) * 2)) * .7, 80 - p[1], p[1] - 123);
    }, p => {
      const t = atan2(p[2], p[0] - 64), v = p[1] + 1.8 * sin(2 * t + 1);
      if (v < 83) return INK;
      return abs(v - 93) < .8 || abs(v - 106) < .8 || abs(v - 119) < .7 ? INK : abs(t * 5 + 16 - 3 * Math.round((t * 5 + 16) / 3)) < .12 && v % 13 > 6 ? INK : -.1;
    }],
    [p => max(hypot(p[0] - 64.5, (p[2]) * 1.7) - 46, abs(p[1] - 123.2) - 1.1), () => INK],
    [p => {
      let d = Infinity;
      for (const [x, y, z] of worms) d = min(d, ball(p, [x, y, z], [2.7, 4.2, 2.7]), limb(p, [x - 1.4, y + 3, z], [x - 1.4, 124, z], .7, .7), limb(p, [x + 1.4, y + 3, z], [x + 1.6, 124, z], .7, .7));
      return d;
    }, () => INK]
  ]);
}
