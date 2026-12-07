# jessepatete.com — build notes

Running record of decisions, so every session starts from the same rules.

## Ground rules
- Claude codes and animates; Jesse makes the design decisions.
- One page or feature at a time. Nothing merges to `main` without Jesse's approval.
- Animations come last, one per pull request.

## Direction
- **Look:** taken from the original Adobe Portfolio site — flame "JESSE PATETE" lettering, pale collage background, black bold condensed caps.
- **Structure:** interface-style layout inspired by tsubi.club — full-screen home, menu bottom-left, updates panel, status line, and a work viewer (thumbnail grid + info panel). Structure only; no copied graphics.

## Fonts
- **Impact** (regular): headings, nav, titles.
- **Museo Slab**: thesis and about body text (needs an Adobe Fonts web project link).
- Monospace system font for small status / interface text.

## Pages (same addresses as the old site)
/ (home), /work, /photo, /relief, /serigraph, /intaglio, /sculpture, /video, /thesis, /about, /contact

## Artwork info
From the old site's image captions, format `Title-size-year` (e.g. `Griffin-8x10-2025`).

## Temporary
- Images load from the old site's Adobe CDN until the original files are added to `assets/images/`.
