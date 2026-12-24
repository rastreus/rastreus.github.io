// Where the traveller stands, and what that puts where. No browser: node --test game/tests/lens.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const Lens = require('../web/strata-lens.js');

const near = (a, b, within = 1e-9) => assert.ok(Math.abs(a - b) <= within, `${a} is not ${b}`);
const eye = (way, x = 5, y = 5) => Lens.eyeAt(x, y, Lens.yawOf(way));

test('left and right turn her a quarter and take no step; forward and back are the game’s own steps', () => {
  for (const way of Lens.COMPASS) {
    let facing = way;
    for (let n = 0; n < 4; n++) {
      const turn = Lens.press(facing, 'Right');
      assert.equal(turn.step, null);
      assert.notEqual(turn.facing, facing);
      assert.equal(Lens.press(turn.facing, 'Left').facing, facing, 'left undoes right');
      facing = turn.facing;
    }
    assert.equal(facing, way, 'four quarters are the whole round');
    assert.deepEqual(Lens.press(way, 'Up'), { facing: way, step: way });
    const back = Lens.press(way, 'Down');
    assert.equal(back.facing, way, 'she backs away without turning round');
    assert.deepEqual(Lens.STEPS[back.step].map(n => -n + 0), Lens.STEPS[way].map(n => n + 0));
  }
  assert.deepEqual(['Up', 'Right', 'Down', 'Left'].map(way => Lens.NAMES[way]), ['north', 'east', 'south', 'west']);
});

test('a turn goes the short way round, and a step only to the tile beside', () => {
  near(Lens.nearest(0, Lens.yawOf('Left')), -Math.PI / 2);
  near(Lens.nearest(Lens.yawOf('Left'), 0), 2 * Math.PI);
  near(Lens.nearest(9 * Math.PI, 0) % (2 * Math.PI), 0);
  for (const way of Lens.COMPASS) assert.equal(Lens.wayTo(...Lens.STEPS[way]), way);
  assert.equal(Lens.wayTo(1, 1), null);
  assert.equal(Lens.wayTo(0, 0), null);
  assert.equal(Lens.wayTo(0, -2), null);
});

test('out of a gate she faces the road, and never the gate', () => {
  const lie = roads => (dx, dy) => roads[[dx, dy]] || 0;
  // The road goes straight on from the gate behind her
  assert.equal(Lens.arriving('Up', lie({ '0,1': 2, '0,2': 2, '1,0': 1 })), 'Down');
  // Water straight ahead, and the road to the side
  assert.equal(Lens.arriving('Up', lie({ '1,0': 2, '2,0': 2 })), 'Right');
  assert.equal(Lens.arriving('Up', lie({ '-1,0': 2, '1,0': 1 })), 'Left');
  // Nowhere to go but back
  for (const way of Lens.COMPASS) assert.equal(Lens.arriving(way, () => 0), Lens.turned(way, 2));
  // A short stretch of road ahead beats longer bare ground to the side
  assert.equal(Lens.arriving('Up', lie({ '0,1': 2, '-1,0': 1, '-2,0': 1, '-3,0': 1 })), 'Down');
  // What is past a wall is no road
  assert.equal(Lens.arriving('Up', lie({ '0,2': 2, '0,3': 2, '1,0': 1 })), 'Right');
  assert.equal(Lens.stance(lie({ '1,0': 1, '-1,0': 2 })), 'Left');
  assert.equal(Lens.stance(() => 0), 'Down');
});

test('whichever way she looks, what is ahead is in the middle and what is to the right is on the right', () => {
  for (const way of Lens.COMPASS) {
    const e = eye(way), [dx, dy] = Lens.STEPS[way], [rx, ry] = Lens.STEPS[Lens.turned(way, 1)];
    const at = (forward, right, up = 0) => Lens.project(e, 5.5 + dx * forward + rx * right, 5.5 + dy * forward + ry * right, up);
    near(at(1, 0).x, Lens.WIDE / 2);
    near(at(1, 0).depth, 1 + Lens.BACK);
    assert.ok(at(3, 1).x > Lens.WIDE / 2 && at(3, -1).x < Lens.WIDE / 2, way);
    near(at(3, 1).x + at(3, -1).x, Lens.WIDE);
    near(at(4, 2, Lens.EYE).y, Lens.LEVEL, 1e-9); // what is as high as the eye is on the horizon, however far
    assert.ok(at(2, 0).y > Lens.LEVEL && at(2, 0, 1).y < Lens.LEVEL);
    assert.equal(at(-1, 0), null, 'behind her is not in the picture');
    // The very same picture from every side, to the last bit
    assert.deepEqual(at(2, 1, 0.3), (() => { const n = eye('Up'); return Lens.project(n, 6.5, 3.5, 0.3); })());
  }
});

