'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/codec.js');
const V = require('../js/render.js');

const prim = code => C.decode(code).profile.primary;

test('vertical-only inner lines draw a "|" (0 horizontal length, separate vertical length)', () => {
  const r = V.raster(prim('0;P;h;0;0l;0;0v;4;0g;1;0o;2;1b;0'), 10);
  assert.ok(r[5].includes('#') && r[14].includes('#'), r.join('\n'));
  assert.ok(!r[9].includes('#') && !r[10].includes('#'), r.join('\n')); // gap rows around centre
  assert.ok(r.every(row => !row.slice(0, 8).includes('#'))); // nothing to the left
});

test('2px-thick lines are centred on the screen centre (a pixel corner)', () => {
  const r = V.raster(prim('0;P;h;0;0l;3;0o;2;0a;1;1b;0'), 8);
  // Right arm: x = 8+2 .. 8+5, rows 7 and 8
  assert.equal(r[7].slice(10, 13), '###');
  assert.equal(r[8].slice(10, 13), '###');
  assert.equal(r[6].slice(10, 13), '...');
  // Left arm mirrors it: x = 3..5
  assert.equal(r[7].slice(3, 6), '###');
  assert.equal(r[7][6], '.');
});

test('offset 0 joins arms into a closed plus', () => {
  const r = V.raster(prim('0;P;h;0;0l;3;0o;0;0a;1;1b;0'), 6);
  assert.equal(r[6], '######'.padStart(9, '.').padEnd(12, '.'));
});

test('short thick lines close into a hollow square', () => {
  // thickness 6, length 1, offset 2 → square ring from -3..3 with a 4×4 hole
  const r = V.raster(prim('0;P;c;1;h;0;f;0;0t;6;0l;1;0o;2;0a;1;0f;0;1b;0'), 6);
  assert.equal(r[3], '...######...');
  assert.equal(r[4], '...#....#...');
  assert.equal(r[7], '...#....#...');
  assert.equal(r[8], '...######...');
});

test('centre dot is a square of the given size', () => {
  const r = V.raster(prim('0;P;h;0;d;1;z;4;0b;0;1b;0'), 4);
  assert.deepEqual(r, ['........', '........', '..####..', '..####..', '..####..', '..####..', '........', '........']);
});

test('thickness 0 or opacity 0 lines are invisible', () => {
  assert.equal(V.partRects(prim('0;P;0t;0;1b;0'), 0, 0).length, 0);
  assert.equal(V.partRects(prim('0;P;0a;0;1b;0'), 0, 0).length, 0);
});

test('movement / firing error spread only the lines that have it enabled', () => {
  const st = prim('0'); // inner: firing error only; outer: movement + firing
  const rest = V.partRects(st, 0, 0, {});
  const moving = V.partRects(st, 0, 0, { move: 1 });
  const inner = p => p.find(x => x.id === 'inner').rects[0].x;
  const outer = p => p.find(x => x.id === 'outer').rects[0].x;
  assert.equal(inner(moving), inner(rest));
  assert.ok(outer(moving) > outer(rest));
  const firing = V.partRects(st, 0, 0, { fire: 10 });
  assert.ok(inner(firing) > inner(rest));
});

// Outline model confirmed against the game by the owner (column "A"): every arm is drawn separately, outline then
// fill, in the order outer → inner → dot and right, left, top, bottom — so later outlines cut into earlier pieces.
const seen = (code, r) => V.composite(prim(code), r, '808080').map(row => row.map(h =>
  h === '808080' ? '.' : h === 'FFFFFF' ? '#' : h === '000000' ? 'x' : '?').join(''));

test('outlines overlap like in game: gapless plus gets a seam where the vertical arms are drawn over it', () => {
  assert.deepEqual(seen('0;P;o;1;0l;3;0o;0;0a;1;0f;0;1b;0', 7), [
    '..............',
    '..............',
    '..............',
    '.....xxxx.....',
    '.....x##x.....',
    '...xxx##xxx...',
    '...x#xxxx#x...',
    '...x#x##x#x...',
    '...xxx##xxx...',
    '.....x##x.....',
    '.....xxxx.....',
    '..............',
    '..............',
    '..............',
  ]);
});

test('outlines overlap like in game: hollow box shows horizontal dividers', () => {
  assert.deepEqual(seen('0;P;o;1;0t;6;0l;1;0o;2;0a;1;0f;0;1b;0', 7).slice(3, 11), [
    '...xxxxxxxx...',
    '...x######x...',
    '...xxxxxxxx...',
    '...x#x..x#x...',
    '...x#x..x#x...',
    '...xxxxxxxx...',
    '...x######x...',
    '...xxxxxxxx...',
  ]);
});

test('without outlines nothing changes (no seams)', () => {
  const rows = seen('0;P;h;0;0t;6;0l;1;0o;2;0a;1;0f;0;1b;0', 7);
  assert.ok(!rows.join('').includes('x'));
  assert.deepEqual(rows.slice(4, 10), ['....######....', '....#....#....', '....#....#....', '....#....#....', '....#....#....', '....######....']);
});

test('the dot is drawn last: its outline cuts into touching inner lines', () => {
  assert.deepEqual(seen('0;P;o;1;d;1;0l;3;0o;1;0a;1;0f;0;1b;0', 8).slice(3, 13), [
    '......xxxx......',
    '......x##x......',
    '......x##x......',
    '...xxxxxxxxxx...',
    '...x##x##x##x...',
    '...x##x##x##x...',
    '...xxxxxxxxxx...',
    '......x##x......',
    '......x##x......',
    '......xxxx......',
  ]);
});

test('union removes overlaps', () => {
  const u = V.union([{ x: 0, y: 0, w: 4, h: 2 }, { x: 2, y: 0, w: 4, h: 2 }]);
  assert.deepEqual(u, [{ x: 0, y: 0, w: 6, h: 2 }]);
});
