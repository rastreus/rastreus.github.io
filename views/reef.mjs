import { carved, dome } from './sections.mjs';
import { BROAD, smooth } from './shapes.mjs';
const { abs, hypot, sin, cos, max, min } = Math;

const bands = dark => dark>.55 ? 9 : -.32;

export const reef = {
  'lophius-geode': carved('lophius-geode', (x,y,r) => {
    // A forward hanging prism, thin fins and a scooped flank with a crown of facets.
    if (y<30 || x<23 && y<55) return [x<45 ? 9 : -5, min(r,6)];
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
    return [-(u-9)*(.46-.3*lower)+4*sin(.09*y), 2+max(0,5-spot*.5),
      sin(.24*y-.01*u+(x>64 ? 1 : 0))>.4 ? 9 : -.55, spot<11 || bands(dark)];
  }, { pen: BROAD }),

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

  'strix-burl': carved('strix-burl', (x,y,r,dark) => {
    const u = abs(x-64);
    if (y>=106) return [0,max(2,dome(64,y,64,116,70,11,12)),sin(y*.75)>.65 ? .4 : 0];
    if (y<27 && u>25) return [0,min(9,r),.07];
    const head = dome(x,y,64,39,38,26,21);
    const trunk = dome(x,y,64,77,34,33,24);
    const wing = dome(u,y,35,79,14,30,17);
    const grain = sin(.3*y+.62*cos(.15*x));
    return [0,max(3,head,trunk,wing)+grain,grain>.51 ? 9 : -.42,
      y<55 || bands(dark), dome(u,y,17,38,15,15,5)];
  }, { seal: 1, pen: BROAD }),
};
