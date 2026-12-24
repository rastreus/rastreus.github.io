/* strata-score.js — what Strata sounds like, written down.
   The game's view goes in; notes come out. Nothing here makes a sound or touches the
   page, so `node --test game/tests/audio.test.js` can read all of it. The instrument
   that plays the notes is strata-audio.js.

   Everything is made of five tones over one root, in just intonation. The four chimes
   are four of them, and the story says they have gone flat: each is heard as many cents
   flat as FLAT says until its keeper is met, and then it is true. The fifth is Mola
   Strata's own, and is not heard until she wakes. */
(function (root) {
  var ROOT = 146.83; // D below middle C

  // In the order they are rolled, Deep to Sky. `flat` is in cents, and no two agree.
  var CHIMES = {
    Deep: { ratio: 1, flat: -34 },
    Stone: { ratio: 3 / 2, flat: -58 },
    Growth: { ratio: 5 / 2, flat: -42 },
    Sky: { ratio: 9 / 2, flat: -50 }
  };
  var ORDER = ['Deep', 'Stone', 'Growth', 'Sky'];
  var MOLA = 5 / 3;
  var TONES = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3];

  // Whose chime hangs over each map. The village and its houses hear all four.
  var HOME = {
    grown: 'Growth', conservatory: 'Growth',
    stone: 'Stone', loom_vault: 'Stone',
    deep: 'Deep',
    sky: 'Sky', quiet_rim: 'Sky'
  };
  // How bright the tide is there, in hertz: low under the water, thin in the air.
  var TIDE = { deep: 260, stone: 420, grown: 620, shallows: 700, doorstep: 780, doorstep_pier: 740, sky: 1300, quiet_rim: 1500 };

  /* ---------- The five distinctives ----------
     Each has a voice, a register, and an interval of its own. `at` is in seconds, and
     `rest` is how long it then keeps still in a battle. */
  var SIGNATURES = {
    // A note struck, and an open fifth that answers it.
    Sonus: {
      voice: 'chime', interval: 'a fifth, rising', rest: 7,
      notes: [{ at: 0, ratio: 4, gain: 0.085, ring: 3.2 }, { at: 0.34, ratio: 6, gain: 0.06, ring: 3.6 }]
    },
    // Two slow swells, the second lower.
    Somnus: {
      voice: 'lull', interval: 'a third, falling', rest: 8,
      notes: [{ at: 0, ratio: 5 / 4, gain: 0.12, ring: 1.9 }, { at: 1.35, ratio: 1, gain: 0.12, ring: 2.6 }]
    },
    // A weight, and the weight settling.
    Gravitas: {
      voice: 'stone', interval: 'a fourth, falling', rest: 10,
      notes: [{ at: 0, ratio: 1, gain: 0.12, ring: 1.3 }, { at: 0.62, ratio: 3 / 4, gain: 0.14, ring: 2.4 }]
    },
    // Breath, one note stopped by the hand, and the rest that is the point of it.
    Silentium: {
      voice: 'damped', interval: 'none: one note, kept', rest: 16,
      notes: [{ at: 0.95, ratio: 3, gain: 0.05, ring: 0.22 }],
      breath: { at: 0, dur: 1.0, from: 900, to: 380, gain: 0.05 }
    },
    // Two glasses a step apart, patiently, and the first again.
    Vigilia: {
      voice: 'glass', interval: 'a second, high', rest: 9,
      notes: [{ at: 0, ratio: 8, gain: 0.034, ring: 1.8 }, { at: 0.8, ratio: 9, gain: 0.028, ring: 1.8 }, { at: 2.0, ratio: 8, gain: 0.026, ring: 2.6 }]
    }
  };

  function hz(ratio, cents) {
    return ROOT * ratio * Math.pow(2, (cents || 0) / 1200);
  }

  function tone(degree) {
    var d = Math.max(0, degree);
    return TONES[d % 5] * Math.pow(2, Math.floor(d / 5));
  }

  function mix(a, b, t) {
    return a + (b - a) * t;
  }

  function has(list, thing) {
    return Boolean(list) && list.indexOf(thing) >= 0;
  }

  // Small, seeded, and nothing to do with the game's own dice.
  function dice(seed, n) {
    var a = (Math.imul((seed >>> 0) ^ 0x5bd1e995, 2654435761) ^ Math.imul(n + 1, 1597334677)) >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- The state of the world ---------- */

  // A chime still asleep comes some of the way back as the journey goes on, but only
  // its keeper can bring it true.
  function tuning(view) {
    var walked = Math.min(1, (view.beats_visited || 0) / 12);
    var out = {};
    ORDER.forEach(function (name) {
      var lit = view.mode === 'victory' || has(view.chimes, 'Chime of ' + name);
      var cents = lit ? 0 : CHIMES[name].flat * (1 - walked / 2);
      out[name] = { lit: lit, cents: cents, hz: hz(CHIMES[name].ratio, cents) };
    });
    return out;
  }

  // The tide that breathes on the home page (dither.js), by the same clock: 0 to 1,
  // and quite still for about a quarter of its 53 seconds.
  function tide(ms) {
    var level = 0.5 + 0.5 * Math.sin(ms / 1000 * 0.14 * 0.85);
    return Math.pow(Math.max(0, (level - 0.14) / 0.86), 1.4);
  }

  function sceneOf(view) {
    if (view.mode === 'title') return 'title';
    if (view.mode === 'victory') return 'ending';
    if (view.mode === 'dialogue' && view.dialogue && view.dialogue.choices.length) return 'choice';
    if (view.battle && view.battle.outcome === 'ongoing') return 'battle';
    return view.mode === 'overworld' ? 'world' : 'talk';
  }

  // What the accompaniment goes by. `still` is prefers-reduced-motion: fewer notes,
  // longer rests.
  function score(view, still) {
    var scene = sceneOf(view);
    var tuned = tuning(view);
    var lit = ORDER.filter(function (name) { return tuned[name].lit; });
    var settled = scene === 'ending' ? 1
      : Math.min(1, lit.length / 4 * 0.7 + Math.min(1, (view.beats_visited || 0) / 12) * 0.3);
    var place = view.map.id;
    var lead = view.party && view.party[0] ? view.party[0].distinctive : '';
    var foe = scene === 'battle' ? view.battle.distinctive : '';
    var slow = still ? 1.7 : 1;
    if (view.map.interior) slow *= 1.3;
    // The tide draws back for a creature, and holds its breath before a choice.
    var level = { title: 0.7, world: 1, talk: 0.55, choice: 0.2, battle: 0.3, ending: 0.8 }[scene];
    if (view.map.interior) level *= 0.4;
    if (foe === 'Silentium') level = 0;
    return {
      scene: scene,
      place: place,
      home: HOME[place] || '',
      tuning: tuned,
      lit: lit,
      settled: settled,
      // She is heard once she is awake, and she stays awake.
      mola: scene === 'ending' || has(view.flags, 'mola_awake'),
      ending: scene === 'ending' && view.ending ? view.ending.id : '',
      foe: foe,
      won: Boolean(foe) && view.battle.trust >= view.battle.trust_needed,
      tide: { level: level, bright: TIDE[place] || (view.map.interior ? 340 : 700) },
      rest: [mix(20, 9, settled) * slow, mix(32, 16, settled) * slow],
      most: still ? 2 : lit.length < 1 ? 2 : lit.length < 3 ? 3 : 5,
      // One phrase in so many is not played: that is Silentium's part.
      held: lead === 'Silentium' || place === 'quiet_rim' ? 2 : still ? 3 : 4,
      still: Boolean(still)
    };
  }

  // Anything that should make the accompaniment stop and think again.
  function key(s) {
    return [s.scene, s.place, s.foe, s.lit.length, s.ending].join('|');
  }

  function strike(name, s, at, gain, ring) {
    var c = s.tuning[name];
    return { at: at, voice: 'chime', hz: c.hz, asleep: !c.lit, gain: gain, ring: c.lit ? ring : ring * 0.55 };
  }

  // The accompaniment's nth phrase: its notes, and the rest that belongs to it.
  function phrase(s, n, seed) {
    var roll = dice(seed || 0, n);
    var rest = mix(s.rest[0], s.rest[1], roll());
    if (s.scene === 'choice') return { held: true, notes: [], rest: rest };
    if (s.scene === 'battle') {
      var own = SIGNATURES[s.foe];
      if (!own) return { held: false, notes: [], rest: rest };
      var said = signature(s.foe, 0.5);
      if (s.won) said.push({ at: length(said) + 0.2, voice: 'lull', hz: hz(1), gain: 0.05, ring: 3 });
      return { held: false, notes: said, rest: own.rest * (s.still ? 1.8 : 1) + roll() * 3 };
    }
    if (s.ending === 'quiet' || (n > 0 && n % s.held === s.held - 1)) {
      return { held: true, notes: [], rest: Math.max(18, rest) };
    }
    if (s.ending === 'bell') return { held: false, notes: [strike('Growth', s, 0, 0.07, 9)], rest: rest };
    if (s.scene === 'title') return { held: false, notes: [strike(ORDER[Math.floor(roll() * 4)], s, 0, 0.04, 4)], rest: 26 };

    // Awake chimes, the one that hangs here, and one more that is still flat.
    var asleep = ORDER.filter(function (name) { return !s.tuning[name].lit; });
    var pool = s.lit.slice();
    if (s.home && !has(pool, s.home)) pool.push(s.home);
    if (asleep.length) {
      var stray = asleep[Math.floor(roll() * asleep.length)];
      if (!has(pool, stray)) pool.push(stray);
    }
    var count = Math.max(1, Math.min(s.most, Math.round(mix(1, s.most, roll()))));
    var notes = [];
    var at = 0;
    var last = '';
    for (var i = 0; i < count; i++) {
      var open = pool.filter(function (name) { return name !== last; });
      if (!open.length) open = pool;
      var name = !i && s.home ? s.home : open[Math.floor(roll() * open.length)];
      // Once the lowest is true, a longer phrase knows where to end.
      if (i === count - 1 && count > 2 && s.tuning.Deep.lit) name = 'Deep';
      notes.push(strike(name, s, at, 0.05 + roll() * 0.025, mix(4, 6.5, s.settled)));
      last = name;
      // Uneven at first, and even by the end.
      at += mix(2.3, 1.25, s.settled) + (roll() - 0.5) * mix(2.4, 0.2, s.settled);
    }
    if (s.mola) notes.push({ at: notes[notes.length - 1].at + 0.9, voice: 'lull', hz: hz(MOLA), gain: 0.06, ring: 4.5 });
    return { held: false, notes: notes, rest: rest };
  }

  function length(notes) {
    return notes.reduce(function (end, n) { return Math.max(end, n.at + (n.ring || n.dur || 0)); }, 0);
  }

  function later(notes, by) {
    return notes.map(function (n) { return Object.assign({}, n, { at: n.at + by }); });
  }

  // A creature's own few notes. `loud` is 1 when it is the thing being listened to.
  function signature(kind, loud) {
    var own = SIGNATURES[kind];
    if (!own) return [];
    var notes = own.notes.map(function (n) {
      return { at: n.at, voice: own.voice, hz: hz(n.ratio), gain: n.gain * loud, ring: n.ring };
    });
    if (own.breath) notes.unshift(Object.assign({ voice: 'breath' }, own.breath, { gain: own.breath.gain * loud }));
    return notes;
  }

  // One note in a creature's voice, at a step of the scale near its own register.
  var REGISTER = { Sonus: 4, Somnus: 1, Gravitas: 1, Silentium: 2, Vigilia: 8 };
  var LOUD = { Sonus: 0.075, Somnus: 0.11, Gravitas: 0.14, Silentium: 0.05, Vigilia: 0.03 };
  function sung(kind, degree, at, loud, ring) {
    var own = SIGNATURES[kind] || SIGNATURES.Sonus;
    return {
      at: at, voice: own.voice, hz: hz((REGISTER[kind] || 4) * tone(degree)),
      gain: (LOUD[kind] || 0.075) * loud, ring: own.voice === 'damped' ? 0.22 : ring
    };
  }

  /* ---------- What just happened ----------
     Read off the view before and after, and what the game said of it. */

  function kindOf(view, slug) {
    var known = (view.bestiary || []).find(function (b) { return b.slug === slug; });
    return known ? known.distinctive : '';
  }

  // How the first's blow lands on the second, off the one matrix (pieces.js).
  function force(five, striker, struck) {
    var at = function (name) { return five ? five.kinds.findIndex(function (k) { return k.name === name; }) : -1; };
    var row = at(striker), col = at(struck);
    if (row < 0 || col < 0) return 'even';
    var times = five.matrix[row][col];
    return times > 1 ? 'hard' : times < 1 ? 'soft' : 'even';
  }

  function leading(view, i) {
    var c = view.party && view.party[i || 0];
    return c && c.hp > 0 ? c.distinctive : '';
  }

  function lessons(view) {
    var out = {};
    view.party.concat(view.sanctuary).forEach(function (c) { out[c.slug] = c; });
    return out;
  }

  // The creature's blow is told as "(5)" or "(3 / 2 to Name)". Trust and XP have a "+".
  var STRUCK = /\(\d+(?: \/ \d+ to [^)]+)?\)/;

  function battleCues(was, now, says, cmd, five) {
    var out = [];
    var b = was.battle, a = now.battle;
    var foe = b.distinctive;
    var act = cmd === 'Confirm' ? 'Fight' : cmd === 'Cancel' ? 'Flee' : cmd.BattleAction;
    if (a.enemy_hp < b.enemy_hp) {
      out.push({ name: 'blow', by: 'us', kind: leading(was), force: force(five, leading(was), foe) });
    } else if (says('trust')) {
      out.push({ name: 'trust', kind: foe, degree: Math.min(4, Math.floor(4 * a.trust / Math.max(1, a.trust_needed))), won: a.trust >= a.trust_needed });
    } else if (says('heal')) out.push({ name: 'rest' });
    else if (act && act.Act) out.push({ name: 'listen' });
    else if (act === 'Speak' && now.dialogue) out.push({ name: 'voice', kind: foe });
    else if (act && act.SwapCompanion !== undefined && says('blip')) {
      out.push({ name: 'lead', kind: was.party[act.SwapCompanion].distinctive });
    } else if (says('cancel') && a.outcome === 'ongoing') out.push({ name: 'stopped' });

    if (a.log.some(function (line) { return STRUCK.test(line); })) {
      // Whoever has just stepped forward is the one who meets it.
      var met = act && act.SwapCompanion !== undefined && says('blip') ? leading(was, act.SwapCompanion) : leading(was);
      out.push({ name: 'blow', by: 'them', kind: foe, force: force(five, foe, met), at: 0.45 });
    }
    return out;
  }

  function cues(was, now, said, cmd, five) {
    var sounds = (said && said.sounds) || [];
    var events = (said && said.events) || [];
    var says = function (name) { return has(sounds, name); };
    var told = function (start) { return events.some(function (e) { return e.indexOf(start) === 0; }); };
    var out = [];
    if (told('new_game')) return [{ name: 'begin' }];
    if (told('victory')) return [{ name: 'ending', id: now.ending ? now.ending.id : 'chord' }];

    if (was.mode === 'dialogue' && was.dialogue) {
      var d = was.dialogue;
      if (cmd.Move) {
        if (says('blip')) out.push({ name: 'move', degree: now.dialogue ? now.dialogue.choice_idx : 0 });
      } else if (d.choices.length && (cmd === 'Confirm' || cmd.Select !== undefined) && sounds.length + events.length) {
        out.push({ name: 'choose', degree: cmd === 'Confirm' ? d.choice_idx : cmd.Select, road: told('decide:') });
      } else if (cmd === 'Cancel') out.push({ name: 'back' });
      else if (sounds.length) out.push({ name: 'page' });
      if (says('heal')) out.push({ name: 'rest', at: 0.3 });
      if (says('chime') && (!now.chimes || now.chimes.length === was.chimes.length)) out.push({ name: 'gift', at: 0.3 });
    } else if (was.battle && now.battle && was.battle.outcome === 'ongoing') {
      out = battleCues(was, now, says, cmd, five);
    } else if (was.mode === 'menu' || now.mode === 'menu') {
      if (cmd.TendCompanion && says('trust')) out.push({ name: 'trust', kind: now.party[cmd.TendCompanion.index].distinctive, degree: 2 });
      else if ((cmd.Lead !== undefined || cmd.SwapParty) && says('confirm')) {
        out.push({ name: 'lead', kind: now.party[cmd.SwapParty ? cmd.SwapParty.party_idx : 0].distinctive });
      } else if (says('heal')) out.push({ name: 'rest' });
      else if (says('cancel')) out.push({ name: now.mode === 'menu' ? 'stopped' : 'back' });
      else if (sounds.length) out.push({ name: 'page', degree: now.menu_tab });
    } else if (was.mode === 'overworld') {
      if (cmd.Move && now.map.id === was.map.id && (now.player_x !== was.player_x || now.player_y !== was.player_y)) {
        var row = now.map.tiles[now.player_y] || '';
        out.push({ name: 'step', ground: row[now.player_x] || '.', foot: now.turn % 2 });
      }
      if (told('mark:')) out.push({ name: 'mark' });
      else if (told('chest:')) out.push({ name: 'gift' });
      else if (told('talk:') && now.dialogue) out.push({ name: 'voice', kind: kindOf(now, now.dialogue.speaker_slug) });
      else if (says('heal')) out.push({ name: 'rest' });
      else if (says('cancel')) out.push({ name: 'stopped' });
    }

    // These can come of a blow, an answer, or a word, and sound the same whichever it was.
    var before = was.battle ? was.battle.outcome : '';
    var after = now.battle ? now.battle.outcome : '';
    if (now.battle && !was.battle) out.push({ name: 'meet', kind: now.battle.distinctive, boss: now.battle.is_boss, at: 0.15 });
    else if (before === 'ongoing' && after && after !== 'ongoing') {
      if (after === 'won_befriend') out.push({ name: 'befriend', kind: now.battle.distinctive, lead: leading(was), at: 0.2 });
      else if (after === 'won_fight') out.push({ name: 'yield', kind: now.battle.distinctive, at: 0.35 });
      else if (after === 'defeated') out.push({ name: 'fall', at: 0.9 });
      else out.push({ name: 'part' });
    }
    if (now.map.id !== was.map.id) out.push({ name: 'cross', to: HOME[now.map.id] || '', inside: now.map.interior });
    (now.chimes || []).forEach(function (name) {
      if (!has(was.chimes, name)) out.push({ name: 'waken', chime: name.replace('Chime of ', ''), from: tuning(was)[name.replace('Chime of ', '')].hz, at: 1.8 });
    });
    var knew = lessons(was);
    now.party.concat(now.sanctuary).forEach(function (c) {
      if (knew[c.slug] && c.lessons > knew[c.slug].lessons) out.push({ name: 'lesson', kind: c.distinctive, count: c.lessons, at: 0.25 });
    });

    if (!out.length && sounds.length) out.push({ name: says('heal') ? 'rest' : says('chime') ? 'gift' : says('cancel') ? 'back' : 'page' });
    return out;
  }

  /* ---------- Each of them as notes ---------- */

  function tap(at, pitch, gain, bright, ring) {
    return { at: at, voice: 'tap', hz: pitch, gain: gain, bright: bright, ring: ring || 0.09 };
  }

  function breath(at, dur, from, to, gain) {
    return { at: at, voice: 'breath', dur: dur, from: from, to: to, gain: gain };
  }

  function grounds(ground) {
    if (ground === '"') return 'wild';
    if (ground === '=' || ground === '_' || ground === 'd') return 'wood';
    return ground === '+' ? 'rug' : ground === '~' ? 'water' : 'earth';
  }

  // All four, lowest first, as the world has them now.
  function rolled(s, gap, gain, ring) {
    return ORDER.map(function (name, i) { return strike(name, s, i * gap, gain, ring); });
  }

  var BLOWS = {
    // Open and ringing, with weight under it.
    hard: function (c) {
      return [tap(0, 82, 0.2, 420, 0.22), breath(0, 0.3, 1500, 240, 0.07),
        sung(c.kind, 0, 0.012, 1.25, 2.4), sung(c.kind, 3, 0.05, 0.85, 2.8)];
    },
    even: function (c) {
      var out = [tap(0, 118, 0.17, 700, 0.12)];
      if (c.kind) out.push(sung(c.kind, 0, 0.012, 0.55, 0.7)); // alone, there is only the blow
      return out;
    },
    // Wood through cloth, and nothing rings.
    soft: function () {
      return [tap(0, 176, 0.075, 320, 0.07), breath(0.02, 0.26, 520, 260, 0.05)];
    }
  };

  var CADENCES = {
    // The four hold, and she hums the fifth part.
    chord: function (s) {
      return rolled(s, 0.8, 0.085, 11).concat([
        { at: 4.2, voice: 'lull', hz: hz(MOLA), gain: 0.1, ring: 7 },
        strike('Deep', s, 9, 0.08, 9)
      ]);
    },
    // Struck all at once, and it goes on.
    bell: function (s) {
      return rolled(s, 0, 0.055, 10).concat([
        tap(0, 98, 0.09, 1400, 0.2), strike('Growth', s, 4.4, 0.07, 9), strike('Growth', s, 8.8, 0.055, 9)
      ]);
    },
    // One note begun and stopped, then the sea without its sound.
    quiet: function () {
      return [{ at: 0, voice: 'damped', hz: hz(3), gain: 0.05, ring: 0.3 }, breath(2.6, 3.4, 260, 620, 0.03), breath(6.6, 4.6, 560, 200, 0.022)];
    },
    // Once for what is delivered, and once, going out, for what is owed.
    loan: function (s) {
      var up = rolled(s, 0.55, 0.075, 5);
      var down = ORDER.slice().reverse().map(function (name, i) { return strike(name, s, i * 0.75, 0.055, 6); });
      return [breath(0, 2.6, 260, 800, 0.05)].concat(up, later(down, 5), [breath(5.4, 4.2, 700, 220, 0.045)]);
    },
    // A hum with its eyes already shut, twice, slower and lower.
    quilt: function (s) {
      var lull = function (at, ratio, gain, ring) { return { at: at, voice: 'lull', hz: hz(ratio), gain: gain, ring: ring }; };
      return [lull(0, 3 / 2, 0.11, 2.2), lull(1.7, 5 / 4, 0.11, 2.2), lull(3.4, 1, 0.12, 3.6),
        lull(7.2, 5 / 4, 0.08, 2.8), lull(9.4, 1, 0.09, 5), strike('Deep', s, 11, 0.04, 7)];
    }
  };

  var CUES = {
    step: function (c) {
      var side = c.foot ? 1.07 : 1;
      switch (grounds(c.ground)) {
        case 'wild': return [breath(0, 0.13, 2600 * side, 1500, 0.028), tap(0, 95 * side, 0.02, 500)];
        case 'wood': return [tap(0, 205 * side, 0.05, 1100, 0.07)];
        case 'water': return [breath(0, 0.2, 700, 1300 * side, 0.03)];
        case 'rug': return [tap(0, 88 * side, 0.03, 260)];
        default: return [tap(0, 108 * side, 0.045, 620, 0.06)];
      }
    },
    stopped: function () { return [tap(0, 84, 0.09, 240, 0.08)]; },
    // Where each option stands is a tone. Pointing at it only touches it; choosing lets it ring.
    move: function (c) { return [tap(0, hz(2 * tone(c.degree || 0)), 0.05, 1300, 0.08)]; },
    choose: function (c) {
      var at = 2 * tone(c.degree || 0);
      var out = [tap(0, hz(at), 0.09, 1300, 0.12), { at: 0.01, voice: 'chime', hz: hz(at), gain: c.road ? 0.065 : 0.045, ring: c.road ? 2.6 : 1.2 }];
      if (c.road) out.push({ at: 0.24, voice: 'chime', hz: hz(at * 3 / 2), gain: 0.04, ring: 3 }, breath(0.1, 0.9, 340, 900, 0.026));
      return out;
    },
    page: function (c) { return [tap(0, hz(2 * tone(c.degree || 0)), 0.035, 900, 0.05)]; },
    back: function () { return [breath(0, 0.22, 800, 300, 0.035), tap(0, 130, 0.04, 400)]; },
    mark: function () { return [tap(0, 150, 0.09, 1500), tap(0.13, 190, 0.08, 1700), tap(0.25, 246, 0.07, 1900)]; },
    // A door, or a tide going past; then the chime that hangs over the place, as it is now.
    cross: function (c, s) {
      if (c.inside) return [tap(0, 170, 0.08, 800, 0.12), tap(0.16, 128, 0.07, 500, 0.14)];
      var out = [breath(0, 1.2, 280, 950, 0.055)];
      out.push(c.to ? strike(c.to, s, 0.45, 0.07, 4.5) : tap(0.4, 128, 0.05, 500, 0.12));
      return out;
    },
    voice: function (c) { return c.kind ? [sung(c.kind, 0, 0, 0.6, 1.2)] : CUES.page(c); },
    lead: function (c) { return signature(c.kind, 0.7); },
    signature: function (c) { return signature(c.kind, 1); },
    leaf: function () { return [breath(0, 0.24, 1700, 900, 0.022)]; },
    // Breath drawn in, nothing, and then the creature.
    meet: function (c) {
      var out = [breath(0, 0.75, 260, 1100, 0.05)].concat(later(signature(c.kind, 1), 1.15));
      if (c.boss) out.push({ at: 1.15, voice: 'stone', hz: hz(1 / 2), gain: 0.07, ring: 2.6 });
      return out;
    },
    blow: function (c) {
      var notes = BLOWS[c.force](c);
      if (c.by === 'us') return notes;
      // Theirs come from further off, and lower.
      return notes.map(function (n) { return Object.assign({}, n, { gain: n.gain * 0.75 }, n.voice === 'tap' ? { hz: n.hz * 0.8 } : {}); });
    },
    trust: function (c) {
      var out = [sung(c.kind, c.degree, 0.05, 0.9, 1.6)];
      if (c.won) out.push({ at: 0.4, voice: 'lull', hz: hz(1), gain: 0.07, ring: 2.4 });
      return out;
    },
    listen: function () { return [breath(0, 0.6, 420, 640, 0.035)]; },
    // Its notes, yours beside them, and one root under both.
    befriend: function (c) {
      var own = signature(c.kind, 1);
      var out = own.concat([sung(c.kind, 5, 1.5, 0.7, 3)]);
      if (c.lead) out.push(sung(c.lead, 3, 1.72, 0.8, 3));
      return out.concat([{ at: 2.0, voice: 'chime', hz: hz(2), gain: 0.07, ring: 4.5 }]);
    },
    yield: function (c) {
      var n = sung(c.kind, 0, 0, 0.8, 1.8);
      return [Object.assign(n, { from: n.hz, hz: n.hz * 0.75, bend: [0.15, 1.3] }), breath(0.3, 1.2, 600, 220, 0.04)];
    },
    part: function () { return [breath(0, 1.1, 900, 260, 0.045)]; },
    fall: function () {
      return [breath(0, 1.8, 500, 160, 0.06), { at: 0.3, voice: 'lull', hz: hz(3 / 4), gain: 0.12, ring: 3 }];
    },
    // Struck flat, drawn up until it is true, and then with the others already awake.
    waken: function (c, s) {
      var out = [{ at: 0, voice: 'chime', hz: s.tuning[c.chime].hz, from: c.from, bend: [0.9, 2.6], gain: 0.11, ring: 8 }];
      s.lit.forEach(function (name, i) { out.push(strike(name, s, 3.6 + i * 0.42, 0.06, 6)); });
      return out;
    },
    rest: function () {
      return [breath(0, 1.2, 240, 620, 0.045), { at: 0.2, voice: 'lull', hz: hz(5 / 4), gain: 0.07, ring: 1.6 },
        { at: 1.2, voice: 'lull', hz: hz(1), gain: 0.08, ring: 2.4 }];
    },
    gift: function () {
      return [tap(0, 160, 0.09, 900, 0.12), { at: 0.16, voice: 'chime', hz: hz(3), gain: 0.05, ring: 2 }, { at: 0.34, voice: 'chime', hz: hz(4), gain: 0.05, ring: 2.6 }];
    },
    // As many notes as it has now had lessons, climbing.
    lesson: function (c) {
      var out = [];
      for (var i = 0; i < Math.min(5, c.count); i++) out.push(sung(c.kind, i, i * 0.24, 0.85, i === c.count - 1 ? 2.6 : 0.9));
      return out;
    },
    // A stone set down, and it stays.
    save: function () { return [tap(0, 150, 0.08, 700, 0.12), tap(0.2, 100, 0.09, 420, 0.18), { at: 0.22, voice: 'chime', hz: hz(2), gain: 0.03, ring: 1.6 }]; },
    // What the journey is about, said without a word: four chimes, none of them true.
    begin: function (c, s) { return [breath(0, 2.2, 240, 700, 0.05)].concat(later(rolled(s, 0.95, 0.06, 6), 0.7)); },
    ending: function (c, s) { return (CADENCES[c.id] || CADENCES.chord)(s); }
  };

  // Those the accompaniment makes way for.
  var GRAVE = ['meet', 'befriend', 'yield', 'fall', 'waken', 'begin', 'ending', 'rest', 'signature'];

  function sound(cue, s) {
    var play = CUES[cue.name];
    return play ? later(play(cue, s), cue.at || 0) : [];
  }

  var api = {
    ROOT: ROOT,
    ORDER: ORDER,
    CHIMES: CHIMES,
    SIGNATURES: SIGNATURES,
    CUES: Object.keys(CUES),
    ENDINGS: Object.keys(CADENCES),
    GRAVE: GRAVE,
    tuning: tuning,
    tide: tide,
    score: score,
    key: key,
    phrase: phrase,
    signature: signature,
    force: force,
    cues: cues,
    sound: sound,
    length: length
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.StrataScore = api;
})(typeof window === 'object' ? window : this);
