// Those who stand at the Thresholds: a boat, a loom, a doorway, a post, and the rest who keep a way in.
import { blend, ball, block, limb, outline, INK, PAPER, FINE, BROAD } from './shapes.mjs';
import { drawn, worn, within, chain, line, toss } from './build.mjs';
const { abs, atan2, cos, floor, hypot, max, min, sin, sqrt, PI } = Math;

export const thresholds = {};

const least = fs => p => { let d = Infinity; for (const f of fs) d = min(d, f(p)); return d; };
// Water, or the ground, as broken rings lying round what stands on it
const ripples = (y, rings) => [p => {
  let d = Infinity;
  const r = hypot(p[0] - 64, p[2]), a = atan2(p[2], p[0] - 64);
  // Each ring is broken into arcs, and near the end of one it is only as far as the end
  rings.forEach(([R, down, arcs], k) => {
    const step = 2 * PI / arcs, u = a / step + k * .37, off = max(0, abs(u - floor(u) - .5) - .36) * step * min(r, R);
    d = min(d, hypot(max(0, abs(r - R) - 1), p[1] - y - down, off));
  });
  return (d - .75) * .8;
}, () => INK, true];

// ---- The ferry. The water is all round it, and the one who poles stands behind the three ----
{
  const model = { at: [64, 66], tilt: 6, pen: BROAD, calm: 2, scratch: true };
  const id = 'portitor-lignite';
  const faces = worn(id, [[34, 80, 46, 88], [50, 74, 62, 79], [63, 87, 75, 91]], model);
  const eye = worn(id, [[76, 32, 96, 46]], model), hull = worn(id, [[17, 92, 38, 107]], model);
  const top = line([[4, 82], [10, 85], [16, 90], [24, 94], [36, 97.5], [50, 99.5], [64, 100.5], [90, 100], [100, 97], [108, 92], [116, 87], [124, 85]]);
  const low = line([[3, 85], [6, 93], [10, 99.5], [15, 104], [22, 107.5], [32, 110.5], [46, 113.5], [64, 114.5], [86, 114], [98, 111.5], [108, 108.5], [116, 105], [121, 100], [125, 88]]);
  const wide = x => 2.5 + 15.5 * sqrt(max(0, 1 - ((x - 64) / 61) ** 2));
  const boat = p => {
    const x = p[0], a = top(x), h = low(x) - a, w = wide(x);
    const shell = (hypot((p[1] - a) / h, p[2] / w) - 1) * min(h, w) * .75;
    return max(shell, (a - p[1]) * .8, 4 - x, x - 124);
  };
  const well = p => { const x = p[0], w = wide(x) - 3; return max(abs(p[2]) - w, p[1] - top(x) - 5, 16 - x, x - 112) * .7; };
  const riders = [[40, 86.5, 5, 7.4, 78], [55.5, 77, -4, 7.8, 68], [69, 91, 5, 6.9, 83]];
  thresholds[id] = drawn(model, [
    [p => max(boat(p), -well(p)), p => {
      const x = p[0], a = top(x), h = low(x) - a, v = (p[1] - a) / h, seen = p[2] > 0 && hull(p);
      if (seen !== undefined && seen !== false && hypot((x - 27) / 11, (p[1] - 99.5) / 7) < 1) return seen;
      if (well(p) < 1.2) return .4;
      if (v < .2) return -.35;
      if (v < .3) return INK;
      return v < .62 ? -.12 : .45;
    }],
    [chain([[9, 88, 0, 5], [6.2, 76, 0, 4.7], [5.8, 64, 0, 4.6], [8.6, 54, 0, 4.4], [15, 47.6, 2, 4], [22, 49, 4, 3.8], [26.4, 55, 6, 3.4], [24.5, 60.8, 8, 2.8], [16.5, 59.4, 9, 1.4]]), () => -.12],
    [chain([[112, 68, 0, 2], [117, 64.6, 0, 2.4], [122.3, 68.5, 0, 2.6], [124, 77, 0, 2.6], [122, 86, 0, 3], [115, 92, 0, 4]]), () => -.24],
    // The lantern hangs from the last of the curl, alight on all four sides
    [within([35, 56, 4], 16, p => min(limb(p, [24.5, 45, 4], [36.5, 45, 4], 1.1, 1.1), limb(p, [36.5, 45, 4], [36.5, 50, 4], .9, .9),
      max(max(abs(p[0] - 36.5), abs(p[2] - 4)) - 1.1 * (p[1] - 47), 47 - p[1], p[1] - 54) * .65, block(p, [36.5, 68.4, 4], [7.4, 1.6, 7.4], .3))), () => INK],
    [p => block(p, [36.5, 60.5, 4], [6, 7.2, 6], .3), p => {
      const u = abs(p[2] - 4) > abs(p[0] - 36.5) ? p[0] - 36.5 : p[2] - 4, v = p[1] - 62, r = hypot(u, v);
      return r < 3.4 && r > 1.7 || abs(u) < 1 && v < -2 && v > -6 || abs(u) > 5 ? INK : PAPER;
    }],
    [least(riders.map(([x, y, z, r, t]) => p => max(limb(p, [x, t + r, z], [x, 104, z], r, r + .6), p[1] - 103))), p => {
      const which = p[0] < 47.8 ? 0 : p[0] < 62.4 ? 1 : 2, mark = p[2] > riders[which][2] ? faces(p) : undefined;
      if (mark) return mark;
      if (which === 2) return INK;
      return p[1] > [92, 84][which] ? [.12, .34][which] : -.26;
    }],
    // The hood is a cowl with its mouth to the front: a rim, and dark, and one eye in the dark
    [p => blend(ball(p, [87, 41, 7], [16.4, 17.6, 12]), ball(p, [99, 37.5, -5], [18.4, 18.6, 17]), 5), p => {
      const r = hypot((p[0] - 87) / 16, (p[1] - 41) / 17.4);
      if (p[2] > 7 && r < 1.02) return eye(p) ?? (r < .8 ? INK : PAPER);
      return p[2] > 4 && r < 1.14 ? INK : .42;
    }],
    [chain([[85.5, 56, 1, 6.5], [87, 70, 0, 9], [94, 84, -1, 15], [97, 101, -1, 17]]), p => p[2] > 0 && abs(p[0] - 83.2 + (p[1] - 72) * .02) < .8 && p[1] > 62 ? PAPER : p[2] < -4 && sin(p[0] * .62) > .82 ? .3 : .84],
    [chain([[99, 67.5, 11, 8.6], [107, 61, 11, 7.2], [112.6, 57, 9, 3.4]]), () => -.1],
    [within([113.4, 51.6, 11], 7, p => ball(p, [113.4, 51.6, 11], [5.6, 4.8, 4.6])), p => abs((p[1] - 47.6) % 2.9 - 1.4) < .55 && p[2] > 11 && p[0] > 111 ? INK : PAPER],
    [p => limb(p, [124.2, 19, 1], [97.6, 120, 17.5], 1.25, 1.8), p => p[1] < 58 ? INK : PAPER],
    ripples(114, [[60, 0, 9], [46, 1, 7], [31, 2, 5]])
  ]);
}

