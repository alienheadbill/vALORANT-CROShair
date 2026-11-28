# Crosshair Forge

A static website for building, previewing and decoding **VALORANT crosshair profile codes**. It has no build step, no server and no dependencies.

Open `index.html` by double-clicking it, or host the folder anywhere (GitHub Pages workflow included).

## Features

| Page | What it does |
|---|---|
| **Generate** (home) | **Roll** deals 6 crosshairs built from 16 shape recipes. Each is scored from its pixels as **Practical** (small, clear centre, readable on any map) and **Interesting** (frames, layers, split lengths). Slide the dial to choose which you want. Lock a card's colour or shape, ♥ to save (and teach the roller what you like), and go back to the previous hand. Filters cover size, colour, starting from any preset (exact / light / wild), and the backdrop, including **your own VALORANT screenshot** at true pixel scale. |
| **Advanced** | Every in-game crosshair setting across the **General**, **Primary**, **ADS** and **Sniper** tabs, with the game's own ranges and defaults. Live code, copy, share link, save, undo/redo, randomize and reset. |
| **Preview** | Pixel-accurate rendering (screen pixels, centred on a pixel corner like the game). Zoom runs from 1× real size to 12×, with a pixel grid, 10 procedural backgrounds or your own screenshot (kept local), and hip-fire / ADS / sniper-scope views. There's also a movement/firing-error simulation. |
| **Library** | 38 crosshairs: your original set of 10, plus dots, crosses, boxes and rings, dynamic, custom colours and split ADS/sniper. Every one is validated by the tests. **🎲 Variations** rolls variations of any of them. |
| **Code Inspector** | Paste any code to get a table of every key: setting, value, default, and whether VALORANT clamps or ignores it. It also shows the canonical code the game would export. |
| **Saved** | Crosshairs saved in this browser, with JSON backup export and import. |
| **Guide** | How to import and export in game, how the preview maps to the game, and a full code-format reference. |

## Run it

- **Locally:** double-click `index.html`. That's all you need.
- **Local server (optional):** `npm start`, then open http://localhost:8080.
- **Tests:** `npm test` (Node 18 or later).
- **Publish:** merge to `main`. Then set the repo's **Settings → Pages → Source** to **GitHub Actions** once, and `.github/workflows/pages.yml` deploys on every push to `main`.

## Project layout

```
index.html          single-page app (hash routes: #/generate #/editor #/library #/inspect #/saved #/guide)
css/style.css       styles
js/codec.js         code decode/encode: field tables, defaults, ranges, key order (browser + Node)
js/render.js        pixel geometry + canvas drawing (browser + Node for geometry tests)
js/presets.js       library crosshairs (incl. the original set)
js/gen.js           generator: shape recipes, community remixes, pixel scoring, novelty, dealing hands (browser + Node)
js/seeds.js         generated: anonymous community shape geometry (see tools/build-seeds.js)
tools/build-seeds.js builds js/seeds.js from a list of codes
js/app.js           UI
tests/              node:test suites for the codec and renderer geometry
```

`js/codec.js` holds the field tables that drive everything else: the decoder, the encoder, the editor's slider ranges, the Inspector and the Guide's reference table. Change a range or default there and it updates everywhere.

## Code format reference (summary)

- The code is `0` followed by `key;value` pairs. `P`, `A` and `S` start the Primary, ADS and Sniper sections. Pairs before the first marker are General settings (`p` copy primary for ADS, `c` override all primary, `s` use advanced options).
- **Keys at their default are omitted**, so `0` alone is the factory crosshair. Numbers use up to 3 decimals, and colours are `RRGGBBAA`.
- **A custom colour needs `c;8`** (the game also writes `b;1`) plus `u;RRGGBBAA`. A `u` without `c;8` is ignored and you get the preset colour.
- `o` is **outline opacity**. There is no "overall opacity" key.
- Inner-line keys use prefix `0`, and outer-line keys use prefix `1`. The keys are `b` show, `t` thickness, `l` length, `v` vertical length, `g` separate vertical length, `o` offset, `a` opacity, `m` movement error, `s` its multiplier, `f` firing error, and `e` its multiplier.
- In-game ranges: inner length 0–20, outer length 0–10, inner offset 0–20, outer offset 0–40, line thickness 0–10, dot and outline thickness 1–6, error multipliers 0–3, and sniper dot 0–4.
- `A` only counts with `s;1` and `p;0`. `S` only counts with `s;1`.

The full table is on the Guide page and in `js/codec.js`. Riot doesn't publish this format. It was cross-checked against two independent open-source implementations and a corpus of codes exported by the game, which the tests round-trip byte for byte.

## Community shapes

The generator learns from publicly shared community crosshair codes (crosshair database sites and public GitHub lists). `tools/build-seeds.js` keeps only anonymous geometry (no names, colours or attributions), merges duplicate shapes, and writes `js/seeds.js`. Designs that imitate brands, logos or characters were excluded. Rolls *remix* these shapes (crossover, layer swaps, mutation) rather than copying them. To rebuild:

```
node tools/build-seeds.js my-codes.txt
```

The input has one code per line, or `NAME | CODE`.

## Not affiliated

Crosshair Forge is a fan-made tool. It is not affiliated with or endorsed by Riot Games. VALORANT is a trademark of Riot Games, Inc. It uses no game assets.

See [CHANGELOG.md](CHANGELOG.md) and [KNOWN_ISSUES.md](KNOWN_ISSUES.md).
