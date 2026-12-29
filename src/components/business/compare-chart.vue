<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { useEventListener, useResizeObserver } from '@vueuse/core';
import { recommendationHits } from '@/utils/recommendation-hit';
import { NButton, NCheckbox, NEmpty, NPopover } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import { recommendationFactors } from '@/utils/recommendation-mode';
import IconTooltip from '@/components/common/icon-tooltip.vue';
import { type ECOption, useEcharts } from '@/hooks/common/echarts';
import { axisTimeLabelFor, formatDateTime } from '@/utils/date';
import { valueAxisFor } from '@/utils/chart-axis';
import { formatDecimal, formatMetric } from '@/utils/format';
import type { RuleCurve } from '@/utils/recommendation-mode';
import { breakAfter, brokenLine, heldLine, holes, standsFor } from '@/utils/series-gaps';
import { LINE_COLORS, type LineKind, dashArray, lookOf, sampleOf } from '@/utils/chart-lines';
import { useThemeStore } from '@/store/modules/theme';

defineOptions({ name: 'CompareChart' });

export type LineType = 'line' | 'step';

interface Props {
  /** actual values of the metric by time bucket, read from Prometheus */
  actual: Api.Forecast.LiveSeries | null;
  /** actual replica count of the same workload, when the module has a replica source */
  actualReplicas?: Api.Forecast.LiveSeries | null;
  /** the forecasts of every algorithm, with the replicas each needs */
  algorithms: Array<{ algorithm_id: string; points: Api.Forecast.ComparePoint[] }>;
  unit: string;
  height?: number;
  /** how the values are drawn: a line or a step line */
  lineType?: LineType;
  /**
   * What the legend says about each algorithm: a text with its name, latest value and error, and for one that made no
   * forecast (`idle`) the reason as a tip. The legend is the one place an algorithm is shown or hidden.
   */
  legend?: Record<string, { text: string; tip?: string; idle?: boolean }>;
  /** the step of the chart in seconds: a stretch longer than a few of them without values is drawn as a break */
  bucketSeconds?: number;
  /** the data is being read again */
  loading?: boolean;
  /** why there is nothing to draw, when it is known (the actual values could not be read, or Prometheus returned none) */
  emptyReason?: string;
  /** the plot takes the height the parent gives it, instead of `height` */
  fill?: boolean;
  /** why the actual replica curve is not drawn, when it is known; shown as a note in the toolbar */
  replicasNote?: string;
  /** how the predicted replica count of a point is derived */
  replicasHow?: string;
  /** the curves of the recommendation mode: what each cycle gave at every basis, and what ran then */
  rules?: RuleCurve[];
  /** the metric that is drawn, as the legend names it: `short` goes into the name of every line of the metric */
  metric?: { short: string; name: string } | null;
  /** what the actual values are: of all the replicas together or of one Pod */
  per?: string;
  /** the time range that was asked for, in ms: the axis spans it, and a stretch of it without actual values shows as one */
  range?: [number, number] | null;
}

/** The point a click landed on: the line it belongs to, its time and value, and for a forecast when it was made. */
export interface PickedPoint {
  series: string;
  /** the actual values, or the forecast of an algorithm */
  kind: 'actual' | 'forecast';
  time: number;
  value: number;
  predictedAt?: string;
  replicas?: number | null;
}

const props = withDefaults(defineProps<Props>(), {
  actualReplicas: null,
  height: 420,
  lineType: 'line',
  legend: () => ({}),
  bucketSeconds: 60,
  loading: false,
  emptyReason: '',
  fill: false,
  replicasNote: '',
  replicasHow: '',
  rules: () => [],
  metric: null,
  per: '',
  range: null
});
/**
 * The curves the user switched off. null means no choice was made: the first few forecasts are drawn. The page keeps the choice and gives
 * it back at the next visit, so it is not made again.
 */
const chosenHidden = defineModel<string[] | null>('hidden', { default: null });
const emit = defineEmits<{ refresh: []; pick: [point: PickedPoint] }>();
const { t } = useI18n();
const theme = useThemeStore();

/** the plot starts below a toolbar of a fixed height, so choosing lines never moves it */
const PLOT_TOP = 16;
/** how many forecast lines are drawn before the user picks more in the legend */
const MAX_DEFAULT_LINES = 6;

/** a click counts for the nearest point within this many pixels */
const PICK_RADIUS = 28;

const hasData = computed(
  () =>
    Boolean(props.actual?.candles.length || props.actualReplicas?.candles.length) ||
    props.algorithms.some(a => a.points.length) ||
    props.rules.length > 0
);
const time = (iso: string) => new Date(iso).getTime();
const stamp = (ms: number) => formatDateTime(ms);
const colors = computed(() => LINE_COLORS[theme.darkMode ? 'dark' : 'light']);

// ---- what is drawn, worked out from the data: the lines with their breaks, and the stretches without actual values

/** the end of what can have been measured: the end of the range, or now when the range reaches ahead */
const measuredUntil = () => Math.min(props.range?.[1] ?? Date.now(), Date.now());
const actualTimes = computed(() => (props.actual?.candles ?? []).map(candle => time(candle.time)));
/** where the plot starts: the range asked for, or the first step of the actual values that reaches into it */
const plotStart = () => Math.min(props.range?.[0] ?? Infinity, actualTimes.value[0] ?? Infinity);
const actualBreak = computed(() => breakAfter(actualTimes.value, props.bucketSeconds));
const actualHoles = computed(() => {
  const times = actualTimes.value;
  if (!times.length) return [];
  return holes(times, plotStart(), props.range ? measuredUntil() : times[0], actualBreak.value);
});
/** the figures of the recommendation mode as step lines over the range; one that stands nowhere in it is left out */
const heldRules = computed(() =>
  props.rules.flatMap(rule => {
    const times = rule.data.map(point => point[0]);
    if (rule.config) {
      const points = brokenLine(
        rule.data,
        p => p[0],
        breakAfter(times, rule.bucketSeconds || props.bucketSeconds),
        ([at, value]) => ({ at, value: value as number | null, made: true }),
        at => ({ at, value: null, made: false })
      ) as ReturnType<typeof heldLine>;
      return [{ rule, points }];
    }
    const points = heldLine(rule.data, {
      from: props.range ? plotStart() : times[0],
      until: props.range ? measuredUntil() : times[times.length - 1],
      standsMs: standsFor(times)
    });
    return points.length ? [{ rule, points }] : [];
  })
);

