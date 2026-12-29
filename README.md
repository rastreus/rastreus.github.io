# rastreus.com

Russell Dillin's personal site, and the way into *Strata*, a 1-bit RPG played in the browser. The game itself lives in its own repo, [rastreus/strata](https://github.com/rastreus/strata), at https://rastreus.com/strata/.

Live: https://rastreus.com/

Four static HTML pages and a 404. Minimal text, no build step, no framework, no tracking, no cookies.

- **Home** (`index.html`) — the way into *Strata*: title, premise, and Play above the Bayer ordered dither canvas, then the four chimes and their keepers, linked to Strata's Bestiary
- **Writings** (`writing.html`) — occasional posts (none published yet)
- **Links** (`links.html`) — profiles (X, GitHub) and projects (Strata, BloodKit, blood-lid, Norman World, Moosewear, Jpad)
- **About** (`about.html`) — Russell's statement, a short account of his work, his education, and the "rastreus" stanza
- **Not found** (`404.html`) — served by GitHub Pages at any missing path
- **Two signposts** — the game's and the Bestiary's old addresses, kept as `noindex` stubs that only forward to `/strata/` and `/strata/bestiary/`

This README is the maintainer guide. A human or an agent (Moose, Norm, Bal, or anyone else) should be able to maintain the site from this file; `DESIGN.md` is the design authority and `AGENTS.md` the brief for coding agents.

## Repo structure

```
.
├── index.html          # Home — the way into Strata
├── writing.html        # Writings — occasional posts
├── links.html          # Links — profiles and projects
├── about.html          # About — statement, account of the work, education, stanza
├── 404.html            # Not found — root-absolute paths throughout
├── styles.css          # Shared design tokens, light/auto/dark theme, layout, header, footer
├── theme.js            # Shared footer year and Light/Auto/Dark radiogroup controller; fetches webmcp.js if wanted
├── webmcp.js           # Tools for AI agents (WebMCP): the same two on every page
├── blink.js            # The creatures blink: eye positions and the lids drawn over them
├── dither.js           # Home hero Bayer ordered dither canvas loop
├── creature-*.svg      # The keepers of the four chimes (128x128 1-bit SVG masters, home page)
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

### Change the home page

- The premise is the Strata Roundel's own line from the game (`roundel_call` in `dialogue.rs`, in Strata's repo), less the names of the four chimes, which the rows below give. If the game's line changes, change it in `index.html` and `llms-full.txt` too.
- Each row of the four chimes is one `<li>` in `<ul class="layer-list">`: the layer's name and its keeper's picture, linked to the keeper's address in Strata's Bestiary. The keeper's name is the picture's `alt`. Mirror changes in `llms.txt` and `llms-full.txt`.
- A keeper blinks because its eyes are in `EYES` in `blink.js`. New art there needs its boxes added, or it never will.

### Change Strata

Not here. The game, its Bestiary, and its Country page are in [rastreus/strata](https://github.com/rastreus/strata), which deploys itself to `/strata/`. This site only links to it.

### Change the agent tools

- `webmcp.js` registers tools with `document.modelContext` (WebMCP, a draft that Chrome has behind `chrome://flags/#enable-webmcp-testing`). `theme.js` makes the one check and fetches the file only where the API exists, so other browsers pay for nothing else.
- Keep them few, and only what belongs to this site. Strata registers its own. A tool never throws. It returns a line beginning `Error:` that tells the agent what to do.
- If a page is added, moved, or renamed, change `PAGES` in `webmcp.js`.
- In Chrome with the flag on, call both tools on a page before committing a change.
- Describe any change in `llms.txt` and `llms-full.txt` in the same commit.

### Update shared design or chrome

- Colors, type, spacing, and layout live in `styles.css` (`--*-light` / `--*-dark` tokens, assigned to the working tokens by `prefers-color-scheme` and the page's `color-scheme` meta). `dither.js` samples those tokens directly via `rastreus:themechange`.
- In `styles.css`, transitions live in the Motion section and touch sizes in the final Touch targets section (it must stay last to win the cascade).
- If you edit the header, footer, or inline theme bootstrap, mirror the change across all four HTML pages and `404.html` so chrome stays identical. The one intended difference is the footer's wrapper: `.wrap-wide` on the home page, `.wrap` elsewhere (see `DESIGN.md`).
- Keep it minimal: very little text, quiet and confident. No new external scripts, trackers, or dependencies without a deliberate decision by Russell.

## Checklist before committing

- [ ] All four pages and the 404 checked in light, dark, and auto mode at desktop and narrow mobile widths (390px and 320px)
- [ ] Theme persists when navigating between `index.html`, `links.html`, `about.html`, and `writing.html`
- [ ] Every link into `/strata/` still opens the page or piece it names (check on the live site: a plain local server has no `/strata/`)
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
