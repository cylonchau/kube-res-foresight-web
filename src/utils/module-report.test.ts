import assert from 'node:assert/strict';
import test from 'node:test';
import { basisRows, decisionKey, degradedRows, protectionLine, replicasLine, workedLine } from './module-report.ts';

const say = (key: string, named?: Record<string, unknown>) => `${key}${named ? JSON.stringify(named) : ''}`;
const words = {
  say,
  said: (text: string | undefined) => text ?? '',
  time: (value: string | undefined) => value ?? '-'
};

const report = (over: Record<string, unknown> = {}) =>
  ({
    state: 'degraded',
    run: { failures: 0 },
    recommendation: { version: 3, computed_at: 'now', valid_until: 'later', ttl_seconds: 900 },
    fields: [
      { field: 'replicas', set: true, value: 8, source: 'rule' },
      { field: 'memory', set: false, value: 0, source: 'original', code: 'rule_uncertain', note: 'low confidence' }
    ],
    degradation: { healthy_cycles: 0, need_cycles: 2 },
    replicas: {
      applies: true,
      field: 'replicas',
      set: true,
      value: 8,
      source: 'rule',
      needed: 8,
      current: 6,
      ready: 6,
      min: 2,
      max: 10
    },
    basis: {
      kind: 'rule',
      rule: {
        caliber: '',
        period: '7d',
        certain: true,
        checked_at: 'now',
        replicas_set: true,
        recommended_replicas: 8,
        replicas_formula: 'f',
        cpu_set: false,
        memory_set: false,
        formula: ''
      }
    },
    pace: {
      window_seconds: 600,
      window_max_up: 10,
      window_max_down: 2,
      step_up: 1,
      step_down: 0,
      cooldown_up_seconds: 0,
      cooldown_down_seconds: 0,
      min_step: 1
    },
    min_score: 0,
    rule_max_age_minutes: 30,
    min_seasons: 3,
    ...over
  }) as unknown as Api.Forecast.ModuleReport;

test('the ways of deciding are named as the module list names them', () => {
  assert.equal(decisionKey('strategy:fixed_replicas'), 'fixed');
  assert.equal(decisionKey('recommend'), 'recommend');
  assert.equal(decisionKey(''), 'none');
});

test('a degraded figure says why, on which condition, and what is in force', () => {
  const rows = degradedRows(report(), words);
  assert.equal(rows.length, 1);
  assert.match(rows[0].reason, /^code_rule_uncertain/);
  assert.match(rows[0].condition, /"minutes":30/);
  assert.equal(rows[0].using, 'keptOriginal');
  assert.equal(rows[0].note, 'low confidence');
});

test('the worked line uses the numbers of the module and ends in its bounds', () => {
  const line = workedLine(report(), words);
  assert.match(line, /^workedRule.*"caliber":"MAX".*"needed":8/);
  assert.match(line, /boundTail.*"min":2.*"max":10.*"target":"8"/);
  assert.equal(basisRows(report(), words)[0].label, 'caliberWindow');
});

test('the replicas that run stand next to the ones asked for', () => {
  assert.match(replicasLine(report(), say), /^toGrow.*"n":2/);
  assert.match(protectionLine(report(), say), /^paceWindowUp.*paceStep/);
  const same = report({ replicas: { applies: true, set: true, value: 6, current: 6, min: 1, max: 10 } });
  assert.match(replicasLine(same, say), /^same/);
  assert.equal(protectionLine(same, say), '');
  assert.equal(replicasLine(report({ replicas: { applies: false } }), say), 'noReplicas');
});
