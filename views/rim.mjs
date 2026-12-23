// The Quiet Rim, where a body need not be one: eyes for knees, a being in four ages, a frame with a heart in it.
import { blend, ball, block, limb, outline, INK, PAPER, FINE, BROAD } from './shapes.mjs';
import { drawn, worn, within, chain, line, toss } from './build.mjs';
const { abs, atan2, cos, floor, hypot, max, min, sin, sqrt, PI } = Math;

export const rim = {};

const least = fs => p => { let d = Infinity; for (const f of fs) d = min(d, f(p)); return d; };
// An eyeball looking out of the picture. Behind it is only the ball
const eyeball = ([x, y, z, r], look, dark = 0) => [p => hypot(p[0] - x, p[1] - y, p[2] - z) - r, p => (p[2] > z ? look(p) : undefined) ?? dark];

// ---- Three legs, set down in a triangle, the third of them towards you ----
{
  const model = { at: [64, 64], tilt: 2, pen: BROAD, calm: 2 };
  const id = 'tripus-taenite';
  const S = sin(2 * PI / 180), C = cos(2 * PI / 180), lift = ([x, y, z, ...r]) => [x, 64 + (y - 64 - z * S) / C, z, ...r];
  const looks = worn(id, [[14, 24, 32, 41], [98, 21, 116, 39], [65, 74, 84, 92]], model);
  const mouth = worn(id, [[50, 31, 80, 53]], model), young = worn(id, [[36, 105, 42, 111], [31, 109, 35, 113], [43, 109, 47, 113], [37, 111, 42, 115]], model);
  const knees = [[22.4, 31, 7, 10.7], [106.6, 28.4, -13, 10.7], [73.5, 82, 25, 11.6]].map(lift);
  const hips = [[[53, 30, 0, 4.4], [48.8, 23, 2, 4.4], [41.6, 19, 4, 4.4], [33, 22, 6, 4.4], [28, 27, 7, 4.4]],
    [[74, 29, 0, 4.4], [80, 19.4, -4, 4.6], [89, 14.4, -8, 4.4], [97, 18, -11, 4], [102, 23, -12, 4]],
    [[72, 52, 4, 4.6], [82, 57, 13, 4.6], [87, 62.6, 20, 4], [85, 70, 24, 4], [80, 76, 25, 4]]].map(c => chain(c.map(lift)));
  const shins = [[[21, 40, 7, 5], [14, 124, 9, 1.2]], [[107.6, 38, -13, 5], [116, 121, -15, 1.2]], [[71.6, 92, 25, 4.8], [66.6, 125.4, 27, 1.2]]].map(c => c.map(lift));
  const small = [[33, 111, 6, 2.6], [45, 111, 5, 2.6], [39.6, 113, 12, 2.6]].map(lift);
  rim[id] = drawn(model, [
    [p => ball(p, [64.6, 41, 0], [20.4, 15, 11]), p => p[2] > 0 && hypot((p[0] - 64.6) / 15.4, (p[1] - 41.5) / 11.4) < 1 ? mouth(p) ?? PAPER : .84],
    [least(hips), () => -.06],
    ...knees.map(k => eyeball(k, looks, -.05)),
    // Etched iron: a line cut round and round, closing up as the leg narrows
    [least(shins.map(([a, b]) => p => limb(p, a, b, a[3], b[3]))), p => {
      let k = 0;
      shins.forEach(([a], i) => { if (hypot(p[0] - a[0], p[2] - a[2]) < hypot(p[0] - shins[k][0][0], p[2] - shins[k][0][2])) k = i; });
      const [a, b] = shins[k], t = (p[1] - a[1]) / (b[1] - a[1]);
      if (t > .6) return INK;
      return ((p[1] + 1.6 * atan2(p[0] - a[0] - (b[0] - a[0]) * t, p[2] - a[2]) + 60) % 6) < 1 ? INK : -.18;
    }],
    [p => { let d = Infinity; for (const [, [x, y, z]] of shins) d = min(d, max(hypot(p[0] - x, p[2] - z) - 6.4, abs(p[1] - y) - .5)); return min(d, max(hypot(p[0] - 39, p[2] - 8) - 11, abs(p[1] - 124.6) - .5)); }, () => INK, true],
    // The young one, all there already
    [p => min(ball(p, [39, 107, 7], [4, 3.6, 3.4]), ...small.map(([x, y, z]) => limb(p, [39, 106, 7], [x, y, z], .8, .8))), p => p[2] > 8 && young(p) || INK, true, FINE],
    [p => min(...small.map(([x, y, z, r]) => hypot(p[0] - x, p[1] - y, p[2] - z) - r)), p => p[2] > 6 && young(p) || -.2, false, FINE],
    [p => min(...small.map(([x, y, z]) => limb(p, [x, y, z], [x + (x - 39.4) * .2, 124.6, z + (z - 7) * .4], .7, .6))), () => INK, true]
  ]);
}

