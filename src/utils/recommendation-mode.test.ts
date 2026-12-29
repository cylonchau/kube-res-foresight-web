import { recommendationFactors } from './recommendation-mode.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  EVALUATION_STATS,
  configCurves,
  trendSources,
  ruleCurves,
  ruleTarget,
  statColumns,
  statText
} from './recommendation-mode.ts';

const point = (at: number, cpu: number | null, replicas: number | null) => ({
  at,
  cpu_milli: cpu,
  memory_bytes: null,
  replicas,
  certain: true,
  adopted: false
});
const history = {
  module_id: 1,
  from: '',
  to: '',
  series: { P90: [point(10, 100, 2)], P95: [point(10, 200, null)], P99: [point(10, null, null)], MAX: [] },
  current: [point(10, 900, 3)]
};
const label = (caliber: string, figure: string) => `${caliber} ${figure}`;

test('the curves of a CPU metric of one Pod are the Requests in cores', () => {
  const curves = ruleCurves(history, 'cpu', false, label);
  assert.deepEqual(
    curves.map(curve => curve.name),
    ['P90 amount', 'P95 amount', 'running amount', 'P90 replicas']
  );
  assert.deepEqual(curves[0].data, [[10_000, 0.1]]);
  assert.deepEqual([curves[2].caliber, curves[2].figure], ['running', 'amount']);
  assert.deepEqual([curves[3].figure, curves[3].axis, curves[3].optIn], ['replicas', 1, false]);
  // a cycle without the figure is no point of the curve
  const gapped = { ...history, series: { ...history.series, P90: [point(10, 100, 2), point(20, null, 2)] } };
  assert.deepEqual(ruleCurves(gapped, 'cpu', false, label)[0].data, [[10_000, 0.1]]);
});

test('for all replicas together the Requests count times the replicas that ran, never times the recommended ones', () => {
  const curves = ruleCurves(history, 'cpu', true, label);
  const values = curves.slice(0, 3).map(curve => Math.round((curve.data[0][1] as number) * 1000) / 1000);
  assert.deepEqual(values, [0.3, 0.6, 2.7]);
});

test('a replica metric takes the replica curves on its own axis, another metric on the replica axis', () => {
  assert.deepEqual(
    ruleCurves(history, 'replicas', false, label).map(curve => [curve.name, curve.axis, curve.optIn]),
    [['P90 replicas', 0, false]]
  );
  assert.deepEqual(
    ruleCurves(history, 'rps', false, label).map(curve => [curve.name, curve.axis, curve.optIn]),
    [['P90 replicas', 1, false]]
  );
  assert.equal(ruleTarget('k8s_mem_requests'), 'memory');
});

test('every statistic of an evaluation has a column of its own', () => {
  assert.equal(statColumns().length, 16);
  for (const column of statColumns()) assert.ok(EVALUATION_STATS.includes(column.key), column.key);
  assert.equal(new Set(EVALUATION_STATS).size, EVALUATION_STATS.length);
  const row = {
    cpu_p90: 0.1,
    cpu_max: 0.4,
    memory_max: 0,
    memory_p90: 0,
    jvm_measured: true,
    jvm_heap_p99: 1073741824,
    gpu_measured: false,
    gpu_max: 0
  } as unknown as Api.RecommendationMode.Evaluation;
  assert.equal(statText(row, 'cpu', 'p90'), '100 mCPU');
  assert.equal(statText(row, 'cpu', 'max'), '400 mCPU');
  assert.equal(statText(row, 'memory', 'p90'), '-', 'not measured');
  assert.equal(statText(row, 'jvm', 'p99'), '1 GiB');
  assert.equal(statText(row, 'gpu', 'max'), '-');
});

test('history puts measured CPU and memory first and excludes configuration sources', () => {
  const sources = ['oom', 'memory', 'k8s_mem_limits', 'k8s_cpu_requests', 'cpu', 'container-cpu-request'].map(
    (key, i) => ({ key, name: key, kind: i === 5 ? 'cpu' : key, enabled: true, mapping_id: 1 })
  ) as Api.Forecast.Source[];
  assert.deepEqual(
    trendSources(sources).map(s => s.key),
    ['cpu', 'memory', 'oom']
  );
});
test('history aligns memory configuration and recommendations with observed replicas only', () => {
  const series = (value: number) =>
    ({
      bucket_seconds: 60,
      candles: [{ time: new Date(10000).toISOString(), close: value }]
    }) as Api.Forecast.LiveSeries;
  const c = {
    per: 'total',
    requests: { per: 'pod', series: series(10) },
    limits: { per: 'total', series: series(100) },
    actual_replicas: series(3)
  } as Api.Forecast.Compare;
  assert.deepEqual(
    configCurves(c).map(r => r.data[0][1]),
    [30, 100]
  );
  assert.deepEqual(
    configCurves({ ...c, actual_replicas: null }).map(r => r.name),
    ['Limits']
  );
  const h = { ...history, current: [], series: { ...history.series, P90: [{ ...point(10, 0, 8), memory_bytes: 12 }] } };
  assert.deepEqual(ruleCurves(h, 'memory', true, label, c.actual_replicas)[0].data, [[10000, 36]]);
  assert.ok(!ruleCurves(h, 'memory', true, label, series(0)).some(r => r.figure === 'amount'));
});

test('a 24-core historical recommendation shows its own Pod and replica factors', () => {
  const h = { ...history, current: [point(10, 1000, 8)], series: { ...history.series, P90: [point(10, 3000, 5)] } };
  const line = ruleCurves(h, 'cpu', true, label)[0];
  assert.deepEqual(recommendationFactors(line, 11000, 24), { pod: 3, replicas: 8 });
  assert.equal(recommendationFactors(line, 9000, 24), null);
  assert.equal(recommendationFactors(line, 11000, 9), null);
});
