import { smooth, blend, ball, block, limb, outline, INK, PAPER, FINE, BROAD } from './shapes.mjs';
import { drawn, worn, within, chain, blade, line, facets, toss, cutout } from './build.mjs';
const { abs, atan2, floor, cos, hypot, max, min, sin, sqrt, PI } = Math;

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

// Six wings hung on a blade of clear crystal. The blade has an edge before and behind, so
// one side of it is always lit and the other never
{
  const model = { at: [64, 64], tilt: 0, pen: FINE, calm: 1 };
  const face = worn('ala-selenite', [[56, 42, 73, 59]], model);
  const wide = line([[26, .4], [30, 4], [36, 8], [45, 9.8], [62, 9.8], [72, 8.6], [84, 7], [96, 5], [106, 3.6], [116, 1.8], [123, .4]]);
  // [root, tip, how dark the vane, where the black tip begins]
  const vanes = [];
  const wing = (roots, tips, z0, z1, tone, black, broad) => tips.forEach(([u, y], i) => {
    const [a, b] = roots(i / (tips.length - 1)), step = i % 2 * 3.2;
    vanes.push({ a: [a, b, z0 + step], b: [u, y, z1 + step + 2 * i], tone, black, broad });
  });
  wing(t => [17 - 4 * t, 47 - 9 * t], [[50, 20.5], [46, 12.5], [40, 5.5], [31.5, 4.5], [23, 5.5]], -7, -30, -.34, .7, 3.7);
  wing(t => [14, 55 + 9 * t], [[55, 51.5], [59, 58], [59, 65.5], [56, 72.5], [52, 77.5], [45, 82]], -6, 10, -.34, .76, 2.9);
  wing(t => [15 - 9 * t, 68 + 4 * t], [[27, 85], [31.5, 113], [25, 119.5], [18, 122.5], [10.5, 120.5]], -8, -20, -.3, 2, 3.7);
  // The short feathers over the roots of the long ones
  wing(t => [16, 47], [[34, 35], [29, 29], [22, 27]], -4, -14, .2, 2, 3.8);
  wing(t => [14, 57 + 5 * t], [[40, 54], [41, 60], [40, 66], [34, 72]], -3, 5, .2, 2, 2.9);
  for (const v of vanes) {
    v.f = blade(v.a, v.b, [0, 0, 1], t => v.broad * (.45 + .55 * smooth(0, .5, t)) * (1 - .45 * smooth(.8, 1, t)), .7);
    v.mid = v.a.map((q, i) => (q + v.b[i]) / 2);
    v.r = hypot(...v.a.map((q, i) => q - v.b[i])) / 2 + 4.5;
  }
  const side = p => [abs(p[0] - 64), p[1], p[2]];
  const vane = q => {
    let best = Infinity, which = vanes[0];
    for (const v of vanes) {
      const far = hypot(q[0] - v.mid[0], q[1] - v.mid[1], q[2] - v.mid[2]) - v.r;
      if (far >= best) continue;
      const d = far > 3 ? far : v.f(q);
      if (d < best) { best = d; which = v; }
    }
    return [best, which];
  };
  sky['ala-selenite'] = drawn(model, [
    [p => vane(side(p))[0], p => {
      const q = side(p), v = vane(q)[1], d = v.b.map((n, i) => n - v.a[i]), long = hypot(d[0], d[1]);
      const o = [q[0] - v.a[0], q[1] - v.a[1]], t = (o[0] * d[0] + o[1] * d[1]) / long ** 2, off = (o[0] * d[1] - o[1] * d[0]) / long;
      if (t > v.black) return INK;
      return abs(off) < .55 && t > .55 && v.black < 1 ? INK : v.tone;
    }],
    [p => {
      const w = wide(p[1]), round = p[1] < 66 ? .55 : 0; // the head is less cut than the blade
      const u = abs(p[0] - 64) / w, v = abs(p[2]) / (w * 1.15);
      const cut = (u + v) * (1 - round) + hypot(u, v) * 1.12 * round;
      return max((cut - 1) * w * .62, 26 - p[1], p[1] - 123);
    }, p => {
      if (p[2] > 0) { const mark = face(p); if (mark) return mark; }
      if (p[1] > 104) return INK;
      const edge = p[1] - 66 + .5 * abs(p[0] - 64);
      if (abs(edge) < .8) return INK;
      return edge < 0 ? -.3 : p[0] > 64 ? .16 : -.3;
    }],
    [p => hypot(hypot(p[0] - 64, p[1] - 47) - 17.6, p[2] + 7) - 2.1, () => INK]
  ]);
}