/** the first and the last time of the plot: the range asked for, and what is drawn ahead of now */
function axisRange(): [number, number] | null {
  let lo = props.range?.[0] ?? Infinity;
  let hi = props.range ? measuredUntil() : -Infinity;
  const see = (ms: number | undefined) => {
    if (ms !== undefined && Number.isFinite(ms)) {
      lo = Math.min(lo, ms);
      hi = Math.max(hi, ms);
    }
  };
  see(actualTimes.value[0]);
  see(actualTimes.value[actualTimes.value.length - 1]);
  for (const alg of props.algorithms) {
    if (!alg.points.length) continue;
    see(time(alg.points[0].time));
    see(time(alg.points[alg.points.length - 1].time));
  }
  for (const { points } of heldRules.value) {
    see(points[0].at);
    see(points[points.length - 1].at);
  }
  return hi > lo ? [lo, hi] : null;
}

/** the share of the whole range the zoom shows now (1 = all): the labels of the time axis follow what is shown */
let zoomShare = 1;
/** how long a stretch the time axis shows: the range of the plot, narrowed by the zoom */
function visibleSpanMs() {
  const range = axisRange();
  return range ? (range[1] - range[0]) * zoomShare : 0;
}

const { domRef, chart, updateOptions } = useEcharts(
  () =>
    ({
      animation: false,
      tooltip: { trigger: 'axis', axisPointer: { type: 'line' } },
      legend: { show: false },
      // no toolbox: the wheel and drag zoom the plot, and the slider below is a thin strip
      // the right axis (replicas) takes room only when there is one: the plot uses the whole width of the card
      grid: [{ left: 56, right: props.actualReplicas?.candles.length ? 56 : 24, top: PLOT_TOP, bottom: 44 }],
      xAxis: {
        type: 'time',
        axisLabel: { formatter: (value: number | string) => axisTimeLabelFor(value, visibleSpanMs()) }
      },
      yAxis: [
        { type: 'value', scale: true },
        { type: 'value', scale: true, minInterval: 1, splitLine: { show: false } }
      ],
      // zooming drops no point, so a line reaches the edges of what is shown instead of ending at the last point inside
      dataZoom: [
        { type: 'inside', filterMode: 'none' },
        {
          type: 'slider',
          filterMode: 'none',
          height: 14,
          bottom: 6,
          showDetail: false,
          brushSelect: false,
          borderColor: 'transparent'
        }
      ],
      series: []
    }) as ECOption,
  { onRender: () => {}, onUpdated: () => {} }
);

/**
 * The order of the series as drawn, and the choice made in the list of curves: the names of the lines switched off, and for
 * a line that waits to be switched on, its name with a "+" once it is.
 */
const seriesOrder = ref('');
const hidden = ref<string[]>([]);
const waits = (name: string) => props.rules.some(rule => rule.optIn && rule.name === name);
const isHidden = (name: string) => (waits(name) ? !hidden.value.includes(`+${name}`) : hidden.value.includes(name));

/** every line of the chart: its key, the name a person reads, its kind (which says how it is drawn), its colour and what it is */
interface Entry {
  compactLabel?: string;
  name: string;
  label: string;
  kind: LineKind;
  color: string;
  meaning: string;
  last?: string;
  tip?: string;
  idle?: boolean;
  /** the base (P90, P95, P99, MAX) a recommended line is made of: it decides how the line is drawn */
  caliber?: string;
}
const say = (key: string, named?: Record<string, unknown>) => t(`page.forecast.compare.${key}`, named ?? {});
const names = computed(() => ({
  actual: say('actual'),
  replicas: say('actualReplicas'),
  gap: say('legendGap')
}));
function ruleEntry(rule: RuleCurve): Entry {
  const total = props.per === 'total';
  const running = rule.caliber === 'running';
  const amount = rule.figure === 'amount';
  let meaning: string;
  if (rule.config) meaning = say('mean_config');
  else if (running) meaning = say(total ? 'mean_runningTotal' : 'mean_running');
  else if (!amount) meaning = say('mean_ruleReplicas', { caliber: rule.caliber });
  else {
    const basis = rule.caliber === 'MAX' ? say('mean_basisMax') : say('mean_basis', { caliber: rule.caliber });
    meaning = say(total ? 'mean_ruleTotal' : 'mean_rule', { basis });
  }
  return {
    name: rule.name,
    compactLabel: running
      ? rule.name
      : rule.caliber +
        ' ' +
        (amount ? (props.metric?.short ?? say('rule_amount', { caliber: '' })) : say('compactReplicas')),
    label: amount ? `${props.metric?.short ?? ''} ${rule.name}`.trim() : rule.name,
    kind: running ? 'configured' : 'recommended',
    color: rule.config === 'limits' ? '#b45309' : colors.value.caliber[rule.caliber],
    meaning,
    caliber: rule.caliber
  };
}
const entries = computed<Entry[]>(() => {
  const metric = props.metric?.short ?? '';
  const out: Entry[] = [];
  if (props.actual?.candles.length) {
    const key = props.per === 'total' ? 'mean_actualTotal' : 'mean_actual';
    out.push({
      last: formatMetric(props.actual.candles[props.actual.candles.length - 1].mean, props.unit),
      name: names.value.actual,
      label: say('label_actual', { metric }).trim(),
      kind: 'actual',
      color: colors.value.actual,
      meaning: say(key, { seconds: props.actual.bucket_seconds })
    });
  }
  if (props.actualReplicas?.candles.length) {
    out.push({
      last: formatDecimal(props.actualReplicas.candles[props.actualReplicas.candles.length - 1].close, 0),
      name: names.value.replicas,
      label: names.value.replicas,
      kind: 'replicas',
      color: colors.value.replicas,
      meaning: say('mean_replicas')
    });
  }
  for (const { rule } of heldRules.value) {
    const entry = ruleEntry(rule);
    const last = rule.data[rule.data.length - 1]?.[1];
    if (last != null) entry.last = rule.figure === 'replicas' ? formatDecimal(last, 0) : formatMetric(last, props.unit);
    out.push(entry);
  }
  props.algorithms.forEach((alg, index) => {
    out.push({
      name: alg.algorithm_id,
      label: say('label_forecast', { algorithm: alg.algorithm_id, metric }).trim(),
      kind: 'forecast',
      color: colors.value.forecast[index % colors.value.forecast.length],
      meaning: say('mean_forecast', { algorithm: alg.algorithm_id }),
      tip: props.legend[alg.algorithm_id]?.text
    });
  });
  for (const [id, info] of Object.entries(props.legend)) {
    if (info.idle && !out.some(item => item.name === id)) {
      const color = colors.value.idle;
      out.push({ name: id, label: id, kind: 'forecast', color, meaning: '', tip: info.tip, idle: true });
    }
  }
  return out;
});
const entryOf = (name: string) => entries.value.find(item => item.name === name);
const shownCount = computed(() => entries.value.filter(item => !item.idle && !isHidden(item.name)).length);
const drawable = computed(() => entries.value.filter(item => !item.idle).length);

