/*
 * Crosshair Forge — VALORANT crosshair profile code codec.
 *
 * Grammar (community reverse-engineered; Riot does not publish it):
 *   "0" version token, then key;value pairs. Bare "P" / "A" / "S" switch to the Primary / ADS / Sniper section.
 *   Pairs before the first marker are General settings. Keys equal to the game default are omitted.
 *   Numbers have at most 3 decimals ("0.374", "1"); colours are "RRGGBBAA".
 *   The game exports "A" only with s;1 + p;0, and "S" only with s;1.
 *
 * Key table, defaults, ranges and key order cross-checked against two independent open-source implementations and
 * real in-game exports (see README "Code format reference").
 *
 * Works in the browser (window.VCodec) and in Node (require('./codec.js')).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VCodec = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** In-game colour presets, code "c" 0–7. 8 = custom colour from "u". */
  const PRESET_COLORS = [
    { name: 'White', hex: 'FFFFFF' },
    { name: 'Green', hex: '00FF00' },
    { name: 'Yellow Green', hex: '7FFF00' },
    { name: 'Green Yellow', hex: 'DFFF00' },
    { name: 'Yellow', hex: 'FFFF00' },
    { name: 'Cyan', hex: '00FFFF' },
    { name: 'Pink', hex: 'FF00FF' },
    { name: 'Red', hex: 'FF0000' },
  ];
  const CUSTOM = 8;

  // ---------------------------------------------------------------------------------------------
  // Field tables (single source of truth for decode, encode, UI ranges and the code inspector)
  // ---------------------------------------------------------------------------------------------

  /** General (before the first section marker). */
  const GENERAL_FIELDS = [
    { key: 'p', prop: 'usePrimaryForAds', type: 'bool', def: true, label: 'ADS: Copy Primary Crosshair' },
    { key: 'c', prop: 'overrideAllPrimary', type: 'bool', def: false, label: 'Override All Primary Crosshairs With My Primary Crosshair' },
    { key: 's', prop: 'advanced', type: 'bool', def: false, label: 'Use Advanced Options' },
  ];

  /** Primary / ADS style fields, in the game's export order ("c", "u", "b" are colour keys handled specially). */
  const STYLE_FIELDS = [
    { key: 'c', prop: 'colorIndex', type: 'color', def: 0, min: 0, max: 8, label: 'Crosshair Color (preset index, 8 = custom)' },
    { key: 'u', prop: 'customHex', type: 'hex', def: 'FFFFFFFF', label: 'Custom Color (RRGGBBAA)' },
    { key: 'h', prop: 'outlines', type: 'bool', def: true, label: 'Outlines' },
    { key: 't', prop: 'outlineThickness', type: 'int', def: 1, min: 1, max: 6, label: 'Outline Thickness' },
    { key: 'o', prop: 'outlineOpacity', type: 'num', def: 0.5, min: 0, max: 1, label: 'Outline Opacity' },
    { key: 'd', prop: 'dot', type: 'bool', def: false, label: 'Center Dot' },
    { key: 'b', prop: 'useCustomColor', type: 'flag', def: false, label: 'Use Custom Color' },
    { key: 'z', prop: 'dotThickness', type: 'int', def: 2, min: 1, max: 6, label: 'Center Dot Thickness' },
    { key: 'a', prop: 'dotOpacity', type: 'num', def: 1, min: 0, max: 1, label: 'Center Dot Opacity' },
    { key: 'f', prop: 'fade', type: 'bool', def: true, label: 'Fade Crosshair With Firing Error' },
    { key: 's', prop: 'showSpectated', type: 'bool', def: true, label: "Show Spectated Player's Crosshair" },
    { key: 'm', prop: 'overrideFiringOffset', type: 'bool', def: false, label: 'Override Firing Error Offset With Crosshair Offset' },
  ];

  /** Line fields (prefix "0" inner, "1" outer), in export order. Ranges differ per group (see LINE_LIMITS). */
  const LINE_FIELDS = [
    { k: 'b', prop: 'show', type: 'bool', label: 'Show Lines' },
    { k: 't', prop: 'thickness', type: 'int', min: 0, max: 10, label: 'Line Thickness' },
    { k: 'l', prop: 'length', type: 'int', min: 0, max: 'len', label: 'Line Length' },
    { k: 'v', prop: 'lengthV', type: 'int', min: 0, max: 'len', label: 'Vertical Line Length' },
    { k: 'g', prop: 'unlinked', type: 'bool', label: 'Separate Vertical Length' },
    { k: 'o', prop: 'offset', type: 'num', min: 0, max: 'off', label: 'Line Offset' },
    { k: 'a', prop: 'opacity', type: 'num', min: 0, max: 1, label: 'Line Opacity' },
    { k: 'm', prop: 'movementError', type: 'bool', label: 'Movement Error' },
    { k: 's', prop: 'movementMult', type: 'num', min: 0, max: 3, label: 'Movement Error Multiplier' },
    { k: 'f', prop: 'firingError', type: 'bool', label: 'Firing Error' },
    { k: 'e', prop: 'firingMult', type: 'num', min: 0, max: 3, label: 'Firing Error Multiplier' },
  ];
  const LINE_LIMITS = { inner: { len: 20, off: 20 }, outer: { len: 10, off: 40 } };
  const LINE_DEFAULTS = {
    inner: { show: true, thickness: 2, length: 6, lengthV: 6, unlinked: false, offset: 3, opacity: 0.8, movementError: false, movementMult: 1, firingError: true, firingMult: 1 },
    outer: { show: true, thickness: 2, length: 2, lengthV: 2, unlinked: false, offset: 10, opacity: 0.35, movementError: true, movementMult: 1, firingError: true, firingMult: 1 },
  };

  /** Sniper scope centre dot, in export order. */
  const SNIPER_FIELDS = [
    { key: 'd', prop: 'show', type: 'bool', def: true, label: 'Display Center Dot' },
    { key: 'b', prop: 'useCustomColor', type: 'flag', def: false, label: 'Use Custom Color' },
    { key: 'c', prop: 'colorIndex', type: 'color', def: 7, min: 0, max: 8, label: 'Center Dot Color (preset index, 8 = custom)' },
    { key: 't', prop: 'customHex', type: 'hex', def: 'FFFFFFFF', label: 'Custom Center Dot Color (RRGGBBAA)' },
    { key: 's', prop: 'size', type: 'num', def: 1, min: 0, max: 4, label: 'Center Dot Thickness' },
    { key: 'o', prop: 'opacity', type: 'num', def: 0.75, min: 0, max: 1, label: 'Center Dot Opacity' },
  ];

  function lineFieldsFor(group) {
    const lim = LINE_LIMITS[group], def = LINE_DEFAULTS[group], pre = group === 'inner' ? '0' : '1';
    return LINE_FIELDS.map(f => Object.assign({}, f, {
      key: pre + f.k, group, def: def[f.prop],
      max: f.max === 'len' ? lim.len : f.max === 'off' ? lim.off : f.max,
      label: (group === 'inner' ? 'Inner ' : 'Outer ') + f.label,
    }));
  }
  const INNER_FIELDS = lineFieldsFor('inner');
  const OUTER_FIELDS = lineFieldsFor('outer');
  const ALL_STYLE_FIELDS = STYLE_FIELDS.concat(INNER_FIELDS, OUTER_FIELDS);

  // ---------------------------------------------------------------------------------------------
  // Defaults
  // ---------------------------------------------------------------------------------------------

  function defaultStyle() {
    const s = {};
    for (const f of STYLE_FIELDS) s[f.prop] = f.def;
    s.inner = Object.assign({}, LINE_DEFAULTS.inner);
    s.outer = Object.assign({}, LINE_DEFAULTS.outer);
    return s;
  }

  function defaultSniper() {
    const s = {};
    for (const f of SNIPER_FIELDS) s[f.prop] = f.def;
    return s;
  }

  /** VALORANT's factory profile — the code "0". */
  function defaultProfile() {
    const p = { general: {}, primary: defaultStyle(), ads: defaultStyle(), sniper: defaultSniper(), extras: emptyExtras() };
    for (const f of GENERAL_FIELDS) p.general[f.prop] = f.def;
    return p;
  }

  function emptyExtras() {
    return { unknownKeys: { G: [], P: [], A: [], S: [] }, unknownSections: [], keepAds: false, keepSniper: false };
  }

  const clone = o => JSON.parse(JSON.stringify(o));

  // ---------------------------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------------------------

  /** VALORANT's number format: up to 3 decimals, no trailing zeros ("0.374", "1"). */
  function fmt(v) {
    let s = (Math.round(v * 1000) / 1000).toFixed(3).replace(/\.?0+$/, '');
    if (s === '-0' || s === '') s = '0';
    return s;
  }

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const NUM_RE = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

  /** Normalises "#rrggbb", "rrggbb" or "rrggbbaa" to "RRGGBBAA"; null if invalid. */
  function normHex(v) {
    if (typeof v !== 'string') return null;
    const h = v.trim().replace(/^#/, '');
    if (!/^[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(h)) return null;
    return (h.length === 6 ? h + 'FF' : h).toUpperCase();
  }

  /** Effective RGBA colour of a style or sniper dot: { hex: 'RRGGBB', alpha: 0..1, custom: bool }. */
  function effectiveColor(st) {
    const custom = st.colorIndex === CUSTOM || st.useCustomColor;
    if (custom) {
      const h = normHex(st.customHex) || 'FFFFFFFF';
      return { hex: h.slice(0, 6), alpha: parseInt(h.slice(6, 8), 16) / 255, custom: true };
    }
    return { hex: PRESET_COLORS[clamp(st.colorIndex | 0, 0, 7)].hex, alpha: 1, custom: false };
  }

  /** Sets a style / sniper colour the way the in-game picker does. `hexOrIndex`: preset index 0–7 or a hex string. */
  function setColor(st, hexOrIndex) {
    if (typeof hexOrIndex === 'number') {
      st.colorIndex = clamp(hexOrIndex | 0, 0, 7);
      st.useCustomColor = false; // the stale custom hex stays stored, like the game
      return;
    }
    const h = normHex(hexOrIndex);
    if (!h) return;
    st.colorIndex = CUSTOM;
    st.useCustomColor = true;
    st.customHex = h;
  }

  // ---------------------------------------------------------------------------------------------
  // Decode
  // ---------------------------------------------------------------------------------------------

  const isMarker = t => /^[A-Z]{1,16}$/.test(t);

  /**
   * Parses a profile code.
   * Returns { ok: true, profile, warnings: [string], tokens: [{section, key, value, field, note}] }
   * or { ok: false, error: string }.
   * Keys may come in any order; a repeated key wins last; out-of-range numbers are clamped (with a warning);
   * unknown keys and sections are preserved and re-emitted by encode().
   */
  function decode(input) {
    if (typeof input !== 'string') return fail('Paste a crosshair code.');
    const code = input.trim();
    if (!code) return fail('Paste a crosshair code.');
    if (code.length > 2000) return fail('That is far too long to be a crosshair code.');
    const tok = code.split(';').map(t => t.trim());
    while (tok.length && tok[tok.length - 1] === '') tok.pop();
    if (tok[0] !== '0') return fail('VALORANT crosshair codes start with "0;" — for example 0;P;c;5;h;0;0l;4;0o;2;0a;1;0f;0;1b;0');

    const extras = emptyExtras();
    const sec = { G: {}, P: {}, A: {}, S: {} };
    const tokens = [];
    const warnings = [];
    let cur = 'G', unknown = null, hadA = false, hadS = false;

    for (let i = 1; i < tok.length;) {
      const t = tok[i];
      if (isMarker(t)) {
        if (t === 'P' || t === 'A' || t === 'S') {
          cur = t; unknown = null; hadA = hadA || t === 'A'; hadS = hadS || t === 'S';
        } else {
          unknown = { marker: t, tokens: [] };
          extras.unknownSections.push(unknown);
          warnings.push(`Unknown section "${t}" — kept as-is (VALORANT ignores sections it doesn't know).`);
        }
        tokens.push({ section: t, key: t, value: null, marker: true });
        i++;
        continue;
      }
      if (unknown) {
        // Verbatim: key;value pairs, or a lone token (e.g. the community NAME;"…" extension).
        unknown.tokens.push(t);
        i++;
        if (i < tok.length && !t.startsWith('"') && !['P', 'A', 'S'].includes(tok[i])) unknown.tokens.push(tok[i++]);
        continue;
      }
      if (t === '' ) return fail(`Empty token at position ${i + 1} — check for a doubled ";".`);
      if (t.length > 3) return fail(`"${t}" is not a valid key (position ${i + 1}). The code may be cut off or mangled.`);
      if (i + 1 >= tok.length) return fail(`Key "${t}" has no value — the code looks cut off.`);
      const v = tok[i + 1];
      if (Object.prototype.hasOwnProperty.call(sec[cur], t)) warnings.push(`Key "${t}" appears twice in ${sectionName(cur)} — the last value wins.`);
      const field = fieldFor(cur, t);
      if (field) sec[cur][t] = v;
      else {
        extras.unknownKeys[cur].push([t, v]);
        warnings.push(`Unknown key "${t}" in ${sectionName(cur)} — kept as-is.`);
      }
      tokens.push({ section: cur, key: t, value: v, field: field || null });
      i += 2;
    }

    const p = defaultProfile();
    p.extras = extras;
    readFields(sec.G, GENERAL_FIELDS, p.general, warnings, 'General', tokens, 'G');
    readStyle(sec.P, p.primary, warnings, 'Primary', tokens, 'P');
    readStyle(sec.A, p.ads, warnings, 'ADS', tokens, 'A');
    readFields(sec.S, SNIPER_FIELDS, p.sniper, warnings, 'Sniper', tokens, 'S');
    if (p.sniper.colorIndex === CUSTOM) p.sniper.useCustomColor = true;

    const adsActive = p.general.advanced && !p.general.usePrimaryForAds;
    extras.keepAds = hadA && !adsActive;
    extras.keepSniper = hadS && !p.general.advanced;
    if (extras.keepAds) warnings.push(p.general.advanced
      ? 'This code has an ADS section, but "Copy Primary Crosshair" is on (no p;0), so VALORANT ignores it.'
      : 'This code has an ADS section, but "Use Advanced Options" is off (no s;1), so VALORANT ignores it.');
    if (extras.keepSniper) warnings.push('This code has a Sniper section, but "Use Advanced Options" is off (no s;1), so VALORANT ignores it.');

    return { ok: true, profile: p, warnings, tokens };

    function fail(error) { return { ok: false, error }; }
  }

  function sectionName(s) { return { G: 'General', P: 'Primary', A: 'ADS', S: 'Sniper' }[s] || s; }

  function fieldFor(section, key) {
    const list = section === 'G' ? GENERAL_FIELDS : section === 'S' ? SNIPER_FIELDS : ALL_STYLE_FIELDS;
    return list.find(f => f.key === key) || null;
  }

  function readStyle(d, st, warnings, where, tokens, sec) {
    readFields(d, STYLE_FIELDS, st, warnings, where, tokens, sec);
    readFields(d, INNER_FIELDS, st.inner, warnings, where, tokens, sec);
    readFields(d, OUTER_FIELDS, st.outer, warnings, where, tokens, sec);
    if (st.colorIndex === CUSTOM) st.useCustomColor = true;
  }

  /** Reads `fields` from dictionary `d` into `target`, annotating the matching token with a note. */
  function readFields(d, fields, target, warnings, where, tokens, sec) {
    for (const f of fields) {
      if (!Object.prototype.hasOwnProperty.call(d, f.key)) continue;
      const raw = d[f.key];
      const tokRef = tokens.filter(t => t.section === sec && t.key === f.key).pop();
      const note = msg => { warnings.push(`${where} ${f.label} (${f.key}): ${msg}`); if (tokRef) tokRef.note = msg; };
      if (f.type === 'hex') {
        const h = normHex(raw);
        if (h) target[f.prop] = h; else note(`"${raw}" is not a valid RRGGBBAA colour — ignored.`);
        continue;
      }
      if (!NUM_RE.test(raw)) { note(`"${raw}" is not a number — ignored, using the default.`); continue; }
      let v = Number(raw);
      if (f.type === 'bool' || f.type === 'flag') {
        if (v !== 0 && v !== 1) note(`expected 0 or 1, got ${raw} — treated as ${v !== 0 ? 1 : 0}.`);
        target[f.prop] = v !== 0;
        continue;
      }
      const isInt = f.type === 'int' || f.type === 'color';
      let r = isInt ? Math.round(v) : Math.round(v * 1000) / 1000;
      if (isInt && r !== v) note(`VALORANT only uses whole numbers here — ${raw} becomes ${r}.`);
      const c = clamp(r, f.min, f.max);
      if (c !== r) note(`${fmt(r)} is outside the in-game range ${f.min}–${f.max} — VALORANT clamps it to ${fmt(c)}.`);
      target[f.prop] = c;
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Encode
  // ---------------------------------------------------------------------------------------------

  /** Canonical code in VALORANT's own key order, omitting defaults, values clamped to in-game ranges. */
  function encode(profile) {
    const p = profile;
    const x = p.extras || emptyExtras();
    const out = ['0'];
    const unknown = s => { for (const [k, v] of (x.unknownKeys[s] || [])) out.push(k, v); };

    const g = p.general;
    if (!g.usePrimaryForAds) out.push('p', '0');
    if (g.overrideAllPrimary) out.push('c', '1');
    if (g.advanced) out.push('s', '1');
    unknown('G');

    const prim = styleTokens(p.primary);
    if (prim.length || (x.unknownKeys.P || []).length) { out.push('P', ...prim); unknown('P'); }

    if ((g.advanced && !g.usePrimaryForAds) || x.keepAds) {
      const ads = styleTokens(p.ads);
      if (ads.length || (x.unknownKeys.A || []).length) { out.push('A', ...ads); unknown('A'); }
    }

    if (g.advanced || x.keepSniper) {
      const sn = sniperTokens(p.sniper);
      if (sn.length || (x.unknownKeys.S || []).length) { out.push('S', ...sn); unknown('S'); }
    }

    for (const s of x.unknownSections) out.push(s.marker, ...s.tokens);
    return out.join(';');
  }

  function styleTokens(st) {
    const t = [];
    const custom = st.colorIndex === CUSTOM || st.useCustomColor;
    const hex = normHex(st.customHex) || 'FFFFFFFF';
    if (custom) t.push('c', '8');
    else if ((st.colorIndex | 0) !== 0) t.push('c', String(clamp(st.colorIndex | 0, 0, 7)));
    if (hex !== 'FFFFFFFF') t.push('u', hex); // the game keeps (and exports) a stale custom hex
    if (!st.outlines) t.push('h', '0');
    num(t, 't', st.outlineThickness, 1, 1, 6, true);
    num(t, 'o', st.outlineOpacity, 0.5, 0, 1, false);
    if (st.dot) t.push('d', '1');
    if (custom) t.push('b', '1');
    num(t, 'z', st.dotThickness, 2, 1, 6, true);
    num(t, 'a', st.dotOpacity, 1, 0, 1, false);
    if (!st.fade) t.push('f', '0');
    if (!st.showSpectated) t.push('s', '0');
    if (st.overrideFiringOffset) t.push('m', '1');
    lineTokens(t, '0', st.inner, 'inner');
    lineTokens(t, '1', st.outer, 'outer');
    return t;
  }

  function lineTokens(t, pre, l, group) {
    const d = LINE_DEFAULTS[group], lim = LINE_LIMITS[group];
    if (l.show !== d.show) t.push(pre + 'b', l.show ? '1' : '0');
    num(t, pre + 't', l.thickness, d.thickness, 0, 10, true);
    num(t, pre + 'l', l.length, d.length, 0, lim.len, true);
    num(t, pre + 'v', l.lengthV, d.lengthV, 0, lim.len, true);
    if (l.unlinked !== d.unlinked) t.push(pre + 'g', l.unlinked ? '1' : '0');
    num(t, pre + 'o', l.offset, d.offset, 0, lim.off, false);
    num(t, pre + 'a', l.opacity, d.opacity, 0, 1, false);
    if (l.movementError !== d.movementError) t.push(pre + 'm', l.movementError ? '1' : '0');
    num(t, pre + 's', l.movementMult, d.movementMult, 0, 3, false);
    if (l.firingError !== d.firingError) t.push(pre + 'f', l.firingError ? '1' : '0');
    num(t, pre + 'e', l.firingMult, d.firingMult, 0, 3, false);
  }

  function sniperTokens(s) {
    const t = [];
    if (!s.show) t.push('d', '0');
    const custom = s.colorIndex === CUSTOM || s.useCustomColor;
    if (custom) t.push('b', '1', 'c', '8');
    else if ((s.colorIndex | 0) !== 7) t.push('c', String(clamp(s.colorIndex | 0, 0, 7)));
    const hex = normHex(s.customHex) || 'FFFFFFFF';
    if (custom && hex !== 'FFFFFFFF') t.push('t', hex);
    num(t, 's', s.size, 1, 0, 4, false);
    num(t, 'o', s.opacity, 0.75, 0, 1, false);
    return t;
  }

  function num(t, key, v, def, lo, hi, integer) {
    let n = Number(v);
    if (!Number.isFinite(n)) return;
    n = clamp(integer ? Math.round(n) : Math.round(n * 1000) / 1000, lo, hi);
    if (Math.abs(n - def) < 1e-6) return;
    t.push(key, fmt(n));
  }

  // ---------------------------------------------------------------------------------------------
  // Profile views (what the game actually draws)
  // ---------------------------------------------------------------------------------------------

  /** True when VALORANT draws the ADS tab while aiming (advanced options on, copy primary off). */
  const adsIsOwn = p => p.general.advanced && !p.general.usePrimaryForAds;

  /** The style drawn in `mode` ('primary' | 'ads'). */
  const styleFor = (p, mode) => (mode === 'ads' && adsIsOwn(p) ? p.ads : p.primary);

  /** The sniper dot drawn in scopes: the Sniper tab with advanced options on, else the default red dot. */
  const sniperFor = p => (p.general.advanced ? p.sniper : defaultSniper());

  /** Semantic diff between two profiles (only what the game reads); [] when identical. */
  function diff(a, b) {
    const out = [];
    const cmp = (path, x, y) => {
      if (x && typeof x === 'object') { for (const k of Object.keys(x)) cmp(path + '.' + k, x[k], y ? y[k] : undefined); return; }
      if (typeof x === 'number' && typeof y === 'number' ? Math.abs(x - y) > 5e-4 : x !== y) out.push(`${path}: ${x} ≠ ${y}`);
    };
    for (const k of ['general', 'primary', 'ads', 'sniper']) cmp(k, a[k], b[k]);
    return out;
  }

  return {
    PRESET_COLORS, CUSTOM, GENERAL_FIELDS, STYLE_FIELDS, INNER_FIELDS, OUTER_FIELDS, SNIPER_FIELDS,
    LINE_DEFAULTS, LINE_LIMITS,
    defaultProfile, defaultStyle, defaultSniper, clone, decode, encode, fmt, normHex,
    effectiveColor, setColor, adsIsOwn, styleFor, sniperFor, diff, fieldFor, sectionName,
  };
});
