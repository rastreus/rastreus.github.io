# AGENTS.md — rastreus.github.io

Russell Dillin's personal website (rastreus.com), and the way into Strata, a 1-bit RPG.
The game, its Bestiary, and its Country page live in their own repo, `rastreus/strata`,
which serves `/strata/`; don't bring its code or data back here. Plain semantic HTML, CSS, and
vanilla JS — no framework, no build step, no dependencies. GitHub Pages serves
`main` at the root. This file is the cold-start brief for any coding agent
working here; `DESIGN.md` is the design authority and `README.md` is the
human-facing maintainer guide. Read both before changing anything visual.

## Commands

- Preview: `python3 -m http.server 8000` from the repo root, then open
  `http://localhost:8000`. (Opening files directly breaks root-absolute paths.)
- There are no tests, build, or lint. Looking is the check: see "Definition of done".
  A plain local server has no `/strata/`, so links into it are checked on the live site.
- Deploy: merging to `main` is deploying. Pages republishes within ~2 minutes.

## Map

- `index.html` — the way into Strata: title, premise, and Play above the dither
  plate, then the four chimes (the game's layers and their keepers).
- `writing.html` — Writings index (no posts yet).
- `links.html` — Profiles (X, GitHub) and Projects (Strata, BloodKit, blood-lid,
  Norman World, Moosewear, Jpad "Coming later").
- Two signposts — the game's and the Bestiary's old addresses, kept as `noindex` stubs that
  only forward to `/strata/` and `/strata/bestiary/` (a piece's `#address` goes with it).
  They carry no chrome and are in no index. Don't build on them, and don't remove them.
- `about.html` — the owner's statement, a short account of his work, two lines on his
  education, then the "rastreus" stanza (see Content rules).
- `404.html` — custom not-found page; uses root-absolute paths throughout
  because Pages serves it at any depth.
- `webmcp.js` — the two tools an AI agent can call (WebMCP), the same on every page. `theme.js`
  fetches it only where the browser has the API; no page links to it. Strata has its own.
- `styles.css` — the one shared stylesheet; all design tokens live here.
- `theme.js` — the Light / Auto / Dark theme controller (footer radiogroup).
- `blink.js` — the creatures blink, on every page. Holds the eye positions.
- `dither.js` — the home hero's Bayer dither canvas. Home page only.
- `creature-*.svg` — the keepers of the four chimes on the home page, 128×128 and 1-bit, kin
  to Mola Strata: one path line per pixel row. The other pieces are in Strata's repo.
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
  **Writings · Links · Strata · About**) and the same slim footer (Roundel plate,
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
  `dialogue.rs` in Strata's repo), less the names of the chimes, which the rows below it give. Keep
  the rest the same.
- The About statement, stanza, and two education lines are verbatim owner text, and the
  account of his work is distilled from his own (2026-12-27). Do not reword, re-punctuate,
  or "improve" any of them. If a task seems to require it, stop and surface it instead.
- About carries no contact form or call to action, and nothing on work opportunities,
  hiring, or availability. That goes for its metadata and the llms files too.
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
  blinks, and pages and themes change at once.
- Screenshots of changed pages actually viewed, not just captured.
- The sync rule above satisfied; `git status` clean; final report quotes any
  changed visible text verbatim.