// ---- The loom. Its warp hangs in two sheds, every other thread before and behind, each to its stone ----
{
  const model = { at: [64.5, 64], tilt: 0, pen: BROAD, calm: 2 };
  const id = 'textrix-chrysotile';
  const face = worn(id, [[54, 17, 76, 43]], model), cloth = worn(id, [[18, 76, 112, 114]], model), stone = worn(id, [[84, 117, 94, 126]], model);
  const fists = worn(id, [[33, 68, 41, 76], [89, 68, 96, 76], [10, 42, 15, 48], [115, 42, 120, 48]], model);
  const upper = line([[19, 77], [56, 77], [66, 85], [78, 90], [92, 96], [99, 99], [111, 99]]);
  const side = p => [64.5 - abs(p[0] - 64.5), p[1], p[2]];
  // The shed opens between the beam and the last row woven, and again below for the stones
  const shed = (x, y) => { const row = upper(x), t = (y - 43) / (row - 43); return y > 112 ? .9 * (y - 112) : t > 0 && t < 1 ? 6 * sin(PI * t) : 0; };
  thresholds[id] = drawn(model, [
    [p => {
      const k = Math.round((p[0] - 20.5) / 4), x = 20.5 + 4 * min(22, max(0, k));
      const z = (k & 1 ? 1 : -1) * shed(x, p[1]);
      return max(min(hypot(p[0] - x, p[2] - z), k > 0 ? hypot(p[0] - x + 4, p[2] + z) : 9, k < 22 ? hypot(p[0] - x - 4, p[2] + z) : 9) * .8 - .5, 42 - p[1], p[1] - 119);
    }, () => INK, true],
    [p => max(abs(p[0] - 64.5) - 45.5, upper(p[0]) - p[1], p[1] - 112.6, abs(p[2]) - 2.4) * .8, p => {
      const [x, y, z] = p;
      if (y < upper(x) + 1 || y > 111.4) return INK;
      if (abs(z) < 1.8) return y > 104 && y < 110 ? -.3 : .5;
      if (z > 0) return cloth(p);
      // On the wrong side the eyes are shut, and every colour is carried across
      if (y > 104) return y < 111 && abs(y - 107.5 - (floor(x / 3) & 1)) < .6 ? INK : y > 110.5 ? INK : PAPER;
      if (y < 91) return (y + (floor(x / 3) & 1)) % 4 < 1.6 ? INK : PAPER;
      const u = (x + 16) % 23.5 - 11.7;
      return abs(y - 96 - 4.5 * (1 - (u / 9) ** 2)) < .8 && abs(u) < 9 ? PAPER : INK;
    }],
    [p => { let d = Infinity; for (let k = 0; k < 6; k++) d = min(d, ball(p, [24.5 + 16 * k, 121, k & 1 ? 6 : -6], [5.2, 5, 5.2])); return d; },
      p => (abs(p[0] - 88.5) < 5.5 && (p[2] > -6 && stone(p) || INK)) || -.1],
    // The arms that are the beam
    [p => { const q = side(p); return min(chain([[62, 39, 0, 4.4], [40, 37.5, 0, 5], [26, 39, 0, 4], [15, 42, 0, 3.2]])(q), ball(q, [12, 44, 0], [6, 6.6, 6])); },
      p => { const q = side(p); return q[0] < 18 ? (p[2] > 0 ? fists(p) : undefined) ?? -.3 : -.2; }],
    // The arms that weave
    [p => { const q = side(p); return min(chain([[49, 47.5, 4, 4.2], [42, 50, 9, 4.2], [31, 56, 13, 4], [27.5, 62, 14, 3.4], [30, 67, 14, 3.4]])(q), ball(q, [34, 70.4, 14], [8.2, 8.2, 7])); },
      p => { const q = side(p); return hypot(q[0] - 34, q[1] - 70.4) < 8.6 ? (p[2] > 14 ? fists(p) : undefined) ?? -.3 : p[0] > 64 ? .02 : -.2; }],
    [within([54, 71, 16], 14, p => max(hypot(p[1] - 71, p[2] - 16) - 5.4 * sqrt(max(0, 1 - ((p[0] - 52) / 14) ** 2)), 42 - p[0]) * .7), p => p[2] > 16 && abs(p[1] - 71) < 2.4 && p[0] < 60 ? (abs(p[1] - 70.6) < .7 ? INK : PAPER) : INK],
    [chain([[64, 71, 16, .8], [72, 74, 16, .8], [80, 74, 15, .8], [88, 72, 14, .8]]), () => INK, true],
    // The hood, its plaits gathered under the chin and let down the back
    [p => min(blend(ball(p, [64.5, 25, 2], [22, 21.6, 20]), ball(p, [64.5, 44, 6], [16.4, 15.8, 15]), 10),
      p[2] < 4 ? limb(p, [64.5, 40, -10], [64.5, 57, -13], 9, 2.4) : 99), p => {
      const [x, y, z] = p;
      if (z > 4 && hypot((x - 64.5) / 11.4, (y - 29) / 14.4) < 1) return face(p) ?? PAPER;
      if (z > 4 && hypot((x - 64.5) / 13, (y - 29) / 16.4) < 1) return INK;
      if (y > 43 && z > -4) return (y + .028 * (x - 64.5) ** 2) % 4.6 < 1.7 ? PAPER : INK;
      if (z < -8 && abs(x - 64.5) < 10 && y > 42) return abs((y + abs(x - 64.5) * .9) % 6 - 3) < .9 ? PAPER : INK;
      const t = atan2(x - 64.5, z) / (2 * PI) * 22;
      return abs(t - Math.round(t)) < .17 && y > 9 ? PAPER : INK;
    }]
  ]);
}

