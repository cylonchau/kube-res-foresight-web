<script setup lang="ts">
import { computed, onActivated, onMounted, reactive, ref, watch } from 'vue';
import {
  NAlert,
  NButton,
  NCard,
  NDataTable,
  NDescriptions,
  NDescriptionsItem,
  NFormItemGi,
  NModal,
  NSelect,
  NTag,
  useMessage
} from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import CompareChart, { type LineType, type PickedPoint } from '@/components/business/compare-chart.vue';
import ListSearchCard from '@/components/business/list-search-card.vue';
import IconTooltip from '@/components/common/icon-tooltip.vue';
import TimeRangeField from '@/components/business/time-range-field.vue';
import {
  lastHours,
  rangeParams,
  relativeRange,
  firstForecasting,
  useForecastModules
} from '@/hooks/business/use-forecast-modules';
import type { RangeValue } from '@/hooks/business/use-forecast-modules';
import { fetchCompareModule, fetchGetAlgorithms, fetchGetRecommendationHistory } from '@/service/api';
import { formatDateTime } from '@/utils/date';
import { localStg } from '@/utils/storage';
import { formatMetric, formatPercent } from '@/utils/format';
import { decisionModeOf } from '@/utils/decision-mode';
import { configCurves, trendSources, ruleCurves, ruleTarget } from '@/utils/recommendation-mode';
import { reasonText } from '@/utils/reason';
import { joinClauses } from '@/utils/punctuation';

defineOptions({ name: 'CompareView' });

/**
 * The history of a module, one chart over one search: the actual values of a module metric from Prometheus, the forecasts of
 * the algorithms, and what the recommendation mode gave at P90, P95, P99 and MAX, all as curves chosen in a list that never
 * moves the plot; a click on a point opens what that moment holds. The window reaches one forecast horizon ahead so the
 * newest forecasts, which have not come true yet, are visible. An algorithm without a forecast in the range says why, and a
 * range without any says where the newest are. A chart only: no list of the data.
 */
const { t } = useI18n();
const message = useMessage();
const search = reactive({
  moduleId: null as number | null,
  metric: null as string | null,
  algorithms: [] as string[],
  range: lastHours(3) as [number, number] | null,
  lineType: 'line' as LineType
});
const { modules, moduleOptions, loadModules, cluster, clusterOptions } = useForecastModules({
  get: () => search.moduleId,
  set: id => (search.moduleId = id)
});
const lineTypeOptions = computed(() =>
  (['line', 'step'] as const).map(value => ({ label: t(`page.forecast.compare.lineType_${value}`), value }))
);

const selected = computed(() => modules.value.find(item => item.id === search.moduleId));
/** what decides the module now: the history of the way it does not use now is the history of when it did */
const decidedBy = computed(() => (selected.value ? decisionModeOf(selected.value) : 'none'));
const compare = ref<Api.Forecast.Compare | null>(null);
const metricKind = computed(
  () => (selected.value?.sources || []).find(source => source.key === compare.value?.metric)?.kind || ''
);

/** the window reaches into the future by the forecast horizon so the newest forecasts are visible */
function defaultRange(): [number, number] {
  const [from, to] = lastHours(3);
  const horizon = decidedBy.value === 'recommend' ? 0 : (selected.value?.horizon_minutes || 60) * 60 * 1000;
  return [from, to + horizon];
}

const loading = ref(false);
/** the curves switched off in the chart; kept in this browser with the filters, null while none was chosen */
const chartHidden = ref<string[] | null>(null);
const algorithmIds = ref<string[]>([]);

const metricOptions = computed(() =>
  trendSources(selected.value?.sources || []).map(source => ({ label: source.name, value: source.key }))
);

/** the forecasts are read apart from the actual values: while they are on their way, and why they could not be read */
const forecastsLoading = ref(false);
const forecastsError = ref('');
let loadSeq = 0;