test('size is one over depth, and a tile of the ground is where its row says', () => {
  const e = eye('Up');
  const wide = depth => Lens.column(1, depth) - Lens.column(0, depth);
  near(wide(1), Lens.REACH);
  near(wide(2) * 2, wide(1));
  near(wide(8) * 8, wide(1));
  for (const y of [90, 120, 159]) near(Lens.row(e, 0, Lens.groundAt(e, y)), y + 0.5, 1e-9);
  let last = Infinity;
  for (let y = Lens.LEVEL; y < Lens.HIGH; y++) {
    const d = Lens.groundAt(e, y);
    assert.ok(d > 0 && d < last, 'the ground comes nearer all the way down');
    last = d;
  }
  assert.ok(last < 1, 'as far as her own feet');
});

test('a ray meets the tiles in order, each where the last one ended, and by the right face', () => {
  for (const yaw of [0, 0.3, Math.PI / 2, 2.2, Math.PI, 4, 1.5 * Math.PI, 6]) {
    const e = Lens.eyeAt(5, 5, yaw);
    for (const col of [0, 60, 119, 120, 200, 239]) {
      let from = null, tile = [Math.floor(e.x), Math.floor(e.y)], met = 0;
      Lens.cast(e, col, 8, (x, y, enter, leave, face, dx, dy) => {
        if (from !== null) near(enter, from, 1e-9);
        assert.ok(leave >= enter && enter <= 8);
        assert.equal(Math.abs(x - tile[0]) + Math.abs(y - tile[1]), 1, 'no tile is skipped');
        // The face it went in by looks back at the tile the ray came from
        assert.deepEqual(Lens.STEPS[Lens.COMPASS[face]].map(n => n + 0), [tile[0] - x, tile[1] - y].map(n => n + 0));
        // And halfway through, it is indeed in that tile
        const half = (enter + leave) / 2;
        if (leave - enter > 1e-6) assert.deepEqual([Math.floor(e.x + dx * half), Math.floor(e.y + dy * half)], [x, y]);
        // Depth, not length, so that a flat wall is flat
        near(Lens.ahead(e, e.x + dx * enter, e.y + dy * enter), enter);
        tile = [x, y]; from = leave; met++;
      });
      assert.ok(met >= 5);
    }
  }
  let met = 0;
  Lens.cast(eye('Up'), 120, 100, () => ++met === 3);
  assert.equal(met, 3, 'it stops where it is told');
});

test('depth is dither: each band keeps less of a thing, until only the air is left', () => {
  assert.deepEqual([1.4, 3.1, 3.3, 6.4, 6.6, 10.4, 10.6, 14].map(Lens.bandOf), [0, 0, 1, 1, 2, 2, 3, 3]);
  for (const air of [0, 4, 8, 12, 16]) for (const tone of [0, 4, 8, 12, 16]) {
    const steps = [0, 1, 2, 3].map(band => Lens.thinned(tone, band, air));
    assert.equal(steps[0], tone, 'the near is as it was painted');
    steps.forEach((t, n) => {
      assert.ok(t % 4 === 0 && t >= 0 && t <= 16, 'always one of the five weaves');
      if (n) assert.ok(Math.abs(t - air) <= Math.abs(steps[n - 1] - air), 'never further from the air');
    });
    assert.ok(Math.abs(steps[3] - air) <= 4);
  }
});