// Ice, falling nose first. The mane burns off it in every direction but forward
{
  const model = { at: [64, 62], tilt: 0, pen: FINE, calm: 1 };
  const mark = worn('cometes-rime', [[27, 75, 42, 84]], model), lips = worn('cometes-rime', [[17, 96, 40, 110]], model);
  const head = p => blend(blend(ball(p, [50, 82, 0], [17.6, 17.4, 13.5]), ball(p, [36, 75.5, 0], [10, 11.5, 9.4]), 5), limb(p, [37, 91, 0], [17.6, 104, 0], 12.4, 7), 5);
  const seeds = [[20, 100, 6, -.3], [30, 92, 10, -.35], [34, 80, 9, -.35], [46, 90, 13, -.3], [44, 78, 13, -.35], [55, 74, 11, .42], [58, 88, 9, 9], [48, 97, 8, .24], [63, 78, 5, 9], [66, 84, 0, 9],
    [30, 103, 6, -.1], [50, 70, 9, .42], [40, 68, 6, -.3], [22, 98, -6, -.3], [32, 90, -10, .22], [34, 78, -9, -.3], [45, 92, -12, -.3], [47, 78, -13, .42], [57, 84, -11, 9], [52, 97, -7, .22], [54, 70, -9, -.3], [38, 70, 0, -.3], [28, 96, 0, -.3], [30, 80, 0, -.1]];
  const facet = facets(seeds);
  // Each lock bends once: [root, bend, tip, half width, tone, tone past the bend]
  const mane = [
    [[44, 62, -3], [54, 35, -8], [67, 7, -14], 4.2, 9], [[56, 58, 5], [68, 30, 10], [81.5, 4, 16], 4.5, .3], [[66, 56, -5], [82, 29, -15], [96, 7, -27], 5, .3], [[66, 68, 6], [92.5, 39, 16], [109, 15, 28], 5.6, -.4],
    [[66, 78, -2], [95, 53, -3], [119, 28, -4], 6.4, .3], [[66, 84, 7], [98, 65.5, 14], [123.5, 43, 16], 7.2, 9, .3], [[64, 90, -7], [97, 80, -14], [123.5, 59, -16], 6.2, -.4], [[58, 94, 1], [95, 91, 4], [121, 76, 9], 5, .3]
  ].map(([a, b, c, w, tone, past = tone]) => {
    const n = [.1, 0, 1], near = blade(a, b, n, t => w * (.52 + .38 * smooth(0, .6, t)), .9), far = blade(b, c, n, t => w * .9 * (1 - t ** 1.25) + .3, .9);
    return { b, tone, past, f: p => min(near(p), far(p)) };
  });
  const lock = p => { let best = Infinity, which; for (const m of mane) { const d = m.f(p); if (d < best) { best = d; which = m; } } return [best, which]; };
  const ear = blade([38, 68, 10], [84, 38, 17], [.1, .1, 1], t => 1 + 8.6 * sin(PI * min(1, t * .95 + .1)) ** .8 * (1 - .5 * t), 1.5);
  const sparks = [[70, 112, 8, 1.9], [84, 110, -12, 1.9], [98, 101, 16, 1.9], [110, 108, -4, 1.9], [115, 96, -20, 1.9], [122, 86, 10, 1.9]];
  sky['cometes-rime'] = drawn(model, [
    [p => lock(p)[0], p => {
      const { b, tone, past } = lock(p)[1];
      return p[0] < b[0] + 2 ? tone : past;
    }],
    [head, p => {
      if (hypot(p[0] - 12.6, p[1] - 103.5) < 5) return INK; // the nose
      if (p[2] > 0) { const eye = mark(p); if (eye) return eye; }
      if (abs(p[2]) > 1.5 && lips(p) === INK) return INK;
      const [i, gap] = facet(p);
      return gap < .7 ? INK : seeds[i][3];
    }],
    [ear, p => {
      const t = ((p[0] - 38) * 46 - (p[1] - 68) * 30) / (46 ** 2 + 30 ** 2), off = abs((p[0] - 38) * 30 + (p[1] - 68) * 46) / hypot(46, 30);
      return p[2] > 10 + 7 * t && t > .2 && t < .84 && off < 3.4 * sin(PI * (t - .2) / .64) ? INK : -.3;
    }],
    [p => { let d = Infinity; for (const [x, y, z, r] of sparks) d = min(d, hypot(p[0] - x, p[1] - y, p[2] - z) - r); return d; }, () => INK, true]
  ]);
}

