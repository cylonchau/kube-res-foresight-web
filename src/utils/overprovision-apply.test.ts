import assert from 'node:assert/strict';
import test from 'node:test';
import {
  afterApply,
  applyItems,
  boundOf,
  figuresOf,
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
    ['pod_memory_request_bytes', 'fallback_memory_bytes'],
    "the floor and the cap are the person's, never a field a recommendation is put in"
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

test('the Requests go in the Pod request and the default at once, and never in the floor or the cap', () => {
  const cpu = applyItems(detail).find(item => item.key === 'cpuRequests')!;
  assert.equal(cpu.multi, true);
  assert.deepEqual(cpu.usual, ['pod_cpu_request_milli', 'fallback_cpu_milli']);
  assert.deepEqual(
    cpu.targets.map(target => target.field),
    ['pod_cpu_request_milli', 'fallback_cpu_milli']
  );
});

test('a recommendation is held to the effective floor (the floor set times its coefficient) and the cap', () => {
  // CPU: floor 1000m x 0.5 = 500m; 80m is raised to it, 800m stands, 9000m is cut to a cap of 2000m
  const cpu = { min_cpu_milli: 1000, floor_cpu_factor: 0.5 };
  assert.deepEqual(boundOf('cpu', 80, cpu), {
    raw: 80,
    value: 500,
    floor: 500,
    cap: 0,
    floorSet: 1000,
    factor: 0.5,
    by: 'floor'
  });
  assert.equal(boundOf('cpu', 800, cpu).value, 800);
  assert.equal(boundOf('cpu', 800, cpu).by, null);
  assert.equal(boundOf('cpu', 9000, { ...cpu, max_cpu_milli: 2000 }).value, 2000);
  assert.equal(boundOf('cpu', 9000, { ...cpu, max_cpu_milli: 2000 }).by, 'cap');
  // memory: floor 2 GiB x 0.75 = 1.5 GiB; 1 GiB is raised to it
  const memory = { min_memory_bytes: 2 * GIB, floor_memory_factor: 0.75 };
  assert.equal(boundOf('memory', GIB, memory).value, 1.5 * GIB);
  assert.equal(boundOf('memory', GIB, memory).floor, 1.5 * GIB);
  // no coefficient is a coefficient of 1; no floor is no floor
  assert.equal(boundOf('cpu', 80, { min_cpu_milli: 1000 }).value, 1000);
  assert.equal(boundOf('cpu', 80, { floor_cpu_factor: 0.5 }).value, 80);
  // memory goes in whole MiB, up, and never over the cap
  assert.equal(boundOf('memory', GIB, {}).value, GIB, 'a whole number of MiB stays');
  assert.equal(boundOf('memory', GIB, { min_memory_bytes: GIB + 1 }).value, GIB + 1024 * 1024);
  assert.equal(boundOf('memory', GIB, { min_memory_bytes: GIB + 1, max_memory_bytes: GIB + 1 }).value, GIB + 1);
});

test('the items are made of the bounded figure, and applying again gives the same figure', () => {
  const small = {
    recommend: { cpu: { suggested: 0.08, suggested_limit: 0.12 }, memory: { suggested: GIB, suggested_limit: GIB } },
    windows: []
  } as unknown as Api.Overprovision.Detail;
  let module: Record<string, number> = {
    min_cpu_milli: 1000,
    floor_cpu_factor: 0.5,
    min_memory_bytes: 2 * GIB,
    floor_memory_factor: 0.75
  };
  for (let round = 0; round < 4; round += 1) {
    const items = applyItems(small, 'config', 'all', module);
    const cpu = items.find(item => item.key === 'cpuRequests')!;
    const memory = items.find(item => item.key === 'memoryRequests')!;
    assert.equal(cpu.targets[0].value, 500, `round ${round + 1}`);
    assert.equal(cpu.bound?.raw, 80);
    assert.equal(memory.targets[0].value, 1.5 * GIB, `round ${round + 1}`);
    // what is applied goes to the Pod request and the default; the floor set stays as it is
    module = { ...afterApply(module, [...cpu.targets, ...memory.targets]) } as Record<string, number>;
    assert.equal(module.min_cpu_milli, 1000);
    assert.equal(module.min_memory_bytes, 2 * GIB);
  }
});

test('the Limits are the Requests that are applied times the ratio, and the table says when that is not the recommended Limits', () => {
  const small = {
    recommend: { cpu: { suggested: 0.08, suggested_limit: 0.12 } },
    windows: []
  } as unknown as Api.Overprovision.Detail;
  const held = { min_cpu_milli: 1000, floor_cpu_factor: 0.5 };
  const items = applyItems(small, 'config', 'all', held);
  const ratio = items.find(item => item.key === 'cpuLimits')!.targets[0];
  assert.equal(ratio.value, 1.5, 'the ratio is the one of the recommendation: 120m over 80m');
  const result = outcomes(items, held, [ratio]);
  assert.equal(result.cpuRequests.effective, 0.5);
  assert.equal(result.cpuLimits.effective, 0.75, '500m x 1.5');
  assert.equal(result.cpuLimits.differs, true, 'the recommended Limits were 120m');
  // not held: the Limits are the recommended ones
  const free = applyItems(small, 'config', 'all', {});
  const same = outcomes(free, {}, [free.find(item => item.key === 'cpuLimits')!.targets[0]]);
  assert.equal(same.cpuLimits.differs, false);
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
