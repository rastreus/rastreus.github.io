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
// From 2 to 3 it is a tone of its own, 0 to 1, for what gives light instead of taking it.
const INK = 9, PAPER = -9;

// The pen. A line is as wide as the drawing has it: one pixel, two, or, where the drawing
// is ruled in thin leaves, two at the sides and one between them
const FINE = [[1, 0], [-1, 0], [0, 1], [0, -1]], RULED = [...FINE, [2, 0], [-2, 0]];
const BROAD = [...RULED, [1, 1], [-1, 1], [1, -1], [-1, -1], [0, 2], [0, -2]];

export { clamp, smooth, blend, ball, block, limb, outline, slab, INK, PAPER, FINE, RULED, BROAD };
