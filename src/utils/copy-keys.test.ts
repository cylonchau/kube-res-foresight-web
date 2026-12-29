import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyValue, wantsCopy } from './copy-keys.ts';

test('names, identifiers, settings are copied; states, times and the operate column are not', () => {
  for (const key of ['name', 'module', 'workload', 'request_uid', 'config_value'])
    assert.equal(wantsCopy({ key }), true, key);
  for (const key of [
    'current',
    'desired',
    'replicas',
    'memory_request',
    'cpu',
    'status',
    'enabled',
    'created_at',
    'actions',
    'operate',
    'reason',
    'id'
  ])
    assert.equal(wantsCopy({ key }), false, key);
});

test('a column decides for itself, and a selection column never', () => {
  assert.equal(wantsCopy({ key: 'name', copy: false }), false);
  assert.equal(wantsCopy({ key: 'schedule', copy: true }), true);
  assert.equal(wantsCopy({ key: 'name', type: 'selection' }), false);
});

test('a cell copies its figure without the tag beside it, and the tag when there is nothing else', () => {
  assert.equal(copyValue('1.6 cores Fixed formula', ['Fixed formula']), '1.6 cores');
  assert.equal(copyValue('GET /a', ['GET /a']), 'GET /a');
  assert.equal(copyValue('  shop-api  ', []), 'shop-api');
  assert.equal(copyValue('-', []), '');
});