/** the results of the recommendation mode over the window, read beside the actual values */
const ruleFailed = ref(false);
const ruleHistory = ref<Api.RecommendationMode.History | null>(null);
async function loadRules(seq: number, moduleId: number, range: { from?: string; to?: string }) {
  const { data } = await fetchGetRecommendationHistory({ module_id: moduleId, ...range });
  if (seq === loadSeq) {
    ruleFailed.value = !data;
    ruleHistory.value = data || null;
  }
}
/** the range the actual values on the screen were asked for, in ms: the axis spans it */
const shownRange = ref<[number, number] | null>(null);
/** the metric as the legend names it: CPU, memory and replicas by their own word, any other by the name of the metric */
const shownMetric = computed(() => {
  const source = (selected.value?.sources || []).find(item => item.key === compare.value?.metric);
  if (!source) return null;
  const short: Record<string, string> = {
    cpu: 'CPU',
    memory: t('page.forecast.compare.short_memory'),
    replicas: t('page.forecast.compare.short_replicas')
  };
  return { short: short[source.kind] ?? source.name, name: source.name };
});
const rules = computed(() => {
  const history = ruleHistory.value;
  if (!history || !compare.value) return [];
  return ruleCurves(
    history,
    metricKind.value,
    compare.value.per === 'total',
    (caliber, figure) =>
      caliber === 'running'
        ? t('page.forecast.compare.ruleRunning')
        : t(`page.forecast.compare.rule_${figure}`, { caliber }),
    compare.value.actual_replicas
  );
});
const chartRules = computed(() => {
  const config = compare.value ? configCurves(compare.value) : [];
  const hasRequests = config.some(line => line.config === 'requests');
  return [...config, ...rules.value.filter(line => !hasRequests || line.caliber !== 'running')];
});
const missingLines = computed(() => {
  if (!compare.value || !['cpu', 'memory'].includes(metricKind.value)) return '';
  if (ruleFailed.value) return t('page.forecast.compare.historyFailed');
  const absent = [];
  if (!chartRules.value.some(line => line.caliber === 'running' && line.config !== 'limits')) absent.push('Requests');
  if (!chartRules.value.some(line => line.config === 'limits')) absent.push('Limits');
  if (ruleHistory.value && !rules.value.some(line => line.caliber !== 'running' && line.figure === 'amount'))
    absent.push(t('page.forecast.compare.noAmount'));
  if (ruleHistory.value && !rules.value.some(line => line.figure === 'replicas'))
    absent.push(t('page.forecast.compare.noReplicaTarget'));
  return absent.length ? t('page.forecast.compare.noSamples', { names: absent.join(' / ') }) : '';
});
/** a window with no result of the recommendation mode in it says when the newest of a module that follows it was made */
const rulesOutside = computed(() => (ruleHistory.value && !rules.value.length ? ruleHistory.value.latest_at : null));
/** a CPU or memory metric of a module that never had a result of the fixed formula: the chart says why the four curves are not there */
const rulesNone = computed(
  () =>
    Boolean(ruleHistory.value) &&
    !rules.value.length &&
    !ruleHistory.value?.latest_at &&
    ['cpu', 'memory'].includes(ruleTarget(metricKind.value))
);

interface Asked {
  moduleId: number;
  params: { metric: string; from?: string; to?: string; algorithms?: string; max_points?: number };
}
let asked: Asked | null = null;

function failureOf(error: unknown) {
  const e = error as { response?: { data?: { msg?: string } }; message?: string } | null;
  return reasonText(e?.response?.data?.msg || e?.message);
}

/**
 * One page, two reads: the actual values come from Prometheus and the forecasts from the database, and either can be slow or fail. The actual
 * values are asked for first and drawn at once; the forecasts are asked for apart and added when they arrive, so a slow or failing read of the
 * forecasts leaves the actual values on the screen and says why, with a button to ask again, instead of failing the whole page.
 */
