/**
 * The sentences the platform and the operator write in English (they are also logged and returned by the API), said in Chinese: a known sentence is translated, one that is not
 * known is shown as it is, so nothing is lost. Pages call reasonText (utils/reason.ts), which keeps the English on an English page.
 */
import { formatDateTime } from './date.ts';
import { formatBytes, formatCpuMilli, formatMemoryBytes } from './format.ts';
import { templateTranslator } from './message-match.ts';
import { MESSAGE_TEMPLATES } from './message-templates.ts';

const CONSTRAINT: Record<string, string> = {
  throughput: '请求量',
  cpu: 'CPU ',
  memory: '内存',
  jvm_heap: 'JVM 堆',
  pressure: '指标压力'
};
const bytes = (value: string) => formatBytes(Number(value), 2);
/** an amount of memory as the platform writes it: with its unit, or the bare number of bytes in a record written before */
const memoryAmount = (value: string) => (/^\d+$/.test(value) ? bytes(value) : value);
/** the amount of a kept Pod spec with its unit; a record written before the unit was part of the sentence has the bare number */
const specAmount = (value: string) => {
  if (/^[\d.]+Mi$/.test(value)) return formatMemoryBytes(Number(value.slice(0, -2)) * 1024 ** 2);
  if (!/^\d+$/.test(value)) return value;
  return Number(value) >= 1024 * 1024 ? formatMemoryBytes(Number(value)) : formatCpuMilli(Number(value));
};

const MODE: Record<string, string> = { observe: '仅观察', recommend: '仅展示', admission: '准入', auto: '自动' };
const METRIC: Record<string, string> = { cpu: 'CPU', memory: '内存', gpu: 'GPU', replicas: '副本数', rps: '请求量' };

const CLASS: Record<string, string> = {
  'CPU-intensive': 'CPU 密集型',
  'memory-intensive': '内存密集型',
  'GPU-intensive': 'GPU 密集型',
  balanced: '均衡型'
};

const DECIDED_BY: Record<string, string> = {
  'the time period strategy': '时间周期策略',
  'the metric trigger strategy': '指标触发策略',
  'the fixed replicas strategy': '固定副本数策略',
  'the recommendation mode': '推荐模式',
  'the forecast mode': '预测模式'
};

/** "3 days", "5 hours" as the platform writes an age */
const ageText = (age: string) =>
  age.replace(
    /^(\d+) (days|hours|minutes|seconds)$/,
    (_, n, unit) =>
      `${n} ${({ days: '天', hours: '小时', minutes: '分钟', seconds: '秒' } as Record<string, string>)[unit]}`
  );

type Rule = [RegExp, (m: RegExpMatchArray) => string];