/** the legend: the lines that can be drawn, by kind */
const KIND_ORDER: LineKind[] = ['actual', 'replicas', 'recommended', 'configured', 'forecast'];
const legendGroups = computed(() =>
  KIND_ORDER.map(kind => ({ kind, items: entries.value.filter(item => item.kind === kind && !item.idle) })).filter(
    group => group.items.length
  )
);
/** a hole of the actual values longer than this many minutes breaks their line */
const breakMinutes = computed(() => Math.round(actualBreak.value / 60000));

/** keeps the choice and draws it */
function choose(next: string[]) {
  hidden.value = next;
  chosenHidden.value = next;
  draw();
}
function toggle(name: string, on: boolean) {
  const mark = waits(name) ? `+${name}` : name;
  const kept = hidden.value.filter(item => item !== mark);
  // a waiting line is listed while it is on, any other while it is off
  choose(on === waits(name) ? [...kept, mark] : kept);
}
function showAll() {
  choose(props.rules.filter(rule => rule.optIn).map(rule => `+${rule.name}`));
}
function showOnly(count: number) {
  const list = entries.value.filter(item => !item.idle).map(item => item.name);
  choose(list.slice(count).filter(name => !waits(name)));
}

/** what is drawn, kept for the click: the nearest point of any visible line is the one picked */
let picks: Array<{ name: string; kind: LineKind; axis: number; data: unknown[] }> = [];

/** the value pair of a drawn point, which is a pair or an object holding one */
function pairOf(point: unknown): unknown[] | undefined {
  const value = Array.isArray(point) ? point : (point as { value?: unknown[] })?.value;
  return Array.isArray(value) ? value : undefined;
}

/** the numbers on the unit axis; a break has none (it is not a zero) */
function axisValues() {
  return picks
    .filter(line => line.axis === 0)
    .flatMap(line => line.data.map(point => pairOf(point)?.[1]))
    .filter(value => value !== null && value !== undefined)
    .map(Number);
}

/**
 * The unit axis. Where it has ticks of its own distance (a size in bytes), it starts and ends on one, so every tick reads as a round number; the settings of
 * the metric drawn before are cleared, since the chart keeps what it is not told anew.
 */
function unitAxis() {
  const values = axisValues();
  const axis = valueAxisFor(props.unit, values);
  // Keep a measured zero visible above the horizontal axis, including OOM counters.
  if (values.length && values.every(v => v === 0)) return { ...axis, min: -1, max: 1, interval: 1 };
  const step = axis.interval;
  const bounds =
    step && values.length
      ? { min: Math.floor(Math.min(...values) / step) * step, max: Math.ceil(Math.max(...values) / step) * step }
      : { min: undefined, max: undefined };
  return { ...axis, interval: step, ...bounds };
}

/** a line of few points marks each of them */
const FEW_POINTS = 12;
/** the mark of one point */
const markOf = (shown: boolean) => (shown ? { symbol: 'circle' } : {});

/** adds one line: how it is drawn follows its kind, so a measured value is never taken for a worked out one */
function addLine(series: Record<string, unknown>[], entry: Entry, data: unknown[], extra: Record<string, unknown>) {
  const { width, type, opacity } = lookOf(entry.kind, entry.caliber);
  picks.push({ name: entry.name, kind: entry.kind, axis: Number(extra.yAxisIndex ?? 0), data });
  series.push({
    name: entry.name,
    type: 'line',
    // no marks along a line, except where a point stands alone or the line has few of them (each says so itself)
    showSymbol: true,
    symbol: 'none',
    symbolSize: 4,
    lineStyle: { width, type, color: entry.color, opacity },
    itemStyle: { color: entry.color, opacity },
    // pointing at one line brings it forward and dims the others
    emphasis: { focus: 'series', blurScope: 'coordinateSystem', lineStyle: { width: width + 0.8 } },
    blur: { lineStyle: { opacity: 0.25 }, itemStyle: { opacity: 0.25 } },
    data,
    ...extra
  });
}