async function load() {
  const seq = ++loadSeq;
  if (!search.moduleId || !search.metric || !search.range) {
    loading.value = false;
    forecastsLoading.value = false;
    ruleHistory.value = null;
    asked = null;
    compare.value = null;
    return;
  }

  const algorithms = search.algorithms.join(',') || undefined;
  const range = rangeParams(search.range);
  asked = { moduleId: search.moduleId, params: { metric: search.metric, ...range, algorithms } };
  compare.value = null;
  loading.value = true;
  forecastsLoading.value = false;
  forecastsError.value = '';
  ruleHistory.value = null;
  ruleFailed.value = false;
  void loadRules(seq, asked.moduleId, range);
  try {
    const first = await fetchCompareModule(asked.moduleId, { ...asked.params, config: true, predictions: false });
    if (seq !== loadSeq) return;
    compare.value = first.error ? null : first.data;
    shownRange.value = range.from && range.to ? [Date.parse(range.from), Date.parse(range.to)] : null;
  } finally {
    if (seq === loadSeq) loading.value = false;
  }
  if (seq === loadSeq && decidedBy.value !== 'recommend') await loadForecasts(seq);
}

async function loadForecasts(seq = loadSeq) {
  if (!asked) return;
  forecastsLoading.value = true;
  forecastsError.value = '';
  try {
    const { data, error } = await fetchCompareModule(
      asked.moduleId,
      { ...asked.params, actual: false, bucket_seconds: compare.value?.bucket_seconds || undefined },
      { silent: true }
    );
    if (seq !== loadSeq) return;
    if (error || !data) {
      forecastsError.value = failureOf(error) || t('page.forecast.compare.forecastsFailed');
      return;
    }
    // added to what is on the screen: the same grid, so the lines meet
    const current = compare.value ?? { ...data, actual: null, actual_replicas: null };
    compare.value = {
      ...current,
      algorithms: data.algorithms,
      statuses: data.statuses,
      latest_forecast_at: data.latest_forecast_at,
      replica_basis: data.replica_basis,
      bucket_seconds: current.bucket_seconds || data.bucket_seconds
    };
  } finally {
    if (seq === loadSeq) forecastsLoading.value = false;
  }
}

watch(
  () => search.moduleId,
  () => {
    compare.value = null;
    ruleHistory.value = null;
    search.algorithms = [];
    if (!metricOptions.value.some(item => item.value === search.metric))
      search.metric = metricOptions.value[0]?.value ?? null;
  }
);

function resetSearch() {
  cluster.value = null;
  search.moduleId = firstForecasting(modules.value)?.id ?? null;
  search.algorithms = [];
  chartHidden.value = null;
  search.lineType = 'line';
  search.metric = metricOptions.value[0]?.value ?? null;
  search.range = defaultRange();
  load();
}

/** a range with no forecast in it says when the newest was made */
const outside = computed(() => {
  const c = compare.value;
  if (!c || forecastsLoading.value || c.algorithms.some(item => item.points.length)) return null;
  return c.latest_forecast_at || null;
});
/** shows the three hours up to a moment, and the horizon after it */
function showAround(at: string) {
  const moment = new Date(at).getTime();
  const horizon = (selected.value?.horizon_minutes || 60) * 60 * 1000;
  search.range = [moment - 3 * 3600 * 1000, moment + horizon];
  load();
}

// history is missing only when Prometheus returned nothing for the whole range
const missing = computed(() => Boolean(compare.value?.actual?.missing));

// ---- the point by point list: one row per algorithm per time, next to the actual values of the same time
interface Row {
  key: string;
  time: string;
  algorithm: string;
  predicted: number;
  predictedAt: string;
  predictedReplicas: number | null;
  actual: number | null;
  actualReplicas: number | null;
  /** predicted - actual, and as a share of the actual value; null when the actual value of that time is not known */
  error: number | null;
  errorRate: number | null;
}

