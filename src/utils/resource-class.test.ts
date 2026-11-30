import assert from 'node:assert/strict';
import test from 'node:test';
import { classBasis } from './resource-class.ts';

const say = (key: string, named?: Record<string, unknown>) => `${key}${named ? ` ${JSON.stringify(named)}` : ''}`;

test('the class says what it comes from', () => {
  const usage = {
    class: 'memory' as const,
    from: 'usage' as const,
    cpu_cores: 0.25,
    memory_bytes: 2 * 1024 ** 3,
    gib_per_core: 8,
    threshold: 4,
    period: '7d'
  };
  assert.match(classBasis(usage, say), /^measured .*"period":"7d".*"ratio":"8(\.0)?"/);
  assert.match(classBasis({ ...usage, from: 'module' }, say), /^setAndMeasured/);
  assert.equal(classBasis({ class: 'cpu', from: 'module', threshold: 4 }, say), 'set');
  assert.equal(classBasis({ class: '', threshold: 4 }, say), 'none');
  assert.equal(classBasis(null, say), 'none');
});
