import { chain, drawn, worn, cutout, line, within } from './build.mjs';
import { carved, dome } from './sections.mjs';
import { ball, limb, outline, INK, PAPER, FINE, BROAD } from './shapes.mjs';
const { abs, min, max, hypot, sin, cos, atan2, sqrt } = Math;
const model = { at:[64,64], calm:3, pen:FINE };

function agaricus() {
  const face = worn('agaricus-jasper', [[48,67,80,87]], model);
  const stem = line([[51,20],[86,16],[102,19],[116,26],[123,38]]);
  const parts = [
    // The rolled lip returns under the cap. The gills meet the stem.
    [p => max(ball(p,[64,56,0],[52,50,41]), (p[1]-73+.006*(p[0]-64)**2+.012*p[2]**2)*.75),
      ([x,y,z]) => {
        if (y>55) return sin(23*atan2(x-64,z))>.6 ? INK : -.3;
        if (z>0 && hypot(abs(x-64)-24,y-30)<11) return abs(hypot(abs(x-64)-24,y-30)-9)<1 || hypot(abs(x-64)-24,y-30)<3 ? INK : PAPER;
        return sin(y*.36+1.8*cos(x*.15)+.05*z)>.05 ? INK : -.16;
      }],
    [([x,y,z]) => max(60-y,y-123,hypot(x-64,z-16)-stem(y)),
      p => p[2]>25 && face(p) !== undefined ? face(p) : p[1]>95 ? .42 : -.25],
    [p => ball(p,[64,95,16],[28,9,25]), ([x,,z]) => sin(13*atan2(x-64,z-16))>.84 ? INK : -.24]
  ];
  for (const [x,y,z,r] of [[22,97,-14,10],[104,104,9,8],[109,114,-14,6]]) {
    parts.push([p => max(p[1]-y,ball(p,[x,y,z],[r,r,r])), () => .05],
      [p => limb(p,[x,y,z],[x-1,122,z],2,3), () => -.23]);
  }
  return drawn(model,parts);
}

function puff() {
  const id='lycoperdon-chalk';
  const eyes=worn(id, [[30,77,77,89],[74,11,87,23],[93,11,104,22],[82,29,91,37]], model);
  const cloud=cutout(id,(x,y)=>y<41 && hypot(x-80,y-17)>6 && hypot(x-98,y-17)>5 && hypot(x-86,y-33)>4);
  const parts=[
    [p=>ball(p,[55,80,0],[42,29,35]), p=>{
      if (p[2]>0 && eyes(p)!==undefined) return eyes(p);
      const [x,y,z]=p;
      return sin(atan2(x-55,z)*15)>.83 && sin(y*.7)>.66 ? INK : -.22;
    }],
    [p=>max(p[1]-121,limb(p,[56,95,0],[56,118,0],21,18)),()=>-.16],
    [p=>ball(p,[56,48,0],[19,9,17]), ([x,y,z])=>hypot(x-56,z)<11 ? INK : -.17],
    [([x,y,z])=>max(cloud(x,y),abs(z-6*sin(y*.14)-5*cos(x*.14))-.51),()=>INK,true]
  ];
  for(const [x,y,z,r] of [[80,17,14,6],[98,17,-8,5],[86,33,4,4],[106,30,10,3],[73,10,-13,2],[89,7,8,1.5],[102,40,2,1.5],[101,115,3,10],[89,118,16,5]]) {
    parts.push([within([x,y,z],r,p=>ball(p,[x,y,z],[r,r,r])),p=>p[2]>z ? eyes(p) ?? -.22 : -.12]);
  }
  return drawn(model,parts);
}

// A tapering tube through many points, passed over quickly from far off
const tube = points => { const f = chain(points), mid = points[points.length >> 1], reach = max(...points.map(q => hypot(q[0]-mid[0], q[1]-mid[1], q[2]-mid[2]) + q[3])); return within(mid, reach, f); };
const least = fs => p => { let d = Infinity; for (const f of fs) d = min(d, f(p)); return d; };

