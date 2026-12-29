import assert from 'node:assert/strict';
import test from 'node:test';
import {
  limitObservation,
  paceExample,
  profileKey,
  planWindows,
  planComparison,
  planUsage
} from './replica-plan-guard.ts';

const guard = {
  at: 100,
  settings: { mode: 1, short: 1, fast: 5, medium: 15, slow: 30, cpu_alarm: 95 },
  current: 4,
  hold: false,
  short: 6,
  emergency: 7,
  windows: [
    { minutes: 5, usage: 3.6, confirmed: 6 },
    { minutes: 5, usage: 5, confirmed: 8, issue: 'coverage' },
    { minutes: 0, usage: 5, confirmed: 7 }
  ]
} as unknown as Api.Rule.ReplicaGuard;

test('plan columns follow the sampled windows and ignore rejected data', () => {
  assert.deepEqual(
    planWindows(guard).map(w => [w.minutes, w.confirmed]),
    [
      [5, 6],
      [15, 0],
      [30, 0],
      [0, 7]
    ]
  );
  assert.deepEqual(
    planWindows({ ...guard, settings: { ...guard.settings, cpu_alarm: 0 } }).map(w => w.minutes),
    [5, 15, 30]
  );
  const expired = planWindows({ ...guard, issue: 'expired' });
  assert.deepEqual(
    expired.map(w => w.minutes),
    [5, 15, 30, 0]
  );
  assert.ok(expired.every(w => !w.rows.length && !w.confirmed));
  const inactive = planWindows({
    ...guard,
    settings: { mode: 0, profile: 1, fast: 3, medium: 12, slow: 25, short: 0 }
  });
  assert.deepEqual(
    inactive.map(w => w.minutes),
    [3, 12, 25]
  );
  assert.ok(inactive.every(w => !w.rows.length));
  assert.equal(profileKey(2, 0, false), 'dualMax');
  assert.equal(profileKey(1, 0, false), 'historyOnly');
  assert.equal(profileKey(3, 1, true), 'dualEmergency');
  assert.deepEqual(planWindows({ ...guard, settings: { mode: 0 } }), []);
});
test('the selected long-term percentile changes the comparison without changing the job', () => {
  const bounds = { min: 1, max: 9 };
  assert.equal(planComparison(4, guard, bounds), 7);
  assert.equal(planComparison(8, guard, bounds), 8);
  assert.equal(planComparison(12, guard, bounds), 9);
  assert.equal(planComparison(2, { ...guard, short: 0, emergency: 0, hold: true }, bounds), 4);
  assert.equal(planComparison(4, { ...guard, issue: 'expired' }, bounds), null);
  assert.equal(guard.settings.mode, 1);
});
test('Pod view normalizes usage only when the sample count is known', () => {
  assert.equal(planUsage(guard.windows?.[0], 4, false), 0.9);
  assert.equal(planUsage(guard.windows?.[0], 4, true), 3.6);
  assert.equal(planUsage(guard.windows?.[0], 0, false), null);
  assert.equal(planUsage(guard.windows?.[1], 4, true), null);
});

test('Prometheus observations survive disabled or stale jobs without contributing a replica floor', () => {
  const observations: Api.Overprovision.UsageWindow[] = [5, 15, 30].map(minutes => ({
    minutes,
    resource: 'memory',
    total: 0,
    pod: null,
    total_points: minutes,
    pod_points: 0,
    step: 60
  }));
  for (const job of [
    undefined,
    { ...guard, issue: 'expired' },
    { ...guard, settings: { ...guard.settings, mode: 0 } }
  ]) {
    const slots = planWindows(job, observations).filter(w => w.minutes);
    assert.deepEqual(
      slots.map(w => w.observations[0]),
      observations
    );
    assert.ok(slots.every(w => !w.confirmed && !w.rows.length));
  }
});

test('a step is a projection of the same baseline and selected caliber', () => {
  const plan = {
    current: 8,
    needed: 5,
    this_round: 7,
    limits: { min: 1, max: 20, scale_up_step: 2, scale_down_step: 1 }
  };
  assert.deepEqual(paceExample(plan), { start: 8, next: 7, target: 5, step: 1, rounds: 3, sign: '−' });
  assert.equal(paceExample({ ...plan, current: 5 }), null);
  assert.equal(paceExample({ ...plan, current: 0 }), null);
  assert.equal(paceExample({ ...plan, current: 6 }), null);
  assert.equal(paceExample({ ...plan, this_round: 6 }), null);
  assert.equal(paceExample({ ...plan, current: 5, needed: 10, this_round: 7 })?.rounds, 3);
});
test('window limits preserve measured zeros, separate fallback ratios and match the basis', () => {
  const w = { pod: 2, total: 10, limit_pod: 4, limit_total: 25 } as Api.Overprovision.UsageWindow;
  assert.equal(limitObservation(w, false, 3)?.share, 0.5);
  assert.equal(limitObservation(w, true, 3)?.share, 0.4);
  assert.equal(limitObservation({ ...w, pod: 0 }, false, 3)?.share, 0);
  assert.deepEqual(limitObservation({ ...w, limit_pod: undefined }, false, 8), {
    mean: undefined,
    used: 2,
    share: 0.25
  });
  assert.equal(limitObservation({ ...w, limit_pod: 0 }, false, 8)?.share, null);
});

test('short demand limits scale-in without adding another hold', () => {
  const limits = { min: 1, max: 10 };
  const g = { ...guard, current: 8, short: 7, emergency: 0 };
  assert.equal(planComparison(4, g, limits), 7);
  assert.equal(planComparison(4, { ...g, short: 3 }, limits), 4);
  assert.equal(planComparison(4, { ...g, hold: true }, limits), 8);
});

test('consecutive observations stay visible without enabling a guard decision', () => {
  const sample = {
    resource: 'cpu',
    minutes: 0,
    total: 0,
    pod: 0,
    total_points: 3,
    pod_points: 3,
    step: 60
  } as Api.Overprovision.UsageWindow;
  const off = { ...guard, settings: { ...guard.settings, mode: 0, cpu_alarm: 0 } };
  const slots = planWindows(off, [], [sample]);
  assert.deepEqual(
    slots.map(s => s.minutes),
    [5, 15, 30, 0]
  );
  assert.equal(slots[3].observations[0].pod, 0);
  assert.equal(slots[3].confirmed, 0);
  assert.deepEqual(slots[3].rows, []);
});