// ---- The colossus. The doorway goes in; from behind it has been walled up ----
{
  const model = { at: [64.5, 64], tilt: 3, pen: BROAD, calm: 2 };
  const id = 'limen-travertine';
  const face = worn(id, [[43, 17, 87, 43]], model), dark = worn(id, [[45, 54, 84, 101]], model);
  const side = p => [64.5 - abs(p[0] - 64.5), p[1], p[2]];
  const arch = (p, r) => p[1] < 73 ? hypot(p[0] - 64.5, p[1] - 73) - r : abs(p[0] - 64.5) - r;
  const strata = (x, y) => {
    const t = (y + 1.2 * sin(x * .11) + 88) % 11;
    return t < 1 ? INK : t < 4 ? .22 : t > 6.4 && t < 7.4 && sin(x * .5 + floor(y / 11) * 2) > .1 ? INK : -.24;
  };
  const stones = (p, r0, r1) => {
    const x = p[0] - 64.5, y = p[1] - 73, r = y < 0 ? hypot(x, y) : abs(x);
    if (r < r0 || r > r1) return;
    const t = y < 0 ? atan2(y, x) / PI * 9 : y / 9;
    return abs(t - Math.round(t)) * (y < 0 ? r * .35 : 9) < .6 ? INK : -.3;
  };
  thresholds[id] = drawn(model, [
    // The trunk of it, with the way in cut as far as the back wall
    [p => max(min(max(arch(p, 27.5), p[1] - 113, abs(p[2] - 1) - 13), max(block(p, [64.5, 81, -5], [43, 40, 14], 14), p[1] - 113)),
      -max(arch(p, 20.4), 2 - p[2])), p => {
      const [x, y, z] = p;
      if (z > 0 && arch(p, 20.6) < 0 && z < 13.6) {
        if (z > 2.6) return INK;
        return dark(p) ?? INK;
      }
      if (z > 11) return stones(p, 20, 28) ?? strata(x, y);
      if (z < -15) {
        const ring = stones(p, 17, 24);
        if (ring !== undefined) return ring;
        if (arch(p, 17) < 0) { const row = floor(y / 8); return y % 8 < 1.1 || abs((x + (row & 1) * 6) % 12) < 1.1 ? INK : .1; }
      }
      return strata(x, y);
    }],
    [p => min(block(p, [64.5, 104.5, 7], [20, 2, 7.6], .4), block(p, [64.5, 110.5, 10], [21, 3.4, 8], .4), block(p, [64.5, 115.4, 11], [22, 2, 9], .4)), p => p[1] > 103.5 && p[1] < 106.5 || p[1] > 110 && p[1] < 113 ? INK : -.3],
    [p => block(p, [64.5, 24.8, 3], [25.4, 20.4, 19], 15), p => {
      const mark = p[2] > 10 ? face(p) : undefined;
      if (mark) return mark;
      return p[2] < 6 || p[1] < 16 ? strata(p[0], p[1] + 3) : p[1] > 42 ? -.1 : -.24;
    }],
    // Shoulder, elbow, and the fist on the knee
    [p => { const q = side(p); return blend(ball(q, [25, 51, 1], [14.5, 14, 14]), ball(q, [20, 68, 2], [12.6, 18, 13]), 6); },
      p => strata(p[0], p[1])],
    [p => block(side(p), [22, 89, 10.5], [11.8, 10.4, 11], 6), p => p[1] > 87 && p[2] > 12 && [15.5, 20.5, 26.5].some(x => abs(side(p)[0] - x) < .7) ? INK : -.3],
    [p => { const q = side(p); return block(q, [25, 101, 1], [15.5, 13, 13.5], 5); }, p => strata(p[0], p[1])],
    [p => { const q = side(p); return max(ball(q, [25, 120, 9], [19.6, 9.4, 14]), p[1] - 124.4); },
      p => p[1] > 117.5 && p[2] > 14 && [15.5, 22.5, 29.5, 36.5].some(x => abs(side(p)[0] - x) < .7) ? INK : -.3]
  ]);
}

