// The Back Step. Sections measured in the drawing's pixels. At a crossing,
// keep the ribs separate so the cutter doesn't stretch a web between them.
import { carved, dome } from './sections.mjs';
import { drawn, worn, chain, cutout, within } from './build.mjs';
import { ball, limb, FINE, INK } from './shapes.mjs';
const { abs, min, max, sin, hypot } = Math;
export function layer(i, ...rib) {
  const parts = [];
  parts[i] = rib;
  return parts;
}
const opts = { frame: true, seal: 1, calm: 2 };
export const backStep = {
  'canis-vermiculite': carved('canis-vermiculite', (x,y,r) => {
    if (y > 101) return layer(4,0,1,INK,true);
    if (x > 46 && x < 96 && y < 90 && y > 49) {
      const t = (x-47)/9, fold = abs(t-Math.round(t));
      return layer(1,0,6+18*fold,fold<.1 ? INK : 0,true);
    }
    if (x < 46 && y < 60) {
      if (x > 31) return layer(2,9,4,.65,true);
      return [0,max(2,dome(x,y,23,42,21,17,12)),0,true];
    }
    if (y > 86 || x < 20 || x > 110) return layer(3,x<25 ? 7 : -5,min(5,r),0,true);
    return [0,min(r,13),0,true];
  }, {...opts,seal:0}),

  'bufo-hiddenite': carved('bufo-hiddenite', (x,y,r) => {
    const body = max(3,dome(x,y,64,73,56,57,36));
    if (x < 15 || x > 112 || y > 106 && abs(x-64)>17)
      return layer(2,4,min(r,10),.3,true);
    if (y < 46) return [0,min(15,r),.22,true];
    // The room is cut into the belly. The lamp and chair stand clear of its wall.
    if (abs(x-64)<14 && y>87) return layer(3,17+(y-87)*.46,min(5,r),0,true);
    if (hypot((x-64)/42,(y-74)/24)<1) {
      const chair = x>35 && x<59 && y>62 || x>74 && x<90 && y>59;
      return [[-body/2,body/2,.37,chair ? INK : true],chair && [10,5,.2,true]];
    }
    return [0,body,.37,true];
  }, {...opts,calm:4,sample:a => a-.14*sin(2*a)}),

  'erinaceus-ozokerite': carved('erinaceus-ozokerite', (x,y,r,d,mid) => {
    if (y>119) return layer(4,0,1,INK,true);
    if (y<69 && hypot((x-71)/47,(y-100)/35)>1) {
      const wick = Math.round((mid-22)/16);
      return layer(1+Math.max(0,wick),8*sin(wick*2),min(r,4),d>.58 ? INK : -.25,true);
    }
    if (x<45 || y>111) return layer(9,3,min(10,r),0,true);
    const wax = 76 + 6*sin(x*.33) + 4*sin(x*.57);
    return [0,max(2,dome(x,y,69,94,46,31,26)),y<wax ? -.18 : .78,true];
  }, opts),

  'cuculus-quartz': carved('cuculus-quartz', (x,y,r) => {
    if (y>119) return layer(6,0,1,INK,true);
    if (x>88 && y<47) return layer(1,6+(x-89)*.38,min(r,7),0,true);
    if (y>84 || x<19) return layer(2,x<49 ? -7 : 7,min(r,4),.6,true);
    // A hinged service door and the round hole for winding.
    const u=x+.13*(y-58), door=max(abs(u-53)-18,abs(y-61)-16);
    if (y<39) return layer(3,0,17,.38,true);
    return [0,13,abs(door)<1 || hypot(u-53,y-61)<4 ? INK : .12,true,abs(u-53)<18 ? 3 : 0];
  }, {...opts,seal:0}),

  'pagurus-kaolin': carved('pagurus-kaolin', (x,y,r) => {
    if (x<32) return layer(1,y<86 ? -6 : 12,min(r,6),0,true);
    if (x>96) return layer(2,y<88 ? 2 : 11,min(r,6),0,true);
    if (y<48) return layer(3,0,min(r,y<28 ? 23 : 13),.1,true);
    if (y>96) return layer(4,9,min(r,6),.2,true);
    const belly = dome(x,y,64,73,34,32,31);
    return [0,max(4,belly),abs(y-57)<2 || abs(y-89)<2 ? INK : -.15,true];
  }, {...opts,seal:0}),

  'milvus-aerinite': carved('milvus-aerinite', (x,y,r,d) => {
    if (y>91 && x>88) return layer(3,0,min(7,r),0,true);
    if (y>84 || y>66 && x<50) return layer(2,10*sin(x/16),1.2,INK,true);
    if (x<58 && y<42) return layer(1,6,max(2,dome(x,y,42,23,17,16,11)),0,true);
    const spar = abs(x-1.17*y-6)<2 || abs(x+2.4*y-180)<3;
    return [8-abs(x-64)*.32,spar ? 3 : 1.2,spar ? INK : .08,true];
  }, opts),

  'felis-bitumen': carved('felis-bitumen', (x,y,r) => {
    if (y>120) return layer(4,0,1,INK,true);
    const tread = x<27 ? 37 : x<50 ? 56 : x<72 ? 75 : x<94 ? 95 : 115;
    if (y<tread) return layer(1,4,min(r,11),INK,true);
    if (x>73 && y>100) return layer(2,3,min(r,10),INK,true);
    const stile = x<7 || abs(y-tread)<4 || y>117;
    return [0,16,stile ? .5 : .12,true];
  }, {...opts,scratch:true}),
};

// Giraffa has to fold twice. Offset the two uprights by a neck's width
// so even when seen end-on the head clears the shoulder.
{
  const id = 'giraffa-septaria', model = {at:[64,64],pen:FINE,calm:2,looks:1};
  const face = worn(id,[[71,67,113,98]],model);
  const stone = worn(id,[[10,5,112,96]],model);
  const neck = chain([[52,79,-4,10],[45,40,-9,7],[45,25,-9,7],[49,15,-8,7],
    [59,10,-5,6.5],[91,10,6,6.5],[102,15,9,6.5],[107,25,11,6],
    [107,44,12,6],[102,72,13,6]]);
  const spots = p => {
    const [x,y,z]=p;
    if (z > (x<55 ? -6 : x>94 ? 11 : (x-75)*.3)) return stone(p) ?? -.15;
    return hypot((x+3*sin(y/8))%13-6,(y+3*sin(x/6))%12-6)<4.5 ? INK : -.1;
  };
  const fine = cutout(id,(x,y)=>y>103 && x>65 || y>=122 || y>=57 && y<75 && x>88 || x<11 && y>73);
  backStep[id] = drawn(model,[
    [neck,spots],
    [p=>ball(p,[35,82,0],[26,15,12]),spots],
    [within([95,82,13],26,chain([[98,79,13,10.8],[88,86,16,6],[76,92,18,5]])),
      p=>p[2]>13 ? face(p) ?? -.2 : -.1],
    ...[[16,14,-7],[27,25,7],[45,40,-7],[51,56,7]].map(([x,u,z])=>[
      within([x,104,z],24,p=>limb(p,[x,89,z],[u,121,z],4,2.6)),
      p=>p[1]>116 ? INK : p[1]>95 ? .1 : spots(p)]),
    [([x,y,z])=>max(fine(x,y),abs(z-(y<76 && x>88 ? 13 : y>=122 && x<60 ? (x<20 || x>34 && x<49 ? -7 : 7) : 0))-.8),()=>INK,true]
  ]);
}
