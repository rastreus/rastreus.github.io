---
version: alpha
name: rastreus
description: "The home of Strata, a 1-bit RPG, on its maker's personal site: warm paper, ink, one terracotta accent, 1-bit pixel art, and a slow Bayer-dither tide. Confident and quiet."
colors:
  bg: "#fcfcfa"
  bg-soft: "#f3f2ee"
  ink: "#161613"
  ink-soft: "#55554e"
  ink-faint: "#6e6d65"
  line: "#e3e1d8"
  accent: "#7a3b1e"
  accent-soft: "#f0e6dd"
  selection: "#e9dcc8"
  bg-dark: "#000000"
  bg-soft-dark: "#0e0e0c"
  ink-dark: "#f0efe9"
  ink-soft-dark: "#b3b1a6"
  ink-faint-dark: "#8f8d82"
  line-dark: "#242420"
  accent-dark: "#d89b6a"
  accent-soft-dark: "#211710"
  selection-dark: "#3a2d1d"
typography:
  title:
    fontFamily: "Cormorant Garamond, Iowan Old Style, Palatino Linotype, Palatino, Georgia, serif"
    fontSize: "clamp(5.5rem, 21vw, 17rem); min(39vw, 18svh) up to 640px"
    fontWeight: 500
    lineHeight: 0.74
    letterSpacing: -0.03em
  display:
    fontFamily: "Cormorant Garamond, Iowan Old Style, Palatino Linotype, Palatino, Georgia, serif"
    fontSize: "clamp(1.5rem, 6.7vw, 3rem)"
    fontWeight: 400
    lineHeight: 1.2
    letterSpacing: -0.012em
  h1:
    fontFamily: "Cormorant Garamond, Iowan Old Style, Palatino Linotype, Palatino, Georgia, serif"
    fontSize: "clamp(2.5rem, 1.5rem + 2.5vw, 3.75rem)"
    fontWeight: 500
    lineHeight: 1.15
    letterSpacing: -0.012em
  body:
    fontFamily: "Manrope, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Manrope, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: 11px
    fontWeight: 600
    letterSpacing: 0.1em
rounded:
  plate: 2px
  control: 2px
  pill: 999px
  circle: 50%
spacing:
  page-max: 84rem
  content-max: 48rem
components:
  header-avatar:
    size: 38px
    spriteSize: 32px
    rounded: "{rounded.circle}"
  dither-plate:
    rounded: "{rounded.plate}"
  theme-toggle-swatch:
    size: 14px
    rounded: 0px
  footer-roundel:
    size: 48px
    rounded: "{rounded.plate}"
  link-mark:
    size: 72px
    spriteSize: 64px
    rounded: "{rounded.plate}"
---

# DESIGN.md — rastreus.com

The normative tokens are the front matter above and the `--*` custom properties
in `styles.css` (they must always agree; `styles.css` is the runtime source).
This body is the rationale: what the site feels like, and why, so a cold-start
agent can extend it without diluting it.

## Overview

