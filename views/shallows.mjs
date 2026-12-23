import { smooth, blend, ball, block, limb, outline, slab, INK, PAPER, FINE } from './shapes.mjs';
const { abs, hypot, min, sin, PI } = Math;

const EYE = [
  '....#####',
  '#####.#..',
  '##.##..#.',
  '.####..#.',
  '.####.#..',
  '...###...'
];
const SAIL = [[-7, -8], [-5, -17], [1, -23], [7, -26], [5, -20], [12, -23], [10, -16], [17, -18], [14, -11],
  [21, -11], [17, -6], [21, -4], [15, 2], [6, -4]];

export const shallows = {
  'mola-strata': {
    size: 64, at: [30, 31], tilt: 13, rest: 12, looks: 3, pen: FINE,
    // She rests twelve degrees off profile. Let the two end views be
    // square to the eye without changing the drawing she leaves from.
    sample: (a, rest) => a - rest * PI / 180 * sin(a) ** 2,
    parts: [
      // The body: a sunfish, blunt in front, dark towards the tail
      [p => blend(ball(p, [-1, 0, 0], [17, 12, 12]), ball(p, [-12, 2, 0], [7.5, 5, 8]), 6), p => {
        const side = abs(p[2]);
        // The eyes sit on the turn of the face, and look half ahead
        const u = 0.72 * (p[0] + 14.6 + side - 5.8), v = p[1] + 4;
        const mark = EYE[Math.floor(v + 3)]?.[Math.floor(u + 4)];
        if (mark === '#') return INK;
        if (mark === '.') return PAPER;
        if (p[0] < -10 && abs(p[1] - 1.8 + 0.035 * side * side) < 0.6 && side < 5.5) return INK;
        if (abs(hypot(p[0] + 7, p[1]) - 9) < 0.6 && p[0] > -1) return INK;
        return 0.6 * smooth(1, 12, p[0]) - 0.22;
      }],
      // The basalt keel, in two slabs
      [p => min(block(p, [-3, 17.5, 0], [8, 4.6, 8], 1), block(p, [11.3, 16.5, 0], [5.3, 5.6, 9], 1.5)), p => {
        if (abs(p[0] - 5.4) < 0.7) return PAPER;
        if (p[1] > 13.6 && p[1] < 14.8 && p[0] < 5) return PAPER;
        const h = sin(Math.floor(p[0] / 2) * 12.9 + Math.floor(p[1] / 2) * 78.2 + Math.floor(p[2] / 2) * 37.7) * 43758.5;
        return h - Math.floor(h) > 0.95 ? PAPER : 0.72;
      }],
      // The sail, ruffled along its battens so that it is never only a line
      [p => {
        const a = Math.atan2(p[1] - 4, p[0] + 2), up = hypot(p[0] + 2, p[1] - 4);
        return slab(outline(p[0], p[1], SAIL), p[2] - 0.16 * up * sin(a * 7), 1.3) * 0.7;
      }, p => abs(sin(Math.atan2(p[1] - 4, p[0] + 2) * 7)) < 0.16 ? INK : 0.3],
      // Chanterelle brow-horns
      [p => {
        const q = [p[0], p[1], abs(p[2])];
        return min(limb(q, [-5, -9, 5], [-7, -16, 7.5], 1.5, 1.8), limb(q, [-7, -16, 7.5], [-13, -17, 9.5], 1.8, 3.4),
          limb(q, [-13, -17, 9.5], [-18, -13, 10.5], 3.4, 1.7));
      }, () => 0.08],
      // The fins at its sides
      [p => {
        const q = [p[0] - 7, p[1] - 1, abs(p[2]) - 14.5], k = 0.72;
        const out = q[0] * k + q[2] * k, off = q[2] * k - q[0] * k;
        return slab(outline(out, q[1], [[-6, 1], [0, -3.5], [6, -5], [4, -1], [7, 1], [3.5, 2], [4, 5], [-2, 3.5]]), off, 1);
      }, () => 0.2]
    ]
  },
};