// ---- Four ages, each in the lap of the last and so each a little nearer ----
{
  const model = { at: [64.5, 64], tilt: 2, pen: BROAD, calm: 2, scratch: true };
  const id = 'instar-olivine';
  const side = p => [64.5 - abs(p[0] - 64.5), p[1], p[2]];
  const eyes = worn(id, [[43, 19, 62, 31], [66, 19, 87, 31], [35, 33, 50, 44], [79, 33, 94, 44]], model), marks = worn(id, [[36, 41, 94, 110]], model);
  const pane = [[64.5, 38], [85, 50], [94.5, 62], [95.5, 84], [86, 104], [64.5, 112.6], [43, 104], [33.5, 84], [34.5, 62], [44, 50]];
  const horns = [[[50, 20, 0, 6], [44.6, 13, -1, 4.6], [44, 7.6, -1, 3], [47.4, 2.8, 0, 1]], [[42, 25, -4, 6], [33.6, 20, -8, 4.4], [29, 14, -10, 2.8], [27.6, 8.4, -10, 1]],
    [[36, 36, 4, 6], [26, 33.4, 8, 4.2], [18.6, 28.6, 11, 2.6], [14.2, 24, 12, 1]]].map(chain);
  rim[id] = drawn(model, [
    [p => blend(ball(p, [64.5, 75, -2], [43.6, 43, 30]), blend(ball(p, [64.5, 32, -1], [33.4, 20, 19]), limb(p, [46, 92, 2], [83, 92, 2], 19.4, 19.4), 4), 10), p => {
      const [x, y, z] = p, u = abs(x - 64.5);
      if (z > 6) {
        const mark = eyes(p); if (mark) return mark;
        const near = outline(x, y, pane);
        if (near < 3.4) return near > .9 ? PAPER : INK;
      }
      // The plates of it, and down the back the seam it will open along
      if (z < -10 && u < 1.6 && y > 20) return (y + 60) % 5 < 2.6 ? PAPER : INK;
      const v = y + .016 * (z > 0 ? (44 - u) ** 2 : u * u) + (z > 0 ? 4 : 0);
      return y > 52 && y < 104 && (z > 0 ? u > 30 : u > 3.4) && (v - 52) % 12.4 < 1.1 ? PAPER : .86;
    }],
    [p => { const q = side(p); return min(...horns.map(f => f(q))); }, () => .86],
    [p => max(ball(p, [64.5, 76, 6], [34, 40, 28]), outline(p[0], p[1], pane), -p[2]) * .9, p => {
      const [x, y, z] = p;
      if (z > 12 && outline(x, y, pane) < -2 && !(hypot((x - 64.5) / 15, (y - 86) / 20.6) < 1)) {
        // The drawing's own shade is left to the lamp
        const shaded = y > 97 || x > 75 && y > 60 && !(x > 77 && x < 91 && y > 64 && y < 75);
        return shaded ? .02 : marks(p);
      }
      return z > 12 ? -.24 : .1;
    }],
    [p => min(ball(p, [64.5, 86, 22], [15.6, 20.8, 20]), ball(p, [64.5, 76, 21], [14.4, 11, 18])), p => p[2] > 26 && marks(p) || .86],
    [p => ball(p, [64.5, 91, 33], [7.6, 9.6, 12]), p => p[2] > 36 && marks(p) || -.24],
    [p => { let d = Infinity; for (const [x, y, z] of [[29, 115.4, 6], [46.5, 119.6, 17], [64.5, 119.8, 22], [82.5, 119.6, 17], [100, 115.4, 6]]) d = min(d, ball(p, [x, y, z], [7.4, 5.4, 7.4])); return d; },
      p => p[2] > 8 && p[1] > (p[0] < 38 || p[0] > 91 ? 115.4 : 120) && [29.4, 46.4, 64.5, 82.4, 99.6].some(x => abs(p[0] - x) < .7) ? INK : -.3]
  ]);
}

