import { BROAD } from './shapes.mjs';
import { carved, dome } from './sections.mjs';
const { sin, cos, hypot, abs, min, max } = Math;

// Mouth centre, distance forward and bore of each pipe.
const pipes = [
  [30,46,-11,8], [64,33,-16,12], [98,40,-10,8],
  [13,71,0,7], [47,63,2,9], [81,72,3,9], [115,66,0,7],
  [27,92,14,7], [61,90,18,9], [101,95,15,7]
];

export const chert = {
  // A through-cut, including the channel to the rim. The eye hangs in the void.
  'lacuna-chert': carved('lacuna-chert', (x,y,r,dark) => {
    if (hypot(x-61,y-27)<6) return [0, 5, 9, true];
    // Conchoidal scars flake away from the head and the two shoulders.
    const scar = min(hypot(x-61,y-30), hypot(x-28,y-65), hypot(x-97,y-61));
    const vein = max(0, 1-abs(scar-25)/8);
    return [0, 11+2*vein, scar<25 ? -.45 : -.12, dark>.61 ? 9 : dark>.3 ? .28 : -.4, 0];
  }),

  // Two hoops on opposite diagonals, each passing through the other's
  // opening. Keep both sections at a crossing, including the hidden one.
  'rota-pyrite': carved('rota-pyrite', (x,y) => {
    const u=x-64, v=y-64;
    const layers = [-1,1].map(sign => {
      const along=.55*u*sign+.835*v, across=.835*u*sign-.55*v;
      const d=hypot(along/57,across/24);
      if (abs(d-1)>.27) return null;
      return [across*.83/d+sign*8, 7*Math.sqrt(1-((d-1)/.27)**2),
        sign>0 ? 9 : -.6, true];
    });
    if (abs(u)<20 && abs(v)+abs(u)*.53<23) {
      layers.push([0,16-.45*abs(u),-.45,true]);
    }
    return layers;
  }, { pen:BROAD, calm:3 }),

  'arcus-karst': carved('arcus-karst', (x,y,r,dark,mid) => {
    if (y<49) {
      const [a,z,w] = [[23,-4,5],[37,7,8],[55,-6,10],[72,6,8],[86,-3,7],[105,5,5]]
        .sort(([a],[b])=>abs(x-a)-abs(x-b))[0];
      return [z, max(2,dome(x,0,a,0,w,1,w)),sin(x*.8)>.65 ? .43 : -.2];
    }
    if (y<65) return [0, min(18,r*.85), y<55 ? -.23 : .16,true];
    const u=abs(x-64);
    if (u<11 && y<77) return [8,min(10,r),.2,true];
    // The inner pair of each group of four is planted on the far side.
    const offset = abs(mid-64);
    const near = offset<18 || offset>44;
    return [(near ? 1 : -1)*min(16,max(0,(y-73)*1.6)),min(3,r),.05];
  }),

  'medusa-obsidian': carved('medusa-obsidian', (x,y,r,dark,mid) => {
    const u=x-64;
    if (y<49) {
      const bell=dome(x,y,64,38,30,35,22);
      const star=cos(x*2.7+y*.73)*sin(x*.4-y*1.62)>.976;
      return [0,max(2,bell),star ? -9 : .49,true];
    }
    if (abs(mid-64)>21 || abs(mid-64)<5) return [10*sin(.09*y+Math.round((mid-64)/23)*2),min(1.5,r)];
    const wave=sin(y*.24+Math.sign(u));
    return [5*wave,min(6,r),wave>.35 ? .46 : -.2,true];
  }),

  'chorus-tufa': carved('chorus-tufa', (x,y) => {
    if (x<2 || x>126) return [];
    if (y>=111) return [0,max(3,dome(x,0,64,0,64,1,30)),.17];
    return pipes.map(([a,b,z,w]) => {
      const lip = hypot((x-a)/(w+5),(y-b)/7);
      const radius = max(y<b ? 0 : w+1, dome(0,y,0,b,1,7,w+5));
      if (y<b-7 || abs(x-a)>=radius || y<b && lip>=1) return null;
      return [z, dome(x,0,a,0,radius,1,radius), lip<.74 ? 9 : -.04, lip<1];
    });
  }, {seal:1, pen:BROAD}),
};
