/* strata-country.js — the country as solids, seen through strata-lens.js.
   A picture is made in three passes over typed arrays, one number to a cell (two of the game's
   pixels square): what is there, as a tone and a depth; the line where a near thing breaks from
   a far one; and the tones through the one 4×4 screen, onto the pen of strata-app.js.
     blocks   walls, houses, shelves: a tile's whole square, as high as it is
     solids   trees, posts, stones: modelled once in MODELS, cut from sixteen sides under the lamp
     spans    beams, bars, boards: flat, upright, from one point to another
     figures  creatures: their own strips (views/), at the game's full grain
   It knows the page and the game only by what it is given: `node --test game/tests/country.test.js`. */
(function (root) {
  var Lens = typeof module === 'object' && module.exports ? require('./strata-lens.js') : root.StrataLens;
  var WIDE = Lens.WIDE, HIGH = Lens.HIGH, REACH = Lens.REACH, EYE = Lens.EYE, FAR = Lens.FAR;
  var CELLS = WIDE * HIGH;
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  // A tone is 0 (paper) to 16 (ink), and is the lamp's to change. A mark is not.
  var PAPER = 20, INK = 21, WARM = 22, WATER = 23, NONE = 255;

  var tone = new Uint8Array(CELLS);
  var deep = new Float32Array(CELLS);  // how far off, in tiles
  var kind = new Uint8Array(CELLS);    // 0 ground and air, 1 a solid, 2 a thread or a leaf, which has no outline

  function even4(n) { return n <= 0 ? 0 : n >= 16 ? 16 : 4 * Math.round(n / 4); }
  function toss(n) { return ((n * 7 + (n * n) % 11) % 13) / 12; }
  function wave(n, period) { return Math.abs((n % period) / period * 2 - 1); }
  // One hash for the whole country, so a place keeps its marks
  function hashOf(x, y) {
    var h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663);
    h = Math.imul(h ^ (h >>> 13), 1540483477);
    return (h ^ (h >>> 15)) >>> 0;
  }

  /* ---------- What each country is made of ----------
     Drawn on a grid of 64 to a tile. `rock` is its stone, `house` what is built of it, by how
     far along and how high up; `tide` the water's tone, its swell and its pace; `fleck` the mark
     on bare ground; `plant` what grows there, `air` what everything far off is given up to. */
  function courses(high, long, tones) { // laid stone or shingle, each course half over the last
    return function (u, v) {
      var n = Math.floor(v / high), across = (u + (n % 2) * long / 2) % long;
      return v % high < 2 || across < 2 ? PAPER : tones(n, Math.floor((u + (n % 2) * long / 2) / long));
    };
  }
  var LANDS = {
    'Shallows': { high: 1.15, tide: [4, 3.2, 0.7], fleck: [[0, 6, 12, 2], [14, 0, 6, 2]], plant: 'rush', air: 0,
      rock: function (u, v) { // slabs of dark slate, split down their length
        var bed = (v + 3 * Math.round(3 * wave(u + (v >> 5) * 40, 128))) % 30;
        return bed < 2 || (u + (v / 30 | 0) * 23) % 58 < 2 ? PAPER : 9;
      },
      house: courses(10, 26, function (n, m) { return (n * 5 + m * 3) % 7 ? 8 : 12; }) },
    'Grown Country': { high: 1.5, tide: [4, 3.2, 0.5], fleck: [[0, 6, 2, 8], [6, 0, 2, 14], [12, 4, 2, 10]], plant: 'fern', air: 0,
      rock: function (u, v) { return u % 32 < 3 || v % 40 < 3 ? INK : (u + v) % 64 > 52 ? 0 : 3; } }, // the glass of the Conservatory
    'Stone Country': { high: 1.25, tide: [4, 3.2, 0.7], fleck: [[0, 0, 8, 2], [10, 4, 2, 8], [2, 12, 12, 2]], plant: 'shard', air: 0,
      rock: function (u, v) { return v % 26 < 2 || (u + (v / 26 | 0) * 37) % 90 < 2 ? PAPER : (v / 26 | 0) % 2 ? 6 : 10; } },
    'The Deep': { high: 1.35, tide: [10, 4, 0.35], fleck: [[0, 4, 2, 2], [12, 0, 2, 2], [8, 12, 2, 2]], plant: 'kelp', air: 12,
      rock: function (u, v) {
        var bed = (v + Math.round(4 * wave(u + (v >> 5) * 29, 96))) % 36;
        var col = (u + (v / 36 | 0) * 41) % 72;
        return bed < 2 && (u >> 3) % 3 !== 0 ? 8 : col < 2 && bed < 20 ? 16 : (v / 36 | 0) % 2 ? 14 : 12;
      } },
    'The Sky': { high: 1.05, tide: [1, 3, 0.7], fleck: [[0, 0, 22, 2], [28, 4, 8, 2]], plant: 'tuft', air: 0,
      rock: function (u, v) { return v % 22 < 2 ? INK : 2; } },
    'Quiet Rim': { high: 1.1, tide: [4, 0, 0], fleck: [[0, 0, 2, 2]], plant: 'tuft', air: 4,
      rock: function (u, v) { var a = (u + v) % 32, b = (u - v + 128) % 32;
        return v % 34 < 2 ? PAPER : a < 3 || b < 3 ? 14 : 6; } }
  };
  // The ceiling and walls meet on the same course. Height is in tiles, skins in 64ths.
  var ROOMS = {
    cottage: { high: 1.6, wall: boards },
    cairn_study: { high: 1.8, wall: function (u, v) {
      return v < 42 ? boards(u, v) : v < 47 || v > 106 ? 13 : shelves(u, v - 47);
    } },
    conservatory: { high: 1.96, wall: function (u, v) {
      if (v < 18) return boards(u, v);
      if (u % 64 < 5 || v % 48 < 4) return 14;
      return (u + v) % 48 < 2 || (u - v + 144) % 48 < 2 ? 9 : (u + v) % 48 < 12 ? PAPER : 2;
    } },
    loom_vault: { high: 1.96, wall: function (u, v) {
      var x = u % 64, y = v % 64;
      if (v < 9 || v > 114 || x < 4) return 14;
      var fold = Math.abs(x - 32) + Math.abs(y - 32);
      return fold < 6 ? WARM : fold < 22 ? 3 : fold < 26 ? INK : fold < 34 ? 10 : 5;
    } }
  };
  function boards(u, v) { return v < 7 ? 12 : v < 9 || v > 92 && v < 97 ? INK : u % 32 < 2 ? 8 : 1; }
  function bench(u, v) { return v > 32 ? (v > 34 ? INK : 12) : v < 6 ? 12 : u % 16 < 2 ? 10 : 4; }
  function shelves(u, v) {
    var shelf = v % 22, book = (u >> 2) + (v / 22 | 0) * 7;
    if (v < 4 || shelf < 3) return INK;
    if (u % 64 < 4) return 12;
    if (shelf > 11 + 7 * toss(book)) return 14;
    return book % 11 === 3 ? WARM : u % 4 === 0 ? INK : book % 3 ? 2 : 8;
  }
  function doorway(shut) {
    return function (u, v) {
      if (v > 62) return u % 64 > 5 && u % 64 < 59 && v < 66 ? INK : 0;
      var x = u % 64;
      if (x < 8 || x > 55) return 4;
      if (x < 12 || x > 51 || v > 57) return WARM;
      if (shut && (v % 16 < 4 || (x - 12) % 13 < 3)) return PAPER;
      return shut ? 16 : x < 15 ? INK : (x - 15) % 12 < 2 ? 12 : x > 44 && x < 48 && v > 24 && v < 28 ? WARM : 4;
    };
  }
  function eaves(wall) { // a house has a roof: over its wall hang three courses of shingle
    var shingle = courses(9, 16, function () { return 14; });
    return function (u, v) { return v < 66 ? wall(u, v) : v < 69 ? INK : shingle(u, v); };
  }
  function wood(u, v) { return 12 + 4 * ((u * 5 + (v >> 3) * 31 >> 3) % 2); } // the trees behind the trees
  function sheer(t) { return function (u, v) { return v % 20 < 2 ? INK : t; }; }

  // A skin of 256 by 128 (four tiles along, two up), and two coarser ones, each the weight of
  // the cells it stands for, so that a far wall is a weave and not a noise.
  function weigh(cells) {
    var sum = 0, wet = 0;
    for (var i = 0; i < cells.length; i++) {
      var c = cells[i];
      if (c === WATER) wet++;
      sum += c === INK || c === WARM ? 16 : c === WATER ? 4 : c === PAPER ? 0 : c;
    }
    return wet * 2 > cells.length ? WATER : Math.round(sum / cells.length);
  }
  function coarser(from, wide, high) {
    var out = new Uint8Array(wide * high / 16), some = new Uint8Array(16);
    for (var y = 0; y < high / 4; y++) for (var x = 0; x < wide / 4; x++) {
      for (var i = 0; i < 16; i++) some[i] = from[(y * 4 + (i >> 2)) * wide + x * 4 + (i & 3)];
      out[y * wide / 4 + x] = weigh(some);
    }
    return out;
  }
  function skin(paint) {
    var whole = new Uint8Array(256 * 128);
    for (var v = 0; v < 128; v++) for (var u = 0; u < 256; u++) whole[v * 256 + u] = paint(u, v);
    var half = coarser(whole, 256, 128);
    return [whole, half, coarser(half, 64, 32)];
  }
  var skins = {};
  function skinOf(name, land) {
    var key = name + '|' + land;
    if (skins[key]) return skins[key];
    var made = LANDS[land];
    var wall = made.house || made.rock;
    return (skins[key] = skin(
      ROOMS[name] ? ROOMS[name].wall : name === 'rock' ? made.rock : name === 'house' ? eaves(wall) : name === 'door' ? eaves(doorway(false)) :
      name === 'vaultDoor' ? function (u, v) { return v < 66 ? doorway(false)(u, v) : made.rock(u, v); } :
      name === 'barred' ? eaves(doorway(true)) : name === 'boards' ? boards : name === 'bench' ? bench : name === 'shelves' ? shelves :
      name === 'wood' ? wood : name === 'bed' ? sheer(8) : sheer(5)));
  }

  /* ---------- The ground ----------
     A tile's marks depend on what it is, on its neighbours, and on its own hash, so tiles that
     come out alike share one drawing. Four grains of it: 64, 16, 4 and 1 to a tile. */
  var plots = {};
  function plot(key, draw) {
    if (plots[key]) return plots[key];
    var cells = new Uint8Array(4096);
    draw(function (x, y, w, h, t) {
      for (var v = Math.max(0, y); v < Math.min(64, y + h); v++) for (var u = Math.max(0, x); u < Math.min(64, x + w); u++) cells[v * 64 + u] = t;
    });
    var second = coarser(cells, 64, 64), third = coarser(second, 16, 16);
    return (plots[key] = [cells, second, third, coarser(third, 4, 4)]);
  }

  function groundOf(world, x, y) {
    var ch = world.at(x, y), own = hashOf(x, y), land = LANDS[world.land];
    var is = function (dx, dy, what) { return what.indexOf(world.at(x + dx, y + dy)) >= 0; };
    var sides = function (what) { return (is(0, -1, what) ? 1 : 0) | (is(1, 0, what) ? 2 : 0) | (is(0, 1, what) ? 4 : 0) | (is(-1, 0, what) ? 8 : 0); };
    var key, n;
    if (ch === '~' || ch === 'V') {
      n = 15 & ~sides('~V');
      return plot('water' + ch + n + world.land, function (box) {
        box(0, 0, 64, 64, ch === 'V' ? 14 : WATER);
        // The bank it is cut from, dark, and a line of light where the water meets it
        var bank = land.air > 8 ? 16 : 12;
        [[1, 0, 0, 64, 8, 0, 8, 64, 3], [2, 56, 0, 8, 64, 53, 0, 3, 64], [4, 0, 56, 64, 8, 0, 53, 64, 3], [8, 0, 0, 8, 64, 8, 0, 3, 64]].forEach(function (b) {
          if (!(n & b[0])) return;
          box(b[1], b[2], b[3], b[4], bank);
          box(b[5], b[6], b[7], b[8], PAPER);
        });
      });
    }
    if (ch === ',' || ch === 'H' || ch === 'd' && !world.inside) {
      n = 15 & ~sides(',=dH');
      key = own % 16;
      own = hashOf(key, 16); // all it is drawn from is in its name
      return plot('road' + n + '.' + key + (ch === 'H' ? 'H' : ''), function (box) {
        // A clean track with a broken verge of small stones, and a rut here and there
        for (var k = 0; k < 6; k++) {
          var at = 2 + k * 11 + (own >>> k) % 4, long = 5 + (own >>> k + 2) % 5, inset = (own >>> k + 4) % 3;
          if (n & 1) box(at, inset, long, 3, INK);
          if (n & 4) box(at + 2, 61 - inset, long, 3, INK);
          if (n & 8) box(inset, at, 3, long, INK);
          if (n & 2) box(61 - inset, at + 2, 3, long, INK);
        }
        box(12 + key, 20 + key * 2, 9, 2, 8);
        box(36 - key, 44 - key, 7, 2, 8);
        if (ch !== 'H') return;
        box(18, 18, 28, 28, WARM);
        box(21, 21, 22, 22, PAPER);
        box(30, 22, 4, 20, WARM);
        box(22, 30, 20, 4, WARM);
      });
    }
    if (ch === '=') {
      n = sides(',=dH') & 5; // the boards lie across the way that is walked
      return plot('deck' + (n ? 'x' : 'y') + own % 4, function (box) {
        for (var b = 0; b < 64; b += 16) {
          var nail = (own % 4 * 13 + b * 5) % 56;
          if (n) { box(0, b, 64, 3, INK); box(nail, b + 7, 3, 3, INK); }
          else { box(b, 0, 3, 64, INK); box(b + 7, nail, 3, 3, INK); }
        }
      });
    }
    if (world.inside && ch !== '"') {
      if (ch === '+') {
        n = sides('+');
        return plot('rug' + n, function (box) {
          box(0, 0, 64, 64, WARM);
          box(n & 8 ? 0 : 5, n & 1 ? 0 : 5, 64 - (n & 8 ? 0 : 5) - (n & 2 ? 0 : 5), 64 - (n & 1 ? 0 : 5) - (n & 4 ? 0 : 5), PAPER);
          for (var d = 0; d < 9; d++) {
            box(32 - d, 23 + d, 2 * d, 1, WARM);
            box(32 - d, 41 - d, 2 * d, 1, WARM);
          }
        });
      }
      return plot('floor' + (x & 1), function (box) {
        for (var b = 0; b < 64; b += 21) box(b, 0, 1, 64, INK);
        box(0, x & 1 ? 40 : 12, 21, 1, INK);
        box(21, x & 1 ? 8 : 50, 21, 1, INK);
        box(42, x & 1 ? 30 : 25, 21, 1, INK);
      });
    }
    // Bare or grown ground is a thin weave, so that a clean road can be told from it far off
    key = own % 5 === 0 ? own % 7 : -1;
    var bed = ch === '"' || ch === 'T' || ch === 'B' ? 'bed' : 'bare';
    return plot(bed + key + world.land, function (box) {
      box(0, 0, 64, 64, bed === 'bed' ? 6 : 3);
      if (key < 0 || bed === 'bed') return;
      land.fleck.forEach(function (f) { box(12 + key * 3 + f[0], 14 + (key * 11) % 30 + f[1], f[2], f[3], INK); });
    });
  }

  /* ---------- One solid, one lamp ----------
     A model is a few plain shapes about the middle of a tile, x east, y south, z up, in tiles.
     It is cut from sixteen sides, each cut kept as tones and depths, and laid on the picture at
     whatever size its distance gives it. The tones go through the screen only afterwards, so a
     cut can be any size and its weave is never scaled. */
  var SIDES = 16, FINE = 64;
  function ball(x, y, z, a, b, c, paint) { return { ball: [x, y, z, a, b, c], paint: paint }; }
  function post(x, y, low, high, foot, head, paint) { return { post: [x, y, low, high, foot, head], paint: paint }; }
  function box(x0, y0, z0, x1, y1, z1, paint) { return { box: [x0, y0, z0, x1, y1, z1], paint: paint }; }
  // Foliage: the lamp's tone, broken by the leaves' own hollows, which are fixed in the solid
  function leaf(grain) {
    return function (t, x, y, z) {
      var h = hashOf(Math.floor(x * grain) + 90, Math.floor(y * grain) * 57 + Math.floor(z * grain) * 131) % 7;
      return Math.min(16, t + 2 + (h === 0 ? 7 : h < 3 ? 3 : h === 6 ? -4 : 0));
    };
  }
  function wisp(grain) {
    return function (t, x, y, z) {
      var h = hashOf(Math.floor(x * grain) + 37, Math.floor(y * grain) * 43 + Math.floor(z * grain * 2) * 89) % 8;
      if (h === 0 && z > 0.28) return NONE;
      return Math.max(4, Math.min(12, Math.round(t * 0.45 + 5 + (h < 3 ? 2 : h > 5 ? -2 : 0))));
    };
  }
  function plus(n) { return function (t) { return Math.min(16, t + n); }; }
  function mark(m) { return function () { return m; }; }
  var bark = plus(6);

  var MODELS = {
    // Three trees, no two alike round their own trunk either
    tree0: { wide: 1.5, high: 2, parts: [post(0, 0, 0, 0.9, 0.1, 0.06, bark), post(0, 0, 0, 0.1, 0.16, 0.09, bark),
      ball(0, 0, 1.2, 0.56, 0.52, 0.46, leaf(9)), ball(-0.2, 0.16, 1.5, 0.36, 0.34, 0.32, leaf(9)), ball(0.26, -0.14, 1.02, 0.36, 0.38, 0.28, leaf(9))] },
    tree1: { wide: 1.3, high: 2.2, parts: [post(0, 0, 0, 1.1, 0.09, 0.05, bark), post(0, 0, 0, 0.08, 0.15, 0.08, bark),
      ball(0.04, 0, 0.98, 0.48, 0.44, 0.3, leaf(9)), ball(-0.05, 0.05, 1.36, 0.4, 0.42, 0.34, leaf(9)), ball(0.02, -0.03, 1.76, 0.26, 0.26, 0.32, leaf(9))] },
    tree2: { wide: 1.6, high: 1.7, parts: [post(0, 0, 0, 0.8, 0.11, 0.07, bark), post(0.16, 0.1, 0.3, 0.95, 0.04, 0.04, bark),
      ball(-0.24, 0, 1, 0.44, 0.46, 0.34, leaf(9)), ball(0.28, 0.1, 1.08, 0.42, 0.4, 0.36, leaf(9)), ball(0, -0.2, 1.3, 0.4, 0.4, 0.28, leaf(9))] },
    // Grown Country: wide, low parasols with a second storey of fruiting caps.
    grove0: { wide: 1.8, high: 2.2, parts: [
      post(0, 0, 0, 1.64, 0.17, 0.07, bark), post(0, 0, 0, 0.34, 0.33, 0.12, bark),
      ball(0, 0, 1.57, 0.79, 0.65, 0.19, leaf(7)), ball(-0.12, 0, 1.73, 0.58, 0.54, 0.31, leaf(7)),
      ball(0.21, 0.08, 0.9, 0.28, 0.25, 0.09, plus(2)), ball(-0.14, 0.06, 0.72, 0.23, 0.18, 0.06, bark)] },
    grove1: { wide: 1.7, high: 1.9, parts: [
      post(-0.16, 0, 0, 1.34, 0.14, 0.06, bark), post(0.18, 0.09, 0, 0.95, 0.1, 0.06, bark),
      ball(-0.17, 0, 1.37, 0.62, 0.56, 0.41, leaf(12)), ball(0.24, 0.1, 0.98, 0.47, 0.41, 0.23, leaf(8)),
      ball(-0.3, -0.31, 1.15, 0.15, 0.17, 0.33, leaf(8))] },
    // The fall breaks along its bedding. The lower courses stay after the Tap.
    scree: { wide: 1.42, high: 0.32, tilt: 0.16, parts: [
      ball(0, 0, 0.08, 0.52, 0.46, 0.12, plus(4)), ball(-0.22, 0.27, 0.1, 0.27, 0.19, 0.16, plus(6)),
      ball(0.3, -0.15, 0.1, 0.16, 0.28, 0.12, plus(1))] },
    fall0: { wide: 1.42, high: 1, parts: [
      box(-0.42, -0.34, 0, 0.37, 0.36, 0.43, plus(6)), box(-0.36, -0.38, 0.43, 0.18, 0.28, 0.78, plus(2)),
      ball(0.26, 0.19, 0.34, 0.29, 0.31, 0.26, plus(4))] },
    fall1: { wide: 1.42, high: 1, parts: [
      ball(0, 0, 0.26, 0.51, 0.53, 0.33, plus(6)), ball(0.08, -0.09, 0.58, 0.43, 0.28, 0.28, plus(3)),
      box(-0.43, 0, 0, -0.15, 0.37, 0.61, plus(1))] },
    // Fluted vents above the black rock of the Deep.
    vent: { wide: 1.2, high: 1.25, parts: [
      post(0, 0, 0, 1.05, 0.25, 0.1, bark), post(0, 0, 1, 1.11, 0.16, 0.15, plus(-3)),
      post(0.26, 0.1, 0, 0.54, 0.17, 0.08, plus(3)), post(-0.24, -0.12, 0, 0.72, 0.18, 0.1, plus(5))] },
    cloud0: { wide: 2.9, high: 0.75, thin: true, parts: [
      ball(-0.37, 0, 0.31, 0.97, 0.35, 0.18, plus(-3)), ball(0.62, 0.11, 0.22, 0.71, 0.32, 0.13, plus(-1)),
      ball(0.04, 0.08, 0.53, 0.48, 0.24, 0.1, plus(-4))] },
    cloud1: { wide: 2.7, high: 1, thin: true, parts: [
      ball(0, 0, 0.26, 1.27, 0.67, 0.16, plus(1)), ball(-0.32, 0, 0.48, 0.57, 0.47, 0.45, plus(-2)),
      ball(0.37, 0.13, 0.4, 0.52, 0.4, 0.28, plus(1))] },
    // Paired uprights on the four piers of the Rim, with daylight through the slot.
    fork: { wide: 1.1, high: 1.4, parts: [
      box(-0.33, -0.28, 0, 0.33, 0.28, 0.18, plus(5)), box(-0.22, -0.12, 0.18, -0.06, 0.12, 1.19, plus(2)),
      box(0.06, -0.12, 0.18, 0.22, 0.12, 1.19, plus(2)), box(-0.27, -0.16, 1.19, 0.27, 0.16, 1.29, plus(6))] },
    jamb: { wide: 0.36, high: 1.2, parts: [
      box(-0.06, -0.07, 0, 0.06, 0.07, 1.05, bark), box(-0.09, -0.1, 0, 0.09, 0.1, 0.16, plus(2)),
      box(-0.1, -0.1, 0.96, 0.1, 0.1, 1.09, plus(3))] },
    bedpost: { wide: 0.22, high: 0.58, parts: [
      post(0, 0, 0, 0.44, 0.055, 0.04, bark), ball(0, 0, 0.47, 0.07, 0.07, 0.07, plus(2))] },
    pillow: { wide: 0.86, high: 0.2, parts: [ball(0, 0, 0.03, 0.37, 0.14, 0.095, plus(-5))] },
    desk: { wide: 1.28, high: 0.64, tilt: 0.08, parts: [
      box(-0.48, -0.26, 0.34, 0.48, 0.26, 0.41, bark),
      box(-0.41, -0.21, 0, -0.33, 0.21, 0.34, plus(4)), box(0.33, -0.21, 0, 0.41, 0.21, 0.34, plus(4)),
      box(-0.34, -0.09, 0.41, 0.12, 0.18, 0.46, mark(WARM)),
      box(-0.31, -0.1, 0.46, -0.12, 0.16, 0.5, mark(PAPER)), box(-0.1, -0.1, 0.46, 0.09, 0.16, 0.5, mark(PAPER)),
      post(0.28, -0.08, 0.41, 0.54, 0.08, 0.05, bark)] },
    notes: { wide: 0.72, high: 0.34, parts: [
      box(-0.24, -0.17, 0, 0.24, 0.17, 0.12, plus(1)), box(-0.19, -0.2, 0.12, 0.23, 0.14, 0.23, plus(-2)),
      box(-0.04, -0.21, 0, 0.01, 0.18, 0.24, bark)] },
    jar: { wide: 0.44, high: 0.54, parts: [
      post(0, 0, 0, 0.36, 0.16, 0.16, plus(-4)), post(0, 0, 0.36, 0.42, 0.16, 0.09, plus(-2)),
      post(0, 0, 0.42, 0.48, 0.11, 0.11, bark)] },
    urn: { wide: 0.68, high: 0.65, parts: [
      post(0, 0, 0, 0.4, 0.16, 0.28, plus(4)), post(0, 0, 0.39, 0.48, 0.31, 0.31, plus(1)),
      ball(0, 0, 0.47, 0.28, 0.28, 0.065, bark)] },
    pile: { wide: 0.3, high: 0.5, tilt: 0.2, parts: [post(0, 0, 0, 0.34, 0.07, 0.07, plus(4)), post(0, 0, 0.34, 0.42, 0.1, 0.1, plus(6))] },
    gatepost: { wide: 0.4, high: 1.4, parts: [post(0, 0, 0, 1.16, 0.075, 0.065, plus(5)), post(0, 0, 0, 0.09, 0.13, 0.11, plus(5)), post(0, 0, 1.16, 1.28, 0.11, 0.09, mark(WARM))] },
    stele: { wide: 0.4, high: 1.4, parts: [box(-0.07, -0.07, 0, 0.07, 0.07, 1.2, plus(1)), box(-0.11, -0.11, 0, 0.11, 0.11, 0.1, plus(4))] },
    chest: { wide: 0.8, high: 0.5, tilt: 0.28, parts: [box(-0.24, -0.15, 0, 0.24, 0.15, 0.2, plus(7)), box(-0.27, -0.18, 0.2, 0.27, 0.18, 0.25, mark(WARM)),
      box(-0.24, -0.15, 0.25, 0.24, 0.15, 0.32, plus(3)), box(-0.045, 0.15, 0.13, 0.045, 0.2, 0.24, mark(PAPER))] },
    // A laid table at a wedding, and a stall on market day: cloth to the ground, and what is on it
    table: { wide: 1.2, high: 0.72, tilt: 0.16, parts: [box(-0.5, -0.3, 0.06, 0.5, 0.3, 0.36, plus(-3)), box(-0.52, -0.32, 0.36, 0.52, 0.32, 0.4, plus(1)),
      ball(-0.27, 0, 0.42, 0.15, 0.15, 0.04, bark), post(0.02, 0.06, 0.4, 0.6, 0.05, 0.08, mark(WARM)), ball(0.3, -0.03, 0.43, 0.13, 0.13, 0.08, plus(3))] },
    stall: { wide: 1.3, high: 1.35, parts: [box(-0.46, -0.24, 0, 0.46, 0.24, 0.36, bark), box(-0.5, -0.28, 0.36, 0.5, 0.28, 0.41, plus(1)),
      post(-0.46, -0.24, 0.4, 1.1, 0.03, 0.03, bark), post(0.46, -0.24, 0.4, 1.1, 0.03, 0.03, bark), post(-0.46, 0.24, 0.4, 1, 0.03, 0.03, bark), post(0.46, 0.24, 0.4, 1, 0.03, 0.03, bark),
      box(-0.54, -0.32, 1.06, 0.54, 0.32, 1.13, function (t, x) { return Math.floor((x + 9) * 6) % 2 ? 12 : t; }),
      ball(-0.24, 0, 0.46, 0.14, 0.13, 0.08, plus(4)), ball(0.1, 0.04, 0.45, 0.1, 0.1, 0.08, mark(WARM)), ball(0.32, 0, 0.45, 0.09, 0.09, 0.07, plus(2))] },
    cairn: { wide: 0.7, high: 0.6, tilt: 0.2, parts: [ball(0, 0, 0.09, 0.27, 0.22, 0.1, plus(5)), ball(0.02, 0, 0.25, 0.19, 0.17, 0.08, plus(2)), ball(-0.02, 0, 0.38, 0.11, 0.1, 0.065, mark(WARM))] },
    // Mist is a solid too: low, layered banks that break into wisps near the top
    mist0: { wide: 1.8, high: 0.95, thin: true, parts: [
      ball(-0.18, 0.06, 0.16, 0.56, 0.36, 0.16, wisp(7)), ball(0.22, -0.08, 0.32, 0.52, 0.32, 0.14, wisp(8)),
      ball(-0.04, 0.02, 0.5, 0.46, 0.28, 0.12, wisp(9)), ball(0.12, 0.05, 0.68, 0.34, 0.22, 0.09, wisp(10))] },
    mist1: { wide: 1.8, high: 0.95, thin: true, parts: [
      ball(0.16, 0.08, 0.18, 0.58, 0.34, 0.15, wisp(8)), ball(-0.2, -0.06, 0.36, 0.5, 0.34, 0.15, wisp(7)),
      ball(0.06, -0.04, 0.56, 0.4, 0.26, 0.11, wisp(9)), ball(-0.1, 0.04, 0.72, 0.28, 0.2, 0.08, wisp(10))] }
  };

  // Where a ray, from `o` along `d`, first meets a shape, and which way the shape looks there
  var hit = { t: 0, x: 0, y: 0, z: 0 };
  function meets(part, ox, oy, oz, dx, dy, dz) {
    var a, b, c, t, s = part.ball;
    if (s) {
      var px = (ox - s[0]) / s[3], py = (oy - s[1]) / s[4], pz = (oz - s[2]) / s[5];
      var qx = dx / s[3], qy = dy / s[4], qz = dz / s[5];
      a = qx * qx + qy * qy + qz * qz; b = px * qx + py * qy + pz * qz; c = px * px + py * py + pz * pz - 1;
      t = b * b - a * c;
      if (t < 0) return false;
      t = (-b - Math.sqrt(t)) / a;
      hit.x = (px + qx * t) / s[3]; hit.y = (py + qy * t) / s[4]; hit.z = (pz + qz * t) / s[5];
    } else if ((s = part.post)) { // upright, and perhaps narrower at its head
      var slope = (s[5] - s[4]) / (s[3] - s[2]), r0 = s[4] + slope * (oz - s[2]), r1 = slope * dz;
      a = dx * dx + dy * dy - r1 * r1; b = (ox - s[0]) * dx + (oy - s[1]) * dy - r0 * r1;
      c = (ox - s[0]) * (ox - s[0]) + (oy - s[1]) * (oy - s[1]) - r0 * r0;
      t = b * b - a * c;
      if (t < 0) return false;
      t = (-b - Math.sqrt(t)) / a;
      var at = oz + dz * t;
      if (at < s[2]) return false;
      if (at > s[3]) { // over the side, but perhaps onto its top
        if (!dz) return false;
        t = (s[3] - oz) / dz;
        var tx = ox + dx * t - s[0], ty = oy + dy * t - s[1];
        if (tx * tx + ty * ty > s[5] * s[5]) return false;
        hit.x = hit.y = 0; hit.z = 1;
      } else { hit.x = ox + dx * t - s[0]; hit.y = oy + dy * t - s[1]; hit.z = -slope * s[4]; }
    } else {
      s = part.box;
      var o = [ox, oy, oz], d = [dx, dy, dz], into = -Infinity, out = Infinity, side = 0;
      for (var i = 0; i < 3; i++) {
        if (Math.abs(d[i]) < 1e-9) { if (o[i] < s[i] || o[i] > s[i + 3]) return false; continue; }
        var n = (s[i] - o[i]) / d[i], f = (s[i + 3] - o[i]) / d[i];
        if (n > f) { c = n; n = f; f = c; }
        if (n > into) { into = n; side = i; }
        if (f < out) out = f;
      }
      if (into > out) return false;
      t = into;
      hit.x = side === 0 ? -Math.sign(dx) : 0; hit.y = side === 1 ? -Math.sign(dy) : 0; hit.z = side === 2 ? -Math.sign(dz) : 0;
    }
    hit.t = t;
    return true;
  }

  // One cut: the model from `side` sixteenths round it, to its own left
  function carve(model, side) {
    var wide = Math.ceil(model.wide * FINE / 4) * 4, high = Math.ceil(model.high * FINE / 4) * 4;
    var out = { wide: wide, high: high, tone: new Uint8Array(wide * high).fill(NONE), near: new Float32Array(wide * high) };
    var turn = side / SIDES * 2 * Math.PI, dip = model.tilt || 0;
    var fx = Math.sin(turn), fy = -Math.cos(turn), rx = -fy, ry = fx, cos = Math.cos(dip), sin = Math.sin(dip);
    var dx = fx * cos, dy = fy * cos, dz = -sin; // the way we look, and what is up on the picture
    var ux = fx * sin, uy = fy * sin, uz = cos;
    for (var v = 0; v < high; v++) for (var u = 0; u < wide; u++) {
      var s = (u + 0.5 - wide / 2) / FINE, h = (v + 0.5) / FINE;
      var ox = rx * s + ux * h - dx * 4, oy = ry * s + uy * h - dy * 4, oz = uz * h - dz * 4;
      var best = Infinity, shade = NONE;
      for (var i = 0; i < model.parts.length; i++) {
        if (!meets(model.parts[i], ox, oy, oz, dx, dy, dz) || hit.t >= best) continue;
        best = hit.t;
        var n = Math.hypot(hit.x, hit.y, hit.z) || 1;
        var light = Lens.lit((hit.x * rx + hit.y * ry) / n, (hit.x * ux + hit.y * uy + hit.z * uz) / n, -(hit.x * dx + hit.y * dy + hit.z * dz) / n);
        shade = model.parts[i].paint(15 - 15 * light, ox + dx * best, oy + dy * best, oz + dz * best);
        if (shade <= 16) shade = Math.max(0, Math.round(shade));
      }
      if (shade === NONE) continue;
      out.tone[v * wide + u] = shade;
      out.near[v * wide + u] = best - 4;
    }
    return out;
  }

  // Stems are strings of overlapping beads in the same 64 cells to a tile as carve.
  // Walk only the cells touched by each bead, keeping the front surface and its normal.
  function cutStems(model, side) {
    var w = model.width, h = model.height, tone = new Uint8Array(w * h).fill(NONE), near = new Float32Array(w * h);
    var a = side * 2 * Math.PI / SIDES, c = Math.cos(a), s = Math.sin(a);
    model.beads.forEach(function (b) {
      var x = w / 2 + b.x * c + b.y * s, d = b.x * s - b.y * c, r = b.r;
      for (var v = Math.max(0, Math.floor(b.z - r)); v < h && v < b.z + r; v++) {
        var up = v + 0.5 - b.z;
        for (var u = Math.max(0, Math.floor(x - r)); u < w && u < x + r; u++) {
          var right = u + 0.5 - x, square = r * r - up * up - right * right;
          if (square < 0) continue;
          var front = Math.sqrt(square), at = v * w + u, depth = (d - front) / FINE;
          if (tone[at] !== NONE && near[at] <= depth) continue;
          near[at] = depth;
          tone[at] = b.warm ? WARM : Math.round(16 - 11 * Lens.lit(right / r, up / r, front / r));
        }
      }
    });
    return { wide: w, high: h, tone: tone, near: near };
  }

  function growth(name, seed) {
    var beads = [], thorn = name === 'bramble';
    function join(p, q, r, tip, warm) {
      var n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]));
      for (var j = 0; j <= n; j++) {
        var t = j / (n || 1);
        beads.push({ x: p[0] + (q[0] - p[0]) * t, y: p[1] + (q[1] - p[1]) * t,
          z: p[2] + (q[2] - p[2]) * t, r: r + (tip - r) * t, warm: warm });
      }
    }
    var count = thorn ? 5 : name === 'tuft' ? 12 : 8;
    for (var i = 0; i < count; i++) {
      var a = i * 2.4 + seed, c = Math.cos(a), s = Math.sin(a);
      var tall = (thorn ? 42 : name === 'tuft' ? 17 : 24) * (0.66 + toss(i * 5 + seed) * 0.5);
      var reach = 5 + toss(i + seed) * (thorn ? 21 : 13);
      var p = [c * 4, s * 4, 0];
      for (var j = 1; j <= 7; j++) {
        var t = j / 7, bend = name === 'kelp' ? 3 * Math.sin(i + j) : thorn ? 8 * Math.sin(a + t * 5) : 0;
        var length = 4 + reach * t, z = tall * t;
        if (thorn || name === 'fern') z += 0.37 * tall * Math.sin(t * Math.PI);
        var q = [length * c - bend * s, length * s + bend * c, z];
        var radius = thorn ? 2.1 - t : name === 'kelp' ? 1.6 : 0.92;
        join(p, q, radius, radius * (j === 7 ? 0.55 : 1));
        if (name === 'fern' || thorn && j % 2) {
          var spread = (thorn ? 7 : 5) * (1 - 0.65 * t);
          for (var k = -1; k <= 1; k += 2) join(q, [q[0] - s * k * spread, q[1] + c * k * spread, z + 3], 1.3, 0.55);
        }
        p = q;
      }
      if (thorn && (i + seed) % 3 === 0) join(p, p, 2.6, 2.6, true);
      if (name === 'rush' && i % 3 === 0) join(p, [p[0], p[1], p[2] + 5], 1.6, 1.3);
    }
    return { width: thorn ? 80 : 52, height: thorn ? 60 : 36, thin: true, beads: beads };
  }

  ['rush', 'fern', 'kelp', 'tuft', 'bramble'].forEach(function (name) {
    for (var k = 0; k < (name === 'bramble' ? 6 : 3); k++) MODELS[name + k] = growth(name, k);
  });
  for (var k = 0; k < 4; k++) {
    var spires = [];
    for (var j = 0; j < 5; j++) spires.push(post((toss(j + k) - 0.5) * 0.5, (toss(j * 3 + k) - 0.5) * 0.3,
      0, 0.2 + 0.24 * toss(j * 5 + k), 0.09, 0.005, plus(5)));
    MODELS['shard' + k] = { wide: 0.84, high: 0.48, parts: spires, thin: true };
  }

  // Half the size each time. What is mostly air is air.
  function halved(cut) {
    var wide = cut.wide >> 1, high = cut.high >> 1;
    var out = { wide: wide, high: high, tone: new Uint8Array(wide * high).fill(NONE), near: new Float32Array(wide * high) };
    for (var y = 0; y < high; y++) for (var x = 0; x < wide; x++) {
      var n = 0, sum = 0, warm = 0, near = Infinity;
      for (var i = 0; i < 4; i++) {
        var from = (y * 2 + (i >> 1)) * cut.wide + x * 2 + (i & 1), t = cut.tone[from];
        if (t === NONE) continue;
        n++;
        if (t === WARM) warm++;
        sum += t === INK || t === WARM ? 16 : t === PAPER ? 0 : t;
        near = Math.min(near, cut.near[from]);
      }
      if (n < 2) continue;
      out.tone[y * wide + x] = warm > 1 ? WARM : Math.round(sum / n);
      out.near[y * wide + x] = near;
    }
    return out;
  }
  var cuts = {};
  function cutOf(name, side) {
    var key = name + ':' + side, made = cuts[key];
    if (made) return made;
    var model = MODELS[name], first = model.beads ? cutStems(model, side) : carve(model, side);
    var second = halved(first);
    made = [first, second, halved(second)];
    made.thin = Boolean(model.thin);
    return (cuts[key] = made);
  }

  // A wood seen for the first time wants all its trees at once. Cut them beforehand, a few
  // milliseconds at a time; false when there are none left to cut.
  var waiting = [];
  ['tree0', 'tree1', 'tree2', 'gatepost', 'pile', 'stele'].forEach(function (name) {
    for (var side = 0; side < SIDES; side++) waiting.push([name, side]);
  });
  function prepare(most) {
    for (var from = performance.now(); waiting.length && performance.now() - from < most;) cutOf.apply(null, waiting.shift());
    return waiting.length > 0;
  }

  /* ---------- The lie of the land, once for each map ---------- */
  var PAD = 16; // past the edge a country goes on as it was there
  var SHELF = 1.05, WALL = 1.25, HOUSE = 1.5, BED = 0.32;
  function survey(map, abilities) {
    var tiles = map.tiles, inside = map.interior, rows = tiles.length, cols = tiles[0].length;
    var world = { land: LANDS[map.region] ? map.region : 'Shallows', inside: inside, cols: cols + 2 * PAD, rows: rows + 2 * PAD, top: 0 };
    world.room = inside && ROOMS[map.id];
    world.ceiling = world.room ? world.room.high : WALL;
    world.at = function (x, y) {
      if (inside) return (tiles[y] || '')[x] || ' ';
      return tiles[y < 0 ? 0 : y >= rows ? rows - 1 : y][x < 0 ? 0 : x >= cols ? cols - 1 : x];
    };
    var size = world.cols * world.rows, land = LANDS[world.land];
    var block = world.block = new Float32Array(size), skins = world.skin = new Array(size);
    world.floor = new Array(size);
    world.stands = new Array(size);
    world.index = function (x, y) { return (y + PAD) * world.cols + x + PAD; };
    var walks = abilities || [];

    world.isGate = function (x, y) { return !inside && world.at(x, y) === 'd' && world.at(x - 1, y) !== '#' && world.at(x + 1, y) !== '#'; };
    // The walls that belong to a house: bounded walls that join its door. A doorway cut into a
    // country's outer cliff is a vault, not a shingled house.
    var house = new Set();
    tiles.forEach(function (line, y) {
      for (var x = line.indexOf('d'); x >= 0 && !inside; x = line.indexOf('d', x + 1)) {
        if (world.isGate(x, y) || house.has(x + ',' + y)) continue;
        var seen = new Set(), next = [[x, y]];
        while (next.length) {
          var p = next.pop(), key = p.join();
          if (seen.has(key) || !(tiles[p[1]] || '')[p[0]] || '#d'.indexOf(world.at(p[0], p[1])) < 0) continue;
          seen.add(key);
          next.push([p[0] - 1, p[1]], [p[0] + 1, p[1]], [p[0], p[1] - 1], [p[0], p[1] + 1]);
        }
        if (seen.size <= 40) seen.forEach(function (k) { house.add(k); });
      }
    });

    function stand(i, name, x, y, more) {
      (world.stands[i] || (world.stands[i] = [])).push(Object.assign({ name: name, x: x, y: y, side: 0, size: 1, shade: 0, sway: 0 }, more));
    }
    function span(i, x0, y0, x1, y1, low, high, paint) {
      (world.stands[i] || (world.stands[i] = [])).push({ span: true, x: (x0 + x1) / 2, y: (y0 + y1) / 2, x0: x0, y0: y0, x1: x1, y1: y1, low: low, high: high, paint: paint });
    }
    function insideRock(x, y) {
      return world.at(x - 1, y) === '#' && world.at(x + 1, y) === '#' && world.at(x, y - 1) === '#' && world.at(x, y + 1) === '#';
    }
    for (var y = -PAD; y < rows + PAD; y++) for (var x = -PAD; x < cols + PAD; x++) {
      var i = world.index(x, y), ch = world.at(x, y), own = hashOf(x, y), n;
      if (ch === '#' || ch === ' ') {
        var home = house.has(x + ',' + y);
        block[i] = inside ? world.ceiling : home ? HOUSE : land.high + (own % 5 - 2) * 0.07;
        skins[i] = skinOf(inside ? (world.room ? map.id : 'boards') : home ? 'house' : 'rock', world.land);
        if (!inside && !home && ch === '#') {
          if (world.land === 'The Deep' && own % 3) {
            stand(i, 'vent', x + 0.5, y + 0.5, { lift: block[i] - 0.1, side: own & 15, size: 0.52 + toss(own & 31) });
          } else if (world.land === 'Quiet Rim') {
            block[i] = land.high;
            if (world.at(x - 1, y) !== '#' && world.at(x, y - 1) !== '#') {
              stand(world.index(x + 1, y + 1), 'fork', x + 1.5, y + 1.0, { lift: block[i], size: 1.32 });
            }
          } else if (world.land === 'Stone Country' && own % 3 === 0 && !insideRock(x, y)) {
            stand(i, 'fall' + (own & 1), x + 0.5, y + 0.5, { lift: block[i] - 0.12, side: own >>> 4 & 15, size: 0.55 + toss(own & 15) });
          }
        }
      } else if (ch === '~' && world.land === 'The Sky' && own % 17 === 0) {
        stand(i, 'cloud' + (own >>> 8 & 1), x + 0.5, y + 0.5, { lift: 0.72 + toss(own & 31) * 1.2, size: 0.75 + toss(own >>> 6 & 15), side: own & 15 });
      } else if (ch === '~' && world.land === 'Shallows' && own % 4 === 0 &&
        (world.at(x, y - 1) === '.' || world.at(x + 1, y) === '.')) {
        stand(i, 'scree', x + 0.5, y + 0.5, { side: own >>> 4 & 15, size: 0.45 + 0.55 * toss(own >>> 9 & 15) });
      } else if (ch === 'd' && !inside && !world.isGate(x, y)) {
        var homeDoor = house.has(x + ',' + y);
        block[i] = homeDoor ? HOUSE : land.high;
        // A porch standing proud of the wall, clear of the barred door.
        if (world.at(x, y + 1) !== '#') {
          stand(i, 'stele', x + 0.06, y + 1.09);
          stand(i, 'stele', x + 0.94, y + 1.09);
          span(i, x - 0.08, y + 1.16, x + 1.08, y + 1.16, 1.02, 1.2, function (u, v) {
            return v < 0.24 ? INK : Math.abs(u - 0.5) < 0.055 ? WARM : 6;
          });
        }
        skins[i] = skinOf(homeDoor ? 'door' : 'vaultDoor', world.land);
      } else if (ch === 'Z') {
        block[i] = BED;
        skins[i] = skinOf('bed', world.land);
        stand(i, 'pillow', x + 0.5, y + 0.19, { lift: BED });
        for (n = 0; n < 4; n++) stand(i, 'bedpost', x + (n & 1 ? 0.97 : 0.03), y + (n & 2 ? 0.97 : 0.03));
        span(i, x, y + 0.98, x + 1, y + 0.98, 0.2, 0.39, function (u, v) { return v < 0.8 ? 8 : 2; });
      } else if (ch === 'R') { // fallen rock: low, once the lead can knock it aside
        var rubble = { side: own & 15, size: 0.9 + 0.21 * toss(own >>> 5 & 15), shade: 0.42 };
        stand(i, 'scree', x + 0.5, y + 0.5, rubble);
        if (walks.indexOf('Resonant Tap') < 0) stand(i, 'fall' + (own >>> 8 & 1), x + 0.5, y + 0.5, rubble);
      } else if (ch === 'T' && inside) {
        block[i] = SHELF;
        skins[i] = skinOf('shelves', world.land);
        if (map.id === 'cottage' && x === 10 && y === 2) {
          block[i] = 0.36; // the low shelf carrying the cache
        } else if (map.id === 'conservatory') {
          block[i] = 0.57;
          skins[i] = skinOf('bench', world.land);
          stand(i, 'urn', x + 0.5, y + 0.5, { lift: block[i] });
          stand(i, 'fern' + own % 3, x + 0.5, y + 0.5, { lift: block[i] + 0.47, size: 1.36, side: own & 15 });
        } else if (map.id === 'loom_vault') {
          skins[i] = skinOf(map.id, world.land);
          stand(i, 'fork', x + 0.5, y + 0.5, { lift: block[i], size: 0.67 });
        } else if (map.id === 'cairn_study' && y === 6) {
          stand(i, x < cols / 2 ? 'notes' : 'jar', x + 0.5, y + 0.5, { lift: block[i] });
        }
      } else if (ch === 'T') {
        var deepIn = true;
        for (n = 0; n < 9; n++) if (world.at(x + n % 3 - 1, y + (n / 3 | 0) - 1) !== 'T') deepIn = false;
        if (deepIn) {
          block[i] = 1.3 + (own % 7) * 0.09;
          skins[i] = skinOf('wood', world.land);
        } else stand(i, world.land === 'Grown Country' && own % 4 ? 'grove' + (own >>> 7 & 1) : 'tree' + own % 3, x + 0.5 + ((own >>> 3) % 5 - 2) * 0.05, y + 0.5 + ((own >>> 6) % 5 - 2) * 0.05,
          { side: (own >>> 9) % SIDES, size: 0.88 + ((own >>> 13) % 5) * 0.06, shade: 0.4 });
      } else if (ch === '"') {
        // Four tall clumps round a short one. Even when the tall growth parts,
        // there are stalks at the feet of whoever stands in the middle.
        stand(i, land.plant + own % 3, x + 0.5, y + 0.5, { side: own & 15, size: 0.72, crop: true });
        for (n = 0; n < 4; n++) {
          var seed = hashOf(own, n);
          stand(i, land.plant + seed % (land.plant === 'shard' ? 4 : 3),
            x + 0.16 + 0.5 * (n % 2) + 0.18 * toss(seed & 15), y + 0.16 + 0.5 * (n >> 1) + 0.18 * toss(seed >>> 4 & 15),
            { side: seed >>> 8 & 15, size: 0.85 + 0.38 * toss(seed >>> 12 & 15), sway: land.plant === 'shard' ? 0 : 1, crop: true });
        }
      } else if (ch === 'B') {
        if (walks.indexOf('Vine Step') < 0) for (n = 0; n < 3; n++) {
          var root = hashOf(n, own);
          stand(i, 'bramble' + root % 6, x + 0.16 + n * 0.34, y + 0.2 + 0.6 * toss(root & 15),
            { side: root >>> 5 & 15, size: 0.85 + 0.45 * toss(root >>> 9 & 15), shade: 0.18 });
        }
      } else if (ch === 'D') {
        if (walks.indexOf('Lantern Lure') < 0) for (n = 0; n < 2; n++) stand(i, 'mist' + ((own + n) & 1), x + 0.3 + 0.4 * n, y + 0.7 - 0.4 * n, { side: own >>> n * 3 & 15, sway: 0.5 });
      } else if (ch === 'V') {
        // Two broken teeth mark each lip of the gap, leaving the crossing clear.
        [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (d) {
          if ('~V'.indexOf(world.at(x + d[0], y + d[1])) >= 0) return;
          for (var k = -1; k <= 1; k += 2) stand(i, 'shard' + (own + k & 3),
            x + 0.5 + d[0] * 0.46 + d[1] * k * 0.36, y + 0.5 + d[1] * 0.46 + d[0] * k * 0.36, { size: 0.65 });
        });
      } else if (ch === '=') {
        [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (d) {
          if ('~V'.indexOf(world.at(x + d[0], y + d[1])) >= 0) stand(i, 'pile', x + 0.5 + d[0] * 0.45, y + 0.5 + d[1] * 0.45);
        });
      } else if (ch === 'H' && world.at(x - 1, y) !== 'H') {
        n = world.at(x + 1, y) === 'H' ? 2 : 1;
        stand(i, 'stele', x + 0.06, y + 0.5);
        stand(i, 'stele', x + n - 0.06, y + 0.5);
        span(i, x - 0.08, y + 0.5, x + n + 0.08, y + 0.5, 1.12, 1.3, function (u, v) {
          return Math.abs(u - 0.5) * n < 0.05 && v < 0.55 ? WARM : v < 0.16 || v > 0.84 ? INK : 3;
        });
      } else if (ch === 'd' && inside) { // the way out is a doorway in the wall behind it
        [[0, 1], [0, -1], [1, 0], [-1, 0]].some(function (d) {
          if (world.at(x + d[0], y + d[1]) !== '#') return false;
          var mx = x + 0.5 + d[0] * 0.49, my = y + 0.5 + d[1] * 0.49;
          for (var k = -1; k <= 1; k += 2) stand(i, 'jamb',
            mx + k * d[1] * 0.37 - d[0] * 0.08, my - k * d[0] * 0.37 - d[1] * 0.08);
          span(i, mx - d[1] * 0.47, my + d[0] * 0.47, mx + d[1] * 0.47, my - d[0] * 0.47, 1, 1.12,
            function (u, v) { return v < 0.25 ? INK : 6; });
          span(i, mx - d[1] * 0.34, my + d[0] * 0.34, mx + d[1] * 0.34, my - d[0] * 0.34, 0, 1, function (u, v) {
            return u < 0.09 || u > 0.91 || v > 0.93 ? WARM : u < 0.14 || u > 0.86 || v > 0.89 ? PAPER : 16 - 9 * v;
          });
          return true;
        });
      } else if (ch === 'd') { // a gate, seen from the front: two posts and a beam
        stand(i, 'gatepost', x, y + 0.5, { shade: 0.12 });
        stand(i, 'gatepost', x + 1, y + 0.5, { shade: 0.12 });
        span(i, x - 0.16, y + 0.5, x + 1.16, y + 0.5, 1.0, 1.14, function (u, v) { return v > 0.7 ? PAPER : v < 0.12 ? INK : 13; });
      }
      // The desk sits against the bookcase behind its reader, leaving the rug clear.
      if (map.id === 'cottage' && x === 9 && y === 3) stand(i, 'desk', x + 0.5, y + 0.22, { shade: 0.36 });
      world.top = Math.max(world.top, block[i]);
    }
    return world;
  }
  var kept = { key: '', world: null };
  function worldOf(map, abilities) {
    var key = map.id + map.region + map.tiles.join('') + (abilities || []).join();
    if (kept.key !== key) kept = { key: key, world: survey(map, abilities) };
    return kept.world;
  }

  /* ---------- What the game may add to the map ---------- */
  function standing(name, x, y, more) { return Object.assign({ name: name, x: x, y: y, side: 0, size: 1, shade: 0 }, more); }
  // The end of a pier, from where a boat goes: two posts, and no beam to walk under
  function landing(x, y) { return [standing('gatepost', x + 0.06, y + 0.5, { size: 0.7 }), standing('gatepost', x + 0.94, y + 0.5, { size: 0.7 })]; }
  // A way that is shut: bars across it, and over it a board with the sigil it asks for, which
  // reads the same from either side. `sigil` is seven rows of seven.
  function shut(map, x, y, sigil) {
    var door = map.tiles[y][x] === 'd' && (map.tiles[y][x - 1] === '#' || map.tiles[y][x + 1] === '#');
    var at = door ? y + 1.16 : y + 0.5, out = [];
    function bar(low, high, paint) { out.push({ span: true, x: x + 0.5, y: at, x0: x + 0.04, y0: at, x1: x + 0.96, y1: at, low: low, high: high, paint: paint }); }
    if (!door) [0.22, 0.46, 0.7].forEach(function (z) { bar(z, z + 0.07, function () { return INK; }); });
    if (!sigil) return out;
    var foot = door ? 1.0 : map.tiles[y][x] === 'd' ? 1.14 : 0.86;
    out.push({ span: true, reads: true, x: x + 0.5, y: at, x0: x + 0.27, y0: at + 0.01, x1: x + 0.73, y1: at + 0.01, low: foot, high: foot + 0.46, paint: function (u, v) {
      if (u < 0.05 || u > 0.95 || v < 0.05 || v > 0.95) return INK;
      var c = Math.floor((u - 0.14) / 0.72 * 7), r = Math.floor((0.86 - v) / 0.72 * 7);
      return (sigil[r] || '')[c] === '#' ? INK : PAPER;
    } });
    return out;
  }
  // The stone of a country, by itself, for what is not the country: 0 to 16 across and up
  function rock(land, u, v) {
    var t = (LANDS[land] || LANDS.Shallows).rock(u, v);
    return t <= 16 ? t : t === PAPER ? 0 : 16;
  }

  /* ---------- Taking the picture ---------- */
  var thin = new Uint8Array(4 * 32);        // a tone at each band, given up to the air
  var faces = new Uint8Array(4 * 4 * 32);   // and what each of a block's four sides makes of it
  function mix(air, eye) {
    for (var band = 0; band < 4; band++) for (var t = 0; t < 32; t++) {
      var plain = t <= 16 ? t : t === PAPER ? 0 : t === WATER ? 4 : 16;
      thin[band * 32 + t] = t === WARM && band < 2 ? WARM : Lens.thinned(plain, band, air);
      for (var side = 0; side < 4; side++) {
        var to = Lens.STEPS[Lens.COMPASS[side]];
        faces[(side * 4 + band) * 32 + t] = t <= 16 ? Lens.thinned(Math.max(0, Math.min(16, t + Lens.shadeOf(eye, to[0], to[1]))), band, air) : thin[band * 32 + t];
      }
    }
  }

  function ground(world, eye, time) {
    var land = LANDS[world.land], sky = world.inside ? 0 : even4(land.air);
    var level = Math.max(0, Math.min(HIGH, Math.ceil(eye.level)));
    var x, y, i;
    kind.fill(0);
    // Over the horizon: the country's air, or the beams of a room
    tone.fill(sky, 0, level * WIDE);
    deep.fill(1e9, 0, level * WIDE);
    if (world.inside) for (y = 0; y < level; y++) {
      var up = REACH * (world.ceiling - EYE) / (eye.level - y - 0.5);
      if (up > FAR) break;
      var glass = world.room === ROOMS.conservatory, vault = world.room === ROOMS.loom_vault;
      var band = Lens.bandOf(up) * 32;
      var bx = eye.x + eye.fx * up, by = eye.y + eye.fy * up, step = up / REACH, half = WIDE / 2 - 0.5;
      bx -= eye.rx * half * step; by -= eye.ry * half * step;
      for (x = 0, i = y * WIDE; x < WIDE; x++, i++, bx += eye.rx * step, by += eye.ry * step) {
        deep[i] = up;
        var rib = by - Math.floor(by), joint = bx - Math.floor(bx);
        var beam = glass ? rib < 0.05 || joint < 0.05 : vault ? Math.abs(rib - joint) < 0.09 || Math.abs(1 - rib - joint) < 0.09 :
          rib < 0.12 || bx - 3 * Math.floor(bx / 3) < 0.14;
        tone[i] = thin[band + (beam ? 14 : vault ? 6 : glass ? 0 : 2)];
      }
    }
    var tide = land.tide, clock = time * tide[2];
    for (y = level; y < HIGH; y++) {
      var d = Lens.groundAt(eye, y);
      i = y * WIDE;
      if (!(d > 0) || d > FAR) {
        tone.fill(thin[3 * 32 + 3], i, i + WIDE);
        deep.fill(d > 0 ? d : 1e6, i, i + WIDE);
        continue;
      }
      deep.fill(d, i, i + WIDE);
      var grain = d < 1.8 ? 0 : d < 4 ? 1 : d < 7.5 ? 2 : 3;
      var fine = 64 >> 2 * grain, shift = 6 - 2 * grain, last = fine - 1;
      var fade = Lens.bandOf(d) * 32, s = d / REACH;
      // The place under the row's first cell, in the grid's own numbering, and the way along it
      var wx = eye.x + eye.fx * d - eye.rx * s * (WIDE / 2 - 0.5) + PAD;
      var wy = eye.y + eye.fy * d - eye.ry * s * (WIDE / 2 - 0.5) + PAD;
      var ax = eye.rx * s, ay = eye.ry * s, was = -1, cells = null;
      for (x = 0; x < WIDE; x++, i++, wx += ax, wy += ay) {
        var tx = wx | 0, ty = wy | 0;
        if (wx < 0 || wy < 0 || tx >= world.cols || ty >= world.rows) { tone[i] = sky; continue; }
        var at = ty * world.cols + tx;
        if (at !== was) {
          was = at;
          cells = (world.floor[at] || (world.floor[at] = groundOf(world, tx - PAD, ty - PAD)))[grain];
        }
        var c = cells[(((wy - ty) * fine & last) << shift) | ((wx - tx) * fine & last)];
        if (c === WATER) {
          c = tide[0];
          if (d < 9 && tide[1]) c += tide[1] * Math.sin(clock + wx * 1.7 + wy * 8.3) * (0.7 + 0.3 * Math.sin(wx * 5.1 - clock));
          c = c < 0 ? 0 : c > 16 ? 16 : Math.round(c);
        }
        tone[i] = thin[fade + c];
      }
    }
  }

  // Every wall of a tile's own size, by columns. What is behind a low one shows above it.
  function blocks(world, eye) {
    var level = eye.level, high = world.top, cols = world.cols;
    for (var col = 0; col < WIDE; col++) {
      var clear = HIGH; // the lowest row still open in this column
      Lens.cast(eye, col, FAR, function (x, y, from, to, face, dx, dy) {
        var limit = level + REACH * (EYE - high) / from;
        if (limit >= clear || clear <= 0) return true; // nothing further off can show
        var gx = x + PAD, gy = y + PAD;
        if (gx < 0 || gy < 0 || gx >= cols || gy >= world.rows) return true;
        var at = gy * cols + gx, tall = world.block[at];
        if (!tall || from < 0.02) return false;
        var topRow = level + REACH * (EYE - tall) / from, footRow = level + REACH * EYE / from;
        var y0 = Math.max(0, Math.ceil(topRow - 0.5)), y1 = Math.min(clear, Math.ceil(footRow - 0.5));
        var band = Lens.bandOf(from), grain = from < 3.6 ? 0 : from < 9 ? 1 : 2;
        var paint = world.skin[at][grain], fine = 64 >> 2 * grain, wide = 256 >> 2 * grain;
        var along = face & 1 ? eye.y + dy * from : eye.x + dx * from;
        if (face === 0 || face === 1) along = -along; // so that it reads the same way round every corner
        var u = ((Math.floor(along * fine) % wide) + wide) % wide;
        if (world.barred && world.barred[at]) paint = skinOf('barred', world.land)[grain];
        var side = (face * 4 + band) * 32, rise = from / REACH * fine, i, v, row;
        for (row = y0, i = y0 * WIDE + col; row < y1; row++, i += WIDE) {
          v = ((footRow - row - 0.5) * rise) | 0;
          tone[i] = faces[side + paint[v * wide + u]];
          deep[i] = from;
          kind[i] = 1;
        }
        clear = Math.min(clear, y0);
        if (tall < EYE) { // its top can be seen
          var back = Math.max(0, Math.ceil(level + REACH * (EYE - tall) / to - 0.5));
          for (row = back, i = back * WIDE + col; row < clear; row++, i += WIDE) {
            var d = REACH * (EYE - tall) / (row + 0.5 - level), px = eye.x + dx * d - x, py = eye.y + dy * d - y;
            var c = world.at(x, y) === 'Z' ? (py < 0.3 ? PAPER : px < 0.08 || px > 0.92 || py > 0.92 ? INK : (Math.floor(px * 6) + Math.floor(py * 6)) % 2 ? WARM : 4) : 3;
            tone[i] = thin[band * 32 + c];
            deep[i] = d;
            kind[i] = 1;
          }
          clear = Math.min(clear, back);
        }
        return false;
      });
    }
  }

  // A cut laid where it stands: `x` its middle column, `foot` its ground row, `size` cells to a tile
  function lay(cut, depth, x, foot, size, scale, lean, rows) {
    var grain = size > 36 ? 0 : size > 15 ? 1 : 2, from = cut[grain], fine = FINE >> grain;
    var fade = Lens.bandOf(depth) * 32, k = fine / size, solid = cut.thin ? 2 : 1;
    var half = from.wide / 2 / k, tall = Math.min(from.high / k, rows || Infinity);
    var y1 = Math.min(HIGH, Math.ceil(foot - 0.5)), y0 = Math.max(0, Math.ceil(foot - tall - 0.5));
    for (var y = y0; y < y1; y++) {
      var v = (foot - y - 0.5) * k | 0;
      if (v >= from.high) continue;
      var slide = lean ? lean * (v / from.high) : 0, left = x - half + slide;
      var x0 = Math.max(0, Math.ceil(left - 0.5)), x1 = Math.min(WIDE, Math.ceil(left + 2 * half - 0.5));
      var src = v * from.wide, i = y * WIDE + x0, u = (x0 + 0.5 - left) * k;
      for (var c = x0; c < x1; c++, i++, u += k) {
        var t = from.tone[src + (u | 0)];
        if (t === NONE) continue;
        var d = depth + scale * from.near[src + (u | 0)];
        if (d < Lens.NEAR || d >= deep[i]) continue;
        tone[i] = thin[fade + t];
        deep[i] = d;
        kind[i] = solid;
      }
    }
  }

  // What stands leaves a shade to its lower right, on the ground and on nothing else
  function shade(eye, x, y, round) {
    var depth = Lens.ahead(eye, x, y);
    if (depth < 0.6 || depth > Lens.BANDS[1]) return;
    var size = REACH / depth, cx = Lens.column(Lens.aside(eye, x, y), depth) + round * size * 0.3, cy = Lens.row(eye, 0, depth);
    var wide = round * size, high = Math.max(1, wide * EYE / depth), fade = Lens.bandOf(depth) * 32 + 9;
    for (var v = Math.max(0, Math.ceil(cy - high)); v < Math.min(HIGH, cy + high); v++) {
      var reach = wide * Math.sqrt(Math.max(0, 1 - Math.pow((v + 0.5 - cy) / high, 2)));
      for (var u = Math.max(0, Math.ceil(cx - reach)), i = v * WIDE + u; u < Math.min(WIDE, cx + reach); u++, i++) {
        if (!kind[i] && deep[i] < 1e6 && tone[i] < thin[fade]) tone[i] = thin[fade];
      }
    }
  }

  // A flat, upright thing from one point to another. `paint` has its tone by how far along and up.
  function upright(eye, s) {
    var za = Lens.ahead(eye, s.x0, s.y0), zb = Lens.ahead(eye, s.x1, s.y1);
    var sa = Lens.aside(eye, s.x0, s.y0), sb = Lens.aside(eye, s.x1, s.y1);
    if (Math.max(za, zb) < 0.2 || Math.min(za, zb) > FAR) return;
    var ua = 0, ub = 1, cut;
    if (za < 0.2) { cut = (0.2 - za) / (zb - za); sa += (sb - sa) * cut; za = 0.2; ua = cut; }
    if (zb < 0.2) { cut = (0.2 - zb) / (za - zb); sb += (sa - sb) * cut; zb = 0.2; ub = 1 - cut * (1 - ua); }
    var xa = Lens.column(sa, za), xb = Lens.column(sb, zb);
    if (Math.abs(xb - xa) < 0.5) return;
    var nx = s.y1 - s.y0, ny = s.x0 - s.x1, long = Math.hypot(nx, ny), front = nx * (eye.x - s.x0) + ny * (eye.y - s.y0) > 0 ? 1 : -1;
    var dark = Lens.shadeOf(eye, nx / long * front, ny / long * front) + 4;
    for (var c = Math.max(0, Math.ceil(Math.min(xa, xb) - 0.5)); c < Math.min(WIDE, Math.ceil(Math.max(xa, xb) - 0.5)); c++) {
      var f = (c + 0.5 - xa) / (xb - xa), depth = 1 / (1 / za + (1 / zb - 1 / za) * f);
      var u = (ua / za + (ub / zb - ua / za) * f) * depth, fade = Lens.bandOf(depth) * 32;
      if (s.reads && xa > xb) u = 1 - u; // a board reads the same from both sides
      var top = Lens.row(eye, s.high, depth), foot = Lens.row(eye, s.low, depth);
      for (var y = Math.max(0, Math.ceil(top - 0.5)); y < Math.min(HIGH, Math.ceil(foot - 0.5)); y++) {
        var i = y * WIDE + c;
        if (depth >= deep[i]) continue;
        var t = s.paint(u, (foot - y - 0.5) / (foot - top));
        if (t === NONE) continue;
        if (t <= 16) t = Math.max(0, Math.min(16, Math.round(t + (s.reads ? 0 : dark))));
        tone[i] = thin[fade + t];
        deep[i] = depth;
        kind[i] = 1;
      }
    }
  }

  function place(eye, thing, time, trodden) {
    if (thing.span) return upright(eye, thing);
    var depth = Lens.ahead(eye, thing.x, thing.y);
    if (depth < 0.3 || depth > FAR) return;
    var side = Lens.aside(eye, thing.x, thing.y), size = REACH / depth * thing.size;
    if (Math.abs(side) > depth + 1) return;
    var cut = Lens.viewOf(eye, thing.x, thing.y, Math.PI - thing.side / SIDES * 2 * Math.PI, SIDES);
    var lean = thing.sway && time ? thing.sway * size * 0.05 * Math.sin(time * 1.3 + thing.x * 0.7 + thing.y * 0.4) : 0;
    lay(cutOf(thing.name, cut), depth, Lens.column(side, depth), Lens.row(eye, thing.lift || 0, depth), size, thing.size, lean, trodden ? size * 0.16 : 0);
  }

  // Everything that stands, and everything that is not always there: caches, stones, shut ways
  function stands(world, eye, time, extras, busy) {
    var x0 = Math.floor(eye.x), y0 = Math.floor(eye.y), i, x, y;
    for (y = Math.max(-PAD, y0 - FAR); y <= Math.min(world.rows - PAD - 1, y0 + FAR); y++) {
      for (x = Math.max(-PAD, x0 - FAR); x <= Math.min(world.cols - PAD - 1, x0 + FAR); x++) {
        var list = world.stands[world.index(x, y)];
        if (!list) continue;
        var ahead = Lens.ahead(eye, x + 0.5, y + 0.5);
        if (ahead < -0.8 || Math.abs(Lens.aside(eye, x + 0.5, y + 0.5)) > ahead + 2.2) continue;
        // Growth gives way under whoever stands in it, so that a face is never covered
        var trodden = busy && busy.has(x + ',' + y);
        for (i = 0; i < list.length; i++) {
          if (list[i].shade) shade(eye, list[i].x, list[i].y, list[i].shade);
          place(eye, list[i], time, trodden && list[i].crop);
        }
      }
    }
    extras.forEach(function (thing) {
      if (thing.shade) shade(eye, thing.x, thing.y, thing.shade);
      if (thing.name === 'chest' && world.inside) {
        var shelf = world.block[world.index(Math.floor(thing.x), Math.floor(thing.y))];
        if (shelf) thing = Object.assign({}, thing, { lift: shelf });
      }
      if (thing.name || thing.span) place(eye, thing, time);
    });
  }

  // An outline is a break in depth, never a slope, and belongs to the nearer thing. Between two
  // blacks it is white. Far off there is only the weave.
  function outline() {
    var most = Lens.BANDS[1];
    for (var y = 0; y < HIGH - 1; y++) for (var i = y * WIDE, end = i + WIDE - 1; i < end; i++) {
      var k = kind[i];
      for (var n = i + 1, way = 0; way < 2; way++, n = i + WIDE) {
        if (k !== 1 && kind[n] !== 1) continue;
        var a = deep[i], b = deep[n], near = a < b ? i : n, far = a < b ? n : i, gap = deep[far] - deep[near];
        if (kind[near] !== 1 || kind[far] === 2 || deep[near] > most || gap < 0.28 + 0.05 * deep[near]) continue;
        if (tone[near] === 16 && tone[far] >= 12 && tone[far] !== PAPER) tone[near] = PAPER;
        else if (tone[near] !== WARM && tone[near] !== PAPER) tone[near] = INK;
      }
    }
  }

  // `scene` is the map with where the eye is: { map, abilities, eye, time, extras, busy, barred }
  function look(scene) {
    var world = worldOf(scene.map, scene.abilities), eye = scene.eye;
    world.barred = null;
    (scene.barred || []).forEach(function (at) { (world.barred || (world.barred = {}))[world.index(at[0], at[1])] = true; });
    mix(world.inside ? 0 : LANDS[world.land].air, eye);
    ground(world, eye, scene.time);
    blocks(world, eye);
    stands(world, eye, scene.time, scene.extras || [], scene.busy);
    outline();
    return world;
  }

  // The tones through the screen, onto a picture of `wide` pixels, two to a cell. The screen turns
  // with the eye, a whole number of its own squares to a quarter, so it does not slide over a turn.
  function develop(eye, px, wide, colours) {
    var slip = ((Math.round(eye.yaw / (Math.PI / 2) * WIDE) % 4) + 4) % 4, paper = colours.paper, ink = colours.ink;
    for (var y = 0, i = 0; y < HIGH; y++) {
      var line = (y & 3) * 4, at = y * 2 * wide;
      for (var x = 0; x < WIDE; x++, i++, at += 2) {
        var t = tone[i];
        var c = t <= 16 ? BAYER[line + ((x + slip) & 3)] < t ? ink : paper : t === INK ? ink : t === WARM ? colours.warm : paper;
        px[at] = px[at + 1] = px[at + wide] = px[at + wide + 1] = c;
      }
    }
  }

  /* ---------- Creatures ----------
     `drawn` is one view of a creature, n by n: 0 where there is nothing, 1 paper, 2 ink. It is
     laid at the game's full grain: whole at one tile off, which is where it is spoken to, and
     further away each pixel is the weight of all that fall in it. */
  var FIGURE = 128 / (2 * REACH) * (1 + Lens.BACK); // how much of a tile a drawing's square is
  function weights(drawn) {
    if (drawn.ink) return;
    var n = drawn.n, w = n + 1;
    drawn.ink = new Uint16Array(w * w);
    drawn.all = new Uint16Array(w * w);
    for (var y = 0; y < n; y++) for (var x = 0, a = 0, b = 0; x < n; x++) {
      var c = drawn.cells[y * n + x], at = (y + 1) * w + x + 1;
      if (c) a++;
      if (c === 2) b++;
      drawn.all[at] = drawn.all[at - w] + a;
      drawn.ink[at] = drawn.ink[at - w] + b;
    }
  }
  // Paper round a drawing is not part of it. `data` is its pixels, four numbers to each.
  function cutOut(data, n) {
    var cells = new Uint8Array(n * n), next = [], i;
    for (i = 0; i < n * n; i++) cells[i] = data[i * 4] < 140 ? 2 : 1;
    for (i = 0; i < n; i++) next.push(i, n * (n - 1) + i, i * n, i * n + n - 1);
    while (next.length) {
      i = next.pop();
      if (cells[i] !== 1) continue;
      cells[i] = 0;
      if (i % n) next.push(i - 1);
      if (i % n < n - 1) next.push(i + 1);
      if (i >= n) next.push(i - n);
      if (i < n * (n - 1)) next.push(i + n);
    }
    // It stands on its lowest mark, not on the edge of its square
    for (i = n * n - 1; i > 0 && !cells[i]; i--);
    return { n: n, cells: cells, bare: (n - 1 - (i / n | 0)) / n };
  }
  // `up` is what it stands on, and `at` where its own breath has it, in pixels
  function figure(eye, drawn, x, y, up, at, px, wide, colours) {
    var depth = Lens.ahead(eye, x, y);
    if (depth < 0.3 || depth > FAR) return null;
    var size = Math.max(3, Math.round(2 * REACH * FIGURE / depth)), n = drawn.n, w = n + 1;
    var left = Math.round(2 * Lens.column(Lens.aside(eye, x, y), depth) - size / 2) + at[0];
    var top = Math.round(2 * Lens.row(eye, up, depth) + drawn.bare * size) - size + at[1];
    if (left >= wide || left + size <= 0) return null;
    weights(drawn);
    var high = 2 * HIGH, faint = Lens.bandOf(depth) > 1;
    for (var v = Math.max(0, -top); v < size && top + v < high; v++) {
      var y0 = v * n / size | 0, y1 = Math.max(y0 + 1, (v + 1) * n / size | 0);
      for (var u = Math.max(0, -left); u < size && left + u < wide; u++) {
        if (deep[(top + v >> 1) * WIDE + (left + u >> 1)] < depth - 0.05) continue;
        var x0 = u * n / size | 0, x1 = Math.max(x0 + 1, (u + 1) * n / size | 0);
        var a = y0 * w + x0, b = y0 * w + x1, c = y1 * w + x0, d = y1 * w + x1, area = (y1 - y0) * (x1 - x0);
        if ((drawn.all[d] - drawn.all[b] - drawn.all[c] + drawn.all[a]) * 2 < area) continue;
        var dark = (drawn.ink[d] - drawn.ink[b] - drawn.ink[c] + drawn.ink[a]) * 2 >= area;
        // Far off it is thinner, like everything there
        if (dark && faint) dark = BAYER[(top + v >> 1 & 3) * 4 + (left + u >> 1 & 3)] < 10;
        px[(top + v) * wide + left + u] = dark ? colours.ink : colours.paper;
      }
    }
    return { left: left, top: top, size: size, depth: depth,
      // Whether a thing there, as near as this, would be seen
      open: function (u, v) { return u >= 0 && v >= 0 && u < wide && v < high && deep[(v >> 1) * WIDE + (u >> 1)] >= depth; } };
  }

  var api = {
    LANDS: LANDS, MODELS: MODELS, PAPER: PAPER, INK: INK, WARM: WARM, NONE: NONE, FIGURE: FIGURE,
    BED: BED, prepare: prepare, look: look, develop: develop, figure: figure, cutOut: cutOut, landing: landing, shut: shut, rock: rock, survey: survey, cutOf: cutOf, tone: tone, deep: deep, kind: kind
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.StrataCountry = api;
})(typeof window === 'object' ? window : this);