// ---- The watcher. The cape is short before and long behind; the arms come round to rest on the stone ----
{
  const model = { at: [64.5, 64], tilt: 0, pen: BROAD, calm: 2, scratch: true };
  const id = 'vigil-dolerite';
  const face = worn(id, [[56, 9, 74, 22], [45, 18, 59, 29], [71, 18, 85, 29], [59, 26, 71, 35]], model);
  const joints = [69.5, 84, 95.5, 111];
  const hex = (p, r) => max(abs(p[2]), abs(p[0] - 64.5) * .866 + abs(p[2]) * .5) - r;
  const left = [[48, 37, 1, 5], [45, 48, 1, 5], [44.4, 62, 3, 4.8], [46, 76, 8, 4.4], [51, 86, 15, 4.6], [55, 91, 18, 4]];
  const right = [[81, 37, 1, 5], [83.4, 50, 1, 5], [84, 64, 3, 4.8], [83.4, 80, 8, 4.4], [80, 94, 15, 4.6], [76.5, 99, 18, 4]];
  const fingers = [[50, 89, 47.6, 108], [53, 91, 52, 109], [56, 92, 56, 107], [58, 91, 58.8, 102], [73, 98, 68, 108], [74.5, 101, 71.6, 115], [77.5, 102, 76.6, 119], [81, 99, 81.8, 118]];
  const cape = line([[33, 13], [40, 17], [50, 18.6], [62, 20], [90, 22]]);
  thresholds[id] = drawn(model, [
    [p => max(hex(p, 16.6 - max(0, p[1] - 119) * .8), 56 - p[1], p[1] - 125), p => {
      const [x, y] = p;
      if (joints.some((j, i) => abs(y - j) < .9)) return INK;
      const row = joints.filter(j => j < y).length, t = atan2(x - 64.5, p[2]);
      return abs(((t + PI) * 9 + 9 * row + 1.6 * sin(y * .9)) % 28 - 14) < .55 && y % 14 > 5 ? INK : -.06;
    }],
    [p => {
      const x = p[0] - 64.5, z = p[2], r = hypot(x, z), a = atan2(x, z);
      const hem = z > 0 ? 58.5 + 1.4 * cos(a * 7) : 58.5 - z * 1.7 + 1.4 * cos(a * 7);
      return max((r - cape(p[1]) - .7 * cos(a * 14)) * .75, 33 - p[1], p[1] - hem, 53 - p[1] > 0 ? -9 : 14 - r) * .8;
    }, p => { const t = atan2(p[0] - 64.5, p[2]) / (2 * PI) * 14; return abs(t - Math.round(t)) < .09 && p[1] > 41 ? PAPER : INK; }],
    [p => min(chain(left)(p), chain(right)(p)), () => .82],
    [p => { let d = Infinity; for (const [x, y, u, v] of fingers) d = min(d, limb(p, [x, y, 18], [u, v, 18], 1.6, .9)); return d; }, () => INK, true],
    // A broad brow and a small chin
    [p => blend(ball(p, [64.5, 19, 1], [23.4, 15.4, 19]), ball(p, [64.5, 32, 13], [5, 8.6, 6]), 11), p => {
      const mark = p[2] > 0 ? face(p) : undefined;
      return mark ?? (p[1] < 6.5 ? .2 : -.24);
    }]
  ]);
}