/** a line through measured or forecast points: drawn across a short hole, broken over a long one */
function through<T extends { time: string }>(
  points: T[],
  valueOf: (point: T) => number,
  more: (point: T) => Record<string, unknown> = () => ({})
) {
  const times = points.map(point => time(point.time));
  return brokenLine(
    points,
    point => time(point.time),
    breakAfter(times, props.bucketSeconds),
    (point, alone) => ({
      value: [time(point.time), valueOf(point)],
      ...markOf(alone || points.length <= FEW_POINTS),
      ...more(point)
    }),
    at => ({ value: [at, null] })
  );
}

/**
 * The shading of the plot: the stretches without actual values, which say where nothing was measured (no line is drawn across them), and everything right of
 * "now", which has not happened yet. ECharts draws an area only with a line that has values, so it goes with the first one drawn.
 */
function shade(series: Record<string, unknown>[]) {
  const target = series.find(item => item.yAxisIndex === undefined) ?? series[0];
  if (!target) return;
  const now = Date.now();
  const end = Math.max(0, ...picks.flatMap(item => item.data.map(point => Number(pairOf(point)?.[0] ?? 0))));
  const stretches = isHidden(names.value.gap) ? [] : actualHoles.value;
  const areas: unknown[] = stretches.map(([from, to]) => [
    { xAxis: from, itemStyle: { color: 'rgba(100, 116, 139, 0.18)' } },
    { xAxis: to }
  ]);
  if (end > now) {
    const label = { show: true, position: 'insideTopRight', color: '#6b7a90', formatter: say('futureZone') };
    areas.push([{ xAxis: now, itemStyle: { color: 'rgba(110, 160, 255, 0.08)' }, label }, { xAxis: end }]);
    target.markLine = {
      silent: true,
      symbol: 'none',
      lineStyle: { type: 'solid', color: '#6b7a90', width: 1 },
      label: { formatter: say('now'), position: 'insideStartTop' },
      data: [{ xAxis: now }]
    };
  }
  if (areas.length) target.markArea = { silent: true, label: { show: false }, data: areas };
}

/** the lines that are switched on, in the order they are drawn: the actual values lie under everything read against them */
function visibleLines() {
  const series: Record<string, unknown>[] = [];
  picks = [];
  const stepped = props.lineType === 'step' ? 'end' : false;
  const smooth = { step: stepped, smooth: !stepped, smoothMonotone: 'x' };
  const shown = (name: string) => (isHidden(name) ? undefined : entryOf(name));

  const actual = shown(names.value.actual);
  if (actual && props.actual) {
    const data = through(props.actual.candles, candle => candle.mean);
    addLine(series, actual, data, { ...smooth, z: 9 });
  }
  const replicas = shown(names.value.replicas);
  if (replicas && props.actualReplicas) {
    const data = through(props.actualReplicas.candles, candle => candle.close);
    addLine(series, replicas, data, { step: 'end', yAxisIndex: 1, z: 2 });
  }
  // the figures of the recommendation mode: a step from one cycle to the next
  for (const { rule, points } of heldRules.value) {
    const entry = shown(rule.name);
    if (!entry) continue;
    const few = rule.data.length <= FEW_POINTS;
    const data = points.map(point => ({ value: [point.at, point.value], ...markOf(point.made && few) }));
    addLine(series, entry, data, {
      step: 'end',
      yAxisIndex: rule.axis,
      z: lookOf(entry.kind, entry.caliber).z
    });
  }
  // the forecasts are drawn in front, so a forecast is never hidden behind what happened
  for (const alg of props.algorithms) {
    const entry = shown(alg.algorithm_id);
    if (!entry) continue;
    const data = through(
      alg.points,
      point => point.value,
      point => ({ predictedAt: point.predicted_at, replicas: point.replicas })
    );
    addLine(series, entry, data, { ...smooth, z: 10 });
  }
  return series;
}

async function draw() {
  clearInspection();
  // A retained axis tooltip may still reference series removed by replaceMerge.
  if (chart.value && !chart.value.isDisposed()) chart.value.dispatchAction({ type: 'hideTip' });
  // A new set of lines starts with the first few forecasts drawn; the others are one click away in the legend. The
  // choice is made only when the set changes, so a line the user switched off stays off on refresh.
  const allNames = entries.value.map(item => item.name).join('|');
  if (allNames !== seriesOrder.value) {
    seriesOrder.value = allNames;
    // the choice the user made before (kept by the page) comes back; without one, the first few forecasts are drawn. A saved choice
    // of a line that is not there now is dropped, and a line that is new is drawn.
    const existing = new Set([...entries.value.map(item => item.name), names.value.gap]);
    hidden.value = chosenHidden.value
      ? chosenHidden.value.filter(name => existing.has(name.replace(/^\+/, '')))
      : props.algorithms.slice(MAX_DEFAULT_LINES).map(alg => alg.algorithm_id);
  }
  const series = visibleLines();
  shade(series);
  const replicaAxis = picks.some(line => line.axis === 1);
  const range = axisRange();
  await updateOptions(opts => ({
    ...opts,
    grid: [
      {
        left: 56,
        right: replicaAxis ? 56 : 24,
        top: PLOT_TOP + 22,
        bottom: 44
      }
    ],
    title: { show: false },
    legend: { show: false },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'line' },
      confine: true,
      className: 'compare-axis-tooltip',
      formatter: (params: any) => {
        const first = Array.isArray(params) ? params[0] : params;
        return nearestTooltip(Number(first?.axisValue ?? first?.value?.[0]));
      }
    },
    xAxis: {
      type: 'time',
      min: range?.[0],
      max: range?.[1],
      axisLabel: { formatter: (value: number | string) => axisTimeLabelFor(value, visibleSpanMs()) }
    },
    yAxis: [
      {
        type: 'value',
        scale: true,
        nameGap: 12,
        nameTextStyle: { align: 'left' },
        ...unitAxis()
      },
      {
        type: 'value',
        scale: true,
        minInterval: 1,
        name: say('replicas'),
        nameGap: 12,
        nameTextStyle: { align: 'right' },
        splitLine: { show: false },
        show: replicaAxis
      }
    ],
    series: series as never
  }));
}

