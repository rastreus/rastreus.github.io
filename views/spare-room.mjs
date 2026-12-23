// The Spare Room. Each rib runs from z-radius to z+radius, with the
// drawing's marks on the near face and the far face under the lamp.
import { carved, dome } from './sections.mjs';
import { layer } from './back-step.mjs';
import { drawn, worn, cutout, chain, least, ground, line } from './build.mjs';
import { ball, blend, limb, BROAD, FINE, INK, PAPER } from './shapes.mjs';
const { abs, min, max, sin, hypot } = Math;
const opts = { frame:true, calm:2 };

export const spareRoom = {
  'helix-coquina': carved('helix-coquina', (x,y,r) => {
    if (y>95 && x>76 || y>110) return layer(3,0,1,.1,true);
    if (x>92) return layer(2,5*sin(x/7),1,0,true);
    if (x<33 || y>87 && x<79) return layer(1,x<17 ? -6 : 6,min(9,r),.38,true);
    // The other cheek has a winding handle, offset on the spindle.
    const hub = hypot(x-61,y-66), crank = hypot(x-72,y-59);
    const shell = 4+dome(x,y,61,66,30,31,14);
    const lift = crank<4 ? 10 : abs(y-66+.64*(x-61))<2 && x>=60 && x<74 ? 4 : 0;
    return [-lift/2,shell+lift/2,abs(hub-22)<1 || hub<4 ? INK : 0,true];
  }, opts),

  'spheniscus-cryolite': carved('spheniscus-cryolite', (x,y,r) => {
    if (y>119) return layer(5,0,1,INK,true);
    if (y<43 && x<72) return [0,min(r,19),INK,true];
    if (y>111 || x<22) return layer(1,5,min(r,8),INK,true);
    // The door swings towards us. Bottle racks project from its inner skin.
    if (x>76) return layer(2,16+(x-76)*.36,3,INK,true,y>51 && y<105 && x<104 ? 4 : 0);
    const shelf = [46,72,91,106].some(h=>abs(y-h)<2);
    const grille = x>29 && x<66 && y>52 && y<103 && (y%7<2 || x<32 || x>63);
    const inset = shelf || x<27 || x>69 ? 0 : 15;
    return [-inset/2,17-inset/2,grille ? .12 : INK,true];
  }, {...opts,scratch:true}),

  'equus-wollastonite': carved('equus-wollastonite', (x,y,r,d,mid) => {
    if (y>119) return layer(6,0,1,INK,true);
    if (x>86 && y>91) {
      const wool = dome(x,y,106,107,16,16,14);
      return layer(1,9,max(1,wool),sin(.7*x+.35*y+.03*(y-106)**2)>.5 ? INK : 0,true);
    }
    if (x>79 && (y<47 || x>103)) return layer(2,6*sin(y/12),1,INK,true);
    const stripe = d>.58 && x<58 ? INK : -.18;
    if (y<46 && x>42) return layer(3,11,min(9,r),0,true);
    if (y>89) return layer(4,mid<36 || mid>84 ? 8 : -8,min(5,r),stripe,true);
    return [0,max(3,dome(x,y,66,68,42,25,17),dome(x,y,36,44,16,36,11)),stripe,true];
  }, opts),

  'crocodilus-phonolite': carved('crocodilus-phonolite', (x,y,r) => {
    if (y>119 || y<15 && x>94) return layer(5,0,1,INK,true);
    if (x<24 && y>48) return layer(1,9,min(6,r),0,true);
    if (y>94) return layer(2,x<58 ? 12 : -12,min(4,r),INK,true);
    if (y<69 && y<.47*x+14) return layer(3,0,min(14,r),.77,true);
    if (y<68 && x<96) return layer(4,-11,1.4,INK,true);
    const key = y<79 && x<95;
    return [0,key ? 19 : 16,key && x%6<1 ? INK : key ? -.22 : .78,true];
  }, opts),

  'cygnus-steatite': carved('cygnus-steatite', (x,y,r) => {
    if (y>110) return layer(4,0,1,INK,true);
    if (y<63 && x>68) return layer(1,-9,min(8,r),0,true);
    if (y<63 && x<68) return layer(2,5,min(10,r),0,true);
    if (y>102) return layer(3,x<56 ? -12 : 12,min(7,r),INK,true);
    const bowl = dome(x,y,62,71,54,34,29);
    const rim = abs(y-72+.13*(x-64))<3;
    return [0,max(3,bowl)+(rim ? 3 : 0),rim ? -.18 : .22,true];
  }, opts),

  'anguis-electrum': carved('anguis-electrum', (x,y,r) => {
    if (y<1) return [];
    if (y>120) return layer(5,0,1,INK,true);
    if (y<48 && x<57) return [6,min(14,r),.1,true];
    if (y<48 && x<87) return layer(1,5,min(10,r),x%8<3 ? INK : .12,true);
    if (y<78) return layer(2,x<57 ? -8 : 8,min(6,r),.45,true);
    // Two runs per coil, with air between. They meet at the ends.
    const t = (x-64)/49, z=17*Math.sqrt(max(0,1-t*t));
    const band = Math.round((y-84)/16);
    const tube = max(2,dome(x,y,64,84+16*band,70,10,8));
    const diamonds = abs((x+band*10)%20-10)+abs(y-84-16*band)<6;
    return [[z,tube,.24,true],[-z,tube,diamonds ? INK : -1,INK]];
  }, {...opts,calm:4}),

};