// ---- One stone becoming two. The eye is on this side; behind, it has already torn ----
{
  const model = { at: [64.5, 64], tilt: 3, pen: BROAD, calm: 2, scratch: true };
  const id = 'scissio-breccia';
  const eye = worn(id, [[17, 54, 113, 73]], model);
  const front = [[22, 39, 5, 5.4, 9], [34.5, 37, 4.4, 4.8, .3], [14.6, 48, 4.6, 4.4, 9], [28, 49, 5.6, 4.4, 9], [46, 46.6, 5, 3, .1], [15.4, 79, 5.4, 4.6, 9], [26, 86.4, 5.4, 4, .3], [39, 87.4, 5.8, 3.2, .1],
    [91.6, 36, 5, 4.6, .3], [107, 39, 5.6, 5.8, 9], [115, 48.6, 4.4, 4, 9], [81, 80, 4.4, 5, 9], [89, 87, 4.4, 4, .1], [103, 84.6, 5.6, 4.8, .3], [114, 78, 4.6, 5.4, 9]];
  const back = [[16, 52, 6, 7, .3], [30, 38, 6, 5, 9], [40, 58, 6, 5, .1], [26, 66, 6.4, 5, 9], [14, 74, 4.4, 5, .3], [37, 80, 6, 5, 9], [90, 42, 6, 5, 9], [104, 34, 5, 4.4, .3], [108, 54, 6.4, 6, 9], [93, 60, 5, 5, .3], [118, 68, 4, 6, .1], [100, 74, 6, 4.6, 9], [86, 82, 5, 4.4, .1], [112, 86, 4.4, 4, 9]];
  const legs = [[14.6, 9, 12, -4], [23, -11, 24, 0], [30, 12, 26, 1], [41.4, -4, 40, 2]];
  const all = [...legs.map(([x, z, u]) => [x, z, u]), ...legs.map(([x, z, u]) => [129.6 - x, z, 129.6 - u])];
  const strands = [[[52, 45, 8], [64.5, 50.4, 5], [77, 45, 8]], [[52, 46, -8], [64.5, 51.4, -8], [77, 46, -8]], [[53, 81.6, 5], [64.5, 76.4, 3], [76, 81.6, 5]], [[52, 84.6, -6], [64.5, 79.4, -8], [77, 84.6, -6]]].map(c => chain(c.map(v => [...v, 1])));
  rim[id] = drawn(model, [
    [p => blend(blend(ball(p, [33.6, 62.6, 0], [28.6, 33.4, 25]), limb(p, [33, 62, 0], [97, 62, 0], 9, 9), 15), ball(p, [96.4, 61.4, 0], [28.6, 34.4, 25]), 15), p => {
      const [x, y, z] = p, mark = z > 0 ? eye(p) : undefined;
      if (mark === PAPER || mark && abs(x - 64.5) < 40 && abs(y - 63.4) < 8) return mark;
      if (z < 0 && abs(x - 64.5) < 17) { // the tear, and what still holds across it
        const w = (y - 63) * (1 - .3 * ((x - 64.5) / 17) ** 2);
        return abs(w) < 9 && (w + 40 + 1.4 * sin(x * .3)) % 3.6 < 1.3 ? PAPER : INK;
      }
      for (const [a, b, u, v, tone] of z > 0 ? front : back) {
        const s = (x - a) / u, t = (y - b) / v, lean = .5 * sin(a * 7 + b);
        if (max(abs(s + lean * t), abs(t - lean * s), .72 * (abs(s) + abs(t))) < .84) return tone === 9 ? PAPER : tone - .06;
      }
      return .86;
    }],
    [least(strands), () => INK, true],
    [p => { let d = Infinity; for (const [x, z, u] of all) d = min(d, limb(p, [x, 86, z * .8], [x, 104, z], 3, 2.6)); return d; }, () => .3],
    [p => { let d = Infinity; for (const [, z, u] of all) d = min(d, max(ball(p, [u, 110.6, z], [7, 6.4, 6]), p[1] - 110.6)); return d; }, () => INK]
  ]);
}

