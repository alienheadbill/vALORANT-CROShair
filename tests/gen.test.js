'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/codec.js');
const V = require('../js/render.js');
const G = require('../js/gen.js');

// deterministic PRNG so failures are reproducible
function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }

function assertGood(g, label) {
  const code = C.encode(g.profile);
  const d = C.decode(code);
  assert.ok(d.ok, code);
  assert.deepEqual(d.warnings, [], `${label}: ${code}`);
  assert.deepEqual(C.diff(d.profile, g.profile), [], `${code} does not round-trip`);
  assert.ok(V.paintOps(g.profile.primary, 0, 0, {}).some(op => op.alpha >= 0.3), `invisible: ${code}`);
  assert.ok(g.name && g.name.length > 2, label);
  return code;
}

test('every recipe builds valid, visible, in-range crosshairs at every size', () => {
  const r = rng(11);
  for (const rc of G.RECIPES.filter(x => !x.preset)) {
    for (const s of [0, 1, 2]) {
      for (let i = 0; i < 60; i++) {
        const p = C.defaultProfile();
        const st = p.primary;
        st.outer.show = false;
        rc.build(st, s, { rand: r, int: (a, b) => a + Math.floor(r() * (b - a + 1)), pick: a => a[Math.floor(r() * a.length)], chance: x => r() < x });
        const code = C.encode(p);
        const d = C.decode(code);
        assert.deepEqual(d.warnings, [], `${rc.id}/${s}: ${code}`);
        assert.ok(G.analyze(st).visible, `${rc.id} invisible: ${code}`);
      }
    }
  }
});

test('deal: 6 distinct, valid crosshairs at every dial position and filter', () => {
  const r = rng(42);
  for (const mode of [0, 0.25, 0.5, 0.75, 1]) {
    for (const size of ['any', 'small', 'large']) {
      for (const color of ['any', 5, 'custom']) {
        for (let k = 0; k < 4; k++) {
          const hand = G.deal({ mode, size, color }, r);
          assert.equal(hand.length, 6);
          assert.equal(new Set(hand.map(h => h.analysis.hash)).size, 6, 'duplicate in hand');
          hand.forEach(h => assertGood(h, `mode ${mode}`));
          if (color === 5) hand.forEach(h => assert.equal(C.effectiveColor(h.profile.primary).hex, '00FFFF'));
        }
      }
    }
  }
});

test('the dial works: practical hands are practical, interesting hands are interesting', () => {
  const r = rng(7);
  const avg = (mode, key) => {
    let s = 0, n = 0;
    for (let i = 0; i < 25; i++) for (const h of G.deal({ mode }, r)) { s += h.analysis[key]; n++; }
    return s / n;
  };
  const pp = avg(0, 'practical'), pi = avg(0, 'interest');
  const ip = avg(1, 'practical'), ii = avg(1, 'interest');
  assert.ok(pp >= 80, `practical mode avg practical score ${pp}`);
  assert.ok(ii > pi + 20, `interesting mode should be clearly more interesting (${ii} vs ${pi})`);
  assert.ok(ip >= 25, `interesting mode still usable (${ip})`);
  // in practical mode the centre card is ranked-ready
  for (let i = 0; i < 20; i++) assert.ok(G.deal({ mode: 0 }, r)[2].analysis.badges.includes('Ranked-ready'));
});

test('analysis: obvious cases score as expected', () => {
  const st = code => C.decode(code).profile.primary;
  const micro = G.analyze(st('0;P;c;5;h;0;f;0;0l;3;0o;2;0a;1;0f;0;1b;0'));
  assert.ok(micro.practical >= 85 && micro.badges.includes('Ranked-ready'), JSON.stringify(micro));
  const blob = G.analyze(st('0;P;c;7;h;0;d;1;z;6;0t;10;0l;10;0o;0;0a;1;0f;0;1b;0'));
  assert.ok(blob.practical < 40, 'giant blob is not practical: ' + blob.practical);
  const nested = G.analyze(st('0;P;h;0;f;0;0t;4;0l;1;0o;1;0a;1;0f;0;1t;8;1l;1;1o;3;1a;1;1m;0;1f;0'));
  assert.equal(nested.holes, 2);
  assert.ok(nested.interest >= 60 && nested.badges.includes('Fun'), JSON.stringify(nested));
  const box = G.analyze(st('0;P;c;1;h;0;f;0;0t;6;0l;1;0o;2;0a;1;0f;0;1b;0'));
  assert.equal(box.holes, 1); assert.equal(box.pieces, 1);
  const paleNoOutline = G.analyze(st('0;P;h;0;f;0;0l;3;0o;2;0a;1;0f;0;1b;0'));
  const paleOutlined = G.analyze(st('0;P;o;1;f;0;0l;3;0o;2;0a;1;0f;0;1b;0'));
  assert.ok(paleOutlined.contrast > paleNoOutline.contrast);
});

test('locks: colour lock keeps the colour, shape lock keeps the character', () => {
  const r = rng(3);
  const ref = C.decode('0;P;c;8;u;FF5CF0FF;h;0;b;1;f;0;0t;6;0l;1;0o;2;0a;1;0f;0;1b;0').profile.primary;
  for (const h of G.deal({ mode: 0.5, lockColor: ref }, r)) assert.equal(C.effectiveColor(h.profile.primary).hex, 'FF5CF0');
  for (const h of G.deal({ mode: 0.5, lockShape: ref }, r)) {
    assertGood(h, 'lockShape');
    assert.equal(h.analysis.holes, 1, 'hollow box stays a hollow box');
  }
});

