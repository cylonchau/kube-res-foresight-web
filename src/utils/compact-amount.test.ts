import assert from 'node:assert/strict';
import test from 'node:test';
import { tableAmount } from './amount.ts';
test('resource rows express millicores, cores and binary memory without dropping zero', () => {
  assert.equal(tableAmount('cpu', 0.8), '800m');
  assert.equal(tableAmount('cpu', 1.25), '1.25');
  assert.equal(tableAmount('memory', 5368709120), '5 GiB');
  assert.equal(tableAmount('cpu', 0), '0');
  assert.equal(tableAmount('cpu', null), '—');
});