// The shell of a moon, and what has been in it
{
  const model = { at: [62, 69], tilt: 0, pen: BROAD, calm: 1 }, R = 51.4;
  const eyes = worn('ovum-regolith', [[71, 32, 88, 47], [90, 40, 103, 50]], model);
  const broken = [[59, 10], [61, 20], [63.5, 24], [62, 31], [56.5, 36], [62, 40], [62, 48], [66, 56], [70, 58], [76, 64], [84, 62], [92, 64], [98, 70], [103, 65], [114, 56], [120, 30], [96, 6]];
  const on = (x, y, out = 0) => [x, y, sqrt(max(0, (R + out) ** 2 - (x - 60) ** 2 - (y - 69) ** 2))];
  // Craters are scooped, so the lamp draws them
  const pits = [[30, 51, 9.6], [41, 84, 11.6], [84, 96, 7.4], [62, 106, 9], [100, 81, 6], [44, 30, 5.4], [53, 44, 5], [48, 66, 3.8], [22, 77, 5.4], [17, 62, 3], [30, 94, 4], [39, 107, 4.4], [78, 113, 3]]
    .map(([x, y, r]) => [...on(x, y), r]);
  for (let i = 0; i < 46; i++) {
    const v = 1 - 2 * (i + .5) / 46, a = i * 2.399, u = sqrt(1 - v * v), z = R * u * sin(a);
    if (z < -9) pits.push([60 + R * u * cos(a), 69 + R * v, z, [10, 4, 6, 3.4, 8, 5][i % 6] * (.8 + .4 * toss(i, 2))]);
  }
  const scoop = pits.map(([x, y, z, r]) => { const k = 1 + .42 * r / R; return [60 + (x - 60) * k, 69 + (y - 69) * k, z * k, r * 1.09]; });
  const pit = p => { let d = Infinity; for (const [x, y, z, r] of scoop) d = min(d, hypot(p[0] - x, p[1] - y, p[2] - z) - r); return d; };
  const gap = p => max(outline(p[0], p[1], broken), -13 - p[2] + 2.6 * sin(p[0] * .5 + p[1] * .7));
  const claws = [[66, 44, 65.5, 60, 63.5, 67.5], [75.5, 48, 75.5, 64, 75, 73.5], [84.5, 57, 85.5, 72, 86.5, 80]].map(([x, y, u, v, s, t]) => {
    const a = on(x, y, -4), b = on((x + u) / 2, (y + v) / 2, 4), c = on(u, v, 2), d = on(s, t, 1);
    return [a, b, c, d];
  });
  const shards = [blade([96, 13, 6], [115, 27, 11], [.3, -.4, .8], t => 5.4 - 1.5 * t, 1.2), blade([78, 7.5, -14], [83, 7, -10], [.2, .3, 1], () => 2.6, 1.1), blade([120.8, 14.5, -5], [121, 20, -3], [.5, 0, 1], () => 1.8, 1), blade([120.3, 40, 4], [120.6, 46.5, 5], [.4, 0, 1], () => 2, 1)];
  sky['ovum-regolith'] = drawn(model, [
    [p => {
      const r = hypot(p[0] - 60, p[1] - 69, p[2]);
      if (r > R + 3) return r - R;
      return max(r - R, -max(gap(p) * .9, R - 3.8 - r), -pit(p));
    }, p => {
      const r = hypot(p[0] - 60, p[1] - 69, p[2]);
      if (gap(p) < -.1 && r < R - 3) return (p[2] > 0 && eyes(p)) || INK;
      return pit(p) < .5 ? .04 : -.18;
    }],
    [within([76, 60, 46], 30, p => {
      let d = Infinity;
      for (const [a, b, c, e] of claws) d = min(d, limb(p, a, b, 3.8, 4.2), limb(p, b, c, 4.2, 3.6), limb(p, c, e, 3.6, .8));
      return d;
    }), p => {
      for (const [, b, c] of claws) if (abs(p[0] - c[0]) < 5) return p[1] > c[1] - 1 || abs(p[1] - b[1] + 1) < .7 ? INK : -.3;
      return -.3;
    }],
    [p => { let d = Infinity; for (const f of shards) d = min(d, f(p)); return d; }, p => p[0] > 110 || p[0] > 106 && p[1] > 18 ? .3 : -.3],
    [p => { let d = Infinity; for (const [x, y, z] of [[70, 8.5, 6], [104, 4.5, -10], [115, 7.5, 4], [122.5, 30, -4]]) d = min(d, hypot(p[0] - x, p[1] - y, p[2] - z) - 1); return d; }, () => INK, true]
  ]);
}

