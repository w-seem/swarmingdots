import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DESIGN_H, DESIGN_W, DOT_COUNT, SEQUENCE, SHAPES } from '../src/shapes/dots.ts';

test('every shape carries the same number of dots, all inside the stage', () => {
  assert.deepEqual(Object.keys(SHAPES).sort(), [...SEQUENCE].sort());
  for (const name of SEQUENCE) {
    assert.equal(SHAPES[name].length, DOT_COUNT, name);
    for (const [x, y] of SHAPES[name]) {
      assert.ok(x >= 0 && x + 6 <= DESIGN_W && y >= 0 && y + 6 <= DESIGN_H, `${name}: ${x}, ${y}`);
    }
  }
});