const RULES: Rule[] = [
  [/^Pod memory request (\d+) bytes$/, m => 'Pod 内存 Requests ' + bytes(m[1])],
  [
    /^insufficient history: (\S+) needs (\d+) samples, got (\d+)$/,
    m => `历史不足：${m[1]} 至少需要 ${m[2]} 个样本，只有 ${m[3]} 个`
  ],
  [
    /^insufficient history: formula needs (\d+) samples, got (\d+)$/,
    m => `历史不足：公式至少需要 ${m[1]} 个样本，只有 ${m[2]} 个`
  ],
  [
    // the tail after the semicolon says what the run is and what ends it (see runDetail in the backend)
    /^insufficient or low quality history: only (\d+)% of the observed (\S+) history is one contiguous usable run \(minimum (\d+)%\)(?:; observed ([\d.]+)h, the run is ([\d.]+)h from (\S+?)(?:, the gap before it is (\d+) steps \(fill limit (\d+)\)|, nothing is stored before it))?$/,
    m => {
      const head = `历史不足或质量太差：${METRIC[m[2]] || m[2]}历史里只有 ${m[1]}% 是连续可用的一段，至少需要 ${m[3]}%`;
      if (!m[4]) return head;
      const span = (hours: string) => (Number(hours) >= 48 ? `${(Number(hours) / 24).toFixed(1)} 天` : `${hours} 小时`);
      const run = `。已存的数据跨度 ${span(m[4])}，其中连续的一段是 ${span(m[5])}，从 ${formatDateTime(m[6])} 起`;
      return m[7] === undefined
        ? `${head}${run}，它之前没有数据`
        : `${head}${run}；它前面有一段 ${m[7]} 步的缺口没有被补上（最大补缺步数 ${m[8]}）`;
    }
  ],
  [
    /^(?:\S+: )?(?:not eligible: )?candidate skipped: insufficient history: need (\d+) training and (\d+) test steps, have (\d+)$/,
    m => `历史不足：回放评分需要 ${m[1]} 个训练步和 ${m[2]} 个测试步，只有 ${m[3]} 步`
  ],
  [
    /^lagging: its forecasts of the last (\d+) steps missed the actual values by (\d+)% \(limit (\d+)%\), (above|below) them$/,
    m =>
      `落后：最近 ${m[1]} 步的预测与实际值相差 ${m[2]}%（上限 ${m[3]}%），预测${m[4] === 'above' ? '高于' : '低于'}实际值，本轮不参与选择`
  ],
  [/^parameter "(\w+)" is required$/, m => `必填参数 "${m[1]}" 没有设置`],
  [/^cannot enable (\S+): parameter "(\w+)" is required$/, m => `不能启用 ${m[1]}：必填参数 "${m[2]}" 没有设置`],
  [
    /^this metric's source is disabled, so no algorithm runs on it$/,
    () => '这个指标的来源已停用，所以没有算法在它上面运行'
  ],
  [
    /^this metric is read as measured history, not forecast, so no algorithm runs on it$/,
    () => '这个指标按实测历史取值（用于 OOM 等保护），不做预测，所以没有算法曲线'
  ],
  [
    /^the module has no enabled replicas metric, so there is no actual replica count to draw$/,
    () => '模块里没有已启用的「副本数」指标，所以没有实际副本数可画'
  ],
  [/^Prometheus returned no replica sample in the range$/, () => 'Prometheus 在这个时间范围内没有返回副本数样本'],
  [
    /^.*the dataset step \((\S+)\) is finer than the step of the query \((\S+)\).*$/,
    m =>
      `模块的步长（${m[1]}）比这个指标查询的步长（${m[2]}）更细，粗粒度的样本无法拆成更细的网格：请把模块步长改成不小于查询步长，或把该指标模板的查询步长改小`
  ],
  [
    /^.*the dataset step \((\S+)\) is not a whole multiple of the step of the query \((\S+)\).*$/,
    m => `模块的步长（${m[1]}）不是这个指标查询步长（${m[2]}）的整数倍：请改成整数倍`
  ],
  // the replica count of a fixed count and of the floors and caps of the time windows (see decision.ApplyReplicaWindows)
  [/^the module keeps a fixed (\d+) replicas$/, m => `模块固定为 ${m[1]} 个副本，不由算法决定`],
  [/^raised to (\d+) by the window "(.+)" \(at least\)$/, m => `被时间段「${m[2]}」（至少）抬高到 ${m[1]}`],
  [/^capped at (\d+) by the window "(.+)" \(at most\)$/, m => `被时间段「${m[2]}」（至多）压低到 ${m[1]}`],
  [
    /^a cap window is below the floor window "(.+)": the floor wins$/,
    m => `有「至多」时间段低于「至少」时间段「${m[1]}」，以至少为准`
  ],
  [/^capped at the maximum (\d+) of the module$/, m => `被模块的上限 ${m[1]} 压住`],
  [/^raised to the minimum (\d+) of the module$/, m => `被模块的下限 ${m[1]} 抬高`],
  [/^raised to the minimum (\d+)$/, m => `被抬高到模块下限 ${m[1]}`],
  [/^capped at the maximum (\d+)$/, m => `被压到模块上限 ${m[1]}`],
  [
    /^the fewest and the most Pods the CPU forecasts of (\S+) needed over the last 24 hours, at the Pod CPU request and the target utilization of the module$/,
    m => `按 ${m[1]} 近 24 小时的 CPU 预测，在模块的 Pod CPU Requests 和目标利用率下，最少和最多需要的副本数`
  ],
  [
    /^ceil\(forecast x headroom ([\d.]+) \/ \(Pod (CPU|memory) request ([\d.]+)(m| bytes| [KMGT]?i?B) x target utilization (\d+)%\)\), kept within the module replica bounds$/,
    m => {
      const size =
        m[4] === 'm' ? formatCpuMilli(Number(m[3])) : m[4] === ' bytes' ? formatMemoryBytes(Number(m[3])) : m[3] + m[4];
      return `⌈预测值 × 余量系数 ${m[1]} ÷（Pod ${m[2] === 'CPU' ? 'CPU' : '内存'} Requests ${size} × 目标利用率 ${m[5]}%）⌉，再限制在模块的副本上下限内`;
    }
  ],
  // why a field fell back to the default (see degradeReason in the backend)
  [
    /^no algorithm is baseline or promoted for its current parameters$/,
    () => '没有算法具备资格：基线算法永远有资格，其余算法要在回测里胜过基线并晋升；当前参数下还没有算法满足'
  ],
  [
    /^every algorithm with a forecast scored below the module minimum, or has not been scored yet$/,
    () => '所有已有预测的算法评分都低于模块要求的最低分，或还没有评分'
  ],
  [/^the newest forecast is older than the module TTL$/, () => '最新的预测已超过模块的有效期'],
  [/^no forecast has been made yet$/, () => '还没有产生预测'],
  [/^no usable forecast$/, () => '没有可用的预测'],
  [
    /^the forecast is stale and the last (\d+) cycle\(s\) failed: (.*)$/,
    m => `预测已过期，且最近 ${m[1]} 个周期都失败了：${translateReason(m[2])}`
  ],
  [
    // the history holds too few repeats of the cycle a seasonal algorithm learns (see seasonCoverage in the backend)
    /^not eligible: its cycle is (\S+) and the history holds ([\d.]+) of them \((\S+)\), (\d+) are needed \((\S+)\) before it may decide$/,
    m =>
      `不具备资格：它学习的周期是 ${m[1]}，历史只有 ${m[2]} 个周期（${m[3]}），至少需要 ${m[4]} 个（${m[5]}）才能参与决策`
  ],
  [
    /^the module does not state the (CPU|memory) capacity of one Pod \(dynamic replicas with a Pod (?:CPU|memory) request\)(?:, so there is no range to suggest)?$/,
    m =>
      `模块没有写明单个 Pod 的${m[1] === 'CPU' ? 'CPU' : '内存'}（要在模块里选动态副本并填 Pod ${m[1] === 'CPU' ? 'CPU' : '内存'} Requests），所以预测值换算不出副本数`
  ],
  [/^only a CPU or memory forecast has a replica count$/, () => '只有 CPU 或内存的预测能换算成副本数'],
  [/^(?:\S+: )?no prediction yet$/, () => '还没有预测'],
  [/^no recommendation has been made yet$/, () => '还没有生成推荐'],
  // why a calculation of the recommendation mode is not certain, or did not come (see ruleRowOf and RuleStatusOf in the backend)
  [/^(.*?); the last cycle failed: (.*)$/, m => `${translateReason(m[1])}；最近一个周期失败：${translateReason(m[2])}`],
  [/^the data source did not answer the usage metrics: (.*)$/, m => `数据源没有返回用量指标：${translateReason(m[1])}`],
  [
    /^the metrics gave no use of the CPU or the memory to calculate from: (.*)$/,
    m => `指标没有给出可用于计算的 CPU、内存用量：${translateReason(m[1])}`
  ],
  [
    /^(?:(cpu|memory): )?no usage data over the window$/,
    m => `${m[1] ? `${METRIC[m[1]]}：` : ''}统计窗口内没有用量数据`
  ],
  [
    /^(?:(cpu|memory): )?not enough data over the window yet \((\d+)% of it has data(?:, (\d+)% is needed)?\)$/,
    m =>
      `${m[1] ? `${METRIC[m[1]]}：` : ''}统计窗口内数据还不够（只有 ${m[2]}% 有数据${m[3] ? `，要求 ${m[3]}%` : ''}）`
  ],
  [
    /^provisional: (\d+)% of the window has data, (\d+)% accepted here, more is asked: raised, never lowered$/,
    m => `暂定：统计窗口里只有 ${m[1]}% 有数据（模块接受 ${m[2]}% 起，系统要求更高）：数值只升不降`
  ],
  [/^partial: not answered in time: (.*)$/, m => `部分指标没有在时限内返回：${m[1]}`],
  [
    /^this decision changes the replicas from (\d+) to (\d+), worked out with the Requests the Pods have: the Requests stay\. Changing the Pod instead is the other way, and applying both would count the same difference twice$/,
    m =>
      `这次决策把副本数从 ${m[1]} 调到 ${m[2]}（按现在的 Requests 计算），所以 Requests 保持不变；改单 Pod 配置是另一种办法，两个一起改会把同一差额算两遍`
  ],
  [
    /^the platform asks to leave the replicas as they are: (.*)$/,
    m => `平台要求副本数保持现状：${translateReason(m[1])}`
  ],
  [/^platform unreachable: its answer of (\S+) ago stands in$/, m => `平台不可达：沿用 ${m[1]} 前的应答`],
  [
    /^applied (V\d{8}-\d+|\d+)(?:, on the node pool (.+?))?(?: \((.*)\))?$/,
    m => `按版本 ${m[1]} 写入${m[2] ? `，节点池 ${m[2]}` : ''}${m[3] ? `（${translateReason(m[3])}）` : ''}`
  ],
  [/^partial: some figures of the module could not be read$/, () => '部分数据没有读到'],
  [/^(?:(cpu|memory): )?unknown: not enough data to say$/, m => `${m[1] ? `${METRIC[m[1]]}：` : ''}数据不足，无法判断`],
  [/^(?:(cpu|memory): )?low confidence$/, m => `${m[1] ? `${METRIC[m[1]]}：` : ''}可信度低`],
  [
    /^(cpu|memory): there is no figure for (P\d+) \(its share of the Requests is not set\)$/,
    m => `${METRIC[m[1]]}：没有 ${m[2]} 的结果（它的目标占比没有设置）`
  ],
  [/^no analysis$/, () => '没有分析结果'],
  [/^context deadline exceeded$/, () => '读取超时'],
  [
    /^replica protection holds scale-in \((\w+)\)$/,
    m =>
      '暂缓缩容 · ' +
      ((
        {
          short: '短期窗口需求尚未回落',
          emergency: '紧急保护触发',
          both: '短期需求尚未回落，同时触发紧急保护',
          stable: '回落后仍在稳定期',
          coverage: '有效采样覆盖率不足',
          rolling: '副本变动或尚未就绪',
          waiting: '等待有效采样或最新副本上报',
          inventory: '缺少工作负载上报',
          config: '保护配置无效',
          request: '缺少 Requests',
          limit: '缺少 Limits',
          coarse: '采样间隔过大',
          invalid: '无效的采样值',
          missing: '缺少指标样本'
        } as Record<string, string>
      )[m[1]] ?? m[1])
  ],
  [/^replica protection holds scale-in$/, () => '副本保护暂缓缩容'],
  [/^replica protection evidence expired$/, () => '副本保护采样已过期'],
  [/^blocked replica change (\d+) -> (\d+)$/, m => `已阻止副本调整 ${m[1]} → ${m[2]}`],
  [/^raised to the module minimum of (\d+) replicas$/, m => `达到模块副本下限 ${m[1]}`],
  [/^limited to the module maximum of (\d+) replicas$/, m => `达到模块副本上限 ${m[1]}`],
  // how the operator held a change to the limits of the module (see MakePlan in the operator)
  [
    /^cooldown: (\S+) since the last scaling action, (\S+) required$/,
    m => `冷却中：距上次扩缩容 ${m[1]}，需要 ${m[2]}`
  ],
  [/^limited to (\d+) replicas per action$/, m => `按单次步长限制为 ${m[1]} 个副本`],
  [
    /^time window: (\d+) replicas (added|removed) within (\S+) already, at most (\d+)$/,
    m => `时间窗口已用完：${m[3]} 内已${m[2] === 'added' ? '增加' : '减少'} ${m[1]} 个副本，最多 ${m[4]} 个`
  ],
  [
    /^limited to the (\d+) replicas left of the time window \((\d+) per (\S+)\)$/,
    m => `按时间窗口余量限制为 ${m[1]} 个副本（每 ${m[3]} 最多 ${m[2]} 个）`
  ],
  [
    /^a change of (\d+) replicas is below the least change of (\d+)$/,
    m => `变化 ${m[1]} 个副本，小于单次最小调整量 ${m[2]}`
  ],
  [
    /^urgent: the load is above the forecast \(the limits of the module still hold\)$/,
    () => '紧急：实际负载高于预测（仍按模块限制执行）'
  ],
  [/^the latest recommendation has expired$/, () => '最新一次推荐已过期'],
  [/^no module manages this workload$/, () => '没有模块管理这个工作负载'],
  [
    /^module "?(.+?)"? is in (\w+) mode, not admission$/,
    m => `模块 ${m[1]} 处于「${MODE[m[2]] || m[2]}」模式，不是准入模式`
  ],
  [/^module "?(.+?)"? is in bypass$/, m => `模块 ${m[1]} 在旁路中`],
  [/^admission mode is switched off by an administrator \((\S+)\)$/, m => `管理员已关闭准入模式（${m[1]}）`],
  [/^auto mode is switched off by an administrator \((\S+)\)$/, m => `管理员已关闭自动模式（${m[1]}）`],
  [/^the recommendation keeps the original requests.*$/, () => '推荐值保持原 Requests 不变'],
  [/^cpu is outside the module's current bounds$/, () => 'CPU 推荐值超出模块当前的上下限'],
  [/^memory is outside the module's current bounds$/, () => '内存推荐值超出模块当前的上下限'],
  [/^gpu is outside the module's current bounds$/, () => 'GPU 推荐值超出模块当前的上下限'],
  [/^cpu request would exceed the container's limit$/, () => 'CPU Requests 会超过容器的上限'],
  [/^memory request would exceed the container's limit$/, () => '内存 Requests 会超过容器的上限'],
  [/^decision from platform:(\S+)$/, m => `决策来自平台（${m[1]}）`],
  [
    /^enabled, but no training run is recorded for this module and metric yet$/,
    () => '已启用，但这个模块和指标还没有训练记录'
  ],
  [/^it ran, but made no forecast with a target time between .*$/, () => '运行过，但所选时间范围内没有预测'],
  [/^it ran, but has made no forecast for this metric$/, () => '运行过，但没有为这个指标产生过预测'],
  [
    /^it forecast, but no forecast has met its actual values yet.*$/,
    () => '已有预测，但还没有预测遇到对应的实际值，无法评估'
  ],
  [/^it ran, but has not been scored yet.*$/, () => '运行过，但还没有评分：评分要回放历史，需要足够多的完整窗口'],
  [
    /^no window of the recent history could be replayed with (\S+)$/,
    m => `${m[1]} 在最近的历史里没有可回放的窗口，所以没有评分`
  ],

  // ---- what a field of a recommendation was made of (see package decision)
  [/^bypass: the original value is kept(?: \((.*)\))?$/, m => `旁路：保持原值${m[1] ? `（${m[1]}）` : ''}`],
  [
    /^peak ([\d.e+-]+) cores x headroom ([\d.e+-]+) \/ capacity reserve ([\d.e+-]+)$/,
    m => `峰值 ${m[1]} 核 × 余量系数 ${m[2]} ÷ 容量保留系数 ${m[3]}`
  ],
  [
    /^peak ([\d.e+-]+) bytes x headroom ([\d.e+-]+) \/ capacity reserve ([\d.e+-]+)$/,
    m => `峰值 ${bytes(m[1])} × 余量系数 ${m[2]} ÷ 容量保留系数 ${m[3]}`
  ],
  [
    /^demand ([\d.e+-]+) cards x headroom ([\d.e+-]+), rounded up to whole cards$/,
    m => `需求 ${m[1]} 卡 × 余量系数 ${m[2]}，向上取整`
  ],
  [
    /^peak ([\d.e+-]+) rps x headroom ([\d.e+-]+) \/ capacity ([\d.e+-]+) rps per pod$/,
    m => `请求量峰值 ${m[1]} × 余量系数 ${m[2]} ÷ 单 Pod 容量 ${m[3]}`
  ],
  [/^pod capacity is not configured$/, () => '没有配置单 Pod 容量'],
  [/^metric pressure asks for (\d+) replicas \((.*)\)$/, m => `指标压力要求 ${m[1]} 个副本（${m[2]}）`],
  [
    /^fixed period "(.+)" \(conflicts with "(.+)" at equal priority; resolved by name\)$/,
    m => `时间段「${m[1]}」（与同优先级的「${m[2]}」冲突，按名称决定）`
  ],
  [/^fixed period "(.+)" \(overrides "(.+)" by priority\)$/, m => `时间段「${m[1]}」（优先级高于「${m[2]}」）`],
  [/^fixed period "(.+)"$/, m => `时间段「${m[1]}」`],
  [/^(.+): invalid prediction$/, m => `${m[1]}：预测值无效`],
  [/^(.+): prediction out of range$/, m => `${m[1]}：预测值超出范围`],
  [
    /^module fallback(?: \(skipped: (.*)\))?$/,
    m => `模块配置的默认值${m[1] ? `（跳过：${translateReason(m[1])}）` : ''}`
  ],
  [
    /^no usable prediction and no fallback: the original value is kept(?: \(skipped: (.*)\))?$/,
    m => `没有可用预测，也没有降级默认值：保持原值${m[1] ? `（跳过：${translateReason(m[1])}）` : ''}`
  ],
  [
    /^raised to the OOM floor (\d+(?= bytes)|[\d.]+ (?:[KMGT]i)?B)(?: bytes)? \((.*)\)$/,
    m => `抬高到 OOM 下限 ${memoryAmount(m[1])}（${translateReason(m[2])}）`
  ],
  [/^the module maximum (\d+) is below the floor and caps it$/, m => `模块上限 ${m[1]} 低于该下限，以上限为准`],
  // ---- the replica solve
  [/^(.+): no per-pod capacity is configured$/, m => `${m[1]}：没有配置单 Pod 容量`],
  [/^(.+): the (.+) forecast is empty or invalid$/, m => `${m[1]}：${m[2]} 的预测为空或无效`],
  [
    /^ceil\(([\d.e+-]+) x \(1 \+ ([\d.e+-]+)\) \/ ([\d.e+-]+) (.*)\)$/,
    m => `⌈${m[1]} ×（1 + ${m[2]}）÷ ${m[3]} ${m[4]}⌉`
  ],
  [
    /^ceil\((\d+) x heap pressure ([\d.e+-]+) \/ threshold ([\d.e+-]+)\)$/,
    m => `⌈${m[1]} × 堆压力 ${m[2]} ÷ 阈值 ${m[3]}⌉`
  ],
  [
    /^(\S+) constraint decides: (.*) = (\d+)$/,
    m => `由${CONSTRAINT[m[1]] || m[1]}约束决定：${translateReason(m[2])} = ${m[3]}`
  ],
  [
    /^held at the current (\d+): (\d+) forecast steps are fewer than the (\d+) needed to confirm a decline$/,
    m => `保持当前 ${m[1]} 个：预测只有 ${m[2]} 步，确认下降需要 ${m[3]} 步`
  ],
  [/^the per-pod CPU request is required to estimate capacity$/, () => '估算容量需要单 Pod 的 CPU Requests'],
  [
    /^only (\d+) of (\d+) samples were near saturation \(CPU at least (\d+)% of the requests\); (\d+) are needed$/,
    m => `${m[2]} 个样本里只有 ${m[1]} 个接近饱和（CPU 达到 Requests 的 ${m[3]}%），需要 ${m[4]} 个`
  ],
  [/^entered by the administrator$/, () => '管理员填写'],
  [
    /^no verified pod capacity is entered, so no throughput constraint was produced .*$/,
    () => '没有填写核实过的单 Pod 容量，所以不按请求量约束（不用历史推断的容量）'
  ],
  [
    /^the (\S+) forecast is not used for the replica count: its mappings must be at workload level .*$/,
    m => `${METRIC[m[1]] || m[1]}预测不用于副本数：它的指标必须是工作负载级别（全部 Pod 的总量）`
  ],
  [/^JVM heap pressure: (.*)$/, m => `JVM 堆压力：${translateReason(m[1])}`],
  [
    /^(\S+) missed the peak by (\d+)% at the P90 of its recent evaluations, above the limit of (\d+)%: its forecast is scaled by at most x([\d.]+), not by x([\d.]+)$/,
    m => `${m[1]} 近期评估的 P90 峰值缺口 ${m[2]}%，超过上限 ${m[3]}%：预测最多放大 ${m[4]} 倍，而不是 ${m[5]} 倍`
  ],
  // ---- metric triggers
  [
    /^the replicas are fixed by the administrator .*$/,
    () => '副本数由管理员固定（时间段或固定副本数），触发策略不改它'
  ],
  [
    /^the replicas that run are not known, so a change relative to them cannot be worked out$/,
    () => '当前副本数未知，无法按相对量计算'
  ],
  [/^the threshold of a proportional trigger must be above 0$/, () => '按比例触发的阈值必须大于 0'],
  [
    /^"(.+)" sets the count \(highest priority of the triggers that set one\)$/,
    m => `「${m[1]}」设定副本数（设定类里优先级最高）`
  ],
  [/^"(.+)" sets it with a higher priority .*$/, m => `「${m[1]}」以更高优先级（或同优先级、数量更大）设定`],
  [
    /^the forecast asks for (\d+) replicas, more than the (\d+) that run$/,
    m => `预测要求 ${m[1]} 个，多于当前 ${m[2]} 个`
  ],
  [
    /^outvoted: the scale-ups weigh ([\d.]+) against ([\d.]+) of the scale-downs .*$/,
    m => `未采用：扩容权重 ${m[1]} 对缩容权重 ${m[2]}（持平时扩容）`
  ],
  [
    /^outvoted: the scale-downs weigh ([\d.]+) against ([\d.]+) of the scale-ups$/,
    m => `未采用：缩容权重 ${m[1]} 对扩容权重 ${m[2]}`
  ],
  [/^raised by the scale-up "(.+)" .*$/, m => `被扩容策略「${m[1]}」抬高（设定值不压低扩容）`],
  [
    /^"(.+)" scales up \(the scale-ups outweigh the scale-downs, ([\d.]+) to ([\d.]+)\)$/,
    m => `「${m[1]}」扩容（扩容权重 ${m[2]} 大于缩容 ${m[3]}）`
  ],
  [/^"(.+)" scales up \(the largest of the scale-ups\)$/, m => `「${m[1]}」扩容（扩容里数量最大）`],
  [/^another scale-up asks for more, or the count already reaches it$/, () => '另一条扩容要求更多，或副本数已达到'],
  [
    /^"(.+)" scales down \(the scale-downs outweigh the scale-ups, ([\d.]+) to ([\d.]+); .*\)$/,
    m => `「${m[1]}」缩容（缩容权重 ${m[2]} 大于扩容 ${m[3]}，取减得最少的）`
  ],
  [/^"(.+)" scales down \(the one that removes the fewest replicas\)$/, m => `「${m[1]}」缩容（取减得最少的）`],
  [
    /^another scale-down removes fewer replicas, or the count is already lower$/,
    () => '另一条缩容减得更少，或副本数已更低'
  ],
  [
    /^metric trigger: (.*) \(replicas before (\d+), running (\d+)\)(.*)$/,
    m =>
      `指标触发：${translateReason(m[1])}（触发前 ${m[2]}，运行 ${m[3]}）${m[4] ? `；${translateReason(m[4].replace(/^; /, ''))}` : ''}`
  ],
  [/^switched off$/, () => '已禁用'],
  [/^nothing decides this figure: the value the workload has stays$/, () => '没有任何方式给出这一项：保持工作负载原值'],
  [/^no algorithm decided, so there is no range to suggest$/, () => '没有算法给出结果，无法建议副本范围'],
  [
    /^the module has no forecast CPU metric, so there is no range to suggest$/,
    () => '模块没有参与预测的 CPU 指标，无法建议副本范围'
  ],
  [
    /^the forecasts of the last day are not stored \(yet\), so there is no range to suggest$/,
    () => '还没有最近一天的预测，无法建议副本范围'
  ],
  [/^no metric of the module is forecast: .*$/, () => '模块没有任何参与预测的指标，算法无从预测'],
  [
    /^no algorithm is switched on, so nothing of the module is forecast$/,
    () => '平台没有启用任何算法，这个模块没有预测'
  ],
  [/^outside the days and hours the trigger is in force$/, () => '不在生效的日期和时段内'],
  [
    /^(\S+) of (\S+) over (\d+) minutes is ([\d.e+-]+) (>|>=|<|<=) ([\d.e+-]+)$/,
    m => `${m[2]} 最近 ${m[3]} 分钟的 ${m[1]} 为 ${m[4]}，满足 ${m[5]} ${m[6]}`
  ],
  [
    /^(\S+) of (\S+) over (\d+) minutes is ([\d.e+-]+), not (>|>=|<|<=) ([\d.e+-]+)$/,
    m => `${m[2]} 最近 ${m[3]} 分钟的 ${m[1]} 为 ${m[4]}，未满足 ${m[5]} ${m[6]}`
  ],
  [/^metric "(.+)" has no collected history$/, m => `指标 ${m[1]} 没有已采集的历史`],
  [/^no samples of "(.+)" in the last (\d+) minutes$/, m => `指标 ${m[1]} 最近 ${m[2]} 分钟没有样本`],
  [/^the Resource Assessment is not available$/, () => '推荐模式的计算不可用'],
  [/^no Resource Assessment has been made for the module yet$/, () => '这个模块还没有推荐模式的计算结果'],
  [/^the newest Resource Assessment is (\S+) old, older than (\S+)$/, m => `最新的计算已 ${m[1]}，超过 ${m[2]}`],
  [
    /^the newest Resource Assessment is not certain, or has no replicas to compare with what runs$/,
    () => '最新的计算不确定，或没有可与当前比较的副本数'
  ],
  [
    /^jvm_heap_used and jvm_heap_max are not both configured as metric sources(?: of the module)?$/,
    () => '没有同时配置 JVM 堆已用和堆上限指标'
  ],
  [/^no JVM heap samples in the last (\d+) minutes$/, m => `最近 ${m[1]} 分钟没有 JVM 堆样本`],
  [/^the heap maximum is not positive$/, () => '堆上限不是正数'],
  // ---- node pools
  [
    /^the resource class of the module is not evaluated yet, so no node pool is recommended$/,
    () => '资源类型还没有评估，暂不推荐节点池'
  ],
  [
    /^no (CPU-intensive|memory-intensive|GPU-intensive|balanced) node pool is switched on$/,
    m => `没有启用的${CLASS[m[1]]}节点池`
  ],
  [
    /^no node of the cluster carries the labels of a (CPU-intensive|memory-intensive|GPU-intensive|balanced) node pool$/,
    m => `本集群没有节点带${CLASS[m[1]]}节点池的标签`
  ],
  [
    /^the module is (CPU-intensive|memory-intensive|GPU-intensive|balanced): the node pool "(.+)" is of that type(?: and (\d+) node\(s\) of the cluster carry its labels)?$/,
    m => `模块是${CLASS[m[1]]}：节点池「${m[2]}」同类型${m[3] ? `，本集群有 ${m[3]} 个节点带它的标签` : ''}`
  ],
  [/^the resource class could not be read: (.*)$/, m => `资源类型读取失败：${translateReason(m[1])}`],
  [/^the node pools could not be read: (.*)$/, m => `节点池读取失败：${translateReason(m[1])}`],
  // ---- looking ahead
  [/^(\S+) of (\d+) measured ready times$/, m => `${m[2]} 次就绪耗时的 ${m[1]}`],
  [
    /^([\d.]+)s = (.*) ([\d.]+)s \+ node ([\d.]+)s \+ decision wait ([\d.]+)s \+ margin for lateness ([\d.]+)s(, cut to the forecast horizon)?$/,
    m =>
      `${m[1]} 秒 = 就绪 ${m[3]} 秒（${translateReason(m[2])}）+ 节点 ${m[4]} 秒 + 决策等待 ${m[5]} 秒 + 迟到余量 ${m[6]} 秒${m[7] ? '，截到预测周期' : ''}`
  ],
  [/^all (\d+) algorithms ask for (\d+)$/, m => `${m[1]} 个算法都要求 ${m[2]} 个`],
  [
    /^(\d+) algorithms ask for (\d+) to (\d+); (\d+)% of the trust is covered at (\d+)$/,
    m => `${m[1]} 个算法要求 ${m[2]}～${m[3]} 个；取 ${m[5]} 个可覆盖 ${m[4]}% 的可信度`
  ],
  [
    /^the look-ahead window needs (\d+) replicas, (\d+) are in force: asked for now, so they are Ready when the load comes \((.*)\)$/,
    m => `前瞻窗口需要 ${m[1]} 个，现在 ${m[2]} 个：提前扩容，负载到来时已就绪（${translateReason(m[3])}）`
  ],
  [/^no forecast to decide on$/, () => '没有可用于决策的预测'],
  [
    /^the replica count in force is not known; the forecast of the whole horizon is followed$/,
    () => '当前副本数未知，按整个预测周期决定'
  ],
  [
    /^the whole horizon agrees on (\d+) at the (\d+)% quantile, below the (\d+) in force$/,
    m => `整个预测周期在 ${m[2]}% 分位上都是 ${m[1]} 个，低于当前 ${m[3]} 个`
  ],
  [
    /^a lower count was forecast but the load measured now needs (\d+): not scaled down$/,
    m => `预测更少，但当前实测负载需要 ${m[1]} 个：不缩容`
  ],
  [/^not below (\d+), which the load measured now needs$/, m => `不低于当前实测负载需要的 ${m[1]} 个`],
  [
    /^(\d+) replicas cover the look-ahead window; nothing to ask for ahead$/,
    m => `${m[1]} 个副本能覆盖前瞻窗口，不需要提前调整`
  ],
  [
    /^emergency: the load measured now needs (\d+) replicas, more than the forecast gave \((\d+)\) and the (\d+) in force$/,
    m => `紧急：当前实测负载需要 ${m[1]} 个，多于预测的 ${m[2]} 个和现有的 ${m[3]} 个`
  ],
  [/^look-ahead ([\d.]+)s \((.*)\)$/, m => `提前量 ${m[1]} 秒（${translateReason(m[2])}）`],
  [
    /^Ready ([\d.]+)s before the load needed more than (\d+) replicas$/,
    m => `在负载需要超过 ${m[2]} 个副本前 ${m[1]} 秒就绪`
  ],
  [
    /^the load needed more than (\d+) replicas ([\d.]+)s before they were Ready$/,
    m => `负载需要超过 ${m[1]} 个副本时，晚了 ${m[2]} 秒才就绪`
  ],
  [
    /^the load needed more than (\d+) replicas and the (\d+) were not Ready ([\d.]+)s later$/,
    m => `负载需要超过 ${m[1]} 个，${m[3]} 秒后这 ${m[2]} 个仍未就绪`
  ],
  [/^the load did not need more than (\d+) replicas within (.*)$/, m => `${m[2]} 内负载没有超过 ${m[1]} 个副本的需要`],
  [/^still being observed$/, () => '仍在观察'],
  [/^the forecasts reach (\d+) min ahead$/, m => `预测覆盖到 ${m[1]} 分钟后`],
  [
    /^the forecast period of (\d+) min is shorter than what the lead of ([\d.]+)s needs .*: the forecasts reach (\d+) min ahead$/,
    m => `预测周期 ${m[1]} 分钟短于提前量 ${m[2]} 秒所需：预测覆盖到 ${m[3]} 分钟后`
  ],
  [
    /^the load measured now cannot be turned into replicas: .*$/,
    () => '当前实测负载无法换算成副本数：缺少工作负载级的 CPU、内存或请求量序列及单 Pod 容量'
  ],
  [/^no sample of the load is recent enough to say what it needs now$/, () => '没有足够新的实测样本'],
  [
    /^the module has no ready-replicas series, so when the replicas were Ready cannot be measured$/,
    () => '模块没有就绪副本序列，无法测量就绪时间'
  ],
  // ---- choosing an algorithm
  [/^eligible$/, () => '可用'],
  [/^invalid instance: (.*)$/, m => `算法配置无效：${translateReason(m[1])}`],
  [/^stale prediction made (\S+) ago \(ttl (\S+)\)$/, m => `预测已过期：${m[1]} 前生成（有效期 ${m[2]}）`],
  [/^no collected history$/, () => '没有已采集的历史'],
  [/^no samples in the last (\d+) hours$/, m => `最近 ${m[1]} 小时没有样本`],
  [
    /^the module is fixed to (\S+): this algorithm is scored and drawn for comparison, only \S+ decides$/,
    m => `模块固定用 ${m[1]}：本算法只评分和画图对比`
  ],
  [/^not scored yet; the module needs a score of at least (\d+)$/, m => `还没有评分，模块要求不低于 ${m[1]}`],
  [/^score ([\d.]+) is below the module minimum (\d+)$/, m => `评分 ${m[1]} 低于模块最低分 ${m[2]}`],
  [/^(\S+): no usable forecast for any of its sources$/, m => `${m[1]}：任何指标都没有可用预测`],
  [/^no usable forecast for any of its sources$/, () => '任何指标都没有可用预测'],
  [/^this algorithm does not forecast the source$/, () => '本算法不预测这个指标'],
  [
    /^the forecast is usable again; held back until (\d+) healthy cycles in a row$/,
    m => `预测已恢复，连续 ${m[1]} 个健康周期后才改回预测值`
  ],
  // ---- the recommendation mode
  [
    /^the fixed formula over (\S+): (\d+) needed against (\d+) now$/,
    m => `按固定公式（${m[1]}）：需要 ${m[2]} 个，当前 ${m[3]} 个`
  ],
  [
    /^the fixed formula over (\S+) at (\S+): ([\d.e+-]+) cores of one Pod$/,
    m => `按固定公式（${m[1]}，${m[2]}）：单 Pod ${formatCpuMilli(Number(m[3]) * 1000)}`
  ],
  [
    /^the fixed formula over (\S+) at (\S+): ([\d.]+) ((?:[KMGT]i)?B) of one Pod$/,
    m =>
      `按固定公式（${m[1]}，${m[2]}）：单 Pod ${m[4] === 'MiB' ? formatMemoryBytes(Number(m[3]) * 1024 ** 2) : m[3] + ' ' + m[4]}`
  ],
  [/^a DaemonSet has no replica count to set$/, () => 'DaemonSet 没有副本数'],
  [
    /^no period or trigger asks for another count: the replicas that run now stay$/,
    () => '没有时间段或触发要求别的数量：保持当前副本数'
  ],
  [
    /^recommendation mode: (.*); the value the workload has stays$/,
    m => `推荐模式：${translateReason(m[1])}；保持工作负载原值`
  ],
  [/^the calculation gave no figure for it$/, () => '计算没有给出这一项'],
  [/^the calculation could not be read: (.*)$/, m => `计算结果读取失败：${translateReason(m[1])}`],
  [/^no calculation of the fixed formula has been made for the module yet$/, () => '还没有为这个模块计算过'],
  [
    /^the newest calculation of the fixed formula is (\S+) old, older than (\S+)$/,
    m => `最新的计算已 ${m[1]}，超过 ${m[2]}`
  ],
  [
    /^the basis of the module changed after the newest calculation: .*$/,
    () => '计算口径在最新计算之后改过，下一次计算使用新口径'
  ],
  [
    /^the statistics window of the module changed after the newest calculation: .*$/,
    () => '统计窗口在最新计算之后改过，下一次计算使用新窗口'
  ],
  [
    /^the newest calculation of the fixed formula is not certain: (.*)$/,
    m => `最新计算不确定：${translateReason(m[1])}`
  ],
  [
    /^held: the last result of (\S+), because it has no usable forecast right now \((.*)\)$/,
    m => `沿用 ${m[1]} 上一次结果：现在没有可用预测（${translateReason(m[2])}）`
  ],
  [
    /^(\S+) has no usable forecast right now: its last result is held until (\S+) \((\d+) x the TTL after its newest forecast\), then the default applies$/,
    m =>
      `${m[1]} 现在没有可用预测：上一次结果沿用到 ${formatDateTime(m[2])}（最新预测后 ${m[3]} 倍有效期），之后用默认值`
  ],
  // ---- OOM and heap
  [/^no OOM metric source is configured$/, () => '没有配置 OOM 指标'],
  [/^no OOM kill in the last (\d+) days$/, m => `最近 ${m[1]} 天没有 OOM`],
  [
    /^(\d+) OOM kill\(s\), latest (\S+), but no working set, limit or memory history to size a floor from$/,
    m => `${m[1]} 次 OOM（最近 ${formatDateTime(m[2])}），但没有工作集、上限或内存历史可用于确定下限`
  ],
  [
    /^(\d+) OOM kill\(s\) in (\d+) days, latest (\S+); max\(working set (\d+|[\d.]+ (?:[KMGT]i)?B), request in force (\d+|[\d.]+ (?:[KMGT]i)?B) = limit (\d+|[\d.]+ (?:[KMGT]i)?B) \/ limit ratio ([\d.]+)\) x OOM uplift ([\d.]+)$/,
    m =>
      `${m[2]} 天内 ${m[1]} 次 OOM（最近 ${formatDateTime(m[3])}）；max(工作集 ${memoryAmount(m[4])}，现行 Requests ${memoryAmount(m[5])} = 上限 ${memoryAmount(m[6])} ÷ 上限比例 ${m[7]}) × OOM 保护系数 ${m[8]}`
  ],
  [
    /^(\d+) OOM kill\(s\) in (\d+) days, latest (\S+); max\(working set (\d+|[\d.]+ (?:[KMGT]i)?B), limit (\d+|[\d.]+ (?:[KMGT]i)?B)\) x OOM uplift ([\d.]+)$/,
    m =>
      `${m[2]} 天内 ${m[1]} 次 OOM（最近 ${formatDateTime(m[3])}）；max(工作集 ${memoryAmount(m[4])}，上限 ${memoryAmount(m[5])}) × OOM 保护系数 ${m[6]}`
  ],
  [/^heap pressure rule is disabled$/, () => 'JVM 堆压力规则未启用'],
  [
    /^heap (\d+)% of its maximum over the last 30 minutes \(threshold (\d+)%\)$/,
    m => `最近 30 分钟堆使用达上限的 ${m[1]}%（阈值 ${m[2]}%）`
  ],
  // ---- data
  [
    /^stored history is stale: no new (\S+) data: the newest sample is from (\S+), (\d+ \w+) ago(?:; the last cycle could not read it: (.*))?$/,
    m =>
      `没有新的${METRIC[m[1]] || m[1]}数据：最新样本是 ${formatDateTime(m[2])} 的（${ageText(m[3])}前）${m[4] ? `；最近一个周期读取失败：${m[4]}` : ''}`
  ],
  // ---- why a step of the forecast could not run
  [/^nothing to score: (.*)$/, m => `没有可评分的结果：${translateReason(m[1])}`],
  [
    /^the module is not in the forecast mode \((?:it is decided by (.+?)|no decision mode is switched on)\), so no algorithm runs on it; the results it already has stay readable$/,
    m =>
      `模块不是预测模式（${m[1] ? `现在由${DECIDED_BY[m[1]] || m[1]}决定` : '现在没有启用任何决策方式'}），没有算法在它上面运行；已有的结果仍可查看`
  ],
  [/^no algorithm is enabled$/, () => '没有启用任何算法'],
  [/^no source has usable history \((.*)\)$/, m => `没有可用的历史数据（${translateReason(m[1])}）`],
  [
    /^no evaluation in this range; the newest is of a forecast made at (\S+)$/,
    m => `所选时间内没有评估，最近一次评估的预测生成于 ${formatDateTime(m[1])}`
  ],
  [/^it is switched off: these are its evaluations from when it ran$/, () => '该算法现在没有启用：这是它运行时的评估'],
  [
    /^((?:[\w-]+, )*[\w-]+): ((?:stored history|insufficient|not configured|no window|no source|nothing).*?)(?: \| (.*))?$/,
    m => `${m[1]}：${translateReason(m[2])}${m[3] ? ` | ${translateReason(m[3])}` : ''}`
  ],
  [/^and (\d+) more reason\(s\)$/, m => `另有 ${m[1]} 种原因`],
  [
    /^no window of the recent history could be replayed with (\S+)$/,
    m => `最近的历史里没有一个时间窗口能用 ${m[1]} 回放`
  ],
  [
    /^stored history is stale: newest (\S+) sample is (\S+) old$/,
    m => `历史数据过旧：最新的 ${METRIC[m[1]] || m[1]} 样本是 ${m[2]} 前的`
  ],
  [/^not configured for this step: no collected history for (\S+)$/, m => `${METRIC[m[1]] || m[1]}没有已采集的历史`],
  [/^not configured for this step: no stored samples for (\S+)$/, m => `${METRIC[m[1]] || m[1]}没有已存的样本`],
  [/^not configured for this step: (.*)$/, m => `这一步还没有配置好：${translateReason(m[1])}`],
  [/^the forecast timed out(.*)$/, m => `预测超时${m[1]}`],
  // ---- the Pod spec kept or taken
  [/^not set: the original value is kept$/, () => '未设置：保持原值'],
  [/^taken: no forecast-made spec in force yet$/, () => '采用：还没有在用的推荐规格'],
  [/^taken: the spec in force is outside the module's bounds$/, () => '采用：在用规格超出模块上下限'],
  [
    /^the Pod spec is kept at ([\d.]+(?:m|Mi| (?:[KMGT]i)?B)?): the forecast moved ([\d.]+)%, within the (\d+)% that changes it$/,
    m => `Pod 规格保持 ${specAmount(m[1])}：变化 ${m[2]}%，未超过 ${m[3]}%`
  ],
  [/^kept: the forecast moved ([\d.]+)%, within (\d+)%$/, m => `保持：变化 ${m[1]}%，未超过 ${m[2]}%`],
  [
    /^the Pod spec is kept at ([\d.]+(?:m|Mi| (?:[KMGT]i)?B)?): a decrease waits until the spec has stood for (\S+) \(changed (\S+) ago\)$/,
    m => `Pod 规格保持 ${specAmount(m[1])}：下调要等规格稳定 ${m[2]}（${m[3]} 前改过）`
  ],
  [/^kept: a decrease of ([\d.]+)% waits out the (\S+) hold$/, m => `保持：下调 ${m[1]}% 需等待 ${m[2]}`],
  [/^taken: the forecast moved ([\d.]+)%, more than (\d+)%$/, m => `采用：变化 ${m[1]}%，超过 ${m[2]}%`],
  // ---- snapshots and what became of them
  [/^first recommendation of the module$/, () => '模块的第一次推荐'],
  [/^mode (\S+) -> (\S+)$/, m => `运行模式 ${MODE[m[1]] || m[1]} → ${MODE[m[2]] || m[2]}`],
  [/^replicas (\d+) -> (\d+)$/, m => `副本数 ${m[1]} → ${m[2]}`],
  [/^Pod resource spec v(\d+) -> v(\d+)$/, m => `Pod 资源规格 v${m[1]} → v${m[2]}`],
  [/^CPU or memory changed$/, () => 'CPU 或内存变化'],
  [/^GPU changed$/, () => 'GPU 变化'],
  [/^algorithm (\S+) -> (\S+)$/, m => `算法 ${m[1] === 'none' ? '无' : m[1]} → ${m[2] === 'none' ? '无' : m[2]}`],
  [/^source of a value changed$/, () => '某项取值来源变化'],
  [/^degraded$/, () => '进入降级'],
  [/^recovered from degradation$/, () => '降级恢复'],
  [/^OOM protection changed$/, () => 'OOM 保护变化'],
  [/^replica ceiling changed$/, () => '副本上限变化'],
  [/^periodic: the recommendation stood for an hour$/, () => '定时记录：推荐持续了一小时'],
  [/^the operator scaled (\d+) time\(s\)$/, m => `Operator 扩缩容 ${m[1]} 次`],
  [/^the replicas were already right (\d+) time\(s\)$/, m => `副本数本就一致 ${m[1]} 次`],
  [/^(\d+) admission answer\(s\) gave Pods its resources$/, m => `准入应答 ${m[1]} 次给 Pod 写入资源`],
  [
    /^(\d+) error\(s\) and (\d+) conflict\(s\) reported by the operator, nothing applied(?:: (.*))?$/,
    m => `Operator 上报 ${m[1]} 次错误、${m[2]} 次冲突，没有生效${m[3] ? `：${translateReason(m[3])}` : ''}`
  ],
  [/^valid until (\S+) and nothing used it$/, m => `有效到 ${formatDateTime(m[1])}，期间没有被使用`],
  [/^the module only recommends: nothing applies the snapshot$/, () => '模块只展示推荐，不会应用'],
  [
    /^the operator is holding back \((\d+) report\(s\)\): .*$/,
    m => `Operator 暂缓（${m[1]} 次上报）：冷却、步长限制或没有新决策`
  ],
  [/^current: nothing has used it yet$/, () => '当前有效，还没有被使用'],
  [/^replaced by a newer snapshot before anything used it$/, () => '被使用前已被新的推荐替换'],
  [
    /^the operator had no usable decision and kept (\d+) replica\(s\) \((.*)\)$/,
    m => `Operator 没有可用决策，保持 ${m[1]} 个副本（${translateReason(m[2])}）`
  ],
  [
    /^the change to (\d+) replica\(s\) was not applied: the workload stays on (\d+), the last valid configuration \((.*)\)$/,
    m => `改为 ${m[1]} 个副本没有生效：保持上一个有效配置 ${m[2]} 个（${translateReason(m[3])}）`
  ],
  // ---- what the platform answers the operator, and what the operator reports
  [/^module is disabled$/, () => '模块已禁用'],
  [/^module is in (\w+) mode, not auto$/, m => `模块处于「${MODE[m[1]] || m[1]}」模式，不是自动模式`],
  [
    /^a DaemonSet has no replica count: the operator has nothing to scale$/,
    () => 'DaemonSet 没有副本数，Operator 无需调整'
  ],
  [
    /^the latest recommendation is shown only and not acted on: (.*)$/,
    m => `最新推荐只展示不执行：${translateReason(m[1])}`
  ],
  [/^the latest recommendation keeps the original replicas$/, () => '最新推荐保持原副本数'],
  [
    /^the latest recommendation is outside the module's current replica bounds$/,
    () => '最新推荐超出模块当前的副本上下限'
  ],
  [/^another autoscaler controls this target$/, () => '另一个自动扩缩器在控制这个工作负载'],
  [/^HorizontalPodAutoscaler (\S+) also targets .*$/, m => `HPA ${m[1]} 也在控制这个工作负载`],
  [/^KEDA ScaledObject (\S+) also targets .*$/, m => `KEDA ScaledObject ${m[1]} 也在控制这个工作负载`],
  [/^decision from (\S+)$/, m => `决策来自 ${m[1]}`],
  [
    /^platform unreachable: the decision of (\S+) ago \((.*)\) stands in$/,
    m => `平台不可达：沿用 ${m[1]} 前的决策（${m[2]}）`
  ],
  [
    /^platform unreachable \((.*)\); the decision of (\S+) ago stands in until (\S+) after the last answer: (.*)$/,
    m => `平台不可达（${m[1]}）；沿用 ${m[2]} 前的决策，最长到上次应答后 ${m[3]}：${translateReason(m[4])}`
  ],
  [/^decision expired$/, () => '决策已过期'],
  [/^decision unavailable: (.*)$/, m => `没有可用决策：${translateReason(m[1])}`],
  [/^no decision$/, () => '没有决策'],
  [
    /^holding the current replicas \(the fallback waits for the hold to end\)$/,
    () => '保持当前副本数（保持期结束后才用降级默认值）'
  ],
  [/^using fallback replicas$/, () => '使用降级默认副本数'],
  [/^freezing the current replicas$/, () => '保持当前副本数不变'],
  [/^scale-down is never done without a fresh decision$/, () => '没有新决策时不缩容'],
  [/^degraded: the platform has been away past the hold$/, () => '降级：平台失联超过保持期'],
  [/^scale-down is never done on a remembered decision$/, () => '沿用缓存决策时不缩容'],
  [/^scale-down waits until the platform has answered again$/, () => '平台恢复应答前不缩容'],
  [/^limited to the platform's maximum of (\d+) replicas$/, m => `限制在平台最大副本数 ${m[1]}`],
  [/^raised to the platform's minimum of (\d+) replicas$/, m => `抬高到平台最小副本数 ${m[1]}`],
  [/^only (\d+) of (\d+) replicas are Ready: scale-down is held$/, m => `${m[2]} 个副本只有 ${m[1]} 个就绪：暂不缩容`],
  [
    /^degraded: (\S+) since the last scaling action, the fallback is applied once per (\S+)$/,
    m => `降级：距上次动作 ${m[1]}，降级默认值每 ${m[2]} 应用一次`
  ],
  [
    /^the platform is back \(answer (\d+) of (\d+), (\S+) of (\S+)\): scale-down waits$/,
    m => `平台已恢复（第 ${m[1]}/${m[2]} 次应答，${m[3]}/${m[4]}）：暂不缩容`
  ],
  [/^platform answered (\d+)(?:: (.*))?$/, m => `平台返回 ${m[1]}${m[2] ? `：${translateReason(m[2])}` : ''}`],
  [/^platform has no decision: (.*)$/, m => `平台没有决策：${translateReason(m[1])}`],
  // ---- the formulas of the analysis (see package overprovision); the prefixes come last, after every whole sentence
  [
    /^(P\d+): use (.*) \/ target (\d+)% = need (.*); Requests (.*), Limits (.*)$/,
    m => `${m[1]}：使用量 ${m[2]} ÷ 目标占比 ${m[3]}% = 需要 ${m[4]}；Requests ${m[5]}，Limits ${m[6]}`
  ],
  [
    /^limit = max\(recommended, P99 (.*) x ([\d.]+)\) = (.*)$/,
    m => `Limits = max(推荐值, P99 ${m[1]} × ${m[2]}) = ${m[3]}`
  ],
  [
    /^OOM: not below max\(working set (.*) x ([\d.]+), request (.*)\)$/,
    m => `OOM：不低于 max(工作集 ${m[1]} × ${m[2]}, Requests ${m[3]})`
  ],
  [
    /^throttled ([\d.]+)% of the time \(limit (\d+)%\): not below the request$/,
    m => `CPU 限流时间占 ${m[1]}%（上限 ${m[2]}%）：不低于当前 Requests`
  ],
  [/^(cpu|memory) replicas = (.*)$/, m => `${METRIC[m[1]]}副本数 = ${translateReason(m[2])}`],
  [
    /^(max\(.*\)), limit guard: P99 (.*) \/ \(limit (.*) x (\d+)%\) = ([\d.]+)$/,
    m => `${m[1]}，Limits 保护：P99 ${m[2]} ÷（Limits ${m[3]} × ${m[4]}%）= ${m[5]}`
  ],
  [/^MAX: (.*)$/, m => `MAX：${translateReason(m[1])}`],
  [/^(cpu|memory): (.*)$/, m => `${METRIC[m[1]]}：${translateReason(m[2])}`]
];

// what stood in a message is itself translated when it is a message (a wrapped error); a short one ("%s: %w") is left to the rules above
const fromTemplates = templateTranslator(MESSAGE_TEMPLATES, captured => translateReason(captured));

function translateWhole(text: string): string | null {
  for (const [pattern, translate] of RULES) {
    const match = text.match(pattern);
    if (match) return translate(match);
  }
  return fromTemplates(text);
}

// Older Operator records embed Kubernetes quantities in free text. Only
// interpret values attached to explicit resource fields, never IDs or counts.
function podQuantity(resource: string, raw: string, chinese: boolean) {
  const cpu = resource.toLowerCase() === 'cpu';
  if (cpu) {
    if (!/^\d+(?:\.\d+)?m?$/.test(raw)) return raw;
    return formatCpuMilli(raw.endsWith('m') ? Number(raw.slice(0, -1)) : Number(raw) * 1000, chinese ? '核' : 'cores');
  }
  const match = raw.match(/^(\d+(?:\.\d+)?)\s*(Ki|Mi|Gi|Ti|bytes|B)?$/);
  if (!match) return raw;
  const factors: Record<string, number> = { Ki: 1024, Mi: 1024 ** 2, Gi: 1024 ** 3, Ti: 1024 ** 4 };
  return formatMemoryBytes(Number(match[1]) * (factors[match[2]] ?? 1));
}

export function formatPodResources(text: string, chinese = false) {
  if (!/\b(?:memory|cpu) (?:request|limit)/i.test(text)) return text;
  const name = (kind: string) => (kind.toLowerCase() === 'cpu' ? 'CPU' : chinese ? '内存' : 'Memory');
  const blocked = text.replace(
    /\bthe (memory|cpu) request ([\d.]+(?:[a-z]+| [KMGT]iB)?) is above the limit ([\d.]+(?:[a-z]+| [KMGT]iB)?), left as it is/gi,
    (_, kind, req, lim) => {
      const r = podQuantity(kind, req, chinese);
      const l = podQuantity(kind, lim, chinese);
      return chinese
        ? name(kind) + ' Requests ' + r + ' 超过 Limits ' + l + '，保留原配置'
        : name(kind) + ' Requests ' + r + ' exceed Limits ' + l + ', unchanged';
    }
  );
  return blocked.replace(
    /\b(memory|cpu) (requests?|limits?) ([\d.]+(?:[a-z]+| (?:[KMGT]iB|bytes|B))?)(?=$|[,;；，)）])/gi,
    (_, kind, field, value) =>
      name(kind) + (field.toLowerCase().startsWith('r') ? ' Requests ' : ' Limits ') + podQuantity(kind, value, chinese)
  );
}

export function translateReason(text: string | null | undefined): string {
  const said = formatPodResources(translateSentence(text), true);
  // the formulas write their CPU figures in "cores"; a sentence that was not translated stays exactly as it is
  return said === (text ?? '').trim() ? said : said.replace(/(\d) cores\b/g, '$1 核');
}

function translateSentence(text: string | null | undefined): string {
  if (!text) return '';
  const trimmed = text.trim();
  const whole = translateWhole(trimmed);
  if (whole !== null) return whole;
  // a reason is often several sentences joined by "; ": translate the ones that are known and keep the rest as they are
  const parts = trimmed.split('; ');
  if (parts.length > 1) {
    const translated = parts.map(translateWhole);
    if (translated.some(item => item !== null)) return parts.map((part, i) => translated[i] ?? part).join('；');
  }
  return trimmed;
}
