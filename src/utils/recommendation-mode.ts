import { roundedBytes, roundedCores } from './format.ts';

/** The bases in the order the platform shows them. */
export const CALIBERS: Api.RecommendationMode.Caliber[] = ['P90', 'P95', 'P99', 'MAX'];

/** What the curves of the recommendation mode are read against: a resource of the metric, the replica count, or neither. */
export type RuleTarget = 'cpu' | 'memory' | 'replicas' | 'other';

export function ruleTarget(kind: string): RuleTarget {
  if (kind === 'cpu' || kind === 'k8s_cpu_requests') return 'cpu';
  if (kind === 'memory' || kind === 'k8s_mem_requests' || kind === 'oom_working_set') return 'memory';
  return kind === 'replicas' ? 'replicas' : 'other';
}

export interface RuleCurve {
  /** Divisors retained from the same cycles as data, for inspection of held totals. */
  counts?: number[];
  name: string;
  /** a basis of the recommendation, or what the workload was set to when each cycle ran */
  caliber: Api.RecommendationMode.Caliber | 'running';
  /** the amount of the metric, or a replica count */
  figure: 'amount' | 'replicas';
  /** [time in ms, value] of the cycles that have the figure, oldest first */
  data: Array<[number, number]>;
  /** 0 = the axis of the metric, 1 = the replica axis */
  axis: 0 | 1;
  /** drawn only once the user switches it on */
  optIn?: boolean;
  config?: 'requests' | 'limits';
  bucketSeconds?: number;
}

/**
 * The curves of the recommendation mode on the history chart of a metric: what every cycle gave at P90, P95, P99 and MAX,
 * and what ran then, in the terms of the metric. A CPU or memory metric of all replicas together is read against the
 * Requests of a Pod times the replicas that ran; one of a single Pod against the Requests. The recommended replicas are
 * the other way to the same end, worked out with the Requests as they ran, so the two are never multiplied. CPU is in cores
 * and memory in bytes, as the chart draws them. The replica counts are curves of their own: on the axis of a replica
 * metric, else on the replica axis, alongside a CPU or memory metric. A line with no value
 * at all is left out.
 */
export function ruleCurves(
  history: Api.RecommendationMode.History,
  kind: string,
  perTotal: boolean,
  label: (caliber: RuleCurve['caliber'], figure: 'amount' | 'replicas') => string,
  actualReplicas?: Api.Forecast.LiveSeries | null
): RuleCurve[] {
  const target = ruleTarget(kind);
  const running = new Map((history.current || []).map(point => [point.at, point.replicas]));
  const replicasAt = replicaLookup(actualReplicas);
  const countAt = (at: number) => running.get(at) ?? replicasAt(at * 1000);
  const amount = (point: Api.RecommendationMode.HistoryPoint) => {
    const own = target === 'cpu' ? point.cpu_milli : point.memory_bytes;
    if (own === null || own === undefined) return null;
    const value = target === 'cpu' ? own / 1000 : own;
    if (!perTotal) return value;
    const replicas = countAt(point.at);
    return replicas ? value * replicas : null;
  };
  const lines: Array<[RuleCurve['caliber'], Api.RecommendationMode.HistoryPoint[]]> = [
    ...CALIBERS.map(
      caliber =>
        [caliber, history.series[caliber] || []] as [RuleCurve['caliber'], Api.RecommendationMode.HistoryPoint[]]
    ),
    ['running', history.current || []]
  ];
  const curves: RuleCurve[] = [];
  const add = (
    caliber: RuleCurve['caliber'],
    figure: 'amount' | 'replicas',
    all: Array<[number, number | null]>,
    axis: 0 | 1,
    optIn: boolean
  ) => {
    // a cycle without the figure is no point: the one before stands until the next (see heldLine in series-gaps)
    const data = all.filter((point): point is [number, number] => point[1] !== null);
    if (data.length) {
      const counts =
        perTotal && figure === 'amount' && caliber !== 'running'
          ? data.map(([ms]) => countAt(ms / 1000) ?? 0)
          : undefined;
      curves.push({ name: label(caliber, figure), caliber, figure, data, axis, optIn, counts });
    }
  };
  if (target === 'cpu' || target === 'memory') {
    for (const [caliber, points] of lines) {
      add(
        caliber,
        'amount',
        points.map(point => [point.at * 1000, amount(point)]),
        0,
        false
      );
    }
  }
  for (const [caliber, points] of lines) {
    // the replicas that ran are drawn by the chart itself, read from Prometheus
    if (caliber === 'running') continue;
    add(
      caliber,
      'replicas',
      points.map(point => [point.at * 1000, point.replicas]),
      target === 'replicas' ? 0 : 1,
      false
    );
  }
  return curves;
}

export type StatResource = 'cpu' | 'memory' | 'jvm' | 'gpu';
export type Statistic = 'p90' | 'p95' | 'p99' | 'max';

const STAT_FIELDS: Record<StatResource, string> = { cpu: 'cpu', memory: 'memory', jvm: 'jvm_heap', gpu: 'gpu' };