/** the point of a line (ordered by time) nearest to `at`, when it lies within the tolerance; a break (no value) is no point */
function nearestPoint(data: unknown[], at: number, tolerance: number) {
  let lo = 0;
  let hi = data.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (Number(pairOf(data[mid])?.[0]) < at) lo = mid + 1;
    else hi = mid;
  }
  let best: { point: unknown; value: unknown[]; distance: number } | null = null;
  for (let i = Math.max(0, lo - 3); i <= Math.min(data.length - 1, lo + 2); i += 1) {
    const pair = pairOf(data[i]);
    if (!pair || pair[1] === null || pair[1] === undefined) continue;
    const distance = Math.abs(Number(pair[0]) - at);
    if (distance <= tolerance && (!best || distance < best.distance)) best = { point: data[i], value: pair, distance };
  }
  return best;
}

/** the figure of a step line in force at `at`: that of the last point at or before it, up to where the line ends or breaks */
function heldValue(data: unknown[], at: number) {
  let found: number | null = null;
  let last = -Infinity;
  for (const item of data) {
    const pair = pairOf(item);
    if (!pair) continue;
    last = Number(pair[0]);
    if (last > at) return found;
    found = pair[1] === null || pair[1] === undefined ? null : Number(pair[1]);
  }
  return at <= last ? found : null;
}

/** whether a moment lies in a stretch without actual values */
const inHole = (at: number) => actualHoles.value.some(([from, to]) => at > from && at < to);

/** the figure of one line at the moment the pointer is at, with the replicas a forecast needs; null when it has none there */
function figureAt(line: (typeof picks)[number], at: number): { value: number; replicas?: number | null } | null {
  if (line.kind === 'recommended' || line.kind === 'configured') {
    const value = heldValue(line.data, at);
    return value === null ? null : { value };
  }
  // inside a break the line has no figure, however near the next point is
  let before: unknown[] | undefined;
  for (const item of line.data) {
    const pair = pairOf(item);
    if (!pair || Number(pair[0]) > at) break;
    before = pair;
  }
  if (before && (before[1] === null || before[1] === undefined)) return null;
  const measured = line.kind === 'actual' || line.kind === 'replicas';
  if (measured && inHole(at)) return null;
  const first = Number(pairOf(line.data[0])?.[0]);
  const last = Number(pairOf(line.data[line.data.length - 1])?.[0]);
  const spacing = line.data.length > 1 ? (last - first) / (line.data.length - 1) : 0;
  const base = Math.max(props.bucketSeconds, 60) * 1000 * 2;
  const hit = nearestPoint(line.data, at, Math.max(base, spacing * 1.5));
  if (!hit) return null;
  return { value: Number(hit.value[1]), replicas: (hit.point as { replicas?: number | null }).replicas };
}

/**
 * The tooltip of the chart: for every drawn line the figure it has at the moment of the pointer, under its name and its line style. ECharts lists only the series
 * that have a point right at the pointer, so with lines on different time grids (the actual values every minute, a forecast every few) most of them dropped out;
 * here a line is listed whenever it has a figure there.
 */
function breakDown(name: string, at: number, value: number) {
  if (!props.unit) return '';
  const factors = recommendationFactors(
    props.rules.find(r => r.name === name),
    at,
    value
  );
  return factors
    ? ' (' + say('ruleFactors', { pod: formatMetric(factors.pod, props.unit), n: factors.replicas }) + ')'
    : '';
}
function nearestTooltip(at: number) {
  const rows = [`<b>${stamp(at)}</b>`];
  for (const line of picks) {
    const entry = entryOf(line.name);
    const figure = entry && figureAt(line, at);
    if (!entry || !figure) continue;
    const sample = `<svg width="22" height="8" style="display:inline-block;margin-right:6px;vertical-align:middle"><line x1="0" y1="4" x2="22" y2="4" stroke="${entry.color}" stroke-opacity="${sampleOf(entry.kind, entry.caliber).opacity}" stroke-width="${sampleOf(entry.kind, entry.caliber).width}" stroke-dasharray="${dashArray(entry.kind, entry.caliber)}"/></svg>`;
    const count = line.axis === 1 || !props.unit;
    const text = count ? formatDecimal(figure.value, 0) : formatMetric(figure.value, props.unit);
    const needs =
      line.kind === 'forecast' && figure.replicas !== null && figure.replicas !== undefined
        ? ` · ${say('predictedReplicas')} ${figure.replicas}`
        : '';
    rows.push(`${sample}${entry.label}: ${text}${needs}${breakDown(line.name, at, figure.value)}`);
  }
  if (inHole(at)) rows.push(`<span style="opacity:.7">${say('gapHere')}</span>`);
  return rows.join('<br/>');
}