// Black glass, and the fire it stands in front of. There is air between them
{
  const model = { at: [64, 64], tilt: 0, pen: FINE, calm: 1 };
  const face = worn('eclipsis-tektite', [[35, 35, 94, 94]], model);
  const sparks = [[19, 24, 12, 2.6], [109, 26.5, -18, 2.1], [44.5, 17, -8, 1.1], [9.5, 37, 6, 1.2], [24.5, 103, -16, 2], [105.5, 104, 14, 2.8], [119, 93, -6, 1.2], [85.5, 111, 8, 1.2]];
  const cut = cutout('eclipsis-tektite', (x, y) => hypot(x - 63.5, y - 63.5) > 35.5 && !sparks.some(([u, v, , r]) => hypot(x + .5 - u, y + .5 - v) < r + 1));
  const flame = p => {
    const x = p[0] - 64, y = p[1] - 64, r = hypot(x, y);
    if (r > 66) return r - 63;
    // Each lick is blown its own way, further the longer it is
    const z = p[2] + 9 - 9.5 * sin(12 * atan2(y, x) + 1) * (max(0, r - 36) / 24) ** 1.2;
    return hypot(max(0, cut(p[0], p[1])), max(0, abs(z) * .55 - .3)) * .85 - .1;
  };
  sky['eclipsis-tektite'] = drawn(model, [
    [p => ball(p, [64, 64, 10], [30, 30, 9]), p => (p[2] > 10 && face(p)) || INK],
    [p => ball(p, [64, 64, -9], [36.6, 36.6, 7]), p => {
      const x = p[0] - 64, y = p[1] - 64, r = hypot(x, y);
      if (p[2] > -9) return r > 33 ? .28 : -.4;
      // Its back is the fire itself, drawn in towards the middle
      const lick = sin(15 * atan2(y, x) + .16 * r + 1.4 * sin(r * .32)), core = 9 + 5 * toss(Math.round(atan2(y, x) * 15 / 2 / PI), 3);
      return r > 33 ? .3 : r < core ? -.35 : lick > .97 - .02 * (r - core) ? INK : r < 22 ? -.2 : .05;
    }],
    [flame, () => INK],
    [p => { let d = Infinity; for (const [x, y, z, r] of sparks) d = min(d, hypot(p[0] - x, p[1] - y, p[2] - z) - r); return d; }, () => INK, true]
  ]);
}

