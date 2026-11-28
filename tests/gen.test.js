'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/codec.js');
const V = require('../js/render.js');
const G = require('../js/gen.js');

// deterministic PRNG so failures are reproducible
function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }

test('every roll is a valid, visible, in-range, canonical crosshair', () => {
  const r = rng(42);
  for (const style of G.STYLES.map(s => s.id)) {
    for (const size of G.SIZES.map(s => s.id)) {
      for (const color of ['any', 'custom', 0, 5, 7]) {
        for (let i = 0; i < 40; i++) {
          const g = G.generate({ style, size, color }, r);
          const code = C.encode(g.profile);
          const d = C.decode(code);
          assert.ok(d.ok, code);
          assert.deepEqual(d.warnings, [], `${style}/${size}/${color}: ${code}`);
          assert.deepEqual(C.diff(d.profile, g.profile), [], `${code} does not round-trip`);
          assert.ok(V.partRects(g.profile.primary, 0, 0, {}).length > 0, `invisible: ${code}`);
          assert.ok(g.name && g.name.length > 3);
        }
      }
    }
  }
});

test('style and colour options are honoured', () => {
  const r = rng(7);
  for (let i = 0; i < 50; i++) {
    const dot = G.generate({ style: 'dot' }, r).profile.primary;
    assert.ok(dot.dot && !dot.inner.show && !dot.outer.show);
    const box = G.generate({ style: 'box' }, r).profile.primary;
    assert.ok(box.inner.thickness >= box.inner.length, 'box lines are at least as thick as long');
    const red = G.generate({ color: 7 }, r).profile.primary;
    assert.equal(C.effectiveColor(red).hex, 'FF0000');
    const custom = G.generate({ color: 'custom' }, r).profile.primary;
    assert.equal(C.effectiveColor(custom).custom, true);
  }
});

test('hollow boxes really close into a ring', () => {
  const r = rng(3);
  let checked = 0;
  for (let i = 0; i < 200 && checked < 20; i++) {
    const g = G.generate({ style: 'box' }, r);
    const l = g.profile.primary.inner;
    if (l.thickness !== 2 * (l.offset + l.length)) continue;
    const ext = l.offset + l.length;
    const ras = V.raster(g.profile.primary, ext + 2);
    const top = ras[2]; // first row of the ring
    assert.equal(top.split('#').length - 1, 2 * ext, top);
    checked++;
  }
  assert.ok(checked > 5);
});

test('preset rolls: exact, light and wild variations stay valid and visible', () => {
  const r = rng(99);
  const pool = G.presetPool();
  assert.ok(pool.length >= 30);
  assert.ok(pool.some(p => p.name === 'Tick Cross') && pool.some(p => p.name === 'Framed Box'));
  for (const variation of ['none', 'light', 'wild']) {
    for (const p of pool) {
      for (let i = 0; i < 15; i++) {
        const g = G.generate({ style: 'preset', preset: p.name, variation }, r);
        const code = C.encode(g.profile);
        const d = C.decode(code);
        assert.deepEqual(d.warnings, [], `${p.name}/${variation}: ${code}`);
        assert.ok(V.partRects(g.profile.primary, 0, 0, {}).length > 0, `invisible: ${code}`);
        assert.equal(g.basedOn, p.name);
        if (variation === 'none') assert.equal(code, p.code);
      }
    }
  }
});

test('"Surprise me" sometimes starts from a preset', () => {
  const r = rng(5);
  const based = Array.from({ length: 200 }, () => G.generate({}, r)).filter(g => g.basedOn).length;
  assert.ok(based > 30 && based < 120, String(based));
});
