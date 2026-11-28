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
  const savedViewBg = view.bg;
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
      if (!V.paintOps(st, 0, 0, {}).some(op => op.alpha >= 0.3)) out.push(['warn', `${name} crosshair is invisible — turn on the center dot or lines.`]);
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
    ['range', 'Training range'], ['desert', 'Desert courtyard'], ['jungle', 'Jungle temple'], ['snow', 'Ice base (bright)'],
    ['sky', 'Sunset rooftop'], ['night', 'Night alley'], ['neon', 'Neon district'], ['split', 'Contrast test'], ['dark', 'Flat dark'], ['light', 'Flat light'],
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
    if (o.bg === 'custom' && customBg) drawScreenshot(ctx, W, H, o.zoom);
    else ctx.drawImage(background(o.bg, W, H), 0, 0);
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

  /** Scene palettes: sky, wall, wall blocks, floor, accent trim, doorway, crate. All procedural — no game assets. */
  const SCENES = {
    range: { sky: ['#3b4148', '#4d545c'], wall: ['#6a7078', '#4a5057'], blocks: ['#6d737b', '#646a72', '#5d636a'], floor: ['#2b2f34', '#1a1d20'], accent: '#d9a441', door: '#15181b', crate: ['#8a6a3d', '#6e5430'] },
    desert: { sky: ['#7fb7e8', '#d3e8f7'], wall: ['#e4c08a', '#c99a5e'], blocks: ['#dcb27a', '#d2a56b', '#e6c290', '#cf9f63'], floor: ['#c19762', '#8f6a40'], accent: '#3fa3a0', door: '#3a2a1c', crate: ['#7a5a35', '#5e4528'] },
    jungle: { sky: ['#9cc9a0', '#d8ecd0'], wall: ['#5f7a5a', '#3f5a3c'], blocks: ['#617d58', '#56704f', '#6b8762'], floor: ['#3b4a2e', '#232c1d'], accent: '#c9b35a', door: '#182014', crate: ['#6b5332', '#4e3c24'], foliage: true },
    snow: { sky: ['#c7dff0', '#eef5fa'], wall: ['#edf2f6', '#cdd8e1'], blocks: ['#f4f7fa', '#e5ecf1', '#d9e2ea'], floor: ['#e2e9ee', '#b8c4ce'], accent: '#5aa0d8', door: '#5d6b78', crate: ['#a3b6c5', '#8195a5'] },
    sky: { sky: ['#ff8f57', '#ffd38a'], wall: ['#9a6450', '#6a4237'], blocks: ['#a06b55', '#94604c', '#8a5847'], floor: ['#3d2b26', '#211715'], accent: '#ffcf6b', door: '#2a1a16', crate: ['#5a3f2e', '#432f22'] },
    night: { sky: ['#0b1024', '#1a2246'], wall: ['#273152', '#151b30'], blocks: ['#28335a', '#1f2847', '#2c3964'], floor: ['#10142a', '#07090f'], accent: '#4dfff0', door: '#04060c', crate: ['#2a2f4a', '#1b1f33'], sign: '#ff3fa4' },
    neon: { sky: ['#2a0f3d', '#6d1e6b'], wall: ['#4a1d55', '#2a1033'], blocks: ['#52205e', '#45194f', '#5c2668'], floor: ['#1c0a22', '#0e0512'], accent: '#ff3fa4', door: '#0b0410', crate: ['#3a1446', '#280d31'], sign: '#3dffe0' },
  };

  function paintScene(x, W, H, P, rnd) {
    const grad = (stops, y0, y1) => { const g = x.createLinearGradient(0, y0, 0, y1); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g; };
    const top = H * 0.2, horizon = H * 0.66, px = Math.max(1, Math.round(W / 420));
    x.fillStyle = grad(P.sky, 0, top); x.fillRect(0, 0, W, top);
    x.fillStyle = grad(P.wall, top, horizon); x.fillRect(0, top, W, horizon - top);
    // wall blocks
    const rows = 7, bh = (horizon - top) / rows, bw = W / 6;
    for (let j = 0; j < rows; j++) for (let i = -1; i < 7; i++) {
      x.globalAlpha = 0.35 + rnd() * 0.4;
      x.fillStyle = P.blocks[Math.floor(rnd() * P.blocks.length)];
      x.fillRect(i * bw + (j % 2 ? bw / 2 : 0) + px, top + j * bh + px, bw - 2 * px, bh - 2 * px);
    }
    x.globalAlpha = 1;
    // doorway with inner shadow
    const dx = W * 0.08, dw = W * 0.2, dy = top + (horizon - top) * 0.18;
    x.fillStyle = P.door; x.fillRect(dx, dy, dw, horizon - dy);
    x.fillStyle = 'rgba(255,255,255,.06)'; x.fillRect(dx - 3 * px, dy - 3 * px, dw + 6 * px, 3 * px);
    x.fillStyle = grad(['rgba(0,0,0,0)', 'rgba(0,0,0,.35)'], dy, horizon); x.fillRect(dx, dy, dw, horizon - dy);
    // neon sign
    if (P.sign) {
      x.save(); x.shadowColor = P.sign; x.shadowBlur = W / 40; x.fillStyle = P.sign;
      x.fillRect(W * 0.62, top + bh * 0.8, W * 0.22, Math.max(2, H * 0.012)); x.fillRect(W * 0.62, top + bh * 1.4, W * 0.14, Math.max(2, H * 0.012));
      x.restore();
    }
    // floor with perspective lines
    x.fillStyle = grad(P.floor, horizon, H); x.fillRect(0, horizon, W, H - horizon);
    x.strokeStyle = 'rgba(255,255,255,.06)'; x.lineWidth = px;
    const vx = W / 2, vy = horizon - H * 0.35;
    for (let i = -6; i <= 6; i++) {
      const xb = W / 2 + i * W * 0.18;
      const t = (horizon - vy) / (H - vy);
      x.beginPath(); x.moveTo(vx + (xb - vx) * t, horizon); x.lineTo(xb, H); x.stroke();
    }
    for (let k = 1; k < 5; k++) { const y = horizon + (H - horizon) * Math.pow(k / 5, 1.6); x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); }
    // accent trim at the base of the wall
    x.fillStyle = P.accent; x.fillRect(0, horizon - Math.max(2, H * 0.012), W, Math.max(2, H * 0.012));
    // crate
    const cx0 = W * 0.66, cw = W * 0.24, cy0 = horizon - H * 0.16, ch = H * 0.24;
    x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(cx0 + W * 0.02, cy0 + ch, cw, H * 0.025);
    x.fillStyle = grad(P.crate, cy0, cy0 + ch); x.fillRect(cx0, cy0, cw, ch);
    x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 2 * px;
    x.strokeRect(cx0 + px, cy0 + px, cw - 2 * px, ch - 2 * px);
    x.beginPath(); x.moveTo(cx0, cy0); x.lineTo(cx0 + cw, cy0 + ch); x.moveTo(cx0 + cw, cy0); x.lineTo(cx0, cy0 + ch); x.stroke();
    // foliage
    if (P.foliage) {
      for (let i = 0; i < 40; i++) {
        x.fillStyle = ['#4f7a3f', '#2e4b28', '#6b9a4d', '#233a20'][i % 4]; x.globalAlpha = 0.55 + rnd() * 0.4;
        const fx = rnd() < 0.5 ? rnd() * W * 0.3 : W * 0.7 + rnd() * W * 0.3;
        x.beginPath(); x.ellipse(fx, top + rnd() * H * 0.25, W * (0.03 + rnd() * 0.06), H * (0.02 + rnd() * 0.04), rnd() * 3, 0, Math.PI * 2); x.fill();
      }
      x.globalAlpha = 1;
    }
    // soft vignette
    const v = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.35)');
    x.fillStyle = v; x.fillRect(0, 0, W, H);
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
    if (SCENES[type]) paintScene(x, W, H, SCENES[type], rnd);
    else if (type === 'split') {
      x.fillStyle = '#f2f2f2'; x.fillRect(0, 0, W / 2, H);
      x.fillStyle = '#0b0b0b'; x.fillRect(W / 2, 0, W / 2, H);
      x.fillStyle = '#7a7a7a'; x.fillRect(0, H * 0.75, W, H * 0.25);
    } else { x.fillStyle = type === 'light' ? '#c9c2b2' : '#1b1e1f'; x.fillRect(0, 0, W, H); }
    bgCache.set(key, c);
    if (bgCache.size > 48) bgCache.delete(bgCache.keys().next().value);
    return c;
  }

  // ---- your own VALORANT screenshot as the backdrop (stays on this device) ----
  const K_SHOT = 'cf.screenshot.v1';
  const SHOT_CROP = 960; // keep a centre crop at native resolution: enough for 1× on large screens, small enough to store

  /**
   * Draws the screenshot at true scale: one screenshot pixel = one game pixel = `zoom` device pixels, centred on the
   * screenshot's centre (where the in-game crosshair is). So at 1× the crosshair sits on the scene exactly as in game.
   */
  function drawScreenshot(ctx, W, H, zoom) {
    ctx.fillStyle = '#1b1e1f'; ctx.fillRect(0, 0, W, H);
    const z = zoom || 1;
    ctx.imageSmoothingEnabled = z < 3;
    ctx.drawImage(customBg, Math.round(W / 2 - (customBg.width / 2) * z), Math.round(H / 2 - (customBg.height / 2) * z), customBg.width * z, customBg.height * z);
    ctx.imageSmoothingEnabled = true;
  }

  function setScreenshot(img, persist) {
    const c = document.createElement('canvas');
    const w = Math.min(img.naturalWidth || img.width, SHOT_CROP), hgt = Math.min(img.naturalHeight || img.height, SHOT_CROP);
    c.width = w; c.height = hgt;
    c.getContext('2d').drawImage(img, ((img.naturalWidth || img.width) - w) / 2, ((img.naturalHeight || img.height) - hgt) / 2, w, hgt, 0, 0, w, hgt);
    customBg = c;
    if (persist) {
      try { localStorage.setItem(K_SHOT, c.toDataURL('image/jpeg', 0.88)); } catch (e) { toast('Screenshot loaded, but too big to remember after a refresh'); }
    }
    $$('option[value=custom]').forEach(o => { o.disabled = false; });
    $$('.shot-clear').forEach(b => { b.hidden = false; });
  }

  function loadScreenshot(file, done) {
    const img = new Image();
    img.onload = () => {
      setScreenshot(img, true);
      URL.revokeObjectURL(img.src);
      toast('Screenshot loaded — shown at true pixel scale, and it never leaves your device');
      if (done) done();
    };
    img.onerror = () => toast('Could not read that image');
    img.src = URL.createObjectURL(file);
  }

  function clearScreenshot() {
    customBg = null;
    try { localStorage.removeItem(K_SHOT); } catch (e) { /* ignore */ }
    $$('option[value=custom]').forEach(o => { o.disabled = true; });
    $$('.shot-clear').forEach(b => { b.hidden = true; });
    if (view.bg === 'custom') view.bg = 'range';
    if (genOpts.bg === 'custom') { genOpts.bg = 'range'; saveGen(); $('#genBg').value = 'range'; }
    syncToolbar(); drawPreview(); renderHand(false); genRender();
  }

  function restoreScreenshot(done) {
    let url = null;
    try { url = localStorage.getItem(K_SHOT); } catch (e) { /* ignore */ }
    if (!url) { done(); return; }
    const img = new Image();
    img.onload = () => { setScreenshot(img, false); done(); };
    img.onerror = () => done();
    img.src = url;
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
      if (f) loadScreenshot(f, () => { view.bg = 'custom'; syncToolbar(); drawPreview(); });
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
    store.set(K_VIEW, { mode: view.mode, zoom: view.zoom, bg: view.bg, grid: view.grid });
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
  const K_GEN = 'cf.gen2.v1', K_LIKES = 'cf.likes.v1';
  const genOpts = Object.assign({ mode: 35, size: 'any', color: 'any', preset: '', variation: 'light', bg: 'range', zoom: 'fit', filtersOpen: false },
    store.get(K_GEN, {}));
  const genCanvas = $('#genCanvas');
  let hand = [];              // [{ code, name, recipe, analysis }]
  let sel = 0;                // selected card
  const prevHands = [];       // for "previous hand"
  const recentHashes = [];    // novelty: skip what was just shown
  const locks = { color: null, shape: null }; // style snapshots
  let rolling = false;
  const saveGen = () => store.set(K_GEN, genOpts);

  const toCard = g => ({ code: C.encode(g.profile), name: g.name, recipe: g.recipe, shape: g.shape, analysis: g.analysis || GEN.analyze(g.profile.primary) });
  const cardProfile = c => C.decode(c.code).profile;
  const savedCodes = () => new Set(store.get(K_SAVED, []).map(x => x.code));

  function dealOpts() {
    return {
      mode: genOpts.mode / 100, size: genOpts.size, color: genOpts.color,
      preset: genOpts.preset || null, variation: genOpts.variation,
      lockColor: locks.color, lockShape: locks.shape && locks.shape.style, lockShapeLabel: locks.shape && locks.shape.label,
      likes: store.get(K_LIKES, {}), avoid: new Set(recentHashes),
    };
  }

  function roll() {
    if (rolling) return;
    rolling = true;
    ['#rollBtn', '#rollBtnM'].forEach(id => $(id).classList.add('spin'));
    if (hand.length) { prevHands.push({ hand, sel }); if (prevHands.length > 15) prevHands.shift(); }
    hand = GEN.deal(dealOpts()).map(toCard);
    hand.forEach(c => recentHashes.push(c.analysis.hash));
    while (recentHashes.length > 36) recentHashes.shift();
    sel = 0;
    renderHand(true);
    genRender();
    setTimeout(() => { rolling = false; ['#rollBtn', '#rollBtnM'].forEach(id => $(id).classList.remove('spin')); }, 400);
  }

  function prevHand() {
    const p = prevHands.pop();
    if (!p) { toast('No earlier hand yet'); return; }
    hand = p.hand; sel = p.sel;
    renderHand(true); genRender();
  }

  function select(i) {
    if (!hand[i]) return;
    sel = i;
    $$('#genHand .pcard').forEach((el, k) => el.classList.toggle('selected', k === i));
    genRender();
  }

  function toggleHeart(i) {
    const c = hand[i];
    if (!c) return;
    let list = store.get(K_SAVED, []);
    const likes = store.get(K_LIKES, {});
    if (list.some(x => x.code === c.code)) {
      list = list.filter(x => x.code !== c.code);
      if (c.recipe && likes[c.recipe]) likes[c.recipe]--;
      toast(`Removed “${c.name}” from Saved`);
    } else {
      list.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: c.name, code: c.code, created: new Date().toISOString() });
      if (c.recipe) likes[c.recipe] = (likes[c.recipe] || 0) + 1;
      toast(`Saved “${c.name}” — future rolls lean towards shapes you like`);
    }
    store.set(K_SAVED, list); store.set(K_LIKES, likes);
    updateSavedCount();
    renderHand(false); genRender();
  }

  function renderHand(animate) {
    const wrap = $('#genHand');
    wrap.innerHTML = '';
    const saved = savedCodes();
    hand.forEach((c, i) => {
      const canvas = h('canvas', {});
      const a = c.analysis;
      const heart = h('button', { class: 'pc-heart' + (saved.has(c.code) ? ' on' : ''), type: 'button', title: saved.has(c.code) ? 'Remove from Saved' : 'Save', 'aria-label': (saved.has(c.code) ? 'Unsave ' : 'Save ') + c.name,
        onclick: e => { e.stopPropagation(); toggleHeart(i); } }, saved.has(c.code) ? '♥' : '♡');
      const card = h('div', { class: 'pcard' + (i === sel ? ' selected' : '') + (animate ? ' deal' : ''), role: 'button', tabindex: 0, 'aria-label': `${i + 1}: ${c.name}`,
        style: animate ? `animation-delay:${i * 45}ms` : null,
        onclick: () => select(i), onkeydown: e => { if (e.key === 'Enter') select(i); } },
        canvas, h('span', { class: 'pc-num' }, String(i + 1)), heart,
        h('div', { class: 'pc-body' }, h('span', { class: 'pc-name', title: c.name }, c.name),
          h('div', { class: 'pc-tags' }, a.badges.includes('Ranked-ready') ? h('span', { class: 'ranked' }, 'Ranked') : null, a.badges.includes('Fun') ? h('span', { class: 'fun' }, 'Fun') : null)));
      wrap.append(card);
      requestAnimationFrame(() => cardThumb(canvas, cardProfile(c)));
    });
  }

  /** Card thumbnail on the chosen backdrop, auto-fit. */
  function cardThumb(canvas, prof) {
    sizeCanvas(canvas);
    const W = canvas.width;
    if (!W) return;
    const ext = Math.max(3, V.extent(prof.primary, {}));
    renderScene(canvas, prof, { mode: 'primary', zoom: clamp(Math.floor((W * 0.34) / ext), 1, 12), bg: genOpts.bg });
  }

  function genRender() {
    const c = hand[sel];
    if (!c) return;
    sizeCanvas(genCanvas);
    const prof = cardProfile(c);
    const W = genCanvas.width;
    let z = 1;
    if (W) {
      const ext = Math.max(3, V.extent(prof.primary, {}));
      z = genOpts.zoom === 'fit' ? clamp(Math.floor((W * 0.3) / ext), 2, 16) : +genOpts.zoom;
      renderScene(genCanvas, prof, { mode: 'primary', zoom: z, bg: genOpts.bg });
    }
    $('#genInsetWrap').hidden = z === 1;
    if (z !== 1) { const inset = $('#genInset'); sizeCanvas(inset); renderScene(inset, prof, { mode: 'primary', zoom: 1, bg: genOpts.bg }); }
    $$('#genZoom button').forEach(b => b.classList.toggle('active', b.dataset.zoom === String(genOpts.zoom)));
    const a = c.analysis;
    $('#genName').textContent = c.name;
    const badges = $('#genBadges'); badges.innerHTML = '';
    if (a.badges.includes('Ranked-ready')) badges.append(h('span', { class: 'badge-pill ranked', title: 'Small, clear centre, readable on most maps' }, 'Ranked-ready'));
    if (a.badges.includes('Fun')) badges.append(h('span', { class: 'badge-pill fun', title: 'An unusual shape' }, 'Fun'));
    const sc = $('#genScores'); sc.innerHTML = '';
    sc.append(h('span', {}, 'Practical'), h('div', { class: 'bar p' }, h('i', { style: `width:${a.practical}%` })), h('b', {}, String(a.practical)),
      h('span', {}, 'Interesting'), h('div', { class: 'bar i' }, h('i', { style: `width:${a.interest}%` })), h('b', {}, String(a.interest)));
    $('#genReasons').textContent = a.reasons.length ? a.reasons.join(' · ') : '';
    $('#genCode').textContent = c.code;
    const on = savedCodes().has(c.code);
    const hb = $('#genHeart'); hb.textContent = on ? '♥ Saved' : '♡ Save'; hb.setAttribute('aria-pressed', String(on));
    syncLocks();
  }

  function syncLocks() {
    const lc = $('#lockColor'), ls = $('#lockShape');
    lc.setAttribute('aria-pressed', String(!!locks.color));
    ls.setAttribute('aria-pressed', String(!!locks.shape));
    lc.textContent = locks.color ? `🔒 Colour: ${colorLabel(locks.color)}` : '🔓 Lock colour';
    ls.textContent = locks.shape ? '🔒 Shape locked' : '🔓 Lock shape';
    lc.title = locks.color ? 'Click to unlock' : 'Keep the selected card\'s colour on the next rolls';
    ls.title = locks.shape ? 'Click to unlock' : 'Next rolls are variations of the selected card\'s shape';
  }
  function colorLabel(st) { const c = C.effectiveColor(st); return c.custom ? '#' + c.hex : C.PRESET_COLORS[st.colorIndex].name; }

  function buildGenOptions() {
    const chipRow = (el, items, key) => {
      el.innerHTML = '';
      for (const it of items) {
        el.append(h('button', { type: 'button', class: (genOpts[key] === it.id ? 'active' : '') + (it.label ? '' : ' swatch-chip'), title: it.title || null, 'aria-label': it.title || null,
          onclick: () => { genOpts[key] = it.id; saveGen(); buildGenOptions(); } }, it.dot ? h('span', { class: 'cdot', style: `background:${it.dot}` }) : null, it.label));
      }
    };
    chipRow($('#genSize'), GEN.SIZES, 'size');
    chipRow($('#genColor'), [{ id: 'any', label: 'Any' }]
      .concat(C.PRESET_COLORS.map((c, i) => ({ id: i, label: '', dot: '#' + c.hex, title: c.name })))
      .concat([{ id: 'custom', label: 'Custom', dot: 'conic-gradient(red,yellow,lime,cyan,blue,magenta,red)' }]), 'color');
    const ps = $('#genPreset');
    if (!ps.options.length) {
      ps.append(h('option', { value: '' }, 'Nothing — fresh shapes'), h('option', { value: 'any' }, 'Any preset'));
      const cats = Object.fromEntries(LIB.CATEGORIES.map(c => [c.id, c.label]));
      const groups = {};
      for (const p of GEN.presetPool()) (groups[p.cat] = groups[p.cat] || []).push(p);
      for (const [cat, list] of Object.entries(groups)) ps.append(h('optgroup', { label: cats[cat] || cat }, list.map(p => h('option', { value: p.name }, p.name))));
      ps.addEventListener('change', () => { genOpts.preset = ps.value; saveGen(); buildGenOptions(); roll(); });
    }
    ps.value = genOpts.preset;
    if (ps.value !== genOpts.preset) { genOpts.preset = ''; ps.value = ''; }
    chipRow($('#genVar'), GEN.VARIATIONS, 'variation');
    $$('#genVar button').forEach(b => { b.disabled = !genOpts.preset; });
    $('#genSize').closest('.opt').style.opacity = genOpts.preset ? '.45' : '';
  }

  function initGenerator() {
    buildGenOptions();
    const f = $('#genFilters');
    f.open = !!genOpts.filtersOpen || !!genOpts.preset;
    f.addEventListener('toggle', () => { genOpts.filtersOpen = f.open; saveGen(); });
    const bg = $('#genBg');
    BG.forEach(([id, name]) => bg.append(h('option', { value: id }, name)));
    bg.append(h('option', { value: 'custom', disabled: !customBg }, 'My VALORANT screenshot'));
    bg.value = BG.some(b => b[0] === genOpts.bg) || (genOpts.bg === 'custom' && customBg) ? genOpts.bg : 'range';
    bg.addEventListener('change', () => { genOpts.bg = bg.value; saveGen(); renderHand(false); genRender(); });
    $$('.shot-input').forEach(inp => inp.addEventListener('change', e => {
      const f = e.target.files[0];
      if (f) loadScreenshot(f, () => { genOpts.bg = 'custom'; saveGen(); bg.value = 'custom'; renderHand(false); genRender(); });
      e.target.value = '';
    }));
    const zs = $('#genZoom');
    [['1', '1×'], ['2', '2×'], ['4', '4×'], ['8', '8×'], ['fit', 'Fit']].forEach(([v, l]) =>
      zs.append(h('button', { type: 'button', 'data-zoom': v, title: v === '1' ? 'Actual size: 1 crosshair pixel = 1 screen pixel' : v === 'fit' ? 'Zoom to fit the crosshair' : `${v}× zoom` }, l)));
    zs.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; genOpts.zoom = b.dataset.zoom; saveGen(); genRender(); });
    const dial = $('#genMode');
    dial.value = genOpts.mode;
    dial.addEventListener('change', () => { genOpts.mode = +dial.value; saveGen(); roll(); });
    $('#rollBtn').addEventListener('click', roll);
    $('#rollBtnM').addEventListener('click', roll);
    $('#prevHand').addEventListener('click', prevHand);
    const copyCur = () => hand[sel] && copy(hand[sel].code, 'Code copied — paste it in VALORANT', $('#genCode'));
    $('#genCopy').addEventListener('click', copyCur);
    $('#genCopyM').addEventListener('click', copyCur);
    $('#genHeart').addEventListener('click', () => toggleHeart(sel));
    $('#genEdit').addEventListener('click', () => { if (!hand[sel]) return; loadProfile(cardProfile(hand[sel])); location.hash = '#/editor'; });
    $('#lockColor').addEventListener('click', () => {
      locks.color = locks.color ? null : hand[sel] && C.clone(cardProfile(hand[sel]).primary);
      syncLocks(); if (locks.color) toast('Colour locked — roll to see new shapes in it');
    });
    $('#lockShape').addEventListener('click', () => {
      const c = hand[sel];
      const rc = c && GEN.RECIPES.find(x => x.id === c.recipe && !x.preset);
      locks.shape = locks.shape || !c ? null : {
        style: C.clone(cardProfile(c).primary),
        // shape name without its colour / variant suffix, e.g. "Nested Box"
        label: c.shape || (rc ? rc.label : c.name),
      };
      syncLocks(); if (locks.shape) toast('Shape locked — roll for variations of it');
    });
    // first hand: the Tick Cross + five fresh picks
    const tick = LIB.PRESETS.find(p => p.name === 'Tick Cross');
    const tp = C.decode(tick.code).profile;
    hand = [{ code: tick.code, name: tick.name, recipe: 'preset', shape: tick.name, analysis: GEN.analyze(tp.primary) }]
      .concat(GEN.deal(Object.assign(dealOpts(), { avoid: new Set([GEN.analyze(tp.primary).hash]) }), null, 5).map(toCard));
    hand.forEach(c => recentHashes.push(c.analysis.hash));
    renderHand(true);
    if (window.ResizeObserver) new ResizeObserver(() => { if (!$('#view-generate').hidden) genRender(); }).observe(genCanvas);
  }

  /** Roll variations of a library preset (Library → Variations). */
  function rollPreset(name) {
    genOpts.preset = name;
    if (genOpts.variation === 'none') genOpts.variation = 'light';
    saveGen(); buildGenOptions();
    $('#genFilters').open = true;
    location.hash = '#/generate';
    roll();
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
            rollPreset(p.name);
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
    if (r === 'generate') requestAnimationFrame(() => { renderHand(false); genRender(); });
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
    $$('.shot-clear').forEach(b => b.addEventListener('click', clearScreenshot));
    $('#importInput').addEventListener('keydown', e => { if (e.key === 'Enter') importFromInput(); });
    $('#inspectInput').addEventListener('input', renderInspector);
    $('#exportSaved').addEventListener('click', exportSaved);
    $('#importSaved').addEventListener('change', e => { if (e.target.files[0]) importSaved(e.target.files[0]); e.target.value = ''; });
    document.addEventListener('keydown', e => {
      if (!$('#view-generate').hidden && !e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
        const k = e.key.toLowerCase();
        if (k === ' ' && document.activeElement.tagName !== 'BUTTON') { e.preventDefault(); roll(); return; }
        if (/^[1-6]$/.test(k)) { select(+k - 1); return; }
        if (k === 'c') { $('#genCopy').click(); return; }
        if (k === 'h') { toggleHeart(sel); return; }
      }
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
    restoreScreenshot(() => {
      if (!customBg) return;
      if (savedViewBg === 'custom') { view.bg = 'custom'; syncToolbar(); }
      if (genOpts.bg === 'custom') $('#genBg').value = 'custom';
      drawPreview(); renderHand(false); genRender();
    });
  }

  init();
})();
