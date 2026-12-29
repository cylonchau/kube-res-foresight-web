import assert from 'node:assert/strict';
import test from 'node:test';
import { formatPodResources, translateReason } from './reason-rules.ts';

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
    '2 OOM kill(s) in 14 days, latest 2026-03-04T10:00:00Z; max(working set 1.95 GiB, limit 16 GiB) x OOM uplift 1.2',
    'raised to the OOM floor 2396000000 bytes (an OOM kill)',
    'raised to the OOM floor 2.23 GiB (an OOM kill)',
    'the Pod spec is kept at 2432Mi: the forecast moved 4.0%, within the 20% that changes it',
    'the Pod spec is kept at 1400: the forecast moved 4.0%, within the 20% that changes it',
    'decision from platform:rule; scale-down waits until the platform has answered again',
    'replica protection holds scale-in; blocked replica change 5 -> 3',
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

test('a message of the API is said in Chinese, with what stood in its format', () => {
  assert.equal(translateReason('Invalid username or password'), '用户名或密码错误');
  assert.equal(
    translateReason(
      'mode "auto" is disabled: an administrator must set forecast.allow_auto_mode=true after verifying it in the target cluster'
    ),
    '模式 "auto" 未开放：管理员需要在目标集群验证后把 forecast.allow_auto_mode 设为 true'
  );
  assert.equal(
    translateReason('the metric template 7 is used by 3 module metric(s): remove it from those modules first'),
    '指标模板 7 正被 3 个模块指标使用：请先从这些模块里移除'
  );
});

test('a wrapped error is translated inside the message that wraps it', () => {
  assert.equal(
    translateReason('the directory check failed, LDAP was not enabled: ldap: invalid credentials'),
    '目录检查失败，LDAP 没有启用：LDAP：用户名或密码错误'
  );
  // what the platform did not write stays as it is
  assert.equal(
    translateReason('invalid cron expression: expected 5 to 6 fields'),
    'Cron 表达式无效：expected 5 to 6 fields'
  );
});

test('the reasons a figure of the dashboard is missing, of the operator and of Prometheus, and the coverage that is asked for, are said in Chinese', () => {
  assert.equal(translateReason('the operator has not reported this workload'), 'Operator 还没有上报这个工作负载');
  assert.equal(
    translateReason('the last report of the operator is 1h0m0s old, older than 15m0s'),
    'Operator 最近一次上报是 1h0m0s 前的，已超过 15m0s'
  );
  assert.equal(
    translateReason('cpu: not enough data over the window yet (18% of it has data, 50% is needed)'),
    'CPU：统计窗口内数据还不够（只有 18% 有数据，要求 50%）'
  );
  assert.equal(
    translateReason('provisional: 30% of the window has data, 25% accepted here, more is asked: raised, never lowered'),
    '暂定：统计窗口里只有 30% 有数据（模块接受 25% 起，系统要求更高）：数值只升不降'
  );
});

test('Pod changes show units for legacy bytes and new audit messages', () => {
  const old = 'decision from platform:rule; Pod spec written (simulator: cpu limit 800m, memory limit 3498861554)';
  const display = translateReason(old);
  assert.match(display, /simulator: CPU Limits 800m, 内存 Limits 3\.26 GiB/);
  assert.equal(display, translateReason(old.replace('3498861554', '3.26 GiB')));
  assert.match(formatPodResources(old), /Memory Limits 3\.26 GiB/);
  assert.equal(translateReason('Pod memory request 3498861554 bytes'), 'Pod 内存 Requests 3.26 GiB');
  assert.match(
    translateReason('app: the memory request 4Gi is above the limit 3498861554, left as it is'),
    /内存 Requests 4 GiB 超过 Limits 3\.26 GiB/
  );
  assert.equal(
    formatPodResources('sim-3498861554: cpu request 2, memory request 512Mi'),
    'sim-3498861554: CPU Requests 2 cores, Memory Requests 512 MiB'
  );
  assert.equal(formatPodResources('version 3498861554, replicas 3'), 'version 3498861554, replicas 3');
});

test('resource reasons accept historical and current units', () => {
  assert.match(translateReason('the fixed formula over 7d at P90: 0.8 cores of one Pod'), /800m/);
  assert.match(translateReason('the fixed formula over 7d at P90: 3072 MiB of one Pod'), /3 GiB/);
  assert.match(translateReason('the fixed formula over 7d at P90: 3.26 GiB of one Pod'), /3.26 GiB/);
  assert.match(
    translateReason('the Pod spec is kept at 3.26 GiB: the forecast moved 4.0%, within the 20% that changes it'),
    /规格保持 3.26 GiB/
  );
});

test('a hold distinguishes the trigger from the platform source', () => {
  assert.match(
    translateReason(
      'decision from platform:rule; replica protection holds scale-in (emergency); blocked replica change 3 -> 2'
    ),
    /紧急保护触发/
  );
  assert.match(translateReason('replica protection holds scale-in (short)'), /短期窗口/);
});
