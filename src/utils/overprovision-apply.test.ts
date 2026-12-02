import assert from 'node:assert/strict';
import test from 'node:test';
import {
  afterApply,
  applyItems,
  effectOf,
  figuresOf,
  firstTicked,
  formField,
  notWritten,
  outcomes,
  payloadOf
} from './overprovision-apply.ts';

const GIB = 1024 ** 3;

const detail = {
  recommend: {
    cpu: { suggested: 4.45, suggested_limit: 8.9 },
    memory: { suggested: 7 * GIB, suggested_limit: 9.1 * GIB },
    replica_plan: { needed: 13 },
    load_profile: { normal: 11, peak: 14 }
  },
  windows: []
} as unknown as Api.Overprovision.Detail;

test('the recommendations of the dashboard become items with the fields of the module they can go in', () => {
  const items = applyItems(detail);
  assert.deepEqual(
    items.map(item => item.key),
    ['cpuRequests', 'cpuLimits', 'memoryRequests', 'memoryLimits', 'replicas', 'normalReplicas', 'peakReplicas']
  );
  const cpu = items.find(item => item.key === 'cpuRequests')!;
  assert.equal(cpu.targets[0].field, 'pod_cpu_request_milli', 'the usual one is first');
  assert.equal(cpu.targets[0].value, 4450, 'cores are millicores in the module');
  const memory = items.find(item => item.key === 'memoryRequests')!;
  assert.equal(memory.targets[0].value, 7 * GIB);
  assert.deepEqual(
    memory.targets.map(target => target.field),
    ['pod_memory_request_bytes', 'fallback_memory_bytes', 'min_memory_bytes', 'max_memory_bytes']
  );
});

test('a Limits recommendation is the ratio to the Requests, and never below 1', () => {
  const items = applyItems(detail);
  assert.equal(items.find(item => item.key === 'cpuLimits')!.targets[0].value, 2);
  assert.equal(items.find(item => item.key === 'memoryLimits')!.targets[0].value, 1.3);
});

test('the replicas go to the usual field, and the normal and the busiest count to the least and the most', () => {
  const items = applyItems(detail);
  assert.equal(items.find(item => item.key === 'replicas')!.targets[0].field, 'fallback_replicas');
  assert.deepEqual(items.find(item => item.key === 'normalReplicas')!.targets, [{ field: 'min_replicas', value: 11 }]);
  assert.deepEqual(items.find(item => item.key === 'peakReplicas')!.targets, [{ field: 'max_replicas', value: 14 }]);
});

test('nothing is offered where the dashboard recommends nothing', () => {
  assert.deepEqual(applyItems(null), []);
  assert.deepEqual(
    applyItems({
      recommend: { cpu: { suggested: 0, suggested_limit: 0 }, memory: null }
    } as unknown as Api.Overprovision.Detail),
    []
  );
  // a Limits recommendation below the Requests is not a ratio the module can take
  const odd = applyItems({
    recommend: { cpu: { suggested: 2, suggested_limit: 1 } }
  } as unknown as Api.Overprovision.Detail);
  assert.deepEqual(
    odd.map(item => item.key),
    ['cpuRequests']
  );
});

test('only the chosen fields are sent, and the fixed replicas are switched on with their count', () => {
  assert.deepEqual(payloadOf([{ field: 'pod_cpu_request_milli', value: 4450 }]), { pod_cpu_request_milli: 4450 });
  assert.deepEqual(payloadOf([{ field: 'fixed_replicas', value: 13 }]), {
    fixed_replicas: 13,
    fixed_replicas_enabled: true
  });
});

