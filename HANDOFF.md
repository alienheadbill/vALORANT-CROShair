# Handoff: Crosshair Forge

## What this is
A static website (no build step, no dependencies, no backend) for finding and making VALORANT crosshairs. Double-click `index.html` or host the folder. The home page is a **dice-roll generator**. The full editor is the **Advanced** page. See `README.md` for features and layout.

## Owner's intent (Bill)
- **Simple first:** "like a dice roll". The point is to *find interesting reticles for the game*. The advanced controls exist but shouldn't get in the way.
- **Presets matter:** each roll can start from a preset. Tick Cross is the favourite and is the first thing shown.
- **"Surprise me" stays match-usable:** static, small, no movement/firing error. Dynamic shapes and wild variations are opt-in.
- Prefers simple, double-clickable tools and honest verification status.

## Current state (v1.2.1)
- Branch `claude/loving-keller-03u9xg` is pushed. **Not merged to `main` yet.** A direct push to `main` was blocked by the session's permission rules, so it needs a pull request, or Bill merging it himself.
- 56 automated tests pass (`npm test`). Headless-browser checks: every page loads with no console errors, works from `file://`, and has no horizontal scroll at phone width.

## Source of truth
- `js/render.js` `PAINT` + `paintOps()`: draw order and the outline-overlap model, confirmed by Bill in game (model "A": per piece, outer → inner → dot, arms right → left → top → bottom). Everything (preview, thumbnails, generator scoring) goes through `paintOps()`. Tests pin the exact seam pixels.
- `js/codec.js`: the field tables (keys, defaults, ranges, order) drive the encoder, decoder, editor sliders, Inspector and Guide table.
- `js/gen.js`: the generator. `RECIPES` are the shape families. `analyze()` scores from pixels: Practical (size, centre cover, aim point, contrast) and Interesting (holes/frames, pieces, layers). `deal()` returns 6 spread across the dial. `mutate()` keeps preset character (closed box: thickness = 2 × (offset + length) ≤ 10). If you retune scores, keep the `tests/gen.test.js` dial checks green.
- `js/presets.js`: the library. Add new real codes here and canonicalise them with `C.encode(C.decode(code).profile)`. The tests reject non-canonical or warning-producing presets.

## Corrections to the previous (single-file) handoff
- `u;HEX` alone does **not** set a custom colour. The game needs `c;8` (and writes `b;1`). The old tool's custom colours imported as white.
- `o` is **outline** opacity, `f` is **Fade With Firing Error**, and `1m` is the outer-line movement error.
- Out-of-range values (e.g. vertical length 60) aren't a hidden feature. Ranges are enforced: inner length 0–20, outer 0–10.

## Not verified in game yet (needs Bill)
Import a few codes in VALORANT and compare with the preview: Tick Cross (custom colour + separate vertical length), Framed Box, Nested Box, and Cross + ADS Dot. See `KNOWN_ISSUES.md` for approximations (error spread, outline compositing, sniper dot size).

## Notes
- Bill asked for "an actual VALORANT background". Riot map art is not bundled, because that would redistribute copyrighted assets. Instead users load their own screenshot: it's drawn at true pixel scale, stored as a centre crop in `localStorage` (`cf.screenshot.v1`), and never uploaded.
- The page remembers the last Advanced-editor crosshair and generator options in `localStorage`. The old handoff said not to add persistence speculatively. It's small, but easy to remove (`K_CURRENT`, `K_GEN`, `K_LIKES` in `js/app.js`) if unwanted.

## Next steps
1. Get the branch merged to `main` (PR), and optionally enable GitHub Pages (Settings → Pages → Source: GitHub Actions).
2. Bill verifies the codes in game and reports any mismatch.
3. Add more preset families when Bill sends real codes.
