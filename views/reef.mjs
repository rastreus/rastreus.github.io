import { carved, dome } from './sections.mjs';
import { smooth } from './shapes.mjs';
const { abs, hypot, sin, cos, max, min, PI } = Math;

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
};
