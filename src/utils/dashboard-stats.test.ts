import assert from 'node:assert/strict';
import test from 'node:test';
import { moduleCounts, sampleStats } from './dashboard-stats.ts';

test('resource dashboard counts unique scopes across matching modules', () => {
  const m = { cluster: 'a', namespace: 'prod', workload_kind: 'Deployment', workload: 'api', enabled: true };
  assert.deepEqual(
    moduleCounts([m, { ...m, enabled: false }, { ...m, cluster: 'b' }, { ...m, workload_kind: 'StatefulSet' }]),
    { modules: 4, enabled: 3, namespaces: 2, workloads: 3 }
  );
  assert.deepEqual(moduleCounts([]), { modules: 0, enabled: 0, namespaces: 0, workloads: 0 });
});

test('panel stats keep zero and skip missing samples and invalid timestamps', () => {
  assert.deepEqual(sampleStats([2, 1, 3, 4, NaN, 5], [0, 3, NaN, Infinity, 12]), { lastAt: 2, last: 0, peak: 3 });
  assert.equal(sampleStats([10], []), null);
  assert.equal(sampleStats([], []), null);
});
