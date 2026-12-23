import { carved, dome } from './sections.mjs';
import { blend, ball, limb, INK, PAPER, BROAD, FINE, smooth } from './shapes.mjs';
import { drawn, worn, within, blade } from './build.mjs';
const { abs, atan2, hypot, sin, cos, max, min } = Math;


export const reef = {
  'lophius-geode': carved('lophius-geode', (x,y,r) => {
    // A forward hanging prism, thin fins and a scooped flank with a crown of facets.
    if (y<30 || x<23 && y<55) return [x<45 ? 6 : -5, min(r,6)];
    const body = dome(x,y,61,69,42,38,31);
    const jaw = dome(x,y,32,81,27,23,20);
    const d = hypot(x-75,y-75), t = Math.atan2(y-75,x-75);
    const cavity = smooth(23,9,d);
    const fin = x>96 ? 10*sin((y-72)/18) : 0;
    return [fin, max(2,body,jaw), sin((y+x*.32)*.36)>.87 ? .5 : -.05,
      d<20 || hypot(x-39,y-48)<9 || hypot(x-33,y-80)<21,
      cavity*(-17+4*cos(8*t))+dome(x,y,39,48,9,7,5)];
  }),
  // The Roundel is a medallion. Sail, fish and plinth stand at three heights.
  'strata-roundel': carved('strata-roundel', (x,y,r,dark) => {
    const keel = y>76, sail = y<50;
    const step = keel ? 12 : sail ? 5 : 8;
    const swirl = sin(.18*hypot(x-62,y-62)+Math.atan2(y-62,x-62)*3);
    return [0, min(r*2,step+swirl), swirl>.4 ? .5 : -.2, true, 3*dark];
  }),

  'nautilus-cairn': carved('nautilus-cairn', (x,y,r) => {
    const shell = dome(x,y,85,50,30,39,24);
    const t = Math.atan2(y-45,x-78), d = hypot(x-78,y-45);
    if (shell && (x>70 || y<48)) {
      const chamber = sin(7*t-d*.25);
      return [0, max(2,shell+2*chamber), chamber>.54 ? .45 : -.2, false, 1.5*chamber];
    }
    if (x>47 && y>=89) {
      const h = y<100 ? 94 : y<111 ? 106 : 117;
      return [(h-106)*.27, max(5,dome(x,y,78,h,h===117?43:31,7,19)), -.1];
    }
    const arm = y>88 || x<24;
    return arm ? [6*sin(x*.14+y*.07),min(r,4),.1] :
      [3, max(3,dome(x,y,47,68,29,24,17)),.05,hypot(x-42,y-75)<12];
  }),

  'hippocampus-fern': carved('hippocampus-fern', (x,y,r) => {
    if (y>127) return [];
    if (y<18 || x>72 && y<43) return [5*sin(.26*x),min(r,3)];
    if (x>79) return [9*sin(.105*(y-42)),min(2,r),-.1];
    const spiral = hypot(x-42,y-105);
    if (y>86 && spiral<24) return [4*sin(spiral*.3),4+2*cos(.45*spiral),sin(.6*spiral)>.5 ? .4 : -.2];
    const ring = .5+sin(.99*y);
    return [0,max(2,dome(x,y,55,32,20,19,14),dome(x,y,60,68,23,30,16)+ring),
      ring>1 ? .3 : -.16,hypot(x-53,y-32)<11];
  }),

  // Fold the two pairs of faulted wings back at different angles.
  'saturnia-shale': carved('saturnia-shale', (x,y,r,dark) => {
    const u = abs(x-64);
    if (y<16 || y<29 && u<31-y*.5) return [5+u*.14,min(2,r)];
    if (u<9) return [5,max(2,dome(x,y,64,63,10,40,10)),sin(y*.49)>.42 ? .4 : -.2,true];
    const lower = smooth(66,81,y);
    const spot = min(hypot(u-29,y-45),hypot(u-26,y-90));
    // From behind: a pale underside, a few long veins, and the seam where one wing lies on the other
    const vein = lower>.5 ? hypot(u-14,y-70) : hypot(u-6,y-40);
    const ray = lower>.5 ? Math.atan2(y-70,u-14)*.8 : Math.atan2(y-40,u-6)*.8;
    const hem = vein>(lower>.5 ? 40 : 54) || abs(y-74-.1*u)<.8;
    return [-(u-9)*(.46-.3*lower)+2*sin(.05*y), 2+max(0,5-spot*.5),
      hem || abs(ray-Math.round(ray))*vein<1.2 ? 9 : -.7, spot<11 || (sin(.34*u+.95*cos(.12*y)+(x>64 ? 1 : 0))>.18 ? 9 : -.36)];
  }, { pen: BROAD, calm: 5 }),

  'corvus-flint': carved('corvus-flint', (x,y,r) => {
    if (y>112) return [0,min(r,19),.28];
    if (y>101 && x<80) return [x<70 ? 4 : -4,min(2,r)];
    const crown = dome(x,y,50,33,22,22,18);
    const breast = dome(x,y,71,67,35,37,23);
    const wing = dome(x,y,87,68,24,28,11);
    const flake = cos(.3*x+.14*y)+sin(.22*y-.11*x);
    return [0,max(2,min(r,6),crown,breast)+wing*.55,
      flake>0 ? .52 : .02,hypot(x-50,y-27)<12, max(0,flake)*1.7];
  }),
};