// ---- The beast. Its door stands ajar in the one side, and a horn curls on either ----
{
  const model = { at: [64, 64], tilt: 3, pen: BROAD, calm: 2, scratch: true };
  const id = 'excubitor-porphyry';
  const face = worn(id, [[13, 46, 40, 74]], model), room = worn(id, [[70, 48, 91, 84]], model);
  const horn = chain([[37, 39, 19, 3.6], [43, 33, 22, 4.8], [51, 31.4, 24, 5], [58.5, 34, 25, 4.8], [62, 41, 25, 4.2], [59, 47.6, 25, 3.6], [53, 48, 25, 3], [50.4, 43, 26, 2.3], [54, 40.4, 27, 1.6]]);
  const arch = (p, r) => p[1] < 58 ? hypot(p[0] - 80.5, p[1] - 58) - r : abs(p[0] - 80.5) - r;
  const both = p => [p[0], p[1], abs(p[2])];
  // Pale crystals, each with its shaded side, lying anyhow in the black
  const crystal = p => {
    const at = [0, 1, 2].map(i => floor(p[i] / 13)), k = at[0] * 7 + at[1] * 31 + at[2] * 17;
    if (toss(k, 1) < .68) return .86;
    const u = p[0] - (at[0] + .35 + .3 * toss(k, 2)) * 13, v = p[1] - (at[1] + .35 + .3 * toss(k, 3)) * 13, w = p[2] - (at[2] + .5) * 13;
    const lean = toss(k, 4) - .5, a = u + v * lean, b = v - u * lean;
    if (max(abs(a) / 4.4, abs(b) / 3.8, abs(w) / 6.4) > 1) return .86;
    return b < 1 ? PAPER : .22;
  };
  const mane = p => {
    const a = atan2(p[1] - 54, p[2] + .4 * (p[0] - 30)) * 2.55, b = (p[0] + .2 * p[1]) / 8, row = floor(b);
    const u = a + (row & 1) * .5, x = u - floor(u) - .5, y = b - row - .5, r = hypot(x, y);
    return r > .27 && r < .42 ? PAPER : INK;
  };
  const near = [[50, 106, 14, 13.4], [106, 106, 12, 14]], far = [[29, 100, -13, 9], [83, 100, -15, 9.4]];
  thresholds[id] = drawn(model, [
    [p => max(blend(ball(p, [86, 63, 0], [37.4, 45, 29]), blend(limb(p, [50, 82, 12], [50, 110, 14], 14, 12.6), limb(p, [107, 74, 8], [106, 110, 12], 15, 14), 2), 5), p[1] - 112,
      -max(arch(p, 10), abs(p[1] - 60) - 24, 21 - p[2])), p => p[2] > 16 && p[2] < 26 && arch(p, 10.4) < 0 && p[1] < 84 ? (p[2] < 21.8 ? room(p) : undefined) ?? INK : crystal(p)],
    [p => { let d = Infinity; for (const [x, , z, r] of far) d = min(d, limb(p, [x, 78, z], [x, 108, z], r + 1, r)); return d; }, () => .3],
    // Head and mane, and the face let into it
    [p => ball(p, [33, 54, 0], [28, 30, 24]), p => {
      const e = hypot((p[0] - 29.5) / 18.6, (p[1] - 58) / 21.6);
      if (p[2] > 0 && e < 1) return face(p) ?? (p[0] > 40 || p[1] > 74 ? .02 : -.3);
      const on = p[0] < 33 ? hypot((p[1] - 65) / 12, p[2] / (p[2] > 0 ? 19 : 12)) : 2; // the muzzle, seen end on
      if (on < 1) return -.24;
      return (p[2] > 0 ? e < 1.13 : on < 1.14) ? INK : mane(p);
    }],
    [p => ball(p, [20, 66, 6], [9, 8.4, 10]), p => p[2] > 6 && face(p) || -.24],
    [p => ball(p, [10, 62.6, 10], [6, 6, 7]), p => hypot(p[0] - 8.6, p[1] - 60.6) < 1.4 ? PAPER : INK],
    [p => horn(both(p)), p => sin(atan2(p[1] - 42, p[0] - 52) * 9) > .9 ? INK : -.3],
    // The frame, its sill, and the leaf swung out on its hinge
    [p => max(arch(p, 15.6), p[1] - 83, abs(p[2] - 25) - 5.4, -arch(p, 10)), p => {
      const x = p[0] - 80.5, y = p[1] - 58, t = y < 0 ? atan2(y, x) / PI * 7 : y / 8;
      return abs(t - Math.round(t)) * (y < 0 ? 5.6 : 8) < .6 ? INK : -.3;
    }],
    [p => block(p, [77.5, 85, 25.4], [16, 2, 6.4], .3), () => -.3],
    [p => {
      const c = .34, s = .94, x = p[0] - 71, z = p[2] - 30.5, u = x * c + z * s, w = z * c - x * s;
      return max(-u, u - 14, abs(w) - 1, 48 + .26 * (u - 7) ** 2 * .3 - p[1], p[1] - 82) * .9;
    }, p => p[1] % 11 < 1 ? INK : .1],
    [p => { let d = Infinity; for (const [x, , z] of near) d = min(d, max(ball(p, [x === 50 ? 47 : 106, 117, z + 1], [16.4, 7.6, 12]), p[1] - 121)); return d; },
      p => p[1] > 114.5 && p[2] > 18 && [38.5, 46.5, 53.5, 98.5, 105.5, 112.5].some(x => abs(p[0] - x) < .7) ? INK : -.3],
    [p => { let d = Infinity; for (const [x, , z] of far) d = min(d, max(ball(p, [x - 3, 112.5, z], [10, 7, 9.4]), p[1] - 118)); return d; }, () => .22],
    ripples(122.4, [[55, 0, 3], [42, 1.4, 4]])
  ]);
}

