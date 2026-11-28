# Known issues and limitations

Riot does not publish the crosshair code format or its rendering rules. Each item below is marked **Verified** (confirmed by tests against real game-exported codes, or by independent sources) or **Unverified** (best available evidence, not yet confirmed in game).

| Item | Status | Notes |
|---|---|---|
| Key table, defaults, key order, number format | Verified | Two independent open-source implementations agree, and real exported codes round-trip byte for byte (`tests/codec.test.js`). |
| In-game ranges (lengths, offsets, thickness, multipliers) | Verified (sources) | They match both reference implementations. I haven't confirmed in game whether VALORANT clamps or rejects out-of-range values on import. |
| Line and dot pixel geometry | Verified (sources) | Rectangles from offset to offset + length, with floor(t/2) above/left of centre. Matches community renderers. |
| Which side odd thicknesses (1, 3, 5) lean to | Unverified | The preview puts the extra pixel down/right of centre, following a community renderer. Another source says up/left. It's a 1px difference: check with a 1× screenshot of a thickness-1 line. |
| Outline overlap between pieces | Verified (owner, in game) | Each arm and the dot are drawn separately, outline then fill, in the order outer lines → inner lines → dot, arms right → left → top → bottom. Later outlines cut seams into earlier pieces (gapless plusses, boxes, dot + touching lines). Matches what Bill saw in game (comparison model "A"). One external write-up claims the opposite (all outlines merged in a single pass under all fills). Bill's in-game observation wins. The decisive test is `0;P;o;1;0l;3;0o;0;0a;1;0f;0;1b;0`: a seam in the middle means per-piece (current), a clean plus means merged. |
| Outlines are hollow frames, opacity independent of the line/dot opacity | Strong evidence | Community "outline-only" designs (line or dot opacity 0 + outlines → grids, rings, flowers) only work this way. Not measured in game by us. |
| Outlines on thickness-0 lines | Unverified | Thickness-0 lines are drawn as nothing (no outline). Some pro codes use `1t;0`. |
| Movement/firing error spread and the fade curve | Unverified | Approximate curves, labelled as such in the UI. Use them to see *which* lines move, not by how much. |
| Weapon minimum error when "Override Firing Error Offset" is off | Not simulated | Explained in the UI and the Guide. |
| Sniper dot size → on-screen radius | Unverified | The preview uses radius = 2.5 px per unit. |
| Practical / Interesting / novelty scores | Heuristic | Tuned to the community consensus (small, clear centre, high contrast = practical). Contrast uses typical backdrop colours, not real maps. |
| Exact in-game button labels ("Import Profile Code") | Unverified | Riot renames these occasionally. |

**Manual test still needed:** import a few Library codes in game (especially a custom colour, a box shape, and a split ADS/Sniper profile). Then confirm that the in-game preview and the exported code match this site.