// ---- The bag, all gores, and what it lets down to find out ----
{
  const model = { at: [64.5, 64], tilt: 0, pen: BROAD, calm: 2 };
  const id = 'vesica-borax';
  const marks = worn(id, [[13, 92, 31, 109], [43, 68, 57, 90], [80, 67, 93, 78], [54, 115, 75, 121], [95, 103, 123, 120]], model);
  const creases = worn(id, [[74, 82, 98, 99]], model);
  const cuff = line([[42, 28], [50, 26], [56, 21], [60, 12]]);
  const strings = [[[37, 46, 4], [30, 60, 8], [26, 74, 11], [24, 86, 12]], [[48, 57, 14], [48, 66, 16]], [[67, 58, 6], [67, 70, 7], [63, 80, 8], [62.6, 93, 8]], [[82, 56, -10], [84.6, 64, -13]], [[92, 46, -6], [104, 53, -10], [110, 62, -12], [111.4, 80, -12], [109.6, 102, -12]]].map(c => chain(c.map(v => [...v, .9])));
  const fingers = [[[77, 74], [67.6, 81], 4.4, 3.6], [[79, 78], [73, 93.6], 4.6, 4.2], [[84, 80], [82, 98], 4.6, 4.4], [[90, 80], [90.6, 98], 4.6, 4.4], [[96, 77], [99, 92], 5, 4.4], [[96, 73], [104.4, 80], 5, 4]];
  rim[id] = drawn(model, [
    [p => ball(p, [64.5, 26.2, 0], [53.4, 22.8, 53.4]), p => {
      const a = atan2(p[0] - 64.5, p[2]) / (2 * PI) * 16 + .5, g = floor(a), u = (a - g) * 2 - 1;
      // It has been mended once, where nobody was looking
      if (p[2] < -20 && abs(p[0] - 74) < 8 && abs(p[1] - 25) < 7) return max(abs(p[0] - 74) - 6, abs(p[1] - 25) - 5) > 0 ? ((p[0] + p[1]) % 3 < 1.2 ? INK : PAPER) : .24;
      if (g & 1) return .06 + (p[1] > 32 ? .12 : 0);
      return u < -.72 && u > -.86 && p[1] > 8 && p[1] < 36 ? PAPER : INK;
    }],
    [p => max(hypot(p[0] - 64.5, p[2]) - 5.6, abs(p[1] - 4) - 2.6), () => INK],
    [p => max((hypot(p[0] - 64.5, p[2]) - cuff(p[1])) * .7, 42 - p[1], p[1] - 59.4), p => {
      const t = atan2(p[0] - 64.5, p[2]) / (2 * PI) * 28;
      return p[1] < 48 && p[1] > 46.6 || p[1] > 50 && p[1] < 57 && abs(t - Math.round(t)) < .12 ? PAPER : INK;
    }],
    [least(strings), () => INK, true],
    eyeball([22.4, 97.6, 12, 12.6], marks, -.05),
    [p => { const q = [p[0], p[1], 16 + (p[2] - 16) * 1.9]; return blend(limb(q, [49.6, 74, 16], [48.6, 87.6, 16], 9.8, 5), ball(p, [47, 79, 14], [6, 8, 6]), 2) * .6; }, p => (p[2] > 16 ? marks(p) : undefined) ?? -.24],
    [p => blend(limb(p, [64.4, 95.6, 8], [64.4, 113.8, 11], 4, 9), min(ball(p, [57, 115, 8], [6.8, 6.4, 6.4]), ball(p, [72, 115, 8], [6.8, 6.4, 6.4])), 3), p => (p[2] > 8 && p[1] > 113 && marks(p) === INK ? INK : undefined) ?? -.2],
    // The back of the hand has its cords
    [p => { let d = ball(p, [86.4, 74.6, -14], [17.4, 10.4, 6]); for (const [a, b, r, s] of fingers) d = blend(d, limb(p, [...a, -14], [...b, -13], r, s), 1.4); return d; }, p => {
      if (p[2] > -14) return (marks(p) ?? creases(p)) === INK ? INK : -.18;
      return fingers.some(([[x, y]], k) => k && k < 5 && p[1] < y + 2 && p[1] > y - 5 && abs(p[0] - x + (x - 86) * .06 * (y - p[1])) < .7) ? INK : -.1;
    }],
    [p => blend(blend(ball(p, [102.4, 109.6, -12], [9.4, 8.6, 6.4]), ball(p, [114.8, 109.6, -12], [9.2, 8.6, 6.4]), 3), ball(p, [108.6, 112.4, -12], [14, 9, 6.4]), 3), p => p[2] > -11 && marks(p) || .1]
  ]);
}