// ---- The stag. The lightning goes back as well as up, and the cloak has no hem ----
{
  const model = { at: [64, 64], tilt: 0, pen: BROAD, calm: 2 };
  const id = 'cervus-fulgurite';
  const face = worn(id, [[49, 42, 79, 67], [56, 83, 72, 96]], model), ear = worn(id, [[25, 47, 43, 55], [85, 47, 103, 55]], model);
  const side = p => [64 - abs(p[0] - 64), p[1], p[2]];
  const glass = [
    [[54, 40, -2, 3], [48, 35.4, -5, 3.4], [40, 34.4, -9, 3.3], [32, 34.4, -9, 2.8], [25, 39, -5, 2.2], [21, 45, -1, 1.8], [15, 50, 3, 1.3]],
    [[49, 35, -4, 3], [49.6, 27, -10, 2.6], [54.6, 20.6, -14, 2.4], [52, 14, -12, 2], [57, 10, -9, 1.4]],
    [[48.6, 28, -9, 2.6], [41, 23, -3, 2.3], [34, 19, 3, 2], [28, 15.4, 7, 1.4]], [[38, 21, 0, 2], [39, 14, 6, 2], [31, 10, 10, 1.4]],
    [[32, 34, -9, 2.6], [30.4, 27.4, -15, 2.4], [21.6, 23.4, -19, 2.2], [20.4, 16, -21, 1.8], [16, 12.4, -22, 1.3]], [[22, 24, -19, 1.8], [11, 25.4, -14, 1.3]],
    [[25, 38.6, -5, 2], [16, 35.6, 3, 1.8], [10, 37.4, 6, 1.2]]
  ].map(chain);
  const flames = [[10, 50.4, 5], [56.6, 5.6, -7], [30.4, 5.6, 11], [12.6, 9, -22], [5.8, 37.4, 7]];
  const wide = line([[76, 4], [79, 17], [84, 25], [90, 33.4], [98, 39], [106, 42.6], [114, 46.4], [122, 49.6], [127, 51]]);
  const cloak = p => (hypot(p[0] - 64, (p[2] + 4) * 1.42) - wide(p[1])) * .55;
  const hair = p => {
    const a = atan2(p[0] - 64, p[2] + 4), row = floor((p[1] - 76) / 9), v = (p[1] - 76) / 9 - row;
    const n = 11 + 2 * row, u = a / (2 * PI) * n * 2 + (row & 1) * .5, w = abs(u - floor(u) - .5 - .24 * (v - .5));
    return w < .27 * (1 - abs(v - .5) * 1.5) ? 1 : 0;
  };
  thresholds[id] = drawn(model, [
    [p => max(cloak(p), 76 - p[1], p[1] - 100), p => hair(p) ? PAPER : .86],
    [p => max(cloak(p), 99.6 - p[1], p[1] - 125.6), p => p[1] < 109 && hair(p) ? PAPER : p[1] < 106 ? 2.75 : p[1] < 117 ? 2.5 : 2.25, false, []],
    [p => limb(p, [64, 60, -8], [64, 88, -8], 11, 14), p => hair(p) ? PAPER : .3],
    [p => blend(ball(p, [64, 54, 0], [18, 16, 16]), blend(limb(p, [64, 62, 6], [64, 82, 21], 13, 9.6), ball(p, [64, 88.4, 24], [9.6, 9.4, 9.6]), 3), 8),
      p => (p[2] > 4 ? face(p) : undefined) ?? (p[1] > 84 && p[1] < 92 && p[2] > 26 ? INK : -.2)],
    [p => {
      const q = side(p), u = (q[0] - 33.4) * .985 + (q[1] - 50.6) * .17, v = (q[1] - 50.6) * .985 - (q[0] - 33.4) * .17;
      return ball([u, v, p[2] + 4 + .16 * u], [0, 0, 0], [14.4, 7.6, 4.4]);
    }, p => p[2] > -3 && ear(p) || -.16],
    [p => { const q = side(p); let d = Infinity; for (const f of glass) d = min(d, f(q)); return d; }, p => sin(p[1] * .9 + p[0] * .55 + p[2] * .5) > .5 ? -.3 : INK, false, BROAD],
    [p => {
      const q = side(p); let d = Infinity;
      for (const [x, y, z] of flames) d = min(d, ball(q, [x, y + .8, z], [2.6, 2.6, 2.6]), limb(q, [x, y, z], [x + .4, y - 3.6, z], 1.8, .5));
      return d;
    }, () => PAPER, true, FINE]
  ]);
}