const rows = computed<Row[]>(() => {
  const c = compare.value;
  if (!c) return [];
  const actual = new Map((c.actual?.candles || []).map(item => [new Date(item.time).getTime(), item.mean]));
  const replicaCandles = (c.actual_replicas?.candles || []).map(
    item => [new Date(item.time).getTime(), item.close] as const
  );
  const now = Date.now();
  const replicaAt = (at: number) => {
    let found: number | null = null;
    for (const [time, value] of replicaCandles) {
      if (time > at) break;
      found = value;
    }
    return at <= now ? found : null;
  };
  const out: Row[] = [];
  for (const alg of c.algorithms) {
    for (const p of alg.points) {
      const at = new Date(p.time).getTime();
      const real = actual.get(at) ?? null;
      out.push({
        key: `${alg.algorithm_id}|${p.time}`,
        time: p.time,
        algorithm: alg.algorithm_id,
        predicted: p.value,
        predictedAt: p.predicted_at,
        predictedReplicas: p.replicas,
        actual: real,
        actualReplicas: replicaAt(at),
        error: real === null ? null : p.value - real,
        errorRate: real === null || real === 0 ? null : (p.value - real) / Math.abs(real)
      });
    }
  }
  return out.sort((a, b) => b.time.localeCompare(a.time) || a.algorithm.localeCompare(b.algorithm));
});

/** why the chart is empty, when it is known: the reason is said in the chart itself, not in a card above it */
const emptyReason = computed(() => {
  if (compare.value?.actual_error) return t('page.forecast.compare.actualError', { error: compare.value.actual_error });
  if (missing.value) return t('page.forecast.history.missing');
  return '';
});

const unit = computed(() => compare.value?.unit || '');

/** how the replica count of a point is derived, when the chart has them: it is a different, simpler formula than the decision's */
const replicasHow = computed(() => {
  const c = compare.value;
  const hasPredicted = c?.algorithms.some(a => a.points.some(p => p.replicas !== null && p.replicas !== undefined));
  return c && hasPredicted && c.replica_basis ? reasonText(c.replica_basis) : '';
});

/** why a replica count is missing from the chart: the actual one could not be read, or no forecast of this metric gives one */
const replicasNote = computed(() => {
  const c = compare.value;
  if (!c) return '';
  const notes = [reasonText(c.actual_replicas_error)];
  const hasForecast = c.algorithms.some(a => a.points.length);
  const hasPredicted = c.algorithms.some(a => a.points.some(p => p.replicas !== null && p.replicas !== undefined));
  if (hasForecast && !hasPredicted && c.replica_basis) notes.push(reasonText(c.replica_basis));
  return joinClauses(notes.filter(Boolean));
});

// ---- every enabled algorithm with its state: the ones without a forecast in the range say why
const pointsOf = computed(() => new Map((compare.value?.algorithms || []).map(a => [a.algorithm_id, a.points.length])));
const statuses = computed(() => compare.value?.statuses || []);

// ---- the error of each algorithm over the points that have an actual value (trends)
interface ErrorRow {
  key: string;
  algorithm: string;
  state: Api.Forecast.AlgorithmState;
  reason: string;
  points: number;
  mae: number | null;
  wape: number | null;
  bias: number | null;
}
const errorRows = computed<ErrorRow[]>(() => {
  const byAlgorithm = new Map<string, Row[]>();
  for (const row of rows.value) {
    if (row.error === null || row.actual === null) continue;
    byAlgorithm.set(row.algorithm, [...(byAlgorithm.get(row.algorithm) || []), row]);
  }
  const out: ErrorRow[] = statuses.value.map(item => {
    const list = byAlgorithm.get(item.algorithm_id) || [];
    const base = {
      key: item.algorithm_id,
      algorithm: item.algorithm_id,
      state: item.status,
      reason: reasonText(item.reason)
    };
    if (!list.length) {
      const hasForecast = (pointsOf.value.get(item.algorithm_id) || 0) > 0;
      return {
        ...base,
        points: 0,
        mae: null,
        wape: null,
        bias: null,
        reason: hasForecast ? t('page.forecast.compare.noActualYet') : reasonText(item.reason)
      };
    }
    const abs = list.reduce((sum, r) => sum + Math.abs(r.error!), 0);
    const real = list.reduce((sum, r) => sum + Math.abs(r.actual!), 0);
    return {
      ...base,
      points: list.length,
      mae: abs / list.length,
      wape: real > 0 ? abs / real : null,
      bias: list.reduce((sum, r) => sum + r.error!, 0) / list.length,
      reason: ''
    };
  });
  return out.sort((a, b) => {
    if ((a.wape === null) !== (b.wape === null)) return a.wape === null ? 1 : -1;
    return (a.wape ?? 0) - (b.wape ?? 0) || a.algorithm.localeCompare(b.algorithm);
  });
});
const wapeOf = computed(() => new Map(errorRows.value.map(row => [row.algorithm, row.wape])));

