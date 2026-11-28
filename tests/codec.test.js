// Run: node --test tests/
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/codec.js');
const { PRESETS } = require('../js/presets.js');

const near = (a, b) => Math.abs(a - b) < 6e-4;

// Codes exported by the game itself (published player settings), i.e. canonical:
// re-encoding must reproduce them byte for byte.
const CANONICAL = [
  '0;P;c;5;h;0;0l;4;0o;2;0a;1;1b;0',
  '0;P;h;0;0l;3;0o;0;0a;1;0f;0;1b;0',
  '0;s;1;P;o;1;d;1;m;1;0b;0;1b;0',
  '0;s;1;P;c;5;o;1;d;1;z;3;f;0;0t;6;0l;0;0a;1;0f;0;1b;0;S;c;6;s;0.949;o;1',
  '0;s;1;P;c;8;u;FFFFCCFF;h;0;b;1;f;0;0l;4;0o;0;0a;1;0f;0;1b;0',
  '0;p;0;s;1;P;c;5;h;0;d;1;z;1;f;0;m;1;0t;1;0l;2;0o;1;0a;1;0e;0.847;1b;0;A;o;1;d;1;z;3;f;0;s;0;0b;0;1b;0;S;c;0;s;0.7;o;0.7',
  '0;s;1;P;c;8;u;000000FF;o;1;b;1;0t;3;0l;1;0v;0;0g;1;0o;0;0a;1;0f;0;1t;1;1l;4;1g;1;1o;0;1a;1;1m;0;1f;0;S;s;0.664;o;1',
  '0;P;c;5;h;0;f;0;0l;4;0o;2;0a;1;0f;0;1b;0',
  '0;s;1;P;c;5;o;1;f;0;m;1;0l;2;0v;2;0g;1;0o;0;0a;1;0f;0;1b;0;S;c;5;s;0.7;o;1',
  // split ADS / sniper profiles
  '0;p;0;s;1;P;c;7;u;64AAE6FF;h;0;f;0;0l;5;0o;0;0a;1;0f;0;1b;0;A;c;7;u;EF92BFFF;o;1;d;1;f;0;s;0;0b;0;1b;0;S;o;1',
  '0;p;0;s;1;P;o;1;f;0;0t;1;0l;2;0o;2;0a;1;0f;0;1b;0;A;o;1;d;1;0b;0;1b;0;S;s;0.359;o;1',
  '0;p;0;s;1;P;o;1;f;0;0t;1;0l;2;0a;1;0f;0;1l;0;A;o;1;d;1;z;1;0l;0;1l;0;S;c;0;s;0.75;o;1',
  '0;p;0;P;c;5;u;A020F0FF;h;0;f;0;0l;4;0o;2;0a;1;0f;0;1b;0',
  '0;p;0;P;c;1;A;c;5;S;c;0', // A / S without s;1: ignored by the game, but preserved
  // unlinked vertical lengths
  '0;P;h;0;0l;0;0v;4;0g;1;0o;2;1b;0',
  '0;P;h;0;0l;5;0v;0;0g;1;1l;0;1v;4;1g;1;1o;4',
  // unknown keys / sections survive
  '0;s;1;P;c;1;S;o;1;F;c;5;0l;3',
  '0;P;c;1;NAME;"Test"',
  '0;q;1;P;c;1;zz;5',
  '0;s;1;S;o;1;q;2',
];

test('"0" is the factory default, and the default encodes to "0"', () => {
  const r = C.decode('0');
  assert.ok(r.ok);
  assert.deepEqual(C.diff(r.profile, C.defaultProfile()), []);
  assert.equal(C.encode(C.defaultProfile()), '0');
});

