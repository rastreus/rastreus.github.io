# AGENTS.md — rastreus.github.io

The home of Strata, a 1-bit RPG, and Russell Dillin's personal website
(rastreus.com). The game is the site's primary focus. Plain semantic HTML, CSS, and
vanilla JS — no framework, no build step, no dependencies. GitHub Pages serves
`main` at the root. This file is the cold-start brief for any coding agent
working here; `DESIGN.md` is the design authority and `README.md` is the
human-facing maintainer guide. Read both before changing anything visual.

## Commands

- Preview: `python3 -m http.server 8000` from the repo root, then open
  `http://localhost:8000`. (Opening files directly breaks root-absolute paths.)
- Test: `node --test game/tests/*.test.js` (Node only; the Bestiary page, game Bestiary, HUD, and sound tests
  drive headless Chrome, and are skipped without it), and `cargo test` in `game/`.
  The Chrome files time real scrolling and sound, and sometimes fail with nothing changed.
  Run a failure again with `--test-concurrency=1`, and on the parent commit, before blaming
  or excusing a change. A gate still needs a clean pass.
  There is no build or lint. Looking is still part of it: see "Definition of done".
- Deploy: merging to `main` is deploying. Pages republishes within ~2 minutes.

## Map

- `index.html` — the way into Strata: title, premise, and Play above the dither
  plate, then the four chimes (the game's layers and their keepers).
- `writing.html` — Writings index (no posts yet).
- `links.html` — Profiles (X, GitHub) and Projects (Moosewear, Norman World,
  Jpad "Coming later").
- `gallery.html` — the Bestiary: the eighty 1-bit pieces as a numbered index with a filter, and a
  panel with the card of the one chosen. Without scripts each links to its SVG.
- `game.html`, `game/` — Strata itself: the page, the Rust workspace, and the
  compiled bundle in `game/web/`. `strata-lens.js` is the first-person eye and its maths, and `strata-country.js`
  draws the country through it; the game is never told which way she faces. `game/tests/eye.json` holds 67 views
  across all twelve maps (`RECORD=1 node --test game/tests/eye.test.js` rewrites it, after looking). `strata-pad.js` there is the controller mapping, tested by
  `node --test game/tests/*.test.js`; `strata-touch.js` makes the on-screen buttons one
  more controller for it to read; `strata-dex.js` is the game's Bestiary, which only reads; `strata-views.js` turns the creatures that have a strip in `views/`; `strata-score.js` is what is heard, as notes, and
  `strata-audio.js` the instrument and when it may play (no audio files, ever); `pad-*.svg` are the three controller drawings.
- `about.html` — the owner's statement, the "rastreus" stanza, then three bio
  lines. All are the owner's own words (see Content rules).
- `404.html` — custom not-found page; uses root-absolute paths throughout
  because Pages serves it at any depth.
- `webmcp.js` — the tools an AI agent can call (WebMCP), page by page. `theme.js` fetches it
  only where the browser has the API; no page links to it. Tested by
  `game/tests/webmcp.test.js`.
- `styles.css` — the one shared stylesheet; all design tokens live here.
- `theme.js` — the Light / Auto / Dark theme controller (footer radiogroup).
- `blink.js` — the creatures blink, on every page. Holds the eye positions.
- `dither.js` — the home hero's Bayer dither canvas. Home page only.
- `game/crates/strata-core/src/species.rs` — the one place the pieces are described:
  `ALL_SPECIES`, the game's cast of sixty-four, then `GALLERY_ONLY`, which the game never reads.
  `pieces.mjs` (`node pieces.mjs`, by hand) writes `pieces.js`, the index in
  `gallery.html`, and the lists in both llms files from it. Never edit those by hand.
- `game/crates/strata-core/src/distinctive.rs` — the five distinctives and the one matrix of
  who strikes whom hard. Battles read it, and `pieces.mjs` writes it into `pieces.js` for
  the chart and the cards. Never write a match-up anywhere else.
- `views.mjs` and `views/` — the creatures that turn, each modelled as one solid by layer. `node views.mjs [id …]`,
  by hand and without packages, cuts the strips in `game/web/views/`. Never edit those by hand;
  `game/tests/depth.test.js` checks them against the models.
- `dex.js` — the reference: index, filter, card, and chart, read from `pieces.js`. The Bestiary page
  and the game's Bestiary are both made of it.
- `gallery.js` — the Bestiary page's panel and piece addresses, and the full-screen lightbox behind the
  card's picture: zoom, pan, swipe, pinch detent, specimen notes, keyboard shortcuts, and the two steps
  back (the 8×8 board, then Mola Strata made of the set with XOR constellations and
  a specimen loupe). Bestiary page only.
- `creature-*.svg` — seventy-eight 128×128 1-bit creatures, kin to Mola Strata. The SVG is
  the master: one path line per pixel row.
- `avatar.svg`, `avatar-256/512/1024.png` — Mola Strata, the site's entity and
  avatar (header, favicon, manifest, social metadata).
- `roundel.svg`, `roundel-256/512/1024.png` — the Strata Roundel, an earlier
  emblem preserved as a small framed plate in the footer. Not the logo.
- `og-image.svg` / `og-image.png` — the designed 1200×630 link-preview card, drawn by
  `og-image.mjs` (`node og-image.mjs`, by hand; needs Chrome for the PNG, no packages).
- `site.webmanifest`, `sitemap.xml`, `robots.txt`, `humans.txt` — platform
  and crawler companions.
- `llms.txt`, `llms-full.txt` — agent-readable mirrors of the site's content.
- `CNAME` — present and live: it sets the custom domain (`rastreus.com`). Never edit or delete.

## How it works

- Every page carries the same header (avatar + wordmark + nav
  **Writings · Links · Bestiary · Game · About**) and the same slim footer (Roundel plate,
  Licensing, theme toggle). There is no templating: a chrome change is the
  same edit on every page, plus `404.html`.
- Theming: each page has an inline `<head>` bootstrap that reads
  `localStorage["color-scheme"]` (`light` / `dark`; absent = Auto, following
  `prefers-color-scheme` live) and stamps a meta the CSS keys on. `theme.js`
  owns the toggle and fires `rastreus:themechange`; `dither.js` listens and
  re-samples the resolved tokens. Never hard-code a colour — always use the
  `--bg / --ink / --line / --accent …` tokens in `styles.css`.
- The 1-bit artwork (avatar, Roundel) is black on white; in dark mode it
  sits on a plate and inverts via `--plate-filter`. Keep that treatment.

## Content rules — these are the owner's words, not copy to revise

- The owner's statement, verbatim, opens `about.html`:
  "Russell Dillin — software engineer. I make things, and this is where they live."
  It left the home page and the card text at the owner's direction; don't put it back.
- The home page's premise is the game's own line (the Strata Roundel's, in
  `dialogue.rs`), less the names of the chimes, which the rows below it give. Keep
  the rest the same.
- The About statement, stanza, and three bio lines are verbatim owner text. Do not
  reword, re-punctuate, or "improve" them. If a task seems to require it,
  stop and surface it instead.
- Add no personal information beyond what the pages already carry: no
  location, no biography, no family, no contact details.
- The link inventory is fixed (Links page). New links, projects, or posts
  are added only at the owner's direction, in the established list treatment.
- External-link arrows are the text character ⇗ (U+21D7). No emoji anywhere
  on the site. No icon fonts, no stock icons.

## Sync rule

`llms.txt` claims to index the site and `llms-full.txt` claims to carry its
complete visible content. Any change to visible page content, page titles, or
the nav must update both files (and `sitemap.xml` / `humans.txt` when they
describe it) **in the same commit**. Content drift in these files has already
happened once and was only caught by audit.

## Git workflow

- Small, topical commits on `main`; one concern per commit.
- Commit messages: short imperative summary ("Add…", "Move…", "Sync…").
- Author identity is the repo owner's, never an agent's.
- DNS lives at Porkbun, outside this repo. Code sessions never touch DNS,
  the registrar, or `CNAME`.

## Boundaries

- Never: edit `CNAME`; alter the artwork files (`avatar.*`, `roundel.*`,
  `og-image.*`) — they are finished pieces, regenerated only on the owner's
  explicit direction; add analytics, tracking, or third-party scripts; add a
  build step or dependency without the owner's direction.
- Licences: code MIT (`LICENSE`), written content CC BY 4.0
  (`LICENSE-CONTENT.md`). New files inherit that split.

## Definition of done

- Headless-browser pass on every changed page at 1440px and 390px, in light
  and dark: no horizontal overflow, no console errors, theme toggle works,
  and the persisted theme survives navigation to another page.
- `prefers-reduced-motion` respected: the dither renders a still frame, nothing
  blinks, and pages, themes, and Bestiary pieces change at once.
- Screenshots of changed pages actually viewed, not just captured.
- The sync rule above satisfied; `git status` clean; final report quotes any
  changed visible text verbatim.

## Blood climb

Work on `blood-climb`, small topical commits, no push. Read
`skills/blood/SKILL.md` and `skills/blood-anything/SKILL.md` first.
Use Blood 0.0.22 in ~/.blood/bin (pre-alpha, no compatibility promise,
no crypto or TLS). In game/blood run `blood test` while editing, then
`blood check`, `blood lint` and the Wasm build at the finish gate.

DESIGN.md governs play and presentation. Preserve accessibility and the same
game. Profile first, port one function at a time, keep Rust as the oracle
and compare identical inputs. Record controls, failures and candidates with
`python3 game/perf/run.py LABEL` in game/perf/LEDGER.md. Only adopt measured
improvements. Repeat to a plateau. Never relax the full Node and Cargo suites,
seed 42 victory in 1,138 turns with twelve beats, or all five endings.
