// Cuts the turning creatures. Each is one solid, described by layer, and every view of it is
// a slice of that same solid under the same lamp, so nothing can drift between two views.
//   node views.mjs [id …]      by hand; no packages. Writes game/web/views/<id>.png:
// one bit a pixel, the views stacked from the resting pose round, a whole revolution.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { drawing } from './views/drawing.mjs';
export { drawing };
import { clamp, INK, PAPER, BROAD } from './views/shapes.mjs';
import { shallows } from './views/shallows.mjs';
import { stone } from './views/stone.mjs';
import { sky } from './views/sky.mjs';
export { knot } from './views/stone.mjs';

import { reef } from './views/reef.mjs';
import { chert } from './views/chert.mjs';
import { deep } from './views/deep.mjs';
import { vault } from './views/vault.mjs';
import { grown } from './views/grown.mjs';
import { thresholds } from './views/thresholds.mjs';
import { rim } from './views/rim.mjs';
import { backStep } from './views/back-step.mjs';
import { spareRoom } from './views/spare-room.mjs';
export const MODELS = { ...reef, ...chert, ...shallows, ...stone, ...deep, ...sky, ...grown, ...vault, ...thresholds, ...rim, ...backStep, ...spareRoom };
export const VIEWS = 48;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

const { abs, cos, hypot, max, min, sin, sqrt, PI } = Math;

// ---- The one lamp, the one lens ----
const LAMP = (v => v.map(n => n / hypot(...v)))([-0.6, -0.7, 0.42]);

export function cut(model, view) {
  const n = model.size, K = model.looks || 2; // two by two looks a pixel, three by three for the small one
  const phase = view / VIEWS * 2 * PI;
  const angle = model.sample ? model.sample(phase, model.rest) : phase;
  const degrees = model.sample ? angle * 180 / PI : view / VIEWS * 360;
  const a = -(degrees + (model.rest || 0)) * PI / 180, ca = cos(a), sa = sin(a);
  const parts = model.sections ? [] : typeof model.parts === 'function' ? model.parts(angle) : model.parts;
  const ct = cos(model.tilt * PI / 180), st = sin(model.tilt * PI / 180);
  // From the picture into the creature
  const turn = (x, y, z) => { const y1 = y * ct - z * st, z1 = z * ct + y * st; return [x * ca + z1 * sa, y1, z1 * ca - x * sa]; };
  const lamp = turn(...LAMP), ahead = turn(0, 0, -1);
  const field = p => { let d = Infinity; for (const [f] of parts) d = min(d, f(p)); return d; };
  const part = new Int8Array(n * n).fill(-1), depth = new Float64Array(n * n).fill(1e3), tone = new Float64Array(n * n), mark = new Uint8Array(n * n);
  const far = n * 0.75;
  function look(px, py, from = 0) {
    const o = turn(px - model.at[0], py - model.at[1], far);
    for (let t = from, i = 0; t < 2 * far && i < 160; i++) {
      const p = [o[0] + ahead[0] * t, o[1] + ahead[1] * t, o[2] + ahead[2] * t];
      const d = field(p);
      if (d < 0.02) {
        const e = 0.05, dx = field([p[0] + e, p[1], p[2]]) - d, dy = field([p[0], p[1] + e, p[2]]) - d, dz = field([p[0], p[1], p[2] + e]) - d;
        const k = hypot(dx, dy, dz) || 1;
        let which = 0, best = Infinity;
        parts.forEach(([f], i) => { const v = f(p); if (v < best) { best = v; which = i; } });
        const lit = (dx * lamp[0] + dy * lamp[1] + dz * lamp[2]) / k;
        const paint = parts[which][1](p);
        return [which, t, paint === INK ? 1 : paint === PAPER ? 0 : paint >= 2 ? paint - 2 : clamp(0.55 - 0.9 * lit + paint, 0, 1), abs(paint) === 9];
      }
      t += max(d * 0.8, 0.02);
    }
  }
  if (model.sections) model.sections(-a, LAMP, part, depth, tone, mark);
  else for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, mid = look(x + 0.5, y + 0.5);
    if (!mid) continue;
    part[i] = mid[0]; depth[i] = mid[1];
    if (mid[3]) { tone[i] = mid[2]; mark[i] = 1; continue; } // a mark is a mark
    let sum = 0, seen = 0;
    for (let v = 0; v < K; v++) for (let u = 0; u < K; u++) {
      const s = look(x + (u + 0.5) / K, y + (v + 0.5) / K, model.calm ? max(0, mid[1] - 6) : 0); // the middle has found the way
      if (s && s[0] === mid[0] && !s[3]) { sum += s[2]; seen++; }
    }
    tone[i] = seen ? sum / seen : mid[2];
  }
  // Five tones, each a clean weave of the same screen
  const level = tone.map(t => 4 * Math.round(t * 4));
  // On a tight curve the lamp grazes and the tones fray. A calm solid takes the tone most of
  // its neighbours have; marks are never touched
  for (let k = 0; k < (model.calm || 0); k++) {
    const before = level.slice();
    for (let i = 0; i < n * n; i++) if (part[i] >= 0 && !mark[i]) {
      const votes = [0, 0, 0, 0, 0], x = i % n, y = (i - x) / n;
      for (let v = max(0, y - 2); v <= min(n - 1, y + 2); v++) for (let u = max(0, x - 2); u <= min(n - 1, x + 2); u++) {
        const j = v * n + u;
        if (part[j] === part[i] && !mark[j]) votes[before[j] / 4] += j === i ? 1.5 : 1;
      }
      level[i] = 4 * votes.indexOf(max(...votes));
    }
  }
  const ink = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    if (part[i] < 0) continue;
    // An edge is drawn once: on the last pixel of a thing, or where it passes behind another.
    // Only a break in the depth is an edge; a face that leans steadily away is not.
    // A thread or a speck, the third word of its part, is too slight to be drawn round
    // A fourth is a pen of its own, finer than the rest, or none for what fades into light
    // Where one black thing passes before another the line between is scratched out white, if the model asks
    let edge = false, scratch = false;
    for (const [u, v] of parts[part[i]]?.[3] || model.pen || BROAD) {
      const j = (y + v) * n + x + u, k = (y - v) * n + x - u;
      if (x + u < 0 || y + v < 0 || x + u >= n || y + v >= n || part[j] < 0) edge = true;
      else if (!parts[part[j]]?.[2] && depth[i] - depth[j] > 2.5 && (part[k] < 0 || depth[i] - depth[j] - abs(depth[k] - depth[i]) > 2.5)) {
        if (!model.scratch || level[i] < 16) edge = true;
        else if (abs(u) + abs(v) === 1) scratch = true;
      }
    }
    ink[i] = edge || !scratch && BAYER[(y & 3) * 4 + (x & 3)] < level[i] ? 1 : 0;
  }
  return ink;
}

// ---- The seam ----
// How much of the outline a creature rests in is still its outline when it leaves its
// drawing: 1 is all of it. Lines a pixel or two apart count as closed.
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
