import assert from 'node:assert/strict';
import test from 'node:test';
import { figureKind } from './figure-why.ts';

test('a missing figure is told apart by its reason, and only a read that failed is called a failure', () => {
  assert.equal(figureKind('the Pod template sets none for it'), 'figureUnset');
  assert.equal(
    figureKind('the module has no k8s_cpu_requests metric and the operator reports no Pod template: add it'),
    'figureNoMetric'
  );
  assert.equal(figureKind('Prometheus has no data for it in the last hour'), 'figureNoData');
  assert.equal(
    figureKind("the metric is of the whole workload: the module needs a replicas metric to give one Pod's figure"),
    'figureNeedReplicas'
  );
  assert.equal(figureKind('query_range: context deadline exceeded'), 'figureTimeout');
  assert.equal(
    figureKind('Post "http://prometheus/api/v1/query_range": net/http: request canceled (Client.Timeout exceeded)'),
    'figureTimeout'
  );
  assert.equal(figureKind('prometheus answered 500: out of memory'), 'figureFailed');
});

test('when both sources were asked, neither having the figure is told apart from a failed read', () => {
  const none =
    'the operator has not reported this workload | the module has no k8s_cpu_limits metric and the operator reports no Pod template: add it';
  assert.equal(figureKind(none), 'figureNoSource');
  assert.equal(
    figureKind('the operator has not reported this workload | Prometheus has no data for it in the last hour'),
    'figureNoSource'
  );
  assert.equal(
    figureKind(
      'the last report of the operator is 1h0m0s old, older than 15m0s | Prometheus has no data for it in the last hour'
    ),
    'figureNoSource'
  );
  assert.equal(
    figureKind('the operator has not reported this workload | prometheus answered 500: out of memory'),
    'figureFailed'
  );
  assert.equal(
    figureKind('the operator could not read the workload: forbidden | Prometheus has no data for it in the last hour'),
    'figureFailed'
  );
  assert.equal(
    figureKind('the operator has not reported this workload | query_range: context deadline exceeded'),
    'figureTimeout'
  );
});