/** A click picks the nearest point of the visible lines within a few pixels and tells the page which it was. */
function pickAt(x: number, y: number) {
  const c = chart.value;
  if (!c) return;
  let best: { dist: number; point: PickedPoint } | null = null;
  for (const line of picks) {
    // a click asks for what a moment of the actual values and the forecasts holds; every other line is read in the tooltip
    if (line.kind !== 'actual' && line.kind !== 'forecast') continue;
    const kind = line.kind;
    for (const item of line.data) {
      const value = pairOf(item);
      if (!value || value[1] === null || value[1] === undefined) continue;
      const px = c.convertToPixel({ xAxisIndex: 0, yAxisIndex: line.axis }, [Number(value[0]), Number(value[1])]);
      if (!px) continue;
      const dist = Math.hypot(px[0] - x, px[1] - y);
      if (dist <= PICK_RADIUS && (!best || dist < best.dist)) {
        const extra = (Array.isArray(item) ? {} : item) as { predictedAt?: string; replicas?: number | null };
        best = {
          dist,
          point: {
            series: line.name,
            kind,
            time: Number(value[0]),
            value: Number(value[1]),
            predictedAt: extra.predictedAt,
            replicas: extra.replicas
          }
        };
      }
    }
  }
  if (best) emit('pick', best.point);
}
const inspectable = computed(() =>
  heldRules.value.filter(({ rule }) => !isHidden(rule.name) && entryOf(rule.name)?.kind === 'recommended')
);
function inspectAt(x: number, y: number) {
  const c = chart.value;
  if (!c || !inspectable.value.length || !c.containPixel({ gridIndex: 0 }, [x, y])) return null;
  const at = Number(c.convertFromPixel({ xAxisIndex: 0 }, x));
  const hits = recommendationHits(inspectable.value, at, x, y, (axis, ms, value) =>
    c.convertToPixel({ xAxisIndex: 0, yAxisIndex: axis }, [ms, value])
  );
  if (!hits.length) return null;
  const focus = hits[0];
  const rows = hits.map(hit => {
    const entry = entryOf(hit.name)!;
    const amount = hit.axis === 1 || !props.unit ? formatDecimal(hit.value, 0) : formatMetric(hit.value, props.unit);
    return { entry, amount: amount + breakDown(hit.name, hit.at, hit.value) };
  });
  const right = focus.x > c.getWidth() / 2;
  const below = focus.y < c.getHeight() / 2;
  return {
    rows,
    focus,
    style: {
      left: focus.x + (right ? -14 : 14) + 'px',
      top: focus.y + (below ? 12 : -12) + 'px',
      transform: 'translate(' + (right ? '-100%' : '0') + ',' + (below ? '0' : '-100%') + ')',
      maxWidth: Math.max(120, (right ? focus.x : c.getWidth() - focus.x) - 18) + 'px',
      maxHeight: Math.max(100, (below ? c.getHeight() - focus.y : focus.y) - 16) + 'px'
    }
  };
}
const inspection = shallowRef<ReturnType<typeof inspectAt>>(null);
const pinned = ref(false);
function clearInspection() {
  inspection.value = null;
  pinned.value = false;
}
useEventListener('keydown', e => {
  if (e.key === 'Escape') clearInspection();
});
useResizeObserver(domRef, clearInspection);
type PointerPosition = { offsetX: number; offsetY: number };
watch(chart, c => {
  clearInspection();
  const zr = c?.getZr();
  zr?.on('mousemove', ({ offsetX: x, offsetY: y }: PointerPosition) => {
    if (!pinned.value) inspection.value = inspectAt(x, y);
  });
  zr?.on('globalout', () => {
    if (!pinned.value) clearInspection();
  });
  zr?.on('click', ({ offsetX: x, offsetY: y }: PointerPosition) => {
    const hit = inspectAt(x, y);
    if (hit) {
      if (
        pinned.value &&
        inspection.value &&
        Math.hypot(inspection.value.focus.x - hit.focus.x, inspection.value.focus.y - hit.focus.y) < 8
      ) {
        clearInspection();
        return;
      }
      inspection.value = hit;
      pinned.value = true;
      return;
    }
    clearInspection();
    pickAt(x, y);
  });
  c?.on('datazoom', (e: unknown) => {
    clearInspection();
    const zoom = e as { start?: number; end?: number; batch?: Array<{ start?: number; end?: number }> };
    const range = zoom.batch?.[0] ?? zoom;
    if (typeof range.start === 'number' && typeof range.end === 'number') {
      zoomShare = Math.max(0.001, (range.end - range.start) / 100);
    }
  });
});

// ---- full screen: the chart takes the whole screen, the page behind it is untouched
const rootRef = ref<HTMLElement | null>(null);
const full = ref(false);
function toggleFull() {
  if (document.fullscreenElement) document.exitFullscreen();
  else rootRef.value?.requestFullscreen?.().catch(() => {});
}
const onFull = () => {
  full.value = document.fullscreenElement === rootRef.value;
};
onMounted(() => document.addEventListener('fullscreenchange', onFull));
onBeforeUnmount(() => document.removeEventListener('fullscreenchange', onFull));

watch(
  () => [
    props.actual,
    props.actualReplicas,
    props.algorithms,
    props.lineType,
    props.unit,
    props.legend,
    props.bucketSeconds,
    props.rules,
    props.metric,
    props.per,
    props.range,
    theme.darkMode
  ],
  draw,
  {
    immediate: true,
    deep: false
  }
);
</script>

