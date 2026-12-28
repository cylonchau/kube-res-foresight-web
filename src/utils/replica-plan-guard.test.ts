import assert from 'node:assert/strict';
import test from 'node:test';
import { planWindows, planComparison, planUsage } from './replica-plan-guard.ts';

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
  assert.deepEqual(planWindows({ ...guard, issue: 'expired' }), []);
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
