import assert from 'node:assert/strict';
import test from 'node:test';
import { matchesTaskWindow, taskCatalog, taskOption, taskSearchTerms } from './task-catalog.ts';

test('scheduled tasks retain the actual cron and inactive status, missing definitions are read-only', () => {
  const existing = { task_type: 'forecast.rule', id: 12, cron_expr: '@every 8m', enabled: false } as Api.System.Task;
  const rows = taskCatalog(
    [existing],
    [
      { ...existing, cron_expr: '@every 10m' },
      { ...existing, task_type: 'forecast.replica_guard' }
    ]
  );
  assert.equal(rows.length, 2);
  assert.equal(rows[0], existing);
  assert.equal(rows[1].catalogOnly, true);
  assert.ok(rows[1].id < 0);
  assert.match(taskOption(rows[1].task_type, 'zh-CN'), /短期实时与紧急保护/);
  assert.match(taskOption(rows[0].task_type, 'zh-CN'), /长期历史计算/);
  assert.match(taskSearchTerms('forecast.rule'), /长期计算/);
  assert.match(taskSearchTerms('forecast.replica_guard'), /短期保护/);
  assert.equal(taskOption('extra', 'en-US'), 'extra');
});

test('short-term task search matches the configured window exactly', () => {
  assert.equal(matchesTaskWindow('5分钟', [3, 15, 30]), false);
  assert.equal(matchesTaskWindow('3 分钟', [3, 15, 30]), true);
  assert.equal(matchesTaskWindow('30 min', [5, 15, 30]), true);
  assert.equal(matchesTaskWindow('5分钟'), false);
});