<template>
  <div ref="rootRef" class="chart-root" :class="{ 'chart-full': full, 'chart-fill': fill }">
    <NEmpty
      v-if="!hasData"
      :style="{ height: `${height}px` }"
      class="justify-center"
      :description="emptyReason || t('page.forecast.compare.empty')"
    />
    <div v-show="hasData" class="chart-box">
      <!-- one row of a fixed height above the plot: choosing lines or going full screen never moves the plot -->
      <div class="chart-bar">
        <NPopover trigger="click" placement="bottom-start" :to="rootRef ?? undefined" :show-arrow="false">
          <template #trigger>
            <NButton size="tiny" data-chart-curves>
              {{ t('page.forecast.compare.curves') }} {{ shownCount }} / {{ drawable }}
            </NButton>
          </template>
          <div class="curve-list">
            <div class="curve-tools">
              <NButton size="tiny" quaternary @click="showAll">{{ t('common.selectAll') }}</NButton>
              <NButton size="tiny" quaternary @click="showOnly(MAX_DEFAULT_LINES)">
                {{ t('page.forecast.compare.firstOnly', { n: MAX_DEFAULT_LINES }) }}
              </NButton>
            </div>
            <div v-for="item in entries" :key="item.name" class="curve-item" :title="item.tip">
              <NCheckbox
                :checked="!item.idle && !isHidden(item.name)"
                :disabled="item.idle"
                @update:checked="on => toggle(item.name, on)"
              >
                <span class="curve-dot" :style="{ background: item.color }"></span>
                <span class="curve-name">{{ item.label }}</span>
              </NCheckbox>
              <span v-if="item.tip" class="curve-tip">{{ item.tip }}</span>
            </div>
          </div>
        </NPopover>
        <span class="chart-hint">{{ say(inspectable.length ? 'ruleClickHint' : 'clickHint') }}</span>
        <IconTooltip icon="mdi-help-circle" placement="bottom">
          <div class="max-w-460px leading-22px" data-gap-rules>
            <div class="font-medium">{{ t('page.forecast.compare.gapRulesTitle') }}</div>
            <div>{{ t('page.forecast.compare.gapRuleMeasured', { minutes: breakMinutes }) }}</div>
            <div>{{ t('page.forecast.compare.gapRuleCycle') }}</div>
          </div>
        </IconTooltip>
        <IconTooltip v-if="replicasHow" icon="mdi-information-outline" placement="bottom">
          <div class="max-w-420px leading-22px">{{ t('page.forecast.compare.replicasHow', { how: replicasHow }) }}</div>
        </IconTooltip>
        <IconTooltip v-if="replicasNote" icon="mdi-alert-circle-outline" placement="bottom">
          <div class="max-w-360px leading-22px">
            {{ t('page.forecast.compare.replicasNote', { reason: replicasNote }) }}
          </div>
        </IconTooltip>
        <span class="flex-1"></span>
        <!-- the chart refreshes by itself: no need to press search again to read the newest data -->
        <NButton
          size="tiny"
          :loading="loading"
          :title="t('page.forecast.compare.refreshChart')"
          data-chart-refresh
          @click="emit('refresh')"
        >
          <template #icon><icon-ic-round-refresh /></template>
          {{ t('common.refresh') }}
        </NButton>
        <NButton size="tiny" data-chart-full :title="t('page.forecast.compare.fullscreen')" @click="toggleFull">
          <template #icon>
            <icon-gridicons-fullscreen-exit v-if="full" />
            <icon-gridicons-fullscreen v-else />
          </template>
        </NButton>
      </div>
      <!-- the legend: every line with the style and colour it is drawn in, and on hover what it is; a click shows or hides it -->
      <div class="chart-legend" data-chart-legend>
        <span v-if="metric" class="legend-metric">
          {{ t('page.forecast.compare.legendMetric', { name: metric.name }) }}
          <template v-if="per">· {{ t(`page.forecast.compare.per_${per}`) }}</template>
          <small>{{ say('lastValues') }}</small>
        </span>
        <span v-for="group in legendGroups" :key="group.kind" class="legend-group" :data-legend-kind="group.kind">
          <span class="legend-kind">{{ t(`page.forecast.compare.kind_${group.kind}`) }}</span>
          <button
            v-for="item in group.items"
            :key="item.name"
            type="button"
            class="legend-item"
            :class="{
              'is-off': isHidden(item.name),
              'is-hit': inspection?.rows.some(row => row.entry.name === item.name)
            }"
            :aria-pressed="!isHidden(item.name)"
            :title="[item.label, item.meaning, item.tip].filter(Boolean).join('\n')"
            @click="toggle(item.name, isHidden(item.name))"
          >
            <svg width="26" height="8" aria-hidden="true">
              <line
                x1="0"
                y1="4"
                x2="26"
                y2="4"
                :stroke="item.color"
                :stroke-opacity="sampleOf(item.kind, item.caliber).opacity"
                :stroke-width="sampleOf(item.kind, item.caliber).width"
                :stroke-dasharray="dashArray(item.kind, item.caliber)"
              />
            </svg>
            <span class="legend-label">{{ item.compactLabel || item.label }}</span>
            <strong v-if="item.last" class="tabular-nums">{{ item.last }}</strong>
          </button>
        </span>
        <span v-if="actualHoles.length" class="legend-group" data-legend-kind="gap">
          <button
            type="button"
            class="legend-item"
            :class="{ 'is-off': isHidden(names.gap) }"
            :aria-pressed="!isHidden(names.gap)"
            :title="t('page.forecast.compare.gapRuleMeasured', { minutes: breakMinutes })"
            @click="toggle(names.gap, isHidden(names.gap))"
          >
            <span class="legend-shade" aria-hidden="true"></span>
            {{ names.gap }}
          </button>
        </span>
      </div>
      <div
        class="chart-plot min-h-280px w-full"
        :class="{ 'is-inspecting': inspection, 'is-pinned': pinned }"
        :style="fill || full ? undefined : { height: height + 'px' }"
      >
        <div ref="domRef" class="plot-canvas" :data-series="seriesOrder"></div>
        <template v-if="inspection">
          <span
            class="line-anchor"
            :style="{
              left: inspection.focus.x + 'px',
              top: inspection.focus.y + 'px',
              borderColor: inspection.rows[0].entry.color
            }"
          ></span>
          <div class="line-info" :style="inspection.style" data-rule-inspection>
            <header>
              <b>{{ stamp(inspection.focus.at) }}</b>
              <button v-if="pinned" type="button" :aria-label="say('unpin')" @click="clearInspection">×</button>
            </header>
            <div v-for="{ entry, amount } in inspection.rows" :key="entry.name" class="line-info-row">
              <svg width="22" height="8" aria-hidden="true">
                <line
                  x1="0"
                  y1="4"
                  x2="22"
                  y2="4"
                  :stroke="entry.color"
                  stroke-width="3"
                  :stroke-dasharray="dashArray(entry.kind, entry.caliber)"
                />
              </svg>
              <span>{{ entry.label }}</span>
              <strong>{{ amount }}</strong>
            </div>
            <small>{{ say(pinned ? 'pinnedHint' : 'pinHint', { n: inspection.rows.length }) }}</small>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.chart-root {
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.chart-fill,
.chart-full {
  container-type: inline-size;
  height: 100%;
}
.chart-full {
  padding: 12px 16px;
  background: var(--panel-bg, #fff);
}
.chart-box {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}
.chart-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 32px;
  margin-bottom: 8px;
  flex-shrink: 0;
}
.chart-hint {
  overflow: hidden;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
  opacity: 0.55;
}
.chart-plot {
  position: relative;
  flex: 1 1 auto;
}
.plot-canvas {
  position: absolute;
  inset: 0;
}
.is-inspecting :deep(.compare-axis-tooltip) {
  display: none !important;
}
.is-inspecting:not(.is-pinned) :deep(canvas) {
  cursor: pointer !important;
}
.legend-item.is-hit {
  background: rgba(77, 132, 255, 0.16);
  border-radius: 4px;
  box-shadow: 0 0 0 2px rgba(77, 132, 255, 0.16);
}
.line-anchor,
.line-info {
  position: absolute;
  z-index: 4;
  pointer-events: none;
}
.line-anchor {
  width: 12px;
  height: 12px;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: white;
  border: 3px solid;
  box-shadow: 0 0 0 3px rgba(77, 132, 255, 0.2);
}
.line-info {
  width: max-content;
  overflow: auto;
  padding: 9px 12px;
  border-radius: 7px;
  background: #fff;
  color: #1e293b;
  box-shadow: 0 3px 18px #0f172a30;
  border: 1px solid #94a3b855;
  font-size: 12px;
  line-height: 21px;
  font-variant-numeric: tabular-nums;
}
:global(.dark) .line-info {
  background: #222733;
  color: #f1f5f9;
}
.is-pinned .line-info {
  pointer-events: auto;
}
.line-info header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.line-info button {
  font-size: 18px;
  cursor: pointer;
}
.line-info-row {
  display: grid;
  align-items: center;
  gap: 8px;
  grid-template-columns: 22px 1fr auto;
}
.line-info small {
  opacity: 0.7;
}
.chart-legend {
  order: 1;
  display: flex;
  flex-shrink: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 18px;
  padding: 7px 10px;
  border: 1px solid var(--panel-edge);
  background: var(--panel-inset);
  border-radius: 7px;
  font-variant-numeric: tabular-nums;
  max-height: clamp(96px, 16vh, 148px);
  overflow-y: auto;
  font-size: 12px;
  line-height: 20px;
}
.legend-metric {
  font-weight: 600;
}
.legend-group {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
}
.legend-kind {
  color: var(--panel-muted);
}
.legend-item strong {
  font-weight: 600;
}
.legend-item:hover {
  color: var(--panel-accent);
  text-decoration: underline;
  text-underline-offset: 3px;
}
.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.legend-item.is-off {
  opacity: 0.35;
  text-decoration: line-through;
}
.legend-shade {
  display: inline-block;
  width: 18px;
  height: 10px;
  border-radius: 2px;
  background: rgba(100, 116, 139, 0.3);
}
.curve-list {
  max-width: 420px;
  min-width: 260px;
  max-height: 320px;
  overflow-y: auto;
}
.curve-tools {
  display: flex;
  gap: 4px;
  margin-bottom: 4px;
}
.curve-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 2px 0;
}
.curve-dot {
  display: inline-block;
  width: 10px;
  height: 4px;
  margin: 0 6px 2px 0;
  border-radius: 2px;
}
.curve-name {
  font-size: 13px;
}
.curve-tip {
  max-width: 200px;
  overflow: hidden;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
  opacity: 0.6;
}