// An owl grown out of a stump: shelves of fungus for ears, scales of bark before, and on the
// back of its head the burl it is named for
{
  const model = { at: [63, 66], tilt: 2, pen: FINE, calm: 4 };
  const eyes = worn('strix-burl', [[36, 26, 61, 53], [69, 26, 94, 53]], model);
  const shelves = [[36, 14, 2, 7.4, 8.4], [30.5, 23, 5, 10.6, 10], [24, 33.5, 2, 10.6, 9.5], [95, 11, -1, 6.8, 7.6], [96.5, 19.5, 3, 9.5, 9.5], [102, 28.5, 0, 10.6, 9.5], [106, 38.5, 4, 8.4, 9]];
  const cap = (p, [x, y, z, w, h]) => max(ball(p, [x, y, z], [w, h, w]), p[1] - y);
  const side = p => [abs(p[0] - 64), p[1], p[2]];
  const wing = q => ball(q, [33, 80, -7], [14.6, 30, 22]);
  reef['strix-burl'] = drawn(model, [
    [p => max(blend(ball(p, [64, 41, 0], [38, 22, 25]), ball(p, [64, 26, 0], [32, 12, 19]), 6), 15.5 + .006 * (p[0] - 64) ** 2 - p[1]), p => {
      const u = p[0] - 64, v = p[1] - 39;
      if (p[2] > 0) {
        const a = hypot(abs(u) - 16.5, v);
        if (a < 10.4) return eyes(p) || PAPER;
        return a < 14.4 ? PAPER : a < 15.8 ? INK : v < -12 || v > 12 ? INK : -.4;
      }
      // The burl: rings about a knot a little off the middle
      const ring = hypot(u + 7, (v + 1) * 1.35) + 1.2 * sin(3 * atan2(v + 1, u + 7));
      return ring < 2.4 || ring < 30 && ring > 6 && ring % 9 < 1.5 ? INK : -.4;
    }],
    [within([64, 48, 23], 14, p => limb(p, [64, 39, 23], [64, 57.5, 21.5], 5, 2)), () => -.3],
    [p => ball(p, [64, 79, 0], [36, 31, 25]), p => {
      if (p[2] < 0) return -.36;
      const a = (p[0] - 64 + p[1]) / 19, b = (p[0] - 64 - p[1]) / 19; // scales of bark
      return abs(p[0] - 64) < 27 && min(abs(a - Math.round(a)), abs(b - Math.round(b))) < .08 ? INK : -.34;
    }],
    // The wings, folded round from the shoulders until they nearly meet over the back
    [p => wing(side(p)), p => {
      const fold = p[1] - 80 + .5 * p[2]; // the short feathers, and under them the long dark ones
      return abs(fold) < .7 || fold > 14 ? INK : fold > 0 ? .3 : -.4;
    }],
    [blade([64, 88, -21], [64, 111, -28], [0, .3, 1], t => 7 + 2 * t, 1.6), p => p[1] > 107 ? INK : -.2],
    [p => { let d = Infinity; for (const s of shelves) d = min(d, cap(p, s)); return d; }, p => {
      const s = shelves.reduce((a, b) => cap(p, a) < cap(p, b) ? a : b);
      return p[1] > s[1] - 1.6 ? INK : -.36;
    }],
    [p => { const q = side(p); let d = Infinity; for (const x of [9.5, 13.5, 17.5]) d = min(d, limb(q, [x, 102, 13], [x + .4, 112, 13], 2.2, 1.6)); return d; }, () => -.3],
    // The log, with one limb of it sawn off short
    [p => min(max(hypot(p[1] - 116, p[2]) - 9, 4 + 1.6 * sin(p[1]) - p[0], p[0] - 100), max(hypot(p[0] - 105, p[1] - 115) - 9.4, abs(p[2]) - 11)), p => {
      const r = hypot(p[0] - 105, p[1] - 115);
      if (r < 9.6 && abs(p[2]) > 10.4) return r > 3 && r < 4.6 ? INK : PAPER;
      if (p[0] < 10) return INK;
      return -.3;
    }],
    [p => min(max(ball(p, [9, 100, 0], [5.4, 6, 5.4]), p[1] - 100), limb(p, [9.5, 100, 0], [10, 110, 0], 1, 1), max(ball(p, [16.5, 103, 5], [4, 5, 4]), p[1] - 103), limb(p, [16.5, 103, 5], [16, 110, 4], .9, .9)), () => INK]
  ]);
}
