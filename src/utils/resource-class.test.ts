import assert from 'node:assert/strict';
import test from 'node:test';
import { classBasis } from './resource-class.ts';

const say = (key: string, named?: Record<string, unknown>) => `${key}${named ? ` ${JSON.stringify(named)}` : ''}`;
const thresholds = { cpu_below: 2, memory_from: 6, gpu_from: 0.5 };

test('the class says what it comes from', () => {
  const usage = {
    class: 'balanced' as const,
    from: 'usage' as const,
    caliber: 'P95' as const,
    cpu_cores: 2.9,
    memory_bytes: 6.18 * 1024 ** 3,
    gib_per_core: 6.18 / 2.9,
    period: '7d',
    ...thresholds
  };
  assert.match(
    classBasis(usage, say),
    /^measuredUse .*"caliber":"P95".*"ratio":"2\.13".*"low":"2(\.0)?".*"high":"6(\.0)?"/
  );
  // MAX compares the largest need of the three percentiles, and says which gave each
  assert.match(
    classBasis({ ...usage, caliber: 'MAX', cpu_at: 'P99', memory_at: 'P90' }, say),
    /^measuredNeed .*"cpuAt":"P99".*"memoryAt":"P90"/
  );
  assert.match(classBasis({ ...usage, class: 'gpu', gpu_cards: 0.8 }, say), /^gpuUse .*join.*measuredUse/);
  assert.match(classBasis({ ...usage, from: 'module' }, say), /^setAndMeasured/);
  assert.match(classBasis({ ...usage, class: 'gpu', from: 'gpu_request' }, say), /^asksAndMeasured/);
  assert.equal(classBasis({ class: 'cpu', from: 'module', caliber: 'MAX', ...thresholds }, say), 'set');
  assert.equal(classBasis({ class: 'gpu', from: 'gpu_request', caliber: 'MAX', ...thresholds }, say), 'asks');
  assert.equal(classBasis({ class: '', caliber: 'MAX', ...thresholds }, say), 'none');
  assert.equal(classBasis(null, say), 'none');
});
