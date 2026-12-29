import assert from 'node:assert/strict';
import test from 'node:test';
import { sampleStats } from './dashboard-stats.ts';

test('panel stats keep zero and skip missing samples and invalid timestamps', () => {
  assert.deepEqual(sampleStats([2, 1, 3, 4, NaN, 5], [0, 3, NaN, Infinity, 12]), { lastAt: 2, last: 0, peak: 3 });
  assert.equal(sampleStats([10], []), null);
  assert.equal(sampleStats([], []), null);
});
