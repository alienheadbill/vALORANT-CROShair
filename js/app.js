/* Crosshair Forge — application UI. Depends on VCodec, VRender, VPresets (loaded before this file). */
(function () {
  'use strict';
  const C = window.VCodec, V = window.VRender, LIB = window.VPresets;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  // ------------------------------------------------------------------ storage (never trusted to exist)
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode etc. */ } },
  };
  const K_CURRENT = 'cf.current.v1', K_SAVED = 'cf.saved.v1', K_VIEW = 'cf.view.v1';

  // ------------------------------------------------------------------ state
  let profile = initialProfile();
  let tab = 'primary';
  const view = Object.assign({ mode: 'primary', zoom: 4, bg: 'range', grid: false }, store.get(K_VIEW, {}), { move: 0, fire: 0 });
  let importNotes = [];
  const undoStack = [], redoStack = [];
  let lastSnap = JSON.stringify(profile);
  let snapTimer = null;
  let customBg = null;
  const FIRE_MAX = 20; // px of firing error at 100 %

  function initialProfile() {
    const q = new URLSearchParams(location.search).get('c');
    if (q) {
      const r = C.decode(q);
      if (r.ok) return r.profile;
    }
    const saved = store.get(K_CURRENT, null);
    if (saved && saved.primary && saved.general) {
      const merged = C.defaultProfile();
      deepAssign(merged, saved);
      return merged;
    }
    return C.decode(LIB.PRESETS.find(p => p.name === 'Cyan Compact').code).profile;
  }

  function deepAssign(t, s) {
    for (const k of Object.keys(t)) {
      if (!(k in s)) continue;
      if (t[k] && typeof t[k] === 'object' && !Array.isArray(t[k])) deepAssign(t[k], s[k] || {});
      else if (typeof s[k] === typeof t[k] || (Array.isArray(t[k]) && Array.isArray(s[k]))) t[k] = s[k];
    }
  }

  // ------------------------------------------------------------------ change pipeline
  function changed(opts) {
    opts = opts || {};
    if (opts.rebuild) renderControls();
    renderOutputs();
    store.set(K_CURRENT, profile);
    clearTimeout(snapTimer);
    snapTimer = setTimeout(snapshot, opts.immediate ? 0 : 350);
  }

  function snapshot() {
    const s = JSON.stringify(profile);
    if (s === lastSnap) return;
    undoStack.push(lastSnap);
    if (undoStack.length > 150) undoStack.shift();
    redoStack.length = 0;
    lastSnap = s;
    updateUndoButtons();
  }

  function restore(s) {
    profile = JSON.parse(s);
    lastSnap = s;
    importNotes = [];
    renderControls();
    renderOutputs();
    store.set(K_CURRENT, profile);
    updateUndoButtons();
  }
  function undo() { snapshot(); if (!undoStack.length) return; redoStack.push(lastSnap); restore(undoStack.pop()); }
  function redo() { if (!redoStack.length) return; undoStack.push(lastSnap); restore(redoStack.pop()); }
  function updateUndoButtons() { $('#undoBtn').disabled = !undoStack.length; $('#redoBtn').disabled = !redoStack.length; }

  function loadProfile(p, notes) {
    snapshot();
    profile = p;
    importNotes = notes || [];
    changed({ rebuild: true, immediate: true });
  }

  // ------------------------------------------------------------------ DOM helpers
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'html') el.innerHTML = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(kid));
    return el;
  }

  function sw(on, onToggle, label) {
    return h('button', { class: 'switch', role: 'switch', 'aria-checked': String(!!on), 'aria-label': label, type: 'button', onclick: onToggle });
  }

  /** Toggle row bound to obj()[prop]. */
  function toggleRow(label, obj, prop, help, opts) {
    opts = opts || {};
    const row = h('div', { class: 'row' + (opts.disabled ? ' disabled' : '') + (opts.sub ? ' sub' : '') },
      h('span', { class: 'lbl' }, label),
      sw(obj()[prop], () => { obj()[prop] = !obj()[prop]; changed({ rebuild: true, immediate: true }); }, label));
    if (help) row.append(h('div', { class: 'help' }, help));
    return row;
  }

  /** Slider + number row bound to obj()[prop], using a codec field definition for range/type. */
  function sliderRow(label, field, obj, prop, opts) {
    opts = opts || {};
    const isInt = field.type === 'int';
    const step = opts.step || (isInt ? 1 : field.max <= 1 ? 0.01 : field.max <= 4 ? 0.01 : 1);
    const range = h('input', { type: 'range', min: field.min, max: field.max, step, value: obj()[prop], 'aria-label': label });
    const num = h('input', { type: 'number', class: 'num', min: field.min, max: field.max, step: isInt ? 1 : 'any', value: C.fmt(obj()[prop]), 'aria-label': label + ' value' });
    range.addEventListener('input', () => {
      const v = isInt ? Math.round(+range.value) : Math.round(+range.value * 1000) / 1000;
      obj()[prop] = v;
      num.value = C.fmt(v);
      changed();
    });
    num.addEventListener('change', () => {
      let v = parseFloat(num.value);
      if (!Number.isFinite(v)) v = obj()[prop];
      v = clamp(isInt ? Math.round(v) : Math.round(v * 1000) / 1000, field.min, field.max);
      obj()[prop] = v;
      num.value = C.fmt(v);
      range.value = v;
      changed();
    });
    const row = h('div', { class: 'row slider' + (opts.disabled ? ' disabled' : '') + (opts.sub ? ' sub' : '') }, h('label', {}, label), range, num);
    if (opts.help) row.append(h('div', { class: 'help' }, opts.help));
    return row;
  }

  function group(title, showObj, showProp, ...rows) {
    const off = showObj && !showObj()[showProp];
    const head = h('div', { class: 'group-head' }, h('span', { class: 'group-title' }, title));
    if (showObj) head.append(sw(showObj()[showProp], () => { showObj()[showProp] = !showObj()[showProp]; changed({ rebuild: true, immediate: true }); }, 'Show ' + title));
    return h('div', { class: 'group' + (off ? ' off' : '') }, head, h('div', { class: 'group-body' }, rows));
  }

  /** Colour picker: 8 in-game presets + custom hex. `obj` returns a style or the sniper dot. */
  function colorPicker(obj) {
    const st = obj();
    const eff = C.effectiveColor(st);
    const wrap = h('div', {});
    const sws = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Crosshair color' });
    C.PRESET_COLORS.forEach((c, i) => {
      sws.append(h('button', {
        type: 'button', class: 'swatch' + (!eff.custom && st.colorIndex === i ? ' active' : ''), style: `background:#${c.hex}`,
        title: c.name, 'aria-label': c.name, role: 'radio', 'aria-checked': String(!eff.custom && st.colorIndex === i),
        onclick: () => { C.setColor(obj(), i); changed({ rebuild: true, immediate: true }); },
      }));
    });
    const picker = h('input', { type: 'color', value: '#' + (eff.custom ? eff.hex : (C.normHex(st.customHex) || 'FFFFFFFF').slice(0, 6)), 'aria-label': 'Custom color' });
    picker.addEventListener('input', () => { C.setColor(obj(), picker.value); hex.value = picker.value.slice(1).toUpperCase(); chip.style.background = picker.value; markCustom(); changed(); });
    picker.addEventListener('change', () => changed({ rebuild: true, immediate: true }));
    const custom = h('span', { class: 'swatch custom' + (eff.custom ? ' active' : ''), title: 'Custom color' }, picker);
    sws.append(custom);
    const chip = h('span', { class: 'chip', style: `background:#${eff.hex}` });
    const hex = h('input', { type: 'text', maxlength: 9, value: eff.custom ? eff.hex : '', placeholder: 'Custom hex', spellcheck: 'false', 'aria-label': 'Custom hex color' });
    hex.addEventListener('input', () => {
      const v = hex.value.replace(/[^0-9a-f]/gi, '');
      if (v.length === 6 || v.length === 8) { C.setColor(obj(), v); chip.style.background = '#' + v.slice(0, 6); picker.value = '#' + v.slice(0, 6).toLowerCase(); markCustom(); changed(); }
    });
    hex.addEventListener('change', () => changed({ rebuild: true, immediate: true }));
    function markCustom() { $$('.swatch', sws).forEach(s => s.classList.remove('active')); custom.classList.add('active'); }
    wrap.append(sws, h('div', { class: 'hexrow' }, chip, hex, h('span', {}, eff.custom ? 'Custom color' : C.PRESET_COLORS[st.colorIndex].name)));
    return wrap;
  }

  // ------------------------------------------------------------------ controls panel
  function renderControls() {
    $$('.tabs button').forEach(b => {
      b.classList.toggle('active', b.dataset.tab === tab);
      b.setAttribute('aria-selected', String(b.dataset.tab === tab));
    });
    const el = $('#controls');
    const scroll = el.scrollTop;
    el.innerHTML = '';
    if (tab === 'general') buildGeneral(el);
    else if (tab === 'sniper') buildSniper(el);
    else buildStyle(el, tab);
    el.scrollTop = scroll;
  }

  const G = () => profile.general;
  const P = () => profile.primary;

  function buildGeneral(el) {
    el.append(group('General',
      null, null,
      toggleRow('Use Advanced Options', G, 'advanced', 'Needed for a separate ADS crosshair and your own sniper dot. Off: ADS uses Primary, scopes show the default red dot.'),
      toggleRow("Show Spectated Player's Crosshair", P, 'showSpectated', "When spectating, show their crosshair instead of yours."),
      toggleRow('Fade Crosshair With Firing Error', P, 'fade', 'Lines with firing error fade out as they spread.'),
      toggleRow('Override All Primary Crosshairs With My Primary Crosshair', G, 'overrideAllPrimary', 'Use this crosshair on every primary weapon instead of weapon-specific ones (e.g. shotguns).'),
    ));
    el.append(h('div', { class: 'notice' }, 'Fade and Spectated are stored with the ', h('b', {}, 'Primary'), ' crosshair in the code (keys ', h('code', {}, 'f'), ' and ', h('code', {}, 's'), ' in the P section).'));
  }

  function buildStyle(el, which) {
    const S = () => profile[which];
    const F = k => C.STYLE_FIELDS.find(f => f.key === k);
    const st = S();

    if (which === 'ads') {
      if (!G().advanced) {
        el.append(h('div', { class: 'notice warn' }, h('b', {}, 'Use Advanced Options is off.'), ' VALORANT uses your Primary crosshair when aiming down sights, so these settings are not exported.',
          h('div', {}, h('button', { class: 'btn small', type: 'button', onclick: () => { G().advanced = true; changed({ rebuild: true, immediate: true }); } }, 'Turn on Advanced Options'))));
      }
      el.append(group('ADS', null, null,
        toggleRow('Copy Primary Crosshair', G, 'usePrimaryForAds', 'On: aiming down sights uses your Primary crosshair (code omits p). Off: uses this tab (p;0).')));
      if (G().usePrimaryForAds) {
        el.append(h('div', { class: 'notice' }, 'This tab is not used while ', h('b', {}, 'Copy Primary Crosshair'), ' is on.',
          h('div', {}, h('button', { class: 'btn small', type: 'button', onclick: () => {
            profile.ads = C.clone(profile.primary);
            G().usePrimaryForAds = false; G().advanced = true; view.mode = 'ads';
            changed({ rebuild: true, immediate: true }); syncToolbar();
          } }, 'Start from my Primary & edit ADS'))));
      }
    }

    el.append(group('Crosshair', null, null,
      colorPicker(S),
      toggleRow('Outlines', S, 'outlines'),
      sliderRow('Outline Opacity', F('o'), S, 'outlineOpacity', { disabled: !st.outlines, sub: true }),
      sliderRow('Outline Thickness', F('t'), S, 'outlineThickness', { disabled: !st.outlines, sub: true }),
      toggleRow('Center Dot', S, 'dot'),
      sliderRow('Center Dot Opacity', F('a'), S, 'dotOpacity', { disabled: !st.dot, sub: true }),
      sliderRow('Center Dot Thickness', F('z'), S, 'dotThickness', { disabled: !st.dot, sub: true }),
      toggleRow('Override Firing Error Offset With Crosshair Offset', S, 'overrideFiringOffset', 'Off: lines with firing error rest a little further out in a match (the weapon\'s minimum error). On: they rest exactly at your offset.'),
    ));

    for (const grp of ['inner', 'outer']) {
      const L = () => profile[which][grp];
      const fields = grp === 'inner' ? C.INNER_FIELDS : C.OUTER_FIELDS;
      const F2 = k => fields.find(f => f.k === k);
      const l = L();
      const title = grp === 'inner' ? 'Inner Lines' : 'Outer Lines';
      el.append(group(title, L, 'show',
        sliderRow(title.split(' ')[0] + ' Line Opacity', F2('a'), L, 'opacity'),
        sliderRow(l.unlinked ? 'Horizontal Length' : 'Line Length', F2('l'), L, 'length'),
        toggleRow('Separate Vertical Length', L, 'unlinked', null, { sub: true }),
        l.unlinked ? sliderRow('Vertical Length', F2('v'), L, 'lengthV', { sub: true }) : null,
        sliderRow('Line Thickness', F2('t'), L, 'thickness'),
        sliderRow('Line Offset', F2('o'), L, 'offset', { step: 1 }),
        toggleRow('Movement Error', L, 'movementError'),
        sliderRow('Movement Error Multiplier', F2('s'), L, 'movementMult', { disabled: !l.movementError, sub: true }),
        toggleRow('Firing Error', L, 'firingError'),
        sliderRow('Firing Error Multiplier', F2('e'), L, 'firingMult', { disabled: !l.firingError, sub: true }),
      ));
    }

    const actions = h('div', { class: 'tab-actions' },
      h('button', { class: 'btn ghost small', type: 'button', onclick: () => {
        const keep = { fade: profile[which].fade, showSpectated: profile[which].showSpectated };
        profile[which] = Object.assign(C.defaultStyle(), which === 'primary' ? keep : {});
        changed({ rebuild: true, immediate: true }); toast(`${which === 'ads' ? 'ADS' : 'Primary'} tab reset to VALORANT defaults`);
      } }, 'Reset this tab'));
    if (which === 'ads') actions.append(h('button', { class: 'btn ghost small', type: 'button', onclick: () => { profile.ads = C.clone(profile.primary); changed({ rebuild: true, immediate: true }); toast('Copied Primary into ADS'); } }, 'Copy from Primary'));
    if (which === 'primary' && C.adsIsOwn(profile)) actions.append(h('button', { class: 'btn ghost small', type: 'button', onclick: () => { profile.primary = Object.assign(C.clone(profile.ads), { fade: profile.primary.fade, showSpectated: profile.primary.showSpectated }); changed({ rebuild: true, immediate: true }); toast('Copied ADS into Primary'); } }, 'Copy from ADS'));
    el.append(actions);
  }

  function buildSniper(el) {
    const S = () => profile.sniper;
    const F = k => C.SNIPER_FIELDS.find(f => f.key === k);
    if (!G().advanced) {
      el.append(h('div', { class: 'notice warn' }, h('b', {}, 'Use Advanced Options is off.'), ' Scopes show VALORANT\'s default red dot, so these settings are not exported.',
        h('div', {}, h('button', { class: 'btn small', type: 'button', onclick: () => { G().advanced = true; changed({ rebuild: true, immediate: true }); } }, 'Turn on Advanced Options'))));
    }
    el.append(group('Sniper Center Dot', S, 'show',
      colorPicker(S),
      sliderRow('Center Dot Opacity', F('o'), S, 'opacity'),
      sliderRow('Center Dot Thickness', F('s'), S, 'size', { step: 0.01 }),
    ));
    el.append(h('div', { class: 'notice' }, 'Applies to scoped weapons (Operator, Marshal, Outlaw). Default: red, thickness 1, opacity 0.75.'),
      h('div', { class: 'tab-actions' }, h('button', { class: 'btn ghost small', type: 'button', onclick: () => { profile.sniper = C.defaultSniper(); changed({ rebuild: true, immediate: true }); } }, 'Reset this tab')));
    if (view.mode !== 'sniper') { view.mode = 'sniper'; syncToolbar(); }
  }

  // ------------------------------------------------------------------ outputs
  function renderOutputs() {
    const code = C.encode(profile);
    $('#codeOut').textContent = code;
    $('#codeLen').textContent = `${code.length} characters`;
    renderHints();
    drawPreview();
    // tab dot marks when a gated tab has unused edits
    $$('.tabs button').forEach(b => {
      const t = b.dataset.tab;
      const unused = (t === 'ads' && !C.adsIsOwn(profile) && C.diff(profile.ads, C.defaultStyle()).length > 0)
        || (t === 'sniper' && !G().advanced && C.diff(profile.sniper, C.defaultSniper()).length > 0);
      const has = !!$('.dotmark', b);
      if (unused && !has) b.append(h('span', { class: 'dotmark', title: 'Edited, but not used by VALORANT with the current General settings' }));
      if (!unused && has) $('.dotmark', b).remove();
    });
  }

  function lint(p) {
    const out = [];
    const check = (st, name) => {
      if (V.partRects(st, 0, 0, {}).length === 0) out.push(['warn', `${name} crosshair is invisible — turn on the center dot or lines.`]);
      for (const g of ['inner', 'outer']) {
        const l = st[g], n = `${name} ${g} lines`;
        if (!l.show) continue;
        if (Math.round(l.thickness) === 0) out.push(['warn', `${n}: thickness 0 makes them invisible.`]);
        else if (l.opacity === 0) out.push(['warn', `${n}: opacity 0 makes them invisible.`]);
        else if (Math.round(l.length) === 0 && (!l.unlinked || Math.round(l.lengthV) === 0)) out.push(['info', `${n}: length 0 hides them.`]);
      }
      const col = C.effectiveColor(st);
      if (col.custom && col.alpha < 1) out.push(['info', `${name}: custom colour has ${Math.round(col.alpha * 100)}% alpha.`]);
    };
    check(p.primary, 'Primary');
    if (C.adsIsOwn(p)) check(p.ads, 'ADS');
    if (!C.adsIsOwn(p) && C.diff(p.ads, C.defaultStyle()).length) {
      out.push(['info', p.general.advanced
        ? 'ADS tab edits are not exported because “Copy Primary Crosshair” is on.'
        : 'ADS tab edits are not exported because “Use Advanced Options” is off.']);
    }
    if (!p.general.advanced && C.diff(p.sniper, C.defaultSniper()).length) out.push(['info', 'Sniper tab edits are not exported because “Use Advanced Options” is off.']);
    const x = p.extras || {};
    const unk = Object.values(x.unknownKeys || {}).reduce((n, a) => n + a.length, 0) + (x.unknownSections || []).length;
    if (unk) out.push(['info', `${unk} unknown key(s)/section(s) from the imported code are preserved as-is.`]);
    return out;
  }

  function renderHints() {
    const ul = $('#hints');
    ul.innerHTML = '';
    const items = importNotes.map(n => ['warn', 'Imported code: ' + n]).concat(lint(profile));
    if (!items.some(i => i[0] === 'warn')) items.unshift(['ok', 'Valid VALORANT code — every value is inside the in-game ranges.']);
    for (const [cls, text] of items) ul.append(h('li', { class: cls }, text));
  }

  // ------------------------------------------------------------------ preview canvas
  const cv = $('#preview');
  const game = document.createElement('canvas');
  const BG = [
    ['range', 'Training range'], ['desert', 'Desert wall'], ['jungle', 'Foliage'], ['snow', 'Snow / bright'],
    ['sky', 'Sky'], ['night', 'Night'], ['neon', 'Neon'], ['split', 'Contrast split'], ['dark', 'Flat dark'], ['light', 'Flat light'],
  ];
  const ZOOMS = [1, 2, 4, 8, 12];
  const bgCache = new Map();

  function sizeCanvas(el) {
    el = el || cv;
    const dpr = window.devicePixelRatio || 1;
    let w = Math.round(el.clientWidth * dpr);
    w -= w % 2;
    if (w > 0 && el.width !== w) { el.width = w; el.height = w; }
  }

  /** Draws `prof` onto `canvas` (device pixels) — o: { mode, zoom (device px per game px), bg, grid, move, fire }. */
  function renderScene(canvas, prof, o) {
    const W = canvas.width, H = canvas.height;
    if (!W) return;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(background(o.bg, W, H), 0, 0);
    const z = o.zoom;
    const gw = Math.ceil(W / z / 2) * 2 + 2, gh = Math.ceil(H / z / 2) * 2 + 2;
    if (game.width !== gw || game.height !== gh) { game.width = gw; game.height = gh; }
    const g = game.getContext('2d');
    g.clearRect(0, 0, gw, gh);
    const cx = gw / 2, cy = gh / 2;
    if (o.mode === 'sniper') {
      drawScope(ctx, W, H);
      V.drawSniperDot(g, C.sniperFor(prof), cx, cy);
    } else {
      V.drawStyle(g, C.styleFor(prof, o.mode), cx, cy, { move: o.move || 0, fire: (o.fire || 0) * FIRE_MAX, fade: prof.primary.fade });
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(game, 0, 0, gw, gh, W / 2 - cx * z, H / 2 - cy * z, gw * z, gh * z);
    if (o.grid && z >= 4) drawGrid(ctx, W, H, z);
  }

  function drawPreview() {
    if (!cv.width) sizeCanvas();
    if (!cv.width) return;
    renderScene(cv, profile, view);
    const z = view.zoom;
    const badge = view.mode === 'sniper'
      ? (G().advanced ? 'Sniper scope · your dot' : 'Sniper scope · default red dot (advanced options off)')
      : view.mode === 'ads' ? (C.adsIsOwn(profile) ? 'ADS · own crosshair' : 'ADS · uses Primary') : 'Hip-fire · Primary';
    const dpr = window.devicePixelRatio || 1;
    $('#previewBadge').textContent = `${badge} · ${z === 1 ? 'actual size' : z + '× zoom'}${dpr !== 1 && z === 1 ? ' (1 px = 1 screen px)' : ''}`;
  }

  function drawGrid(ctx, W, H, z) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const ox = (W / 2) % z, oy = (H / 2) % z;
    for (let x = ox; x <= W; x += z) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); }
    for (let y = oy; y <= H; y += z) { ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,70,85,0.35)';
    ctx.beginPath(); ctx.moveTo(W / 2 + 0.5, 0); ctx.lineTo(W / 2 + 0.5, H); ctx.moveTo(0, H / 2 + 0.5); ctx.lineTo(W, H / 2 + 0.5); ctx.stroke();
    ctx.restore();
  }

  function drawScope(ctx, W, H) {
    const r = Math.min(W, H) * 0.47, cx = W / 2, cy = H / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(4,5,6,0.96)';
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(cx, cy, r, 0, Math.PI * 2, true); ctx.fill();
    const lw = Math.max(1, Math.round(W / 500));
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    const gap = r * 0.06;
    ctx.fillRect(cx - r, cy - lw / 2, r - gap, lw); ctx.fillRect(cx + gap, cy - lw / 2, r - gap, lw);
    ctx.fillRect(cx - lw / 2, cy - r, lw, r - gap); ctx.fillRect(cx - lw / 2, cy + gap, lw, r - gap);
    const post = lw * 4;
    ctx.fillRect(cx - r, cy - post / 2, r * 0.55, post); ctx.fillRect(cx + r * 0.45, cy - post / 2, r * 0.55, post);
    ctx.fillRect(cx - post / 2, cy + r * 0.45, post, r * 0.55);
    ctx.strokeStyle = 'rgba(0,0,0,0.9)'; ctx.lineWidth = lw * 3;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  /** Procedural backgrounds (no game assets), cached per size. */
  function background(type, W, H) {
    if (type === 'custom' && customBg) return coverImage(customBg, W, H);
    const key = type + ':' + W + 'x' + H;
    if (bgCache.has(key)) return bgCache.get(key);
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    let seed = 1337;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const grad = (stops, x0, y0, x1, y1) => { const gr = x.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, col]) => gr.addColorStop(o, col)); return gr; };
    const blocks = (cols, rows, colors, jitter) => {
      const bw = W / cols, bh = H / rows;
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        x.fillStyle = colors[Math.floor(rnd() * colors.length)];
        x.globalAlpha = jitter + rnd() * (1 - jitter);
        x.fillRect(i * bw + (j % 2 ? bw / 2 : 0) - bw / 2, j * bh, bw - Math.max(1, W / 400), bh - Math.max(1, W / 400));
      }
      x.globalAlpha = 1;
    };
    switch (type) {
      case 'range':
        x.fillStyle = grad([[0, '#5b6168'], [0.62, '#3e4349'], [0.62, '#2a2e33'], [1, '#1b1e21']], 0, 0, 0, H); x.fillRect(0, 0, W, H);
        x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = Math.max(1, W / 600);
        for (let i = 1; i < 6; i++) { x.beginPath(); x.moveTo(i * W / 6, 0); x.lineTo(i * W / 6, H * 0.62); x.stroke(); }
        x.fillStyle = '#d9a441'; x.fillRect(0, H * 0.6, W, H * 0.02);
        x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(W * 0.12, H * 0.18, W * 0.2, H * 0.3); x.fillRect(W * 0.66, H * 0.22, W * 0.18, H * 0.26);
        break;
      case 'desert':
        x.fillStyle = grad([[0, '#f6e2b8'], [1, '#e2b778']], 0, 0, 0, H); x.fillRect(0, 0, W, H);
        blocks(7, 9, ['#d9ae74', '#cf9f63', '#e3bd86', '#c79459'], 0.55);
        x.fillStyle = 'rgba(120,70,30,.25)'; x.fillRect(0, H * 0.78, W, H * 0.22);
        break;
      case 'jungle':
        x.fillStyle = grad([[0, '#3d5a35'], [1, '#1d2d1b']], 0, 0, 0, H); x.fillRect(0, 0, W, H);
        for (let i = 0; i < 90; i++) { x.fillStyle = ['#4f7a3f', '#2e4b28', '#6b9a4d', '#233a20'][i % 4]; x.globalAlpha = 0.5 + rnd() * 0.5; x.beginPath(); x.ellipse(rnd() * W, rnd() * H, W * (0.03 + rnd() * 0.08), H * (0.02 + rnd() * 0.05), rnd() * 3, 0, Math.PI * 2); x.fill(); }
        x.globalAlpha = 1;
        break;
      case 'snow':
        x.fillStyle = grad([[0, '#f4f8fb'], [0.55, '#dfe8ef'], [1, '#c6d3dd']], 0, 0, 0, H); x.fillRect(0, 0, W, H);
        blocks(5, 6, ['#ffffff', '#eef3f7', '#dde6ed'], 0.6);
        break;
      case 'sky':
        x.fillStyle = grad([[0, '#4f95e8'], [0.6, '#b8dcff'], [0.6, '#8d8f7c'], [1, '#5f6152']], 0, 0, 0, H); x.fillRect(0, 0, W, H);
        x.fillStyle = 'rgba(255,255,255,.75)';
        for (let i = 0; i < 6; i++) { x.beginPath(); x.ellipse(rnd() * W, H * (0.1 + rnd() * 0.35), W * (0.08 + rnd() * 0.1), H * 0.03, 0, 0, Math.PI * 2); x.fill(); }
        break;
      case 'night':
        x.fillStyle = grad([[0, '#141a33'], [1, '#07090f']], 0, 0, 0, H); x.fillRect(0, 0, W, H);
        blocks(6, 8, ['#1a2140', '#0f1428', '#232c52'], 0.5);
        break;
      case 'neon':
        x.fillStyle = grad([[0, '#2a0f3d'], [0.5, '#6d1e6b'], [1, '#e0457b']], 0, 0, W, H); x.fillRect(0, 0, W, H);
        x.fillStyle = 'rgba(0,255,230,.12)';
        for (let i = 0; i < 8; i++) x.fillRect(0, rnd() * H, W, H * 0.01);
        break;
      case 'split':
        x.fillStyle = '#f2f2f2'; x.fillRect(0, 0, W / 2, H);
        x.fillStyle = '#0b0b0b'; x.fillRect(W / 2, 0, W / 2, H);
        x.fillStyle = '#7a7a7a'; x.fillRect(0, H * 0.75, W, H * 0.25);
        break;
      case 'light':
        x.fillStyle = '#c9c2b2'; x.fillRect(0, 0, W, H); break;
      default:
        x.fillStyle = '#1b1e1f'; x.fillRect(0, 0, W, H);
    }
    bgCache.set(key, c);
    if (bgCache.size > 24) bgCache.delete(bgCache.keys().next().value);
    return c;
  }

  function coverImage(img, W, H) {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    // centre crop: the screenshot's centre is where the crosshair goes
    const s = Math.max(W / img.width, H / img.height);
    const w = img.width * s, hh = img.height * s;
    x.drawImage(img, (W - w) / 2, (H - hh) / 2, w, hh);
    return c;
  }

  /** Renders a profile to a thumbnail canvas (auto-fit zoom). */
  function thumb(canvas, prof, mode) {
    const dpr = window.devicePixelRatio || 1;
    const W = Math.round((canvas.clientWidth || 260) * dpr), H = Math.round((canvas.clientHeight || 146) * dpr);
    canvas.width = W - W % 2; canvas.height = H - H % 2;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1d2125'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    const g = document.createElement('canvas');
    let z, draw;
    if (mode === 'sniper') {
      const dot = C.sniperFor(prof);
      z = clamp(Math.floor(Math.min(canvas.width, canvas.height) * 0.3 / Math.max(2, dot.size * 2.5)), 1, 10);
      draw = (gc, cx, cy) => V.drawSniperDot(gc, dot, cx, cy);
    } else {
      const st = C.styleFor(prof, mode || 'primary');
      const ext = Math.max(3, V.extent(st, {}));
      z = clamp(Math.floor(Math.min(canvas.width, canvas.height) * 0.42 / ext), 1, 10);
      draw = (gc, cx, cy) => V.drawStyle(gc, st, cx, cy, {});
    }
    g.width = Math.ceil(canvas.width / z / 2) * 2 + 2; g.height = Math.ceil(canvas.height / z / 2) * 2 + 2;
    const gc = g.getContext('2d');
    draw(gc, g.width / 2, g.height / 2);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(g, canvas.width / 2 - (g.width / 2) * z, canvas.height / 2 - (g.height / 2) * z, g.width * z, g.height * z);
  }

  // ------------------------------------------------------------------ toolbar
  function buildToolbar() {
    const zs = $('#zoomSeg');
    ZOOMS.forEach(z => zs.append(h('button', { 'data-zoom': z, type: 'button', title: z === 1 ? 'Actual size: 1 crosshair pixel = 1 screen pixel' : `${z}× zoom` }, z === 1 ? '1× real' : z + '×')));
    const sel = $('#bgSelect');
    BG.forEach(([id, name]) => sel.append(h('option', { value: id }, name)));
    sel.append(h('option', { value: 'custom', disabled: true, id: 'bgCustomOpt' }, 'Your screenshot'));
    $('#modeSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; view.mode = b.dataset.mode; syncToolbar(); drawPreview(); });
    zs.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; view.zoom = +b.dataset.zoom; syncToolbar(); drawPreview(); });
    sel.addEventListener('change', () => { view.bg = sel.value; syncToolbar(); drawPreview(); });
    $('#gridToggle').addEventListener('change', e => { view.grid = e.target.checked; syncToolbar(); drawPreview(); });
    $('#bgFile').addEventListener('change', e => {
      const f = e.target.files[0];
      if (!f) return;
      const img = new Image();
      img.onload = () => { customBg = img; $('#bgCustomOpt').disabled = false; view.bg = 'custom'; syncToolbar(); drawPreview(); toast('Screenshot loaded — it never leaves your device'); };
      img.onerror = () => toast('Could not read that image');
      img.src = URL.createObjectURL(f);
      e.target.value = '';
    });
    const sm = $('#simMove'), sf = $('#simFire');
    sm.addEventListener('input', () => { view.move = sm.value / 100; drawPreview(); });
    sf.addEventListener('input', () => { view.fire = sf.value / 100; drawPreview(); });
    $('#sprayBtn').addEventListener('click', () => animate('fire', sf));
    $('#strafeBtn').addEventListener('click', () => animate('move', sm));
  }

  let anim = null;
  function animate(prop, slider) {
    if (anim) cancelAnimationFrame(anim);
    const t0 = performance.now(), dur = 1800;
    const step = now => {
      const t = (now - t0) / dur;
      // ramp up over the first 55 %, recover over the rest
      const v = t < 0.55 ? Math.min(1, t / 0.4) : Math.max(0, 1 - (t - 0.55) / 0.45);
      view[prop] = t >= 1 ? 0 : v;
      slider.value = Math.round(view[prop] * 100);
      drawPreview();
      anim = t < 1 ? requestAnimationFrame(step) : null;
    };
    anim = requestAnimationFrame(step);
  }

  function syncToolbar() {
    $$('#modeSeg button').forEach(b => b.classList.toggle('active', b.dataset.mode === view.mode));
    $$('#zoomSeg button').forEach(b => b.classList.toggle('active', +b.dataset.zoom === view.zoom));
    if (view.bg === 'custom' && !customBg) view.bg = 'range';
    $('#bgSelect').value = view.bg;
    $('#gridToggle').checked = view.grid;
    store.set(K_VIEW, { mode: view.mode, zoom: view.zoom, bg: view.bg === 'custom' ? 'range' : view.bg, grid: view.grid });
  }

  // ------------------------------------------------------------------ actions
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => t.classList.remove('show'), 1900);
  }

  /** Clipboard API → hidden textarea + execCommand → select `selectEl` so the user can press Ctrl/Cmd+C. */
  function copy(text, okMsg, selectEl) {
    const done = () => toast(okMsg || 'Copied');
    const manual = () => {
      const el = selectEl || $('#codeOut');
      if (el && el.textContent === text) {
        const range = document.createRange(); range.selectNodeContents(el);
        const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
      }
      toast('Copy blocked by the browser — the code is selected, press Ctrl+C (Cmd+C on Mac)');
    };
    const fallback = () => {
      try {
        const ta = h('textarea', { style: 'position:fixed;left:-9999px;top:0' });
        ta.value = text; document.body.append(ta); ta.select();
        const ok = document.execCommand('copy'); ta.remove();
        ok ? done() : manual();
      } catch (e) { manual(); }
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
  }

  function shareLink(code) {
    const base = location.href.split('#')[0].split('?')[0];
    return `${base}?c=${encodeURIComponent(code)}#/editor`;
  }

  function randomize() {
    if (window.VGen) {
      const p = C.clone(profile);
      const g = window.VGen.generate({});
      p.primary = g.profile.primary;
      loadProfile(p);
      toast('Rolled: ' + g.name);
      return;
    }
    const r = (a, b) => Math.round(a + Math.random() * (b - a));
    const pick = a => a[r(0, a.length - 1)];
    const p = C.clone(profile);
    const st = Object.assign(C.defaultStyle(), { fade: p.primary.fade, showSpectated: p.primary.showSpectated });
    if (Math.random() < 0.25) C.setColor(st, '#' + [0, 0, 0].map(() => r(40, 255).toString(16).padStart(2, '0')).join(''));
    else C.setColor(st, pick([0, 1, 1, 4, 5, 5, 6, 7]));
    st.outlines = Math.random() < 0.35;
    st.outlineOpacity = pick([0.5, 0.8, 1]);
    const kind = pick(['cross', 'cross', 'cross', 'dot', 'box', 'dynamic']);
    st.outer.show = false;
    st.inner.opacity = 1; st.inner.firingError = false;
    if (kind === 'dot') {
      st.dot = true; st.dotThickness = r(1, 4); st.inner.show = false;
    } else if (kind === 'box') {
      st.inner.length = r(1, 2); st.inner.offset = r(1, 3);
      st.inner.thickness = 2 * (st.inner.offset + st.inner.length);
      st.dot = Math.random() < 0.4; st.dotThickness = r(1, 2);
    } else {
      st.inner.thickness = r(1, 3); st.inner.length = r(2, 6); st.inner.offset = r(0, 3);
      if (Math.random() < 0.2) { st.inner.unlinked = true; st.inner.lengthV = clamp(st.inner.length + r(-2, 3), 0, 20); }
      st.dot = Math.random() < 0.45; st.dotThickness = r(1, 2);
      if (kind === 'dynamic') { st.outer.show = true; st.outer.length = r(1, 3); st.outer.offset = r(6, 12); st.outer.opacity = pick([0.5, 0.8, 1]); st.outer.thickness = r(1, 2); }
    }
    p.primary = st;
    loadProfile(p);
  }

  function openSave(code, defName) {
    const d = $('#saveDialog');
    const name = $('#saveName');
    name.value = defName || 'My crosshair';
    d.returnValue = '';
    const onClose = () => {
      d.removeEventListener('close', onClose);
      if (d.returnValue !== 'ok' || !name.value.trim()) return;
      const list = store.get(K_SAVED, []);
      list.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: name.value.trim().slice(0, 60), code, created: new Date().toISOString() });
      store.set(K_SAVED, list);
      updateSavedCount();
      toast(`Saved “${name.value.trim()}”`);
    };
    d.addEventListener('close', onClose);
    if (typeof d.showModal === 'function') { d.showModal(); name.select(); }
    else { const n = window.prompt('Name', name.value); if (n) { name.value = n; d.returnValue = 'ok'; onClose(); } }
  }

  function importFromInput() {
    const raw = $('#importInput').value.trim();
    const err = $('#importError');
    if (!raw) return;
    // accept a pasted share link too
    let code = raw;
    try { const u = new URL(raw); if (u.searchParams.get('c')) code = u.searchParams.get('c'); } catch (e) { /* not a URL */ }
    const r = C.decode(code);
    if (!r.ok) { err.textContent = r.error; err.hidden = false; return; }
    err.hidden = true;
    $('#importInput').value = '';
    loadProfile(r.profile, r.warnings);
    toast(r.warnings.length ? `Loaded with ${r.warnings.length} note(s)` : 'Crosshair loaded');
  }

  // ------------------------------------------------------------------ generator (home page)
  const GEN = window.VGen;
  const K_GEN = 'cf.gen.v1';
  const genOpts = Object.assign({ style: 'any', size: 'any', color: 'any', preset: 'any', variation: 'light', bg: 'range', zoom: 'fit' }, store.get(K_GEN, {}));
  const genCanvas = $('#genCanvas');
  let genCur = null;          // { code, name, basedOn }
  const genHist = [];         // most recent first
  let rolling = false;

  function genSetCurrent(g, addToHistory) {
    genCur = { code: C.encode(g.profile), name: g.name, basedOn: g.basedOn || null };
    if (addToHistory) {
      genHist.unshift(genCur);
      if (genHist.length > 12) genHist.pop();
    }
  }

  function buildGenOptions() {
    const chipRow = (el, items, key, after) => {
      el.innerHTML = '';
      for (const it of items) {
        el.append(h('button', { type: 'button', class: (genOpts[key] === it.id ? 'active' : '') + (it.label ? '' : ' swatch-chip'), title: it.title || null, 'aria-label': it.title || null,
          onclick: () => { genOpts[key] = it.id; store.set(K_GEN, genOpts); buildGenOptions(); if (after) after(); } }, it.dot ? h('span', { class: 'cdot', style: `background:${it.dot}` }) : null, it.label));
      }
    };
    chipRow($('#genStyle'), GEN.STYLES, 'style');
    const presetMode = genOpts.style === 'preset';
    $('#genSize').closest('.opt').hidden = presetMode;
    chipRow($('#genSize'), GEN.SIZES, 'size');
    chipRow($('#genColor'), [{ id: 'any', label: 'Any' }]
      .concat(C.PRESET_COLORS.map((c, i) => ({ id: i, label: '', dot: '#' + c.hex, title: c.name })))
      .concat([{ id: 'custom', label: 'Custom', dot: 'conic-gradient(red,yellow,lime,cyan,blue,magenta,red)' }]), 'color');

    // preset picker + variation, only for "From a preset"
    let pr = $('#genPresetOpt');
    if (!pr) {
      pr = h('div', { class: 'opt', id: 'genPresetOpt' }, h('span', { class: 'label' }, 'Preset'),
        h('div', { class: 'preset-pick' }, h('select', { id: 'genPreset', 'aria-label': 'Preset to start from' }), h('div', { class: 'chips', id: 'genVar' })));
      $('#genSize').closest('.opt').after(pr);
      const sel = $('#genPreset', pr);
      sel.append(h('option', { value: 'any' }, 'Any preset'));
      const cats = Object.fromEntries(LIB.CATEGORIES.map(c => [c.id, c.label]));
      const groups = {};
      for (const p of GEN.presetPool()) (groups[p.cat] = groups[p.cat] || []).push(p);
      for (const [cat, list] of Object.entries(groups)) sel.append(h('optgroup', { label: cats[cat] || cat }, list.map(p => h('option', { value: p.name }, p.name))));
      sel.addEventListener('change', () => { genOpts.preset = sel.value; store.set(K_GEN, genOpts); roll(); });
    }
    pr.hidden = !presetMode;
    $('#genPreset').value = genOpts.preset;
    if ($('#genPreset').value !== genOpts.preset) { genOpts.preset = 'any'; $('#genPreset').value = 'any'; }
    chipRow($('#genVar'), GEN.VARIATIONS, 'variation');
  }

  function roll() {
    if (rolling) return;
    rolling = true;
    const btn = $('#rollBtn');
    btn.classList.add('spin');
    let n = 0;
    const tick = () => {
      const g = GEN.generate(genOpts);
      if (++n < 6) { genSetCurrent(g, false); genRender(); setTimeout(tick, 45); return; }
      genSetCurrent(g, true);
      genRender();
      rolling = false;
      setTimeout(() => btn.classList.remove('spin'), 350);
    };
    tick();
  }

  function genRender() {
    if (!genCur) return;
    sizeCanvas(genCanvas);
    const prof = C.decode(genCur.code).profile;
    const W = genCanvas.width;
    let z = 1;
    if (W) {
      const ext = Math.max(3, V.extent(prof.primary, {}));
      z = genOpts.zoom === 'fit' ? clamp(Math.floor((W * 0.3) / ext), 2, 16) : +genOpts.zoom;
      renderScene(genCanvas, prof, { mode: 'primary', zoom: z, bg: genOpts.bg });
    }
    // always-on actual-size inset (hidden when the main view is already 1×)
    $('#genInsetWrap').hidden = z === 1;
    if (z !== 1) { const inset = $('#genInset'); sizeCanvas(inset); renderScene(inset, prof, { mode: 'primary', zoom: 1, bg: genOpts.bg }); }
    $$('#genZoom button').forEach(b => b.classList.toggle('active', b.dataset.zoom === String(genOpts.zoom)));
    $('#genName').textContent = genCur.name + (z === 1 ? ' · actual size' : ` · ${z}×`);
    $('#genCode').textContent = genCur.code;
    const hist = $('#genHistory');
    hist.innerHTML = '';
    $('#genHistoryWrap').hidden = genHist.length < 2;
    for (const it of genHist) {
      const c = h('canvas', {});
      hist.append(h('button', { type: 'button', class: it === genCur ? 'active' : '', title: it.name, 'aria-label': 'Back to ' + it.name,
        onclick: () => { genCur = it; genRender(); } }, c));
      requestAnimationFrame(() => thumb(c, C.decode(it.code).profile, 'primary'));
    }
  }

  function initGenerator() {
    buildGenOptions();
    const bg = $('#genBg');
    BG.forEach(([id, name]) => bg.append(h('option', { value: id }, name)));
    bg.value = BG.some(b => b[0] === genOpts.bg) ? genOpts.bg : 'range';
    bg.addEventListener('change', () => { genOpts.bg = bg.value; store.set(K_GEN, genOpts); genRender(); });
    const zs = $('#genZoom');
    [['1', '1× real'], ['2', '2×'], ['4', '4×'], ['8', '8×'], ['fit', 'Fit']].forEach(([v, l]) =>
      zs.append(h('button', { type: 'button', 'data-zoom': v, title: v === '1' ? 'Actual size: 1 crosshair pixel = 1 screen pixel' : v === 'fit' ? 'Zoom to fit the crosshair' : `${v}× zoom` }, l)));
    zs.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; genOpts.zoom = b.dataset.zoom; store.set(K_GEN, genOpts); genRender(); });
    $('#rollBtn').addEventListener('click', roll);
    $('#genCopy').addEventListener('click', () => genCur && copy(genCur.code, 'Code copied — paste it in VALORANT', $('#genCode')));
    $('#genSave').addEventListener('click', () => genCur && openSave(genCur.code, genCur.name));
    $('#genEdit').addEventListener('click', () => { if (!genCur) return; loadProfile(C.decode(genCur.code).profile); location.hash = '#/editor'; });
    // first visit: start on the Tick Cross
    const start = LIB.PRESETS.find(p => p.name === 'Tick Cross');
    genSetCurrent({ profile: C.decode(start.code).profile, name: start.name, basedOn: start.name }, true);
    if (window.ResizeObserver) new ResizeObserver(() => { if (!$('#view-generate').hidden) genRender(); }).observe(genCanvas);
  }

  // ------------------------------------------------------------------ library
  let libCat = 'all';
  function renderLibrary() {
    const chips = $('#libChips');
    if (!chips.children.length) {
      LIB.CATEGORIES.forEach(c => chips.append(h('button', { type: 'button', 'data-cat': c.id, onclick: () => { libCat = c.id; renderLibrary(); } }, c.label)));
      $('#libSearch').addEventListener('input', renderLibrary);
    }
    $$('button', chips).forEach(b => b.classList.toggle('active', b.dataset.cat === libCat));
    const q = $('#libSearch').value.trim().toLowerCase();
    const list = LIB.PRESETS.filter(p => (libCat === 'all' || p.cat === libCat) && (!q || (p.name + ' ' + p.desc).toLowerCase().includes(q)));
    const wrap = $('#libCards');
    wrap.innerHTML = '';
    if (!list.length) wrap.append(h('p', { class: 'muted' }, 'No crosshairs match.'));
    const cats = Object.fromEntries(LIB.CATEGORIES.map(c => [c.id, c.label]));
    for (const p of list) {
      const prof = C.decode(p.code).profile;
      const canvas = h('canvas', { 'aria-label': p.name + ' preview' });
      wrap.append(h('article', { class: 'card' }, canvas, h('div', { class: 'card-body' },
        h('h3', {}, p.name, h('span', { class: 'tag' + (p.cat === 'split' ? ' red' : '') }, cats[p.cat])),
        h('p', {}, p.desc),
        h('code', {}, p.code),
        h('div', { class: 'card-actions' },
          h('button', { class: 'btn small', type: 'button', onclick: () => { loadProfile(C.decode(p.code).profile); location.hash = '#/editor'; toast(`Loaded “${p.name}”`); } }, 'Edit'),
          h('button', { class: 'btn ghost small', type: 'button', onclick: () => copy(p.code, `Copied “${p.name}”`) }, 'Copy code'),
          p.cat !== 'split' && p.name !== 'Factory Default' ? h('button', { class: 'btn ghost small', type: 'button', title: 'Roll variations of this crosshair on the Generate page', onclick: () => {
            Object.assign(genOpts, { style: 'preset', preset: p.name, variation: genOpts.variation === 'none' ? 'light' : genOpts.variation });
            store.set(K_GEN, genOpts); buildGenOptions(); location.hash = '#/generate'; roll();
          } }, '🎲 Variations') : null,
          h('button', { class: 'btn ghost small', type: 'button', onclick: () => openSave(p.code, p.name) }, 'Save')))));
      requestAnimationFrame(() => thumb(canvas, prof, 'primary'));
    }
  }

  // ------------------------------------------------------------------ saved
  function updateSavedCount() { const n = store.get(K_SAVED, []).length; $('#savedCount').textContent = n ? n : ''; }

  function renderSaved() {
    const list = store.get(K_SAVED, []);
    const wrap = $('#savedCards');
    wrap.innerHTML = '';
    $('#savedEmpty').hidden = list.length > 0;
    const save = l => { store.set(K_SAVED, l); updateSavedCount(); renderSaved(); };
    for (const item of list) {
      const r = C.decode(item.code);
      const canvas = h('canvas', { 'aria-label': item.name + ' preview' });
      const date = new Date(item.created);
      wrap.append(h('article', { class: 'card' }, canvas, h('div', { class: 'card-body' },
        h('h3', {}, item.name),
        h('p', { class: 'tiny' }, isNaN(date) ? '' : 'Saved ' + date.toLocaleDateString()),
        h('code', {}, item.code),
        h('div', { class: 'card-actions' },
          h('button', { class: 'btn small', type: 'button', disabled: !r.ok, onclick: () => { loadProfile(r.profile); location.hash = '#/editor'; } }, 'Edit'),
          h('button', { class: 'btn ghost small', type: 'button', onclick: () => copy(item.code) }, 'Copy'),
          h('button', { class: 'btn ghost small', type: 'button', onclick: () => {
            const n = window.prompt('Rename', item.name);
            if (n && n.trim()) save(list.map(x => x.id === item.id ? Object.assign({}, x, { name: n.trim().slice(0, 60) }) : x));
          } }, 'Rename'),
          h('button', { class: 'btn ghost small', type: 'button', onclick: () => { if (window.confirm(`Delete “${item.name}”?`)) save(list.filter(x => x.id !== item.id)); } }, 'Delete')))));
      if (r.ok) requestAnimationFrame(() => thumb(canvas, r.profile, 'primary'));
    }
  }

  function exportSaved() {
    const data = JSON.stringify({ app: 'crosshair-forge', version: 1, saved: store.get(K_SAVED, []) }, null, 2);
    const a = h('a', { href: URL.createObjectURL(new Blob([data], { type: 'application/json' })), download: 'crosshair-forge-backup.json' });
    document.body.append(a); a.click(); a.remove();
  }

  function importSaved(file) {
    const fr = new FileReader();
    fr.onload = () => {
      try {
        const data = JSON.parse(fr.result);
        const incoming = (Array.isArray(data) ? data : data.saved || []).filter(x => x && typeof x.code === 'string' && C.decode(x.code).ok);
        const list = store.get(K_SAVED, []);
        const have = new Set(list.map(x => x.code + '|' + x.name));
        let added = 0;
        for (const x of incoming) {
          if (have.has(x.code + '|' + x.name)) continue;
          list.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: String(x.name || 'Imported').slice(0, 60), code: x.code, created: x.created || new Date().toISOString() });
          added++;
        }
        store.set(K_SAVED, list); updateSavedCount(); renderSaved();
        toast(`Imported ${added} crosshair(s)`);
      } catch (e) { toast('That file is not a Crosshair Forge backup'); }
    };
    fr.readAsText(file);
  }

  // ------------------------------------------------------------------ inspector
  function fmtValue(f, v, section) {
    if (!f) return v;
    if (f.type === 'bool' || f.type === 'flag') return Number(v) !== 0 ? 'On' : 'Off';
    if (f.type === 'color') {
      const i = Math.round(Number(v));
      if (i === 8) return 'Custom (uses ' + (section === 'S' ? 't' : 'u') + ')';
      const c = C.PRESET_COLORS[clamp(i, 0, 7)];
      return h('span', {}, h('span', { class: 'cswatch', style: `background:#${c.hex}` }), c.name);
    }
    if (f.type === 'hex') { const n = C.normHex(v); return n ? h('span', {}, h('span', { class: 'cswatch', style: `background:#${n.slice(0, 6)}` }), '#' + n) : v; }
    return v;
  }
  function fmtDefault(f, section) {
    if (!f) return '—';
    if (f.type === 'bool' || f.type === 'flag') return f.def ? 'On' : 'Off';
    if (f.type === 'color') return C.PRESET_COLORS[f.def].name;
    if (f.type === 'hex') return '#' + f.def;
    return C.fmt(f.def) + (f.min != null ? ` (${f.min}–${f.max})` : '');
  }

  function renderInspector() {
    const raw = $('#inspectInput').value;
    const out = $('#inspectOut');
    out.innerHTML = '';
    if (!raw.trim()) { out.append(h('p', { class: 'muted' }, 'Paste a code above — results appear instantly.')); return; }
    let code = raw.trim();
    try { const u = new URL(code); if (u.searchParams.get('c')) code = u.searchParams.get('c'); } catch (e) { /* not a URL */ }
    const r = C.decode(code);
    if (!r.ok) { out.append(h('div', { class: 'status bad' }, r.error)); return; }
    const canon = C.encode(r.profile);
    const p = r.profile;
    out.append(h('div', { class: 'status ok' }, r.warnings.length ? `Valid code, with ${r.warnings.length} note(s) below.` : 'Valid code. VALORANT will import it as shown.'));

    const minis = h('div', { class: 'inspect-summary' });
    const mk = (title, sub, mode) => { const c = h('canvas', {}); minis.append(h('div', { class: 'mini' }, c, h('div', {}, h('b', {}, title), h('br'), sub))); requestAnimationFrame(() => thumb(c, p, mode)); };
    mk('Hip-fire', 'Primary crosshair', 'primary');
    mk('ADS', C.adsIsOwn(p) ? 'Own ADS crosshair' : 'Uses Primary', 'ads');
    mk('Sniper dot', p.general.advanced ? 'Custom sniper dot' : 'Default red dot', 'sniper');
    out.append(minis);

    out.append(h('div', { class: 'label' }, 'Canonical code (what the game exports)'));
    out.append(h('div', { class: 'canon' }, h('code', { class: 'code' }, canon),
      h('button', { class: 'btn ghost', type: 'button', onclick: () => copy(canon) }, 'Copy'),
      h('button', { class: 'btn', type: 'button', onclick: () => { loadProfile(C.clone(p), r.warnings); location.hash = '#/editor'; } }, 'Open in editor')));
    if (canon !== code.replace(/;+\s*$/, '').trim()) out.append(h('p', { class: 'muted tiny' }, 'Your code differs from the canonical form (key order, defaults written out, or clamped values), but means the same thing to the game.'));

    if (r.warnings.length) out.append(h('ul', { class: 'hints' }, r.warnings.map(w => h('li', { class: 'warn' }, w))));

    const table = h('table', {}, h('thead', {}, h('tr', {}, ['Key', 'Setting', 'Value', 'Default', 'Note'].map(t => h('th', {}, t)))));
    const body = h('tbody');
    for (const t of r.tokens) {
      if (t.marker) { body.append(h('tr', { class: 'sec' }, h('td', { colspan: 5 }, `${t.key} — ${C.sectionName(t.key) === t.key ? 'unknown section' : C.sectionName(t.key) + ' section'}`))); continue; }
      const f = t.field;
      const isDefault = f && (f.type === 'hex' ? C.normHex(t.value) === f.def : Number(t.value) === Number(typeof f.def === 'boolean' ? +f.def : f.def));
      let note = t.note || '';
      if (!f) note = 'Unknown key — preserved, ignored by VALORANT';
      else if (isDefault) note = note || 'Same as default (the game would omit it)';
      if (f && t.section === 'A' && !C.adsIsOwn(p)) note = (note ? note + '. ' : '') + 'Ignored: ADS section not active';
      if (f && t.section === 'S' && !p.general.advanced) note = (note ? note + '. ' : '') + 'Ignored: advanced options off';
      body.append(h('tr', { class: !f ? 'unknown' : isDefault ? 'defaulted' : '' },
        h('td', {}, h('code', {}, t.key)),
        h('td', {}, f ? f.label : '?'),
        h('td', {}, fmtValue(f, t.value, t.section)),
        h('td', {}, fmtDefault(f, t.section)),
        h('td', { class: t.note || !f ? 'note' : '' }, note)));
    }
    if (!r.tokens.length) body.append(h('tr', {}, h('td', { colspan: 5 }, 'No settings: this is VALORANT\'s factory crosshair.')));
    table.append(body);
    out.append(h('div', { class: 'table-wrap' }, table));
  }

  // ------------------------------------------------------------------ guide reference table
  function renderReference() {
    const t = $('#refTable');
    if (t.children.length) return;
    t.append(h('thead', {}, h('tr', {}, ['Key', 'Setting', 'Type / range', 'Default'].map(x => h('th', {}, x)))));
    const b = h('tbody');
    const typeOf = f => f.type === 'bool' || f.type === 'flag' ? '0 / 1' : f.type === 'hex' ? 'RRGGBBAA' : f.type === 'color' ? '0–7 preset, 8 custom' : `${f.type === 'int' ? 'whole number' : 'number'} ${f.min}–${f.max}`;
    const sec = (title, fields) => {
      b.append(h('tr', { class: 'sec' }, h('td', { colspan: 4 }, title)));
      for (const f of fields) b.append(h('tr', {}, h('td', {}, h('code', {}, f.key)), h('td', {}, f.label), h('td', {}, typeOf(f)), h('td', {}, fmtDefault(f))));
    };
    sec('General (before P)', C.GENERAL_FIELDS);
    sec('P (Primary) and A (ADS) — crosshair', C.STYLE_FIELDS);
    sec('P / A — inner lines (prefix 0)', C.INNER_FIELDS);
    sec('P / A — outer lines (prefix 1)', C.OUTER_FIELDS);
    sec('S (Sniper scope centre dot)', C.SNIPER_FIELDS);
    t.append(b);
    const colors = h('tbody');
    colors.append(h('tr', { class: 'sec' }, h('td', { colspan: 4 }, 'Colour presets (key c)')));
    C.PRESET_COLORS.forEach((c, i) => colors.append(h('tr', {}, h('td', {}, h('code', {}, String(i))), h('td', {}, h('span', { class: 'cswatch', style: `background:#${c.hex}` }), c.name), h('td', {}, '#' + c.hex), h('td', {}, i === 0 ? 'Crosshair default' : i === 7 ? 'Sniper default' : ''))));
    t.append(colors);
  }

  // ------------------------------------------------------------------ routing
  const ROUTES = ['generate', 'editor', 'library', 'inspect', 'saved', 'guide'];
  function route() {
    let r = (location.hash.match(/^#\/(\w+)/) || [])[1];
    if (!ROUTES.includes(r)) r = 'generate';
    $$('.view').forEach(v => { v.hidden = v.dataset.view !== r; });
    $$('.nav a').forEach(a => a.classList.toggle('active', a.dataset.route === r));
    if (r === 'editor') requestAnimationFrame(() => { sizeCanvas(); drawPreview(); });
    if (r === 'generate') requestAnimationFrame(genRender);
    if (r === 'library') renderLibrary();
    if (r === 'saved') renderSaved();
    if (r === 'inspect') { if (!$('#inspectInput').value) $('#inspectInput').value = C.encode(profile); renderInspector(); }
    if (r === 'guide') renderReference();
    document.title = (r === 'generate' ? 'Crosshair Forge — VALORANT Crosshair Generator' : `${$('.nav a.active').textContent.replace(/\d+/, '').trim()} · Crosshair Forge`);
    window.scrollTo(0, 0);
  }

  // ------------------------------------------------------------------ wire up
  function init() {
    $$('.tabs button').forEach(b => b.addEventListener('click', () => {
      tab = b.dataset.tab;
      if (tab === 'ads') view.mode = 'ads';
      else if (tab === 'primary' || tab === 'general') view.mode = 'primary';
      renderControls(); syncToolbar(); drawPreview();
    }));
    buildToolbar();
    $('#copyBtn').addEventListener('click', () => copy(C.encode(profile), 'Code copied — paste it in VALORANT', $('#codeOut')));
    $('#shareBtn').addEventListener('click', () => copy(shareLink(C.encode(profile)), 'Share link copied'));
    $('#saveBtn').addEventListener('click', () => openSave(C.encode(profile)));
    $('#undoBtn').addEventListener('click', undo);
    $('#redoBtn').addEventListener('click', redo);
    $('#randomBtn').addEventListener('click', randomize);
    $('#resetBtn').addEventListener('click', () => { loadProfile(C.defaultProfile()); toast("Reset to VALORANT's factory crosshair"); });
    $('#importBtn').addEventListener('click', importFromInput);
    $('#importInput').addEventListener('keydown', e => { if (e.key === 'Enter') importFromInput(); });
    $('#inspectInput').addEventListener('input', renderInspector);
    $('#exportSaved').addEventListener('click', exportSaved);
    $('#importSaved').addEventListener('change', e => { if (e.target.files[0]) importSaved(e.target.files[0]); e.target.value = ''; });
    document.addEventListener('keydown', e => {
      if (e.key === ' ' && !$('#view-generate').hidden && !/INPUT|TEXTAREA|SELECT|BUTTON/.test(document.activeElement.tagName)) { e.preventDefault(); roll(); return; }
      if (!(e.ctrlKey || e.metaKey) || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
      if ($('#view-editor').hidden) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(); }
    });
    if (window.ResizeObserver) new ResizeObserver(() => { sizeCanvas(); drawPreview(); }).observe(cv);
    window.addEventListener('resize', () => { sizeCanvas(); drawPreview(); });
    window.addEventListener('hashchange', route);
    // drop ?c= from the address bar once loaded so a refresh keeps later edits
    if (location.search.includes('c=') && history.replaceState) history.replaceState(null, '', location.pathname + (location.hash || '#/editor'));

    initGenerator();
    updateSavedCount();
    updateUndoButtons();
    renderControls();
    syncToolbar();
    sizeCanvas();
    renderOutputs();
    store.set(K_CURRENT, profile);
    route();
  }

  init();
})();
