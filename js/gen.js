/*
 * Crosshair Forge — generator v2: shape recipes + pixel-based scoring.
 *
 *  deal(opts, rng)  → 6 scored crosshairs ("a hand"), spread across the Practical ↔ Interesting dial
 *  roll(opts, rng)  → one scored crosshair
 *  analyze(style)   → { practical, interest, badges, reasons, hash, ... } measured from the actual pixels
 *
 * opts: {
 *   mode: 0..1          0 = practical (ranked-ready), 1 = interesting (unusual layered shapes)
 *   size: 'any' | 'small' | 'medium' | 'large'
 *   color: 'any' | 0–7 | 'custom'
 *   preset: null | 'any' | name, variation: 'none' | 'light' | 'wild'   — start from a library preset
 *   lockColor: style   — reuse this style's colour
 *   lockShape: style   — light variations of this shape
 *   likes: { recipeId: count }  — hearts nudge recipe weights
 *   avoid: Set of hashes — skip crosshairs already shown
 * }
 * Every result is a valid, in-range, visible code (tests/gen.test.js).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./codec.js'), require('./render.js'), require('./presets.js'), require('./seeds.js'));
  else root.VGen = factory(root.VCodec, root.VRender, root.VPresets, root.VSeeds);
})(typeof self !== 'undefined' ? self : this, function (C, V, LIB, SEED_ROWS) {
  'use strict';

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const SIZES = [
    { id: 'any', label: 'Any' }, { id: 'small', label: 'Small' }, { id: 'medium', label: 'Medium' }, { id: 'large', label: 'Large' },
  ];
  const VARIATIONS = [
    { id: 'none', label: 'Exact' }, { id: 'light', label: 'Light' }, { id: 'wild', label: 'Wild' },
  ];

  function tools(rand) {
    const int = (a, b) => a + Math.floor(rand() * (b - a + 1));
    const pick = arr => arr[Math.floor(rand() * arr.length)];
    const chance = p => rand() < p;
    return { rand, int, pick, chance };
  }

  /** A clean static style to build on: no outer lines, opaque inner lines, no error, no outlines. */
  function base() {
    const p = C.defaultProfile();
    const st = p.primary;
    st.fade = false;
    st.outlines = false;
    Object.assign(st.inner, { opacity: 1, firingError: false });
    Object.assign(st.outer, { show: false, opacity: 1, movementError: false, firingError: false });
    return p;
  }
  const ringT = (o, l) => 2 * (o + l); // thickness that closes four stubs into a hollow square

  // ---------------------------------------------------------------------------------------------
  // Recipes. practical / interest = how strongly each recipe is drawn at either end of the dial.
  // build(st, s, r): s = size 0 small | 1 medium | 2 large.
  // ---------------------------------------------------------------------------------------------
  const RECIPES = [
    { id: 'dot', label: 'Dot', practical: 0.9, interest: 0.1, build(st, s, r) {
      st.inner.show = false; st.dot = true; st.dotThickness = [r.int(2, 3), r.int(3, 4), r.int(4, 6)][s];
    } },
    { id: 'micro', label: 'Micro Cross', practical: 1, interest: 0.15, build(st, s, r) {
      Object.assign(st.inner, { thickness: [r.pick([1, 2]), 2, 2][s], length: [r.int(2, 3), r.int(3, 4), r.int(4, 5)][s], offset: [r.int(1, 2), r.int(1, 3), r.int(2, 3)][s] });
    } },
    { id: 'dotcross', label: 'Dot Cross', practical: 0.95, interest: 0.25, build(st, s, r) {
      Object.assign(st.inner, { thickness: r.pick([1, 2]), length: [r.int(2, 3), r.int(3, 4), r.int(4, 6)][s], offset: [r.int(2, 3), r.int(2, 4), r.int(3, 5)][s] });
      st.dot = true; st.dotThickness = st.inner.thickness === 1 ? r.pick([1, 2]) : 2;
    } },
    { id: 'plus', label: 'Gapless Plus', practical: 0.85, interest: 0.25, build(st, s, r) {
      Object.assign(st.inner, { thickness: [2, 2, r.pick([2, 3])][s], length: [r.int(2, 3), r.int(3, 4), r.int(4, 6)][s], offset: 0 });
    } },
    { id: 'tall', label: 'Tall Cross', practical: 0.7, interest: 0.5, build(st, s, r) {
      const l = [r.int(2, 3), r.int(3, 4), r.int(4, 5)][s];
      Object.assign(st.inner, { thickness: r.pick([1, 2, 2]), length: l, unlinked: true, lengthV: l + r.int(2, 4), offset: r.int(1, 3) });
      st.dot = r.chance(0.4); if (st.dot) st.dotThickness = 2;
    } },
    { id: 'wide', label: 'Wide Cross', practical: 0.7, interest: 0.5, build(st, s, r) {
      const l = [r.int(3, 4), r.int(4, 6), r.int(6, 8)][s];
      Object.assign(st.inner, { thickness: r.pick([1, 2, 2]), length: l, unlinked: true, lengthV: Math.max(1, l - r.int(2, 3)), offset: r.int(1, 3) });
      st.dot = r.chance(0.4); if (st.dot) st.dotThickness = 2;
    } },
    { id: 'long', label: 'Long Lines', practical: 0.6, interest: 0.4, build(st, s, r) {
      Object.assign(st.inner, { thickness: 1, length: [r.int(5, 7), r.int(7, 10), r.int(10, 14)][s], offset: r.int(2, 4) });
      st.dot = true; st.dotThickness = r.pick([1, 2]);
    } },
    { id: 'dashed', label: 'Dashed Cross', practical: 0.6, interest: 0.6, build(st, s, r) {
      const t = r.pick([1, 2, 2]), l = [2, r.int(2, 3), r.int(3, 4)][s], o = r.int(1, 3);
      Object.assign(st.inner, { thickness: t, length: l, offset: o });
      Object.assign(st.outer, { show: true, thickness: t, length: Math.min(10, l + r.int(-1, 1) || 1), offset: o + l + r.int(1, 3) });
    } },
    { id: 'box', frame: true, label: 'Hollow Box', practical: 0.65, interest: 0.6, build(st, s, r) {
      const l = r.pick([1, 1, 2]), o = clamp([r.int(1, 2), r.int(2, 3), r.int(3, 4)][s], 1, 5 - l);
      Object.assign(st.inner, { length: l, offset: o, thickness: ringT(o, l) });
    } },
    { id: 'framed', frame: true, label: 'Framed Dot', practical: 0.55, interest: 0.7, build(st, s, r) {
      const l = 1, o = clamp([r.int(2, 3), 3, 4][s], 2, 4);
      Object.assign(st.inner, { length: l, offset: o, thickness: ringT(o, l) });
      st.dot = true; st.dotThickness = o >= 3 ? 2 : 1;
    } },
    { id: 'target', frame: true, label: 'Target', practical: 0.55, interest: 0.75, build(st, s, r) {
      // dot (or micro cross) inside a thin outer ring
      const o = clamp([3, r.int(3, 4), 4][s], 3, 4);
      Object.assign(st.outer, { show: true, length: 1, offset: o, thickness: ringT(o, 1) });
      if (r.chance(0.5)) { st.inner.show = false; st.dot = true; st.dotThickness = 2; }
      else Object.assign(st.inner, { thickness: 1, length: o - 2, offset: 1 });
    } },
    { id: 'squares', label: 'Four Squares', practical: 0.4, interest: 0.7, build(st, s, r) {
      const l = [2, r.int(2, 3), r.int(3, 4)][s];
      Object.assign(st.inner, { thickness: l, length: l, offset: l + r.int(0, 2) });
      st.dot = r.chance(0.35); if (st.dot) st.dotThickness = 2;
    } },
    { id: 'nested', frame: true, label: 'Nested Box', practical: 0.3, interest: 0.95, build(st, s, r) {
      const il = 1, io = r.pick([1, 1, 2]);
      Object.assign(st.inner, { length: il, offset: io, thickness: ringT(io, il) });
      const ol = 1, oo = clamp(io + il + r.int(1, 2), 3, 4);
      Object.assign(st.outer, { show: true, length: ol, offset: oo, thickness: ringT(oo, ol), opacity: r.pick([1, 1, 0.6]) });
    } },
    { id: 'brackets', frame: true, label: 'Brackets', practical: 0.4, interest: 0.85, build(st, s, r) {
      // inner cross + thick short outer stubs that stop short of closing → four bracket bars
      Object.assign(st.inner, { thickness: r.pick([1, 2]), length: r.int(2, 3), offset: r.int(1, 2) });
      const oo = st.inner.offset + st.inner.length + r.int(1, 2), ol = 1;
      Object.assign(st.outer, { show: true, length: ol, offset: Math.min(oo, 40), thickness: clamp(ringT(oo, ol) - r.int(4, 6), 3, 9) });
    } },
    { id: 'split', label: 'Split Bars', practical: 0.5, interest: 0.85, build(st, s, r) {
      // horizontal-only inner lines + vertical-only outer lines
      const t = r.pick([1, 2, 2]);
      Object.assign(st.inner, { thickness: t, length: [r.int(2, 3), r.int(3, 4), r.int(4, 6)][s], unlinked: true, lengthV: 0, offset: r.int(1, 3) });
      Object.assign(st.outer, { show: true, thickness: t, length: 0, unlinked: true, lengthV: [r.int(2, 3), r.int(3, 4), r.int(4, 6)][s], offset: r.int(2, 5) });
      st.dot = r.chance(0.5); if (st.dot) st.dotThickness = t;
    } },
    { id: 'crossbox', frame: true, label: 'Cross in a Box', practical: 0.45, interest: 0.85, build(st, s, r) {
      Object.assign(st.inner, { thickness: 1, length: r.int(1, 2), offset: r.int(0, 1) });
      const oo = clamp(st.inner.offset + st.inner.length + 1, 2, 4);
      Object.assign(st.outer, { show: true, length: 1, offset: oo, thickness: ringT(oo, 1) });
    } },
    { id: 'preset', label: 'Preset Variant', practical: 0.5, interest: 0.6, preset: true },
  ];

  /** Presets the generator can start from (single crosshairs, no ADS splits). */
  const presetPool = () => (LIB ? LIB.PRESETS.filter(p => p.cat !== 'split' && p.name !== 'Factory Default') : []);

  // ---------------------------------------------------------------------------------------------
  // Colour
  // ---------------------------------------------------------------------------------------------
  const CUSTOM_COLORS = [
    ['Mint', '7CFFC4'], ['Hot Pink', 'FF5CF0'], ['Amber', 'FFB000'], ['Sky', '5CC8FF'], ['Lime', 'C6FF3D'],
    ['Coral', 'FF7A5C'], ['Lavender', 'B48CFF'], ['Aqua', '3DFFE0'], ['Gold', 'FFD84D'], ['Orange', 'FF8A00'],
  ];

  function colorName(st) {
    const c = C.effectiveColor(st);
    if (!c.custom) return C.PRESET_COLORS[st.colorIndex].name;
    const hit = CUSTOM_COLORS.find(x => x[1] === c.hex);
    return hit ? hit[0] : '#' + c.hex;
  }

  function applyColor(st, color, r, mode) {
    if (typeof color === 'number' && color >= 0 && color <= 7) return C.setColor(st, color);
    if (color === 'custom' || r.chance(0.15 + 0.35 * mode)) return C.setColor(st, r.pick(CUSTOM_COLORS)[1]);
    // weighted towards colours that stand out on most maps
    C.setColor(st, r.pick([5, 5, 5, 1, 1, 1, 4, 4, 6, 6, 0, 2, 3, 7]));
  }

  function copyColor(dst, src) {
    dst.colorIndex = src.colorIndex; dst.useCustomColor = src.useCustomColor; dst.customHex = src.customHex;
  }

  // ---------------------------------------------------------------------------------------------
  // Analysis — measured from the pixels the game would draw
  // ---------------------------------------------------------------------------------------------
  const BACKDROPS = [
    ['bright maps', 'D9B27A'], ['snow', 'E6EDF2'], ['foliage', '3F5F37'], ['dark corners', '22262A'], ['sky', '8CC3F5'],
  ];
  function lum(hex) {
    const n = parseInt(hex, 16);
    const ch = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255);
  }
  function mix(a, b, t) {
    const x = parseInt(a, 16), y = parseInt(b, 16);
    const m = s => Math.round(((x >> s) & 255) * t + ((y >> s) & 255) * (1 - t));
    return ((m(16) << 16) | (m(8) << 8) | m(0)).toString(16).padStart(6, '0');
  }
  const ratio = (a, b) => { const A = lum(a), B = lum(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); };
  /** Visibility of colour a on b: luminance contrast, or hue/chroma difference (cyan on snow is easy to see). */
  function visibility(a, b) {
    const x = parseInt(a, 16), y = parseInt(b, 16);
    const d = s => ((x >> s) & 255) - ((y >> s) & 255);
    const dist = Math.sqrt(2 * d(16) ** 2 + 4 * d(8) ** 2 + 3 * d(0) ** 2) / 765;
    return Math.max(ratio(a, b), 1 + dist * 8);
  }

  function analyze(st) {
    const parts = V.partRects(st, 0, 0, {});
    let opSum = 0, opN = 0;
    for (const p of parts) { opSum += p.opacity; opN++; }
    // Visible pixels = whatever was painted LAST with real opacity: a colour fill, or a black outline frame.
    // Pieces are drawn outline-then-fill in turn, so later outlines cover earlier colour (seams); outline-only
    // designs (opacity 0 + outlines) are visible purely through their frames.
    // Paint onto a numeric grid (fast): 0 = empty, 1 = colour fill, 2 = outline. Last paint wins.
    const ops = V.paintOps(st, 0, 0, {}).filter(op => op.alpha >= 0.3 && op.rect.w > 0 && op.rect.h > 0);
    if (!ops.length) return { visible: false, practical: 0, interest: 0, badges: [], reasons: ['invisible'], hash: 'empty' };
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const { rect: q } of ops) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x + q.w); y1 = Math.max(y1, q.y + q.h); }
    const R = Math.max(Math.abs(x0), Math.abs(y0), x1, y1) + 1; // square grid [-R, R)
    const S = 2 * R;
    const grid = new Uint8Array(S * S);
    for (const op of ops) {
      const q = op.rect, v = op.kind === 'fill' ? 1 : 2;
      for (let y = q.y; y < q.y + q.h; y++) grid.fill(v, (y + R) * S + q.x + R, (y + R) * S + q.x + q.w + R);
    }
    let N = 0, coloured = 0, ext = 0, near = Infinity, block = 0;
    const keys = [];
    for (let gy = 0; gy < S; gy++) for (let gx = 0; gx < S; gx++) {
      const v = grid[gy * S + gx];
      if (!v) continue;
      const x = gx - R, y = gy - R;
      N++; if (v === 1) coloured++;
      keys.push(x + ',' + y);
      const cx = Math.max(Math.abs(x + 0.5), Math.abs(y + 0.5));
      if (cx > ext) ext = Math.ceil(cx);
      if (cx < near) near = cx;
      if (x >= -5 && x <= 4 && y >= -5 && y <= 4) block++;
    }
    const ghost = coloured === 0; // outline-only design
    const blockFrac = block / 100;
    const { pieces, holes } = topology(grid, S);

    // contrast: worst case across typical backdrops, outlines help
    const col = C.effectiveColor(st);
    const op = ghost ? st.outlineOpacity : Math.min(1, (opSum / Math.max(1, opN)) * col.alpha);
    const seenHex = ghost ? '000000' : col.hex;
    let worst = Infinity, worstName = '';
    for (const [name, bg] of BACKDROPS) {
      const c = visibility(mix(seenHex, bg, op), bg);
      if (c < worst) { worst = c; worstName = name; }
    }
    const outlined = st.outlines && st.outlineOpacity >= 0.5;
    const contrast = outlined && !ghost ? Math.max(worst, 3.5) : worst;
    const layered = st.inner.show && st.outer.show && parts.length >= 2;
    const unlinked = (st.inner.show && st.inner.unlinked) || (st.outer.show && st.outer.unlinked);

    // practical: small, clear but marked centre, readable everywhere
    let pr = 100;
    const reasonsP = [];
    if (ext > 6) pr -= ext <= 12 ? (ext - 6) * 3 : 18 + (ext - 12) * 5;
    if (blockFrac > 0.35) { pr -= (blockFrac - 0.35) * 120; reasonsP.push('covers the centre'); }
    if (near > 4) { pr -= (near - 4) * 8; reasonsP.push('no clear aim point'); }
    if (N < 4) pr -= 12;
    if (contrast < 2) { pr -= 25; reasonsP.push(`hard to see on ${worstName}`); }
    else if (contrast < 3) { pr -= 10; reasonsP.push(`weak on ${worstName}`); }
    if (op < 0.6) pr -= 15;
    // ranked crosshairs are simple: frames, layers and many pieces cost a little
    pr -= holes * 10 + (layered ? 8 : 0) + Math.max(0, pieces - 5) * 3;
    pr = Math.round(clamp(pr, 0, 100));

    // interesting: shape features that plain crosses don't have. Two collinear layers of the same thickness (the
    // factory crosshair) are NOT interesting; frames, lattices, blocks, split lengths and outline-only shapes are.
    const shown = g => st[g].show && Math.round(st[g].thickness) > 0 && (st[g].length > 0 || (st[g].unlinked && st[g].lengthV > 0));
    const distinctLayers = shown('inner') && shown('outer') && (
      Math.round(st.inner.thickness) !== Math.round(st.outer.thickness) || st.inner.unlinked !== st.outer.unlinked ||
      (st.outer.unlinked && Math.round(st.outer.lengthV) !== Math.round(st.outer.length)));
    const blocky = ['inner', 'outer'].some(g => shown(g) && Math.round(st[g].thickness) > Math.max(Math.round(st[g].length), st[g].unlinked ? Math.round(st[g].lengthV) : 0));
    const hiddenOutlined = st.outlines && st.outlineOpacity >= 0.5 && (
      (st.dot && st.dotOpacity === 0) || ['inner', 'outer'].some(g => shown(g) && st[g].opacity === 0));
    let it = 10;
    if (distinctLayers) it += 14;
    if (unlinked) it += 10;
    if (blocky) it += 8;
    if (ghost || hiddenOutlined) it += 12;
    it += Math.min(holes, 4) * 16;
    it += Math.min(pieces, 12) * 2.5;
    if (col.custom) it += 5;
    if (st.dot && st.inner.show) it += 3;
    if (ext >= 4 && ext <= 16) it += 6;
    if (ext > 24) it -= 15;
    it = Math.round(clamp(it, 0, 100));

    const reasons = [];
    if (pr >= 75) {
      reasons.push(ext <= 6 ? `compact (${2 * ext}px)` : `${2 * ext}px wide`);
      if (near <= 1.5 && blockFrac <= 0.35) reasons.push('clear centre');
      if (contrast >= 3) reasons.push(outlined ? 'outlined' : 'high contrast');
    } else reasons.push(...reasonsP);
    if (holes) reasons.push(holes > 1 ? 'nested frames' : 'frame');
    else if (pieces >= 6) reasons.push(`${pieces} pieces`);
    if (ghost) reasons.push('outline-only');
    else if (hiddenOutlined) reasons.push('hollow pieces');
    if (distinctLayers && !holes) reasons.push('layered');
    if (unlinked) reasons.push('split lengths');

    const badges = [];
    if (pr >= 75) badges.push('Ranked-ready');
    if (it >= 55) badges.push('Fun');

    const hash = keys.join(';') + '|' + col.hex + (st.outlines ? 'o' : '');
    return { visible: true, practical: pr, interest: it, badges, reasons, hash, ext, pieces, holes, contrast, ghost };
  }

  /**
   * Connected pieces of painted pixels (4-connected), and enclosed holes (frames / rings). Empty space is
   * 8-connected: a cross's centre gap leaks out through its open corners, a frame's doesn't. The grid has a 1-cell
   * empty border, so anything reachable from the border is outside.
   */
  function topology(grid, S) {
    const seen = new Uint8Array(S * S);
    const stack = [];
    let pieces = 0;
    for (let i = 0; i < S * S; i++) {
      if (!grid[i] || seen[i]) continue;
      pieces++;
      seen[i] = 1; stack.push(i);
      while (stack.length) {
        const j = stack.pop(), x = j % S, y = (j - x) / S;
        for (const k of [x + 1 < S ? j + 1 : -1, x > 0 ? j - 1 : -1, y + 1 < S ? j + S : -1, y > 0 ? j - S : -1]) {
          if (k >= 0 && grid[k] && !seen[k]) { seen[k] = 1; stack.push(k); }
        }
      }
    }
    const out = new Uint8Array(S * S);
    const flood = (start, mark) => {
      mark[start] = 1; stack.push(start);
      while (stack.length) {
        const j = stack.pop(), x = j % S, y = (j - x) / S;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= S || ny >= S) continue;
          const k = ny * S + nx;
          if (!grid[k] && !mark[k]) { mark[k] = 1; stack.push(k); }
        }
      }
    };
    for (let i = 0; i < S; i++) for (const j of [i, (S - 1) * S + i, i * S, i * S + S - 1]) if (!grid[j] && !out[j]) flood(j, out);
    let holes = 0;
    for (let i = 0; i < S * S; i++) if (!grid[i] && !out[i]) { holes++; flood(i, out); }
    return { pieces, holes };
  }

  // ---------------------------------------------------------------------------------------------
  // Mutation (preset variants and "lock shape")
  // ---------------------------------------------------------------------------------------------
  function mutate(st, k, r) {
    const j = () => r.int(-k, k);
    const groups = ['inner', 'outer'].filter(g => st[g].show && st[g].opacity > 0 && st[g].thickness > 0);
    for (const g of groups) {
      const l = st[g];
      const maxLen = C.LINE_LIMITS[g].len, maxOff = C.LINE_LIMITS[g].off;
      const closedBox = l.length > 0 && l.thickness >= 2 * (l.offset + l.length);
      const blocky = l.thickness >= l.length && l.thickness > 2;
      if (l.length > 0 || !l.unlinked) l.length = clamp(Math.round(l.length) + j(), 1, maxLen);
      if (l.unlinked && l.lengthV > 0) l.lengthV = clamp(Math.round(l.lengthV) + j(), 1, maxLen);
      l.offset = clamp(Math.round(l.offset) + j(), 0, maxOff);
      if (closedBox) {
        while (2 * (l.offset + l.length) > 10 && l.offset > 0) l.offset--;
        while (2 * (l.offset + l.length) > 10 && l.length > 1) l.length--;
        l.thickness = 2 * (l.offset + l.length);
      } else if (blocky) {
        l.thickness = clamp(Math.round(l.thickness) + j(), Math.min(10, l.length), 10);
      } else if (r.chance(0.3)) {
        l.thickness = clamp(Math.round(l.thickness) + j(), 1, 10);
      }
      if (k > 1 && g === 'inner' && !closedBox && r.chance(0.25)) {
        l.unlinked = !l.unlinked;
        l.lengthV = clamp(l.length + r.pick([-2, -1, 1, 2, 3]), 1, maxLen);
      }
    }
    if (st.dot) st.dotThickness = clamp(st.dotThickness + (r.chance(0.5) ? j() : 0), 1, 6);
    if (k > 1) {
      if (groups.length && r.chance(0.3)) { st.dot = !st.dot; st.dotThickness = clamp(st.dotThickness, 1, 3); }
      if (r.chance(0.25)) { st.outlines = !st.outlines; st.outlineOpacity = 1; }
      if (!st.outer.show && st.inner.show && r.chance(0.25)) {
        const i = st.inner, o = st.outer;
        Object.assign(o, { show: true, thickness: clamp(Math.round(i.thickness), 1, 3), length: r.int(1, 3),
          offset: clamp(Math.round(i.offset + Math.max(i.length, i.unlinked ? i.lengthV : 0)) + r.int(2, 5), 0, 40),
          opacity: r.pick([0.6, 1]), movementError: false, firingError: false });
      }
    }
    if (!st.dot && !groups.some(g => st[g].length > 0 || (st[g].unlinked && st[g].lengthV > 0))) { st.dot = true; st.dotThickness = 2; }
  }

  // ---------------------------------------------------------------------------------------------
  // Building candidates
  // ---------------------------------------------------------------------------------------------
  function sizeIndex(size, mode, r) {
    if (size === 'small') return 0;
    if (size === 'medium') return 1;
    if (size === 'large') return 2;
    return mode < 0.5 ? r.pick([0, 0, 0, 1, 1]) : r.pick([0, 1, 1, 2]);
  }

  function pickRecipe(mode, likes, r, allowPreset) {
    const list = RECIPES.filter(x => allowPreset || !x.preset);
    const w = list.map(x => Math.max(0.02, (1 - mode) * x.practical + mode * x.interest) * (1 + 0.2 * Math.min(10, (likes && likes[x.id]) || 0)));
    let t = r.rand() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < list.length; i++) { t -= w[i]; if (t <= 0) return list[i]; }
    return list[list.length - 1];
  }

  // ---------------------------------------------------------------------------------------------
  // Remixes of community shapes (js/seeds.js): crossover, layer swaps and mutation
  // ---------------------------------------------------------------------------------------------
  function seedStyle(row) {
    const st = base().primary;
    const L = (l, v) => Object.assign(l, { show: !!v[0], thickness: v[1], length: v[2], lengthV: v[3], unlinked: !!v[4], offset: v[5], opacity: v[6] });
    L(st.inner, row.slice(0, 7));
    L(st.outer, row.slice(7, 14));
    Object.assign(st, { dot: !!row[14], dotThickness: row[15], dotOpacity: row[16], outlines: !!row[17], outlineThickness: row[18], outlineOpacity: row[19] });
    return st;
  }
  let seedCache = null;
  /** { all: [style], practical: [style] } — built once. */
  function seeds() {
    if (seedCache) return seedCache;
    const all = (SEED_ROWS || []).map(seedStyle);
    seedCache = { all, practical: all.filter(st => analyze(st).practical >= 60) };
    return seedCache;
  }
  /** Copies a line layer into group `g` ('inner' | 'outer'), clamped to that group's ranges. */
  function layerInto(l, g) {
    const lim = C.LINE_LIMITS[g];
    const o = C.clone(l);
    o.length = clamp(Math.round(o.length), 0, lim.len);
    o.lengthV = clamp(Math.round(o.lengthV), 0, lim.len);
    o.offset = clamp(o.offset, 0, lim.off);
    return Object.assign(o, { movementError: false, firingError: false });
  }
  const NOUNS = ['Sigil', 'Glyph', 'Rune', 'Crest', 'Emblem', 'Bloom', 'Prism', 'Totem', 'Beacon', 'Relic', 'Mark', 'Seal'];
  function remixName(st, r, a) {
    a = a || analyze(st);
    const adj = a.ghost ? 'Ghost' : a.holes >= 2 ? 'Nested' : a.holes === 1 ? 'Framed' : a.pieces >= 8 ? 'Lattice'
      : (st.inner.unlinked || st.outer.unlinked) ? 'Split' : st.inner.show && st.outer.show ? 'Layered' : 'Remix';
    return `${a.ghost ? '' : colorName(st) + ' '}${adj} ${r.pick(NOUNS)}`;
  }
  function remix(mode, r) {
    const pool = mode < 0.4 && seeds().practical.length ? seeds().practical : seeds().all;
    const A = r.pick(pool), B = r.pick(seeds().all);
    const st = C.clone(A);
    const move = r.pick(mode > 0.5 ? ['cross', 'cross', 'swap', 'mutate', 'mutate', 'dot'] : ['mutate', 'mutate', 'cross']);
    if (move === 'cross') {
      // A's inner layer + B's outer layer (or B's inner, moved outward)
      const src = B.outer.show ? B.outer : B.inner;
      st.outer = layerInto(src, 'outer');
      if (!B.outer.show) st.outer.offset = clamp(Math.round(src.offset + A.inner.offset + Math.max(A.inner.length, A.inner.unlinked ? A.inner.lengthV : 0) + r.int(1, 3)), 0, 40);
      if (r.chance(0.4)) Object.assign(st, { dot: B.dot, dotThickness: B.dotThickness, dotOpacity: B.dotOpacity });
      if (r.chance(0.3)) Object.assign(st, { outlines: B.outlines, outlineThickness: B.outlineThickness, outlineOpacity: B.outlineOpacity });
    } else if (move === 'swap' && A.outer.show) {
      st.inner = layerInto(A.outer, 'inner');
      st.outer = layerInto(A.inner, 'outer');
    } else if (move === 'dot') {
      Object.assign(st, { dot: true, dotThickness: r.int(1, 4), dotOpacity: r.pick([1, 1, 0]) });
      if (st.dotOpacity === 0) Object.assign(st, { outlines: true, outlineOpacity: 1 });
    }
    mutate(st, mode > 0.6 ? 2 : 1, r);
    st.fade = false;
    for (const g of ['inner', 'outer']) Object.assign(st[g], { movementError: false, firingError: false });
    return st;
  }

  /** One unscored candidate. */
  function candidate(opts, r, mode) {
    let p, name, recipe, shape, basedOn = null;
    if (opts.lockShape) {
      p = base();
      p.primary = C.clone(opts.lockShape);
      mutate(p.primary, 1, r);
      recipe = 'locked'; shape = opts.lockShapeLabel || 'Locked Shape'; name = shape + ' Variant';
      if (!opts.lockColor) applyColor(p.primary, opts.color, r, mode);
    } else if (!opts.preset && seeds().all.length && r.chance(remixShare(mode, opts.likes))) {
      p = base();
      p.primary = remix(mode, r);
      applyColor(p.primary, opts.color, r, mode);
      recipe = 'remix'; shape = 'Remix';
      name = null; // named in roll() from its analysis
    } else if (opts.preset || pickRecipe(mode, opts.likes, r, presetPool().length > 0).preset) {
      const pool = presetPool();
      const pre = (opts.preset && opts.preset !== 'any' && pool.find(x => x.name === opts.preset)) || r.pick(pool.filter(x => x.cat !== 'dynamic'));
      p = C.decode(pre.code).profile;
      const variation = opts.preset ? (opts.variation || 'light') : 'light';
      if (variation !== 'none') mutate(p.primary, variation === 'wild' ? 2 : 1, r);
      const recolor = opts.color != null && opts.color !== 'any' ? true : variation === 'none' ? false : r.chance(variation === 'wild' ? 0.7 : 0.4);
      if (recolor && !opts.lockColor) applyColor(p.primary, opts.color, r, mode);
      recipe = 'preset'; basedOn = pre.name; shape = pre.name;
      name = pre.name + (variation === 'none' ? '' : variation === 'wild' ? ' (wild)' : ' (variant)');
    } else {
      const rc = pickRecipe(mode, opts.likes, r, false);
      p = base();
      rc.build(p.primary, sizeIndex(opts.size, mode, r), r);
      applyColor(p.primary, opts.color, r, mode);
      recipe = rc.id; name = rc.label; shape = rc.label;
    }
    const st = p.primary;
    if (opts.lockColor) copyColor(st, opts.lockColor);
    // outlines: mostly off; more likely for pale colours that vanish on bright maps
    // Frame shapes stay outline-free: in game each stub's outline is drawn over its neighbours and cuts the frame apart.
    const frameRecipe = RECIPES.some(x => x.id === recipe && x.frame);
    if (recipe !== 'preset' && recipe !== 'locked' && recipe !== 'remix' && !frameRecipe) {
      const pale = lum(C.effectiveColor(st).hex) > 0.6;
      if (r.chance(pale ? 0.45 : 0.15)) { st.outlines = true; st.outlineOpacity = r.pick([0.8, 1]); }
      if (st.outlines && !outlineSafe(st)) st.outlines = false;
    }
    if (recipe !== 'preset' && recipe !== 'remix') name = `${colorName(st)} ${name}`;
    return { profile: p, name, recipe, shape, basedOn };
  }

  /**
   * Outline spacing rules for generated crosshairs (outlines are drawn per piece, so tight spacing makes seams):
   *  - inner offset ≥ 2 × outline thickness, so the arms' outlines don't fuse/cut across the centre
   *  - with a centre dot: inner offset ≥ dot/2 + outline thickness + 1, so the dot's outline doesn't cut the lines
   * Applies to lines that point at the centre (horizontal or vertical arms present).
   */
  function outlineSafe(st) {
    const l = st.inner;
    const t = Math.max(1, Math.round(st.outlineThickness));
    const hasLines = l.show && l.thickness > 0 && l.opacity > 0 && (l.length > 0 || (l.unlinked && l.lengthV > 0));
    if (!hasLines) return true;
    if (l.offset < 2 * t) return false;
    if (st.dot && l.offset < st.dotThickness / 2 + t + 1) return false;
    return true;
  }

  /** Share of candidates that are community remixes: rare in practical mode, the majority in interesting mode. */
  function remixShare(mode, likes) {
    const base = 0.12 + 0.6 * mode;
    return clamp(base * (1 + 0.1 * Math.min(5, (likes && likes.remix) || 0)), 0, 0.85);
  }

  // ---------------------------------------------------------------------------------------------
  // Novelty: how different a shape LOOKS from what's already on screen (pixel Jaccard distance, colour ignored)
  // ---------------------------------------------------------------------------------------------
  const cellCache = new Map();
  function cells(hash) {
    let c = cellCache.get(hash);
    if (!c) {
      c = new Set(hash.split('|')[0].split(';'));
      cellCache.set(hash, c);
      if (cellCache.size > 600) cellCache.delete(cellCache.keys().next().value);
    }
    return c;
  }
  function distance(h1, h2) {
    const a = cells(h1), b = cells(h2);
    let inter = 0;
    for (const k of a) if (b.has(k)) inter++;
    return 1 - inter / (a.size + b.size - inter || 1);
  }
  /** Smallest distance from `hash` to anything in `others` (1 = nothing similar). */
  function novelty(hash, others) {
    let m = 1;
    for (const o of others) { if (o === hash) return 0; const d = distance(hash, o); if (d < m) m = d; if (!m) break; }
    return m;
  }

  /** Best of several candidates for dial position `mode`. */
  function roll(opts, rand, mode) {
    opts = opts || {};
    const r = tools(rand || Math.random);
    const m = clamp(mode != null ? mode : opts.mode != null ? opts.mode : 0.35, 0, 1);
    const avoid = opts.avoid || new Set();
    const exactPreset = opts.preset && opts.preset !== 'any' && opts.variation === 'none' && !opts.lockShape;
    const relaxed = !!opts.relaxed;
    const tries = exactPreset ? 1 : relaxed ? 24 : 12;
    const others = [...avoid];
    const scored = [];
    for (let i = 0; i < tries; i++) {
      const c = candidate(opts, r, m);
      const a = analyze(c.profile.primary);
      if (!a.visible) continue;
      if (!exactPreset && !relaxed && avoid.has(a.hash)) continue;
      if (c.recipe === 'remix') c.name = remixName(c.profile.primary, r, a);
      const nov = exactPreset ? 1 : novelty(a.hash, others);
      // near-identical shapes (any colour) are skipped; the threshold rises with the dial
      if (!exactPreset && !relaxed && !opts.lockShape && nov < 0.1 + 0.2 * m) continue;
      const floorP = m < 0.5 ? 70 - 60 * m : 25; // practical mode is strict, interesting mode only rejects the unusable
      if (!exactPreset && !relaxed && !opts.lockShape && !opts.preset && a.practical < floorP) continue;
      // high on the dial, plain shapes don't qualify: the interest floor rises from 0 (middle) to 45 (far right)
      if (!exactPreset && !relaxed && !opts.lockShape && !opts.preset && m > 0.6 && a.interest < (m - 0.6) * 112) continue;
      scored.push(Object.assign(c, { analysis: a, novelty: nov, target: (1 - m) * a.practical + m * a.interest + (10 + 40 * m) * nov }));
    }
    if (!scored.length) {
      if (!relaxed) return roll(Object.assign({}, opts, { relaxed: true }), r.rand, m); // relax the filters once
      const p = base(); // can't happen in practice: every recipe is visible — but never return nothing
      Object.assign(p.primary.inner, { length: 3, offset: 2 });
      C.setColor(p.primary, 5);
      return { profile: p, name: 'Cyan Micro Cross', recipe: 'micro', shape: 'Micro Cross', basedOn: null, analysis: analyze(p.primary), target: 0 };
    }
    scored.sort((a, b) => b.target - a.target);
    const pickFrom = scored.slice(0, Math.min(3, scored.length));
    return pickFrom[Math.floor(r.rand() * pickFrom.length)];
  }

  /** A hand of `n` distinct crosshairs spread around the dial position. */
  function deal(opts, rand, n) {
    opts = opts || {};
    n = n || 6;
    const m = clamp(opts.mode != null ? opts.mode : 0.35, 0, 1);
    const spread = [-0.3, -0.15, 0, 0, 0.15, 0.3];
    const avoid = new Set(opts.avoid || []);
    const hand = [];
    for (let i = 0; i < n; i++) {
      const exact = opts.preset && opts.preset !== 'any' && opts.variation === 'none';
      const o = Object.assign({}, opts, { avoid, variation: exact && i > 0 ? 'light' : opts.variation });
      let c = roll(o, rand, clamp(m + spread[i % spread.length], 0, 1));
      for (let t = 0; t < 4 && c.recipe !== 'preset' && c.recipe !== 'locked' && hand.filter(x => x.recipe === c.recipe).length >= 2; t++) {
        c = roll(o, rand, clamp(m + spread[i % spread.length], 0, 1)); // keep the hand varied
      }
      avoid.add(c.analysis.hash);
      hand.push(c);
    }
    return hand;
  }

  /** Back-compat single roll ({ style, size, color, preset, variation }) used by Advanced → Randomize. */
  function generate(opts, rand) {
    opts = opts || {};
    const o = Object.assign({}, opts);
    if (opts.style === 'preset') o.preset = opts.preset || 'any';
    return roll(o, rand);
  }

  return { RECIPES, SIZES, VARIATIONS, presetPool, analyze, roll, deal, generate, distance, seedCount: () => seeds().all.length,
    mutate: (st, k, rand) => mutate(st, k, tools(rand || Math.random)) };
});
