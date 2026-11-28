# Changelog

## 1.3.0 — Learned from community crosshairs
- **110 community shapes as seeds.** I studied publicly shared community crosshair codes from crosshair database sites and public GitHub lists. `tools/build-seeds.js` turns them into `js/seeds.js`: anonymous geometry only, with no names, colours or attributions, and duplicate shapes merged. Designs that imitate brands, logos or characters were left out.
- **Community remixes.** The generator crosses one shape's inner lines with another's outer lines, swaps layers, adds hollow dots and mutates. In Interesting mode these remixes are the majority of rolls; in Practical mode they're rare and drawn only from practical seeds.
- **Real variety.** Picks are scored for how different they *look* (pixel overlap, colour ignored) from the rest of the hand and the last ~6 hands. Near-identical shapes are skipped, so the same reticle in a new colour no longer counts as new.
- **Honest "Interesting" score.** Plain crosses and the factory crosshair now score low. Frames, lattices, block pieces, split lengths, distinct layers and outline-only shapes score high. Far right on the dial, plain shapes are filtered out.
- **Outline rendering fix**, learned from community designs:
  - Outlines are **hollow frames** whose opacity is **independent** of the line or dot opacity.
  - A piece with opacity 0 still shows its outline, which is how "outline-only" designs (grids, rings, flowers) work.
  - Previously those designs were invisible here.
- Pixel analysis rewritten on a numeric grid, about 18× faster. 59 tests.

## 1.2.1 — Outlines overlap like in game
- The preview now draws every arm and the centre dot separately, outline then fill, in game order (outer → inner → dot; right → left → top → bottom). Later outlines cut seams into earlier pieces, matching what VALORANT shows on gapless plusses, boxes and dot + touching lines. Bill confirmed the model against the game. Previously all outlines were merged underneath, which hid the seams.
- Generator scoring uses the pixels left after the seams, and frame recipes (boxes, targets, nested boxes, brackets) no longer get outlines, since in game the seams would cut the frame apart.
- Generator spacing rules when outlines are on: inner offset ≥ 2 × outline thickness, and with a dot, offset ≥ dot/2 + outline + 1. Otherwise the roll drops its outlines. The Guide explains outline overlap. 56 tests, including exact pixel pictures of the seams.

## 1.2.0 — Smarter randomizer, deal-a-hand UI, real screenshots
- **Shape recipes.** The randomizer now builds from 16 recipes instead of random slider values: dot, micro cross, dot cross, gapless plus, tall/wide cross, long lines, dashed cross, hollow box, framed dot, target, four squares, nested box, brackets, split bars, cross-in-a-box, and preset variants. Layered shapes that combine inner and outer lines are now common in Interesting mode.
- **Pixel-based scoring.** Every crosshair is measured from the pixels the game draws: size, how much of the centre it covers, whether there's a clear aim point, contrast against bright/snow/foliage/dark/sky backdrops (outlines count), frames/holes, pieces, layers and split lengths. This gives a **Practical** and an **Interesting** score, the **Ranked-ready** and **Fun** badges, and plain-language reasons.
- **Practical ↔ Interesting dial** replaces the style chips. Practical mode rejects anything big, low-contrast or covering the centre.
- **Each roll deals 6 distinct cards** spread around the dial, with at most 2 per recipe and no repeats of recently shown ones. Click a card to see it big; **Previous hand** brings back the last roll.
- **Lock colour / Lock shape** on the selected card, and **♥ hearts** that save in one click and nudge future rolls towards the recipes you like.
- **Your own VALORANT screenshot** as the backdrop on both pages. It's drawn at true pixel scale and remembered in this browser only. (No Riot map art is bundled; that would redistribute copyrighted assets.)
- New scene backdrops (wall, doorway, floor, crate) in 7 palettes, a card-deal animation, a sticky Roll/Copy bar on mobile, and shortcuts: `Space` roll, `1`–`6` pick, `C` copy, `H` save.
- Tests: 50, including the dial behaving as intended, locks, likes, analysis sanity checks and every recipe at every size.

## 1.1.0 — Dice-roll generator front and centre
- New **Generate** home page: one big Roll button (or Space), with optional style / size / colour filters and recent-roll history.
- **From a preset** mode: roll the exact preset, or a light or wild variation of it. Variations keep each preset's character (boxes stay closed boxes, squares stay squares).
- "Surprise me" starts from a preset on about 1 in 3 rolls. It stays in static, match-usable territory (no movement/firing error), as the original randomizer intended.
- Restored the **original set** of 10 presets (Micro Offset, Tick Cross, Small Dot, Classic Cross, Wide Cross, Framed Box, Micro Box, Box Bracket, Nested Box, Solid Box), now with working custom colours.
- The full editor is renamed **Advanced**, and its Randomize uses the same generator.
- Copy has a final fallback: it selects the code so you can press Ctrl/Cmd+C.
- 47 tests, including thousands of generated rolls and preset variations, are checked for validity and visibility.

## 1.0.0 — Full website rewrite

The original single-file generator was replaced by a multi-page static site. Its old version is still in git history.

### Fixed (bugs in the original generator that produced wrong in-game results)
- **Custom colours imported as white.** The old generator wrote `u;HEX` without `c;8` / `b;1`, so VALORANT used the preset colour (white).
- **"Overall opacity" was actually outline opacity.** `o` in the P section is outline opacity. VALORANT has no overall-opacity setting, so that slider has been removed.
- **The "firing error" toggle wrote `f`**, which means *Fade Crosshair With Firing Error*. Per-line firing and movement error are now separate settings (`0f`/`1f`, `0m`/`1m`) with their multipliers (`0e`/`1e`, `0s`/`1s`).
- **Inner lines could never be turned off.** `0b` was never written.
- **Vertical length was always unlinked** (`0g;1;1g;1` was always written). It's now a real "Separate Vertical Length" toggle.
- **Vertical length allowed up to 60.** In-game ranges are now enforced: inner 0–20, outer 0–10.
- **Every key was written, even defaults.** Codes are now canonical and match what the game itself exports.
- **The centre dot was drawn as a circle.** VALORANT draws a square. The preview is now pixel-accurate rectangles.
- **Parser bugs:** `1m` was mapped to a global movement flag, `c;N` used the wrong colour table, and the ADS and Sniper sections were dropped.

### Added
- General / Primary / ADS / Sniper tabs covering every setting in the code format, with in-game defaults and ranges.
- A preview with zoom (1× real size to 12×), a pixel grid, 10 backgrounds plus your own screenshot, hip-fire, ADS and sniper-scope views, and a movement/firing-error simulation.
- Library of 28 original crosshairs, a Code Inspector, saved crosshairs with backup, share links, undo/redo, and a Guide with a full format reference.
- Lossless handling of unknown keys and sections. Warnings for clamped, ignored or invisible settings.
- 42 automated tests, including a byte-for-byte round trip of real game-exported codes.
- GitHub Actions: tests on every push, and a Pages deploy from `main`.
