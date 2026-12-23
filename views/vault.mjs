import { carved, dome } from './sections.mjs';
import { BROAD, FINE, INK } from './shapes.mjs';
const { abs, max, min, hypot, sin, cos } = Math;

export const vault = {
  // Follow the beam from the left foot over the crown, down the right
  // and back along the sill. The two left ends miss by 26 pixels in z.
  'trigon-beryl': carved('trigon-beryl', (x,y) => {
    if (y<87 && abs(x-64)<(y-62)*.57) return [];
    const sill = y>=104 || y>=87 && x>80-.575*y;
    const left = x<64;
    const z = sill ? -13 : (left ? 1 : -1)*max(0,y-21)*.16;
    const hatch = y<101 && x<71-.575*y && (y<38 || y>58);
    const beam = [z, 5, -.12, hatch ? .16 : true];
    return sill ? [null, beam] : [beam];
  }, {pen:FINE, calm:2}),

  // Two shoulders support the block. The third boot and shin stand
  // forward, with daylight between the shin and the lintel in profile.
  'furca-rutile': carved('furca-rutile', (x,y) => {
    if (y<52) return [0, 15, -.1, true];
    if (y>=124) return [0, 2, INK, INK];
    const leg = y<101 ? x<41 ? 0 : x<74 ? 1 : 2 : x<52 ? 0 : x<80 ? 1 : 2;
    const boot = y>=[108,101,104][leg];
    const z = [-6, 29, -7][leg];
    const radius = boot ? 12 : 7;
    const rib = [z+(boot ? 3 : 0), radius, boot ? .5 : -.1,
      boot || y<60 ? true : x>[38,67,81][leg] ? (100-y)*.017 : -.4];
    const layers = [null,null,null];
    layers[leg] = rib;
    return layers;
  }, {seal:1, calm:2}),

  // The ridge of each fold comes forward, the valley falls back.
  'plica-talc': carved('plica-talc', (x,y,r,dark) => {
    const v = y-.18*(x-50);
    const z = v<26 ? 19-(x-18)*.52*min(1,(26-v)/12) : 19*cos((v-28)*Math.PI/25);
    const rule = x>58 && dark<.4;
    return [z, 2.8, -.18, y<23 || rule ? true : dark>.76 ? INK : -.1];
  }, {calm:3}),

  // The loose tessera rises out of its socket. On the reverse the
  // same joints are cut into the backing, without the sleeping faces.
  'tessera-slate': carved('tessera-slate', (x,y,r,dark) => {
    if (x>87 && y<36) return [10-(x-104)*.26, 6, -.24, true];
    const u = (x+18+3*sin(y*.25))%25, v = (y+4+3*cos(x*.25))%26;
    const joint = u<2 || v<2;
    return [0, joint ? 6 : 8, joint ? INK : -.32, true, dark>.5 ? 0 : 2];
  }, {calm:3}),

  // The planes run from the edges of the central face to the tips.
  'stella-galena': carved('stella-galena', (x,y) => {
    const u=x-64, v=y-58;
    const rim=max(abs(u), .84*abs(v)+.48*abs(u));
    const tip = u<0 && v>15 ? 67 : v>14 ? 63 : 54;
    const h=max(2, 28*(tip-rim)/(tip-16));
    const ridge=abs(sin(5*Math.atan2(v,u)+.6));
    return [0, min(28,h), ridge>.8 ? .22 : -.15, rim<17 || (ridge>.72 ? .32 : -.16),
      rim<17 ? 0 : -min(h*.65,ridge*(rim-17)*.55)];
  }, {pen:BROAD,calm:3}),

  // Matching stairwells sunk into opposite faces of the same tablet.
  'vortex-bismuth': carved('vortex-bismuth', (x,y) => {
    const u=x-64, v=y-64;
    let step=0, edge=false;
    for (let i=0;i<13;i++) {
      const a=i*.145;
      const d = max(abs(u*cos(a)+v*sin(a)),abs(v*cos(a)-u*sin(a)))-59*.885**i;
      if (abs(d)<.65) edge=true;
      if (d>0) break;
      step++;
    }
    // The right rim has a bevel, visible edge-on.
    if (x>120) return [0,16-(x-120)*1.5,-.28,true];
    const face=step>=12;
    return [0, 16-step, edge && step<8 ? INK : -.16, face ? true : edge ? INK : u+v>0 ? .3 : -.32];
  }, {seal:1, calm:2}),

  // A globe and a square weight. The pin runs through the beam.
  'libra-zircon': carved('libra-zircon', (x,y,r) => {
    if (y>105) return [0, 6, INK, INK];
    if (x>56 && x<77 && y>71 || y>91) return [0, min(23,r), .18, true];
    if (y>85-.067*x) return [0, 5, .3, INK];
    if (x<63) {
      if (y<29 && hypot(x-31,y-23)<4) return [];
      return [0,max(2,dome(x,y,31,57,29,29,27)), -.05,
        y>46 && y<66 || (x>32 ? .32 : -.25)];
    }
    return [0,y<39 ? max(2,r) : 16, -.12, true];
  }, {calm:3}),

  // A narrow hand reaches past the cube. The other arm and its
  // spread fingers trail behind the stooping torso.
  'umbra-graphite': carved('umbra-graphite', (x,y,r,d,mid,on) => {
    if (!on && (x>96 || y>98 && x>57)) return [];
    if (x>98 && y>65) return [-14,min(4,r),INK,INK];
    if (y>69 && y<89 && x>26-.36*(y-70) && x<78) return [];
    if (x<57 && y>92 && x>=22) return [19, max(1,17-abs(x-39)), -.3, true];
    if (y<59 && x<88) return [1, max(3,24-abs(x-62)*.6), x>62 ? .83 : INK, true];
    if (y>89 && y<92 && x>21 && x<77) return [0,3,INK,INK];
    if (x<76 && y<96) return [min(13, y-54),min(5,r),INK,true];
    if (x>108 || y>116) return [-16,min(r,4),INK,INK];
    return [-3,min(17,r),INK,INK];
  }, {seal:1, calm:2, scratch:true}),
};
