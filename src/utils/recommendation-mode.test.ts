import assert from 'node:assert/strict';
import { test } from 'node:test';
import { historyLines, historyValue, useQuad } from './recommendation-mode.ts';

const point = (at: number, cpu: number | null) => ({
  at,
  cpu_milli: cpu,
  memory_bytes: null,
  replicas: null,
  certain: true,
  adopted: false
});

test('a line is drawn for every basis that has a value, the running figure dashed', () => {
  const history = {
    module_id: 1,
    from: '',
    to: '',
    series: { P90: [point(10, 100)], P95: [point(10, 200)], P99: [point(10, null)], MAX: [] },
    current: [point(10, 900)]
  };
  const lines = historyLines(history, 'cpu_milli', 'Running');
  assert.deepEqual(
    lines.map(line => line.name),
    ['P90', 'P95', 'Running']
  );
  assert.deepEqual(lines[0].data, [[10_000, 100]]);
  assert.equal(lines[2].dashed, true);
  assert.equal(historyLines(history, 'replicas', 'Running').length, 0);
});

test('figures read in their units', () => {
  assert.equal(historyValue('cpu_milli', 250), '250 mCPU');
  assert.equal(historyValue('memory_bytes', 1073741824), '1 GiB');
  assert.equal(historyValue('replicas', 4), '4');
  assert.equal(historyValue('replicas', null), '-');
  assert.equal(useQuad([0, 0, 0, 0], 'cpu'), '-');
  assert.equal(useQuad([0.1, 0.2, 0.3, 0.4], 'cpu'), '100 mCPU / 200 mCPU / 300 mCPU / 400 mCPU');
});