// ---- Five horns. A horn is hollow, and turns away from you as an ear does ----
{
  const model = { at: [64.5, 64], tilt: 0, pen: BROAD, calm: 2, scratch: true };
  const id = 'auris-troilite';
  const little = worn(id, [[19, 107, 28, 119]], model);
  function horn(from, d, table) {
    const k = hypot(...d), r = line(table), long = table.at(-1)[0];
    d = d.map(v => v / k);
    const read = p => {
      const o = [p[0] - from[0], p[1] - from[1], p[2] - from[2]], t = o[0] * d[0] + o[1] * d[1] + o[2] * d[2];
      return [t, hypot(o[0] - d[0] * t, o[1] - d[1] * t, o[2] - d[2] * t)];
    };
    const middle = from.map((v, i) => v + d[i] * long * .6), reach = long * .5 + table.at(-1)[1];
    return [within(middle, reach, p => {
      const [t, a] = read(p), w = r(t);
      return max((a - w) * .6, -t, t - long, min((w - 2.2 - a) * .6, t - long * .55)) * .9;
    }), p => {
      const [t, a] = read(p), w = r(t);
      if (a < w - 1.4) return t > long - 1.2 && a > w - 2.6 ? PAPER : INK;
      if (t > long - 1.8) return PAPER;
      return t % (long > 35 ? 5 : 4) < 1.1 ? INK : long === 36 ? .2 : -.12;
    }];
  }
  const toes = Array.from({ length: 7 }, (_, k) => [74.6 + 24.4 * sin(k / 7 * 2 * PI), 118, 24.4 * cos(k / 7 * 2 * PI)]);
  const skirt = line([[84, 13], [96, 13.6], [104, 17], [111, 23], [116, 25]]);
  rim[id] = drawn(model, [
    [p => min(blend(ball(p, [75.4, 60, 0], [19.6, 25.4, 19]), limb(p, [75, 70, 0], [75, 100, 0], 14, 13.4), 8), max((hypot(p[0] - 75, p[2]) - skirt(p[1])) * .75, 88 - p[1], p[1] - 114)),
      p => p[1] > 96 && p[1] < 112 && (p[1] - 97.6 + .6 * cos(atan2(p[0] - 75, p[2]) * 7)) % 4.6 < 1.1 ? PAPER : .88],
    horn([76, 70.6, 10], [-.93, -.09, .35], [[0, 6], [10, 8], [20, 10.8], [29, 14.4], [36, 20], [43, 28]]),
    horn([70.2, 38.4, 2], [-.55, -.72, .42], [[0, 4.6], [10, 5.4], [20, 7], [29, 9.6], [36, 12.4]]),
    horn([79.4, 36, -4], [.46, -.81, .36], [[0, 3.6], [10, 4.4], [20, 6.6], [27, 9.4], [32, 12]]),
    horn([90, 58, -3], [.93, .14, .32], [[0, 3.4], [6, 4], [12, 6.4], [17, 9.2]]),
    horn([85, 97, -4], [.93, .04, -.36], [[0, 3], [8, 3.6], [14, 5.4], [20, 7.6]]),
    [p => { let d = Infinity; for (const c of toes) d = min(d, ball(p, c, [9.4, 7.8, 9.4])); return max(d, p[1] - 125.4); }, () => -.2],
    [p => max(limb(p, [22, 113, 14], [22, 126, 14], 7.4, 8), p[1] - 125.4), p => p[2] > 14 && little(p) || .88],
    [p => max(hypot(p[0] - 64.5, p[2]) - 53, abs(p[1] - 125.6) - .7), () => INK, true]
  ]);
}