The home of Strata, with the confidence to be quiet. The game is the site's
primary focus (the owner's direction, 2026-12-22: "now the game takes priority. It is
not only a portfolio link tree. It has its own purpose."). It is still Russell
Dillin's site: his name is in the footer of every page, and his statement — once
the home page's headline — opens About. Home leads with the game, not the man.

Warm paper, near-black ink, one earthy accent, a large serif voice, and 1-bit pixel
art — a small entity who stands for the owner and sleeps at the heart of the game, a
slow dithered tide that breathes on the home page, and a Bestiary where the entity and
its kin get their full size. Very little text, deliberately: a few plain labels, and
otherwise the owner's words or the game's. The mood is sophisticated but not corporate, intriguing but not
cryptic — a front door, not a résumé. If a proposed addition could appear on
a startup landing page, it does not belong here.

## Soul & World

Strata is not a taxonomy of monsters to collect and clear. It is an encounter
with beings from a slightly adjacent dimension.

- **Entities, set apart.** The creatures are alien, holy, and other — part
  animal, part stone, part idea, never ordinary beasts. They are met more than
  explained. A creature appears in silence before any name or number settles
  around it.
- **The distinctives are states of soul.** Beneath shape and mineral, every
  creature carries a human, spiritual condition:
  - **Sonus** (*sound*) — a note struck, and whatever in you answers it.
  - **Somnus** (*sleep*) — tiredness, rest, and all that goes on underneath it.
  - **Gravitas** (*weight*) — heaviness, and the dignity of what bears it.
  - **Silentium** (*silence*) — not an absence, a thing that is kept, like a promise.
  - **Vigilia** (*the watch*) — staying awake so that another need not.
  Together they describe a soul moving between sound and silence, waking and
  sleeping, fatigue and watchfulness. No distinctive is superior; each yields to
  two and wakes or steadies two.
- **Visible before named.** Each distinctive owns a 7×7 1-bit pixel sigil — wave
  bars (*Sonus*), crescent (*Somnus*), three stacked strata slabs (*Gravitas*),
  a hollow kept square (*Silentium*), and a watching eye (*Vigilia*) — plus its
  own idle breathing posture. Across map, battle, party, and Bestiary,
  what a creature is made of should be seen before it is read.
- **Consequences for craft.**
  - *Atmosphere over exposition.* The played surface shows and sounds rather
    than tells. If position, a sigil, a border, a breath, or a tone can carry
    a fact, the sentence goes.
  - *Text is rationed.* Names, choices, and the game's poetic lines survive.
    Directions stop being statements ("Go north to…") and become the shape of
    the place, its landmarks, and its edges. (The machine-readable state layer
    stays complete and explicit so agents can still choose deliberately.)
  - *Silence and stillness are materials.* Empty paper, held quiet, and paused
    frames carry weight rather than waiting to be filled.
  - *Exploration as a living graph.* Nodes, edges, portals, and stone marks are
    visible routes through the world. Choosing a route should feel like stepping
    across an edge, not clicking through a spreadsheet.

### One screen

The law of the played game (the owner's direction, 2026-12-24, from playing it on his
phone). Strata is a one-screen game, as if it were built for a Game Boy or a Playdate.

- **Everything of the game is inside the one frame.** Words, menus, settings, and what
  the game has to say for itself. Nothing of it hangs above, below, or beside.
- **A menu takes over the screen.** It does not open next to it. Close it and the country
  is where you left it.
- **Text appears once.** What is drawn is not printed again. A second copy is for
  whoever cannot see the first, and is never seen.
- **The map shows only where you have been.** A place or a road comes onto it when you
  walk there. Before that it is absent, not outlined.
- **The screen and its buttons are one device**, held in two hands, with no gap to
  reach across.

### Through the traveller's eyes

The law of the country (the owner's direction, 2026-12-24). The overworld is seen in
first person.

- **The picture is what the traveller sees.** The eye stands where she stands, at her
  height, and looks the way she faces. She is not in it.
- **The world is solids under the one lamp.** A tree, a post, a wall is made once and seen
  from wherever you stand, as a creature is. The lamp is carried, high on the left, so a
  turn slides the shade over everything.
- **Depth is dither and scale, never colour or blur.** Near, middle, far: each is smaller,
  and its weave thinner, until only the country's own air is left. What is near hides what
  is behind it, whole.
- **To look is free.** Turning belongs to the picture. The game is not told, no turn is
  spent, and the save does not know. Forward and back are the game's own steps.
- **The same place, faced the same way, is the same picture.**

### The spine and the ribs

The spine is gated, the ribs are not, and every gate is also a gift.
Nothing that blocks the player fails to change how they move through
what they have already seen.

1. **The shore, beats 1–5.** From Ordinary World through Crossing the
   Threshold. The Roundel calls, the quilt holds, the mentor gives.
   Limen and Persona make one doorway of all four roads out of the village.
   A plain face can still do what a fight does.
2. **The four roads, beat 6.** Tests, Allies, Enemies lasts a whole act.
   Hear the chimes in any order. Carry the Conservatory spore through
   Corvus, Agaricus, Textrix, Portitor and Claviger. Every exchange asks
   how you part with a thing. At Excubitor the four notes lift the latch
   and Claviger's key turns. This is the one stair into the last act.
3. **The stair, beats 7–12.** From Approach through Return with Elixir.
   Untie the knot, carry the Chord past Cervus, wake Mola and come home.
   The stair stays open behind you.

Teach the lead to keep watch over a shoot (Vigilia, Grown), sound a seam
(Sonus, Stone), sleep through mist (Somnus, Deep), bear the wind gaps
(Gravitas, Sky) and keep the stair quiet (Silentium, Rim). Raise the lead
toward the distinctive before the crossing. No threshold teaches its own
lesson. A shut way wears the sigil of what it asks, on a board where it can
be seen before anyone walks into it, and the board comes down when the lead
has the answer. One raised to its own road comes to it Eager. If one who
knows the road waits further back, the gate says so and lets them go first.
Befriend or defeat a creature and spend the quiet hour at rest on its road
or on a stat. A stat lesson also teaches the creature its native road. Any
companion can learn, even alone, with empty pockets and all five stat
lessons spent. What it learns stays with it. Once a road has been walked, a
lead who has learned it can trace it at the cottage desk and step straight
onto it. The first time is always through the gate. Change the lead and the
page reads differently.

Name each act once, on the picture, as the scene that turned it closes. The
Journal keeps the name after that. Promise both halves of a shut door at the
first meeting, and let anyone who gives directions follow the parcel in hand.

Give each act a branch close to the spine. Let a small errand leave a
mark, a piece of local knowledge and a more loyal companion. Its answers
can tip the Roundel toward an ending. No crossing ever counts them.

### The distance between places

Give each road a destination beyond the first view. Keep the next bend,
fork or crossing in sight, with a continuous pale track between landmarks.
Wild growth offers a shorter, riskier line. Leave room to pass a keeper.
A branch earns its length with a meeting, a cache or a way back.

- **The Doorstep & The Far Side, 22×19 and 12×11.** A quiet tutorial island
  before the boat to the mainland. Ten lines on the crossing name the journey to the
  Stair once, leave its meaning and the endings unrevealed, and say once
  that you meet the inhabitants instead of catching them.
  One concept at a time, each taught by doing (walk, meet, befriend or
  challenge, feel a distinctive, spend a lesson at a gate, open the journal);
  a player who has reached an ending may go straight across.
- **Shallows, 44×30.** Salt flats and reed beds, trees above the houses,
  planks across tidal cuts. Corvus keeps the strand and Portitor the long pier.
- **Grown Country, 46×32.** A winding dirt loop through dense fern and
  tree cover. Brambles beneath Radix, glass above the mushroom clearings.
- **Stone Country, 46×30.** Bare shelves, square cuts and sparse seams of
  growth. Vigil stands below the vault and Chorus among cracked ledges.
- **The Deep, 42×32.** Silt islands, dark mist and beds of cave life.
  Follow the timber crossings from the ferry to Cetus and the sleepers.
- **The Sky, 46×32.** Broken high ground with windblown tufts, long open
  spans and gaps. Climb past Claviger to Custos and the gate above Grus.
- **Quiet Rim, 34×30.** Two arcs of thin growth around a still basin.
  Paired stones frame the way through Reticulum to Mola.

A road ends at a gate, never at the side of one: the track turns up into it and
meets it end on, because its two posts and a beam are a front and a back. You land on
the road beside the way back, looking down the road and not at the gate. No country has a frame. Its outer ring is more of what is
there, sea or wood or rock, and the picture carries that on past the edge.

Stop at 46×32, with no compulsory leg over fifty paces between landmarks.
Keep the cottage and study at 12×10, the conservatory at 14×10 and the
vault at 24×16. Coming indoors should feel like arriving.

From landing on the mainland, steps walked turn a world clock (`Day N · Morning`,
`Noon`, `Evening`, 100 steps an hour, three hours a day; never while reading).
Locals follow routines and use conflicting shorthand without a glossary; news of
deeds two countries away arrives slightly wrong. Events are missable ribs, never
spine: the wedding on Day 1 at Noon by the Roundel, market days in Stone Country
(every other day until evening), the Standing-Still contest in Grown Country
(every third day at Noon), and a bridge across the Shallows cut that gains a
plank with each homecoming.

The seed-42 walkthrough takes **1126 turns** through all twelve beats,
including the Doorstep crossing (82 turns), staggered early-mainland dialogue,
and rests at Crown Basin before Cervus and Mola.

## Colors

- **Ground** is warm paper (`#fcfcfa`), never pure white; soft panels step
  down to `#f3f2ee`. **Ink** is `#161613` with two softer steps for secondary
  and faint text. **Hairlines** (`#e3e1d8`) do all the dividing.
- **Accent** is a single terracotta (`#7a3b1e`): the current-page underline,
  rare crest pixels in the dither, small moments of emphasis. It is a spice,
  not a scheme — a page should show only a little of it.
- **Dark mode is true black** (`#000000` ground, `#0e0e0c` soft) with warm
  paper ink (`#f0efe9`) and a lightened terracotta (`#d89b6a`). Three modes —
  Light, Auto (follows the OS live), Dark — persist per visitor; light is the
  resting identity of the site.
- The 1-bit artwork is pure black on white. In dark mode it sits on a
  plate and inverts (`invert(1) brightness(0.94)`), never redrawn, never recoloured.

## Typography

- **Cormorant Garamond** (serif) carries the display voice: the game's title
  and premise on the home page, the owner's statement on About, page titles, the About stanza, the 404. Regular to
  semibold (400–600); lining tabular numerals on the 404. Set it close but
  never crowded: Cormorant's ascenders and descenders are long, so the owner's
  statement needs 1.2 leading, and only a trace of negative tracking. The one word
  "Strata" on home has no descenders: its line box is cut to the capital, and it is
  the largest type on the site by far.
- **Manrope** (sans) carries everything functional: nav, list descriptions,
  labels, footer. Its word space closes up at 13–15px, so descriptions and
  footer text carry a little extra letter- and word-spacing. Labels are small, semibold (600), uppercase, widely tracked.
  One exception: the label over the About stanza is the owner's handle, so it
  keeps its lowercase — "rastreus".
- Type size is rank: one scale, few steps. Never introduce a third typeface,
  and never set body copy in the serif or headings in the sans.

## Layout

- A wide stage: hero content to `84rem`, reading content narrower. Pages are
  a single column with generous vertical air; sections are separated by
  spacing and hairlines, not boxes.
- The home page is the way into the game, in two acts. First the hero: the title,
  the premise, and the way in, then the dither plate; words sit above the plate,
  never on it. The plate's height gives way, down to a minimum, so header + hero fill
  one viewport, on phones too — title, premise, Play, and tide are all met before
  any scroll. Then the four chimes, a cross-section of the game's layers, Sky to
  Deep. There is no third act.
- Subpages repeat one rhythm: page label/title, then quiet list groups.
  Responsive behaviour is fluid (`clamp()` type and plate sizes); verify at
  1440, 390, and 320 — nothing may overflow, ever.

## Elevation & Depth

- Flat. There are no shadows anywhere on this site (zero `box-shadow`), no
  shaded gradients (only the subtle dot-grid `radial-gradient` behind the
  dither canvas), no glass, no glow. Depth comes from three things only: hairline
  borders, the soft ground step (`--bg-soft`), and the dither itself.
- Plates (the dither frame, the artwork in dark mode) read as objects because
  of their hairline frame and ground contrast, not elevation.

## Faux depth

- **A turn is slices of one solid.** Views drawn one at a time drift: the line
  changes weight, the eye changes shape, and it is another animal. So each
  creature that turns is modelled once, in `views/`, and every view is cut
  from that model under one lamp. A drawing slid over its own grey shadow is
  not a turn.
- **Three kinds of solid.** Most creatures are bodies. Some are pictures of a
  surface (Tessera, Vortex, Lacuna, Stilla): those are thick tablets, cut in relief
  on both faces. Two are impossible (Trigon, Furca): build the broken object that
  closes only from where the drawing stands, and let the turn give it away. One
  that is none of these does not turn. Lacuna's hollow goes through both faces.
  Stilla's does not: its two beings stand in a niche on either side, with their
  faces on one. Prove one impossible figure before making the other.
- **Its anatomy is the drawing's.** As many eyes, on the same faces, and no more.
  A creature may turn its face away. But give the back something of its own: its
  outline should change as it turns, or there is nothing to see.
- **A back is anatomy, not a pattern.** Ask what would be there: the hill a giant
  sleeps under, a louse's belly plates, the bowl of a dish, the fire behind black
  glass. Stripes run across a blank are wallpaper, and cheap only because a
  strip packs level lines well. If there is nothing to say, leave it to the lamp.
  A black creature is black behind. One that turns white there is another animal.
  Look again at whatever is put there: a moon over some hills was an eye and a mouth.
- **Black on black is parted by white.** The drawings scratch a line out where one
  dark thing passes in front of another, and a solid may ask for the same
  (`scratch`): one pixel, and only between blacks. An outline against the paper is
  always ink.
- **It turns inside its frame.** What stands far from the axis swings to one side
  and then the other. Keep it near the middle in depth, and look at every view,
  not only the first: the outline of the first cannot show a hand cut off later.
- **The lamp stays, the creature moves through it.** High on the left, always.
  The shade sliding over the body is most of what makes it heavy.
- **Forty-eight views, all the way round.** Between two views a mark should not
  move more than half the way to the next one like it, or it seems to run
  backwards. Space the cuts to suit the solid. Nodus has four bands around
  the tube and spends more cuts edge-on, where its rim sweeps fastest. Keep
  the knot's quarters true. Mola starts obliquely and meets the eye squarely
  after two steps by hand. Turning on her own she slows as she comes to it, as she
  does for her rest, and looks for two breaths: a stop at full pace is a stumble.
- **Hard cuts.** Between two views of a solid there is nothing to hide, and a
  dissolve there reads as fog. The one dissolve is between the drawing and the
  solid, in the game's 4×4 Bayer order.
- **The drawing is home.** A creature rests as its SVG, blinks as its SVG, and
  comes back to it after every turn. It leaves slowly and settles slowly. The
  model's first view must share the drawing's pose closely enough to dissolve
  into: the same way round, the same eye, the same hand. This is measured. The
  first view keeps at least 90% of the drawing's outline, 85% on the 64 grid;
  `node views.mjs` says how much. So take the model's positions off the drawing,
  in its own pixels. Then look, because an outline says nothing of what is in it.
- **Five tones.** Paper, a quarter, a half, three quarters, ink, each a clean
  weave of the one screen. Marks (an eye, a seam) are ink or paper outright. An
  outline is a break in depth, never a slope, and as wide as the drawing's own:
  the `pen` is `BROAD` unless the drawing is `FINE` or `RULED`. A thread or a
  speck casts no outline on what is behind it. Where the lamp grazes a tight
  curve the tones fray; `calm` settles them. A part may have a finer pen of its own,
  or none, where a thing fades into light. Such a thing gives light and is not
  shaded: Cervus's cloak keeps its own tones (2 to 3 in its paint).
- **One turn in both dictionaries.** The curved arrows below the picture turn it
  an eighth to either side. The straight ones above change the piece. In the
  Bestiary page the picture opens the full-screen viewer. In the game's Bestiary either half of it can
  turn the creature too. With reduced motion a step lands at once and holds.
- **Met from behind.** A wild creature with views has its back to you and turns
  to face you, once, and then rests as drawn. It never holds up a choice. If its
  views are late it has been seen already, and stays as it is drawn.
- **One lens for the country.** It is the traveller's own, in `strata-lens.js`: an eye
  0.55 of a tile high, a quarter of the round wide, standing far enough back in its tile
  that the next one can be seen whole. Everything goes through it, ground, wall, growth,
  creature, and gate, so nothing needs a lean or a scale of its own. Centre nothing by hand.
- **A solid of the country is a few plain shapes.** A tree is three balls on a post. It is
  cut from sixteen sides by `strata-country.js` when it is first wanted, each cut kept with
  its depths, and laid down at the size its distance asks. Add a model, not a drawing.
- **Four depths.** Near to 3.2 tiles, middle to 6.5, far to 10.5, then haze, and nothing
  past 14. Each keeps three quarters, a half, and a quarter of its tone and takes the rest
  from the country's air, in whole weaves. Outlines belong to the near and the middle. Growth
  parts round a face, and a wall hides all of whoever is behind it.
- **A country is known by what it is built of and what grows there.** One entry
  each in `LANDS`: how high its rock stands and how it is laid, the water and how it moves,
  the flecks on bare ground, the growth, and the tone of its air. Open ground is
  paper, so these must tell one country from another with nobody in the picture.
- **A house is not rock.** Walls joined to a door take the house's own shingles and
  courses, where the country has them. A door with no wall beside it is a gate: two
  posts and a beam, barred until it opens, the same from behind.
- **Land is worn at its corners.** A point between two waters loses its tip, and the
  edge line stops where the tip did. The Sky has no water under it, so its underside
  hangs ragged. A road is rounded at its turns, with a broken verge of small stones.
- **The picture walks after the step.** The game takes a step at once and the
  eye follows within about 140 ms, or 160 for a quarter turn. The screen turns with
  the eye by whole squares of itself, so it does not crawl over a turn. No view, turn, or
  glide may send a command or enter the save.
- **Reduced motion** leaves the drawing at rest, steps by hand, and a picture
  that arrives with the step.
- **The bill.** At most 12 KiB for a strip on the 64 grid and 40 KiB on the 128,
  fetched when the creature is first looked at. The title pays for Mola alone.
  The strips are cut by `views.mjs` and never touched by hand. A 128 strip comes to
  about 34 KB, and the eighty to 2,670,336 bytes on the server. A visitor pays
  only for the creatures they look at. A strip over its allowance has too many
  small marks in it. Take marks away; do not grey them over.
- **Why it is kept.** Four passes argued it out. Drawings slid over their own shadow
  did not turn; a horizon painted at the top of a country seen from above put sky on
  ground that is walked. What held was one solid, one lamp, and one lens, and the first
  person is the same three given to the whole country. The work to learn from is Nodus: its outline
  is new at every angle, and it comes home to the same knot. The first Persona turned into a barrel
  for half the turn. Its thinner sheets now slip in depth as well as across the face.

### The creatures are closed

All eighty turn, and were looked at together as one collection. What a new one, or a
repair, is held to:

- **The quarter turn is the test.** A section cut from the drawing keeps the whole
  outline and may still be rubble edge-on. Cover the first view and ask what the
  creature is from the side. Canis, Pagurus, Milvus, Felis, and Lepus could not
  answer, and were built again as bodies. Lepus had also kept a mouth on the back of its head.
- **One turn for all.** Eight steps out of the drawing, forty-eight cuts, eight steps
  home, to the same beat. Mola alone stops to look. One met in the wild makes half
  a turn. `depth.test.js` works all eighty through both.
- **One screen for all.** Whatever is flat in any view is one of the five weaves. No two
  creatures stay alike as they turn: no pair is close in ink, aspect, and mirror
  symmetry in more than five of eight poses. Of the drawings, Nautilus and Corvus are
  still the one pair accepted.
- **Mola needs nothing.** She was held up against the finished cast at the size of the
  title. Calming her tones only rubbed the battens out of her sail.
- **Still the weakest, in this order:** Equus, whose head is a plank from in front;
  Cygnus, whose bath is debris end-on; Arcus, whose pillars turn to crates;
  Hippocampus, frayed along its rings, with a coil that could pass for an eye behind;
  the Roundel, a post edge-on; Lophius, striped behind; Bufo and Erinaceus, patched
  behind; Anguis, too regular in its coils. All are sections, cut with the fine pen. Build one as a
  body when there is a reason to open it, and try the broad pen when you do.

What the world is given: the strips, `StrataViews.viewer`, the lamp high on the left,
the five weaves, and `least`, `ground`, `worn`, and `cutout` in `views/build.mjs`. A
creature in the country shows the one of its forty-eight views that looks at you. The
country's own solids are cut as the game runs and cost no download. Spend no more strips
at the title.

### Where the creature stands

- **One lamp, one screen.** High left lights the crown, the lintel and the
  creature beneath it. On a slope choose the nearest of the same five weaves
  in the same 4×4 Bayer order. A field sample is two game pixels square, and a
  creature is drawn at one: whole, 128 across, at one tile off, where it is spoken to. Ink and paper draw the edges, and the warm marks
  still mean what they meant on the flat.
- **A step is a cut too.** Sample the same solid from the new place. Follow the edges
  through a step and a quarter turn in both directions. A side can come into sight, but a
  hidden shelf must never show through its neighbour. No sliding planes and no painted
  distance: if it can be seen, it is there on the map.
- **Test the overlap.** Look at a creature over a wall, in a bed of growth, and
  through a gate. The feet disappear first. Leave its face clear. Look at Mola
  under the Crown Basin arch, and at the gate you are standing in.
- **One stillness.** With reduced motion the drawing rests, the stems and
  water hold, and a step or a turn by hand reaches its final cut at once.
  Returning to the same spot must give the same picture.

### Battle and encounter

- **Entities in space, not cards.** In battle both foe and lead companion stand
  as exterior-transparent, interior-opaque cutouts with no box borders, at fixed
  canonical size (`128` for the foe, `64` for the lead). Never resize a sprite
  for depth here: only the country has distance in it.
- **Same lens, same lamp, five weaves.** Battle architecture projects through
  a height lens of its own under the same high-left lamp and five Bayer weaves.
  Each distinctive's framing lives in depth: baffles and floor ripples (*Sonus*),
  drifting mist banks (*Somnus*), monolith terrace and plinth (*Gravitas*),
  sanctuary stelae and kept margin (*Silentium*), and front/rear watch-pylons
  with inward ticks (*Vigilia*). Foreground pieces cross only the base, never a
  face; Trust readiness inlays terracotta along the front plinth edge.
- **Glance and lean.** Both creatures turn through their strips in response to
  strikes, inspection, trust, speech, and swaps, settling back to their drawings
  afterward without changing any rule or save state.
- **Far to near.** Wild encounters part the field's Bayer layers from the centre
  outward around an arriving creature rising behind a lowering strata ridge; the
  numbers and log settle in after the creature stands clear. Reduced motion
  skips straight to the settled spatial frame.

### Routes, reading surfaces, and crossings

- **Routes on piers.** The Journal's map stands each place on a Bayer-woven pier
  through that same height lens, joined by bridged spans. It begins as one pier on
  empty paper. A place rises when you first set foot in it, and a span is laid
  when you walk it. The Rim's own way home is one of these: open once Mola wakes,
  drawn once it is walked. The page keeps this beside the save, never in it.
- **Seated reading surfaces, legibility first.** Opaque reading surfaces — the
  overworld top bar (with a slightly deeper, gently breathing seat beneath the
  lead sigil), toasts, dialogue boxes, the battle log, and the menu panel and
  party cards (with a deeper Bayer-woven lower edge on the lead companion) —
  rest on a cut lower edge while their text remains flat and still. Where depth
  and legibility compete on HUD elements, legibility wins. The words
  themselves ride on their own layer above the picture, rasterised at the
  resolution the screen actually shows: the picture keeps its 480×320 grain,
  the glyphs do not inherit it. They are the only copy anyone sees, so on a
  phone they are set larger, up to 1.4 times, to come out near 13px. A box grows
  upward from its foot before a word is lost. In a crossing the leaving frame's words
  dissolve with its picture, and the incoming words fade in on the same clock.
- **Layered crossings.** Moving across houses, regions, and shrines dissolves
  the outgoing frame from the far wall toward the near edge, never delaying a step or entering the
  save. Encounters part the field from the centre around the arriving creature
  behind a lowering stratum of the country just left.
- **Controls live in the game.** What a screen offers is drawn on the picture
  itself, as chips on a seated plate along its foot — the command strip — and
  every way of playing walks the same cursor over it: arrows and Enter, a
  controller, the touch deck, a finger on the glass. No game action is a page
  button. Full Screen and Controller are chips too, on the title and in the menu,
  and what the page has to say ("Saved.") is a small plate in the picture's
  corner, gone in three seconds unless something is wrong. A conversation's choices are
  drawn in its box, around the cursor the conversation already keeps. The
  menu's pages (party, bag, journal) cover the picture down to the strip, and
  their actions are taken on it: what this page can do, then the pages, then what
  the game does for itself. A page longer than the screen scrolls under Up and
  Down once the strip has no further row. The cursor belongs to
  its screen: leave, and it starts again where that screen begins, so no menu opens on
  a meal and no battle on Flee. A chip answers a click of the main button, and
  never a finger on its way to scroll. The seed is not an
  input: it is received, one quiet line among the endings screen's
  statistics, in the faintest ink the game has.
- **The country is inhabited.** She walks the way she faces, and backs away without
  turning round. Left and Right turn her a quarter, and a letter in the bar says which way
  that is. What she speaks to she looks at, and the horizon rises so that it stands clear of
  its words. The creatures keep their own time, dealt by the hash of their drawing: some
  bob, some sway, some hold still. Each looks along its own road until you come near, then
  turns to face you, hops once, and attends while you stand close. The ground's few marks
  are dealt by the same hash to each tile, so a place keeps its marks. All of it is the
  picture only — no step, save, or seed knows of it — and under reduced motion none of it
  moves.
- **Title to ending.** Every ending stands Mola Strata (turning on the strip
  already fetched at the title) and the Strata Roundel clear of card boxes on a
  projected sanctuary plinth above a calm Bayer tide, holding one curated still
  frame under reduced motion.

## Shapes

- Corners are nearly square: 1–3px radii on plates and controls. Circles
  (50%) are reserved for the avatar medallions; pills (999px) for the skip
  link, brand/nav links, and the "Coming later" badge (the theme toggle group
  is 2px; the swatches are square). Nothing else is rounded — roundness is a
  signal here, not a default.

## Motion & Breath

Motion here is tide, not bustle. The site and the game share one slow ebb and
flow so the world feels inhabited even while it waits for a hand.

- **Tide-paced breath.** The home dither's slow wave sets the rhythm (~600ms
  steps, ~53s dominant period). Inside Strata, water drifts in Bayer order, wild
  growth sways as a passing front, creatures breathe asynchronously at calm
  intervals, shrines and stone marks pulse softly, and battle plates breathe
  with the posture of their distinctive: ripples for *Sonus*, deep slow rest
  for *Somnus*, grounded stillness for *Gravitas*, wide held margin for
  *Silentium*, a quiet corner watch for *Vigilia*.
- **Crossing edges.** Stepping between maps or entering and leaving an encounter
  uses a brief 1-bit Bayer ordered dissolve so moving through the graph feels
  like passing through a threshold.
- **Restraint.** Few moving things, slow periods, nothing flashing, nothing
  competing with reading a choice. Motion stays flat and 1-bit: pixel-grid
  steps, ordered dithers, hairline accents, or compositor opacity only. Loops
  pause when off-screen or when the tab is hidden.
- **Reduced motion is stillness.** Under `prefers-reduced-motion: reduce`, every
  ambient breath, sway, bob, blink, turn, glide, dissolve, and CSS transition stops and holds
  one curated still frame.

## Audio

Sound belongs to the same world as paper, ink, and stone. *Sonus* and
*Silentium* are central to Strata, so the soundscape is architecture, not
decoration.

- **Accompaniment from the world's materials.** Build music and ambience from
  chimes, tide, breath, and hush — sparse, organic, acoustic-adjacent tones. No
  generic arcade chiptune, no hurried or relentless loops.
- **Silence as a composed element.** Quiet rests between phrases, rooms that
  fall still, and held breath before a choice are written intentionally.
  *Silentium* and *Somnus* are heard in what withdraws, never filled just to
  prove audio is on.
- **Tonal signatures for the five distinctives.**
  - *Sonus* — clear resonant chime, open harmonic ring.
  - *Somnus* — low, slow, warm pulse and lull.
  - *Gravitas* — deep earthen weight, stone resonance.
  - *Silentium* — hushed breath, damped harmonic, deliberate rest.
  - *Vigilia* — high crystalline interval, patient watch-tone.
- **Sound reinforces routes and choices.** Footsteps, crossing a portal edge,
  pausing at a stone mark, selecting a branch, landing a hard or soft blow on
  the matrix, and winning trust each carry restrained sonic cues unified with
  their visual feedback. Every sound obeys the Sound/Muted control cleanly.

How it is kept, in `game/web/strata-score.js`:

- **Five tones, one root.** Everything is in just intonation over D. The four chimes
  are four of the tones: Deep the root, Stone the fifth, Growth the third, Sky the
  ninth. The fifth tone, the sixth above, is Mola Strata's, and nothing plays it before
  she wakes.
- **The world is out of tune, and the player tunes it.** Each chime begins 34 to 58
  cents flat, no two alike, dull and beating against itself. The journey brings it
  partway back; only its keeper brings it true, and then it is struck flat once more and
  drawn up in one breath. A new journey opens with all four, flat, in order. The chord
  at the end is the same four.
- **Phrases follow the state.** One or two uneven notes and twenty to thirty-two seconds of
  rest at first; by four chimes, up to five even ones and nine to sixteen. A layer is
  heard by its own chime first.
- **Silentium has a part.** One phrase in four is held and not played, tide and all; one
  in two on the Quiet Rim, or when a creature of Silentium leads. The tide keeps the home
  page's clock and is fully out for about a quarter of its 53 seconds, and nothing begins
  then, nor while a choice is open.
- **The signatures.** *Sonus*, chime, a fifth rising. *Somnus*, a hum, a third falling.
  *Gravitas*, stone, a fourth falling. *Silentium*, breath and one stopped note, then the
  longest rest. *Vigilia*, glass, a second, very high. In battle the creature's is the
  only music, and its blows and Trust are in its voice.
- **Effects.** Wood, stone, breath, and chime, never a beep. An option is pointed at and
  chosen on the same tone; a road taken rings on. A hard blow has weight and rings; a
  soft one is wood through cloth. A footstep is under everything.
- **Five closes.** The chord with her humming in it; the bell, struck and struck again;
  the quiet, one note stopped by the hand; the loan, up and then out again; the quilt, a
  hum with its eyes shut.
- **Courtesy.** Silent until the player touches the game; faded, never cut; stopped when
  the page is out of sight. Reduced motion has fewer notes and longer rests, not none.
  The chip in the menu says which has the room: Sound, or Muted.

## Components

- **Header** — Mola Strata avatar, a 32px sprite centred in a round 38px
  frame, top-left, beside the italic serif wordmark "rastreus"; nav right:
  **Writings · Links · Bestiary · Game · About**. The current page takes a quiet terracotta
  underline (`aria-current="page"`); tapping it while scrolled returns quietly to
  the top. Up to 560px the
  links leave the header for a hairline-topped bar along the bottom edge, in reach of
  a thumb and always there; the hero still fills exactly what is left above it.
- **The way in** — "Strata" at title size; the premise in the game's own words (the
  Strata Roundel's, `roundel_call` in `dialogue.rs`, less the names of the chimes: if the
  game's line changes, so does this one); one solid ink link, "Play", to `game.html`, terracotta on
  hover and focus; and beside it, in faint sans, what the thing is. No other link on
  the site is a solid block.
- **The four chimes** — below the hero, one row for each layer whose keeper holds a
  chime: The Sky (Custos Pallasite), Grown Country (Radix Peat), Stone Country (Chorus
  Tufa), The Deep (Cetus Marl). Down the left runs one unbroken core sample, the 4×4
  Bayer matrix in 8px blocks at 2, 5, 8, and 13 of 16, denser with depth. It is
  decoration, still, and drawn in `--ink` through a CSS mask. Its widths (32, 96,
  160px) and the row heights (160, 192px) are multiples of the 32px tile, so it never
  breaks. Each keeper stands at 128px, a whole number of device pixels at 1x, 2x, and
  3x, blinks like the rest, and links to its Bestiary plate, where its name is; a keeper opened there is
  the next to swim through the tide above.
- **Hero dither plate** — the creatures' habitat, under the way in: a framed canvas of 4×4 Bayer ordered dithering in
  whole blocks (10–15px), ink on paper, with rare terracotta crest pixels where
  the wave peaks. Its phase tracks wall-clock time so the tide continues across
  visits; it animates at a calm ~600ms frame interval — a breathing
  tide with a ~53s dominant period — pauses off-screen and when the tab is
  hidden, offers a Pause/Play control, and renders one curated still frame
  under `prefers-reduced-motion`. It answers a touch: a tap spreads one ring through
  the blocks and is gone in 2.6s, pressing and holding gathers the tide into a quiet
  well before releasing a deeper embered crest, and a mouse leaves a faint wake; the
  tide's own pace never changes. And it is lived in: after 24 seconds of watching
  (or 14 if you visited a creature in the Bestiary during the current tab session,
  which arrives first and alternates with her), Mola Strata swims through from the
  right, one block a frame, scaled to fit whole with clear water above and below on
  every screen, and shuts her real eye once in passing or when tapped (leaving a
  ring with rare terracotta embers); then not again for three and a half minutes.
  Nothing announces her. Its colours are sampled from the theme
  tokens and redrawn on theme change.
- **The entity** — Mola Strata: a 64×64 1-bit sunfish-spirit (sail crest,
  chanterelle brow-horns, basalt keel), drawn on a 64-grid, `pixelated`
  rendering at every size. It is the avatar everywhere (header, favicon,
  manifest, social cards). Never redraw, rescale non-uniformly, or smooth it.
  On the pages, size it in px so each source pixel covers a whole number of
  device pixels at 2x: 32px in the header (1 each), 96px on the 404 (3 each;
  64px on 3x screens, also 3 each). Fit the frame around it, not it to the
  frame.
- **The Strata Roundel** — a 128-grid 1-bit composed emblem, preserved as a
  small framed plate in the footer with the caption "Strata Roundel". It is a
  featured artefact, not the logo; keep it small everywhere but the Bestiary.
- **Bestiary (page)** — a reference, not a wall (the owner's direction, 2026-12-22: "more like an
  informational Pokédex"). An index of all eighty, each a number (001–080), the piece
  at 64px or the nearest whole size in a hairline frame, and its name in the italic serif:
  eight across from 720px, so a row is a layer (eight of the game's, then the Back Step and the Spare Room), and
  four across a phone. The
  chosen one has a terracotta frame. A filter above it, held at the top while scrolling,
  finds by name or number. The art is sized by `round()` to `--art-step`, so every source
  pixel covers the same whole number of device pixels at any width.
- **The card** — one piece and what is known of it: the picture at the largest whole size
  its column holds, then number, name, description, and seven hairline-ruled facts: layer,
  temperament, distinctive, what it strikes hard, what strikes it hard, skill, base. The
  two about striking are read off the matrix, never written for a creature. Beside the
  index from 1000px, always there and held in view.
  Below that it is a drawer: a sheet from the foot of a phone, a panel from the right of
  anything wider, edged with one ink line, the page softly dimmed behind it (`closedby="any"`
  with a pointer fallback). It slides in and out over 200ms in the top layer only when motion is
  allowed. What a creature likes is not on it: in Strata, Inspect is how that is learned. Compact
  in the index is not diminished: the card gives the piece its size, a small corner expand glyph
  marks the picture as interactive (visible on hover, focus, and touch), and pressing the picture
  gives it the whole screen (the lightbox).
- **The Bestiary (in Strata)** — in Strata, the same index and cards as a page over the one
  screen, at any time: the game waits under it, unchanged, and the buttons below still work it.
  Four across on a phone, eight on a desk. Where the screen is wide enough a card
  sets its picture beside its facts. A small square after a number says how the player stands with a creature:
  hollow in ink for seen, solid terracotta for befriended. The card says it in words, in
  terracotta only when befriended. Over a battle or a conversation it opens at the card of
  the creature there. All eighty can be read from the start, as they can on the Bestiary
  page. The last sixteen are not in the game: their cards say "Only in the Bestiary", and the counts stay out of 64.
  A creature in the party or Sanctuary gains an eighth row, "Yours", showing its level, current stats with gains above base, and lessons taken.
- **Strata HUD & World** — one quiet 1-bit language across the game's
  canvas, party cards, battle stage, Journal, and Bestiary. The bar along the top
  of the picture holds the way she faces, the place, nearby active portal edge (showing where a
  step leads), hairline HP and SP bars, four chime stones (hollow when silent,
  solid terracotta when awakened), and the lead companion's 7×7 sigil. Battles frame the encountered entity in its distinctive's
  atmosphere and sigil, with hairline Trust and HP bars and a 1-bit chevron for
  hard or soft matchups rather than prose. Dialogue cards show the speaker's
  sigil and a 1-bit glyph in place of wordy prompts. Party cards pair sprites
  with distinctive sigils, hairline HP and Bond bars, and five lesson pips. The
  Journal draws the places you have been, of the world's twelve, as a 1-bit graph
  matching the real portals, marking the current node in terracotta and awakened
  chime layers with solid pips, plus the day and hour once ashore. Nothing on it
  hints at the rest; chime stones, The Roundel, and Paths appear only once the
  Roundel has been met.
- **The chart** — the five distinctives in five rows and five columns, one step from the
  Bestiary's index or from a card's own distinctive, which it then marks in terracotta. It
  is a table with its numbers in it. A cell struck hard is solid ink and every other cell is
  paper, so the pattern reads before the numbers do, in either theme and without colour.
  Under it each distinctive has its Latin name, plain English, one line, and why it
  overcomes the two it does.
- **Creatures** — `creature-*.svg`, seventy-eight 128-grid 1-bit pieces. Six cross an
  animal with something from the ground, as Mola Strata does: Nautilus Cairn,
  Lophius Geode, Hippocampus Fern, Saturnia Shale, Corvus Flint, Strix Burl. Eight
  are stranger, crossing an idea with a stone: Nodus Gneiss (a knot), Lacuna Chert
  (an absence), Rota Pyrite (wheels), Arcus Karst (a country that walks), Medusa
  Obsidian (a night), Persona Mica (a mask), Chorus Tufa (one voice), Hydra Halite
  (a crystal). Eight come from deep water and deep earth, slow and patient: Talpa
  Anthracite (a mole), Cetus Marl (a whale), Stilla Calcite (a drop), Oniscus Basalt
  (a sea louse), Catena Opal (a chain), Sopor Granite (a sleep), Polypus Agate (an
  octopus), Fumus Barite (a smoke). Eight come from the sky and the void, circling and
  watching: Ala Selenite (a wing), Cometes Rime (a comet), Ovum Regolith (an egg),
  Eclipsis Tektite (an eclipse), Anulus Chondrite (a ring), Grus Iolite (a crane),
  Satelles Kamacite (a satellite), Custos Pallasite (a keeper). Eight are grown, not
  born, fruiting and spreading: Agaricus Jasper (a mushroom), Filix Malachite (a fern),
  Radix Peat (a root), Drosera Amber (a sundew), Physarum Ochre (a slime mould),
  Lycoperdon Chalk (a puffball), Clathrus Cinnabar (a cage fungus), Arum Onyx (an arum).
  Eight are shapes first, pure structure with intent: Trigon Beryl (a triangle), Furca
  Rutile (a fork), Plica Talc (a fold), Tessera Slate (a tile), Stella Galena (a star),
  Vortex Bismuth (a whirl), Libra Zircon (a balance), Umbra Graphite (a shadow). Eight
  are mythic, archetypes and never a named figure, each at some threshold: Portitor
  Lignite (a ferryman), Textrix Chrysotile (a weaver), Limen Travertine (a gate), Vigil
  Dolerite (a watcher), Excubitor Porphyry (a guardian), Cervus Fulgurite (a guide),
  Baiulus Dunite (a bearer), Claviger Hematite (a keeper of keys). Eight are
  alien, nothing earthly in the anatomy: Tripus Taenite (three legs), Instar Olivine
  (four ages), Scissio Breccia (a splitting), Vesica Borax (a gasbag), Auris Troilite (an
  ear), Lingua Suevite (a tongue), Reticulum Perovskite (a net), Nidus Lonsdaleite (a
  nest). With Mola Strata and the Roundel those make sixty-four, the cast of the game. The
  last sixteen are strays, only in the Bestiary. Eight are on the Back Step (the
  owner's direction, 2026-12-22: "unique and distinct and whimsical"). Each crosses an animal
  with something from around the house, and each is one joke: Giraffa Septaria (a giraffe
  bent to fit its picture), Canis Vermiculite (a dachshund and a concertina), Bufo Hiddenite
  (a toad with somebody in), Erinaceus Ozokerite (a hedgehog and birthday candles), Cuculus
  Quartz (a clock running late), Pagurus Kaolin (a hermit crab in a teapot), Milvus Aerinite
  (a kite that is a kite), Felis Bitumen (a cat poured down the stairs). Eight have been let
  in, to the layer beside it, the Spare Room, on the same terms: Helix Coquina (a snail and a
  tape measure), Spheniscus Cryolite (a penguin and a refrigerator), Equus Wollastonite (a
  zebra and a ball of wool), Crocodilus Phonolite (a crocodile and a grand piano), Lepus
  Mirabilite (a rabbit with a magician in its hat), Cygnus Steatite (a swan and a bathtub),
  Anguis Electrum (a snake and an extension lead), Bradypus Pumice (a sloth on the washing line).
  All are named the same way: the being, then the material. Pure black on white, 2px
  outlines, Bayer and checker shading, solid black masses, a telling eye, no text. They
  invert via `--plate-filter` like the rest.
  Measure a new piece against every other before it goes in: never within 2 points of
  ink coverage, 0.1 of aspect, and 0.1 of mirror symmetry all at once. Ink is a share of the
  whole square; aspect is width over height of what is drawn; symmetry is ink on ink over all
  ink when that box is mirrored. `game/tests/art.test.js` measures all eighty. Then look:
  a piece that passes and still reads as another's sibling is redrawn.
  One accepted exception (the owner, 2026-12-21): Nautilus Cairn and Corvus Flint sit
  within all three of each other and stay; the measures are a guardrail, the pieces unmistakable.
- **Lightbox** — a full-viewport native `<dialog closedby="any">` on the soft ground:
  a top header bar with the piece's index (`018 / 80`), its name as an `<h1>`, and an
  unmistakable framed `Close ×` button (`command="close"`, initial focus for single
  pieces); the whole-pixel piece centred in the stage; and a bottom bar with previous
  and next in the corners and zoom (`−`, scale readout, `+`) and specimen note (`i`)
  between them in the same logical DOM order at every width. It opens from the card's
  picture with no blank flash. The note drawer reveals each piece's index, ink coverage,
  and description. `1×` is the largest whole-pixel size that fits; it zooms to 6×, and the
  scale readout itself steps between whole piece, `1/8×`, and `1/64×`. Click the piece for
  detail, drag or scroll to pan; exit via the Close button, Esc, clicking the empty stage
  margin around the piece, browser Back, or pulling down on touch. A finger works the
  dissolve itself: a sideways drag brings the neighbour in under it and can be taken back;
  pulling down dissolves the piece to paper and closes; two fingers zoom (one pinch stops
  at whole-piece scale). Entry and exit animate in the top layer over 160ms via
  `@starting-style`, `overlay`, and `transition-behavior: allow-discrete` (with a
  `data-closing` exit fallback where unsupported) only when motion is allowed. An open
  piece has an address (`gallery.html#nautilus-cairn`), and closing returns focus and
  scroll position to where you left off.
- **The board** — eighty pieces are ten rows of eight. Zooming out past `1×`
  steps back to the whole set as one plate, `1/8×`, with a terracotta frame on the
  piece you came from; moving over or scrubbing across it says each name, choosing
  one brings it forward.
  The glyph beside the page title (sixteen dots on a 7×7 grid) opens it directly.
  A cell is always the piece at 1, ½, or ¼ of its pixels, never in between.
- **The kin** — one step further back, `1/64×`, the set becomes Mola Strata. She is
  64 pixels square and the game's cast is sixty-four pieces, so every pixel of her is one of
  them (the strays stay on the board: XOR needs a power of two): white on black where she
  is ink, black on white where she is paper. The piece
  at column x, row y is number x XOR y, so each appears once in every row and once in
  every column. Selecting or scrubbing any piece lights up all sixty-four of its
  `x ⊕ y` positions in terracotta on Mola Strata and shows a crisp 1-bit specimen
  loupe in the corner to open it directly. It is a view, not one more piece;
  nothing on the page announces it. Keys: `+` `-` `0` `i` `b`, `Home`, `End`, and
  the arrows.
  One piece dissolves into the next in Bayer order, in 4-pixel blocks, over 320ms,
  from the side it is coming from; every frame of it is still 1-bit. Under reduced
  motion it is simply there.
- **The blink** — whatever has eyes here can blink: the Bestiary pieces, Mola Strata in
  the header and on the 404, Moose and Norm on the Links page. One at a time, every few
  seconds, for 230ms, and only on screen; linger on a piece and it notices you. The lid
  is two flat frames drawn over the art on the art's own pixels, never in the file.
  The two sleepers, Talpa and Sopor, stay asleep. Off under reduced motion.
- **Link marks** — four 64×64 square marks (`mark-x`, `mark-github`,
  `mark-moose`, `mark-norm`; `.svg` master plus `-256.png` / `-512.png`
  exports) drawn in the entity's bold 1-bit Bayer-dithered pixel language,
  used on the live outbound rows of `links.html` (Jpad's "Coming later" row
  carries no mark). Each sits as a 64px `pixelated` sprite (exact 1× / 2× / 3×
  device pixels) centred in a 72px square plate (`border-radius: 2px`, hairline
  frame). `mark-x`, `mark-github`, and `mark-moose` are pure black on white
  and invert via `--plate-filter` in dark mode; `mark-norm` keeps one single
  terracotta (`#7a3b1e`) accent pixel fill on its antenna orb and inverts via
  `--plate-filter-norm` (`invert(1) hue-rotate(180deg) brightness(0.94)`) so
  the ink becomes paper, the ground becomes black, and the orb stays warm in
  dark mode.
- **Controller settings** — in Strata, behind the Controller chip. They are a page over the
  picture until closed: the connection in a sentence, four layouts as ink-filled choices,
  the controller's drawing, and a hairline-ruled list of the sixteen actions. The drawings
  (`game/web/pad-dualsense.svg`, `pad-xbox.svg`, `pad-switch-pro.svg`) are 160×120, pure
  black on white, Bayer-shaded, and original: true to each controller's arrangement, with
  no logo or wordmark; the maker's own button is left blank. They invert via `--plate-filter`
  and sit at whole device pixels (`--pad-step`). Each mapped button carries its action's
  number from the list in terracotta pixel numerals; the chosen action's button, and any
  button held down, takes a ring. The numbers are drawn over the art, never in the file.
- **On-screen buttons** — in Strata, a D-pad, A and B, Select and Start, laid out as on a
  handheld and drawn as the pad drawings are: pixel outlines, a checkered shade at the
  lower right, pixel letters, three CSS pixels to one drawn pixel, in `--ink` on `--bg`.
  A and B are round in pixels only; nothing here uses a border radius to be a circle. A
  pressed button turns to solid ink, at once and in place. They show on touch devices, and
  elsewhere only when turned on under Controller. Screen and buttons are one device: one
  body on `--bg-soft`, edged in one ink line, three along the foot, with the picture let
  into it. Upright the buttons come directly under the picture, Select and Start centred
  at the foot; sideways the D-pad is at the left, the rest at the right, and the picture
  between them. The body is no larger than they need, and fits the viewport whole. They
  never lie over the picture, and never drift from it.
- **Full screen** — the sideways layout with the whole screen to itself: the picture as
  large as it fits, letterboxed in `--bg`. The chip that leaves says Small Screen. Where a whole
  number of screen pixels per game pixel comes close to filling the space, as on a TV, it
  takes that size. With the buttons on, the body is the whole screen. An iPhone cannot give a page the screen, so the game takes the viewport
  instead (theatre mode), upright or sideways.
- **Lists** — hairline-divided rows; the name in serif, external links closed
  by a text ⇗ (U+21D7). No bullets, no cards, no stock thumbnails — only the
  site's own framed link marks on `links.html`.
- **In-text external link** — the owner's words, underlined in the faint ink
  and closed by the same ⇗, generated in CSS so the sentence stays verbatim in
  the markup. Both turn terracotta on hover and focus.
- **Footer** — a slim closing band, in order: Roundel plate + caption (linked to
  `gallery.html#strata-roundel`) and the
  owner's name/© line; the Licensing accordion (MIT code, CC BY 4.0
  content); the theme toggle. Licensing and Theme are matching hairline-ruled
  rows: small tracked label left, control right. The accordion is a native
  `<details>` with a smooth intrinsic-height disclosure where motion is allowed;
  the whole row is its button, closed by a framed 7×7 pixel plus
  that becomes a minus when open. Nothing else goes in the footer. It stands in
  the column of the page it closes: the wide stage (`.wrap-wide`) on home,
  under the four chimes, on the Bestiary, and on the game; the reading column (`.wrap`) everywhere else. Contents,
  order, and closed height are the same on every page — only the wrapper differs.
  This is deliberate: at 1440 a narrow footer on home lines up with nothing
  above it. Don't unify the widths, and don't split the difference (a wide
  hairline over narrow content, or a narrow footer set flush left).
- **Theme toggle** — a hairline-framed radiogroup of three 14×14 dither
  swatches (7×7 SVG, crisp edges): sparse stipple for Light, half
  checkerboard for Auto, solid for Dark. Keyboard-complete (arrows, Home,
  End, roving tabindex).
- **OG card** (`og-image.png`, 1200×630) — game first, and centred. "Strata" large in
  Cormorant on calm paper, "rastreus.com" beneath it in the wordmark's italic, set to the
  same 528px width, and no other words. Behind them, a cross-section: the four chimes'
  layers, Sky to Deep, in 15px blocks at the home core sample's densities (2, 5, 8, and 13
  of 16), bleeding off every edge and thinning to paper toward the centre line, the deeper
  reaching further in. Mola Strata sleeps below the words in a round medallion set into the
  Deep, 5px to the pixel, her eye shut with the blink's own lid. One terracotta bar lies in
  each layer at the right edge, longer with depth: the chimes. Both words and the whole
  medallion stay inside the centre 630×630, which is what square-cropping platforms keep;
  only the layers and chimes run past it. The block size divides the card and that square
  alike, so neither cuts a block. Drawn by `og-image.mjs`, which writes the SVG master and
  the PNG; change the script, never its output. Judge it at 240px and 120px wide, as the
  centre square, and at 2:1, as well as full size: both words must read and she must be
  recognisable. The art changes only on the owner's direction.
- **404** — the same chrome, the entity (a 96px sprite, 64px on 3x screens,
  in a round 96–120px frame), a large serif "404", one line
  ("Nothing here."), one link home.

## Do's and Don'ts

- Do keep copy at the owner's volume: a line, not a paragraph. When in doubt,
  delete — too much text is the failure mode of this design. On the played game
  surface, let sigils, bars, edges, stillness, and sound carry what words used
  to explain.
- Do sample every colour from the tokens, in both themes, and check the dark
  theme as a first-class citizen, not an afterthought.
- Do keep motion slow, tide-paced, and respectful of motion preferences; calm
  and silence are features. Where motion is allowed, pages and chosen themes
  dissolve in over 320ms, in Bayer order, in whole 8px blocks (a theme change
  that comes from the OS keeps the plain 180ms transition), and crossings inside
  Strata dissolve briefly the same way.
- Don't fill silence or idle moments with noise, chatter, or busy loops; don't
  introduce arcade chiptune or frantic animations.
- Don't add shadows, gradients, blur, or glow — flat is the aesthetic.
- Don't add emoji, icon fonts, or stock imagery. The only imagery is the
  site's own 1-bit art and the dither.
- Don't introduce new colours, typefaces, or rounded shapes; don't speed the
  dither up; don't make the Roundel prominent outside the Bestiary; don't let the footer
  grow back into a second page.
- Don't put the owner's statement back on the home page or in card text; it lives on
  About. A shared link presents the site as
  the home of Strata.
- Don't reword the owner's texts (the About statement, stanza, and bio
  lines) — they are content, not styling.
