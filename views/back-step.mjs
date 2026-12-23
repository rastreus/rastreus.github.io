// The Back Step. The first three are sections measured in the drawing's pixels: at a
// crossing, keep the ribs separate so the cutter doesn't stretch a web between them. The
// rest are bodies, because a section edge-on is only as good as its thickness.
import { carved, dome } from './sections.mjs';
import { drawn, worn, chain, cutout, within, least, ground, line, blade } from './build.mjs';
import { blend, ball, block, limb, outline, slab, FINE, BROAD, INK, PAPER } from './shapes.mjs';
const { abs, min, max, sin, hypot } = Math;
export function layer(i, ...rib) {
  const parts = [];
  parts[i] = rib;
  return parts;
}
const opts = { frame: true, seal: 1, calm: 2 };
export const backStep = {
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

// The dog is two ends of a dog. What joins them is the bellows, so its boards
// must stand wider than its shoulders or there is no instrument end-on.
{
  const id = 'canis-vermiculite', model = {at:[64,64],pen:BROAD,calm:2,scratch:true};
  const eye = worn(id,[[13,29,27,45]],model);
  const flap = [[31,30],[38,30],[43,35],[46,42],[47.5,50],[46.5,57],[43,60.5],[39,60.5],[35,55],[32,47]];
  const fold = x => abs((x-55)/8-Math.round((x-55)/8))*2; // 0 in a valley, 1 on a ridge
  const boards = [[[44.5,61],[53.5,95],21],[[107,55],[95,95],21]];
  const board = ([a,b,w]) => p => {
    const t = (p[1]-a[1])/(b[1]-a[1]), u = p[0]-a[0]-t*(b[0]-a[0]);
    return max(abs(u)*.95-3.6,abs(p[1]-(a[1]+b[1])/2)-(b[1]-a[1])/2,abs(p[2])-w);
  };
  const ends = boards.map(board);
  backStep[id] = drawn(model,[
    [p=>blend(ball(p,[27.5,42,0],[14,15,12]),limb(p,[25,45.5,0],[8,46.5,0],8,5),5),
      p=>(p[2]>2 ? eye(p) : undefined) ?? (p[1]>50 ? .2 : -.25)],
    [p=>ball(p,[5.6,45,0],[4.4,4,4.6]),()=>INK],
    // Both ears hang clear of the cheeks, and swing out where they end
    [p=>slab(outline(p[0],p[1],flap),(abs(p[2])-10.5-(p[1]-30)*.13),2)*.95,p=>p[1]>48 ? INK : .34],
    [p=>blend(ball(p,[35,71,0],[15,19.5,14]),limb(p,[31,54,0],[35,72,0],11,13),6),p=>p[1]>79 ? .02 : -.25],
    [chain([[27,82,8,5.5],[21,86,9,4],[14,87,10,4],[6.5,81.5,9,4.2]]),()=>-.25],
    [chain([[41,86,-8,6],[42,96,-8,4.6],[35,97.5,-8,3.8]]),()=>.34],
    [least(ends),p=>{
      const k = ends[0](p)<ends[1](p) ? 0 : 1, [a,b] = boards[k];
      // Three studs down each edge, front and back
      for (const t of [.24,.58,.9]) if (abs(p[1]-a[1]-t*(b[1]-a[1]))<1.5 && abs(p[0]-a[0]-t*(b[0]-a[0]))<1.8) return PAPER;
      return INK;
    }],
    [p=>{
      const f = fold(p[0]);
      return max(abs(p[1]-73)-11-4.5*f,abs(p[2])-12-5*f,abs(p[0]-75)-24)*.6;
    },p=>{ const f=(p[0]-59)/8; return f-Math.floor(f)<.45 ? INK : p[1]>78 ? .2 : -.25; }],
    [p=>ball(p,[106,83,0],[14.5,19.5,14]),p=>p[1]>86 ? .1 : -.2],
    ...[9,-9].map(z=>[chain([[106,95,z,6],[99,97.5,z*1.2,4.4],[88,98.6,z*1.2,3.4]]),()=>-.25]),
    [chain([[119,90,0,2.4],[122.6,95.5,0,3.6],[118.5,100,0,2.6]]),()=>INK],
    ground(64,103,61,30)
  ]);
}

// A kite with a bird at the front of it. The cross-spar is bent back by its
// string, so edge-on there is a bow to see and not a line.
{
  const id = 'milvus-aerinite', model = {at:[64,64],pen:BROAD,calm:2};
  const face = worn(id,[[31,10,51,26]],model), print = worn(id,[[22,26,100,90]],model);
  const mouse = worn(id,[[101,107,111,115]],model);
  const kite = [[19,61.4],[43,22.6],[102.6,32.6],[78.6,91]];
  // Off the long spar, to the left and to the right of it
  const off = (x,y) => ((x-43)*66-(y-23)*35)/74.7;
  const sail = (x,y) => 9-.012*off(x,y)**2;
  const rod = (a,b,r) => p => limb(p,a,b,r,r);
  const feather = (a,b) => blade(a,b,[.2,.2,1],t=>.8+2.6*Math.sqrt(t),.8);
  const wings = [
    ...[[5.5,57.5,0],[4.6,63,-5],[7,68,-9],[10,72.6,-13]].map(b=>[[21,62,-7],b]),
    ...[[121,29.6,-6],[121.6,36,-10],[118.6,42.4,-15],[114,47.4,-20]].map(b=>[[100,34,-14],b])
  ];
  const quills = wings.map(([a,b])=>feather(a,b));
  // Each bow is two triangles, one dark, one pale, twisted about the knot
  const bows = [[67,102,7,.8,[[67,102],[57.5,94],[55,105]],[[67,102],[77,101.5],[73.5,111]]],
    [42,113.5,-6,-.8,[[43,114],[31,111],[32.5,121]],[[41,113],[50.5,108.5],[50.5,119]]],
    [19,108.5,5,.7,[[20,108.5],[8.4,102.5],[8.4,113]],[[18,108.5],[27,104],[26,114]]]];
  const wing = tone => least(bows.map(([x,,z,twist,...sides])=>p=>
    slab(outline(p[0],p[1],sides[tone]),(p[2]-z-twist*(p[0]-x)),.9)*.7));
  backStep[id] = drawn(model,[
    [p=>blend(ball(p,[41.5,20.6,13],[14.5,13.5,12]),limb(p,[43,24,13],[45,35,10],8,2),3),
      p=>(p[2]>14 ? face(p) : undefined) ?? -.2],
    [chain([[32,19.4,13,5.4],[26.4,20.4,13,5.2],[23.4,25,13,3.6],[22,32,13,1.2]]),()=>INK],
    [p=>max(outline(p[0],p[1],kite),abs(p[2]-sail(p[0],p[1]))-1.1)*.68,p=>{
      const [x,y,z] = p, u = off(x,y), low = (y-61)*82+(x-20)*28>0;
      if (outline(x,y,kite)>-2) return INK;
      if (z>sail(x,y)) return u>0 && low ? 2.5 : u<0 && !low ? 2.25 : print(p);
      return u>0===low ? 2.25 : -.3;
    }],
    // Behind, the two spars, and the string that keeps the bend in the sail
    [least([rod([43,24,6],[78,89,6],1.2),chain([[21,61,-8,1],[38,55,3,1.2],[55,49,6.6,1.2],[80,41,0,1.2],[101,34,-16,1]])]),()=>INK,true],
    [rod([22,61,-9],[99,35,-17],.7),()=>INK,true],
    [least(quills),p=>{
      let k = 0; quills.forEach((f,i)=>{ if (f(p)<quills[k](p)) k = i; });
      const d = quills[k](p);
      if (quills.some((f,i)=>i!==k && f(p)-d<.6)) return INK; // where one lies on the next
      const [a,b] = wings[k], long = b.reduce((s,v,i)=>s+(v-a[i])**2,0);
      return p.reduce((s,v,i)=>s+(v-a[i])*(b[i]-a[i]),0)/long>.76 ? INK : -.3;
    },false,FINE],
    [chain([[78,89,7,.8],[79,96,8,.8],[76,102,10,.8],[67,102,7,.8],[56,101,2,.8],[49.5,108,-9,.8],[42,113.5,-6,.8],[31,112,0,.8],[27,108,8,.8],[19,108.5,5,.8],[10,113,-2,.8],[7.4,120,-4,.8]]),()=>INK,true],
    [wing(0),()=>INK],
    [wing(1),()=>-.3,false,FINE],
    // The mouse stands out in front with the string in its hand
    [chain([[55,47,11,.8],[75,60,17,.8],[90,73,21,.8],[101,86,22,.8],[106,97,22,.8]]),()=>INK,true],
    [p=>block(p,[106,98.5,22],[2.6,2.8,2.6],1),()=>INK],
    [p=>ball(p,[106,109.5,20],[7.6,8.6,7]),p=>(p[2]>20 ? mouse(p) : undefined) ?? -.2,false,FINE],
    [p=>{ const x = 106-abs(p[0]-106); return ball([x,p[1],p[2]],[97.4,102.6,19],[4.4,4.4,2]); },()=>.35,false,FINE],
    [p=>{ const q = [106-abs(p[0]-106),p[1],p[2]]; return min(limb(q,[102.6,117,20],[101.4,120.6,20],1,1),limb(q,[101.4,120.8,20],[98,120.8,23],1,1)); },()=>INK,true],
    [chain([[112,113.6,17,.7],[118,113,13,.7],[120.4,107,11,.7]]),()=>INK,true],
    ground(106,126,12,7)
  ]);
}

// The stair is thick, and both its ends are rounded, or the corners would swing out of
// the frame. The cat is poured down the middle of it, over every edge, to the floor.
{
  const id = 'felis-bitumen', model = {at:[64,64],pen:FINE,calm:2,scratch:true};
  const face = worn(id,[[88,78,122,117]],model), paws = worn(id,[[49,69,62,76],[74,104,93,117]],model);
  const folds = worn(id,[[29,20,39,38],[46,42,54,50],[68,62,79,77]],model);
  const door = worn(id,[[11,84,35,122]],model);
  const steps = [[2,123],[2,36],[27,36],[27,56],[49,56],[49,76],[71,76],[71,96],[93,96],[93,116],[125.6,116],[125.6,123]];
  const rises = [27,49,71,93], treads = [36,56,76,96,116];
  // White along the edge of every step and a line under it, as they are drawn
  const nosing = (x,y) => {
    const k = rises.filter(r=>x>=r).length, u = rises[k]-x, v = y-treads[k];
    if (k>3 || v<4 || u<1 && y<treads[k+1]+4) return PAPER;
    return v<5 || u<2 && y<treads[k+1]+4 ? INK : undefined;
  };
  const deep = 20, side = p => [p[0],p[1],abs(p[2])];
  backStep[id] = drawn(model,[
    [p=>max(outline(p[0],p[1],steps),abs(p[2])-deep,hypot(p[0]-64,p[2])-62.4),p=>{
      const [x,y,z] = p;
      if (y>121) return INK;
      if (z>deep-1) {
        if (x>11 && x<35 && y>84) return door(p) ?? PAPER;
        return nosing(x,y) ?? .32*(1-x/84)+.3*(y-80)/42;
      }
      if (z<1-deep) {
        // Somebody has a lamp lit behind there
        const u = x-26, v = y-76, arch = max(abs(u)-9,v-14,v<-4 ? hypot(u,v+4)-9 : -9);
        if (arch<1.6) return arch>0 || abs(u)<.8 || abs(v-4)<.8 ? INK : PAPER;
        return nosing(x,y) ?? .05;
      }
      // A mouse has a way in at the tall end, under the tail
      if (x<30 && hypot((z-5)/5,max(0,118-y)/6)<1) return INK;
      return -.08;
    }],
    // Down the stairs, thick where it lies along one and thin where it goes over
    [chain([[13,28.4,0,8],[27,27,0,9.4],[36.6,28,0,12.2],[38,43,0,10.6],[51.6,53,0,12],[59,62,0,9],[73.6,73,0,12.2],[77,86,0,10],[96,89,1,11],[104,100,6,12]]),p=>(p[2]>0 ? folds(p) : undefined) ?? INK],
    // Haunch and shoulder on either side
    [p=>{ const q = side(p); return min(ball(q,[25,38,6],[13.4,18,8]),ball(q,[66,79,5],[11.6,17,9])); },()=>INK],
    [p=>{ const q = side(p); return min(limb(q,[55.6,58,10],[55.6,71,11],6.4,5.6),max(ball(q,[55.6,71.4,12],[6.6,5,7]),q[1]-76)); },p=>(p[2]>12 && p[1]>69 ? paws(p) : undefined) ?? INK],
    [chain([[8,27,-3,4],[7.4,15,-2,3.6],[11.6,8.4,1,3.6],[19,6.2,4,3.5],[25.6,9.4,6,3.5],[26,14.4,7,3.2],[21,18.4,6,2.8]]),()=>INK],
    [p=>ball(p,[104.6,102.4,12],[17,14.4,14]),p=>(p[2]>12 ? face(p) : undefined) ?? INK],
    [p=>{ const m = p[0]<104.6 ? [94.5,91,89.8,80.4] : [114.6,91,120.4,80.4]; return ball([p[0],p[1],p[2]],[m[0],m[1],11],[6,6,4]) && limb(p,[m[0],m[1],11],[m[2],m[3],10],5.4,.8); },p=>(p[2]>11 ? face(p) : undefined) ?? INK],
    // One paw comes round the corner of the stair to where you are
    [chain([[95,107,15,6],[88,110.4,22,6],[80.6,111.6,23,5.6]]),p=>(p[2]>23 ? paws(p) : undefined) ?? INK],
    [least([[103.4,102.6],[108,108],[111.6,113]].map(([a,b],i)=>p=>limb(p,[118,a+i*.4,17],[125.2,b-[1,0,1][i],10],.5,.5))),()=>INK,true]
  ]);
}

// A crab where the tea should be. Handle, spout, cup, claws and legs are all things
// with air round them, and stay so from behind.
{
  const id = 'pagurus-kaolin', model = {at:[64,64],pen:BROAD,calm:2,scratch:true};
  const glaze = worn(id,[[35,62,94,95]],model), eyes = worn(id,[[45,25,60,39],[68,25,83,39]],model);
  const cup = worn(id,[[107,93,123,105]],model);
  const bite = [[-2,96],[22,104.4],[-2,109.6]];
  const mirror = p => [p[0]<64 ? p[0] : 128-p[0],p[1],p[2]];
  const legs = [[[12,106,-6],[7,122,-11]],[[21,112,8],[19,122,17]],[[40,106,14],[34.6,122,23]],[[40,104,-12],[31,122,-24]]];
  backStep[id] = drawn(model,[
    [p=>max(ball(p,[64,74,0],[32.4,30.4,31]),47-p[1]),p=>{
      const [x,y,z] = p, r = hypot(x-64,z);
      if (y<52-.0016*r*r && r<24) return INK;
      if (y>56 && y<58.4 || y>60 && y<61.4) return INK;
      if (z>0) return y>62 && y<95 ? glaze(p) ?? -.25 : -.25;
      // The other side of the painting: the same water, and somebody's boat going home
      const u = x-64;
      if (abs(u)<22 && y>88 && y<89.6 || abs(u+3)<14-(y-82) && y>82 && y<87) return INK;
      if (abs(u)<.9 && y>68 && y<83 || u>1.6 && u<(y-68)*.75 && y>68 && y<79.6) return INK;
      return -.2;
    }],
    [p=>ball(p,[64,48,0],[23,5.6,20]),()=>INK],
    // The lid sits on the crab, not on the pot
    [p=>max(ball(p,[64,21,0],[27.4,12,27]),p[1]-21),()=>-.2],
    [p=>max(hypot(p[0]-64,p[2])-28.6,abs(p[1]-22.8)-3)*.95,p=>{
      const t = Math.atan2(p[0]-64,p[2])/(2*Math.PI)*28+.5;
      return abs(p[1]-22.8)<1.4 && t-Math.floor(t)<.56 && t-Math.floor(t)>.06 ? PAPER : INK;
    }],
    [p=>ball(p,[64,5.8,0],[5,4.6,5]),p=>hypot(p[0]-62,p[1]-4,p[2]-4)<1.6 ? PAPER : INK],
    [least([[53,32.2,9],[76.2,32.2,9]].map(c=>p=>ball(p,c,[7.1,6.9,7]))),p=>(p[2]>10 ? eyes(p) : undefined) ?? -.2,false,FINE],
    [p=>min(limb(p,[53.6,37,8],[55.4,52,5],2.7,2.7),limb(p,[75,37,8],[72.4,52,5],2.7,2.7)),()=>.3],
    [p=>{ const f = chain([[50,40,9,.6],[42,41.6,14,.6],[36,41.4,17,.6],[30.6,36,18,.6]]); return f(mirror(p)); },()=>INK,true],
    [chain([[36,56.6,0,3.6],[28,51.4,0,3.6],[20.4,49.6,0,3.5],[13.6,54.6,0,3.5],[11,64,0,3.5],[12.4,73,0,3.5],[18.4,80.6,0,3.5],[26,86,0,3.6],[35,88,0,4]]),p=>p[0]>20 ? .15 : -.2],
    [p=>max(chain([[88,90,0,8.6],[100.6,83,0,8],[107.4,70,0,5.6],[111.6,58,0,3.9],[116,49,0,3.4]])(p),50.4-p[1]),p=>p[1]<51.6 ? INK : p[0]>109+.1*(68-p[1]) ? .24 : -.22],
    // Tea, still pouring
    [p=>limb(p,[118.8,51.6,0],[118.8,92,0],1.2,1.2),()=>INK,true],
    [p=>max(hypot(p[0]-115.4,p[2])-line([[89,8.4],[94,8.2],[100,6.6],[105.6,3.6]])(p[1]),89.4-p[1],p[1]-106)*.8,p=>p[1]<91.6 ? INK : (p[2]>0 ? cup(p) : undefined) ?? -.25],
    [p=>max(ball(p,[20.4,106,7],[12,12.8,10]),-outline(p[0],p[1],bite)),p=>p[1]>110.6 ? .3 : -.25],
    [p=>ball(p,[105,107.6,9],[8.2,7.6,7.4]),()=>-.25],
    [chain([[31,110,8,5],[42,108,14,6.4],[49.4,102.4,14,5]]),()=>-.25],
    [chain([[98,110,9,4],[86,108,14,6.4],[78.6,102.4,14,5]]),()=>-.25],
    // The rest of its legs, folded dark under the pot
    [p=>{ const q = mirror(p), z = abs(q[2]); return min(limb([q[0],q[1],z],[46,97,8],[16,91.6,5],2.4,1.8),limb([q[0],q[1],z],[46,99.6,6],[30,99.4,2],2.2,1.8)); },()=>INK],
    [p=>{ const q = mirror(p); let d = Infinity; for (const [a,b] of legs) d = min(d,limb(q,a,b,1.8,1.2)); return d; },()=>INK],
    ground(64,123,60,30)
  ]);
}