// ---- All mouths. The tongue comes up out of the first and round to look at the rest ----
{
  const model = { at: [64, 64], tilt: 0, pen: BROAD, calm: 2, scratch: true };
  const id = 'lingua-suevite';
  const face = worn(id, [[14, 28, 108, 120]], model), eye = worn(id, [[94, 39, 114, 58]], model);
  const open = [[66, 43, 20, 13.4, 0], [30.6, 58, 11.4, 9.8, -.5], [42.4, 86.6, 22, 16.6, -.1], [88, 89, 14, 18, 0], [62.4, 109, 14.4, 8.6, 0]], shut = [[63.4, 62, 10.6, 6], [94.4, 62.6, 9, 6]];
  const inside = ([x, y, a, b, t = 0], p) => { const u = p[0] - x, v = p[1] - y, c = cos(t), s = sin(t); return hypot((u * c + v * s) / a, (v * c - u * s) / b); };
  const tongue = chain([[66.6, 50, 20, 5.4], [66.6, 38, 26, 5.4], [69.4, 28, 25, 5.4], [75, 19, 22, 5.4], [83, 13.4, 18, 5.3], [92, 11.6, 15, 5.2], [101.6, 13.4, 14, 5.2], [109, 19.6, 15, 5], [112.8, 28, 17, 4.8], [111, 38, 20, 4.6]]);
  const warts = [[-.5, -.9, 5], [.35, -.5, 7], [-.75, .05, 6.4], [-.1, -.2, 4], [.8, .1, 4.6], [.25, .3, 6], [-.35, .55, 4.4], [1.05, -.45, 5.4], [.7, .7, 5.4], [-1.15, -.45, 4.4], [-.95, .62, 5], [.1, .75, 4], [.6, -.95, 4.4], [-.3, -.5, 3.6], [1.2, .3, 4.6], [-.5, .3, 3.4]]
    .map(([a, b, r]) => [60.8 + 43 * cos(b) * sin(a), 75.4 + 42.4 * sin(b), -38 * cos(b) * cos(a), r]);
  rim[id] = drawn(model, [
    [p => ball(p, [60.8, 75.4, 0], [45, 44.4, 40]), p => {
      const [x, y, z] = p;
      if (z > 0) {
        for (const m of open) if (inside(m, p) < 1) return face(p);
        for (const m of shut) if (inside(m, p) < 1) { const mark = face(p); if (mark) return mark; }
        }
      return z > 0 ? .5 : .62;
    }],
    // Its back is hide, and warted
    [p => { let d = Infinity; for (const [x, y, z, r] of warts) d = min(d, hypot(p[0] - x, p[1] - y, p[2] - z) - r); return d; }, () => .24],
    [tongue, () => .16],
    eyeball([103.4, 48.4, 21, 10.4], eye, -.05),
    [p => { let d = Infinity; for (const [x, y, z] of [[30, 114.6, 10], [60.4, 122, 21], [90.4, 114.6, 10]]) for (const k of [-1, 0, 1]) d = min(d, ball(p, [x + 7 * k, y, z + (k ? 0 : 2)], [3.5, 4.6, 5])); return d; }, () => .88]
  ]);
}

