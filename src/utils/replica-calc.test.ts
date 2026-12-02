import assert from 'node:assert/strict';
import test from 'node:test';
import { decidingPart, exactNeed, parseReplicaCalc, replicaWhy } from './replica-calc.ts';

const plan = (over: Record<string, unknown> = {}) =>
  ({
    current: 2,
    needed: 2,
    raw: 1,
    direction: 'same',
    delta: 0,
    share: 0,
    binding: 'memory',
    primary: 'none',
    limits: { min: 1, max: 10, scale_up_step: 0, scale_down_step: 0 },
    reasons: [] as string[],
    formula: '',
    caliber: 'P90',
    resources: [
      {
        resource: 'memory',
        needed: 1,
        exact: 0.97,
        request: 4,
        limit: 0,
        limit_needed: 0,
        formula: '',
        parts: [
          { name: 'P90', total: 3.1, target: 0.8, needed: 0.97, raw: 3.1, counted: true },
          { name: 'P99', total: 9, target: 1.1, needed: 2, raw: 9, counted: false }
        ]
      }
    ],
    ...over
  }) as unknown as Api.Overprovision.ReplicaPlan;

const calc = (over: Record<string, unknown> = {}, planOver: Record<string, unknown> = {}) => ({
  plan: plan(planOver),
  caliber: 'P90',
  tolerance: 0.1,
  cooldown_up_seconds: 0,
  cooldown_down_seconds: 0,
  ...over
});

test('replica calculation: reads what the platform kept, and nothing that is not one', () => {
  assert.equal(parseReplicaCalc(''), null);
  assert.equal(parseReplicaCalc(undefined), null);
  assert.equal(parseReplicaCalc('not json'), null);
  assert.equal(parseReplicaCalc('{"a":1}'), null);
  assert.equal(parseReplicaCalc(JSON.stringify(calc()))?.caliber, 'P90');
});

test('replica calculation: the need before rounding is the largest of the parts that counted, never one that did not', () => {
  const [need] = plan().resources;
  assert.equal(exactNeed(need), 0.97);
  const { exact: _exact, ...older } = need;
  assert.equal(exactNeed(older as Api.Overprovision.ReplicaNeed), 0.97);
  assert.equal(decidingPart(need)?.name, 'P90');
});

test('replica calculation: says why a count is what it is, the resource that asked for it, the band that held the replicas', () => {
  const why = replicaWhy(calc({}, { reasons: ['replicas_band'], needed: 2, raw: 1 }) as never, 2, name => name);
  assert.deepEqual(
    why.map(item => item.key),
    ['least', 'band']
  );
  assert.equal(why[0].params.exact, '0.97');
  assert.deepEqual(why[1].params, { tolerance: 10, exact: '0.97', count: 1, limit: '0.90', needed: 2 });
});

test('replica calculation: a count over one says which resource asked for it, and the bounds that moved it', () => {
  const bigger = calc(
    {},
    {
      raw: 3,
      needed: 4,
      reasons: ['replicas_floor'],
      limits: { min: 4, max: 10, scale_up_step: 0, scale_down_step: 0 },
      resources: [{ ...plan().resources[0], exact: 2.4 }]
    }
  );
  const why = replicaWhy(bigger as never, 4, name => name);
  assert.deepEqual(
    why.map(item => item.key),
    ['binding', 'floor']
  );
  assert.deepEqual(why[1].params, { min: 4 });
});

test('replica calculation: a decision that differs from the calculation says so', () => {
  const why = replicaWhy(calc({}, { needed: 3, raw: 3 }) as never, 5, name => name);
  assert.deepEqual(why.at(-1), { key: 'final', params: { needed: 3, decided: 5 } });
  assert.equal(
    replicaWhy(calc({}, { needed: 3, raw: 3 }) as never, 3, name => name).some(item => item.key === 'final'),
    false
  );
});

test('replica calculation: a scale-in with no scale-down cooldown says so', () => {
  const quiet = replicaWhy(
    calc({ cooldown_down_seconds: 0 }, { direction: 'in', needed: 1, raw: 1 }) as never,
    1,
    name => name
  );
  assert.ok(quiet.some(item => item.key === 'nocooldown'));
  const held = replicaWhy(
    calc({ cooldown_down_seconds: 600 }, { direction: 'in', needed: 1, raw: 1 }) as never,
    1,
    name => name
  );
  assert.ok(!held.some(item => item.key === 'nocooldown'));
});
