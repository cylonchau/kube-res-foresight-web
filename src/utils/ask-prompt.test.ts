import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { type AskItem, QUESTION_KEYS, questionKey, questionOf } from './ask-prompt.ts';

const say = (key: string, named: Record<string, unknown>) =>
  `${key}(${Object.entries(named)
    .map(([k, v]) => `${k}=${v}`)
    .join(',')})`;
const item = (more: Partial<AskItem>): AskItem => ({ kind: 'metric', label: 'P90', value: '1.3', ...more });

test('what is asked follows what the item is and what it shows', () => {
  assert.equal(questionKey(item({})), 'q_metric');
  assert.equal(questionKey(item({ variant: 'quantiles' })), 'q_metricQuantiles');
  assert.equal(questionKey(item({ value: '-' })), 'q_metricMissing');
  assert.equal(questionKey(item({ variant: 'ratio', value: '' })), 'q_metricMissing');
  assert.equal(questionKey(item({ kind: 'strategy', variant: 'off', value: 'off' })), 'q_strategyOff');
  assert.equal(questionKey(item({ kind: 'strategy', variant: 'on', value: '-' })), 'q_strategyOn');
  assert.equal(questionKey(item({ kind: 'setting', value: '20' })), 'q_setting');
  assert.equal(questionKey(item({ kind: 'setting', value: '80%', variant: 'system' })), 'q_settingSystem');
  assert.equal(questionKey(item({ kind: 'setting', value: 'not set', missing: true })), 'q_settingMissing');
  assert.equal(questionKey(item({ kind: 'runtime', value: '22', variant: 'replicaGap' })), 'q_runtimeReplicaGap');
  // a narrower case of another kind is not taken
  assert.equal(questionKey(item({ kind: 'runtime', value: '3', variant: 'ratio' })), 'q_runtime');
});

test('the question names the item, its figure and what stands beside it', () => {
  assert.equal(questionOf(item({}), say), 'q_metric(label=P90,value=1.3)');
  assert.equal(
    questionOf(item({ kind: 'runtime', variant: 'replicaGap', params: { ready: 22, target: 10 } }), say),
    'q_runtimeReplicaGap(ready=22,target=10,label=P90,value=1.3)'
  );
  assert.equal(
    questionOf(item({ context: ['Requests 2.', '-', ' '] }), say),
    'q_metric(label=P90,value=1.3)\nq_context(context=Requests 2)'
  );
});

test('both languages have a question for every case', () => {
  for (const lang of ['zh-cn', 'en-us']) {
    const text = fs.readFileSync(new URL(`../locales/langs/${lang}.ts`, import.meta.url), 'utf8');
    for (const key of [...QUESTION_KEYS, 'q_context', 'q_contextJoin']) {
      assert.match(text, new RegExp(`\\n\\s+${key}:`), `${lang} lacks ${key}`);
    }
  }
});