// ---- The bearer. A house has a front, two sides, and a back like any other ----
{
  const model = { at: [64, 64], tilt: 3, pen: BROAD, calm: 2 };
  const id = 'baiulus-dunite';
  const face = worn(id, [[17, 56, 35, 67], [18, 71, 30, 75]], model), front = worn(id, [[67, 20, 79, 30], [82, 10, 91, 29], [95, 23, 104, 30], [110, 30, 118, 37]], model);
  const homes = [[72.6, 31, 8, 6.6, 11, 11.6, 8.6], [86.2, 30, -5, 5, 20, 3, 6.6], [99, 30.5, 9, 5, 8.5, 15.4, 6.8], [113.6, 37.6, -1, 4.8, 8.6, 21.6, 7]];
  const wave = (x, z) => 1.6 * sin(x * .085 + z * .07) + .8 * sin(z * .16);
  const shape = p => (hypot((p[0] - 84) / 38.4, (p[1] - 58.6) / 28.6, p[2] / 27) - 1) * 25;
  const strap = chain([[8.6, 57, 0, 1.8], [13, 54, 7, 2.2], [22, 49.4, 9.4, 2.4], [34, 46.8, 10, 2.4], [48, 44.6, 13, 2.4], [62, 41.4, 19, 2.4], [74, 41, 24, 2]]);
  const roots = [[[98, 85, 6], [99, 89, 7], [98, 93, 7]], [[103, 83, 3], [107.4, 90, 4], [104.6, 97, 3]], [[112, 78, 0], [118, 85, 1], [116.4, 92, 1]],
    [[92, 84, -10], [90, 91, -13], [93, 96, -13]], [[80, 84, -14], [77, 91, -17], [79, 95, -17]], [[106, 80, -9], [110, 87, -12], [108, 92, -12]]].map(r => chain(r.map((v, i) => [...v, 1.3 - .3 * i])));
  thresholds[id] = drawn(model, [
    [p => max(shape(p), 30 - p[1]) * .9, p => {
      const y = p[1] - wave(p[0], p[2]);
      if (y < 40.6) return -.26;
      const t = (y - 40.6) % 13;
      return t < 6.6 ? INK : t < 9 ? .24 : -.24;
    }],
    [p => { let d = Infinity; for (const [x, y, z, w, h] of homes) d = min(d, block(p, [x, y - h / 2 + 1, z], [w, h / 2 + 1, w * .8], .2)); return d; }, p => {
      let k = 0;
      homes.forEach((h, i) => { if (abs(p[0] - h[0]) <= abs(p[0] - homes[k][0])) k = i; });
      const [x, y, z, w, h] = homes[k];
      if (p[2] > z + w * .8 - .5) return front(p) ?? -.3;
      const u = abs(p[0] - x) > w - .4 ? p[2] - z : p[0] - x;
      return abs(u) < 1.4 && abs(p[1] - y + h * .6) < 1.8 ? INK : -.2;
    }],
    [p => {
      let d = Infinity;
      for (const [x, y, z, w, h, apex, eave] of homes) {
        const low = y - h, t = (p[1] - apex) / (low - apex);
        d = min(d, max(max(abs(p[0] - x), abs(p[2] - z)) - eave * max(0, t), apex - p[1], p[1] - low) * .6);
      }
      return d;
    }, () => INK],
    [p => { let d = Infinity; for (const [x, y, z, h, r] of [[59.6, 34, 12, 13.6, 3.8], [52.6, 38, -4, 10, 3.6], [80, 31, -14, 12, 3.6], [101, 33, -12, 11, 3.4]]) d = min(d, max(hypot(p[0] - x, p[2] - z) - r * (p[1] - y + h) / h, p[1] - y) * .85); return d; }, () => INK],
    [p => min(hypot(hypot(p[0] - 65, p[1] - 5.6) - 2.4, p[2] - 8), hypot(hypot(p[0] - 70.4, p[1] - 9.6) - 1.8, p[2] - 8)) - .55, () => INK, true],
    [p => { let d = Infinity; for (const f of roots) d = min(d, f(p)); return d; }, () => INK, true],
    // The bent back, the head held down under the strap, the ear and the beard
    [p => blend(ball(p, [61, 72, 0], [19.4, 25.6, 20]), ball(p, [73, 84, -3], [9, 14, 13]), 5), p => p[0] + .5 * p[1] > 106 ? .5 : .1],
    [p => ball(p, [32, 61.4, 3], [21, 15.4, 15.6]), p => (p[2] > 4 ? face(p) : undefined) ?? (p[0] > 42 ? .1 : p[2] < 0 && sin(p[0] * .8 + p[1] * .3) > .75 ? INK : -.26)],
    [p => ball(p, [12.6, 65, 5], [6.4, 6.8, 6.4]), () => -.24],
    [p => ball(p, [50.4, 69, 18], [6.6, 9.4, 4.4]), p => hypot(p[0] - 51, p[1] - 67) < 2.4 && p[2] > 20 ? .3 : -.24],
    [p => limb([p[0], p[1], p[2] * .92], [33, 80, 6], [33, 109, 8], 14.4, 2.6), p => {
      const t = atan2(p[0] - 33, p[2] - 7) / (2 * PI) * 17;
      return abs(t - Math.round(t)) < .16 && p[1] > 74 && p[1] < 104 ? PAPER : INK;
    }],
    [p => { const q = [p[0], p[1], abs(p[2])]; return strap(q); }, p => p[0] % 5 < 1.6 && p[0] > 14 ? PAPER : INK],
    [chain([[50, 80, 6, 6], [36, 90, 0, 5], [22, 95, 1, 4.6]]), () => .1],
    [p => block(p, [13.8, 95, 4], [7, 6.4, 6], 3.4), p => p[2] > 6 && p[0] < 14 && [93.4, 97.4].some(y => abs(p[1] - y) < .6) ? INK : -.3],
    [chain([[14.6, 121.4, 2, 2.4], [12, 96, 3, 2.1], [11.4, 60, 3, 1.7], [11, 40, 2, 1.8], [8.6, 34.4, 1, 3.6], [6.6, 28.6, 0, 1.6]]), () => INK],
    // One leg forward and one back
    [chain([[60, 90, 11, 10.6], [54, 98, 12, 8.6], [52, 111, 12, 7.6]]), p => p[1] > 98 ? .14 : -.1],
    [p => max(ball(p, [51, 119, 14], [14.6, 9, 9.6]), p[1] - 122), p => p[1] > 117.5 && p[2] > 17 && [43.5, 48.5, 53.5].some(x => abs(p[0] - x) < .6) ? INK : -.26],
    [p => min(limb(p, [80, 84, -9], [92, 110, -9], 10, 6.6), max(ball(p, [90, 118.4, -8], [11.4, 8, 9]), p[1] - 122)), () => .88],
    ripples(122.4, [[53, 0, 3], [40, 1.6, 4]])
  ]);
}