// One stem, wound forward as it winds in, so the eye it closes on is the nearest thing
function filix() {
  const id = 'filix-malachite', own = { ...model, pen: BROAD }, eye = worn(id, [[51, 30, 71, 50]], own);
  const wide = line([[0, 29.4], [1, 26], [2, 23], [3, 21.2], [4, 18.4], [5, 13.4], [6, 11]]);
  const coil = Array.from({ length: 31 }, (_, i) => {
    const q = i / 5, r = wide(q), a = q * Math.PI / 2;
    return [60 + r * cos(a), 40.4 - r * sin(a), -9 + 4 * q, 5.4 - .42 * q];
  });
  const stem = [[54, 121, 0, 4.4], [54, 113, 1, 4.6], [58, 104, 2, 4.8], [66.4, 93.6, 1, 5], [76, 83, -3, 5.2], [85, 72.6, -7, 5.4], [89, 62, -9, 5.4], [89.6, 50, -9, 5.4], coil[0]];
  const curls = [[59, 75, 9, 5.8, 66, 92], [93.4, 88.6, -9, 5.4, 78, 82], [40.6, 105.6, -8, 4.8, 54, 114], [73.4, 109, 10, 4.9, 58, 104]];
  // The leaflets still shut, one to each step of the outer turn
  const buds = [[99.4, 40], [97, 29], [92, 19.6], [84, 12], [74.6, 7], [64, 5.6], [54, 6.6], [44, 11.6], [36, 18.6], [31, 28.6], [29, 38.6], [32, 49]].map(([x, y], i) => [x, y, -9 + 4 * i * .2 + (i % 2 ? 4 : -4), 2.7]);
  const blades = [[41, 116.6, 5], [38, 122, -4], [61, 113, 9], [67, 117, -6], [71, 122, 4], [52, 115, -13], [47, 119, 13], [59, 119, 15], [60, 118, -15]];
  return drawn(own, [
    [least([tube(stem), tube(coil.slice(0, 11)), tube(coil.slice(10, 21)), tube(coil.slice(20))]), p => p[1] > 66 && abs((p[1] + .7 * p[0]) % 13) < 1.2 ? INK : -.08],
    [p => ball(p, [60.4, 40.4, 15], [10.4, 10.4, 9]), p => p[2] > 15 && eye(p) || -.24],
    [least(curls.map(([x, y, z, r]) => p => ball(p, [x, y, z], [r, r, r * .8]))), p => {
      const [x, y] = curls.reduce((a, b) => hypot(p[0]-a[0], p[1]-a[1]) < hypot(p[0]-b[0], p[1]-b[1]) ? a : b);
      const r = hypot(p[0]-x, p[1]-y), turn = r / 2.7 - atan2(p[1]-y, p[0]-x) / (2 * Math.PI);
      return r < 4.4 && turn - Math.floor(turn) < .36 ? PAPER : INK;
    }],
    [least(curls.map(([x, y, z, , u, v]) => p => limb(p, [x, y, z], [u, v, 0], 1.1, 1.3)).concat(buds.map(([x, y, z]) => { const k = 27 / hypot(x-60, y-40.4); return p => limb(p, [x, y, z], [60 + (x-60)*k, 40.4 + (y-40.4)*k, z * .6], .8, 1); }))), () => INK, true],
    [least(buds.map(([x, y, z, r]) => p => hypot(p[0]-x, p[1]-y, p[2]-z) - r)), p => buds.some(([x, y]) => hypot(p[0]-x, p[1]-y) < 1.1) ? INK : -.24, false, FINE],
    [least(blades.map(([x, y, z]) => p => limb(p, [54, 125, 0], [x, y, z], 1, .5))), () => INK, true],
    [p => max(hypot(p[0]-55, p[2]) - 18, abs(p[1]-125.6) - .7), () => INK, true]
  ]);
}