// ---- Six eyes and twelve bones. Each eye is joined to every other but the one across from it ----
{
  const model = { at: [59, 64], tilt: 0, pen: BROAD, calm: 2 };
  const id = 'reticulum-perovskite';
  const looks = worn(id, [[59, 15, 73, 30], [10, 40, 27, 59], [89, 40, 106, 59], [33, 65, 45, 79], [92, 66, 105, 80], [52, 102, 69, 116]], model);
  const nodes = [[66.4, 19.6, 0, 10], [60.6, 112.6, -12, 11.4], [15.6, 48.6, 1, 12.2], [102.2, 47.6, 12, 12.6], [101.4, 73, -20, 10.2], [37.4, 71.6, -18, 9.2]];
  const joined = [];
  for (const e of [0, 1]) for (let k = 2; k < 6; k++) joined.push([nodes[e], nodes[k]]);
  for (let k = 2; k < 6; k++) joined.push([nodes[k], nodes[k === 5 ? 2 : k + 1]]);
  rim[id] = drawn(model, [
    // The bone that is drawn passing under an eye has to bow to do it
    [least(joined.map(([a, b], k) => { const m = [0, 1, 2].map(i => (a[i] + b[i]) / 2); if (k === 4) m[2] = -18; return chain([[...a.slice(0, 3), 4.4], [...m, 2.5], [...b.slice(0, 3), 4.4]]); })), p => p[2] < -8 ? .24 : -.1],
    ...nodes.map(n => eyeball(n, looks, 0)),
    // The heart, hung in the middle of nothing
    [p => blend(blend(ball(p, [59.4, 61, -3], [7.4, 8, 6.4]), ball(p, [70.6, 60.6, -3], [7.6, 8, 6.4]), 1.6), limb(p, [65, 64, -3], [65, 73.6, -3], 8.6, 3), 3), () => .84],
    [chain([[62, 73, -5, 2.6], [59, 78, -5, 1.9], [59.4, 83, -4, 1.7], [62.6, 88, -3, .9]]), () => INK]
  ]);
}

