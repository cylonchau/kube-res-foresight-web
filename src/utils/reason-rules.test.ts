import assert from 'node:assert/strict';
import test from 'node:test';
import { translateReason } from './reason-rules.ts';

test('the sentences the platform writes are said in Chinese', () => {
  const cases = [
    'module fallback',
    'recommendation mode: no calculation of the fixed formula has been made for the module yet; the value the workload has stays',
    'the fixed formula over 7d: 8 needed against 6 now',
    'peak 3.2 cores x headroom 1.1 / capacity reserve 0.8',
    'no period or trigger asks for another count: the replicas that run now stay',
    'cpu constraint decides: ceil(3.2 x (1 + 0.1) / 0.4 cores) = 9',
    'the module is memory-intensive: the node pool "highmem" is of that type and 2 node(s) of the cluster carry its labels',
    '2 OOM kill(s) in 14 days, latest 2026-03-04T10:00:00Z; max(working set 1048576, limit 2097152) x OOM uplift 1.2',
    'decision from platform:rule; scale-down waits until the platform has answered again',
    'cooldown: 30s since the last scaling action, 5m0s required',
    'average of cpu over 5 minutes is 0.9 > 0.8',
    'insufficient history: formula needs 60 samples, got 3'
  ];
  for (const text of cases) {
    const said = translateReason(text);
    assert.notEqual(said, text, text);
    assert.match(said, /[一-龥]/, said);
  }
});

test('a sentence that is not known is shown as it is', () => {
  assert.equal(translateReason('4 cores of something new'), '4 cores of something new');
  assert.equal(translateReason('something entirely new'), 'something entirely new');
  assert.equal(translateReason(''), '');
  assert.equal(translateReason(undefined), '');
});

test('the CPU figures of a translated formula are written in Chinese', () => {
  assert.match(translateReason('limit = max(recommended, P99 1.200 cores x 1.20) = 1.500 cores'), /1\.500 核$/);
});
