/*
 * Crosshair Forge — pixel-accurate crosshair renderer.
 *
 * Model (as VALORANT draws at native resolution; sizes are SCREEN PIXELS):
 *  - The crosshair centre is the screen centre, a pixel corner.
 *  - Each line is a rectangle `thickness` px across (floor(t/2) above/left of centre), running from `offset` to
 *    `offset + length` px out from the centre. Vertical arms use the vertical length when "separate vertical length"
 *    (code key 0g / 1g) is on.
 *  - The centre dot is a `thickness` px square.
 *  - Outlines grow every rectangle of a part by `outline thickness` px on each side, drawn underneath.
 *  - Each part (dot, inner lines, outer lines, and their outlines) is filled as the union of its rectangles, so
 *    overlapping arms (offset 0) don't double-blend at reduced opacity.
 * Movement / firing error spreads and the fade curve are approximations: Riot doesn't publish them.
 *
 * Works in the browser (window.VRender) and Node (pure geometry only).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./codec.js'));
  else root.VRender = factory(root.VCodec);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const R = (x, y, w, h) => ({ x, y, w, h });

  /**
   * Rectangles of each visible part, in game pixels around centre (cx, cy).
   * opts: { move: 0..1 movement inaccuracy, fire: px of firing error, fade: bool,
   *         withHidden: also return 0-opacity parts (their outlines are still drawn) }
   * Returns [{ id: 'dot'|'inner'|'outer', rects, opacity }].
   */
  function partRects(st, cx, cy, opts) {
    opts = opts || {};
    const parts = [];
    if (st.dot && (st.dotOpacity > 0 || opts.withHidden)) {
      const d = Math.max(1, Math.round(st.dotThickness));
      const h = Math.floor(d / 2);
      parts.push({ id: 'dot', rects: [R(cx - h, cy - h, d, d)], opacity: st.dotOpacity });
    }
    for (const id of ['inner', 'outer']) {
      const l = st[id];
      const rects = lineRects(l, cx, cy, opts, opts.withHidden);
      if (!rects) continue;
      let op = l.opacity;
      if (opts.fade && l.firingError && opts.fire) {
        op *= lerp(1, 0.35, clamp((opts.fire * l.firingMult) / 30, 0, 1));
      }
      parts.push({ id, rects, opacity: op });
    }
    return parts;
  }

  function lineRects(l, cx, cy, opts, withHidden) {
    if (!l.show || (l.opacity <= 0 && !withHidden)) return null;
    const t = Math.round(l.thickness);
    if (t <= 0) return null;
    const len = Math.round(l.length);
    const lenV = Math.round(l.unlinked ? l.lengthV : l.length);
    if (len <= 0 && lenV <= 0) return null;
    const spread = (l.movementError ? (opts.move || 0) * 14 * l.movementMult : 0)
                 + (l.firingError ? (opts.fire || 0) * l.firingMult : 0);
    const off = Math.round(l.offset + spread);
    const half = Math.floor(t / 2);
    const r = [];
    const arm = (rect, name) => Object.assign(rect, { arm: name });
    if (len > 0) {
      r.push(arm(R(cx + off, cy - half, len, t), 'right'));
      r.push(arm(R(cx - off - len, cy - half, len, t), 'left'));
    }
    if (lenV > 0) {
      r.push(arm(R(cx - half, cy - off - lenV, t, lenV), 'top'));
      r.push(arm(R(cx - half, cy + off, t, lenV), 'bottom'));
    }
    return r;
  }

  const lerp = (a, b, t) => a + (b - a) * t;

  /** Non-overlapping rectangles covering the union of `rects` (horizontal bands). */
  function union(rects) {
    const list = rects.filter(r => r.w > 0 && r.h > 0);
    if (list.length <= 1) return list;
    const ys = [...new Set(list.flatMap(r => [r.y, r.y + r.h]))].sort((a, b) => a - b);
    const bands = [];
    for (let i = 0; i + 1 < ys.length; i++) {
      const y0 = ys[i], y1 = ys[i + 1];
      const row = list.filter(r => r.y <= y0 && r.y + r.h >= y1).sort((a, b) => a.x - b.x);
      let a = 0, b = 0, open = false;
      for (const r of row) {
        if (open && r.x <= b) { b = Math.max(b, r.x + r.w); continue; }
        if (open) bands.push(R(a, y0, b - a, y1 - y0));
        a = r.x; b = r.x + r.w; open = true;
      }
      if (open) bands.push(R(a, y0, b - a, y1 - y0));
    }
    return bands;
  }

  const grow = (r, o) => R(r.x - o, r.y - o, r.w + 2 * o, r.h + 2 * o);
  /** An outline is a hollow frame `o` px wide around the piece (community "outline-only" designs rely on this). */
  const ring = (r, o) => [R(r.x - o, r.y - o, r.w + 2 * o, o), R(r.x - o, r.y + r.h, r.w + 2 * o, o), R(r.x - o, r.y, o, r.h), R(r.x + r.w, r.y, o, r.h)];

  function rgba(hex, a) {
    const n = parseInt(hex, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${clamp(a, 0, 1).toFixed(4)})`;
  }

  /**
   * How pieces are painted. VALORANT draws every piece (each line arm, the centre dot) as its own element with its own
   * outline, one after another — so a later piece's outline is painted OVER earlier pieces where they touch. That is
   * why gapless plusses, box crosshairs and dot + touching lines show dark seams in game.
   *   order:      part draw order, first → last (later parts' outlines cover earlier fills)
   *   armOrder:   arm draw order inside a line group
   *   perPiece:   true = each piece outline+fill in turn (game behaviour); false = all outlines, then all fills, merged
   * Outlines are hollow frames whose opacity is independent of the line/dot opacity, so a piece with opacity 0 still
   * shows its outline. Community designs (rings, grids, "outline-only" flowers) depend on both facts.
   */
  const PAINT = { order: ['outer', 'inner', 'dot'], armOrder: ['right', 'left', 'top', 'bottom'], perPiece: true };

  /**
   * Ordered paint operations [{ rect, hex, alpha, kind: 'outline'|'fill', part, arm }] for a style — the single source
   * of truth for drawing (drawStyle) and for tests (composite()).
   */
  function paintOps(st, cx, cy, opts, model) {
    const m = Object.assign({}, PAINT, model || {});
    const col = C.effectiveColor(st);
    const outlined = st.outlines && st.outlineThickness > 0 && st.outlineOpacity > 0;
    const parts = partRects(st, cx, cy, Object.assign({}, opts, { withHidden: outlined }));
    const byId = Object.fromEntries(parts.map(p => [p.id, p]));
    const o = Math.max(1, Math.round(st.outlineThickness));
    const outA = () => clamp(st.outlineOpacity, 0, 1);
    const ops = [];
    const pieces = [];
    for (const id of m.order) {
      const p = byId[id];
      if (!p) continue;
      if (id === 'dot') { pieces.push({ p, rect: p.rects[0], arm: 'dot' }); continue; }
      // partRects lists arms as right, left (if horizontal length) then top, bottom (if vertical length)
      const arms = armsOf(p.rects);
      for (const a of m.armOrder) if (arms[a]) pieces.push({ p, rect: arms[a], arm: a });
    }
    if (m.perPiece === 'group') {
      // each part (outer lines, inner lines, dot) is one element: its merged outline, then its merged fill
      for (const id of m.order) {
        const p = byId[id];
        if (!p) continue;
        if (outlined) for (const r of union(p.rects.map(r => grow(r, o)))) ops.push({ rect: r, hex: '000000', alpha: outA(p), kind: 'outline', part: id });
        if (p.opacity > 0) for (const r of union(p.rects)) ops.push({ rect: r, hex: col.hex, alpha: p.opacity * col.alpha, kind: 'fill', part: id });
      }
    } else if (m.perPiece) {
      for (const { p, rect, arm } of pieces) {
        if (outlined) for (const rr of ring(rect, o)) ops.push({ rect: rr, hex: '000000', alpha: outA(p), kind: 'outline', part: p.id, arm });
        if (p.opacity > 0) ops.push({ rect, hex: col.hex, alpha: p.opacity * col.alpha, kind: 'fill', part: p.id, arm });
      }
    } else {
      if (outlined) for (const p of parts) for (const r of union(p.rects.map(r => grow(r, o)))) ops.push({ rect: r, hex: '000000', alpha: outA(p), kind: 'outline', part: p.id });
      for (const p of parts) if (p.opacity > 0) for (const r of union(p.rects)) ops.push({ rect: r, hex: col.hex, alpha: p.opacity * col.alpha, kind: 'fill', part: p.id });
    }
    return ops;
  }

  const armsOf = rects => Object.fromEntries(rects.map(r => [r.arm, r]));

  /** Draws a style onto a 2D context whose pixels are game pixels (identity transform). */
  function drawStyle(ctx, st, cx, cy, opts, model) {
    for (const op of paintOps(st, cx, cy, opts, model)) {
      ctx.fillStyle = rgba(op.hex, op.alpha);
      ctx.fillRect(op.rect.x, op.rect.y, op.rect.w, op.rect.h);
    }
  }

  /**
   * Software compositor for tests/debugging: paints ops over a background on a (2r)² grid and returns
   * rows of RGB hex strings. Uses straight "source-over" alpha like a canvas.
   */
  function composite(st, r, bgHex, opts, model) {
    const bg = parseInt(bgHex || '808080', 16);
    const px = Array.from({ length: 4 * r * r }, () => [(bg >> 16) & 255, (bg >> 8) & 255, bg & 255]);
    for (const op of paintOps(st, r, r, opts, model)) {
      const n = parseInt(op.hex, 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255], a = clamp(op.alpha, 0, 1);
      for (let y = Math.max(0, op.rect.y); y < Math.min(2 * r, op.rect.y + op.rect.h); y++) {
        for (let x = Math.max(0, op.rect.x); x < Math.min(2 * r, op.rect.x + op.rect.w); x++) {
          const p = px[y * 2 * r + x];
          for (let k = 0; k < 3; k++) p[k] = Math.round(c[k] * a + p[k] * (1 - a));
        }
      }
    }
    const rows = [];
    for (let y = 0; y < 2 * r; y++) rows.push(px.slice(y * 2 * r, (y + 1) * 2 * r).map(p => p.map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase()));
    return rows;
  }

  /** Sniper scope centre dot (size → radius mapping is an approximation). */
  function drawSniperDot(ctx, dot, cx, cy) {
    if (!dot.show || dot.opacity <= 0) return;
    const col = C.effectiveColor(dot);
    const r = Math.max(1, dot.size * 2.5);
    ctx.fillStyle = rgba(col.hex, dot.opacity * col.alpha);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  /** Bounding radius (game px) of a style at rest, including outlines — used to auto-fit thumbnails. */
  function extent(st, opts) {
    let m = 0;
    for (const p of partRects(st, 0, 0, opts)) {
      for (const r of p.rects) m = Math.max(m, Math.abs(r.x), Math.abs(r.y), Math.abs(r.x + r.w), Math.abs(r.y + r.h));
    }
    return m + (st.outlines ? Math.round(st.outlineThickness) : 0);
  }

  /** ASCII raster of a style's fill pixels on a (2r)² grid (tests / debugging). */
  function raster(st, r) {
    const rows = Array.from({ length: 2 * r }, () => Array(2 * r).fill('.'));
    for (const p of partRects(st, r, r, {})) {
      for (const q of p.rects) {
        for (let y = 0; y < 2 * r; y++) for (let x = 0; x < 2 * r; x++) {
          if (x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h) rows[y][x] = '#';
        }
      }
    }
    return rows.map(row => row.join(''));
  }

  return { PAINT, partRects, paintOps, composite, union, drawStyle, drawSniperDot, extent, raster, rgba };
});
