// What the bodies of the deep and the sky are built with, beyond the plain shapes.
// A model made here is written in the pixels of its own drawing: x and y are where a thing
// is drawn, z is how far it stands towards you.
import { drawing } from './drawing.mjs';
import { clamp, limb, INK, PAPER } from './shapes.mjs';
const { abs, cos, floor, hypot, max, min, sin, PI } = Math;

// Always the same toss for the same number
export const toss = (i, k = 0) => { const h = sin(i * 127.1 + k * 311.7) * 43758.5; return h - floor(h); };

// Parts written in the drawing's pixels, stood about the middle they turn on
export const drawn = (model, parts) => ({
  size: 128, tilt: 0, ...model,
  parts: parts.map(([f, paint, slight, pen]) => {
    const [x, y] = model.at, own = p => [p[0] + x, p[1] + y, p[2]];
    return [p => f(own(p)), p => paint(own(p)), slight, pen];
  })
});

// Far from a thing, the ball round it is near enough
export const within = (c, r, f) => p => {
  const d = hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r;
  return d > 3 ? d : f(p);
};

// The marks of the drawing itself, laid on whatever stands behind them: an eye, a mouth.
// Only for marks; a tone belongs to the lamp. Outside its boxes it answers nothing.
export function worn(id, boxes, model) {
  const ink = drawing(id), a = (model.tilt || 0) * PI / 180, c = cos(a), s = sin(a), mid = model.at[1];
  return p => {
    const x = floor(p[0]), y = floor((p[1] - mid) * c + p[2] * s + mid);
    for (const [l, t, r, b] of boxes) if (x >= l && x < r && y >= t && y < b) return ink[y * 128 + x] ? INK : PAPER;
  };
}

// A chain of limbs through [x, y, z, radius] …; gives the distance, and how far along it is
export const along = points => p => {
  let best = Infinity, at = 0;
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i], b = points[i + 1], d = limb(p, a, b, a[3], b[3]);
    if (d < best) { best = d; at = i; }
  }
  return [best, at];
};
export const chain = points => { const f = along(points); return p => f(p)[0]; };

// Whichever of several is nearest
export const least = fs => p => { let d = Infinity; for (const f of fs) d = min(d, f(p)); return d; };

// The line a thing stands on, drawn once and seen from every side: the edge of a flat round
export const ground = (x, y, a, b = a) => [
  p => max((hypot((p[0] - x) / a, p[2] / b) - 1) * min(a, b), abs(p[1] - y) - .9), () => INK, true];

// A flat blade from a to b, facing n. `wide` gives its half width at each part of its length
export function blade(a, b, n, wide, half) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], long = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  const lean = (n[0] * d[0] + n[1] * d[1] + n[2] * d[2]) / long;
  n = n.map((v, i) => v - lean * d[i]);
  const k = hypot(...n);
  n = n.map(v => v / k);
  return p => {
    const o = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
    const t = clamp((o[0] * d[0] + o[1] * d[1] + o[2] * d[2]) / long, 0, 1);
    const off = o[0] * n[0] + o[1] * n[1] + o[2] * n[2];
    const x = o[0] - d[0] * t - n[0] * off, y = o[1] - d[1] * t - n[1] * off, z = o[2] - d[2] * t - n[2] * off;
    return max(hypot(x, y, z) - wide(t), abs(off) - half);
  };
}

// A table read as a smooth line: [[at, value], …]
export function line(table) {
  return v => {
    if (v <= table[0][0]) return table[0][1];
    for (let i = 1; i < table.length; i++) if (v <= table[i][0]) {
      const [a, p] = table[i - 1], [b, q] = table[i];
      return p + (q - p) * (v - a) / (b - a);
    }
    return table.at(-1)[1];
  };
}

// Stone broken into facets: which seed is nearest, and how near the next one is
export const facets = seeds => p => {
  let a = Infinity, b = Infinity, which = 0;
  for (let i = 0; i < seeds.length; i++) {
    const s = seeds[i], d = hypot(p[0] - s[0], p[1] - s[1], p[2] - s[2]);
    if (d < a) { b = a; a = d; which = i; } else if (d < b) b = d;
  }
  return [which, b - a];
};

// How far a point is from the ink of the drawing, for a thing too ragged to describe: it is
// cut out of the drawing as from a sheet, and the sheet can then be bent. `keep` says which ink
export function cutout(id, keep) {
  const all = drawing(id), n = 128, ink = all.map((on, i) => on && keep(i % n, floor(i / n)) ? 1 : 0), R = 9;
  const far = Float64Array.from(ink, (on, i) => {
    let best = R * R;
    for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) {
      const x = i % n + u, y = floor(i / n) + v, there = x >= 0 && y >= 0 && x < n && y < n ? ink[y * n + x] : 0;
      if (there !== on) best = min(best, u * u + v * v);
    }
    return (on ? -1 : 1) * (Math.sqrt(best) - .5);
  });
  return (x, y) => {
    x = clamp(x - .5, 0, n - 1.001); y = clamp(y - .5, 0, n - 1.001);
    const i = floor(x), j = floor(y), u = x - i, v = y - j, k = j * n + i;
    return (far[k] * (1 - u) + far[k + 1] * u) * (1 - v) + (far[k + n] * (1 - u) + far[k + n + 1] * u) * v;
  };
}