test('the lamp is carried: a face is as light as it stands to her, whichever way that is', () => {
  const shades = Lens.COMPASS.map(way => {
    const e = eye(way), [nx, ny] = Lens.STEPS[Lens.turned(way, 2)]; // the face that looks back at her
    const [lx, ly] = Lens.STEPS[Lens.turned(way, 3)], [rx, ry] = Lens.STEPS[Lens.turned(way, 1)];
    return [Lens.shadeOf(e, nx, ny), Lens.shadeOf(e, lx, ly), Lens.shadeOf(e, rx, ry)];
  });
  for (const [toHer, toLeft, toRight] of shades) {
    near(toHer, shades[0][0]);
    assert.ok(toLeft < toRight, 'the lamp is on the left');
    assert.ok(toHer < toRight);
  }
  assert.ok(Lens.lit(0, 1, 0) > 0, 'and above');
  assert.equal(Lens.lit(1, 0, 0), 0);
});

test('a solid shows the cut that looks at her, and every cut once in a walk round it', () => {
  const seen = [];
  for (let n = 0; n < 16; n++) {
    const a = n / 16 * 2 * Math.PI, e = { x: 2 * Math.sin(a), y: -2 * Math.cos(a) };
    seen.push(Lens.viewOf(e, 0, 0, 0, 16));
  }
  assert.equal(seen[0], 0, 'from where it faces, its front');
  assert.equal(new Set(seen).size, 16);
  assert.deepEqual(seen, seen.map((_, n) => n));
  assert.equal(Lens.viewOf({ x: 0, y: 2 }, 0, 0, Math.PI, 48), 0);
  assert.equal(Lens.viewOf({ x: 0, y: 2 }, 0, 0, 0, 48), 24, 'and its back from behind');
});

test('steps and quarter-turns accelerate from rest, peak in the middle, and settle without overshoot', () => {
  for (const skew of [Lens.PACE.step[2], Lens.PACE.turn[2]]) {
    assert.equal(Lens.ease(0, skew, 0), 0);
    assert.equal(Lens.ease(1, skew, 0), 1);
    assert.equal(Lens.easeSlope(0, skew, 0), 0);
    assert.equal(Lens.easeSlope(1, skew, 0), 0);
    let prev = -1;
    for (let i = 0; i <= 100; i++) {
      const v = Lens.ease(i / 100, skew, 0);
      assert.ok(v >= prev && v <= 1, 'monotonic without overshoot');
      prev = v;
    }
    const early = Lens.easeSlope(0.05, skew, 0);
    const mid = Lens.easeSlope(0.4, skew, 0);
    const late = Lens.easeSlope(0.95, skew, 0);
    assert.ok(early < mid && late < mid, 'accelerates then decelerates');
  }
  assert.ok(Lens.ease(0.15, Lens.PACE.turn[2], 0) > Lens.ease(0.15, Lens.PACE.step[2], 0), 'a head-turn initiates brisker than a step');

  // One step: starts at rest, moves smoothly with gentle cadence, settles at exact target
  const g = Lens.createGlide();
  g.moveTo('shallows', [7, 11, Lens.yawOf('Right'), Lens.LEVEL], 0, { reduced: false });
  assert.equal(g.sample(0).moving, false);

  g.moveTo('shallows', [8, 11, Lens.yawOf('Right'), Lens.LEVEL], 100, { reduced: false });
  const xs = [];
  for (let t = 100; t <= 260; t += 15) xs.push(g.sample(t).eye.x - (0.5 - Lens.BACK));
  assert.ok(xs[1] - xs[0] < xs[4] - xs[3], 'step accelerates off rest');
  assert.ok(xs[xs.length - 2] - xs[xs.length - 3] < xs[4] - xs[3], 'step decelerates into rest');
  const settled = g.sample(300);
  assert.equal(settled.moving, false);
  near(settled.eye.x, 8 + 0.5 - Lens.BACK);
  near(settled.eye.level, Lens.LEVEL);

  // Chained quarter-turn mid-glide keeps moving forward without jumping back or stalling
  g.moveTo('shallows', [8, 11, Lens.yawOf('Down'), Lens.LEVEL], 400, { reduced: false });
  const midTurn = g.sample(470).eye.yaw;
  assert.ok(midTurn > Lens.yawOf('Right') && midTurn < Lens.yawOf('Down'));
  g.moveTo('shallows', [8, 11, Lens.yawOf('Left'), Lens.LEVEL], 470, { reduced: false });
  const afterChain = g.sample(486).eye.yaw;
  assert.ok(afterChain > midTurn, 'chained turn carries momentum forward');
  const endTurn = g.sample(800);
  assert.equal(endTurn.moving, false);
  near(endTurn.eye.yaw, Lens.yawOf('Left'));

  // Wall bump recoils briefly and returns cleanly to exact rest
  g.bump('Left', 900, false);
  const peakBump = g.sample(940);
  assert.equal(peakBump.moving, true);
  assert.ok(peakBump.eye.x < 8 + 0.5 + Lens.BACK, 'bump nudges west');
  const restBump = g.sample(1050);
  assert.equal(restBump.moving, false);
  near(restBump.eye.x, 8 + 0.5 + Lens.BACK);

  // Reduced motion lands at once
  g.moveTo('shallows', [9, 11, Lens.yawOf('Up'), Lens.LEVEL], 1100, { reduced: true });
  const snap = g.sample(1100);
  assert.equal(snap.moving, false);
  near(snap.eye.x, 9.5);
  near(snap.eye.yaw, 0);
});

