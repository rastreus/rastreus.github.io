import { carved } from './sections.mjs';
const { sin, cos, hypot } = Math;

export const chert = {
  // A through-cut, including the channel to the rim. The eye hangs in the void.
  'lacuna-chert': carved('lacuna-chert', (x,y,r,dark) => {
    if (hypot(x-61,y-27)<6) return [0, 5, 9, true];
    const vein = sin(.14*x+.07*y+1.6*cos(y*.064));
    return [0, 11+2*vein, vein>.18 ? 9 : -.4, dark>.61 ? 9 : dark>.3 ? .28 : -.4, 1.2*dark];
  }),
};
