import { drawn, worn, cutout, line, within } from './build.mjs';
import { carved, dome } from './sections.mjs';
import { ball, limb, INK, PAPER, FINE, BROAD } from './shapes.mjs';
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

export const grown = {
  'agaricus-jasper': agaricus(),
  'lycoperdon-chalk': puff(),
  // A fiddlehead winding forward from the stem. The nearest coil
  // owns the section and the spores sit out from it on short stems.
  'filix-malachite': carved('filix-malachite', (x,y,r) => {
    if (y>123) return [0,3,INK,INK];
    const d=hypot(x-60,y-39);
    if (d<12) return [16, max(3,dome(x,y,60,39,12,12,10)), -.2, true];
    if (y<64 || y<78 && x>70) {
      const t=atan2(y-39,x-60);
      const pitch=d-3.4*t;
      const z=16-.78*(d-12);
      const band=abs((pitch+14)%21-10);
      return [z, min(7, r+1), -.1, band<3 ? INK : -.2];
    }
    const stalk=x>45 && x<85 && (y>83 || x>63);
    return [stalk ? -10*cos((y-72)*.055) : (x-60)*.38, min(r,stalk ? 6 : 4), -.2, true];
  }, {calm:3}),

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

  // Amber beads carried round two bent arms. The eye stands proud
  // of its cup, with the lashes spreading away behind it.
  'drosera-amber': carved('drosera-amber', (x,y,r) => {
    if (hypot(x-23,y-87)<11 && hypot(x-26,y-80)>9 || hypot(x-103,y-71)<8 && hypot(x-100,y-65)>6) return [];
    const d=hypot(x-57,y-50);
    if (d<17) return [8,max(3,dome(x,y,57,50,18,16,14)),.04,true];
    if (d<35 && y<66) return [8+(x-57)*.31,min(r,2),INK,true];
    if (y>119) return [0,4,INK,INK];
    const z=sin((y-62)*.058)*min(13,(64-abs(x-64))*.6);
    return [x<49 ? -z : z,min(3,r),-.08,true];
  }, {calm:2}),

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

  // The shell sits below the captive. The cage forks into a near
  // and a far arc, with open air between the bars.
  'clathrus-cinnabar': carved('clathrus-cinnabar', (x,y,r) => {
    const u=x-63;
    if (y>120) return [0,min(5,r),.2,true];
    if (y>88 && abs(u)<43) return [0,max(3,dome(x,y,63,101,43,22,32)), -.1,true];
    const h=dome(x,y,63,51,57,49,24);
    const head=dome(x,y,63,83,21,18,16);
    const fingers=y>76 && y<91 && abs(abs(u)-31)<6;
    const window=y<87 && (
      hypot((x-55)/19,(y-31)/10)<1 ||
      hypot((x-23)/10,(y-60)/18)<1 ||
      hypot((x-99)/10,(y-52)/17)<1 ||
      y>60 && abs(u)<19+.4*(y-60));
    return [window ? null : [h,4,-.32,-.52],window ? null : [-h,4,.65,.4],
      head ? [0,head,INK,true] : null, fingers ? [h+4,4,.3,true] : null];
  }, {seal:1,pen:BROAD,calm:4}),

  // The hood curls round the spadix. The recessed face sits
  // between the two edges and the pale nose projects from it.
  'arum-onyx': carved('arum-onyx', (x,y,r) => {
    if (y>108) return [0,max(2,min(13,r)),.1,true];
    const h=dome(x,y,70,45,36,42,27);
    const fold=dome(x,y,73,47,26,24,24);
    const nose=dome(x,y,72,48,6,20,9);
    const stalk=dome(x,y,63,74,22,42,18);
    const radius=max(3,h,stalk);
    return [0,radius,-.11,true,-min(radius,fold)+2*nose];
  }, {seal:1,calm:3}),
};