test('factory defaults match the game', () => {
  const p = C.defaultProfile().primary;
  assert.equal(p.colorIndex, 0);
  assert.equal(p.outlines, true); assert.equal(p.outlineThickness, 1); assert.equal(p.outlineOpacity, 0.5);
  assert.equal(p.dot, false); assert.equal(p.dotThickness, 2); assert.equal(p.dotOpacity, 1);
  assert.deepEqual(p.inner, { show: true, thickness: 2, length: 6, lengthV: 6, unlinked: false, offset: 3, opacity: 0.8, movementError: false, movementMult: 1, firingError: true, firingMult: 1 });
  assert.deepEqual(p.outer, { show: true, thickness: 2, length: 2, lengthV: 2, unlinked: false, offset: 10, opacity: 0.35, movementError: true, movementMult: 1, firingError: true, firingMult: 1 });
  const s = C.defaultProfile().sniper;
  assert.equal(s.show, true); assert.equal(s.colorIndex, 7); assert.equal(s.size, 1); assert.equal(s.opacity, 0.75);
});

test('rejects things that are not codes', () => {
  for (const bad of ['', '   ', 'hello', '1;P;c;5', 'P;c;5', '0;P;c', '0;P;toolong;1', null, undefined]) {
    assert.equal(C.decode(bad).ok, false, String(bad));
  }
});

test('tolerates whitespace and a trailing ";"', () => {
  const r = C.decode(' 0;P;c;5; ');
  assert.ok(r.ok);
  assert.equal(r.profile.primary.colorIndex, 5);
});

for (const code of CANONICAL) {
  test(`round-trips exactly: ${code}`, () => {
    const r = C.decode(code);
    assert.ok(r.ok, r.error);
    assert.equal(C.encode(r.profile), code);
    const again = C.decode(C.encode(r.profile));
    assert.deepEqual(C.diff(r.profile, again.profile), []);
  });
}

test('decodes the meaning of real codes correctly', () => {
  let p = C.decode(CANONICAL[0]).profile;
  assert.equal(C.effectiveColor(p.primary).hex, '00FFFF');
  assert.equal(p.primary.outlines, false);
  assert.equal(p.primary.inner.length, 4); assert.equal(p.primary.inner.offset, 2); assert.equal(p.primary.inner.opacity, 1);
  assert.equal(p.primary.inner.firingError, true);
  assert.equal(p.primary.outer.show, false);

  p = C.decode(CANONICAL[3]).profile;
  assert.equal(p.primary.dot, true); assert.equal(p.primary.dotThickness, 3); assert.equal(p.primary.fade, false);
  assert.equal(p.sniper.colorIndex, 6); assert.ok(near(p.sniper.size, 0.949)); assert.equal(p.sniper.opacity, 1);

  p = C.decode(CANONICAL[4]).profile;
  const col = C.effectiveColor(p.primary);
  assert.equal(col.hex, 'FFFFCC'); assert.equal(col.custom, true);

  p = C.decode(CANONICAL[5]).profile;
  assert.equal(C.adsIsOwn(p), true);
  assert.equal(C.styleFor(p, 'ads'), p.ads);
  assert.equal(p.ads.dot, true); assert.equal(p.ads.dotThickness, 3); assert.equal(p.ads.showSpectated, false);
  assert.ok(near(p.primary.inner.firingMult, 0.847));

  p = C.decode(CANONICAL[6]).profile;
  assert.equal(C.effectiveColor(p.primary).hex, '000000');
  assert.equal(p.primary.inner.unlinked, true); assert.equal(p.primary.inner.lengthV, 0);
  assert.equal(p.primary.outer.length, 4); assert.equal(p.primary.outer.lengthV, 2); assert.equal(p.primary.outer.movementError, false);
});

test('advanced-options gate: ADS / Sniper only drawn when enabled', () => {
  const p = C.decode('0;p;0;P;c;5;u;A020F0FF;h;0;f;0;0l;4;0o;2;0a;1;0f;0;1b;0').profile;
  assert.equal(C.adsIsOwn(p), false);
  assert.equal(C.styleFor(p, 'ads'), p.primary);
  assert.equal(C.sniperFor(p).colorIndex, 7);

  const gated = C.decode('0;p;0;P;c;1;A;c;5;S;c;0');
  assert.ok(gated.warnings.some(w => /ADS section/.test(w)));
  assert.ok(gated.warnings.some(w => /Sniper section/.test(w)));
  assert.equal(C.styleFor(gated.profile, 'ads'), gated.profile.primary);
});