// Two arms and a neck out of one foot. One arm curls towards you and the other away, and every
// drop is out on a hair of its own
function drosera() {
  const id = 'drosera-amber', own = { ...model, pen: BROAD }, eye = worn(id, [[43, 41, 72, 58]], own);
  const neck = [[66, 118, 0, 4], [67.4, 104, 0, 3.6], [62.6, 90, 3, 3.6], [58, 76, 7, 3.6], [57, 63, 9, 3.6]];
  const left = [[62, 118, 1, 4], [50, 107.4, 5, 3.9], [36, 106, 9, 3.8], [22, 105, 12, 3.8], [11.4, 97.4, 13, 3.8], [6.9, 86, 12, 3.6], [10.4, 75.4, 12, 3.4], [20, 69.8, 13, 3.2], [30, 71.6, 15, 3], [36.4, 79, 18, 2.8], [34.6, 87.4, 21, 2.4], [27, 89.6, 23, 1.8], [22, 85, 24, 1]];
  const right = [[70, 118, -1, 4], [84, 109, -6, 3.9], [98, 103, -10, 3.8], [110, 94, -13, 3.8], [117, 81, -14, 3.8], [117.2, 66, -13, 3.6], [110.6, 54.6, -13, 3.4], [100, 51.8, -15, 3.2], [92.4, 57.4, -18, 3], [90, 67, -21, 2.8], [94, 74, -23, 2.4], [101, 73.6, -24, 1.8], [105, 70, -24, 1]];
  // From each drop, the hair runs to whatever part of the arm is nearest
  const root = (points, x, y) => {
    let best = Infinity, at;
    points.forEach((b, i) => { if (!i) return; const a = points[i-1], u = b[0]-a[0], v = b[1]-a[1], t = min(1, max(0, ((x-a[0])*u + (y-a[1])*v) / (u*u + v*v))), q = [a[0]+t*u, a[1]+t*v, a[2]+t*(b[2]-a[2])], d = hypot(x-q[0], y-q[1]); if (d < best) { best = d; at = q; } });
    return at;
  };
  // The face of the leaf is pale and the back of it dark
  const leaf = points => p => p[2] < root(points, p[0], p[1])[2] - .6 ? .46 : -.1;
  const hairs = (points, drops) => drops.map(([x, y], i) => { const a = root(points, x, y); return [a, [x, y, a[2] + [4, -4, 1, -2][i % 4]], 1.9]; });
  const lashes = [[38.4, 27, 2.8], [51, 22, 2.8], [65.4, 22, 2.8], [78, 29, 2.8], [85, 40.4, 2.8], [30, 38.6, 2.8], [28, 51.6, 2.8], [71, 75, 2.8], [47.6, 29, 1.8], [58, 27, 1.8], [69, 30, 1.8], [38, 36.4, 1.8], [34, 45, 1.8], [34.6, 56, 1.8], [78, 38, 1.8], [72, 66, 1.8]]
    .map(([x, y, r], i) => { const k = 15 / hypot(x-58, y-49.6), z = 8 + (i < 8 ? [7, -7][i & 1] : [-9, 9][i & 1]); return [[58 + (x-58)*k, 49.6 + (y-49.6)*k, 8], [x, y, z], r]; });
  const groups = [
    lashes,
    hairs(left, [[8.6, 66.6], [13.6, 61.6], [19.6, 61.6], [26.6, 59.4], [32.6, 62.6], [38.4, 63.6], [41.4, 69], [46.6, 73.6], [46, 80.6], [46.6, 86.6], [20, 82], [28, 80.6], [19, 91]]),
    hairs(left, [[42.4, 91], [48.6, 93], [55, 97.6], [37.4, 94.6], [30.4, 95], [20, 97], [9, 109], [18, 113], [25.6, 115.4], [35.6, 116], [44.6, 116]]),
    hairs(right, [[84.6, 51], [90.6, 48.6], [96, 43.6], [102.6, 44], [110.4, 43], [115.4, 48.6], [121, 55.6], [83.6, 58.6], [80.6, 63.6], [82, 71], [84.6, 77.4], [89.6, 80.6], [99, 67.6]]),
    hairs(right, [[101.6, 78.6], [103, 85], [97.4, 87.6], [90.6, 92.6], [84.6, 93.4], [79.6, 100], [121, 92.6], [115.4, 101], [109.6, 107], [102.6, 112.4], [95, 116], [88.6, 118.6]])
  ].map(g => {
    const c = [0, 1, 2].map(i => g.reduce((sum, h) => sum + h[1][i], 0) / g.length), r = max(...g.flatMap(h => [hypot(...h[0].map((v, i) => v-c[i])), hypot(...h[1].map((v, i) => v-c[i])) + h[2]]));
    return within(c, r, p => { let d = Infinity; for (const [a, b, k] of g) d = min(d, limb(p, a, b, .75, .6), hypot(p[0]-b[0], p[1]-b[1], p[2]-b[2]) - k); return d; });
  });
  return drawn(own, [
    [tube(neck), () => -.12], [tube(left), leaf(left)], [tube(right), leaf(right)],
    [p => ball(p, [58, 49.6, 8], [17, 15.4, 14]), p => {
      if (p[2] > 8) return eye(p) || -.2;
      // The cup it opened out of still holds it behind, in dark points
      const u = (p[0]-58) / 7 + .5, tip = abs(u - Math.floor(u) - .5) * 2;
      const cup = p[1] - 41 - 11 * tip;
      return cup > 1.6 ? INK : cup > .2 ? PAPER : -.24;
    }],
    [least(groups), () => INK, true],
    [p => ball(p, [64, 121.6, 0], [15, 3.6, 15]), () => INK],
    [p => max(abs(hypot(p[0]-64, p[2]) - 25) - 4, abs(p[1]-122.6) - .6, 7 - abs((atan2(p[2], p[0]-64) * 8 + 30) % 16.7 - 8.3)), () => INK, true]
  ]);
}