test('each crossing kind enters through the glide and settles on the landing tile', () => {
  const map = (id, interior = false) => ({ id, interior });
  assert.equal(Lens.crossingKind(map('shallows'), map('cottage', true)), 'doorway');
  assert.equal(Lens.crossingKind(map('cottage', true), map('shallows')), 'doorway');
  assert.equal(Lens.crossingKind(map('shallows'), map('grown')), 'gate');
  assert.equal(Lens.crossingKind(map('shallows'), map('stone')), 'gate');
  assert.equal(Lens.crossingKind(map('shallows'), map('deep')), 'boat');
  assert.equal(Lens.crossingKind(map('deep'), map('shallows')), 'boat');
  assert.equal(Lens.crossingKind(map('shallows'), map('sky')), 'climb');
  assert.equal(Lens.crossingKind(map('sky'), map('quiet_rim')), 'climb');
  assert.equal(Lens.crossingKind(map('sky'), map('shallows')), 'descend');
  assert.equal(Lens.crossingKind(map('quiet_rim'), map('sky')), 'descend');
  assert.equal(Lens.crossingKind(map('quiet_rim'), map('shallows')), 'descend');

  const cases = [
    ['doorway', 'cottage', [5, 7, Lens.yawOf('Up'), Lens.LEVEL], 'Down', 'Up'],
    ['gate', 'grown', [3, 11, Lens.yawOf('Right'), Lens.LEVEL], 'Up', 'Right'],
    ['boat', 'deep', [15, 28, Lens.yawOf('Up'), Lens.LEVEL], 'Down', 'Up'],
    ['climb', 'sky', [4, 26, Lens.yawOf('Right'), Lens.LEVEL], 'Up', 'Right'],
    ['descend', 'shallows', [3, 8, Lens.yawOf('Down'), Lens.LEVEL], 'Up', 'Down']
  ];
  for (const [kind, id, want, gate, head] of cases) {
    const g = Lens.createGlide();
    g.cross(id, want, kind, gate, head, 100, false);
    const start = g.sample(100);
    assert.equal(start.moving, true, kind + ' glides');
    if (kind === 'climb') assert.ok(start.eye.level > Lens.LEVEL, 'climb starts pitched up');
    if (kind === 'descend') assert.ok(start.eye.level < Lens.LEVEL, 'descend starts pitched down');
    if (kind === 'boat') assert.ok(start.eye.level > Lens.LEVEL, 'boat settles from water swell');
    if (kind === 'gate') assert.notEqual(start.eye.yaw, want[2], 'gate turns onto the new road');
    const rest = g.sample(600);
    assert.equal(rest.moving, false, kind + ' settles');
    const expected = Lens.eyeAt(want[0], want[1], want[2], want[3]);
    near(rest.eye.x, expected.x);
    near(rest.eye.y, expected.y);
    near(rest.eye.yaw, expected.yaw);
    near(rest.eye.level, expected.level);

    // Reduced motion crosses straight to rest
    const still = Lens.createGlide();
    still.cross(id, want, kind, gate, head, 100, true);
    assert.equal(still.sample(100).moving, false, kind + ' snaps under reduced motion');
  }
});
