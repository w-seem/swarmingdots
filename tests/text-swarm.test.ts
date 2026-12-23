import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SHAPES, VARIANTS as MORPH_VARIANTS } from '../src/morph/variants.ts';
import { corners } from '../src/text-swarm/gl.ts';
import { DEFAULT_SETTINGS } from '../src/text-swarm/settings.ts';
import { fontFamily, fontFile, VARIANTS, variantLabel } from '../src/text-swarm/variants.ts';

test('the text swarm offers the same five faces as /morph, and starts on Square', () => {
  assert.deepEqual([...VARIANTS], [...MORPH_VARIANTS]);
  assert.equal(VARIANTS.length, 5);
  assert.equal(DEFAULT_SETTINGS.variant, 'square');
});

test('every face has a shape to land as, a name and a font file', () => {
  for (const v of VARIANTS) {
    assert.equal(SHAPES[v].length, 32, v);
    assert.equal(fontFamily(v), `Geist Pixel ${variantLabel(v)}`);
    assert.equal(fontFile(v), `GeistPixel-${variantLabel(v)}.woff2`);
  }
});

const area = (xy: ArrayLike<number>) => {
  let sum = 0;
  for (let i = 0; i < xy.length; i += 2) sum += xy[i] * xy[(i + 3) % xy.length] - xy[(i + 2) % xy.length] * xy[i + 1];
  return Math.abs(sum) / 2;
};
const near = (a: number, b: number) => Math.abs(a - b) < 1e-3;

test('the four corners small dots are drawn with hold the area of the whole shape', () => {
  // Square 1, grid (30/38)^2, line 1/2, triangle 1/2; the font's circle, four quadratic quarters, is 5/6 of its cell.
  const want = { square: 1, grid: (30 / 38) ** 2, line: 0.5, triangle: 0.5, circle: 5 / 6 };
  for (const v of VARIANTS) assert.ok(Math.abs(area(corners(SHAPES[v])) - want[v]) < 0.01, `${v} ${area(corners(SHAPES[v]))}`);
});

test('a rectangle keeps its own corners', () => {
  assert.ok([...corners(SHAPES.square)].every((n, i) => near(n, [1, 0, 1, 1, 0, 1, 0, 0][i])));
  assert.ok([...corners(SHAPES.line)].every((n, i) => near(n, [1, 0.5, 1, 1, 0, 1, 0, 0.5][i])));
});
