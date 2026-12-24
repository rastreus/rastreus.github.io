# rastreus.com

The home of *Strata*, a 1-bit RPG played in the browser, and Russell Dillin's personal site.

Live: https://rastreus.com/

Six static HTML pages and a 404. Minimal text, no build step, no framework, no tracking, no cookies.

- **Home** (`index.html`) — the way into *Strata*: title, premise, and Play above the Bayer ordered dither canvas, then the four chimes and their keepers
- **Writings** (`writing.html`) — occasional posts (none published yet)
- **Links** (`links.html`) — profiles (X, GitHub) and projects (Moosewear, Norman World, Jpad)
- **Bestiary** (`gallery.html`) — the 80 1-bit pixel pieces as a numbered index with a filter, a card for each, and a zoomable full-screen viewer
- **Game** (`game.html`) — *Strata*, a 1-bit Rust/WASM RPG starring 64 of the Bestiary's 80 creatures
- **About** (`about.html`) — Russell's statement, the "rastreus" stanza and a brief plain biography
- **Not found** (`404.html`) — served by GitHub Pages at any missing path

This README is the maintainer guide. A human or an agent (Moose, Norm, Bal, or anyone else) should be able to maintain the site from this file; `DESIGN.md` is the design authority and `AGENTS.md` the brief for coding agents.

## Repo structure

```
.
├── index.html          # Home — the way into Strata
├── writing.html        # Writings — occasional posts
├── links.html          # Links — profiles and projects
├── gallery.html        # Bestiary — the 1-bit pixel pieces
├── game.html           # Game — Strata 1-bit Rust/WASM RPG
├── game/               # Rust workspace (strata-core, strata-wasm, strata-cli) + static web bundle
│   └── web/            # Compiled strata.wasm, strata-wasm.js, strata-app.js,
│                       # strata-score.js (what is heard, as notes), strata-audio.js (what plays it),
│                       # strata-lens.js (where the traveller stands, faces, and what that puts where),
│                       # strata-country.js (draws the country through that lens),
│                       # strata-pad.js (controller mapping), strata-pad-panel.js (its settings), pad-*.svg,
│                       # strata-touch.js (the on-screen buttons, read as a controller),
│                       # strata-dex.js (the game's Bestiary), strata-views.js (the creatures that turn),
│                       # views/ (their strips, written by views.mjs)
├── about.html          # About — statement, stanza, and concise bio
├── 404.html            # Not found — root-absolute paths throughout
├── styles.css          # Shared design tokens, light/auto/dark theme, layout, header, footer
├── theme.js            # Shared footer year and Light/Auto/Dark radiogroup controller; fetches webmcp.js if wanted
├── webmcp.js           # Tools for AI agents (WebMCP): two on every page, more on the Bestiary and the game
├── blink.js            # The creatures blink: eye positions and the lids drawn over them
├── dither.js           # Home hero Bayer ordered dither canvas loop
├── pieces.mjs          # Writes the pieces' data and lists from Strata's species table: `node pieces.mjs`
├── pieces.js           # The eighty pieces as data (written by pieces.mjs; read by the pages and the agent tools)
├── views.mjs           # Cuts the strips: `node views.mjs`
├── views/              # Solids by layer, shared shapes and the reader for the drawings
├── dex.js              # The reference: index, filter, and card, for the Bestiary page and the game
├── gallery.js          # Bestiary: the panel, and the lightbox (whole-pixel zoom, pan, swipe, notes, the board and kin)
├── creature-*.svg      # Seventy-eight Bestiary creatures (128x128 1-bit SVG masters)
├── avatar.svg          # Mola Strata entity avatar (64x64 1-bit SVG, favicon)
├── avatar-256.png      # Mola Strata PNG (256x256, header / touch icon / favicon fallback)
├── avatar-512.png      # Mola Strata PNG (512x512, favicon fallback)
├── avatar-1024.png     # Mola Strata PNG (1024x1024, JSON-LD Person image)
├── og-image.mjs        # Draws the link-preview card: `node og-image.mjs` writes the two files below
├── og-image.svg        # Designed link-preview card master (1200x630 SVG)
├── og-image.png        # Designed link-preview card (1200x630, og:image / twitter:image)
├── roundel.svg         # Preserved Strata Roundel emblem (128x128 1-bit SVG)
├── roundel-256.png     # Preserved Strata Roundel PNG (256x256, footer feature)
├── roundel-512.png     # Preserved Strata Roundel PNG (512x512)
├── roundel-1024.png    # Preserved Strata Roundel PNG (1024x1024)
├── README.md           # This file
├── DESIGN.md           # Design authority — tokens, rationale, do's and don'ts
├── AGENTS.md           # Cold-start brief for coding agents
├── LICENSE             # MIT — for the code (see Licensing)
├── LICENSE-CONTENT.md  # CC BY 4.0 — for written content (see Licensing)
├── llms.txt            # Index of the site for LLMs / agents (llmstxt.org format)
├── llms-full.txt       # Full site text in plain markdown
├── site.webmanifest    # Web app manifest (name, icons, colours)
├── sitemap.xml         # XML sitemap for search engines
├── robots.txt          # Crawler rules — all crawlers and AI agents welcome
└── humans.txt          # Colophon
```

