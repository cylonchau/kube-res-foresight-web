import assert from 'node:assert/strict';
import test from 'node:test';
import { setUnitLanguage } from './format.ts';
import { adviceAmounts, adviceTime } from './advice-report.ts';

test('format the three groups of a saved resource report without recalculating advice', () => {
  setUnitLanguage('zh');
  try {
    assert.deepEqual(adviceAmounts('2 / 6；0.541083892468575；3 / 3', 'cpu'), [
      '2 核 / 6 核',
      '541 mCPU',
      '3 核 / 3 核'
    ]);
    assert.deepEqual(adviceAmounts('4294967296 / 12884901888; 5461546263.272727; 6106906624 / 7180648448', 'memory'), [
      '4 GiB / 12 GiB',
      '5.1 GiB',
      '5.7 GiB / 6.7 GiB'
    ]);
    assert.deepEqual(adviceAmounts('800m / 1.867; 0.00001; - / -', 'cpu'), ['800 mCPU / 1.87 核', '<1 mCPU', '— / —']);
    assert.deepEqual(adviceAmounts('256 MiB / 2 GiB; 0; 1 GiB / 2 GiB', 'memory'), [
      '256 MiB / 2 GiB',
      '0 B',
      '1 GiB / 2 GiB'
    ]);
    assert.equal(adviceAmounts('2 / 6; 30%; 3 / 3', 'cpu'), null);
    assert.equal(adviceAmounts('2 / 6; 0.5; 3 / 3 (estimated)', 'cpu'), null);
  } finally {
    setUnitLanguage(null);
  }
});
test('UTC report timestamps are converted once and truncated to seconds', () => {
  const result = adviceTime('2026-12-29T00:00:23.030524487Z (UTC)');
  assert.equal(result, '2026-12-29 08:00:23 (UTC+8)');
  assert.equal(adviceTime(result), result);
});
