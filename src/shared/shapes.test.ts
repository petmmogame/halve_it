import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, FIRST_DATE, puzzleNumber } from './api.ts';
import { type Cut, leftShare, shapeArea } from './geometry.ts';
import { SHAPES_PER_DAY, shapesForDate } from './shapes.ts';

test('a square splits evenly down the middle', () => {
  const square = { kind: "test", rings: [{ pts: [[0, 0], [10, 0], [10, 10], [0, 10]] as [number, number][], hole: false }] };
  assert.equal(leftShare(square, [5, -5, 5, 15]), 50);
  assert.equal(Math.round(leftShare(square, [0, 2.5, 10, 2.5])), 75);
});

test('puzzle numbers count up from the first date', () => {
  assert.equal(puzzleNumber(FIRST_DATE), 1);
  assert.equal(puzzleNumber(addDays(FIRST_DATE, 30)), 31);
});

test('every day has five fair, on-board shapes', () => {
  for (let d = 0; d < 400; d++) {
    const date = addDays(FIRST_DATE, d);
    const shapes = shapesForDate(date);
    assert.equal(shapes.length, SHAPES_PER_DAY);
    assert.deepEqual(shapes, shapesForDate(date), 'deterministic');
    for (const shape of shapes) {
      assert.ok(shapeArea(shape) > 250, `${date} ${shape.kind} is too small: ${shapeArea(shape)}`);
      for (const ring of shape.rings) {
        for (const [x, y] of ring.pts) {
          assert.ok(x >= 10 && x <= 90 && y >= 10 && y <= 90, `${date} ${shape.kind} off board`);
        }
      }
      // Both sides of any cut add up to the whole, and a sweep crosses 50%.
      const up: Cut = [50, 0, 50, 100];
      const down: Cut = [50, 100, 50, 0];
      assert.ok(Math.abs(leftShare(shape, up) + leftShare(shape, down) - 100) < 1e-6);
      let below = false;
      let above = false;
      for (let x = 10; x <= 90; x += 0.5) {
        const share = leftShare(shape, [x, 0, x, 100]);
        if (share <= 50) below = true;
        if (share >= 50) above = true;
      }
      assert.ok(below && above, `${date} ${shape.kind} has no halving cut`);
    }
  }
});