test('encoder emits sections like the game', () => {
  const p = C.defaultProfile();
  p.general.usePrimaryForAds = false;
  p.ads.dot = true;
  p.sniper.colorIndex = 5;
  assert.equal(C.encode(p), '0;p;0');
  p.general.advanced = true;
  assert.equal(C.encode(p), '0;p;0;s;1;A;d;1;S;c;5');
});

test('custom colour writes c;8 + u + b;1 (picking a hex without c;8 is a classic bug)', () => {
  const p = C.defaultProfile();
  C.setColor(p.primary, '#00e5ff');
  assert.equal(C.encode(p), '0;P;c;8;u;00E5FFFF;b;1');
  C.setColor(p.primary, 5);
  assert.equal(C.encode(p), '0;P;c;5;u;00E5FFFF'); // stale hex kept, like the game
  assert.equal(C.effectiveColor(p.primary).hex, '00FFFF');
});

test('custom sniper colour', () => {
  const p = C.defaultProfile();
  p.general.advanced = true;
  C.setColor(p.sniper, '123456');
  assert.equal(C.encode(p), '0;s;1;S;b;1;c;8;t;123456FF');
  assert.equal(C.effectiveColor(C.decode(C.encode(p)).profile.sniper).hex, '123456');
});

test('out-of-range values are clamped to in-game limits, with a warning', () => {
  const r = C.decode('0;P;0l;60;0v;60;0g;1;1l;30;1o;99;0t;25;z;9;t;0;0a;2');
  assert.ok(r.ok);
  const s = r.profile.primary;
  assert.equal(s.inner.length, 20); assert.equal(s.inner.lengthV, 20);
  assert.equal(s.outer.length, 10); assert.equal(s.outer.offset, 40);
  assert.equal(s.inner.thickness, 10); assert.equal(s.dotThickness, 6); assert.equal(s.outlineThickness, 1);
  assert.equal(s.inner.opacity, 1);
  assert.ok(r.warnings.length >= 8);
  assert.equal(C.encode(r.profile), '0;P;z;6;0t;10;0l;20;0v;20;0g;1;0a;1;1l;10;1o;40');
});

test('non-canonical code (any order, explicit defaults, 6-digit hex) normalises', () => {
  const messy = '0;P;c;8;b;1;t;1;o;1;z;2;a;1;0t;2;0l;6;0v;6;0o;3;0a;0.8;0s;1;0e;1;1t;2;1l;2;1v;2;1o;10;1a;0.35;1s;1;1e;1;u;FFFFFF;d;1;h;1;0g;0;1g;0;0f;0;1f;1;0m;0;1m;1;0b;0;1b;0;m;0';
  const r = C.decode(messy);
  assert.ok(r.ok);
  assert.equal(C.encode(r.profile), '0;P;c;8;o;1;d;1;b;1;0b;0;0f;0;1b;0');
});

test('number format: up to 3 decimals, no trailing zeros', () => {
  assert.equal(C.fmt(0.5), '0.5'); assert.equal(C.fmt(1), '1'); assert.equal(C.fmt(0.3745), '0.375');
  assert.equal(C.fmt(0), '0'); assert.equal(C.fmt(-0.0001), '0'); assert.equal(C.fmt(12.25), '12.25');
});

test('code inspector tokens carry field metadata and notes', () => {
  const r = C.decode('0;s;1;P;c;5;0l;99;zz;1');
  const t = r.tokens.find(x => x.key === '0l');
  assert.equal(t.field.label, 'Inner Line Length');
  assert.match(t.note, /clamps/);
  assert.equal(r.tokens.find(x => x.key === 'zz').field, null);
});

test('every library preset is a valid, canonical, warning-free code', () => {
  assert.ok(PRESETS.length >= 20);
  const names = new Set();
  for (const pr of PRESETS) {
    assert.ok(!names.has(pr.name), 'duplicate name ' + pr.name);
    names.add(pr.name);
    const r = C.decode(pr.code);
    assert.ok(r.ok, `${pr.name}: ${r.error}`);
    assert.deepEqual(r.warnings, [], pr.name);
    assert.equal(C.encode(r.profile), pr.code, `${pr.name} is not canonical`);
  }
});