/**
 * What the legend of the chart says about each algorithm: its name, the latest value it forecast and its error, or the
 * state and the reason when it made no forecast. The legend is also where an algorithm is shown or hidden.
 */
const legendLabels = computed(() => {
  const out: Record<string, { text: string; tip?: string; idle?: boolean }> = {};
  for (const item of statuses.value) {
    if (item.status === 'ready') {
      const points = compare.value?.algorithms.find(a => a.algorithm_id === item.algorithm_id)?.points || [];
      const latest = points.reduce<Api.Forecast.ComparePoint | null>(
        (best, p) => (!best || new Date(p.time) > new Date(best.time) ? p : best),
        null
      );
      const wape = wapeOf.value.get(item.algorithm_id);
      const parts = [item.algorithm_id];
      // a deliberately high forecast (a percentile, an envelope) is a level that is enough most of the time, not what is expected to be used
      if (item.conservatism) parts.push(t('page.forecast.need.conservative', { what: item.conservatism }));
      if (latest) parts.push(formatMetric(latest.value, unit.value));
      if (wape !== null && wape !== undefined)
        parts.push(
          `WAPE ${formatPercent(wape)} (Σ|${t('page.forecast.compare.predicted')}-${t('page.forecast.compare.actualValue')}| ÷ Σ${t('page.forecast.compare.actualValue')})`
        );
      out[item.algorithm_id] = {
        text: parts.join(' · '),
        tip: item.conservatism ? t('page.forecast.need.conservativeHelp') : undefined
      };
    } else {
      out[item.algorithm_id] = {
        text: `${item.algorithm_id} · ${t(`page.forecast.ranking.state_${item.status}`)}`,
        tip: reasonText(item.reason),
        idle: true
      };
    }
  }
  return out;
});

// ---- what a click on the chart opens: the data of that moment
const picked = ref<PickedPoint | null>(null);
const at = computed(() => picked.value?.time ?? 0);
/** every algorithm's forecast at the clicked time, next to the actual value of that time */
const atRows = computed(() => rows.value.filter(row => new Date(row.time).getTime() === at.value));
const actualAt = computed(() => {
  const candle = (compare.value?.actual?.candles || []).find(item => new Date(item.time).getTime() === at.value);
  return candle ? candle.mean : null;
});
const pickedRow = computed(() => atRows.value.find(row => row.algorithm === picked.value?.series) ?? null);
const pickedStatus = computed(() => statuses.value.find(item => item.algorithm_id === picked.value?.series));
const pickedWape = computed(() => (picked.value ? (wapeOf.value.get(picked.value.series) ?? null) : null));
const atColumns = computed<DataTableColumns<Row>>(() => [
  { title: t('page.forecast.modules.algorithm'), key: 'algorithm', width: 150 },
  {
    title: t('page.forecast.compare.predicted'),
    key: 'predicted',
    width: 130,
    align: 'right',
    render: row => formatMetric(row.predicted, unit.value)
  },
  {
    title: t('page.forecast.compare.predictedReplicas'),
    key: 'predictedReplicas',
    width: 110,
    align: 'right',
    render: row => row.predictedReplicas ?? '-'
  },
  {
    title: t('page.forecast.compare.error'),
    key: 'error',
    width: 120,
    align: 'right',
    render: row => (row.error === null ? '-' : formatMetric(row.error, unit.value))
  },
  {
    title: t('page.forecast.compare.errorRate'),
    key: 'errorRate',
    width: 100,
    align: 'right',
    render: row => (row.errorRate === null ? '-' : formatPercent(row.errorRate))
  },
  {
    title: t('page.forecast.compare.predictedAt'),
    key: 'predictedAt',
    width: 170,
    render: row => formatDateTime(row.predictedAt)
  }
]);