// ---- A comb has two sides. This one is open and has someone at home in every cell; the other is sealed ----
{
  const model = { at: [62.5, 64], tilt: 0, pen: BROAD, calm: 2, scratch: true };
  const id = 'nidus-lonsdaleite';
  const cells = [[45.5, 36], [79.5, 36], [28.5, 65], [62.5, 65], [96.5, 65], [45.5, 94], [79.5, 94]];
  const hex = (x, y, r) => max(abs(x), abs(x) * .5 + abs(y) * .866) - r;
  const nearest = p => { let k = 0, best = Infinity; cells.forEach(([x, y], i) => { const d = hypot(p[0] - x, p[1] - y); if (d < best) { best = d; k = i; } }); return k; };
  const marks = worn(id, [[71, 26, 88, 47], [17, 51, 39, 80], [47, 54, 78, 78], [87, 55, 107, 75], [38, 84, 54, 107]], model);
  const own = worn(id, [[81, 91, 86, 97], [95, 91, 100, 97], [81, 108, 87, 115], [95, 108, 100, 115], [82, 97, 100, 110]], model);
  const arms = [[[96, 91, 15, 3.4], [100, 82.6, 17, 3.2], [108, 80, 15, 3.2], [114, 85, 11, 2.8], [117.4, 92, 8, 2.4]], [[101, 109, 17, 3.6], [107, 112.4, 17, 3.2], [113, 107, 13, 2.8], [117, 115, 9, 2.4]], [[79, 97, 19, 3.8], [68, 101, 21, 3.6], [62, 109, 20, 3.2], [60.4, 118, 17, 2.6]]].map(chain);
  const claws = [[117.4, 92, 8], [117, 116, 9], [60.4, 119, 17]].flatMap(([x, y, z]) => [-1, 0, 1].map(k => [[x, y, z], [x + 4 * k, y + (k ? 1.6 : 2.6), z + 1]]));
  rim[id] = drawn(model, [
    [p => {
      let out = Infinity, cell = Infinity;
      for (const [x, y] of cells) { const u = p[0] - x, v = p[1] - y; if (abs(u) < 40 && abs(v) < 44) { out = min(out, hex(u, v, 23)); cell = min(cell, hex(u, v, 14.4)); } }
      if (out === Infinity) return hypot(p[0] - 62.5, p[1] - 65) - 58;
      // Behind, each cap is a low dome of wax
      return max(out, p[2] - 12, -11 - p[2] - (cell < 0 ? 4 * min(1, -cell / 9) : 0), -max(cell, -2 - p[2])) * .9;
    }, p => {
      const k = nearest(p), [x, y] = cells[k], u = p[0] - x, v = p[1] - y, h = hex(u, v, 14.4);
      if (p[2] > 11) return h > 1.1 && h < 2.2 && u + v * .6 < 4 ? PAPER : INK;
      if (p[2] > -1.4 || p[2] > -8 && h < .4) return h < -.4 ? (k === 3 ? INK : -.3) : h < .6 ? [.1, .1, .1, INK, .4, .1, .4][k] : .88;
      if (p[2] > -10.4) return (p[2] + 40) % 5 < 1 ? PAPER : INK;
      if (h > 0) return h < 1.1 ? PAPER : INK;
      // Wax, smoothed round once; and one that somebody has begun to open from inside
      const r = hypot(u, v), a = atan2(v, u);
      if (k === 4) { const torn = r - 6 - 1.2 * sin(a + 2) - .8 * sin(a * 4 + 1) - .7 * sin(a * 11); return torn < 0 ? INK : torn < 1.4 ? PAPER : -.1; }
      return abs(r - 9 - .8 * sin(a * 2 + k * 2)) < .6 && sin(a + k * 1.7) > -.5 ? INK : -.1;
    }],
    // The brood
    [p => ball(p, [45.6, 37.6, 4], [5.8, 8.8, 6]), () => -.1],
    [p => ball(p, [79.4, 36.6, 4], [7.8, 9.8, 7]), p => p[2] > 5 && marks(p) || -.2],
    [chain([[32, 57, 5, 5.6], [24, 59, 5, 5.6], [22, 67, 4, 5.4], [26, 74, 4, 4.6], [35, 75, 4, 2.6]]), p => p[2] > 5 && marks(p) || -.2],
    [p => ball(p, [62.6, 65, 0], [14, 14, 10]), p => p[2] > 1 && marks(p) || INK],
    [p => ball(p, [96.6, 65, 3], [9.4, 9.4, 8]), p => p[2] > 4 && marks(p) || -.2],
    [p => ball(p, [45.6, 95, 4], [7.6, 11.4, 7]), p => p[2] > 5 && marks(p) || -.2],
    // The eldest, on its way out
    [p => ball(p, [90.6, 102.6, 16], [14.4, 16, 12]), p => p[2] > 16 && own(p) || .86],
    [least(arms), () => .86],
    [p => { let d = Infinity; for (const [a, b] of claws) d = min(d, limb(p, a, b, 1.8, 1)); return d; }, () => INK]
  ]);
}
