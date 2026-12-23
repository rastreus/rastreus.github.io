// A solid by horizontal sections. The drawing fixes the ends of each rib.
// The modeller gives its centre in depth and its half thickness at each x.
// Join successive measurements on both faces and close the ends. A row can
// have several separate ribs (legs, threads, the walls of a hollow).
import { drawing } from './drawing.mjs';
import { clamp, FINE } from './shapes.mjs';
const { abs, cos, sin, sqrt, max, min, hypot } = Math;
export const dome = (x, y, a, b, w, h, r) => r * sqrt(max(0, 1 - ((x-a)/w)**2 - ((y-b)/h)**2));

export function carved(id, profile, { seal = 0, pen = FINE, calm = 0, scratch = false, frame = false, sample } = {}) {
  let rows;
  function measure() {
    const ink = drawing(id), body = new Uint8Array(128*128).fill(1);
    const queue = [0];
    const blocked = i => ink[i] || seal && (ink[i-1] || ink[i+1] || ink[i-128] || ink[i+128]);
    while (queue.length) {
      const i = queue.pop();
      if (!body[i] || blocked(i)) continue;
      body[i] = 0;
      queue.push(i-128, i+128);
      if (i%128) queue.push(i-1);
      if (i%128 < 127) queue.push(i+1);
    }
    if (seal) {
      const copy = body.slice();
      body.forEach((_, i) => {
        if (!ink[i] && !(copy[i-1] && copy[i+1] && copy[i-128] && copy[i+128])) body[i]=0;
      });
    }
    return Array.from({length:128}, (_, y) => {
      const ribs = [];
      for (let x = 0; x < 128;) {
        if (!body[y*128+x]) { x++; continue; }
        const left = x;
        while (x < 128 && body[y*128+x]) x++;
        const layers = [];
        for (let u = left; u < x; u++) {
          const i = y*128+u;
          let dark = 0;
          for (let j=-1; j<=1; j++) for (let k=-1; k<=1; k++) dark += ink[i+j*128+k] || 0;
          const sample = profile(u+.5, y+.5, sqrt((u+.5-left)*(x-u-.5)), dark/9, (left+x)/2, ink[i]);
          const sections = typeof sample[0] === 'number' ? [sample] : sample;
          sections.forEach((section, layer) => {
            if (!section) return;
            const [z, radius, back = 0, mark = false, relief = 0] = section;
            if (radius <= 0 || 2*radius + relief <= 0) throw Error(id + ' inverted section at ' + u + ',' + y);
            const x = u-63.5;
            if (layers[layer]?.at(-1)?.x !== x-1) {
              layers[layer] = [];
              ribs.push(layers[layer]);
            }
            let face = dark >= 3 && dark <= 6 ? (dark-4)*.19 : ink[i] ? .48 : -.24;
            if (typeof mark === 'number') face = mark;
            else if (mark) face = ink[i] ? 9 : -9;
            // Taper parts at the rim of the cylinder swept out by the frame.
            const limit = frame ? sqrt(max(0, 63**2 - (abs(x)+.5)**2)) : Infinity;
            if (!limit && abs(x)>62) return;
            const rear = clamp(z-radius,-limit,limit);
            const front = clamp(z+radius+relief,-limit,limit);
            layers[layer].push({ x, front, rear, face, back });
          });
        }
      }
      return ribs;
    });
  }
  function sections(angle, lamp, part, depth, tone, mark) {
    rows ??= measure();
    const c = cos(angle), s = sin(angle);
    // Orthographic z buffer. Depth decreases towards the lamp's side of the page.
    rows.forEach((ribs, y) => {
      function span(x, z, u, w, paint) {
        const a = 64+x*c+z*s, b = 64+u*c+w*s;
        for (let j=max(0,Math.ceil(min(a,b)-.5)); j<128 && j+.5<max(a,b); j++) {
          const t = (j+.5-a)/(b-a), i = y*128+j;
          const d = 96+(x+t*(u-x))*s-(z+t*(w-z))*c;
          if (d < depth[i]) { depth[i]=d; part[i]=0; tone[i]=paint; }
        }
      }
      for (const rib of ribs) {
        for (const [i,p] of rib.entries()) {
          const l = rib[i-1], r = rib[i+1];
          for (const side of ['front','rear']) {
            const z = p[side], paint = side === 'front' ? p.face : p.back;
            span(p.x-.5, l ? (l[side]+z)/2 : z, p.x+.5, r ? (r[side]+z)/2 : z, paint);
          }
          if (!l) span(p.x-.5,p.rear,p.x-.5,p.front,p.back);
          if (!r) span(p.x+.5,p.rear,p.x+.5,p.front,p.back);
        }
      }
    });
    // Estimate the visible normal across a small patch, excluding depth breaks.
    for (let i=0; i<part.length; i++) {
      if (part[i]<0 || abs(tone[i])===9) { tone[i]=Number(tone[i]>0); mark[i]=1; continue; }
      const slope = step => {
        let sum=0, weight=0;
        for (const k of [-2,-1,1,2]) {
          const d=depth[i+k*step]-depth[i];
          if (abs(d)<7) { sum+=k*d; weight+=k*k; }
        }
        return sum/(weight || 1);
      };
      const dx=slope(1), dy=slope(128);
      const lit=(dx*lamp[0]+dy*lamp[1]+lamp[2])/hypot(dx,dy,1);
      tone[i]=clamp(.55-.9*lit+tone[i],0,1);
    }
  }
  return { size:128, tilt:0, sections, pen, calm, scratch, sample };
}