// A crane with its near wing thrown up and the far one swept under it. The stars are on the
// dark of the near wing, and nowhere else
{
  const model = { at: [64, 66], tilt: 0, pen: FINE, calm: 1 };
  const eye = worn('grus-iolite', [[15, 41, 21, 47]], model), chart = worn('grus-iolite', [[45, 21, 94, 90]], model);
  const wing = [[67, 22], [73, 22], [76, 27], [79, 34], [81, 42], [84, 50], [87, 56], [90, 62], [92.5, 67], [93, 74], [90, 79], [83, 83], [76, 86], [68, 89], [57, 89], [51, 86], [47.5, 80], [46, 72], [46.3, 58], [48.5, 48], [52, 38], [58, 28]];
  const lift = y => 5 + (90 - y) * .3 + .0022 * (90 - y) ** 2; // the wing leans out as it rises
  const quills = [[[63, 34], [65, 8]], [[70, 32], [74.5, 7]], [[74, 34], [84.5, 9]], [[78, 40], [94, 14]], [[81, 44], [101.5, 21.5]], [[84, 50], [107.5, 30.5]], [[86, 56], [110.5, 40.5]], [[88, 60], [110.5, 51.5]], [[90, 66], [110, 60.5]]]
    .map(([a, b], i) => blade([...a, lift(a[1]) - 2.4 - i % 2], [...b, lift(b[1]) - i % 2 * 2 + 1], [0, .4, 1], t => 1.6 + 2.3 * smooth(0, .4, t) - 2.2 * smooth(.75, 1, t), .7));
  const under = [[[53, 91], [47.5, 109]], [[57, 92], [53, 115.5]], [[61, 93], [59, 120.5]], [[65, 93], [66.5, 121.5]], [[69, 93], [73.5, 119.5]], [[73, 92], [79.5, 113.5]]]
    .map(([a, b], i) => blade([...a, -4], [...b, -24 - i % 2 * 2.4], [0, .5, 1], t => 2.6 + 1.6 * smooth(0, .5, t) - 2 * smooth(.7, 1, t), .7));
  const body = [
    chain([[19, 43.5, 0, 4.6], [24, 45, 0, 3.6], [29, 50, 0, 3.8], [31, 57, 0, 4.6], [31, 64, 0, 6], [33, 72, 0, 8.6], [38, 79, 0, 9.6], [47, 86, 0, 8.4], [60, 89, 0, 7], [76, 88.5, 0, 5.6], [90, 86.5, 0, 4.4], [98, 88, 0, 2.6]]),
    p => ball(p, [58, 87, 0], [22, 8.6, 11])
  ];
  const legs = [chain([[97, 86.5, 3.4, 1], [112, 91, 4, .9], [123, 92.5, 4.4, .8]]), chain([[96, 90, -3.4, 1], [110, 95, -4, .9], [120, 99, -4.4, .8]]),
    ...[[123, 92.5, 4.4, 125.5, 96, 6.5], [123, 92.5, 4.4, 122, 95.5, 2], [120, 99, -4.4, 122, 103, -2], [120, 99, -4.4, 118, 102.5, -7]].map(([a, b, c, d, e, f]) => p => limb(p, [a, b, c], [d, e, f], .7, .6))];
  const stars = [[12.5, 20.5, 8, 2.2], [38.5, 16.5, -14, 1.4], [28.5, 30.5, 18, 1.4], [112.5, 30.5, -16, 1.4], [116.5, 60.5, 12, 1.4], [8.5, 76.5, -10, 1.4], [20.5, 104.5, 14, 1.4], [96.5, 112.5, -6, 2.2]];
  const vane = (blades, p) => { let d = Infinity; for (const f of blades) d = min(d, f(p)); return d; };
  sky['grus-iolite'] = drawn(model, [
    [p => min(body[0](p), body[1](p)), p => {
      if (p[2] > 0) { const mark = eye(p); if (mark) return mark; }
      if (p[0] < 16 || p[1] > 50.5 && p[1] < 60.5 && p[0] < 40) return INK; // the bill's root, and the collar
      return p[1] > 88 ? .12 : -.3;
    }],
    [p => limb(p, [15, 45.5, 0], [3, 51.5, 0], 2.8, .7), () => INK],
    [p => min(...legs.map(f => f(p))), () => INK],
    [p => max(outline(p[0], p[1], wing), abs(p[2] - lift(p[1])) * .84 - 1.2) * .9, p => {
      if (p[2] > lift(p[1])) return chart(p) || INK;
      // Its other face is only feathers, laid like slates
      const row = floor(p[1] / 9), v = p[1] / 9 - row, u = (p[0] + (row % 2) * 4.5) / 9;
      return v > .62 + .5 * (2 * abs(u - floor(u) - .5)) ** 2 - .25 && v < .8 + .3 * (2 * abs(u - floor(u) - .5)) ** 2 - .25 ? INK : p[1] < 45 ? -.08 : -.25;
    }],
    [p => vane(quills, p), () => -.2],
    [p => vane(under, p), () => .02],
    [p => {
      let d = Infinity;
      for (const [x, y, z, r] of stars) {
        const u = abs(p[0] - x), v = abs(p[1] - y), w = abs(p[2] - z), far = max(u, v, w) - r;
        d = min(d, far > 3 ? far : min(max(u - r, v - .55, w - .55), max(v - r, u - .55, w - .55), max(w - r, u - .55, v - .55)));
      }
      return d;
    }, () => INK, true]
  ]);
}