// The socks blow in opposite directions. The pegs, drops and claws stay
// thin, even edge-on. The shoulders lean forward of the wet coat.
{
  const id = 'bradypus-pumice', model = {at:[64,64],pen:FINE,calm:3,looks:1};
  const wash = cutout(id,(x,y)=>y<22 || x<26 || x>101 || y>102);
  const mask = worn(id,[[40,34,88,72]],model);
  const bib = worn(id,[[39,70,89,104]],model);
  const arm = chain([[33,15,0,4.8],[32,39,0,5.8],[37,57,3,6],[49,70,4,6]]);
  const leg = chain([[48,78,-2,6],[43,92,-7,5],[48,102,-8,5]]);
  const side = ([x,y,z])=>[64-abs(x-64),y,z];
  spareRoom[id] = drawn(model,[
    [([x,y,z])=>{
      const swing = y>102 ? -8 : (x<24 || x>104) ? (y-12)*.34*(x<64 ? 1 : -1) : 0;
      return max(abs(x-64)-61, wash(x,y), abs(z-swing)-1.4);
    },()=>INK,true],
    [p=>arm(side(p)),p=>p[1]<22 ? -.12 : .22],
    [p=>leg(side(p)),()=>.25],
    [p=>ball(p,[64,52,9],[24,20,17]),p=>p[2]>9 ? mask(p) ?? .42 : .47],
    [p=>ball(p,[64,83,-2],[22,22,16]),p=>p[2]>1 ? bib(p) ?? .28 : .28]
  ]);
}