Every page carries:

- The identical inline theme bootstrap right after `<meta name="color-scheme">` in `<head>` (FOUC prevention)
- `<link rel="stylesheet" href="styles.css" />` (root-absolute in `404.html`) and `<script src="theme.js" defer></script>`, `<script src="blink.js" defer></script>`
- Identical `<header class="site-header">` with `aria-current="page"` on the active link (or the brand link on `index.html`)
- Identical `<footer>` with the Strata Roundel specimen plate, the Licensing accordion (native `<details>`), and the three-way Light / Auto / Dark theme radiogroup
- Per-page `<title>`, `<meta name="description">`, canonical URL, Open Graph / Twitter metadata (sharing `og-image.png`), and JSON-LD

Type: Cormorant Garamond (serif) + Manrope (sans), loaded from Google Fonts — the only external request.

## Run / preview locally

No build, no dependencies, no install.

```bash
# Option 1 — just open it
open index.html          # macOS
xdg-open index.html      # Linux

# Option 2 — local server (closer to production)
python3 -m http.server 8000
# then visit http://localhost:8000
```

Note: theme persistence across page navigation is best verified over `http://localhost:8000` (some browsers isolate `localStorage` across `file://` URLs).

## Make a change

### Add a link or project

1. In `links.html`, copy an `<li>` inside the Profiles or Projects `<ul class="links">` and edit it:

```html
<li>
  <a href="https://example.com" target="_blank" rel="noopener noreferrer">
    <span class="name">Name</span>
    <span class="desc">Short description</span>
    <span class="arr" aria-hidden="true">⇗</span>
  </a>
</li>
```

2. Add the same entry to `llms.txt` and `llms-full.txt`.

### Publish Jpad (or another placeholder project)

A project without a URL is a placeholder:

```html
<div class="row is-soon">
  <span class="name">Jpad</span>
  <span class="soon">Coming later</span>
</div>
```

Replace `<div class="row is-soon">` with an `<a>` row (pattern above), remove the pill, and update `llms.txt` / `llms-full.txt`. If the project gets its own page, also add it to `sitemap.xml`.

### Add a writing post

1. Create the post as its own static page (e.g. `writing/<slug>.html`) using the same `<head>` bootstrap, `styles.css`, header/footer chrome, and `theme.js`.
2. Link it from `writing.html`.
3. Add it to `sitemap.xml` (canonical `https://rastreus.com/…` URL), `llms.txt`, and `llms-full.txt`.
4. Written posts are content, not code — they fall under CC BY 4.0 (below).

### Add a Bestiary piece

1. Add the art as a square 1-bit SVG, 64 or 128 pixels to a side: pure black on white, `shape-rendering="crispEdges"`, no text.
2. Add its row at the end of `GALLERY_ONLY` in `game/crates/strata-core/src/species.rs`: the slug is its address, `description` is the Bestiary's text, and `field_note` is the short form for `llms.txt`. Then run `node pieces.mjs`. The compiled game does not change.
3. If it has open eyes, add their boxes to `EYES` in `blink.js`, or it will never blink.
4. Run `node --test game/tests/*.test.js`. `art.test.js` measures it against every other piece; if it is too close to one, redraw it.