// A cage is a shell with the windows out of it: four in front, four behind, one to a side, and none the same.
// Whoever is in it has hold of the bars
function clathrus() {
  const id = 'clathrus-cinnabar', own = { ...model, pen: BROAD, calm: 5 }, eyes = worn(id, [[49, 72, 78, 82]], own);
  const shape = [[49, 5.6], [60, 8], [82, 15], [102, 22], [111, 30], [118, 50], [118, 60], [108, 78], [98, 90], [30, 90], [19, 80], [10, 62], [7.4, 50], [8, 41], [22, 29], [34, 16]];
  const front = [[[34, 39], [46, 26], [56, 21.6], [62, 22.6], [81, 32], [81.4, 52], [66, 55], [44, 55.6]], [[13.6, 50], [16, 43], [26, 41.6], [35.6, 62], [31, 80], [27, 84], [20.4, 78], [13.6, 62]],
    [[90.6, 37], [105, 35.6], [109.4, 42], [109.4, 60], [104, 68], [100, 72], [90.6, 55]], [[43.4, 66], [66, 64], [82, 61.6], [85, 70], [84, 96], [43, 96], [43, 73]]];
  const back = [[[38, 32], [48, 40.6], [74, 40.6], [77, 29], [66, 16], [46, 16]], [[47, 47], [76, 47], [83, 58], [76, 82], [47, 82], [40, 60]], [[33, 37], [40, 50], [32, 72], [21, 73], [14, 52], [20, 38]], [[84, 34], [99, 29], [110, 48], [102, 72], [90, 74], [82, 50]]];
  const sides = [[[-13, 34], [0, 22], [11, 32], [13, 56], [2, 72], [-13, 58]], [[-12, 40], [2, 28], [12, 40], [12, 62], [0, 78], [-13, 66]]];
  const windows = p => { let d = Infinity; for (const w of p[2] > 0 ? front : back) d = min(d, outline(p[0], p[1], w)); return min(d, outline(p[2], p[1], p[0] < 63 ? sides[0] : sides[1])); };
  const tooth = p => { const t = atan2(p[0]-64, p[2]) / (2 * Math.PI) * 12; return 98 - 8 * 2 * abs(t - Math.floor(t + .5)); };
  const roots = [[40, 121, 8, 27, 123.4, 14], [52, 122, 14, 41, 125.4, 26], [84, 122, 10, 97, 125, 18], [38, 120, -4, 22, 122.6, -8]];
  return drawn(own, [
    [p => {
      const hull = max(ball(p, [63, 50, 0], [57, 47, 44]), outline(p[0], p[1], shape));
      if (hull > 4) return hull * .9;
      return max(hull, -ball(p, [63, 50, 0], [51, 41, 38]), -windows(p), p[1] - 96) * .85;
    }, p => ball(p, [63, 50, 0], [52.4, 42.4, 39.4]) < 0 ? INK : -.42],
    [p => max(ball(p, [64, 103, 0], [42, 20, 34]), tooth(p) - p[1], p[1] - 121.6, -ball(p, [64, 101, 0], [38, 17, 30])) * .8, p => {
      if (ball(p, [64, 101, 0], [39, 18, 31]) < 0) return INK;
      const t = atan2(p[0]-64, p[2]) / (2 * Math.PI) * 6;
      return p[1] > 98 && p[1] < 118 && abs(t - Math.round(t)) < .026 ? INK : -.4;
    }],
    [p => ball(p, [64, 112, 0], [34, 9.4, 27]), () => INK],
    [p => min(ball(p, [63.4, 84, 6], [21, 15, 15]), ball(p, [63, 70, 5], [8, 5.6, 7])), p => p[2] > 6 && eyes(p) || INK],
    [p => { const x = abs(p[0] - 63.6); let d = Infinity; for (const y of [78.4, 82.6, 86.8]) d = min(d, ball([x, p[1], p[2]], [24.6, y, 31], [3, 1.3, 3])); return d; }, () => INK],
    [least(roots.map(([a, b, c, u, v, w]) => p => limb(p, [a, b, c], [u, v, w], 1.5, .6))), () => INK, true]
  ]);
}