.legend-metric small {
  display: block;
  color: var(--panel-muted);
  font-size: 11px;
  font-weight: 400;
}
.chart-bar {
  border-bottom: 1px solid var(--panel-edge);
  height: auto;
  padding-bottom: 9px;
}
@container (min-width: 900px) {
  :is(.chart-fill, .chart-full) .chart-box {
    display: grid;
    grid-template-columns: minmax(0, 1fr) clamp(176px, 16.67%, 288px);
    grid-template-rows: auto minmax(0, 1fr);
    grid-template-areas: 'tools tools' 'plot legend';
    column-gap: 8px;
  }
  .chart-bar {
    grid-area: tools;
    min-width: 0;
  }
  .chart-plot {
    grid-area: plot;
    min-width: 0;
  }
  :is(.chart-fill, .chart-full) .chart-legend {
    grid-area: legend;
    display: block;
    min-height: 0;
    max-height: none;
    padding: 0 6px 3px;
    background: var(--panel-bg);
    scrollbar-width: thin;
    overflow-wrap: anywhere;
  }
  .legend-metric {
    display: block;
    position: sticky;
    top: 0;
    z-index: 1;
    margin: 0 -6px;
    padding: 4px 6px;
    line-height: 16px;
    background: var(--panel-inset);
    border-bottom: 1px solid var(--panel-edge);
  }
  .legend-group {
    display: grid;
    gap: 0;
  }
  .legend-kind {
    margin-top: 4px;
    line-height: 16px;
    font-size: 11px;
    font-weight: 600;
  }
  .legend-item {
    display: grid;
    grid-template-columns: 18px minmax(0, 1fr) auto;
    gap: 4px;
    padding: 1px 0;
    text-align: left;
    border-bottom: 1px solid var(--panel-edge);
    line-height: 16px;
  }
  .legend-item svg {
    width: 18px;
  }
  .legend-label {
    white-space: nowrap;
    text-overflow: ellipsis;
    overflow: hidden;
  }
  .legend-item strong {
    white-space: nowrap;
  }
  .legend-item:hover {
    background: var(--panel-tint);
    text-decoration: none;
  }
}
</style>