test('the form keeps the memory in MiB and everything else as the module does', () => {
  assert.deepEqual(formField({ field: 'pod_memory_request_bytes', value: 7 * GIB }), {
    key: 'pod_memory_request_mib',
    value: 7168
  });
  assert.deepEqual(formField({ field: 'min_memory_bytes', value: GIB }), { key: 'min_memory_mib', value: 1024 });
  assert.deepEqual(formField({ field: 'fallback_memory_bytes', value: GIB }), {
    key: 'fallback_memory_mib',
    value: 1024
  });
  assert.deepEqual(formField({ field: 'min_replicas', value: 3 }), { key: 'min_replicas', value: 3 });
  assert.deepEqual(formField({ field: 'limit_cpu_ratio', value: 1.5 }), { key: 'limit_cpu_ratio', value: 1.5 });
});

test('the replicas and the Pod are two ways, each with its own items', () => {
  assert.deepEqual(
    applyItems(detail, 'replicas').map(item => item.key),
    ['replicas', 'normalReplicas', 'peakReplicas']
  );
  assert.deepEqual(
    applyItems(detail, 'config').map(item => item.key),
    ['cpuRequests', 'cpuLimits', 'memoryRequests', 'memoryLimits']
  );
});

test('a caliber takes the figures of that percentile alone, not the largest of the three', () => {
  const withCaliber = {
    recommend: {
      cpu: {
        suggested: 4.45,
        suggested_limit: 8.9,
        candidates: [
          { name: 'P90', suggested: 3, suggested_limit: 6 },
          { name: 'P99', suggested: 4.45, suggested_limit: 8.9 }
        ]
      },
      memory: null,
      replica_plan: { needed: 13, by_caliber: { P90: { needed: 9 } } }
    },
    windows: []
  } as unknown as Api.Overprovision.Detail;
  assert.equal(applyItems(withCaliber, 'config', 'P90')[0].targets[0].value, 3000);
  assert.equal(applyItems(withCaliber, 'config', 'all')[0].targets[0].value, 4450);
  assert.equal(applyItems(withCaliber, 'replicas', 'P90')[0].recommended, 9);
  assert.deepEqual(applyItems(withCaliber, 'config', 'P95'), [], 'a percentile with no figure offers nothing');
});

test('the Requests go in the Pod request and the default at once, and the floor and the cap only when they hold the recommendation off', () => {
  const cpu = applyItems(detail).find(item => item.key === 'cpuRequests')!;
  assert.equal(cpu.multi, true);
  assert.deepEqual(firstTicked(cpu, { min_cpu_milli: 100, max_cpu_milli: 8000 }), [
    'pod_cpu_request_milli',
    'fallback_cpu_milli'
  ]);
  // a floor above the recommendation (4450m) is ticked too: the module would otherwise use the floor
  assert.deepEqual(firstTicked(cpu, { min_cpu_milli: 6000 }), [
    'pod_cpu_request_milli',
    'fallback_cpu_milli',
    'min_cpu_milli'
  ]);
  // so is a cap under it
  assert.deepEqual(firstTicked(cpu, { max_cpu_milli: 2000 }), [
    'pod_cpu_request_milli',
    'fallback_cpu_milli',
    'max_cpu_milli'
  ]);
});

test('what the module makes of a recommendation under its floor, its floor coefficient and its cap', () => {
  assert.deepEqual(effectOf('cpu', 300, { min_cpu_milli: 500 }), { value: 500, held: { by: 'min', bound: 500 } });
  assert.deepEqual(effectOf('cpu', 300, { max_cpu_milli: 200 }), { value: 200, held: { by: 'max', bound: 200 } });
  // the Pod request it states times the floor coefficient is a floor of its own, when it is more than the minimum
  assert.deepEqual(effectOf('cpu', 300, { pod_cpu_request_milli: 1000, floor_ratio: 0.5, min_cpu_milli: 100 }), {
    value: 500,
    held: { by: 'floorRatio', bound: 500 }
  });
  assert.deepEqual(effectOf('memory', 2 * GIB, { min_memory_bytes: GIB, max_memory_bytes: 4 * GIB }), {
    value: 2 * GIB,
    held: null
  });
});