test('preset rolls: exact, light and wild stay valid; exact first card is the preset', () => {
  const r = rng(99);
  const pool = G.presetPool();
  assert.ok(pool.length >= 30);
  assert.ok(pool.some(p => p.name === 'Tick Cross') && pool.some(p => p.name === 'Framed Box'));
  for (const variation of ['none', 'light', 'wild']) {
    for (const p of pool) {
      const hand = G.deal({ preset: p.name, variation, mode: 0.5 }, r);
      hand.forEach(h => assertGood(h, `${p.name}/${variation}`));
      if (variation === 'none') assert.equal(C.encode(hand[0].profile), p.code);
      assert.equal(hand[0].basedOn, p.name);
    }
  }
});

test('likes nudge recipe weights', () => {
  const count = likes => { const r = rng(5); let n = 0; for (let i = 0; i < 40; i++) n += G.deal({ mode: 0.5, likes }, r).filter(h => h.recipe === 'nested').length; return n; };
  assert.ok(count({ nested: 10 }) > count({}));
});

test('Advanced → Randomize compatibility (generate)', () => {
  const r = rng(1);
  for (let i = 0; i < 100; i++) assertGood(G.generate({}, r), 'generate');
  assertGood(G.generate({ style: 'preset', preset: 'Tick Cross', variation: 'light' }, r), 'generate preset');
});

test('frame recipes never get outlines (in game, outline seams would cut the frame apart)', () => {
  const r = rng(21);
  const frames = new Set(G.RECIPES.filter(x => x.frame).map(x => x.id));
  assert.ok(frames.size >= 5);
  let n = 0;
  for (let i = 0; i < 60; i++) for (const h of G.deal({ mode: 0.8 }, r)) {
    if (frames.has(h.recipe)) { n++; assert.equal(h.profile.primary.outlines, false, h.name); }
  }
  assert.ok(n > 20);
});

test('generated outlines respect spacing rules (no outline seams across the centre)', () => {
  const r = rng(77);
  let outlined = 0;
  for (let i = 0; i < 80; i++) for (const h of G.deal({ mode: i % 2 ? 0 : 0.5 }, r)) {
    const st = h.profile.primary;
    if (!st.outlines || h.recipe === 'preset' || h.recipe === 'locked' || h.recipe === 'remix') continue; // remixes keep their seed's outline design
    outlined++;
    const l = st.inner, t = st.outlineThickness;
    if (!l.show) continue;
    assert.ok(l.offset >= 2 * t, `${h.name}: offset ${l.offset} < 2×${t}`);
    if (st.dot) assert.ok(l.offset >= st.dotThickness / 2 + t + 1, `${h.name}: dot outline would cut the lines`);
  }
  assert.ok(outlined > 10, 'outlines still appear on suitable rolls');
});

test('community seeds: loaded, valid, and remixes are valid, visible codes', () => {
  assert.ok(G.seedCount() >= 80, 'seed count ' + G.seedCount());
  const r = rng(2024);
  let remixes = 0;
  for (let i = 0; i < 120; i++) for (const h of G.deal({ mode: 0.9 }, r)) {
    assertGood(h, 'remix deal');
    if (h.recipe === 'remix') remixes++;
  }
  assert.ok(remixes > 200, 'interesting mode is mostly remixes: ' + remixes);
});

test('variety: hands look different from each other and from recent hands', () => {
  const r = rng(31);
  const recent = [];
  let minPair = 1, nearRepeats = 0, total = 0;
  for (let i = 0; i < 30; i++) {
    const hand = G.deal({ mode: 1, avoid: new Set(recent) }, r);
    for (let a = 0; a < hand.length; a++) for (let b = a + 1; b < hand.length; b++) minPair = Math.min(minPair, G.distance(hand[a].analysis.hash, hand[b].analysis.hash));
    for (const h of hand) {
      total++;
      if (recent.some(x => G.distance(x, h.analysis.hash) < 0.15)) nearRepeats++;
      recent.push(h.analysis.hash);
      if (recent.length > 36) recent.shift();
    }
  }
  assert.ok(minPair >= 0.25, 'cards within a hand are clearly different: ' + minPair.toFixed(2));
  assert.ok(nearRepeats / total < 0.05, `near-repeats vs recent hands: ${nearRepeats}/${total}`);
});

test('interesting hands score clearly higher than practical hands, and plain crosses are not "interesting"', () => {
  const C2 = require('../js/codec.js');
  assert.ok(G.analyze(C2.decode('0').profile.primary).interest < 40, 'factory crosshair is not interesting');
  assert.ok(G.analyze(C2.decode('0;P;c;5;h;0;f;0;0l;3;0o;2;0a;1;0f;0;1b;0').profile.primary).interest < 40);
  const fishnet = G.analyze(C2.decode('0;P;o;1;d;1;a;0;f;0;0t;8;0l;2;0o;5;0a;0;0f;0;1l;8;1o;2;1a;0;1m;0;1f;0').profile.primary);
  assert.ok(fishnet.visible && fishnet.ghost && fishnet.interest >= 80, 'outline-only lattice is visible and interesting');
});