// ---- what the page remembers in this browser: the module, the metric, the line type, a relative time window and the curves switched
// off, so they are not chosen again at every visit. A fixed time range is not kept: a stale window would open the page on old data.
let restored = false;
function remember() {
  if (!restored) return;
  localStg.set('compareView', {
    moduleId: search.moduleId,
    metric: search.metric,
    drawAs: search.lineType,
    relativeMs: (search.range as RangeValue | null)?.relativeMs ?? null,
    hidden: chartHidden.value
  });
}
watch(
  () => [
    search.moduleId,
    search.metric,
    search.lineType,
    (search.range as RangeValue | null)?.relativeMs,
    chartHidden.value
  ],
  remember,
  { deep: true }
);

onMounted(async () => {
  try {
    const [, algos] = await Promise.all([
      loadModules(),
      fetchGetAlgorithms({ page: 1, page_size: 200, enabled: 'true' })
    ]);
    algorithmIds.value = (algos.data?.list || []).map(item => item.id);
  } catch {
    message.error(t('page.forecast.evaluation.loadFailed'));
  }
  const saved = localStg.get('compareView');
  const savedModule = modules.value.find(item => item.id === saved?.moduleId);
  search.moduleId = savedModule?.id ?? firstForecasting(modules.value)?.id ?? null;
  // the metric, the line type and the window come back only where they still apply to what is there now
  search.metric = metricOptions.value.some(item => item.value === saved?.metric)
    ? (saved?.metric ?? null)
    : (metricOptions.value[0]?.value ?? null);
  if (saved?.drawAs === 'line' || saved?.drawAs === 'step') search.lineType = saved.drawAs;
  search.range = saved?.relativeMs && saved.relativeMs > 0 ? relativeRange(saved.relativeMs) : defaultRange();
  chartHidden.value = Array.isArray(saved?.hidden) ? saved.hidden : null;
  restored = true;
  // the search is submitted by the list-search plugin when the filters above change
});

// The page is kept alive in its tab: when it comes back, the metrics of the module may have been changed in the meantime (a metric
// removed and added again has a new key), so the modules are read again and a module or metric that is gone is replaced, instead of
// asking for a key that no longer exists.
onActivated(async () => {
  if (!restored) return;
  try {
    await loadModules();
  } catch {
    return;
  }
  if (!modules.value.some(item => item.id === search.moduleId))
    search.moduleId = firstForecasting(modules.value)?.id ?? null;
  if (!metricOptions.value.some(item => item.value === search.metric)) {
    search.metric = metricOptions.value[0]?.value ?? null;
  }
  load();
});
</script>

