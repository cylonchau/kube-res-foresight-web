import assert from 'node:assert/strict';
import test from 'node:test';
import { translateReason } from './reason-rules.ts';

test('the sentences the platform writes are said in Chinese', () => {
  const cases = [
    'module fallback',
    'recommendation mode: no calculation of the fixed formula has been made for the module yet; the value the workload has stays',
    'the fixed formula over 7d: 8 needed against 6 now',
    'peak 3.2 cores x headroom 1.1 / capacity reserve 0.8',
    'no period or trigger asks for another count: the replicas that run now stay',
    'cpu constraint decides: ceil(3.2 x (1 + 0.1) / 0.4 cores) = 9',
    'the module is memory-intensive: the node pool "highmem" is of that type and 2 node(s) of the cluster carry its labels',
    '2 OOM kill(s) in 14 days, latest 2026-03-04T10:00:00Z; max(working set 1048576, limit 2097152) x OOM uplift 1.2',
    'decision from platform:rule; scale-down waits until the platform has answered again',
    'cooldown: 30s since the last scaling action, 5m0s required',
    'average of cpu over 5 minutes is 0.9 > 0.8',
    'insufficient history: formula needs 60 samples, got 3'
  ];
  for (const text of cases) {
    const said = translateReason(text);
    assert.notEqual(said, text, text);
    assert.match(said, /[一-龥]/, said);
  }
});

test('a sentence that is not known is shown as it is', () => {
  assert.equal(translateReason('4 cores of something new'), '4 cores of something new');
  assert.equal(translateReason('something entirely new'), 'something entirely new');
  assert.equal(translateReason(''), '');
  assert.equal(translateReason(undefined), '');
});

test('the CPU figures of a translated formula are written in Chinese', () => {
  assert.match(translateReason('limit = max(recommended, P99 1.200 cores x 1.20) = 1.500 cores'), /1\.500 核$/);
});

test('why a forecast step did not run is said in Chinese, with the algorithm and the data it lacked', () => {
  assert.match(
    translateReason(
      'stored history is stale: no new cpu data: the newest sample is from 2026-11-03T13:35:00Z, 28 days ago; the last cycle could not read it: dial tcp 127.0.0.1:9090: connect: connection refused'
    ),
    /^没有新的CPU数据：最新样本是 .*（28 天前）；最近一个周期读取失败：dial tcp 127\.0\.0\.1:9090: connect: connection refused$/
  );
  assert.equal(
    translateReason(
      'nothing to score: the module is not in the forecast mode (it is decided by the recommendation mode), so no algorithm runs on it; the results it already has stay readable'
    ),
    '没有可评分的结果：模块不是预测模式（现在由推荐模式决定），没有算法在它上面运行；已有的结果仍可查看'
  );
  assert.equal(translateReason('nothing to score: no algorithm is enabled'), '没有可评分的结果：没有启用任何算法');
  assert.match(
    translateReason(
      'nothing to score: naive, ewma: no source has usable history (stored history is stale: no new cpu data: the newest sample is from 2026-11-03T13:35:00Z, 3 hours ago)'
    ),
    /^没有可评分的结果：naive, ewma：没有可用的历史数据（没有新的CPU数据：最新样本是 .*（3 小时前））$/
  );
  assert.equal(translateReason('no balanced node pool is switched on'), '没有启用的均衡型节点池');
});
