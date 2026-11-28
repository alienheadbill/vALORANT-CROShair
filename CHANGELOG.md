# Changelog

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