<template>
  <div class="h-full flex-col gap-12px overflow-y-auto">
    <ListSearchCard :model="search" :action-span="6" @search="load" @reset="resetSearch">
      <NFormItemGi
        class="list-search-select-field list-search-short-field"
        :span="4"
        :label="t('page.forecast.modules.cluster')"
        data-cluster-filter
      >
        <NSelect
          v-model:value="cluster"
          filterable
          clearable
          :options="clusterOptions"
          :placeholder="t('common.selectField', { field: t('page.forecast.modules.cluster') })"
        />
      </NFormItemGi>
      <NFormItemGi class="list-search-select-field" :span="6" :label="t('page.forecast.modules.name')">
        <NSelect
          v-model:value="search.moduleId"
          filterable
          :consistent-menu-width="false"
          :options="moduleOptions"
          :placeholder="t('common.selectField', { field: t('page.forecast.modules.name') })"
        />
      </NFormItemGi>
      <NFormItemGi
        class="list-search-select-field list-search-short-field"
        :span="4"
        :label="t('page.datasource.mappings.metric')"
      >
        <NSelect v-model:value="search.metric" filterable :options="metricOptions" :consistent-menu-width="false" />
      </NFormItemGi>
      <NFormItemGi
        class="list-search-select-field list-search-short-field"
        :span="3"
        :label="t('page.forecast.compare.lineType')"
      >
        <NSelect v-model:value="search.lineType" :options="lineTypeOptions" />
      </NFormItemGi>
      <NFormItemGi :span="9" :label="t('common.timeRange')">
        <TimeRangeField v-model="search.range" />
      </NFormItemGi>
    </ListSearchCard>

    <!-- the forecasts are read apart from the actual values: this line says where they are, and why they could not be read -->
    <NAlert v-if="forecastsError" type="warning" :show-icon="false" class="rounded-12px">
      <div class="flex flex-wrap items-center justify-between gap-8px">
        <span>{{ t('page.forecast.compare.forecastsError', { error: forecastsError }) }}</span>
        <NButton size="tiny" secondary @click="loadForecasts()">
          {{ t('page.forecast.compare.forecastsRetry') }}
        </NButton>
      </div>
    </NAlert>
    <div v-else-if="forecastsLoading" class="px-8px text-12px opacity-65">
      {{ t('page.forecast.compare.forecastsLoading') }}
    </div>

    <NCard
      :bordered="false"
      size="small"
      class="min-h-0 flex-1 rounded-16px shadow-sm"
      content-class="history-plot"
      data-history-chart
    >
      <template #header>
        <div class="flex flex-wrap items-center gap-8px">
          <span>{{ t('page.forecast.compare.chartTitle') }}</span>
          <IconTooltip icon="mdi-help-circle" placement="top">
            <div class="max-w-460px leading-22px">{{ t('page.forecast.compare.chartHelp') }}</div>
          </IconTooltip>
          <NTag
            v-if="
              selected &&
              decidedBy !== 'algorithm' &&
              decidedBy !== 'recommend' &&
              compare?.algorithms.some(a => a.points.length)
            "
            size="small"
            :bordered="false"
          >
            {{ t('page.forecast.compare.notForecasting') }}
          </NTag>
          <NTag v-if="selected && decidedBy !== 'recommend' && rules.length" size="small" :bordered="false">
            {{ t('page.forecast.compare.notFollowing') }}
          </NTag>
        </div>
      </template>
      <template v-if="outside || rulesOutside || rulesNone" #header-extra>
        <div class="flex flex-wrap items-center justify-end gap-12px text-12px">
          <span v-if="outside" class="inline-flex flex-wrap items-center gap-8px">
            <span class="opacity-75">{{ t('page.forecast.compare.latestAt', { at: formatDateTime(outside) }) }}</span>
            <NButton size="tiny" type="primary" secondary @click="showAround(outside!)">
              {{ t('page.forecast.compare.showThatTime') }}
            </NButton>
          </span>
          <span v-if="rulesNone" class="opacity-75" data-no-rules>{{ t('page.forecast.compare.ruleNone') }}</span>
          <span v-if="rulesOutside" class="inline-flex flex-wrap items-center gap-8px">
            <span class="opacity-75">
              {{ t('page.forecast.compare.ruleLatestAt', { at: formatDateTime(rulesOutside) }) }}
            </span>
            <NButton size="tiny" type="primary" secondary @click="showAround(rulesOutside!)">
              {{ t('page.forecast.compare.showThatTime') }}
            </NButton>
          </span>
        </div>
      </template>
      <div v-if="missingLines" class="text-12px opacity-75">{{ missingLines }}</div>
      <CompareChart
        v-model:hidden="chartHidden"
        fill
        :legend="legendLabels"
        :actual="compare?.actual ?? null"
        :actual-replicas="compare?.actual_replicas ?? null"
        :algorithms="compare?.algorithms || []"
        :rules="chartRules"
        :metric="shownMetric"
        :per="compare?.per || ''"
        :range="shownRange"
        :unit="compare?.unit || ''"
        :line-type="search.lineType"
        :bucket-seconds="compare?.bucket_seconds || 60"
        :loading="loading"
        :empty-reason="emptyReason"
        :replicas-note="replicasNote"
        :replicas-how="replicasHow"
        @refresh="load"
        @pick="point => (picked = point)"
      />
    </NCard>

    <NModal
      :show="Boolean(picked)"
      preset="card"
      :title="
        picked
          ? t('page.forecast.compare.pointTitle', {
              series: picked.series,
              time: formatDateTime(new Date(picked.time).toISOString())
            })
          : ''
      "
      class="w-860px max-w-95vw"
      @update:show="value => !value && (picked = null)"
    >
      <div v-if="picked" class="max-h-70vh flex flex-col gap-14px overflow-y-auto pr-8px">
        <NDescriptions :column="2" size="small" label-placement="left" bordered>
          <NDescriptionsItem :label="t('page.forecast.compare.time')">
            {{ formatDateTime(new Date(picked.time).toISOString()) }}
          </NDescriptionsItem>
          <NDescriptionsItem :label="t('page.forecast.modules.algorithm')">{{ picked.series }}</NDescriptionsItem>
          <template v-if="picked.kind === 'forecast'">
            <NDescriptionsItem :label="t('page.forecast.compare.predicted')">
              {{ formatMetric(picked.value, unit) }}
            </NDescriptionsItem>
            <NDescriptionsItem :label="t('page.forecast.compare.predictedReplicas')">
              {{ picked.replicas ?? '-' }}
            </NDescriptionsItem>
            <NDescriptionsItem :label="t('page.forecast.compare.predictedAt')">
              {{ picked.predictedAt ? formatDateTime(picked.predictedAt) : '-' }}
            </NDescriptionsItem>
            <NDescriptionsItem :label="t('page.forecast.compare.actualValue')">
              {{ actualAt === null ? t('page.forecast.compare.pointNoActual') : formatMetric(actualAt, unit) }}
            </NDescriptionsItem>
            <NDescriptionsItem :label="t('page.forecast.compare.error')">
              {{ pickedRow?.error == null ? '-' : formatMetric(pickedRow.error, unit) }}
            </NDescriptionsItem>
            <NDescriptionsItem :label="t('page.forecast.compare.errorRate')">
              {{ pickedRow?.errorRate == null ? '-' : formatPercent(pickedRow.errorRate) }}
            </NDescriptionsItem>
            <NDescriptionsItem :label="t('page.forecast.compare.pointState')">
              <NTag v-if="pickedStatus" size="small" :bordered="false">
                {{ t(`page.forecast.ranking.state_${pickedStatus.status}`) }}
              </NTag>
              <template v-else>-</template>
            </NDescriptionsItem>
            <NDescriptionsItem :label="t('page.forecast.compare.pointWape')">
              {{ pickedWape === null ? '-' : formatPercent(pickedWape) }}
            </NDescriptionsItem>
          </template>
          <NDescriptionsItem v-else :label="t('page.forecast.compare.actualValue')">
            {{ formatMetric(picked.value, unit) }}
          </NDescriptionsItem>
        </NDescriptions>
        <section>
          <div class="mb-6px font-medium">{{ t('page.forecast.compare.pointAt') }}</div>
          <NDataTable
            size="small"
            :columns="atColumns"
            :data="atRows"
            :row-key="(row: Row) => row.key"
            :scroll-x="780"
            :max-height="260"
          />
        </section>
      </div>
    </NModal>
  </div>
</template>

<style scoped>
[data-history-chart] {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  min-height: 350px;
}
:deep(.history-plot) {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
  padding-bottom: 4px !important;
}
:deep(.history-plot .chart-fill) {
  flex: 1 1 0;
  min-height: 0;
}
</style>
