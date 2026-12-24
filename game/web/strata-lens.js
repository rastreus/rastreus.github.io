/* strata-lens.js — where the traveller stands, which way she faces, and what that puts where.
   The world is a grid of tiles: tile (x, y) reaches from x to x + 1 and y to y + 1, north is up
   the map, and heights are in tiles too. The picture is measured in cells, each two of the
   game's pixels square, because that is the grain the country is drawn in.
   Nothing here touches the page or the game: `node --test game/tests/lens.test.js`. */
(function (root) {
  /* ---------- Facing. The picture's own: the game is never told of a turn. ---------- */
  var COMPASS = ['Up', 'Right', 'Down', 'Left']; // the game's names for its ways, clockwise from north
  var NAMES = { Up: 'north', Right: 'east', Down: 'south', Left: 'west' };
  var STEPS = { Up: [0, -1], Right: [1, 0], Down: [0, 1], Left: [-1, 0] };

  function turned(way, quarters) { return COMPASS[(COMPASS.indexOf(way) + quarters + 8) % 4]; }
  function yawOf(way) { return COMPASS.indexOf(way) * Math.PI / 2; }
  // The way from one tile to the one beside it, or null if they do not touch
  function wayTo(dx, dy) {
    return COMPASS.find(function (way) { return STEPS[way][0] === dx && STEPS[way][1] === dy; }) || null;
  }
  // The same angle, said so that going there from `yaw` is the short way round
  function nearest(yaw, want) {
    var round = 2 * Math.PI;
    return want + round * Math.round((yaw - want) / round);
  }

  // What a press of the pad asks for in the open country: a turn of the picture, which is no
  // command at all, or one step of the game's own.
  function press(facing, dir) {
    if (dir === 'Left' || dir === 'Right') return { facing: turned(facing, dir === 'Left' ? -1 : 1), step: null };
    return { facing: facing, step: dir === 'Up' ? facing : turned(facing, 2) };
  }

  // Out of a gate you face the way the road goes on, and never the gate you came by.
  // `ground(dx, dy)` is 2 on a road, 1 on open ground, and 0 on what cannot be walked.
  function arriving(gate, ground) {
    var ahead = turned(gate, 2);
    var best = ahead, most = -1;
    [ahead, turned(gate, 1), turned(gate, 3)].forEach(function (way) {
      var sum = 0;
      for (var n = 1; n <= 4; n++) {
        var g = ground(STEPS[way][0] * n, STEPS[way][1] * n);
        if (!g) break;
        sum += g;
      }
      if (sum > most) { best = way; most = sum; }
    });
    return best;
  }

  /* ---------- The one lens ---------- */
  var WIDE = 240, HIGH = 160;
  var REACH = 120;   // cells to a tile, one tile away: the picture takes in a quarter of the round
  var EYE = 0.55;    // how high the eye is
  var BACK = 0.4;    // it stands this far back in its tile, so that the next one can be seen whole
  var LEVEL = 78;    // the row the horizon lies on
  var NEAR = 0.08;   // nothing nearer than this is drawn
  var FAR = 14;      // and nothing past this

  // An eye at the middle of a tile's own (x, y), looking along `yaw`, clockwise from north
  function eyeAt(x, y, yaw, level) {
    var fx = Math.sin(yaw), fy = -Math.cos(yaw);
    if (Math.abs(fx) < 1e-9) fx = 0; // so that a quarter turn is exactly one
    if (Math.abs(fy) < 1e-9) fy = 0;
    return { x: x + 0.5 - BACK * fx, y: y + 0.5 - BACK * fy, yaw: yaw, fx: fx, fy: fy, rx: -fy, ry: fx,
      level: level === undefined ? LEVEL : level };
  }
  // How far ahead a point is, and how far to the right
  function ahead(eye, x, y) { return (x - eye.x) * eye.fx + (y - eye.y) * eye.fy; }
  function aside(eye, x, y) { return (x - eye.x) * eye.rx + (y - eye.y) * eye.ry; }
  function column(side, depth) { return WIDE / 2 + REACH * side / depth; }
  function row(eye, height, depth) { return eye.level + REACH * (EYE - height) / depth; }
  // How far off the ground is that a row of the picture shows, below the horizon
  function groundAt(eye, y) { return REACH * EYE / (y + 0.5 - eye.level); }

  function project(eye, x, y, height) {
    var depth = ahead(eye, x, y);
    return depth < NEAR ? null : { depth: depth, x: column(aside(eye, x, y), depth), y: row(eye, height, depth) };
  }

  // Along the ray through one column, every tile it enters, nearest first. `meet` is given the
  // tile, the depth at which the ray goes in and comes out, and which face it went in by (the
  // way that face looks). It says true to stop there. The eye's own tile is not one of them.
  function cast(eye, col, far, meet) {
    var k = (col + 0.5 - WIDE / 2) / REACH;
    var dx = eye.fx + eye.rx * k, dy = eye.fy + eye.ry * k; // so that the length along it is depth
    var x = Math.floor(eye.x), y = Math.floor(eye.y);
    var sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1;
    var ax = dx ? Math.abs(1 / dx) : Infinity, ay = dy ? Math.abs(1 / dy) : Infinity;
    var tx = dx ? (dx < 0 ? eye.x - x : x + 1 - eye.x) * ax : Infinity;
    var ty = dy ? (dy < 0 ? eye.y - y : y + 1 - eye.y) * ay : Infinity;
    for (;;) {
      var from, face;
      if (tx < ty) {
        from = tx; tx += ax; x += sx; face = dx < 0 ? 1 : 3;
      } else {
        from = ty; ty += ay; y += sy; face = dy < 0 ? 2 : 0;
      }
      if (from > far) return;
      if (meet(x, y, from, Math.min(tx, ty), face, dx, dy)) return;
    }
  }

  /* ---------- Depth is dither ---------- */
  var BANDS = [3.2, 6.5, 10.5]; // where the near ends, and the middle, and the far; past that is haze
  function bandOf(depth) { return depth < BANDS[0] ? 0 : depth < BANDS[1] ? 1 : depth < BANDS[2] ? 2 : 3; }
  // A tone from 0 (paper) to 16 (ink), given up to the air by how far off it is, and always
  // one of the five weaves.
  var KEPT = [1, 0.75, 0.5, 0.25];
  function thinned(tone, band, air) { return 4 * Math.round((tone * KEPT[band] + air * (1 - KEPT[band])) / 4); }

  /* ---------- The one lamp ---------- */
  // High on the left, and carried: it is told by where a face looks from the eye's own side.
  var LAMP = [-0.6, 0.62, 0.5]; // right, up, towards you
  function lit(right, up, toward) { return Math.max(0, right * LAMP[0] + up * LAMP[1] + toward * LAMP[2]); }
  // How much darker than its own stone an upright face is that looks along (nx, ny)
  function shadeOf(eye, nx, ny) {
    return 9 - 16 * lit(nx * eye.rx + ny * eye.ry, 0, -(nx * eye.fx + ny * eye.fy));
  }

  // Which of `views` cuts of a solid is seen, when it faces along `yaw` at (x, y). The first is
  // its front, and they go round as the solid is turned to its own left.
  function viewOf(eye, x, y, yaw, views) {
    var toEye = Math.atan2(eye.x - x, -(eye.y - y));
    return ((Math.round((toEye - yaw) / (2 * Math.PI) * views) % views) + views) % views;
  }

  // The way a creature looks when nobody is near: along the road it keeps, if it can
  function stance(ground) {
    var best = 'Down', most = 0;
    ['Down', 'Right', 'Left', 'Up'].forEach(function (way) {
      var g = ground(STEPS[way][0], STEPS[way][1]);
      if (g > most) { most = g; best = way; }
    });
    return best;
  }

  var api = {
    COMPASS: COMPASS, NAMES: NAMES, STEPS: STEPS, turned: turned, yawOf: yawOf, wayTo: wayTo, nearest: nearest,
    press: press, arriving: arriving, stance: stance,
    WIDE: WIDE, HIGH: HIGH, REACH: REACH, EYE: EYE, BACK: BACK, LEVEL: LEVEL, NEAR: NEAR, FAR: FAR,
    eyeAt: eyeAt, ahead: ahead, aside: aside, column: column, row: row, groundAt: groundAt, project: project, cast: cast,
    BANDS: BANDS, bandOf: bandOf, thinned: thinned, lit: lit, shadeOf: shadeOf, viewOf: viewOf
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.StrataLens = api;
})(typeof window === 'object' ? window : this);
