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
        sum += g === 2 ? 4 : g;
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

  /* ---------- How the eye moves ----------
     Steps, quarter-turns, horizon lifts, bumps, and crossings share one C1 curve: starts from
     rest (or carries velocity when chained), accelerates to peak pace, and settles cleanly
     onto the target with zero overshoot. `skew` shifts the peak earlier (grounded step vs
     brisk head-turn). */
  function ease(u, skew, slope) {
    if (u <= 0) return 0;
    if (u >= 1) return 1;
    var w = u + skew * u * (1 - u);
    var m = Math.max(0, Math.min(2.2, (slope || 0) / (1 + skew)));
    return (w * w * w - 2 * w * w + w) * m + w * w * (3 - 2 * w);
  }
  function easeSlope(u, skew, slope) {
    if (u <= 0 || u >= 1) return 0;
    var w = u + skew * u * (1 - u);
    var dw = 1 + skew * (1 - 2 * u);
    var m = Math.max(0, Math.min(2.2, (slope || 0) / (1 + skew)));
    return ((3 * w * w - 4 * w + 1) * m + 6 * w * (1 - w)) * dw;
  }

  // Pace of each channel: [base span, ms, front-weight skew].
  var PACE = {
    step: [1, 150, 0.15],
    back: [1, 165, 0.15],
    turn: [Math.PI / 2, 165, 0.45],
    level: [38, 160, 0.35]
  };

  // Which kind of threshold connects two spaces: doorway, gate, boat, or stairs (up/down).
  var HEIGHTS = { shallows: 0, grown: 0, stone: 0, sky: 1, quiet_rim: 2 };
  function crossingKind(fromMap, toMap) {
    if (!fromMap || !toMap || fromMap.id === toMap.id) return null;
    if (Boolean(fromMap.interior) !== Boolean(toMap.interior)) return 'doorway';
    var ends = fromMap.id + '>' + toMap.id;
    if (/\bdeep\b/.test(ends) || ends === 'doorstep_pier>shallows') return 'boat';
    var a = HEIGHTS[fromMap.id], b = HEIGHTS[toMap.id];
    if (a !== undefined && b !== undefined && a !== b) return b > a ? 'climb' : 'descend';
    return 'gate';
  }

  // Starting offset and feel for a crossing onto the landing tile facing `heading`,
  // with `gate` naming the direction of the threshold tile beside her (or null).
  var CROSSINGS = {
    doorway: { pull: 0.5,  pitch: 0,   bob: 2.2, dur: 260, skew: 0.25 },
    gate:    { pull: 0.62, pitch: 0,   bob: 1.4, dur: 280, skew: 0.22 },
    boat:    { pull: 0.68, pitch: 5,   bob: 3.0, dur: 310, skew: 0.12 },
    climb:   { pull: 0.64, pitch: 11,  bob: 1.8, dur: 300, skew: 0.18 },
    descend: { pull: 0.64, pitch: -11, bob: 1.8, dur: 300, skew: 0.18 }
  };
  function crossingPose(kind, gate, heading) {
    var back = gate ? STEPS[gate] : [-STEPS[heading][0], -STEPS[heading][1]];
    var yaw = yawOf(heading), turnIn = 0;
    if (gate && heading !== turned(gate, 2)) {
      var away = nearest(yaw, yawOf(turned(gate, 2)));
      turnIn = Math.max(-0.42, Math.min(0.42, (away - yaw) * 0.45));
    }
    var spec = CROSSINGS[kind] || CROSSINGS.gate;
    return {
      dx: back[0] * spec.pull, dy: back[1] * spec.pull, dyaw: turnIn,
      dlevel: spec.pitch, bob: spec.bob, dur: spec.dur, skew: spec.skew
    };
  }

  // One traveller-eye glide controller: zero allocations on the hot path, exact rest at u = 1.
  function createGlide() {
    var map = null;
    var at = [0, 0, 0, LEVEL];
    var vel = [0, 0, 0, 0];
    var tracks = [0, 1, 2, 3].map(function () { return { from: 0, to: 0, start: 0, dur: 0, skew: 0, s0: 0 }; });
    var bob = { active: false, start: 0, dur: 0, amp: 0 };
    var recoil = { active: false, dx: 0, dy: 0, start: 0, dur: 0 };
    var isMoving = false;
    var lastKind = null;

    function evalTrack(i, now) {
      var tr = tracks[i];
      if (tr.dur <= 0 || now >= tr.start + tr.dur) {
        at[i] = tr.to;
        vel[i] = 0;
        tr.from = tr.to;
        tr.dur = 0;
        return false;
      }
      var u = Math.max(0, (now - tr.start) / tr.dur);
      var span = tr.to - tr.from;
      at[i] = tr.from + span * ease(u, tr.skew, tr.s0);
      vel[i] = (span / tr.dur) * easeSlope(u, tr.skew, tr.s0);
      return true;
    }

    function setTrack(i, from, to, now, dur, skew, s0) {
      var tr = tracks[i];
      if (Math.abs(to - from) < 1e-6 || dur <= 0) {
        tr.from = tr.to = at[i] = to;
        tr.dur = vel[i] = 0;
        return;
      }
      tr.from = from; tr.to = to; tr.start = now; tr.dur = dur; tr.skew = skew; tr.s0 = s0 || 0;
    }

    function retarget(i, want, now, dur, skew) {
      var tr = tracks[i];
      if (Math.abs(want - tr.to) < 1e-6) return false;
      var cur = at[i], d = want - cur;
      if (Math.abs(d) < 1e-6) {
        tr.from = tr.to = at[i] = want;
        tr.dur = vel[i] = 0;
        return false;
      }
      var s0 = (vel[i] * dur) / d;
      if (s0 < 0 || !isFinite(s0)) s0 = 0;
      setTrack(i, cur, want, now, dur, skew, Math.min(2.2, s0));
      return true;
    }

    function snap(mapId, x, y, yaw, level) {
      map = mapId;
      var vals = [x, y, yaw, level];
      for (var i = 0; i < 4; i++) {
        at[i] = vals[i];
        vel[i] = 0;
        tracks[i].from = tracks[i].to = vals[i];
        tracks[i].dur = 0;
      }
      bob.active = false;
      recoil.active = false;
      isMoving = false;
      lastKind = null;
    }

    return {
      reset: function () { map = null; bob.active = false; recoil.active = false; isMoving = false; lastKind = null; },

      cross: function (mapId, want, kind, gate, heading, now, reduced) {
        if (reduced) return snap(mapId, want[0], want[1], want[2], want[3]);
        var pose = crossingPose(kind, gate, heading);
        map = mapId;
        lastKind = kind;
        recoil.active = false;
        setTrack(0, want[0] + pose.dx, want[0], now, pose.dur, pose.skew, 0.45);
        setTrack(1, want[1] + pose.dy, want[1], now, pose.dur, pose.skew, 0.45);
        setTrack(2, want[2] + pose.dyaw, want[2], now, pose.dur, pose.skew, 0.25);
        setTrack(3, want[3] + pose.dlevel, want[3], now, pose.dur, pose.skew, 0.35);
        at[0] = tracks[0].from; at[1] = tracks[1].from; at[2] = tracks[2].from; at[3] = tracks[3].from;
        bob.active = pose.bob > 0; bob.start = now; bob.dur = pose.dur; bob.amp = pose.bob;
        isMoving = true;
      },

      bump: function (dir, now, reduced) {
        if (reduced || !map || !STEPS[dir]) return;
        var s = STEPS[dir];
        recoil.active = true; recoil.dx = s[0] * 0.065; recoil.dy = s[1] * 0.065; recoil.start = now; recoil.dur = 120;
        isMoving = true;
      },

      moveTo: function (mapId, want, now, opts) {
        var reduced = opts && opts.reduced;
        if (reduced || !map || map !== mapId) return snap(mapId, want[0], want[1], want[2], want[3]);
        for (var i = 0; i < 4; i++) evalTrack(i, now);
        if (Math.abs(want[0] - at[0]) + Math.abs(want[1] - at[1]) > 3) {
          return snap(mapId, want[0], want[1], want[2], want[3]);
        }
        var posChanged = Math.abs(want[0] - tracks[0].to) > 1e-6 || Math.abs(want[1] - tracks[1].to) > 1e-6;
        if (posChanged) {
          var dist = Math.hypot(want[0] - at[0], want[1] - at[1]);
          var pace = opts && opts.backing ? PACE.back : PACE.step;
          var dur = pace[1] * Math.min(1.6, 1 + 0.3 * Math.max(0, dist - 1));
          retarget(0, want[0], now, dur, pace[2]);
          retarget(1, want[1], now, dur, pace[2]);
          bob.active = true; bob.start = now; bob.dur = dur; bob.amp = 1.2;
          recoil.active = false;
        }
        var targetYaw = nearest(tracks[2].to, want[2]);
        if (Math.abs(targetYaw - tracks[2].to) > 1e-6) {
          var shortYaw = nearest(at[2], want[2]);
          var ang = Math.abs(shortYaw - at[2]);
          var tDur = PACE.turn[1] * Math.min(1.55, 1 + 0.35 * Math.max(0, ang / (Math.PI / 2) - 1));
          retarget(2, shortYaw, now, tDur, PACE.turn[2]);
        }
        if (Math.abs(want[3] - tracks[3].to) > 1e-6) {
          retarget(3, want[3], now, PACE.level[1], PACE.level[2]);
        }
      },

      sample: function (now) {
        var active = false;
        for (var i = 0; i < 4; i++) if (evalTrack(i, now)) active = true;
        var bobY = 0;
        if (bob.active) {
          if (now < bob.start + bob.dur) {
            var bu = Math.max(0, (now - bob.start) / bob.dur);
            bobY = bob.amp * Math.sin(Math.PI * ease(bu, 0.2, 0));
            active = true;
          } else bob.active = false;
        }
        var bx = 0, by = 0;
        if (recoil.active) {
          if (now < recoil.start + recoil.dur) {
            var ku = Math.max(0, (now - recoil.start) / recoil.dur);
            var k = Math.sin(Math.PI * Math.pow(ku, 0.7));
            bx = recoil.dx * k; by = recoil.dy * k;
            active = true;
          } else recoil.active = false;
        }
        isMoving = active;
        return { eye: eyeAt(at[0] + bx, at[1] + by, at[2], at[3] + bobY), moving: active };
      },

      moving: function () { return isMoving; },
      peek: function () { return { map: map, x: at[0], y: at[1], yaw: at[2], level: at[3], moving: isMoving, crossing: lastKind }; }
    };
  }

  var api = {
    COMPASS: COMPASS, NAMES: NAMES, STEPS: STEPS, turned: turned, yawOf: yawOf, wayTo: wayTo, nearest: nearest,
    press: press, arriving: arriving, stance: stance,
    WIDE: WIDE, HIGH: HIGH, REACH: REACH, EYE: EYE, BACK: BACK, LEVEL: LEVEL, NEAR: NEAR, FAR: FAR,
    eyeAt: eyeAt, ahead: ahead, aside: aside, column: column, row: row, groundAt: groundAt, project: project, cast: cast,
    BANDS: BANDS, bandOf: bandOf, thinned: thinned, lit: lit, shadeOf: shadeOf, viewOf: viewOf,
    PACE: PACE, ease: ease, easeSlope: easeSlope, crossingKind: crossingKind, crossingPose: crossingPose, createGlide: createGlide
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.StrataLens = api;
})(typeof window === 'object' ? window : this);