// ---- The key. Its bow is a lens with the eye on one side, and on the other only the keyhole ----
{
  const model = { at: [62.5, 64], tilt: 6, pen: BROAD, calm: 2, scratch: true };
  const id = 'claviger-hematite';
  const eye = worn(id, [[50, 20, 77, 35]], model);
  const bit = [[70, 71], [78, 71], [78, 76], [82, 76], [82, 71], [92, 71], [92, 77], [99, 77], [99, 83], [86, 83], [86, 88], [99, 88], [99, 95], [93, 95], [93, 100], [70, 100]];
  const hoop = (p, x, y, z, R, r) => hypot(hypot(p[0] - x, p[1] - y) - R, p[2] - z) - r;
  const small = (x, y, z, long) => p => min(hoop(p, x, y, z, 2.6, 1.2), block(p, [x, y + 3 + long / 2, z], [.95, long / 2, .95], .2),
    block(p, [x + 2.6, y + 1.4 + long, z], [2, .9, .8], .2), block(p, [x + 2.2, y - 2 + long, z], [1.6, .9, .8], .2));
  const keys = [small(22, 101, 8, 12), small(30.5, 105, 11, 14), small(39, 100.6, 14, 10)];
  const round = (p, y0, y1, r) => max(hypot(p[0] - 62.5, p[2]) - r, y0 - p[1], p[1] - y1);
  const shine = p => { const t = atan2(p[0] - 62.5, p[2]); return t > -.62 && t < -.44 || abs(abs(t) - 2.6) < .07 ? PAPER : .8; };
  thresholds[id] = drawn(model, [
    [p => ball(p, [62.5, 26.8, 0], [23, 23.4, 14]), p => {
      const r = hypot(p[0] - 62.5, p[1] - 27.4), front = p[2] > 0;
      if (front && r < 13.6) { const mark = eye(p); if (mark) return mark; }
      if (front) return abs(r - 17.2) < .8 || abs(r - 20.6) < .6 && p[0] + p[1] < 92 ? PAPER : INK;
      const hole = min(hypot(p[0] - 62.5, p[1] - 23) - 3.6, max(abs(p[0] - 62.5) - 1.2 - .22 * (p[1] - 25), 25 - p[1], p[1] - 34));
      return hole < 0 ? INK : hole < 5.4 ? -.3 : hole < 6.8 ? INK : abs(r - 19.4) < .7 ? PAPER : .8;
    }],
    [p => { const u = 27.6 - abs(p[0] - 62.5); return max(hypot(p[1] - 27.4, p[2]) - 1.05 * min(6, u), -u) * .7; }, () => INK],
    [p => ball(p, [62.5, 3.8, 0], [3, 3, 3]), () => PAPER],
    [p => min(round(p, 48, 53, 13.4), round(p, 53.4, 58, 11.6), round(p, 104, 109, 12.6)), p => abs(p[1] - 53.2) < .8 ? INK : -.22],
    [p => round(p, 57, 116, 9.6), shine],
    [p => max(outline(p[0], p[1], bit), abs(p[2]) - 3.4, 2.4 - hypot(p[0] - 77.6, p[1] - 81), -max(abs(p[1] - 92) - 1.2, abs(p[0] - 81) - 8)), () => .86],
    [p => ball(p, [62.5, 120, 0], [31.6, 5.4, 31.6]), () => INK],
    [p => ball(p, [62.5, 118, 0], [10, 7.4, 10]), p => abs(p[1] - 113.6) < .8 || abs(hypot(p[0] - 62.5, p[2]) - 8.4) < .8 ? PAPER : INK],
    // One arm up, one down with the ring
    [p => min(chain([[70, 60, 2, 2.6], [81, 60.4, 6, 2.7], [89.6, 56, 9, 2.7], [95.4, 48, 11, 2.5], [96.6, 41, 12, 2.1]])(p), chain([[55, 60, 2, 2.4], [44, 62.6, 6, 2.5], [36, 69, 9, 2.4], [32, 76, 11, 2.1]])(p)), p => p[0] > 62 && p[1] > 56 ? .1 : -.24, false, FINE],
    [p => {
      let d = min(block(p, [96.6, 37.8, 12], [4, 3, 1.6], 1.2), limb(p, [99, 39, 12], [101, 37, 12], 1.3, 1));
      for (let k = 0; k < 4; k++) d = min(d, limb(p, [93.4 + 2 * k, 37, 12], [93.2 + 2 * k, 33.8 + (k % 3 ? -.4 : .4), 12], 1, .9));
      return min(d, block(p, [30.4, 79.8, 11], [4.4, 3, 3], 1.4));
    }, p => p[2] > 12 && (p[1] < 37.6 && abs((p[0] - 92.4) % 2 - 0) < .5 || p[1] > 79 && p[0] < 50 && abs((p[0] - 27) % 2.4) < .7) ? INK : -.3, false, FINE],
    [p => hoop(p, 30.4, 91.4, 11, 8.6, 1.4), () => INK, false, FINE],
    [p => { let d = Infinity; for (const f of keys) d = min(d, f(p)); return d; }, () => INK, false, FINE]
  ]);
}