The set is eighty: the game's cast of sixty-four (`ALL_SPECIES`), then sixteen the game has not met (`GALLERY_ONLY`). The tests, the tool in `webmcp.js`, and the words on the pages count on that number, and the board on whole rows of eight. The kin is made of the first sixty-four and stays so. Moving a piece into the cast changes the game: its maps, its tests, and the seeded walkthrough.

### Change what is said of a piece

`species.rs` is the only place a piece is described. Edit its row, then run `node pieces.mjs`, which writes `pieces.js`, the index in `gallery.html`, and the lists in `llms.txt` and `llms-full.txt`, and `sh game/build-wasm.sh`. `game/tests/pieces.test.js` fails if any of them, or the compiled game, is behind.

`game/tests/gallery.test.js`, `bestiary.test.js`, `strata-hud.test.js`, and `sound.test.js` work the pages in headless Chrome, with no packages. They are skipped where Chrome is missing; set `CHROME` to its path if it is somewhere unusual.

### Change the home page

- The premise is the Strata Roundel's own line from `game/crates/strata-core/src/dialogue.rs` (`roundel_call`), less the names of the four chimes, which the rows below give. If the game's line changes, change it in `index.html` and `llms-full.txt` too.
- Each row of the four chimes is one `<li>` in `<ul class="layer-list">`: the layer's name and its keeper's picture, linked to the keeper's Bestiary address. The keeper's name is the picture's `alt`. Mirror changes in `llms.txt` and `llms-full.txt`.

### Change what happens in Strata

The game's decisions are data: `game/crates/strata-core/assets/graph/*.graph`, one file per region plus `creatures.graph` and `endings.graph`. The engine that reads them is `game/crates/strata-core/src/graph/`.

1. Edit a `.graph` file. Each hub is a floor mark, extra answers on an existing conversation, or a creature's Speak conversation.
2. From `game/`, run `cargo test`. It proves every node, answer, and ending is reachable, that no state is a dead end, and that the seed-42 walkthrough takes 1126 turns.
3. Look at the result: `cargo run -p strata-cli -- --census` counts the graph, `--graph` prints it for Graphviz, `--matrix 42 7 1234` plays every profile on each seed (add `--heed` for a player who swaps leads, rests, and trains), and `--world --seed N` lists what a seed decided.
4. Rebuild the browser copy with `sh build-wasm.sh` and commit `game/web/strata.wasm` with the change.

Outdoor roads live in `game/crates/strata-core/assets/maps/*.map`. Check the landing tile on the other side of every crossing. When coordinates become incompatible with published saves, increment `MAP_REVISION` in `graph/seed.rs`. Older outdoor saves resume at that map’s spawn and replant marks from the seed. Decisions stay with their hubs.

Anything random about a run must come from `mix(seed, name)` in `graph/seed.rs`, never from the game's own dice, or old seeds stop meaning the same world.

### Change what a controller does

- `game/web/strata-pad.js` holds all of it: button names and default buttons for each family, how an `id` is recognised, the stick's deadzone, and what each action means on each screen. It never touches the page. Run `node --test game/tests/*.test.js` after any change (Node only, nothing to install).
- `game/web/strata-pad-panel.js` is the Controller settings. If a drawing (`game/web/pad-*.svg`, 160×120) changes, its button positions in `SPOTS` must follow.
- Choices are kept in `localStorage["strata-pad-v1"]`, one map per family. Button names and defaults are also listed in `llms-full.txt`.
- The tests and a virtual pad cannot vouch for real hardware. Check by hand: connect each controller, open Controller, press every button, and see the right one ring on the drawing; then unplug it mid-step and carry on with the keyboard.

### Change the on-screen buttons

