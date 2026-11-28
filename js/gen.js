/*
 * Crosshair Forge — "dice roll" crosshair generator.
 * generate({ style, size, color }, rng) → { profile, name }
 *   style: 'any' | 'dot' | 'cross' | 'box' | 'dynamic'
 *   size:  'any' | 'small' | 'medium' | 'large'
 *   color: 'any' | 0–7 (preset index) | 'custom'
 *   style 'preset': { preset: 'any' | preset name, variation: 'none' | 'light' | 'wild' } — start from a library
 *   preset and vary it. 'Surprise me' also starts from a preset on some rolls.
 * Every result stays inside VALORANT's ranges and is always visible (tests/gen.test.js).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./codec.js'), require('./presets.js'));
  else root.VGen = factory(root.VCodec, root.VPresets);
})(typeof self !== 'undefined' ? self : this, function (C, LIB) {
  'use strict';

  const STYLES = [
    { id: 'any', label: 'Surprise me' },
    { id: 'dot', label: 'Dot' },
    { id: 'cross', label: 'Cross' },
    { id: 'box', label: 'Box' },
    { id: 'dynamic', label: 'Dynamic' },
    { id: 'preset', label: 'From a preset' },
  ];
  const VARIATIONS = [
    { id: 'none', label: 'Exact' },
    { id: 'light', label: 'Light variation' },
    { id: 'wild', label: 'Wild variation' },
  ];
  /** Presets the generator draws from: the original set first, then single-crosshair library entries. */
  const presetPool = () => (LIB ? LIB.PRESETS.filter(p => p.cat !== 'split' && p.name !== 'Factory Default') : []);
  const SIZES = [
    { id: 'any', label: 'Any size' },
    { id: 'small', label: 'Small' },
    { id: 'medium', label: 'Medium' },
    { id: 'large', label: 'Large' },
  ];

  function generate(opts, rng) {
    opts = opts || {};
    const rand = rng || Math.random;
    const int = (a, b) => a + Math.floor(rand() * (b - a + 1));
    const pick = arr => arr[Math.floor(rand() * arr.length)];
    const chance = p => rand() < p;

    if (opts.style === 'preset' || ((!opts.style || opts.style === 'any') && presetPool().length && chance(0.35))) {
      return fromPreset(opts.style === 'preset' ? opts : { preset: 'any', variation: 'light', color: opts.color, surprise: true }, rand, int, pick, chance);
    }
    const style = opts.style && opts.style !== 'any' ? opts.style : pick(['dot', 'cross', 'cross', 'cross', 'box', 'box']);
    const size = opts.size && opts.size !== 'any' ? opts.size : pick(['small', 'small', 'medium', 'medium', 'large']);
    const S = { small: 0, medium: 1, large: 2 }[size];

    const p = C.defaultProfile();
    const st = p.primary;
    st.fade = false;
    st.inner.opacity = 1;
    st.inner.firingError = false;
    st.outer.show = false;

    // outlines: off most of the time, solid when on
    st.outlines = chance(0.3);
    if (st.outlines) st.outlineOpacity = pick([0.5, 0.8, 1, 1]);

    let shape;
    if (style === 'dot') {
      shape = 'Dot';
      st.inner.show = false;
      st.dot = true;
      st.dotThickness = [int(1, 2), int(2, 3), int(4, 6)][S];
      if (st.dotThickness >= 3 && chance(0.5)) st.outlines = true;
    } else if (style === 'box') {
      const kind = pick(['hollow', 'hollow', 'framed', 'squares']);
      const l = st.inner;
      l.length = kind === 'squares' ? [2, int(2, 3), int(3, 4)][S] : int(1, 2);
      if (kind === 'squares') {
        shape = 'Four Squares';
        l.thickness = l.length;
        l.offset = l.length + int(0, 1) + S;
      } else {
        // thickness = 2 × (offset + length) closes the four stubs into a hollow square (max thickness 10)
        l.offset = clampOff([int(1, 2), int(2, 3), int(3, 4)][S], l.length);
        l.thickness = 2 * (l.offset + l.length);
        shape = kind === 'framed' ? 'Framed Dot' : 'Box';
        st.dot = kind === 'framed';
        if (st.dot) st.dotThickness = l.offset >= 3 ? 2 : 1;
      }
    } else {
      // cross (also the base of dynamic)
      const l = st.inner;
      l.thickness = [int(1, 2), 2, int(2, 3)][S];
      l.length = [int(2, 3), int(3, 5), int(5, 8)][S];
      l.offset = [int(0, 2), int(1, 3), int(2, 4)][S];
      shape = l.offset === 0 ? 'Plus' : 'Cross';
      if (chance(0.18)) {
        l.unlinked = true;
        l.lengthV = Math.max(1, l.length + pick([-2, -1, 2, 3]));
        shape = l.lengthV > l.length ? 'Tall Cross' : 'Wide Cross';
      }
      st.dot = chance(0.35);
      if (st.dot) st.dotThickness = l.thickness <= 1 ? 1 : int(1, 2);
      if (style === 'dynamic') {
        shape = 'Dynamic Cross';
        if (chance(0.5)) {
          const o = st.outer;
          o.show = true;
          o.thickness = l.thickness;
          o.length = int(1, 3);
          o.offset = l.offset + l.length + int(2, 5);
          o.opacity = pick([0.5, 0.7, 1]);
          o.movementError = true;
          o.firingError = chance(0.6);
        } else {
          l.firingError = true;
          l.firingMult = pick([0.5, 0.75, 1, 1.5]);
          st.fade = chance(0.5);
        }
      }
    }

    const colorName = applyColor(st, opts.color, rand, pick, chance);
    return { profile: p, name: `${colorName} ${shape}`, style, size };
  }

  function clampOff(off, len) { return Math.min(off, 5 - len); }
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  function fromPreset(opts, rand, int, pick, chance) {
    const pool = presetPool().filter(p => !opts.surprise || p.cat !== 'dynamic');
    const base = (opts.preset && opts.preset !== 'any' && pool.find(p => p.name === opts.preset)) || pick(pool);
    const p = C.decode(base.code).profile;
    const variation = opts.variation || 'light';
    let name = base.name;
    if (variation !== 'none') {
      mutate(p.primary, variation === 'wild' ? 2 : 1, int, pick, chance);
      name = base.name + (variation === 'wild' ? ' (wild)' : ' (variant)');
    }
    const recolor = opts.color != null && opts.color !== 'any' ? true : variation === 'none' ? false : chance(variation === 'wild' ? 0.7 : 0.4);
    if (recolor) applyColor(p.primary, opts.color, rand, pick, chance);
    return { profile: p, name, basedOn: base.name, style: 'preset' };
  }

  /** Varies a style while keeping its character (boxes stay closed boxes, squares stay squares). */
  function mutate(st, k, int, pick, chance) {
    const j = () => int(-k, k);
    const groups = ['inner', 'outer'].filter(g => st[g].show && st[g].opacity > 0 && st[g].thickness > 0);
    for (const g of groups) {
      const l = st[g];
      const maxLen = C.LINE_LIMITS[g].len, maxOff = C.LINE_LIMITS[g].off;
      const closedBox = l.length > 0 && l.thickness >= 2 * (l.offset + l.length);
      const blocky = l.thickness >= l.length && l.thickness > 2;
      if (l.length > 0 || !l.unlinked) l.length = clamp(Math.round(l.length) + j(), 1, maxLen);
      if (l.unlinked) l.lengthV = clamp(Math.round(l.lengthV) + j(), 0, maxLen);
      l.offset = clamp(Math.round(l.offset) + j(), 0, maxOff);
      if (closedBox) {
        while (2 * (l.offset + l.length) > 10 && l.offset > 0) l.offset--;
        while (2 * (l.offset + l.length) > 10 && l.length > 1) l.length--;
        l.thickness = 2 * (l.offset + l.length);
      } else if (blocky) {
        l.thickness = clamp(Math.round(l.thickness) + j(), Math.min(10, l.length), 10);
      } else if (chance(0.3)) {
        l.thickness = clamp(Math.round(l.thickness) + j(), 1, 10);
      }
      if (k > 1 && g === 'inner' && !closedBox && chance(0.25)) {
        l.unlinked = !l.unlinked;
        l.lengthV = clamp(l.length + pick([-2, -1, 1, 2, 3]), 1, maxLen);
      }
    }
    if (st.dot) st.dotThickness = clamp(st.dotThickness + (chance(0.5) ? j() : 0), 1, 6);
    if (k > 1) {
      if (groups.length && chance(0.3)) { st.dot = !st.dot; st.dotThickness = clamp(st.dotThickness, 1, 3); }
      if (chance(0.25)) { st.outlines = !st.outlines; st.outlineOpacity = 1; }
      if (!st.outer.show && st.inner.show && chance(0.25)) {
        const i = st.inner, o = st.outer;
        Object.assign(o, { show: true, thickness: clamp(Math.round(i.thickness), 1, 3), length: int(1, 3), lengthV: o.lengthV,
          offset: clamp(Math.round(i.offset + Math.max(i.length, i.unlinked ? i.lengthV : 0)) + int(2, 5), 0, 40),
          opacity: pick([0.6, 1]), movementError: false, firingError: false });
      }
    }
    if (!st.dot && !groups.some(g => st[g].length > 0 || (st[g].unlinked && st[g].lengthV > 0))) { st.dot = true; st.dotThickness = 2; }
  }

  const CUSTOM_COLORS = [
    ['Mint', '7CFFC4'], ['Hot Pink', 'FF5CF0'], ['Amber', 'FFB000'], ['Sky', '5CC8FF'], ['Lime', 'C6FF3D'],
    ['Coral', 'FF7A5C'], ['Lavender', 'B48CFF'], ['Aqua', '3DFFE0'], ['Gold', 'FFD84D'], ['Orange', 'FF8A00'],
  ];

  function applyColor(st, color, rand, pick, chance) {
    if (typeof color === 'number' && color >= 0 && color <= 7) {
      C.setColor(st, color);
      return C.PRESET_COLORS[color].name;
    }
    if (color === 'custom' || (color !== 'preset' && chance(0.3))) {
      const [name, hex] = pick(CUSTOM_COLORS);
      C.setColor(st, hex);
      return name;
    }
    // weighted towards colours that stand out on most maps
    const i = pick([5, 5, 5, 1, 1, 4, 4, 6, 6, 0, 2, 7]);
    C.setColor(st, i);
    return C.PRESET_COLORS[i].name;
  }

  return { STYLES, SIZES, VARIATIONS, presetPool, generate };
});