// The rabbit is the conjuror. The one he has pulled out stands in the hat a little
// nearer than he does, so each can be seen past the other.
{
  const id = 'lepus-mirabilite', model = {at:[64,64],pen:BROAD,calm:2,scratch:true};
  const face = worn(id,[[19,31,63,64]],model), ear = worn(id,[[22,16,36,30],[46,17,60,30]],model);
  const front = worn(id,[[14,64,66,111]],model), toes = worn(id,[[12,111,68,120]],model);
  const knuckles = worn(id,[[82,20,99,31]],model), man = worn(id,[[89,33,107,55]],model);
  const jacket = worn(id,[[84,57,112,93]],model), band = worn(id,[[82,97,114,120]],model);
  const spark = (x,y,z,r) => p => min(limb(p,[x-r,y,z],[x+r,y,z],.5,.5),limb(p,[x,y-r,z],[x,y+r,z],.5,.5),limb(p,[x,y,z-r],[x,y,z+r],.5,.5));
  const hat = line([[95,14.6],[108,15.4],[121,14]]);
  const at = 10; // how far forward the hat stands
  spareRoom[id] = drawn(model,[
    [p=>blend(ball(p,[41.6,46,3],[22.4,16.6,17]),ball(p,[42,54,10],[14,10,14]),4),p=>{
      const mark = p[2]>6 ? face(p) : undefined;
      // A Dutch rabbit: dark at both cheeks, and a white blaze right over to the nape
      return mark ?? (abs(p[0]-41.6)>7+.02*(p[1]-30)**2 && p[1]<56 ? INK : -.25);
    }],
    [chain([[32.6,32,2,4.4],[29,24,1,5.6],[26,18.6,0,4]]),p=>(p[2]>1 ? ear(p) : undefined) ?? INK],
    [chain([[48.6,31,3,4.4],[52,22.4,5,5.2],[59.6,19.4,7,4.8],[66.4,21.6,9,4.6],[71,26.6,10,3.4]]),p=>(p[2]>4 ? ear(p) : undefined) ?? INK],
    [p=>{ const q = [41.6+abs(p[0]-41.6),p[1],p[2]]; return min(limb(q,[60,52,16],[69,51,14],.6,.6),limb(q,[58,58,16],[67,58,15],.6,.6)); },()=>INK,true],
    [p=>blend(ball(p,[40,89,0],[26,24.6,18]),ball(p,[40.6,74,0],[19.6,13,14]),5),p=>{
      const [x,y,z] = p;
      if (z>1) return front(p) ?? INK;
      // The waistcoat is only cloth behind, with a strap across it
      if (y>99) return x%4<1.4 && y%4<1.4 ? PAPER : INK;
      const buckle = max(abs(x-40)-3.6,abs(y-86)-3.6);
      return abs(buckle)<.8 || buckle>0 && abs(y-86)<1.2 && abs(x-40)<15 ? PAPER : INK;
    }],
    [p=>ball(p,[10.4,103,-7],[8,8.4,7.6]),()=>-.2],
    [chain([[25,74.6,10,3.8],[15.4,76,14,4],[9,82.4,15,4],[11,90,16,4],[21,92,18,3.6]]),()=>-.25],
    [chain([[57.6,75.4,13,5],[66,66,14,5],[73,54,13,4.6],[77,42,12,4.2],[81.6,31,12,4]]),()=>-.25],
    [p=>ball(p,[89.6,24,12],[10.6,7.8,8]),p=>(p[2]>12 ? knuckles(p) : undefined) ?? -.25],
    [p=>max(min(ball(p,[26,121,9],[13.6,9.6,13]),ball(p,[54,121,9],[13.6,9.6,13])),p[1]-120.6),p=>(p[2]>12 ? toes(p) : undefined) ?? -.25],
    // The man in the hat, and the hair at the back of his head
    [p=>ball(p,[98,42,at],[11.4,14.6,11]),p=>p[2]>at+1.5 ? man(p) ?? INK : INK],
    [p=>blend(limb(p,[98,68,at],[98,90,at],12.6,13),limb(p,[90,62,at],[106,62,at],5,5),5),p=>p[2]>at+1 && p[0]>84.6 && p[0]<111.4 ? jacket(p) ?? INK : INK],
    [chain([[88,62,at,4.2],[80,69,at+4,4.4],[76.6,78,at+7,3.8]]),()=>INK],
    [chain([[107,61,at,4.2],[116,58,at-2,4.2],[118.6,48,at-5,4]]),()=>INK],
    [p=>min(ball(p,[75.4,82.6,at+8],[4,4,4]),ball(p,[118.6,42,4],[3.8,3.8,3.8])),()=>-.25,false,FINE],
    [p=>limb(p,[121,38.4,3],[124.6,33,1],1.5,1.5),()=>-.25,false,FINE],
    [p=>max(hypot(p[0]-98,p[2]-at)-hat(p[1]),94-p[1],p[1]-120.6)*.95,p=>(p[2]>at ? band(p) : undefined) ?? (p[1]<103 && p[1]>98 ? .5 : INK)],
    [p=>ball(p,[98,91.4,at],[25.4,5.2,25]),p=>p[1]>89.6 && p[1]<91.6 && hypot(p[0]-98,p[2]-at)>20 ? PAPER : INK],
    [least([spark(112.4,19.6,8,4.4),spark(123,20.6,2,2.4),spark(70.4,98.4,20,3.2)]),()=>INK,true],
    ground(64,122,60,34)
  ]);
}