// Iron adrift, hung askew. The panels are feathered a little, one each way, or edge-on there
// would be nothing of them
{
  const model = { at: [64, 60], tilt: 0, pen: BROAD, calm: 1 };
  const eye = worn('satelles-kamacite', [[42, 28, 61, 46]], model);
  const etched = worn('satelles-kamacite', [[2, 57, 51, 105], [78, 23, 126, 72]], model), plate = worn('satelles-kamacite', [[55, 61, 69, 75]], model);
  const lean = -24 * PI / 180, c = cos(lean), s = sin(lean);
  const local = (p, x, y) => { const u = p[0] - x, v = p[1] - y; return [u * c + v * s, v * c - u * s, p[2]]; };
  const panel = (x, y, way) => {
    const a = way * 17 * PI / 180, ca = cos(a), sa = sin(a);
    const own = p => { const q = local(p, x, y); return [q[0], q[1] * ca - q[2] * sa, q[2] * ca + q[1] * sa]; };
    return [p => block(own(p), [0, 0, 0], [18, 17.6, 1.6], .3), p => {
      const q = own(p);
      if (q[2] > 1) return etched(p) || INK;
      // The backs are plain plates, riveted
      const u = abs(q[0]), v = abs(q[1]);
      if (u > 15.6 || v > 15.2 || abs(u - 1) < 1.4) return INK;
      return hypot(u - 12, v - 11.6) < 1.5 || abs(v) < .8 ? INK : -.05;
    }];
  };
  const dish = p => local(p, 52.2, 36.8);
  const legs = [[[64, 82, 5], [54, 92, 11], [63, 105, 14]], [[65, 84, -5], [62, 95, -10], [72, 105, -14]], [[78, 76.5, 5], [94, 74.6, 11], [95.5, 90, 14]], [[79, 79, -5], [90, 84, -10], [90, 98, -14]]]
    .map(leg => chain(leg.map((q, i) => [...q, i === 2 ? 1.3 : 1.2])));
  sky['satelles-kamacite'] = drawn(model, [
    panel(26.8, 80.5, 1), panel(101.2, 47.2, -1),
    [p => {
      const q = local(p, 65, 67.5); // eight-sided, and a little drawn in at the foot
      const w = 12.6 - .06 * (q[1] - 0), x = abs(q[0]), z = abs(q[2]);
      return max(x - w, z - w, (x + z) * .7071 - w * 1.12, abs(q[1]) - 19.4, (x + abs(q[1])) * .7071 - 19.8);
    }, p => {
      const q = local(p, 65, 67.5);
      if (p[2] > 11) { const mark = plate(p); if (mark === INK) return INK; }
      if (abs(q[1] - 13) < .8) return INK;
      if (p[2] < -10 && abs(q[0]) < 6 && abs(q[1]) < 11) return abs(q[0]) > 5 || floor(q[1] + 20) % 4 === 0 ? INK : -.1; // a louvre behind
      return q[0] > 9 ? .4 : -.06;
    }],
    [p => min(limb(p, [43, 73, 0], [56, 69, 0], 2.6, 2.6), limb(p, [74, 60, 0], [86, 54, 0], 2.6, 2.6), limb(p, [57, 48, 4], [60, 54, 0], 4, 5)), () => INK],
    // The dish faces you. From behind it is a bowl on struts
    [p => {
      const q = dish(p), cup = ball([q[0], q[1], q[2] - 17], [0, 0, 0], [22, 17.4, 15]);
      return max(cup, -ball([q[0], q[1], q[2] - 19], [0, 0, 0], [20, 15.4, 13]), q[2] - 18);
    }, p => {
      const q = dish(p), r = hypot(q[0] / 22, q[1] / 17.4), hollow = ball([q[0], q[1], q[2] - 19], [0, 0, 0], [20, 15.4, 13]) < .8;
      if (!hollow) return p[2] > 17 ? -.3 : abs(sin(3 * atan2(q[1], q[0]))) < .14 || abs(r - .55) < .04 ? INK : -.05;
      if (abs(r - .78) < .03) return INK;
      return -.25;
    }],
    [p => ball(p, [51.5, 37, 9], [10, 8.6, 7]), p => (p[2] > 9 && eye(p)) || -.3],
    [p => min(limb(p, [63.5, 21, 14], [63.5, 5, 9], .7, .7), limb(p, [63.5, 5, 9], [63.6, 5, 9], 2, 2), limb(p, [33, 34, 13], [21, 24.5, 18], .7, .7), limb(p, [20.5, 24, 18], [20.6, 24, 18], 1.9, 1.9)), () => INK],
    [p => min(...legs.map(f => f(p))), () => INK]
  ]);
}