/** The statistics of the use an evaluation keeps, one column each: key of the column, resource and statistic. */
export function statColumns() {
  return (['cpu', 'memory', 'jvm', 'gpu'] as const).flatMap(resource =>
    (['p90', 'p95', 'p99', 'max'] as const).map(stat => ({ key: `stat_${resource}_${stat}`, resource, stat }))
  );
}

/**
 * The columns of an evaluation after what names it, in the order they are read: what was recommended for a resource, then
 * what its use was, then the share of the recommendation it took.
 */
export const EVALUATION_STATS = [
  'recommended_cpu',
  'stat_cpu_p90',
  'stat_cpu_p95',
  'stat_cpu_p99',
  'stat_cpu_max',
  'stat_cpu_used',
  'recommended_memory',
  'stat_memory_limit',
  'stat_memory_p90',
  'stat_memory_p95',
  'stat_memory_p99',
  'stat_memory_max',
  'stat_memory_used',
  'stat_replicas',
  'stat_replicas_actual',
  ...statColumns()
    .filter(column => column.resource === 'jvm' || column.resource === 'gpu')
    .map(column => column.key)
];

/**
 * One statistic of the use of one Pod in its unit: CPU in cores, memory and the JVM heap in bytes, GPUs in cards. '-' when
 * the resource was not measured.
 */
export function statText(row: Api.RecommendationMode.Evaluation, resource: StatResource, stat: Statistic) {
  const figure = (of: Statistic) => row[`${STAT_FIELDS[resource]}_${of}` as keyof typeof row] as number;
  const measured = resource === 'jvm' ? row.jvm_measured : resource === 'gpu' ? row.gpu_measured : figure('max') > 0;
  if (!measured) return '-';
  const value = figure(stat);
  // measured figures: rounded for reading
  if (resource === 'cpu') return roundedCores(value);
  if (resource === 'gpu') return String(Number(value.toFixed(2)));
  return roundedBytes(value);
}

/** Only observations belong in the selector. Older modules also have spec
 * queries stored as extra CPU/memory sources under a descriptive key. */
export function trendSources(sources: Api.Forecast.Source[]) {
  const rank = (s: Api.Forecast.Source) => (s.kind === 'cpu' ? 0 : s.kind === 'memory' ? 1 : 2);
  return sources
    .filter(
      s =>
        s.enabled &&
        s.mapping_id > 0 &&
        !/^k8s_(cpu|mem)_(requests|limits)$/.test(s.kind) &&
        !/(?:cpu|mem(?:ory)?|resources?)[ ._-]*(?:requests?|limits?)|(?:requests?|limits?)[ ._-]*(?:cpu|mem(?:ory)?)|资源请求|资源上限/i.test(
          s.key + ' ' + s.name
        )
    )
    .sort((a, b) => rank(a) - rank(b) || a.priority - b.priority);
}

// A total requires a measured replica count, never a target or a future sample.
function replicaLookup(series?: Api.Forecast.LiveSeries | null) {
  const candles = series?.candles ?? [];
  const maxAge = 2 * Math.max(series?.bucket_seconds || 0, series?.step_seconds || 0) * 1000;
  return (at: number) => {
    let lo = 0,
      hi = candles.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (Date.parse(candles[mid].time) <= at) lo = mid + 1;
      else hi = mid;
    }
    const sample = candles[lo - 1];
    return sample && at - Date.parse(sample.time) <= maxAge && sample.close > 0 ? sample.close : null;
  };
}

export function configCurves(c: Api.Forecast.Compare): RuleCurve[] {
  const replicasAt = replicaLookup(c.actual_replicas);
  const curves: RuleCurve[] = [];
  for (const config of ['requests', 'limits'] as const) {
    const line = c[config];
    if (!line?.series?.candles?.length || !c.per) continue;
    const data: Array<[number, number]> = [];
    for (const candle of line.series.candles) {
      const at = Date.parse(candle.time);
      if (!Number.isFinite(at) || !Number.isFinite(candle.close) || candle.close <= 0) continue;
      let value = candle.close;
      if (line.per !== c.per) {
        const count = replicasAt(at);
        if (!count) continue;
        value = c.per === 'total' ? value * count : value / count;
      }
      data.push([at, value]);
    }
    if (data.length)
      curves.push({
        config,
        name: config === 'requests' ? 'Requests' : 'Limits',
        caliber: 'running',
        figure: 'amount',
        axis: 0,
        data,
        bucketSeconds: line.series.bucket_seconds
      });
  }
  return curves;
}

export function recommendationFactors(curve: RuleCurve | undefined, at: number, value: number) {
  if (!curve?.counts) return null;
  let lo = 0,
    hi = curve.data.length;
  while (lo < hi) {
    const mid = Math.floor((hi + lo) / 2);
    if (curve.data[mid][0] <= at) lo = mid + 1;
    else hi = mid;
  }
  const i = lo - 1;
  const n = curve.counts[i];
  if (!n || curve.data[i]?.[1] !== value) return null;
  return { pod: value / n, replicas: n };
}