export const grown = {
  'agaricus-jasper': agaricus(),
  'lycoperdon-chalk': puff(),
  'filix-malachite': filix(),
  // The root ball carries an exposed brain in front. The leaf tips
  // lean in opposite directions and the fissure continues round the back.
  'radix-peat': carved('radix-peat', (x,y,r,dark) => {
    if (x<2 || x>126 || y>126) return [];
    if (y<25) return [(x-64)*.42,min(r,3),-.18,true];
    const u=x-64;
    const soil=dome(x,y,64,69,63,57,29);
    const brain=dome(x,y,64,51,33,22,18);
    const lobe=dome(abs(u),y,14,51,18,22,9);
    const vein=abs(sin(.14*x+1.2*sin(y*.091)));
    const root=vein<.27 && y>58;
    const base=[0,max(2,soil),root ? -.22 : .5, dark>.65 ? INK : dark<.24 ? PAPER : .21];
    return [base,brain ? [25,brain+lobe*.42,.17,true] : null];
  }, {calm:3}),

  'drosera-amber': drosera(),
  // Each lobe runs from the same foot to its own depth, swelling
  // at the end. The last of the six is asleep.
  'physarum-ochre': carved('physarum-ochre', (x,y,r) => {
    if (y>121) return [0,3,INK,INK];
    if (y>99 && x>39) return [-15+(x%23)*.24,min(4,r),.4,true];
    const lobes=[[15,46,-1,12],[36,30,10,13],[64,24,-9,15],
      [92,33,8,15],[110,60,-3,13],[101,87,7,13]];
    return lobes.map(([a,b,z,w])=>{
      const dx=a-12,dy=b-114;
      const t=min(1,max(0,((x-12)*dx+(y-114)*dy)/(dx*dx+dy*dy)));
      const d=hypot(x-12-t*dx,y-114-t*dy);
      const radius=8+(w-8)*t;
      if (d>radius+3) return null;
      const eye=hypot(x-a,y-b)<w-1;
      return [t*z,max(2,sqrt(max(0,radius*radius-d*d))),-.04,
        eye || (d<3 ? INK : -.62)];
    });
  }, {pen:BROAD,calm:5}),

  'clathrus-cinnabar': clathrus(),
  // The hood curls round the spadix. The recessed face sits
  // between the two edges and the pale nose projects from it.
  'arum-onyx': carved('arum-onyx', (x,y,r) => {
    if (y>108) return [0,max(2,min(13,r)),.1,true];
    const h=dome(x,y,70,45,36,42,27);
    const fold=dome(x,y,73,47,26,24,24);
    const nose=dome(x,y,72,48,6,20,9);
    const stalk=dome(x,y,63,74,22,42,18);
    const radius=max(3,h,stalk);
    return [0,radius,abs(x-70+.13*(y-45)) < 2 ? .12 : .81,true,-min(radius,fold)+2*nose];
  }, {seal:1,calm:3, sample: a => a - .19*Math.sin(2*a)}),
};