- `game/web/strata-touch.js` turns fingers into a Gamepad-shaped object, and `strata-pad.js` reads that like any other controller. A button's meaning on each screen is therefore decided once, in `commandFor`. Never dispatch a game command from the buttons directly. Run `node --test game/tests/*.test.js` after any change.
- The buttons are drawn inline in `game.html` (`#strata-deck`), three CSS pixels to one drawn pixel. Each has a face, a line, and a mark, and a pressed one swaps ink for paper.
- They show where the main pointer is a finger. Touch controls, under Controller, turns them on or off anywhere, and is kept in `localStorage["strata-pad-v1"]`.
- `styles.css` puts the screen and its buttons in one body (`.has-deck`), in two layouts: upright, with the buttons right under the picture, and sideways, with the picture between them. Check both, on a real phone if you can.

### Change a creature that turns

- Each entry in `MODELS` in `views.mjs` is one solid. Its parts live in `views/` by layer. Run `node views.mjs mola-strata` to cut one, pass several IDs to cut a batch, or omit the IDs to cut all of them.
- A solid can use distances to its parts (`shapes.mjs`) or horizontal sections (`sections.mjs`). For sections, the SVG fixes the outline. The profile supplies the depth, half thickness, rear paint, front marks and relief. Return several sections where parts cross, as in Rota. Both methods use the same lamp, pens and five tones. Prefer distances for anything with a body, a coil, or a cage: sections stretch the front round the sides, and serrate in profile. `drawn` in `build.mjs` lets such a solid be written in the drawing's own pixels; `worn` lays the drawn eyes on it, and `cutout` cuts a ragged thing such as a flame from the drawing as a sheet to bend.
- Take positions from the drawing. The first cut dissolves out of it. Check the printed overlap and look at the interior marks, holes and back. A perfect outline can still hide a missing eye.
- All eighty pieces in `pieces.js` have strips. Both dictionaries use `dex.js` to mount the same viewer from `game/web/strata-views.js`. The two curved arrows turn a piece by an eighth. The Bestiary page's picture opens the lightbox and the game's picture also accepts a tap on either half. With reduced motion only a manual step changes the view.
- `game/tests/depth.test.js` fails if a strip is over its allowance, jumps, leaves its drawing in another outline, turns to a beat of its own, or is not what its model gives. Then watch it turn: "Faux depth" in `DESIGN.md` says what to look for.

### Change the Bestiary

- `game/web/strata-dex.js` puts the Bestiary's index and cards (`dex.js`, `pieces.js`) in a page over the game's screen, inside the frame. Change either of those and both places follow.
- Its chart, and what each card says of who strikes whom, come from the matrix in `game/crates/strata-core/src/distinctive.rs`, by way of `node pieces.mjs`. Change it there and nowhere else.
- It only reads the game's view. Opening, looking, and closing must never send a game command: `game/tests/bestiary.test.js` compares the whole save before and after, over every scene.
- The engine still has a Bestiary page of its own in the menu, since old traces step through it. The page shows it as the count and a button to it.

### Change what is heard

- `game/web/strata-score.js` is the score: the chimes and how flat each begins, the signatures of the five distinctives, the accompaniment's phrases, and the notes for every effect. It takes the game's view and gives back notes, and never touches the page. `game/tests/audio.test.js` reads it in Node.
- `game/web/strata-audio.js` is the instrument, seven voices and a tide made of sines and noise, and the rules for when it may be heard. `game/tests/sound.test.js` works it in headless Chrome, and measures some of it from an `OfflineAudioContext`.
- The effects are read off the view before and after a command (`cues`), so the engine needs no change for a new one. Who strikes whom hard comes from `pieces.js`. Never write a match-up here.
- The AudioContext is made only inside a real touch, click, or key, and stopped when the page is hidden or the sound is hushed. The hush is `localStorage["strata-muted"]`; it is never part of a save.
- The tests describe an iPhone; they cannot be one. Check on a real one: the first tap with the silent switch off and then on, a call or Siri in the middle, locking and unlocking, headphones in and out, and music already playing in another app. Then listen, on its speaker and on headphones.

### Full screen

- Full Screen, on the title and in the game's menu, puts `.is-theatre` on the cabinet, which fills the viewport, and then asks for the screen with the Fullscreen API. If that is missing (iPhone Safari) or refused, theatre mode simply stays.
- Once full screen, it asks to lock the phone to landscape. Android's browsers allow it; the others refuse, silently.
- To play on a TV, mirror the phone (AirPlay Screen Mirroring, or Cast on Android) and turn it sideways. With a controller connected, set Touch controls to Off and the picture has the room.