// The keeper. The moon it has for a head is a cut stone, not a coin
{
  const model = { at: [63, 64], tilt: 6, pen: BROAD, calm: 1 }, st = sin(6 * PI / 180), ct = cos(6 * PI / 180);
  const put = (x, y, z) => [x, 64 + (y - 64 - z * st) / ct, z];
  const look = worn('custos-pallasite', [[64, 10, 71, 36]], model);
  const wide = line([[60, 17.6], [72, 18.6], [84, 19.8], [94, 21], [102, 22.8], [110, 25.8], [118, 29], [125, 31]]);
  const seeds = [];
  for (let j = 0; j < 7; j++) for (let k = 0; k < 11; k++) {
    const a = (k + (j % 2) / 2 + .5 * toss(j, k)) / 11 * 2 * PI, y = 64 + 9.6 * j + 5 * toss(k, j), r = wide(y);
    seeds.push([62.5 + r * cos(a), y, .84 * r * sin(a)]);
  }
  const set = facets(seeds);
  const sun = put(102.5, 87.5, 12), hand = put(100.5, 56.5, 12);
  const spokes = Array.from({ length: 18 }, (_, i) => {
    const a = i < 12 ? i / 12 * 2 * PI : (i - 12) / 6 * 2 * PI, flat = i < 12;
    const d = flat ? [cos(a), sin(a), 0] : [.35 * cos(a), .5 * sin(a), .8 * (i % 2 ? 1 : -1)], long = flat && i % 3 === 0 ? 10.5 : 9.5;
    return [sun.map((v, k) => v + 7 * d[k]), sun.map((v, k) => v + long * d[k])];
  });
  // The moons keep to one tilted way round the head
  const round = t => [60 + 37 * cos(t), 24 - 7.6 * cos(t) + 10.4 * sin(t), 36 * sin(t)].map((v, i, all) => i === 1 ? 64 + (v - 64 - all[2] * st) / ct : v);
  const moons = [[2.72, 4.2], [-.42, 2.6], [.86, 3.3]].map(([t, r]) => [...round(t), r]);
  const dots = Array.from({ length: 46 }, (_, i) => round(i / 46 * 2 * PI)).filter(([x]) => abs(x - 60) > 17);
  const crescent = p => {
    const own = put(59.5, 24.2, 0), d = ball(p, own, [21.6, 21, 13]);
    return max(d, 20 + .1 * abs(p[2]) - hypot(p[0] - 45, p[1] - put(45, 18.4, 0)[1]));
  };
  sky['custos-pallasite'] = drawn(model, [
    [p => max((hypot(p[0] - 62.5, p[2] / .84) - wide(p[1])) * .8, 58 - p[1], p[1] - 122.6), p => p[1] > 119.5 || set(p)[1] < 3.4 ? INK : -.26],
    [p => {
      const d = blend(ball(p, [62.5, 54.5, 0], [22, 10, 18.5]), ball(p, [62.5, 47, 0], [16, 8, 13]), 3);
      return min(d, limb(p, put(76, 56, 6), put(94, 58.5, 11), 7.6, 6.4));
    }, p => toss(floor(p[0] / 2) + 60 * floor(p[1] / 2), floor(p[2] / 2)) > .975 ? PAPER : INK],
    [p => ball(p, hand, [5, 4.6, 4.4]), () => -.3],
    [crescent, p => {
      // Its face is on the round of it, not down the edge where it was cut
      const edge = hypot(p[0] - 45, p[1] - put(45, 18.4, 0)[1]) - 20 - .1 * abs(p[2]);
      if (p[2] > 4 && edge > .6 && look(p) === INK) return INK;
      if (p[2] < 0) { // the far side of any moon
        for (const [x, y, r] of [[72, 18, 3.4], [68, 31, 2.8], [75, 26, 2], [66, 11, 2.2]]) if (abs(hypot(p[0] - x, p[1] - y) - r) < .6) return INK;
      }
      return -.24;
    }],
    [within(sun, 12, p => {
      let d = hypot(p[0] - sun[0], p[1] - sun[1], p[2] - sun[2]) - 4.7;
      for (const [a, b] of spokes) d = min(d, limb(p, a, b, .6, .6));
      return d;
    }), p => hypot(p[0] - sun[0] + 2, p[1] - sun[1] + 2, p[2] - sun[2] - 3.5) < 1.6 ? PAPER : INK],
    [p => limb(p, put(102.5, 59, 12), sun, .62, .62), () => INK, true],
    [p => { let d = Infinity; for (const [x, y, z, r] of moons) d = min(d, hypot(p[0] - x, p[1] - y, p[2] - z) - r); return d; }, () => -.05],
    [p => { let d = Infinity; for (const [x, y, z] of dots) d = min(d, hypot(p[0] - x, p[1] - y, p[2] - z) - .62); return d; }, () => INK, true]
  ]);
}
