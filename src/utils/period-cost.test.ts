import assert from 'node:assert/strict';
import test from 'node:test';
import { periodCost } from './period-cost.ts';

test('gross cost changes survive a zero net change and small shares', () => {
  assert.equal(periodCost(0.001, 2, 300, 7), 0.14);
  assert.equal(periodCost(0.25, 6, 300, 7), 105);
  assert.equal(periodCost(0.25, 2, 300, 7), 35);
  assert.equal(periodCost(0, 2, 300, 7), null);
  assert.equal(periodCost(0.25, 0, 300, 7), 0);
  assert.equal(periodCost(0.25, 2, null, 7), null);
});