### Change the agent tools

- `webmcp.js` registers tools with `document.modelContext` (WebMCP, a draft that Chrome has behind `chrome://flags/#enable-webmcp-testing`). `theme.js` makes the one check and fetches the file only where the API exists, so other browsers pay for nothing else.
- Keep them few: eight at most in all, and only what belongs to the page. A tool never throws. It returns a line beginning `Error:` that tells the agent what to do.
- The game tools take their choices from `choices()` in `game/web/strata-app.js`, the same list the buttons are drawn from. Add a new action there and both have it. Never dispatch a game command from a tool.
- If a page is added, moved, or renamed, change `PAGES` in `webmcp.js`.
- Run `node --test game/tests/*.test.js`. Then, in Chrome with the flag on, run `replayByTools` from `game/tests/browser.js`: it plays a whole journey by the tools alone.
- Describe any change in `llms.txt` and `llms-full.txt` in the same commit.

### Update shared design or chrome

- Colors, type, spacing, and layout live in `styles.css` (`--*-light` / `--*-dark` tokens, assigned to the working tokens by `prefers-color-scheme` and the page's `color-scheme` meta). `dither.js` samples those tokens directly via `rastreus:themechange`.
- In `styles.css`, transitions live in the Motion section and touch sizes in the final Touch targets section (it must stay last to win the cascade).
- If you edit the header, footer, or inline theme bootstrap, mirror the change across all six HTML pages and `404.html` so chrome stays identical. The one intended difference is the footer's wrapper: `.wrap-wide` on the home page, the Bestiary, and the game, `.wrap` elsewhere (see `DESIGN.md`).
- Keep it minimal: very little text, quiet and confident. No new external scripts, trackers, or dependencies without a deliberate decision by Russell.

## Checklist before committing

- [ ] All six pages and the 404 checked in light, dark, and auto mode at desktop and narrow mobile widths (390px and 320px)
- [ ] Theme persists when navigating between `index.html`, `links.html`, `gallery.html`, `about.html`, and `writing.html`
- [ ] Bestiary: the filter finds by name and number, a piece opens in the panel (a sheet on a phone), and Back closes the sheet
- [ ] Bestiary lightbox opens from the panel's picture, zooms, pans, steps back to the board, and closes cleanly by every route, returning focus and scroll position
- [ ] Strata: silent until the first touch; Sound/Muted hushes it at once and is remembered after a reload
- [ ] Strata: the Bestiary opens from the menu, B, and a controller, and closes to the same turn, upright and sideways
- [ ] Home canvas animation runs, pauses via `Pause`/`Play` and off-screen/hidden, and renders a static frame under `prefers-reduced-motion: reduce`
- [ ] `llms.txt`, `llms-full.txt`, and `sitemap.xml` match visible pages and links
- [ ] JSON-LD in `<head>` still matches visible content
- [ ] External links use `target="_blank" rel="noopener noreferrer"` and text U+21D7 arrow (`⇗`)

## For agents

Read in this order: `AGENTS.md` → `DESIGN.md` → this README → the guide comment at the top of `index.html` → `llms.txt`.

House rules: preserve semantic landmarks (`header`/`nav`/`main`/`section`/`footer`), `aria-current="page"`, and aria labels; keep the static no-build architecture; do not add tracking or cookies. When content or pages change, update `llms.txt`, `llms-full.txt`, and `sitemap.xml` in the same commit.

## Deployment

Static hosting only — GitHub Pages serves this repo from the `main` branch root at https://rastreus.com/, the custom domain set by `CNAME`. `rastreus.github.io` and `www` redirect there, so every absolute URL to this site uses `https://rastreus.com/`. Nothing to compile or deploy beyond publishing the files.

## Licensing — split license

- **Code** — HTML, CSS, and JavaScript in this repo: **MIT License**. See [`LICENSE`](LICENSE).
- **Written content** — posts and prose: **Creative Commons Attribution 4.0 International (CC BY 4.0)** — share and adapt with credit to Russell Dillin. See [`LICENSE-CONTENT.md`](LICENSE-CONTENT.md).

Copyright © 2026 Russell Dillin.