test('the outcome of the Limits follows the Requests the module will use, and says when it is not the recommended one', () => {
  const items = applyItems(detail, 'config');
  const put = items.flatMap(item =>
    item.targets.filter(target => target.field === 'pod_cpu_request_milli' || target.field === 'limit_cpu_ratio')
  );
  const ok = outcomes(items, { min_cpu_milli: 100 }, put);
  assert.equal(ok.cpuRequests.held, null);
  assert.equal(ok.cpuLimits.differs, false);
  assert.ok(Math.abs((ok.cpuLimits.effective ?? 0) - 8.9) < 1e-9);
  // the floor holds the Requests at 6 cores: the Limits are 12 cores, not the 8.9 recommended
  const held = outcomes(items, { min_cpu_milli: 6000 }, put);
  assert.equal(held.cpuRequests.held?.by, 'min');
  assert.equal(held.cpuLimits.differs, true);
  // a module with no limit ratio leaves the Limits to the workload
  assert.equal(outcomes(items, {}, []).cpuLimits.effective, null);
});

test('a tiny recommendation is never put as zero, and a ratio keeps four decimals and stays within 1 to 10', () => {
  const tiny = applyItems({
    recommend: { cpu: { suggested: 0.0002, suggested_limit: 0.0007 } }
  } as unknown as Api.Overprovision.Detail);
  assert.equal(tiny.find(item => item.key === 'cpuRequests')!.targets[0].value, 1, 'one millicore, not "not set"');
  const odd = applyItems({
    recommend: {
      cpu: { suggested: 0.123, suggested_limit: 0.2 },
      memory: { suggested: GIB, suggested_limit: 40 * GIB }
    }
  } as unknown as Api.Overprovision.Detail);
  assert.equal(odd.find(item => item.key === 'cpuLimits')!.targets[0].value, 1.626);
  assert.equal(odd.find(item => item.key === 'memoryLimits')!.targets[0].value, 10);
});

test('the node pool recommended is an item with its labels, and the switch of the module is what it puts', () => {
  const withPool = {
    ...detail,
    node: {
      class: 'memory',
      pools: {
        code: 'picked',
        reason: '',
        class: 'memory',
        pool: { pool_id: 2, name: 'highmem', kind: 'memory', node_selector: { pool: 'highmem' }, matched_nodes: 3 }
      },
      by_caliber: {}
    }
  } as unknown as Api.Overprovision.Detail;
  const items = applyItems(withPool, 'config');
  const pool = items.find(item => item.key === 'nodePool')!;
  assert.deepEqual(pool.pool, { name: 'highmem', selector: { pool: 'highmem' }, nodes: 3 });
  assert.deepEqual(payloadOf(pool.targets), { node_pool_enabled: true });
  assert.equal(
    applyItems(withPool, 'replicas').some(item => item.key === 'nodePool'),
    false,
    'the replicas way has no node pool'
  );
  // no pool to recommend: the row says why and puts nothing
  const none = applyItems(
    {
      ...detail,
      node: { pools: { code: 'no_pool', reason: '', class: 'cpu' }, by_caliber: {} }
    } as unknown as Api.Overprovision.Detail,
    'config'
  ).find(item => item.key === 'nodePool')!;
  assert.deepEqual(none.targets, []);
  assert.equal(none.why?.code, 'no_pool');
});

test('a figure the module kept as another is found when the answer is read back', () => {
  const saved = {
    pod_cpu_request_milli: 4450,
    fallback_cpu_milli: 4000,
    fixed_replicas_enabled: false
  } as unknown as Api.Forecast.Module;
  const put = [
    { field: 'pod_cpu_request_milli', value: 4450 },
    { field: 'fallback_cpu_milli', value: 4450 }
  ] as const;
  assert.deepEqual(notWritten([...put], saved), [put[1]]);
  assert.deepEqual(afterApply(figuresOf(saved), [put[1]]).fallback_cpu_milli, 4450);
});
