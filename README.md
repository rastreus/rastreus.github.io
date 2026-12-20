# rastreus.com

Russell Dillin — software engineer. I make things, and this is where they live.

Live: https://rastreus.com/

One static page. Minimal text, no build step, no framework, no tracking, no cookies. It is an index of links, projects, and occasional writing:

- **Links** — X, GitHub, Moosewear
- **Projects** — Moosewear (live), Norman World (live), Jpad (coming later)
- **Writing** — occasional posts, no schedule

This README is the maintainer guide. A human or an agent (Moose, Norm, Bal, or anyone else) should be able to maintain the site from this file alone.

## Repo structure

```
.
├── index.html          # The entire site — HTML, CSS, and one small script in one file
├── avatar.svg          # Mola Strata entity avatar (64x64 1-bit SVG, favicon)
├── avatar-256.png      # Mola Strata PNG (256x256, header / touch icon / favicon fallback)
├── avatar-512.png      # Mola Strata PNG (512x512, favicon fallback)
├── avatar-1024.png     # Mola Strata PNG (1024x1024, JSON-LD Person image)
├── og-image.svg        # Designed link-preview card master (1200x630 SVG)
├── og-image.png        # Designed link-preview card (1200x630, og:image / twitter:image)
├── roundel.svg         # Preserved Strata Roundel emblem (128x128 1-bit SVG)
├── roundel-256.png     # Preserved Strata Roundel PNG (256x256, footer feature)
├── roundel-512.png     # Preserved Strata Roundel PNG (512x512)
├── roundel-1024.png    # Preserved Strata Roundel PNG (1024x1024)
├── README.md           # This file
├── LICENSE             # MIT — for the code (see Licensing)
├── LICENSE-CONTENT.md  # CC BY 4.0 — for written content (see Licensing)
├── llms.txt            # Index of the site for LLMs / agents (llmstxt.org format)
├── llms-full.txt       # Full homepage text in plain markdown
├── sitemap.xml         # XML sitemap for search engines
├── robots.txt          # Crawler rules — all crawlers and AI agents welcome
└── humans.txt          # Colophon
```

> **Layout:** this site was drafted in a Muse Space (where the machine-readable files lived under `assets/`); in this repo everything sits at the root as shown above, and `index.html` links to the root paths.

Inside `index.html`:

| Part | Where |
|---|---|
| SEO, Open Graph, Twitter cards, JSON-LD | `<head>` — keep in sync with visible content |
| All CSS | `<style>` in `<head>` — custom properties in `:root`, dark scheme via `prefers-color-scheme` |
| Header / banner bar | `<header class="site-header">` — reusable full-width bar with round avatar + wordmark + anchors `#links`, `#projects`, `#writing` |
| Hero | `.hero` — generative lo-fi Bayer dither `<canvas>` (with `Pause`/`Play` control) + verbatim statement |
| Link / project rows | `<ul class="links">` inside `#links` and `#projects` |
| Writing | `#writing` section |
| Footer | Strata Roundel specimen plate, copyright, Licensing, machine-readable files |
| Inline script | Bottom of `<body>` — footer year + canvas dither loop (honors `prefers-reduced-motion`, pauses off-screen/hidden) |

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

Check both light and dark mode (toggle your OS appearance) and a narrow (~390px) window before committing.

## Make a change

### Add a link

1. In `index.html`, copy an `<li>` inside the `<ul class="links">` in `#links` (or `#projects`) and edit it:

```html
<li>
  <a href="https://example.com" target="_blank" rel="noopener noreferrer">
    <span class="name">Name</span>
    <span class="desc">Short description</span>
    <span class="arr" aria-hidden="true">⇗</span>
  </a>
</li>
```

2. Add the same entry to the matching section of `llms.txt` and to `llms-full.txt`.

### Publish a project

A project without a URL is a placeholder:

```html
<div class="row is-soon">
  <span class="name">Jpad</span>
  <span class="desc">Will link here when it exists</span>
  <span class="soon">Coming later</span>
</div>
```

Replace the `<div class="row is-soon">` with an `<a>` row (pattern above), remove the pill, and update `llms.txt` / `llms-full.txt`. If the project gets its own page, also add it to `sitemap.xml`.

### Add a writing post

1. Create the post as its own static page (e.g. `writing/<slug>.html`) using the same `<head>`, fonts, and CSS variables as `index.html` — or, for a short note, a new section on the homepage.
2. Link it from the `#writing` section of `index.html`.
3. Add it to `sitemap.xml` (new `<url>` entry, canonical `https://rastreus.com/…` URL) and to `llms.txt` under Writing.
4. Written posts are content, not code — they fall under CC BY 4.0 (below).

### Change design or wording

- Colors and type live in the `:root` custom properties at the top of the `<style>` block (`--*-light` / `--*-dark` tokens resolved via `light-dark()` with `prefers-color-scheme: dark` fallbacks). The canvas dither script reads those tokens directly, so color changes stay in sync automatically.
- Keep it minimal: very little text, quiet and confident. No new external scripts, trackers, or dependencies without a deliberate decision by Russell.

## Checklist before committing

- [ ] Page still works opened as a plain file and via a local server
- [ ] Light + dark mode and mobile width checked
- [ ] Canvas animation runs, pauses via `Pause`/`Play` and off-screen/hidden, and renders a static frame under `prefers-reduced-motion: reduce`
- [ ] New/changed links also updated in `llms.txt` and `llms-full.txt`
- [ ] New pages also added to `sitemap.xml`
- [ ] JSON-LD in `<head>` still matches the visible content
- [ ] External links use `target="_blank" rel="noopener noreferrer"`

## For agents

Read in this order: this README → the guide comment at the top of `index.html` → `llms.txt`.

House rules: preserve semantic landmarks (`header`/`nav`/`main`/`section`/`footer`) and aria labels; keep the single-file shape; do not add tracking, cookies, or a build step. When you change content, make the matching `llms.txt` / `sitemap.xml` edits in the same commit — the machine-readable files are part of the site, not an afterthought.

## Deployment

Static hosting only — GitHub Pages serves this repo from the `main` branch root at https://rastreus.github.io/. The custom domain `rastreus.com` is a later step: when its DNS is set up, add a `CNAME` file containing `rastreus.com` at the root. Nothing to compile or deploy beyond publishing the files.

## Licensing — split license

- **Code** — HTML, CSS, and JavaScript in this repo: **MIT License**. See [`LICENSE`](LICENSE).
- **Written content** — posts and prose: **Creative Commons Attribution 4.0 International (CC BY 4.0)** — share and adapt with credit to Russell Dillin. See [`LICENSE-CONTENT.md`](LICENSE-CONTENT.md).

Copyright © 2026 Russell Dillin.
