<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import {
  NButton,
  NCheckbox,
  NCollapse,
  NCollapseItem,
  NRadioButton,
  NRadioGroup,
  NSkeleton,
  NSpin,
  NTable,
  NTag,
  NAlert
} from 'naive-ui';
import { useI18n } from 'vue-i18n';
import OverprovisionCardWall, { type WallCard } from '@/components/business/overprovision-card-wall.vue';
import OverprovisionLoadProfile from '@/components/business/overprovision-load-profile.vue';
import OverprovisionLineChart, { type ChartSpec } from '@/components/business/overprovision-line-chart.vue';
import PromqlList, { type PromqlItem } from '@/components/business/promql-list.vue';
import ReplicaBasisModal from '@/components/business/replica-basis-modal.vue';
import ResourceClassTag from '@/components/business/resource-class-tag.vue';
import HelpLabel from '@/components/common/help-label.vue';
import FormulaView from '@/components/common/formula-view.vue';
import IconTooltip from '@/components/common/icon-tooltip.vue';
import { tableAmount, amountText, podsOf, shownAmount } from '@/utils/amount';
import { CHART_GROUPS, chartGroups, resetChartGroups } from '@/utils/chart-groups';
import { fetchReplicaAnalysis, fetchRecentUsage } from '@/service/api';
import {
  paceExample,
  limitObservation,
  profileKey,
  planWindows,
  planComparison,
  planUsage
} from '@/utils/replica-plan-guard';
import type { Caliber } from '@/utils/config-basis';
import { formatDateTime } from '@/utils/date';
import { type FormulaLine, recommendationLines } from '@/utils/formula';
import { formatBytes, formatCores, formatDecimal, formatPercent, roundedBytes, roundedCores } from '@/utils/format';
import { type Level, directionLevel, replicaDeltaParts, replicaView } from '@/utils/overprovision-replicas';
import { adjustmentOf, shareText } from '@/utils/overprovision-verdict';
import { reasonText } from '@/utils/reason';
import AskField from '@/components/business/ask-field.vue';

defineOptions({ name: 'OverprovisionModulePanel' });

/**
 * The analysis of one module, every figure of it read from Prometheus: first the table of the Requests and Limits (what they are now and what the use
 * supports, for one Pod and for all the replicas), then a wall of cards (the OOM kills, what it uses, what is left and how much of it is used), the quantiles of the use of one Pod and of all the replicas with the number of samples they are made of, the
 * use of one Pod and of all the replicas over the window, the queries that were sent, and the other metrics the module has set up (container, JVM, throttling).
 * Everything is of the module chosen on the page; the AI analysis is the helper at the lower right of the page.
 */
interface Props {
  detail: Api.Overprovision.Detail | null;
  loading: boolean;
  /** pod: the request and the use of one Pod; total: all the replicas together */
  basis: 'pod' | 'total';
  /** why the figures could not be read, when they could not */
  error: string;
}
const props = defineProps<Props>();
const emit = defineEmits<{ retry: []; apply: [scheme: 'replicas' | 'config', caliber: Caliber] }>();
const { t } = useI18n();
const p = (key: string, named?: Record<string, unknown>) => t(`page.overprovision.${key}`, named ?? {});

type Res = 'cpu' | 'memory';
const win = computed(() => props.detail?.windows[0] ?? null);
const results = computed(() =>
  (['cpu', 'memory'] as Res[])
    .map(resource => ({ resource, result: win.value?.[resource] ?? null }))
    .filter((item): item is { resource: Res; result: Api.Overprovision.Result } => Boolean(item.result))
);
/** the analysis of the recommendation period: the verdict and the recommended Requests and Limits are this one's, whatever window the page shows (an older answer of the platform has only the window) */
const rec = computed(() => props.detail?.recommend ?? win.value);
const recResults = computed(() =>
  (['cpu', 'memory'] as Res[])
    .map(resource => ({ resource, result: rec.value?.[resource] ?? null }))
    .filter((item): item is { resource: Res; result: Api.Overprovision.Result } => Boolean(item.result))
);
const recLabel = computed(() => rec.value?.label ?? '');
const times = computed(() => (props.basis === 'total' ? Math.max(props.detail?.replicas ?? 1, 1) : 1));

/** the module the figures are of, for the "问 AI" beside each of them */
const asked = computed(() =>
  props.detail ? { moduleId: props.detail.module_id, moduleName: props.detail.name } : null
);
const fmt = (resource: string, value: number | null | undefined) =>
  resource === 'memory' ? formatBytes(value, 2) : formatCores(value, 2);
/** a figure that was measured or worked out: rounded for reading (what the Pod spec says goes through fmt and amountText, as set) */
const round = (resource: string, value: number | null | undefined) =>
  resource === 'memory' ? roundedBytes(value) : roundedCores(value);
const resName = (resource: string) => (resource === 'cpu' ? p('sectionCpu') : p('sectionMemory'));

const statusType: Record<string, 'default' | 'error' | 'warning' | 'success' | 'info'> = {
  risk: 'error',
  under: 'error',
  over: 'warning',
  limited: 'info',
  ok: 'success',
  unknown: 'default'
};
const levelType: Record<string, 'default' | 'warning' | 'success'> = {
  high: 'success',
  medium: 'warning',
  low: 'default'
};
const riskType: Record<string, 'default' | 'error' | 'warning' | 'success'> = {
  high: 'error',
  medium: 'warning',
  low: 'success'
};

// ---- OOM: the number of times a container was killed for memory, and nothing else of it

const oomSource = computed(() => props.detail?.queries.find(query => query.kind === 'oom') ?? null);
const oomKills = computed(() => {
  const memory = win.value?.memory;
  if (!oomSource.value || oomSource.value.error || !memory) return null;
  return props.detail?.oom?.configured ? props.detail.oom.kills : memory.oom_kills;
});
/** the working set at the time of the kill, when the module has that metric and a kill happened */
const oomWorkingSet = computed(() => {
  const memory = win.value?.memory;
  return memory && memory.oom_working_set > 0 ? memory.oom_working_set : 0;
});

// ---- the card wall

/** why a metric of the module has no figure: it is not set up on the module, or its query answered nothing */
function whyMissing(kind: string) {
  const query = props.detail?.queries.find(item => item.kind === kind);
  if (!query) return p('metricNotSetUp', { kind });
  return reasonText(query.error) || undefined;
}

/** the share of the request that is used, as a figure that stays readable: above 200% it says so instead of a number of thousands */
function rateText(rate: number | null) {
  if (rate === null) return '-';
  return rate > 2 ? '> 200%' : formatPercent(rate, 0);
}

// ---- the replicas: the ones the cluster has now, and the plan for them (the Pod keeps its Requests, the replicas move)

const caliber = ref<Caliber>('all');
const repView = computed(() => replicaView(props.detail, caliber.value));
/** one colour for one meaning, in the cards, the tags and the table: see utils/overprovision-replicas */
const LEVEL_TAG: Record<Level, 'success' | 'warning' | 'error' | 'info'> = {
  ok: 'success',
  warn: 'warning',
  bad: 'error',
  info: 'info'
};
const LEVEL_CARD: Record<Level, 'good' | 'warn' | 'danger' | 'info'> = {
  ok: 'good',
  warn: 'warn',
  bad: 'danger',
  info: 'info'
};
/** what the plan says of the replicas, in words, and its colour */
const replicaAdjust = computed<{ text: string; level: Level }>(() => {
  const view = repView.value;
  if (!view || view.recommended <= 0) return { text: p('repNoPlan'), level: 'info' };
  if (view.direction === 'unknown' || view.current <= 0) return { text: p('repUnknown'), level: 'info' };
  const level = directionLevel(view.direction);
  if (view.direction === 'out') return { text: p('repOut', replicaDeltaParts(view)), level };
  if (view.direction === 'in') return { text: p('repIn', replicaDeltaParts(view)), level };
  return { text: p('repSame'), level };
});

const wall = computed<WallCard[]>(() => {
  const d = props.detail;
  if (!d) return [];
  const cards: WallCard[] = [];
  const coefficients = d.coefficients;
  // OOM: how many times a container was killed for memory in the window, and what the working set was then
  cards.push({
    key: 'oom',
    label: p('oomCount'),
    help: p('oomCountHelp'),
    value: oomKills.value === null ? '-' : formatDecimal(oomKills.value, 0),
    sub: oomKills.value === null ? reasonText(oomSource.value?.error) || p('oomNoSource') : undefined,
    level: oomKills.value === null ? 'neutral' : oomKills.value > 0 ? 'danger' : 'good',
    ask: oomKills.value === 0 ? undefined : { kind: 'runtime' }
  });
  const oom = d.oom;
  if (oom?.configured && oomKills.value !== null) {
    const moments = oom.events.map(event => formatDateTime(event.ts * 1000));
    cards.push({
      key: 'oomTimes',
      label: p('oomTimes'),
      help: p('oomTimesHelp'),
      value: moments[0] ?? '-',
      sub: moments.length
        ? p('oomTimesSub', { n: oom.moments, list: moments.slice(0, 3).join(' · ') })
        : p('oomTimesNone'),
      level: moments.length ? 'danger' : 'good'
    });
    cards.push({
      key: 'oomScore',
      label: p('oomScore'),
      help: p('oomScoreHelp', { weight: formatPercent(oom.weight, 0) }),
      value: oom.score_on ? formatDecimal(oom.score, 0) : '-',
      sub: oom.score_on ? p('oomScoreSub', { weight: formatPercent(oom.weight, 0) }) : p('oomScoreOff'),
      level: !oom.score_on ? 'neutral' : oom.score < 60 ? 'danger' : oom.score < 90 ? 'warn' : 'good',
      ask: oom.score_on ? { kind: 'metric', variant: 'score' } : { kind: 'strategy', variant: 'off' }
    });
  }
  const prot = oom?.protection;
  if (prot)
    cards.push({
      key: 'oomProtection',
      label: p('oomProtection'),
      help: p('oomProtectionHelp'),
      value: round('memory', prot.floor),
      sub: p('oomProtectionSub', {
        n: formatDecimal(prot.kills, 0),
        ws: round('memory', prot.working_set),
        up: prot.uplift,
        raised: prot.floor_raised ? p('oomProtectionRaised') : p('oomProtectionKept')
      }),
      level: prot.floor_raised ? 'danger' : 'warn',
      ask: { kind: 'metric' }
    });
  if (oomKills.value !== null && oomKills.value > 0) {
    cards.push({
      key: 'oomWs',
      label: p('oomWorkingSet'),
      help: p('oomWorkingSetHelp'),
      value: oomWorkingSet.value > 0 ? round('memory', oomWorkingSet.value * times.value) : '-',
      sub: oomWorkingSet.value > 0 ? undefined : whyMissing('oom_working_set'),
      level: 'danger'
    });
  }
  // the replicas now are the cluster's (Prometheus reads what Kubernetes has): where and when they were measured, and the fewest and the most of the period are written
  // beside the number, so a figure that differs from another page is explained by the figure itself
  const view = repView.value;
  const at = view?.at ? formatDateTime(view.at * 1000) : '';
  const subLines: string[] = [];
  // what the workload is set to and what runs are told apart: a Pod that is starting or failing is not ready, and no history of Prometheus is counted into either
  const ready = view?.from === 'kubernetes' && view.ready >= 0 ? view.ready : null;
  const abnormal = view?.from === 'kubernetes' ? (d.replicas_abnormal ?? 0) : 0;
  if (d.replicas && view?.from === 'stored') subLines.push(p('replicasStored', { time: at }));
  else if (d.replicas && view?.from === 'kubernetes') {
    if (abnormal > 0) subLines.push(p('replicasNotReady', { n: abnormal }));
    if (d.replicas_updating) subLines.push(p('replicasRolling', { n: d.replicas_pods ?? 0 }));
    subLines.push(p('replicasFromK8s', { time: at }));
  } else if (d.replicas && view?.from === 'estimated') {
    subLines.push(p('replicasEstimated', { latest: d.replicas_latest ?? 0 }));
    if (d.replicas_why) subLines.push(p(`replicasWhy_${d.replicas_why}`));
  } else if (d.replicas) {
    subLines.push(p('replicasFromProm', { time: at }));
    if (d.replicas_why) subLines.push(p(`replicasWhy_${d.replicas_why}`));
  } else subLines.push(p('replicasNone'));
  if (d.replicas && view && view.max > 0 && view.min > 0)
    subLines.push(
      view.min === view.max
        ? p('replicasRangeSame', { n: view.max })
        : p('replicasRange', { min: view.min, max: view.max })
    );
  cards.push({
    key: 'replicas',
    label: ready === null ? p('configReplicas') : p('replicasDesiredReady'),
    help: p('replicasHelp'),
    value: !d.replicas ? '-' : ready === null ? String(d.replicas) : `${d.replicas} / ${ready}`,
    sub: subLines.join(' · '),
    level: !d.replicas
      ? 'neutral'
      : view?.from === 'stored' || view?.from === 'estimated' || abnormal > 0
        ? 'warn'
        : 'neutral',
    ask:
      ready !== null && d.replicas && ready !== d.replicas
        ? { kind: 'runtime', variant: 'replicaGap', params: { target: d.replicas, ready } }
        : { kind: 'runtime' }
  });
  // the capacity reserve coefficient of the module, as module management has it (it is not written here): a recommendation is the need divided by it
  if (coefficients)
    cards.push({
      key: 'capacityReserve',
      label: p('coefReserveCard'),
      help: p('coefReserveCardHelp'),
      value: coefficients.capacity_reserve_set
        ? formatDecimal(coefficients.capacity_reserve, 2)
        : p('coefReserveUnset'),
      sub: p('coefReserveCardSub'),
      level: 'info',
      ask: { kind: 'setting', missing: !coefficients.capacity_reserve_set }
    });
  if (view && view.recommended > 0)
    cards.push({
      key: 'recReplicas',
      label: p('recReplicas'),
      help: p('recReplicasHelp'),
      value: String(view.recommended),
      sub: replicaAdjust.value.text,
      level: LEVEL_CARD[replicaAdjust.value.level],
      ask: { kind: 'metric' }
    });
  for (const { resource, result: r } of results.value) {
    const name = resName(resource);
    const used = props.basis === 'total' && r.total ? r.total.p95 : r.usage.p95;
    // all the replicas together: what Prometheus summed (the Pods in the sum are not always the ready replicas), else one Pod times the ready replicas
    const reserved = props.basis === 'total' && r.request_total > 0 ? r.request_total : r.request * times.value;
    const known = reserved > 0;
    const left = reserved - used;
    const rate = known ? used / reserved : null;
    // the share of the Requests the P95 takes is judged by the band of the P95: under it is more than needed, over it is too little
    const band = props.detail?.params?.p95 ?? { low: 0.8, high: 0.9 };
    const noRequest = whyMissing(resource === 'cpu' ? 'k8s_cpu_requests' : 'k8s_mem_requests') || p('noRequestFigure');
    cards.push({
      key: `${resource}Used`,
      label: `${name} ${p('usedP95')}`,
      help: p('usedHelp'),
      value: round(resource, used),
      level: 'info'
    });
    cards.push({
      key: `${resource}Left`,
      label: `${name} ${p('available')}`,
      help: p('availableHelp'),
      value: known ? round(resource, Math.max(left, 0)) : '-',
      sub: !known ? noRequest : left < 0 ? p('belowUse') : undefined,
      level: !known ? 'neutral' : left < 0 ? 'danger' : 'good'
    });
    cards.push({
      key: `${resource}Rate`,
      label: `${name} ${p('utilization')}`,
      help: p('utilizationHelp'),
      value: rateText(rate),
      sub: known ? undefined : noRequest,
      level: rate === null ? 'neutral' : rate > band.high ? 'danger' : rate < band.low ? 'warn' : 'good',
      ask: { kind: 'metric', variant: 'ratio' }
    });
  }
  return cards;
});

// ---- the table of the Requests and Limits: what they are now (Prometheus), and what the use supports for one Pod and for all the replicas

interface RecRow {
  key: string;
  label: string;
  resource: Res;
  /** one Pod: the figure now (0 = none) and the figure the use supports (0 = none) */
  current: number;
  recommended: number;
  /** the figure now of all the Pods together as Prometheus has it (0 = not known), and how many Pods the total is of */
  currentTotal: number;
  pods: number;
  /** the verdict of the analysis, for a Requests row (a Limits row has none of its own) */
  status: Api.Overprovision.Status | null;
  /** why there is no current figure, or no recommendation */
  whyNoCurrent?: string;
  whyNoRecommended?: string;
}
const replicas = computed(() => Math.max(props.detail?.replicas ?? 0, 0));
const recRows = computed<RecRow[]>(() => {
  const rows: RecRow[] = [];
  for (const resource of ['cpu', 'memory'] as Res[]) {
    const r = rec.value?.[resource];
    if (!r) continue;
    const none =
      r.suggested > 0 ? undefined : r.reasons.map(reason => p(`reason_${reason}`)).join(' ') || p('suggestedNone');
    rows.push({
      key: `${resource}-req`,
      label: resource === 'cpu' ? p('cpuRequests') : p('memRequests'),
      resource,
      current: r.request,
      recommended: r.suggested,
      currentTotal: r.request_total ?? 0,
      pods: podsOf(r.request, r.request_total, replicas.value),
      status: r.status,
      whyNoCurrent:
        r.request > 0 ? undefined : whyMissing(resource === 'cpu' ? 'k8s_cpu_requests' : 'k8s_mem_requests'),
      whyNoRecommended: none
    });
    rows.push({
      key: `${resource}-lim`,
      label: resource === 'cpu' ? p('cpuLimits') : p('memLimits'),
      resource,
      current: r.limit,
      recommended: r.suggested_limit,
      currentTotal: r.limit_total ?? 0,
      pods: podsOf(r.limit, r.limit_total, replicas.value),
      status: null,
      whyNoCurrent: r.limit > 0 ? undefined : whyMissing(resource === 'cpu' ? 'k8s_cpu_limits' : 'k8s_mem_limits'),
      whyNoRecommended: none
    });
  }
  return rows;
});
/** the figures are the ones of the spec and of the platform, as they are: the Requests of 4 cores is "4 cores", never "5" */
const cellNow = (row: RecRow) => amountText(row.resource, row.current);
const cellRec = (row: RecRow) => shownAmount(row.resource, row.recommended);

/** how the figure now stands against the recommended one: how much of it is more (or less) than the use needs, and the share of the figure that is */
interface AdjustCell {
  text: string;
  type: 'default' | 'success' | 'warning' | 'error' | 'info';
}
function cellAdjust(row: RecRow, value = row.recommended, byVerdict = true): AdjustCell {
  const a = adjustmentOf(row.current, value, row.resource);
  if (!a) return { text: '-', type: 'default' };
  const amount = tableAmount(row.resource, a.amount) + ' (' + formatPercent(a.share, 1) + ')';
  if (byVerdict && row.status === 'limited') return { text: p('adjLimited'), type: 'info' };
  if (a.direction === 'same') return { text: p('adjSame'), type: 'success' };
  if (row.status === null)
    return a.direction === 'over'
      ? { text: p('adjLimitsLower', { amount }), type: 'warning' }
      : { text: p('adjLimitsRaise', { amount }), type: 'error' };
  if (byVerdict && row.status === 'ok')
    return a.direction === 'over'
      ? { text: p('adjOkCouldGive', { amount }), type: 'success' }
      : { text: p('adjOkAbove', { amount }), type: 'success' };
  return a.direction === 'over'
    ? { text: p('adjOver', { amount }), type: 'warning' }
    : { text: p('adjUnder', { amount }), type: 'error' };
}

/** where the P90, the P95 and the P99 of the use stand against the Requests, with the range that is reasonable for each: the figures the verdict is made of */
const shareLines = computed(() => {
  const params = props.detail?.params;
  return recResults.value
    .filter(item => item.result.shares)
    .map(item => {
      const sh = item.result.shares as Api.Overprovision.Usage;
      const range = (b?: Api.Overprovision.Band) =>
        b ? `${formatDecimal(b.low * 100, 0)}%–${formatDecimal(b.high * 100, 0)}%` : '-';
      return {
        key: item.resource,
        name: p('usageRatio', { name: resName(item.resource) }),
        sustain: item.result.sustained ? item.result.sustain_minutes : 0,
        values: (['p90', 'p95', 'p99'] as const).map(k => ({
          label: k.toUpperCase(),
          ratio: formatPercent(sh[k], 0),
          equation:
            k.toUpperCase() +
            ' · ' +
            amountText(item.resource, (item.result.sustained ?? item.result.usage)[k]) +
            ' ÷ ' +
            amountText(item.resource, item.result.request) +
            ' (Requests) × 100% ≈ ' +
            formatPercent(sh[k], 1)
        })),
        text: p('shareLine', {
          name: resName(item.resource),
          p90: shareText(sh.p90),
          p95: shareText(sh.p95),
          p99: shareText(sh.p99),
          r90: range(params?.p90),
          r95: range(params?.p95),
          r99: range(params?.p99)
        })
      };
    });
});

/** the recommendation of a resource written as a calculation (the divisors are the coefficients of the module, or the system's where the module sets none) */
function formulaOf(result: Api.Overprovision.Result | null | undefined): FormulaLine[] {
  const params = props.detail?.params;
  if (!result || !params) return [];
  const w = (key: string) => p(key);
  return recommendationLines(result, params, {
    requests: w('formulaRequests'),
    limits: w('formulaLimits'),
    recommended: w('formulaRecommended'),
    withFigures: w('formulaWithFigures'),
    floorOom: w('formulaFloorOom'),
    floorThrottle: w('formulaFloorThrottle'),
    coefSource: w('formulaCoefSource'),
    headroom: w('formulaHeadroom'),
    requestHeadroom: w('formulaRequestHeadroom'),
    use: ''
  });
}

/**
 * The "?" beside an adjustment: what the word means, how the figure is worked out with the numbers put into it, the units and where the data comes from. The
 * figure is the one of the row, so "over-provisioned 300 mCPU" is explained by its own 4 cores, its 3.7 cores and the use that gave them.
 */
function adjustHelp(row: RecRow): string[] {
  const a = adjustmentOf(row.current, row.recommended, row.resource);
  const meaning =
    row.status === null
      ? 'limits'
      : row.status === 'limited'
        ? 'limited'
        : row.status === 'unknown'
          ? 'ok'
          : row.status;
  const lines = [p(`adjHelpMeaning_${meaning}`)];
  if (a && a.direction !== 'same')
    lines.push(
      p('adjHelpFormula', {
        now: cellNow(row),
        rec: cellRec(row),
        gap: shownAmount(row.resource, a.amount),
        share: formatPercent(a.share, 1)
      })
    );
  const share = shareLines.value.find(line => line.key === row.resource);
  if (share) lines.push(share.text);
  lines.push(p('adjHelpUnits'), p('adjHelpSource', { period: recLabel.value }));
  return lines;
}

// ---- the two ways, each in a block of its own: for every item the figure now, what each percentile asks of it alone, the three together and the adjustment of the caliber chosen

/** the caliber chosen: the three percentiles together (the largest need decides) or one of them alone */

// the page opens at the basis of the module: the percentile its recommendation mode rests on (MAX when it sets none)
watch(
  () => [props.detail?.module_id, props.detail?.caliber],
  () => {
    const basis = props.detail?.caliber;
    caliber.value = basis === 'P90' || basis === 'P95' || basis === 'P99' ? basis : 'all';
  },
  { immediate: true }
);
/** the resource class and the pool at the basis the page is switched to ("all" is MAX) */
const nodeShown = computed(() => {
  const node = props.detail?.node;
  if (!node) return null;
  return node.by_caliber?.[caliber.value === 'all' ? 'MAX' : caliber.value] ?? node;
});
/** the resource class of the module and the node pool recommended for it, in the words of the page */
const poolLine = computed(() => {
  const choice = nodeShown.value?.pools;
  if (!choice) return p('nodePool_none');
  const pool = choice.pool;
  if (!pool) return p(`nodePool_${choice.code}`, { kind: choice.class ? t(`page.resourceClass.${choice.class}`) : '' });
  const nodes = pool.matched_nodes;
  // the labels that select the nodes of the pool: the Node Selector a Pod is put on it with
  const labels =
    Object.entries(pool.node_selector ?? {})
      .map(([key, value]) => `${key}=${value}`)
      .join(', ') || '-';
  return nodes === undefined
    ? p('nodePool_picked', { name: pool.name, labels })
    : p('nodePool_pickedNodes', { name: pool.name, labels, n: nodes });
});
/** the class and the pool in one line, for the question about them */
const nodeLine = computed(() => {
  const kind = nodeShown.value?.pools?.class;
  return [kind ? t(`page.resourceClass.${kind}`) : '', poolLine.value].filter(Boolean).join(' · ');
});
const CALIBERS = ['P90', 'P95', 'P99'] as const;
const caliberOptions = computed(() => [
  { label: p('caliberAll'), value: 'all' as Caliber },
  ...CALIBERS.map(name => ({ label: name, value: name as Caliber }))
]);
const COLUMNS: Caliber[] = ['P90', 'P95', 'P99', 'all'];

/** the window of the calculation: the basis of the way that was asked for */
const basisVisible = ref(false);
const basisScheme = ref<'replicas' | 'config'>('replicas');
function openBasis(scheme: 'replicas' | 'config') {
  basisScheme.value = scheme;
  basisVisible.value = true;
}
const loadProfile = computed(() => (props.detail?.recommend ?? props.detail?.windows[0])?.load_profile ?? null);
const replicaPlan = computed(() => (props.detail?.recommend ?? props.detail?.windows[0])?.replica_plan ?? null);
const job = shallowRef<Awaited<ReturnType<typeof fetchReplicaAnalysis>>['data']>();
const trial = shallowRef<Api.Rule.ReplicaGuard>();
const busy = ref(false);
const guardFailed = ref(false);
const recent = shallowRef<Awaited<ReturnType<typeof fetchRecentUsage>>['data']>();
const readingUsage = ref(false);
let usageSeq = 0;
async function loadUsage() {
  const id = props.detail?.module_id;
  const token = ++usageSeq;
  recent.value = undefined;
  readingUsage.value = Boolean(id);
  if (!id) return;
  try {
    const { data } = await fetchRecentUsage(id);
    if (token === usageSeq) recent.value = data;
  } finally {
    if (token === usageSeq) readingUsage.value = false;
  }
}
function refreshPanel() {
  loadUsage();
  loadGuard();
}
let seq = 0;
async function loadGuard(preview = false) {
  const n = ++seq;
  trial.value = undefined;
  guardFailed.value = false;
  if (!props.detail?.module_id) return;
  busy.value = true;
  try {
    const { data } = await fetchReplicaAnalysis(props.detail?.module_id, preview);
    if (n !== seq) return;
    guardFailed.value = !data;
    if (!data) return;
    if (preview && data.guard) trial.value = data.guard;
    else job.value = data;
  } finally {
    if (n === seq) busy.value = false;
  }
}
watch(
  () => props.detail,
  () => {
    job.value = undefined;
    refreshPanel();
  },
  { immediate: true }
);

const gr = (key: string) => t(`page.rule.guard.${key}`);
const evidence = computed(() => trial.value ?? (job.value ? job.value.guard : props.detail?.replica_guard));
const windows = computed(() => planWindows(evidence.value, recent.value?.windows, recent.value?.samples));
const hasGuardRows = computed(() => windows.value.some(slot => slot.rows.some(w => !w.issue)));
const guardNote = computed(() => {
  const g = evidence.value;
  if (!g?.settings.mode) return gr('historyOnly');
  if (g.issue) return gr(g.issue);
  return (
    [
      ...new Set(
        windows.value
          .flatMap(slot =>
            slot.rows.map(w =>
              w.issue ? gr(['coverage', 'request'].includes(w.issue) ? w.issue + 'Issue' : w.issue) : ''
            )
          )
          .filter(Boolean)
      )
    ].join(' · ') || gr('waiting')
  );
});
const calculationKey = computed(() => {
  const c = job.value?.guard?.settings ?? evidence.value?.settings;
  return c ? profileKey(c.profile, c.mode, Boolean(c.cpu_alarm || (c.memory && c.memory_alarm))) : '';
});
const selectedLong = computed(() => {
  const plan = replicaPlan.value;
  return caliber.value === 'all' ? plan : plan?.by_caliber?.[caliber.value];
});
const chosenName = computed(() => (caliber.value === 'all' ? 'MAX' : caliber.value));

const basisCount = computed(() => selectedLong.value?.current ?? repView.value?.current ?? 0);
const basisMismatch = computed(
  () =>
    basisCount.value > 0 &&
    ((recent.value?.replicas != null && recent.value.replicas !== basisCount.value) ||
      (repView.value?.from === 'kubernetes' &&
        (repView.value.ready !== basisCount.value || props.detail?.replicas_updating)) ||
      (repView.value?.from === 'estimated' && props.detail?.replicas_latest !== basisCount.value))
);
// A new observation can invalidate the step illustrated by the cached analysis.
const snapshotMismatch = computed(() => {
  const g = job.value?.guard;
  return Boolean(
    g?.version &&
    ((g.published && g.published !== selectedLong.value?.needed) ||
      (job.value?.mode === 2 && g.hold && selectedLong.value && selectedLong.value.needed < basisCount.value))
  );
});
const snapshotResources = computed(() => {
  const spec = job.value?.published_spec;
  if (!spec) return '';
  const cpu = (n?: number) => (n ? formatCores(n / 1000, 3) : p('unchangedSpec'));
  const memory = (n?: number) => (n ? formatBytes(n, 2) : p('unchangedSpec'));
  return [
    { name: resName('cpu'), request: cpu(spec.cpu_milli), limit: cpu(spec.cpu_limit_milli) },
    { name: resName('memory'), request: memory(spec.memory_bytes), limit: memory(spec.memory_limit_bytes) }
  ];
});
const targetLines = computed(() =>
  Object.fromEntries(
    COLUMNS.map(c => {
      const plan = c === 'all' ? replicaPlan.value : replicaPlan.value?.by_caliber?.[c];
      if (!plan?.needed || !plan.resources.length) return [c, []];
      const lines: string[] = [];
      for (const r of plan.resources) {
        const res = r.resource as Res;
        const amount = (n: number) => amountText(res, n);
        const name = resName(res);
        for (const part of r.parts ?? []) {
          if (part.counted)
            lines.push(
              name +
                ' ' +
                part.name +
                ' · ' +
                amount(part.total) +
                ' ÷ (' +
                amount(r.request) +
                ' × ' +
                formatPercent(part.target, 1) +
                ') ≈ ' +
                formatDecimal(part.needed, 3)
            );
        }
        if (r.limit_needed > 0) {
          const peak = r.parts?.find(part => part.name === (c === 'all' ? 'P99' : c));
          const threshold = props.detail?.params?.peak_near_limit;
          const formula =
            peak?.raw != null && threshold
              ? amount(peak.raw) + ' ÷ (' + amount(r.limit) + ' × ' + formatPercent(threshold, 1) + ') ≈ '
              : '';
          lines.push(name + ' Limits · ' + formula + formatDecimal(r.limit_needed, 3));
        }
        lines.push(name + ' · ' + p('roundedDemand') + ' → ' + p('repCount', { n: r.needed }));
      }
      lines.push('max(' + plan.resources.map(r => resName(r.resource) + ' ' + r.needed).join(', ') + ') = ' + plan.raw);
      if (plan.limits) lines.push(p('replicaBounds', { min: plan.limits.min || '—', max: plan.limits.max || '—' }));
      for (const code of plan.reasons ?? []) if (code !== 'replicas_step') lines.push(p('reason_' + code));
      lines.push(p('mergedTarget') + ' · ' + p('repCount', { n: plan.needed }));
      return [c, lines];
    })
  )
);
const pace = computed(() =>
  readingUsage.value || basisMismatch.value || snapshotMismatch.value
    ? null
    : paceExample(selectedLong.value ?? undefined)
);
const targetExplanation = computed(() => {
  const plan = selectedLong.value;
  if (!plan?.needed || !plan.resources.length) return '';
  const demands = plan.resources.map(r => resName(r.resource) + ' ' + r.needed).join(', ');
  const raw = Math.max(...plan.resources.map(r => r.needed));
  return (
    chosenName.value +
    ' · ' +
    p('maxDemand') +
    ' max(' +
    demands +
    ') = ' +
    p('repCount', { n: raw }) +
    (raw !== plan.needed ? ' → ' + p('constrained', { n: plan.needed }) : '')
  );
});
const comparison = computed(() =>
  selectedLong.value ? planComparison(selectedLong.value.needed, evidence.value, selectedLong.value.limits) : null
);
type Slot = ReturnType<typeof planWindows>[number];
function slotLabel(slot: Slot) {
  return slot.minutes ? slot.minutes + gr('mean') : gr('samplesLabel');
}
function observation(slot: Slot, resource: string, config = false) {
  const w = slot.observations.find(x => x.resource === resource);
  if (!w) return '—';
  const total = !config && props.basis === 'total';
  const amount = total ? w.total : w.pod;
  const format = (v: number) => tableAmount(resource as Res, v);
  if (amount != null) return format(amount);
  if (config) return '—';
  const alternate = total ? w.pod : w.total;
  return alternate == null ? '—' : p(total ? 'basisPod' : 'basisTotal') + ' ' + format(alternate);
}
function slotCell(item: PlanRow, slot: Slot, explain = false) {
  if (item.key === 'final') {
    if (explain) {
      const rows = slot.rows.filter(w => !w.issue);
      if (!rows.length) return slotHint(slot, false).join(' · ');
      return [
        gr(trial.value ? 'trial' : 'jobDemand'),
        ...rows.map(
          w =>
            (w.resource === 'cpu' ? 'CPU' : t('page.forecast.explain.field_memory')) +
            ' ' +
            (w.need || '—') +
            ' → ' +
            (w.confirmed || gr('noTrigger'))
        ),
        ...slotHint(slot, false)
      ].join(' · ');
    }
    if (slot.confirmed) return String(slot.confirmed);
    if (!evidence.value?.settings.mode || (slot.minutes && !evidence.value.settings.short)) return p('excluded');
    return slot.rows.some(w => !w.issue) ? p('idleGuard') : '—';
  }
  if (item.row?.status === null) {
    if (!slot.minutes) return p('excluded');
    const row = item.row;
    const w = slot.observations.find(x => x.resource === row.resource);
    const stats = limitObservation(w, false, row.current);
    if (!stats) return explain ? p('noLimit') : '—';
    const format = (v: number) => (row.resource === 'cpu' ? formatCores(v, 2) : formatBytes(v, 2));
    const first =
      stats.mean != null
        ? p('limitMean', { value: format(stats.mean) })
        : stats.used != null
          ? p('usageMean', { value: format(stats.used) })
          : p('noLimit');
    const note =
      stats.share != null
        ? p(stats.mean != null ? 'meanShare' : 'currentShare', { ratio: formatPercent(stats.share, 1) })
        : stats.mean == null
          ? p('noLimit')
          : '';
    if (explain)
      return [p('basisPod'), first, w?.limit_total != null ? p('basisTotal') + ' · ' + format(w.limit_total) : '', note]
        .filter(Boolean)
        .join(' · ');
    return stats.mean != null ? tableAmount(row.resource, stats.mean) : '—';
  }
  const resource = item.row?.resource ?? (item.key === 'need-cpu' ? 'cpu' : 'memory');
  if (slot.minutes || slot.observations.length) {
    const value = observation(slot, resource, Boolean(item.row));
    return !slot.minutes && value === '—' ? p('incompleteSample') : value;
  }
  const w = slot.rows.find(x => x.resource === resource);
  if (!w || w.issue) return '—';
  if (!item.row) return w.need ? p('repCount', { n: w.need }) : gr('noTrigger');
  const used = planUsage(w, evidence.value?.current ?? 0, false);
  if (used === null) return '—';
  return tableAmount(resource as Res, used);
}
function jobDemand(item: PlanRow, slot: Slot) {
  if (item.row || !item.key.startsWith('need-')) return '';
  const w = slot.rows.find(x => item.key === 'need-' + x.resource);
  if (!w || w.issue) return '';
  const total = w.resource === 'cpu' ? formatCores(w.usage, 3) : formatBytes(w.usage, 2);
  return (
    gr(trial.value ? 'trialTotal' : 'jobTotal') +
    ' ' +
    total +
    ' → ' +
    (w.need ? p('repCount', { n: w.need }) : gr('noTrigger'))
  );
}
function slotHint(slot: Slot, config: boolean) {
  const lines = [config ? p('usageLimitHelp') : gr('needHint')];
  if (!slot.minutes) lines.unshift(p('sampleHelp'));
  for (const w of slot.observations) {
    const name = w.resource === 'cpu' ? 'CPU' : t('page.forecast.explain.field_memory');
    const points = !config && props.basis === 'total' ? w.total_points : w.pod_points;
    lines.push(name + ' · ' + (points ? gr('samples') + ' ' + points + ' / ' + w.step + 's' : gr('noUsage')));
  }
  if (slot.rows.length) lines.push(gr(trial.value ? 'trial' : 'jobDemand'));
  for (const w of slot.rows) {
    const name = w.resource === 'cpu' ? 'CPU' : t('page.forecast.explain.field_memory');
    if (w.issue) {
      lines.push(name + ' · ' + gr(['request', 'coverage'].includes(w.issue) ? w.issue + 'Issue' : w.issue));
      continue;
    }
    const amount = (v: number) => (w.resource === 'cpu' ? formatCores(v, 3) : formatBytes(v, 2));
    lines.push(
      name + ' · ' + gr('usage') + ' ' + amount(w.usage) + ' · ' + gr('samples') + ' ' + w.points + ' / ' + w.step + 's'
    );
    lines.push(
      gr('request') +
        ' ' +
        amount(w.request) +
        ' / ' +
        w.target +
        '%' +
        (w.threshold ? ' · ' + gr('alarm') + ' ' + amount(w.threshold) : '')
    );
    if (w.recent?.length)
      lines.push(t('page.rule.guard.rounds', { n: w.recent.length, total: evidence.value?.settings.confirm }));
  }
  return lines;
}
const basisAvailable = computed(() => Boolean(replicaPlan.value?.resources?.length));

interface PlanRow {
  key: string;
  label: string;
  now: string;
  cells: Record<Caliber, string>;
  /** the percentile whose figure decides the row (a Requests row) */
  decides: string;
  adjust: AdjustCell;
  strong: boolean;
  /** the Requests or Limits row the "?" of the adjustment explains */
  row?: RecRow;
  /** what the figures of the row are made of, one line each (the Requests of P90, P95 and P99 with their margin, the Limits): shown in the "?" of the row, not in the table */
  basisLines?: string[];
}
/** what a row of one of the two ways shows, as the value of a question about it */
const rowValue = (row: PlanRow) =>
  [
    p('compactUnits'),
    `${p('colCurrent')} ${row.now}`,
    ...COLUMNS.map(c => `${c === 'all' ? p('caliberAllColumn') : p('colByPercentile', { c })} ${row.cells[c]}`),
    row.adjust.text !== '-' ? `${p('colAdjust')} ${row.adjust.text}` : ''
  ]
    .filter(Boolean)
    .join('; ');
const cellsOf = (fn: (c: Caliber) => string): Record<Caliber, string> => ({
  all: fn('all'),
  P90: fn('P90'),
  P95: fn('P95'),
  P99: fn('P99')
});

/** the way where the replicas change: what each percentile asks of the replicas for the CPU and for the memory, and the count the three together and the bounds of the module give */
const replicaRows = computed<PlanRow[]>(() => {
  const plan = replicaPlan.value;
  const view = repView.value;
  if (!plan || !view) return [];
  const planOf = (c: Caliber) => (c === 'all' ? plan : (plan.by_caliber?.[c] ?? null));
  const count = (n?: number) => (n && n > 0 ? String(n) : '—');
  const rows: PlanRow[] = [];
  // CPU and memory each ask for a number of replicas; the recommendation is the larger of the two, so the one that asks for fewer cannot leave the other short
  for (const resource of ['cpu', 'memory'] as Res[]) {
    if (!plan.resources.some(r => r.resource === resource)) continue;
    const request = plan.resources.find(r => r.resource === resource)?.request || rec.value?.[resource]?.request || 0;
    const need = selectedLong.value?.resources.find(r => r.resource === resource);
    const gap = need && basisCount.value > 0 ? need.needed - basisCount.value : null;
    rows.push({
      key: `need-${resource}`,
      label: resource === 'memory' ? p('memDemand') : p('cpuDemand'),
      // the figure now is the Requests of one Pod, the figure the replicas are worked out against
      now: request > 0 ? tableAmount(resource, request) : '-',
      cells: cellsOf(c => count(planOf(c)?.resources.find(candidate => candidate.resource === resource)?.needed)),
      decides: selectedLong.value?.binding === resource ? caliber.value : '',
      basisLines: need?.parts
        ?.filter(part => part.counted)
        .map(
          part =>
            part.name +
            ' · ' +
            amountText(resource, part.total) +
            ' ÷ (' +
            amountText(resource, request) +
            ' × ' +
            formatPercent(part.target, 1) +
            ') = ' +
            formatDecimal(part.needed, 2)
        ),
      adjust: {
        text: gap == null ? p('noCalculation') : gap > 0 ? '+' + gap : String(gap),
        type: 'default'
      },
      strong: false
    });
  }
  const chosen = planOf(caliber.value);
  let adjust: AdjustCell = { text: p('repNoPlan'), type: 'info' };
  if (chosen && chosen.needed > 0) {
    if (basisCount.value <= 0) adjust = { text: p('repUnknown'), type: 'info' };
    else {
      const delta = chosen.needed - basisCount.value;
      const parts = { n: Math.abs(delta), share: formatPercent(Math.abs(delta) / basisCount.value, 1) };
      const level = directionLevel(delta === 0 ? 'same' : delta > 0 ? 'out' : 'in');
      adjust = {
        text: delta === 0 ? p('repSame') : delta > 0 ? p('repOut', parts) : p('repIn', parts),
        type: LEVEL_TAG[level]
      };
    }
  }
  rows.push({
    key: 'final',
    label: p('mergedTarget'),
    now: count(basisCount.value),
    cells: cellsOf(c => count(planOf(c)?.needed)),
    decides: '',
    adjust,
    strong: true
  });
  return rows;
});

/** the factor of the Limits of a resource: the module's own, else the system's (the same one the platform made the Limits with) */
function limitFactorOf(resource: Res) {
  const params = props.detail?.params;
  const own = resource === 'cpu' ? params?.cpu_limit_factor : params?.memory_limit_factor;
  return own && own > 0 ? own : (params?.limit_factor ?? 0);
}

/**
 * What the Requests or the Limits of a row are made of, one line for each step, for the "?" of the row (the table itself keeps only the figures). Requests: what each of P90, P95
 * and P99 asks of them (the use held over the sustain window, over the share of the Requests it is wanted to take), the margin that share leaves, and the Requests that makes; the one
 * that asks for the most decides. Limits: the P99 of the use of one Pod over the period times the factor, never below the Requests recommended, so the Limits are about the peaks and
 * do not move with the caliber of the Requests.
 */
function basisLinesOf(row: RecRow): string[] {
  const r = rec.value?.[row.resource];
  if (!r) return [];
  if (row.status !== null) {
    const lines = (r.candidates ?? [])
      .filter(c => c.target > 0)
      .map(c =>
        // a share of 100% or more leaves no margin: the use over it is the Requests, and what goes over the Requests for a moment is the Limits'
        p(c.target >= 1 ? 'basisCandidateLineNoMargin' : 'basisCandidateLine', {
          c: c.name,
          use: shownAmount(row.resource, c.use),
          target: formatPercent(c.target, 0),
          need: shownAmount(row.resource, c.needed),
          margin: shownAmount(row.resource, Math.max(c.needed - c.use, 0)),
          rec: shownAmount(row.resource, c.suggested),
          decides: c.decides ? p('basisCandidateDecides') : ''
        })
      );
    return lines.length
      ? [...lines, p('basisRequestsFinal', { rec: shownAmount(row.resource, row.recommended) })]
      : [p('requestBasisAll')];
  }
  const factor = limitFactorOf(row.resource);
  const lines =
    r.usage?.p99 > 0 && factor > 0
      ? [p('limitBasis', { use: shownAmount(row.resource, r.usage.p99), factor: formatDecimal(factor, 2) })]
      : [];
  for (const c of r.candidates ?? []) {
    if (c.suggested_limit > 0) {
      lines.push(p('basisLimitCandidate', { c: c.name, limit: shownAmount(row.resource, c.suggested_limit) }));
    }
  }
  return lines;
}

/** the way where the Pod changes: the Requests and the Limits of a Pod (or of all the replicas, as the page is set) that each percentile asks for alone, and the three together. The
 *  Requests of the CPU and of the memory come first, then the Limits of the CPU and of the memory. */
const configRows = computed<PlanRow[]>(() => {
  const ordered = [...recRows.value].sort((a, b) => Number(a.status === null) - Number(b.status === null));
  return ordered
    .filter(row => row.recommended > 0 || row.current > 0)
    .map<PlanRow>(row => {
      const r = rec.value?.[row.resource];
      const isRequests = row.status !== null;
      const field = isRequests ? 'suggested' : 'suggested_limit';
      const valueOf = (c: Caliber) =>
        c === 'all' ? row.recommended : (r?.candidates?.find(x => x.name === c)?.[field] ?? 0);
      const show = (v: number) => tableAmount(row.resource, v);
      const chosen = valueOf(caliber.value);
      const base = row.current;
      const target = chosen;
      return {
        key: row.key,
        label: row.label,
        now: base > 0 ? tableAmount(row.resource, base) : '—',
        cells: cellsOf(c => (valueOf(c) > 0 ? show(valueOf(c)) : '-')),
        decides: isRequests ? (r?.candidates?.find(x => x.decides)?.name ?? '') : '',
        adjust:
          target > 0 && base > 0
            ? cellAdjust({ ...row, current: base }, target, caliber.value === 'all')
            : { text: p('noCalculation'), type: 'info' },
        strong: false,
        row,
        basisLines: basisLinesOf(row)
      };
    });
});
/** the Pod the replicas are worked out for, as one phrase: the Requests of its CPU and its memory */
const podSpecText = computed(
  () =>
    (['cpu', 'memory'] as Res[])
      .map(resource => {
        const request = rec.value?.[resource]?.request ?? 0;
        return request > 0 ? `${resource === 'cpu' ? 'CPU' : p('sectionMemory')} ${amountText(resource, request)}` : '';
      })
      .filter(Boolean)
      .join(' / ') || '-'
);
const hasPlans = computed(() => replicaRows.value.length > 0 || configRows.value.length > 0);
// Some modules have live metrics but no historical recommendation for one or both resources.
const uncovered = computed(() =>
  (['cpu', 'memory'] as Res[]).filter(
    resource =>
      !replicaRows.value.some(row => row.key === 'need-' + resource) &&
      !configRows.value.some(row => row.row?.resource === resource && row.row.status !== null)
  )
);
/** what to change first: the replicas, or (when they cannot do it) the Pod */
const firstScheme = computed(() => repView.value?.primary ?? 'none');

// ---- the quantiles, with the samples they are made of

interface QRow {
  key: string;
  label: string;
  resource: string;
  u: Api.Overprovision.Usage;
  expected: number;
  /** the request and the limit of what the row is about (one Pod, or all the replicas), from Prometheus; 0 when there is none */
  request: number;
  limit: number;
}
const quantileRows = computed<QRow[]>(() =>
  results.value.flatMap(({ resource, result: r }) => {
    const rows: QRow[] = [];
    rows.push({
      key: `${resource}-pod`,
      label: `${resName(resource)} · ${p('podUsage')}`,
      resource,
      u: r.usage,
      expected: r.expected_points,
      request: r.request,
      limit: r.limit
    });
    if (r.total)
      rows.push({
        key: `${resource}-all`,
        label: `${resName(resource)} · ${p('totalUsage')}`,
        resource,
        u: r.total,
        expected: r.expected_points,
        request: r.request_total > 0 ? r.request_total : r.request * Math.max(props.detail?.replicas ?? 1, 1),
        limit: r.limit_total > 0 ? r.limit_total : r.limit * Math.max(props.detail?.replicas ?? 1, 1)
      });
    return rows;
  })
);
const step = computed(() => props.detail?.queries.find(query => query.step)?.step ?? '');
/**
 * Why a resource has no recommendation although Prometheus answers: the window of the recommendation has too little of the use in it (under the share the platform
 * asks for), which is said with the numbers, so a "-" in the table is not left to be guessed at.
 */
const sparseNotes = computed(() =>
  recResults.value
    .filter(({ result }) => result.suggested <= 0 && result.reasons.includes('coverage_low') && result.usage.points > 0)
    .map(({ resource, result }) => {
      const days = (result.window_minutes / 1440) * result.coverage;
      return p('sparseNote', {
        resource: resName(resource),
        period: recLabel.value,
        step: step.value || '-',
        expected: formatDecimal(result.expected_points, 0),
        points: formatDecimal(result.usage.points, 0),
        share: formatPercent(result.coverage, 0),
        days: formatDecimal(days, 1),
        need: formatPercent(result.coverage_needed ?? props.detail?.params?.coverage_mid ?? 0.5, 0),
        shorter: Math.max(1, Math.floor(days))
      });
    })
);
/** what a row of the percentiles is read against: the Requests, the Limits and the samples */
const quantileContext = (row: QRow) => [
  row.request > 0 ? `Requests ${fmt(row.resource, row.request)}` : '',
  row.limit > 0 ? `Limits ${fmt(row.resource, row.limit)}` : '',
  `${p('points')} ${row.u.points} / ${row.expected}`
];

// ---- the charts: one for each thing the module has set up (its CPU and memory, the heap of its JVM, the metrics of its own ...), and none for what it has not

const podQuantiles = (resource: Res) => {
  const r = win.value?.[resource];
  return r ? { p90: r.usage.p90, p95: r.usage.p95, p99: r.usage.p99 } : null;
};
const totalQuantiles = (resource: Res) => {
  const r = win.value?.[resource];
  return r?.total ? { p90: r.total.p90, p95: r.total.p95, p99: r.total.p99 } : null;
};
const COLORS = {
  usage: '#2080f0',
  request: '#d03050',
  suggested: '#18a058',
  suggestedLimit: '#7fc99a',
  limit: '#f0a020',
  p90: '#8e44ad',
  p95: '#00a3a3',
  p99: '#8d5524'
};
const unitOfResource = (resource: Res) => (resource === 'memory' ? 'bytes' : 'cores');

/** the use of the CPU or the memory of one Pod (or of all the replicas) with the Requests, the recommended Requests, the Limits and the quantiles drawn over it */
function usageChart(chart: Api.Overprovision.Chart, mode: 'pod' | 'total'): ChartSpec {
  const resource = chart.resource;
  const total = mode === 'total';
  const unit = unitOfResource(resource);
  const result = rec.value?.[resource] ?? win.value?.[resource];
  // all the replicas together are the Pods Prometheus summed, not always the ready replicas
  const pods = total
    ? Math.max(result ? podsOf(result.request, result.request_total, chart.replicas) : chart.replicas, 1)
    : 1;
  const figure = (value: number) => (resource === 'memory' ? formatBytes(value, 2) : formatCores(value, 2));
  const limit = (win.value?.[resource]?.limit ?? 0) * pods;
  const q = total ? totalQuantiles(resource) : podQuantiles(resource);
  const suggestedLimit = (rec.value?.[resource]?.suggested_limit ?? 0) * pods;
  const refs: ChartSpec['refs'] = [
    { name: 'Requests', value: chart.request * pods, color: COLORS.request, style: 'dashed', group: 'config' },
    { name: 'Limits', value: limit, color: COLORS.limit, style: 'dashdot', group: 'config' },
    {
      name: p('chartSuggested'),
      value: chart.suggested * pods,
      color: COLORS.suggested,
      style: 'solid',
      group: 'recommend'
    },
    {
      name: p('chartSuggestedLimit'),
      value: suggestedLimit,
      color: COLORS.suggestedLimit,
      style: 'dashdot',
      group: 'recommend'
    },
    ...(q
      ? [
          { name: 'P90', value: q.p90, color: COLORS.p90, style: 'dotted' as const, group: 'percentile' as const },
          { name: 'P95', value: q.p95, color: COLORS.p95, style: 'dotted' as const, group: 'percentile' as const },
          { name: 'P99', value: q.p99, color: COLORS.p99, style: 'dotted' as const, group: 'percentile' as const }
        ]
      : [])
  ];
  const figures: string[] = [];
  if (chart.request > 0) figures.push(`Requests ${figure(chart.request * pods)}`);
  if (chart.suggested > 0) figures.push(`${p('chartSuggested')} ${round(resource, chart.suggested * pods)}`);
  if (limit > 0) figures.push(`Limits ${figure(limit)}`);
  if (suggestedLimit > 0) figures.push(`${p('chartSuggestedLimit')} ${round(resource, suggestedLimit)}`);
  if (q) figures.push(`P90 ${round(resource, q.p90)} · P95 ${round(resource, q.p95)} · P99 ${round(resource, q.p99)}`);
  // two lines that sit on one value hide each other: the figures say so
  if (chart.request > 0 && Math.abs(chart.request - chart.suggested) <= chart.request * 0.01)
    figures.push(p('chartOverlap'));
  return {
    key: `${mode}:${resource}`,
    title: `${resName(resource)} · ${total ? p('totalUsage') : p('podUsage')}`,
    unit,
    lines: [
      {
        name: total ? p('chartTotalUsage') : p('chartUsage'),
        ts: total ? (chart.total_ts ?? []) : chart.ts,
        value: total ? (chart.total ?? []) : chart.value,
        color: COLORS.usage,
        group: 'actual'
      }
    ],
    refs,
    figures: figures.join('  |  ')
  };
}

/** the family of a metric that is drawn together with others: the heap used, committed and maximum of the JVM are one chart, the non-heap ones another; any other metric is a chart of its own */
function familyOf(m: Api.Overprovision.MetricStat): { key: string; title: string } {
  const heap = /^jvm_(heap|nonheap)_(used|committed|max)$/.exec(m.kind);
  if (heap) return { key: `jvm_${heap[1]}`, title: heap[1] === 'heap' ? p('jvmHeapChart') : p('jvmNonHeapChart') };
  return { key: m.key, title: m.name };
}
const unitOfMetric = (m: Api.Overprovision.MetricStat) => {
  const unit = (m.unit || '').toLowerCase();
  return unit === 'cores' || unit === 'bytes' || unit === 'seconds' ? unit : '';
};
const GROUP_ORDER = ['container', 'jvm', 'throttle', 'oom', 'other'];
const metricChartSpecs = computed<ChartSpec[]>(() => {
  const families = new Map<string, ChartSpec>();
  const metrics = [...(props.detail?.metrics ?? [])].sort(
    (a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group)
  );
  for (const m of metrics) {
    if (!m.ts || m.ts.length < 2) continue;
    const family = familyOf(m);
    let spec = families.get(family.key);
    if (!spec) {
      spec = { key: `metric:${family.key}`, title: family.title, unit: unitOfMetric(m), lines: [], refs: [] };
      families.set(family.key, spec);
    }
    spec.lines.push({ name: m.name, ts: m.ts, value: m.value ?? [], group: 'actual' });
  }
  return [...families.values()];
});

const chartSpecs = computed<ChartSpec[]>(() => {
  const charts = props.detail?.charts ?? [];
  const out: ChartSpec[] = charts.map(chart => usageChart(chart, 'pod'));
  for (const chart of charts) if ((chart.total ?? []).length > 0) out.push(usageChart(chart, 'total'));
  return [...out, ...metricChartSpecs.value];
});

// ---- the other metrics the module has set up (the OOM kills are the line at the top, not a metric)

const GROUPS = ['container', 'jvm', 'throttle', 'other'] as const;
const metricGroups = computed(() =>
  GROUPS.map(group => ({
    group,
    items: (props.detail?.metrics ?? []).filter(m => m.group === group)
  })).filter(g => g.items.length)
);
function metricValue(m: Api.Overprovision.MetricStat, value: number) {
  switch (m.unit.toLowerCase()) {
    case 'bytes':
      return roundedBytes(value);
    case 'cores':
      return roundedCores(value);
    case 'seconds':
      return `${formatDecimal(value, 3)} s`;
    default:
      return formatDecimal(value, 3);
  }
}
/** the JVM pressure: the heap share of the window against the threshold of the module, and the score it comes to (their own cards: the OOM kills are not part of it) */
const jvmCards = computed<WallCard[]>(() => {
  const jvm = props.detail?.jvm;
  if (!jvm?.expected) return [];
  const level = !jvm.scored ? 'neutral' : jvm.score <= 0 ? 'danger' : jvm.score < 30 ? 'warn' : 'good';
  return [
    {
      key: 'jvmRatio',
      label: p('jvmRatio'),
      help: p('jvmRatioHelp'),
      value: jvm.ratio ? formatPercent(jvm.ratio, 0) : '-',
      sub: jvm.threshold > 0 ? p('jvmThreshold', { value: formatPercent(jvm.threshold, 0) }) : p('jvmRuleOff'),
      level: !jvm.ratio ? 'neutral' : jvm.threshold > 0 && jvm.ratio >= jvm.threshold ? 'danger' : 'info',
      ask: { kind: 'metric', variant: 'ratio' }
    },
    {
      key: 'jvmScore',
      label: p('jvmScore'),
      help: p('jvmScoreHelp'),
      value: jvm.scored ? formatDecimal(jvm.score, 0) : '-',
      sub: jvm.scored ? undefined : jvm.threshold > 0 ? p('jvmNoHeap') : p('jvmRuleOff'),
      level,
      ask: { kind: 'metric', variant: 'score' }
    }
  ];
});

function metricCards(items: Api.Overprovision.MetricStat[], group: string): WallCard[] {
  const extra = group === 'jvm' ? jvmCards.value : [];
  return [...extra, ...metricCardsOf(items, group)];
}

function metricCardsOf(items: Api.Overprovision.MetricStat[], group: string): WallCard[] {
  return items.map(m => ({
    key: m.key,
    label: m.display ? `${m.name} · ${p('displayOnly')}` : m.name,
    value: m.points ? metricValue(m, m.latest) : '-',
    sub: m.points
      ? `P90 ${metricValue(m, m.p90)} · P95 ${metricValue(m, m.p95)} · P99 ${metricValue(m, m.p99)}`
      : p('metricEmpty'),
    level: !m.points ? 'neutral' : group === 'jvm' ? 'info' : group === 'throttle' && m.latest > 0 ? 'warn' : 'neutral',
    // a measured figure of its own raises no question, unless it has nothing to show or the CPU is being throttled
    ask: !m.points || (group === 'throttle' && m.latest > 0) ? { kind: 'runtime', missing: !m.points } : undefined
  }));
}

// ---- the PromQL that was sent, in the form of Prometheus' own expression browser

/** the name of a metric kind as the metric templates page calls it */
const kindName = (kind: string) => t(`page.datasource.mappings.metric_${kind}` as any, kind);
const promItems = computed<PromqlItem[]>(() =>
  (props.detail?.queries ?? [])
    .filter(q => q.query || q.error)
    .map(q => ({
      name: `${q.name} · ${kindName(q.kind)}${q.display ? ` · ${p('displayOnly')}` : ''}`,
      query: q.query || '-',
      value:
        [
          q.points ? `${p('queryPoints', { step: q.step, n: q.points })}${q.per ? ` · ${p(`per_${q.per}`)}` : ''}` : '',
          q.note ? `⚠ ${reasonText(q.note)}` : ''
        ]
          .filter(Boolean)
          .join(' · ') || undefined,
      error: reasonText(q.error) || undefined
    }))
);
const skipped = computed(() => props.detail?.skipped ?? 0);
const failed = computed(() => (props.detail?.queries ?? []).filter(q => q.error && !q.skipped).length);
</script>

<template>
  <!-- the first read of a module: a skeleton of the page and what is being read, not a lone spinner in an empty page; a reload keeps the figures and spins over them -->
  <div v-if="loading && !detail" class="loading-state flex-col gap-14px pb-8px">
    <div class="flex items-center gap-8px text-13px opacity-80">
      <NSpin :size="16" />
      {{ p('loadingDetail') }}
    </div>
    <NSkeleton text style="width: 38%" />
    <div class="skeleton-cards">
      <NSkeleton v-for="n in 4" :key="n" :height="84" :sharp="false" />
    </div>
    <NSkeleton :height="150" :sharp="false" />
    <NSkeleton :height="220" :sharp="false" />
  </div>
  <NSpin v-else :show="loading">
    <div v-if="detail" class="min-w-0 flex-col gap-12px pb-8px">
      <div class="flex flex-wrap items-center gap-x-12px gap-y-4px text-13px">
        <span class="text-16px font-medium">{{ detail.name }}</span>
        <span class="opacity-70">{{ detail.namespace }}/{{ detail.workload_kind }}/{{ detail.workload }}</span>
        <NTag size="small" :bordered="false" type="success">
          Prometheus{{ detail.datasource?.name ? ` · ${detail.datasource.name}` : '' }}
        </NTag>
        <span class="opacity-70">
          {{ p('configWindow') }} {{ win?.label === 'custom' ? p('customRange') : win?.label }} · {{ p('configAt') }}
          {{ formatDateTime(detail.at) }}
        </span>
        <template v-for="item in recResults" :key="item.resource">
          <NTag size="small" :bordered="false" :type="statusType[item.result.status]">
            {{ resName(item.resource) }}
            {{ item.result.status === 'over' ? p(`grade_${item.result.grade}`) : p(`health_${item.result.status}`) }}
          </NTag>
          <NTag
            v-if="item.result.provisional"
            size="small"
            :bordered="false"
            type="warning"
            :title="p('provisionalHelp')"
          >
            {{ resName(item.resource) }} {{ p('provisionalTag') }}
          </NTag>
        </template>
        <span class="opacity-70">{{ p('recPeriod', { period: recLabel }) }}</span>
      </div>

      <div v-if="skipped" class="flex flex-wrap items-center gap-8px text-12px">
        <NTag size="small" :bordered="false" type="warning">{{ p('promPartial', { n: skipped }) }}</NTag>
        <NButton size="tiny" quaternary @click="emit('retry')">{{ p('retry') }}</NButton>
      </div>
      <div v-else-if="failed" class="text-12px opacity-80">{{ p('queriesFailed', { n: failed }) }}</div>

      <NAlert v-for="note in sparseNotes" :key="note" type="warning" :show-icon="false" data-sparse-note>
        {{ note }}
      </NAlert>

      <div v-if="!results.length" class="text-13px opacity-70">{{ p('noData') }}</div>

      <div class="flex flex-wrap items-center gap-8px text-12px" data-replica-profile>
        <template v-if="evidence">
          <span>{{ gr('profile') }}</span>
          <NTag size="small" :bordered="false" type="info">{{ gr(calculationKey) }}</NTag>
          <span>{{ gr('history') }} · {{ detail.caliber || 'MAX' }}</span>
          <span>
            {{ gr('windowLabel') }}
            {{ [evidence.settings.fast, evidence.settings.medium, evidence.settings.slow].join(' / ') }}
            {{ gr('minuteUnit') }}
          </span>
          <NTag size="small" :bordered="false">
            {{ gr(trial ? 'trial' : ['off', 'shadow', 'apply'][evidence.settings.mode]) }}
          </NTag>
          <span v-if="evidence.at">
            {{ gr(trial ? 'trial' : 'jobDemand') }} · {{ formatDateTime(evidence.at * 1000) }}
          </span>
          <span>{{ gr('memory') }} · {{ gr(evidence.settings.memory ? 'memoryYes' : 'memoryNo') }}</span>
          <span v-if="evidence.issue && evidence.issue !== 'offState'" class="opacity-75">
            {{ gr(evidence.issue) }}
          </span>
          <NButton
            v-if="!job?.issue && evidence.settings.profile !== 1"
            size="tiny"
            secondary
            :loading="busy"
            @click="loadGuard(!trial)"
          >
            {{ gr(trial ? 'backToJob' : 'trial') }}
          </NButton>
        </template>
        <span v-if="guardFailed" class="text-warning">{{ gr('readFailed') }}</span>
        <span v-if="recent">
          Prometheus · {{ p(basis === 'total' ? 'basisTotal' : 'basisPod') }} · {{ formatDateTime(recent.at * 1000) }}
        </span>
        <span v-if="!readingUsage && !recent?.windows.some(w => w.total != null || w.pod != null)" class="text-warning">
          {{ gr('noUsage') }}
        </span>
        <NButton size="tiny" quaternary :loading="busy || readingUsage" @click="refreshPanel">
          {{ gr('readJob') }}
        </NButton>
      </div>

      <div v-if="uncovered.length && recent" class="flex flex-wrap gap-12px text-12px">
        <span v-for="slot in windows.filter(w => w.minutes)" :key="slot.minutes">
          {{ slotLabel(slot) }}
          <span v-for="resource in uncovered" :key="resource">
            · {{ resName(resource) }} {{ observation(slot, resource) }}
          </span>
        </span>
      </div>
      <!-- the two ways to the recommendation, one above the other: the replicas change (the Pod stays), or the Pod changes (the replicas stay); the percentiles of each side by side -->
      <div v-if="hasPlans" class="flex-col gap-8px">
        <div class="flex flex-wrap items-center gap-10px">
          <HelpLabel :label="p('schemeTitle')" :help="p('schemeHelp')" class="text-13px font-medium" />
          <span class="text-12px opacity-70">{{ p('caliberLabel') }}</span>
          <NRadioGroup v-model:value="caliber" size="small">
            <NRadioButton v-for="option in caliberOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </NRadioButton>
          </NRadioGroup>
          <IconTooltip placement="top">
            <div class="help-pop">{{ p('caliberHelp') }}</div>
          </IconTooltip>
        </div>

        <!-- what both ways share: the resource class of the module at the basis chosen and the node pool recommended for it -->
        <div v-if="detail?.node" class="node-card" data-node-pool>
          <span class="font-medium">{{ p('nodeType') }}</span>
          <IconTooltip placement="top">
            <div class="help-pop">{{ p('nodeTypeHelp') }}</div>
          </IconTooltip>
          <ResourceClassTag :value="nodeShown" explain />
          <span class="text-12px opacity-75">{{ poolLine }}</span>
          <AskField
            v-if="asked"
            topic="resources"
            kind="metric"
            variant="nodeType"
            :module-id="asked.moduleId"
            :module-name="asked.moduleName"
            :label="p('nodeType')"
            :value="nodeLine"
          />
        </div>

        <template v-for="way in ['replicas', 'config'] as const" :key="way">
          <div v-if="(way === 'replicas' ? replicaRows : configRows).length" class="plan-card">
            <div class="plan-head">
              <span class="font-medium">{{ way === 'replicas' ? p('schemeByReplicas') : p('schemeByConfig') }}</span>
              <NTag v-if="firstScheme === way" size="tiny" :bordered="false" type="primary">
                {{ p('schemeFirst') }}
              </NTag>
              <IconTooltip placement="top">
                <div class="help-pop">
                  <div>{{ way === 'replicas' ? p('schemeDetailReplicas') : p('schemeDetailConfig') }}</div>
                  <div class="opacity-70">{{ p('schemeLegend') }}</div>
                </div>
              </IconTooltip>
              <span class="plan-note">
                {{
                  way === 'replicas'
                    ? p('schemeByReplicasNote', { spec: podSpecText })
                    : p('schemeByConfigNote', { n: replicas || '-' })
                }}
              </span>
              <span class="plan-actions">
                <NButton
                  v-if="way === 'config' || basisAvailable"
                  size="tiny"
                  quaternary
                  type="info"
                  @click="openBasis(way)"
                >
                  {{ p('basisOpen') }}
                </NButton>
                <NButton size="tiny" type="primary" secondary @click="emit('apply', way, caliber)">
                  {{ way === 'replicas' ? p('applyReplicas') : p('applyConfig') }}
                </NButton>
              </span>
            </div>
            <div
              v-if="repView && (way === 'replicas' || !replicaRows.length)"
              class="flex flex-wrap items-center gap-x-12px gap-y-4px text-12px"
              data-plan-source
            >
              <b>{{ basisCount ? p('baseCount', { n: basisCount }) : p('repUnknown') }}</b>
              <span>
                {{ p('replicasFromName_' + (repView.from || 'none')) }}
                <template v-if="repView.at">· {{ formatDateTime(repView.at * 1000) }}</template>
              </span>
              <span v-if="repView.from === 'kubernetes'">
                {{ p('desiredReady', { desired: repView.current, ready: repView.ready }) }}
              </span>
              <span v-if="recent?.replicas != null">
                {{ p('promCount', { n: recent.replicas }) }}
                <template v-if="recent.replicas_at">· {{ formatDateTime(recent.replicas_at * 1000) }}</template>
              </span>
              <span v-if="snapshotMismatch" class="text-warning">{{ p('snapshotMismatch') }}</span>
              <span v-if="basisMismatch" class="text-warning">{{ p('basisMismatch') }}</span>
            </div>
            <div class="plan-container">
              <NTable
                size="small"
                :bordered="true"
                :single-line="false"
                class="rec plan text-12px"
                :class="{ 'with-windows': windows.length }"
              >
                <thead>
                  <tr>
                    <th>
                      {{ p('colSchemeItem') }}
                      <IconTooltip placement="top">
                        <div class="help-pop">
                          {{ p('compactUnits') }}
                          <template v-if="way === 'replicas'">{{ p('repRequestsCaliberHelp') }}</template>
                        </div>
                      </IconTooltip>
                    </th>
                    <th>{{ p(way === 'replicas' ? 'planBasis' : 'configBasis') }}</th>
                    <th v-for="c in COLUMNS" :key="c" :class="{ sel: caliber === c }">
                      {{ c === 'all' ? 'MAX' : c }}
                    </th>
                    <th v-for="slot in windows" :key="slot.minutes" class="window-cell">
                      {{ slotLabel(slot) }}
                      <IconTooltip>
                        <div class="help-pop">
                          <div v-for="(line, i) in slotHint(slot, way === 'config')" :key="i">{{ line }}</div>
                        </div>
                      </IconTooltip>
                    </th>
                    <th>{{ p(way === 'replicas' ? 'compactGap' : 'configChange', { c: chosenName }) }}</th>
                  </tr>
                </thead>
                <tbody>
                  <template v-for="item in way === 'replicas' ? replicaRows : configRows" :key="item.key">
                    <tr>
                      <td :class="{ 'font-medium': item.strong }">
                        <span class="scheme-label">
                          {{ item.label }}
                          <AskField
                            v-if="asked"
                            topic="resources"
                            kind="metric"
                            :variant="way === 'replicas' ? 'planReplicas' : 'planConfig'"
                            :module-id="asked.moduleId"
                            :module-name="asked.moduleName"
                            :label="`${way === 'replicas' ? p('schemeByReplicas') : p('schemeByConfig')} · ${item.label}`"
                            :value="rowValue(item)"
                          />
                          <IconTooltip v-if="item.basisLines?.length" placement="top">
                            <div class="help-pop">
                              <div class="font-medium">{{ p('basisRowTitle', { label: item.label }) }}</div>
                              <div v-for="(line, i) in item.basisLines" :key="i">{{ line }}</div>
                            </div>
                          </IconTooltip>
                        </span>
                      </td>
                      <td>{{ item.now }}</td>
                      <td
                        v-for="c in COLUMNS"
                        :key="c"
                        :data-heading="c === 'all' ? 'MAX' : c"
                        :class="{ sel: caliber === c, key: item.strong && caliber === c }"
                      >
                        {{ item.cells[c] }}
                        <IconTooltip v-if="item.key === 'final' && targetLines[c]?.length">
                          <div class="help-pop">
                            <div v-for="(line, index) in targetLines[c]" :key="index">{{ line }}</div>
                          </div>
                        </IconTooltip>
                        <span
                          v-if="item.decides === c"
                          class="deciding"
                          :title="p('basisDecides')"
                          :aria-label="p('basisDecides')"
                        >
                          {{ p('basisDecides') }}
                        </span>
                      </td>
                      <td
                        v-if="item.key === 'final' && windows.length && !hasGuardRows"
                        :colspan="windows.length"
                        class="window-cell"
                      >
                        {{ p('observationsOnly') }}
                        <IconTooltip :desc="guardNote" />
                      </td>
                      <template v-else>
                        <td
                          v-for="slot in windows"
                          :key="slot.minutes"
                          class="window-cell"
                          :data-heading="slotLabel(slot)"
                          :class="{ 'font-semibold': item.strong && slot.confirmed }"
                        >
                          <span class="slot-value">
                            {{ slotCell(item, slot) }}
                            <IconTooltip
                              v-if="slot.minutes && item.row?.status === null"
                              :desc="slotCell(item, slot, true)"
                            />
                            <IconTooltip
                              v-else-if="item.key === 'final' && slot.rows.length"
                              :desc="slotCell(item, slot, true)"
                            />
                            <IconTooltip v-else-if="jobDemand(item, slot)" :desc="jobDemand(item, slot)" />
                          </span>
                        </td>
                      </template>
                      <td>
                        <span v-if="item.adjust.text !== '-'" class="inline-flex items-center gap-4px">
                          <NTag size="small" :bordered="false" :type="item.adjust.type">{{ item.adjust.text }}</NTag>
                          <IconTooltip v-if="item.row && caliber === 'all' && basis !== 'total'" placement="top">
                            <div class="help-pop">
                              <div class="font-medium">{{ p('adjHelpTitle') }}</div>
                              <div v-for="(line, index) in adjustHelp(item.row)" :key="index">{{ line }}</div>
                            </div>
                          </IconTooltip>
                        </span>
                        <span v-else class="opacity-60">-</span>
                      </td>
                    </tr>
                  </template>
                </tbody>
              </NTable>
            </div>
            <div
              v-if="way === 'replicas' && targetExplanation"
              class="flex flex-wrap items-center gap-x-14px gap-y-4px text-12px"
              data-step-example
            >
              <span>{{ targetExplanation }}</span>
              <template v-if="pace">
                <b>
                  {{ p('paceTitle') }} · {{ pace.start }} {{ pace.sign }} {{ pace.step }} =
                  {{ p('repCount', { n: pace.next }) }}
                </b>
                <span>{{ p('paceNote', { step: pace.step, target: pace.target, rounds: pace.rounds }) }}</span>
              </template>
            </div>
            <div v-if="way === 'replicas' && evidence" class="flex flex-wrap items-center gap-12px text-12px">
              <span v-if="comparison">
                {{ gr('comparison') }} · {{ caliber === 'all' ? 'MAX' : caliber }} {{ selectedLong?.needed }} →
                <b>{{ p('repCount', { n: comparison }) }}</b>
              </span>
              <span v-if="evidence.settings.mode && evidence.settings.stable != null">
                {{
                  evidence.settings.stable
                    ? t('page.rule.guard.extraDelay', { n: evidence.settings.stable })
                    : gr('noExtraDelay')
                }}
              </span>
              <span v-if="evidence.hold && !evidence.issue">
                {{ gr(evidence.settings.mode === 1 ? 'previewHold' : 'hold') }}
              </span>
              <span v-if="job?.guard?.current">{{ p('jobCount', { n: job.guard.current }) }}</span>
              <span v-if="job?.guard?.base">{{ gr('baseline') }} · {{ job.guard.caliber }} {{ job.guard.base }}</span>
              <span v-if="job?.guard?.target">
                {{ gr(job.guard.settings.mode === 1 ? 'preview' : 'target') }} {{ job.guard.target }}
              </span>
              <span v-if="job?.guard?.version">
                {{ p('publishedTarget') }} #{{ job.guard.version }} ·
                {{ p('repCount', { n: job.guard.published ?? '—' }) }}
              </span>
              <span v-if="job?.guard?.version && !job.execution">{{ gr('noAction') }}</span>
              <span v-if="job?.execution">
                {{ gr('action') }} · {{ formatDateTime(job.execution.created_at) }} · {{ job.execution.current }} →
                {{ job.execution.desired }} ·
                {{ t(`page.forecast.recommendations.result_${job.execution.result}`, job.execution.result) }}
              </span>
              <IconTooltip>
                <div class="help-pop">
                  <div>{{ gr('comparisonHelp') }}</div>
                  <div v-if="trial">{{ gr('trialHint') }}</div>
                  <div v-if="evidence.rule_at">{{ gr('baseAt') }} {{ formatDateTime(evidence.rule_at * 1000) }}</div>
                  <div v-for="b in evidence.baseline" :key="b.resource + b.name">
                    {{ b.resource === 'cpu' ? 'CPU' : t('page.forecast.explain.field_memory') }} {{ b.name }} ·
                    {{ gr('raw') }} {{ b.raw === undefined ? '—' : amountText(b.resource as Res, b.raw) }} →
                    {{ amountText(b.resource as Res, b.usage) }}
                    {{ b.sustain_minutes ? t('page.rule.guard.smoothing', { n: b.sustain_minutes }) : '' }}
                  </div>
                  <div v-if="job?.guard?.version && !job.execution">{{ gr('noAction') }}</div>
                </div>
              </IconTooltip>
            </div>
            <template v-if="way === 'config'">
              <div v-if="snapshotResources" class="usage-summary">
                <strong>
                  {{ p('snapshotSpec') }}
                  <template v-if="job?.guard?.version">#{{ job.guard.version }}</template>
                  <IconTooltip :desc="p('snapshotPolicy')" />
                </strong>
                <span v-for="row in snapshotResources" :key="row.name">
                  {{ row.name }} · Requests
                  <b>{{ row.request }}</b>
                  · Limits
                  <b>{{ row.limit }}</b>
                </span>
              </div>
              <div class="usage-summary">
                <strong>
                  {{ recent ? gr('observedPod') : recLabel }}
                  <IconTooltip>
                    <div class="help-pop">{{ p('percentileRule', { step: step || '-', period: recLabel }) }}</div>
                  </IconTooltip>
                </strong>
                <span v-for="line in shareLines" :key="line.key">
                  {{ line.name }}
                  <IconTooltip>
                    <div class="help-pop">
                      <div v-if="line.sustain">{{ p('heldWindow', { n: line.sustain }) }}</div>
                      <div v-for="v in line.values" :key="v.label">{{ v.equation }}</div>
                      <div>{{ line.text }}</div>
                    </div>
                  </IconTooltip>
                  <span
                    v-for="v in line.values"
                    :key="v.label"
                    class="usage-ratio"
                    :class="{ selected: caliber === v.label }"
                  >
                    {{ v.label }}
                    <b>{{ v.ratio }}</b>
                  </span>
                </span>
              </div>
            </template>
          </div>
        </template>
        <OverprovisionLoadProfile v-if="loadProfile" :profile="loadProfile" />
        <ReplicaBasisModal
          v-model:show="basisVisible"
          :show-pace="Boolean(pace)"
          :detail="detail"
          :scheme="basisScheme"
          :caliber="caliber"
        />
      </div>

      <OverprovisionCardWall v-if="wall.length" :cards="wall" :ask="asked" />

      <div v-if="quantileRows.length" class="table-scroll">
        <NTable size="small" :bordered="true" :single-line="false" class="quantiles text-12px">
          <thead>
            <tr>
              <th></th>
              <th><HelpLabel label="Requests" :help="p('requestsHelp')" /></th>
              <th><HelpLabel label="Limits" :help="p('limitsHelp')" /></th>
              <th><HelpLabel label="P50" :help="p('statP50')" /></th>
              <th class="key"><HelpLabel label="P90" :help="p('statP90')" /></th>
              <th class="key"><HelpLabel label="P95" :help="p('statP95')" /></th>
              <th class="key"><HelpLabel label="P99" :help="p('statP99')" /></th>
              <th><HelpLabel :label="p('statPeak')" :help="p('statMax')" /></th>
              <th><HelpLabel :label="p('points')" :help="p('pointsHelp', { step: step || '-' })" /></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in quantileRows" :key="row.key">
              <td>
                <span class="inline-flex items-center gap-4px">
                  {{ row.label }}
                  <AskField
                    v-if="asked"
                    topic="resources"
                    kind="metric"
                    variant="quantiles"
                    :context="quantileContext(row)"
                    :module-id="asked.moduleId"
                    :module-name="asked.moduleName"
                    :label="row.label"
                    :value="`P50 ${round(row.resource, row.u.p50)}; P90 ${round(row.resource, row.u.p90)}; P95 ${round(row.resource, row.u.p95)}; P99 ${round(row.resource, row.u.p99)}; ${p('statPeak')} ${round(row.resource, row.u.max)}`"
                  />
                </span>
              </td>
              <td
                :title="
                  row.request > 0
                    ? p('fromPrometheus')
                    : whyMissing(row.resource === 'cpu' ? 'k8s_cpu_requests' : 'k8s_mem_requests')
                "
              >
                {{ row.request > 0 ? fmt(row.resource, row.request) : '-' }}
              </td>
              <td
                :title="
                  row.limit > 0
                    ? p('fromPrometheus')
                    : whyMissing(row.resource === 'cpu' ? 'k8s_cpu_limits' : 'k8s_mem_limits')
                "
              >
                {{ row.limit > 0 ? fmt(row.resource, row.limit) : '-' }}
              </td>
              <td>{{ round(row.resource, row.u.p50) }}</td>
              <td class="key">{{ round(row.resource, row.u.p90) }}</td>
              <td class="key">{{ round(row.resource, row.u.p95) }}</td>
              <td class="key">{{ round(row.resource, row.u.p99) }}</td>
              <td>{{ round(row.resource, row.u.max) }}</td>
              <td>{{ row.u.points }} / {{ row.expected }}</td>
            </tr>
          </tbody>
        </NTable>
      </div>

      <!-- one chart for each thing the module has set up, two to a row; a row that has one chart takes the whole width -->
      <div v-if="chartSpecs.length" class="chart-filter">
        <span class="text-12px font-medium">{{ p('chartShow') }}</span>
        <NCheckbox v-for="group in CHART_GROUPS" :key="group" v-model:checked="chartGroups[group]" size="small">
          {{ p(`chartGroup_${group}`) }}
        </NCheckbox>
        <NButton size="tiny" quaternary @click="resetChartGroups">{{ p('chartReset') }}</NButton>
        <span class="text-12px opacity-60">{{ p('chartShowHint') }}</span>
      </div>
      <div v-if="chartSpecs.length" class="chart-grid">
        <div v-for="spec in chartSpecs" :key="spec.key" class="chart-cell">
          <OverprovisionLineChart :spec="spec" />
        </div>
      </div>

      <NCollapse v-if="results.length || promItems.length" arrow-placement="right">
        <NCollapseItem v-if="promItems.length" :title="p('promQueries')" name="promql">
          <PromqlList :items="promItems" />
        </NCollapseItem>
        <NCollapseItem v-if="recResults.length" :title="p('reasons')" name="reasons">
          <div class="grid grid-cols-[repeat(auto-fit,minmax(340px,1fr))] gap-12px text-12px">
            <div v-for="item in recResults" :key="item.resource" class="flex-col gap-4px">
              <div class="flex flex-wrap items-center gap-6px">
                <span class="font-medium">{{ resName(item.resource) }}</span>
                <NTag size="tiny" :bordered="false" :type="levelType[item.result.confidence]">
                  {{ p('colConfidence') }} {{ p(`level_${item.result.confidence}`) }}
                </NTag>
                <NTag size="tiny" :bordered="false" :type="riskType[item.result.risk]">
                  {{ p('colRisk') }} {{ p(`level_${item.result.risk}`) }}
                </NTag>
                <span class="opacity-70">{{ p('configCoverage') }} {{ formatPercent(item.result.coverage, 0) }}</span>
                <span v-if="item.resource === 'cpu' && item.result.throttle > 0" class="opacity-70">
                  {{ p('throttle') }} {{ formatPercent(item.result.throttle, 1) }}
                </span>
              </div>
              <ul class="m-0 pl-18px leading-20px">
                <li v-for="reason in item.result.reasons" :key="reason">{{ p(`reason_${reason}`) }}</li>
                <li v-if="!item.result.reasons.length">-</li>
              </ul>
              <FormulaView v-if="formulaOf(item.result).length" :lines="formulaOf(item.result)" />
            </div>
          </div>
        </NCollapseItem>
      </NCollapse>

      <div v-for="group in metricGroups" :key="group.group" class="flex-col gap-4px">
        <div class="flex items-center gap-6px text-12px opacity-80">
          <NTag size="tiny" :bordered="false" type="info">{{ p(`group_${group.group}`) }}</NTag>
          <HelpLabel v-if="group.group === 'jvm'" :label="p('sectionJvm')" :help="p('jvmHelp')" />
        </div>
        <OverprovisionCardWall :cards="metricCards(group.items, group.group)" :min-width="200" :ask="asked" />
        <ul v-if="group.group === 'jvm' && detail.jvm?.hints.length" class="m-0 pl-18px text-12px leading-20px">
          <li v-for="hint in detail.jvm.hints" :key="hint">{{ p(`hint_${hint}`) }}</li>
        </ul>
      </div>
    </div>
    <div v-else-if="!loading" class="text-13px opacity-80">
      {{ error || p('noData') }}
      <NButton v-if="error" size="tiny" quaternary @click="emit('retry')">{{ p('retry') }}</NButton>
    </div>
  </NSpin>
</template>

<style scoped>
.usage-summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 20px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  padding: 5px 0;
}
.usage-summary > span {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}
.usage-ratio {
  padding: 2px 4px;
  background: var(--panel-inset);
  border-radius: 4px;
}
.usage-ratio.selected {
  color: var(--panel-accent);
  font-weight: 600;
}

.plan-container {
  min-width: 0;
  container-type: inline-size;
}
.rec.plan {
  min-width: 0;
  width: 100%;
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
}
.rec.plan :deep(tr > :is(th, td)) {
  font-size: 12px;
  padding: 4px 3px;
  text-align: center;
  vertical-align: middle;
  overflow-wrap: anywhere;
}
.rec.plan :deep(tr > :first-child) {
  width: 152px;
  text-align: left;
  padding-left: 8px;
}
.rec.plan.with-windows :deep(th:nth-child(n + 3):nth-child(-n + 6)) {
  width: 7%;
}
.rec.plan :deep(tr > :last-child) {
  width: 14%;
}
.rec.plan :deep(.n-tag) {
  font-size: 11px;
  line-height: 16px;
}
.rec.plan :deep(tr > :last-child > span) {
  max-width: 100%;
}
.deciding {
  margin-left: 3px;
  color: var(--panel-accent);
  display: inline-block;
  border-radius: 4px;
  background: color-mix(in srgb, var(--panel-accent) 12%, transparent);
  padding: 1px 4px;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
  cursor: help;
}
@container (max-width: 940px) {
  .rec.plan :deep(thead),
  .rec.plan :deep(tbody) {
    display: block;
    width: 100%;
  }
  .rec.plan :deep(tr) {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    align-items: stretch;
  }
  .rec.plan :deep(tr > :first-child) {
    grid-column: span 2;
    width: auto;
  }
  .rec.plan :deep(tr > :last-child) {
    grid-column: 4;
    grid-row: 1;
    width: auto;
  }
  .rec.plan :deep(th:not(:first-child, :nth-child(2), :last-child, .window-cell)) {
    display: none;
  }
  .rec.plan :deep(td[colspan]) {
    grid-column: 1 / -1;
  }
  .rec.plan :deep(td[data-heading]::before) {
    content: attr(data-heading);
    display: block;
    color: var(--panel-muted);
    font-size: 11px;
  }
  .rec.plan :deep(tbody tr) {
    border-top: 1px solid var(--panel-edge);
  }
}
@container (max-width:460px) {
  .rec.plan :deep(tr) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .rec.plan :deep(tr > :last-child) {
    grid-column: 2;
    grid-row: 2;
  }
}
.scheme-label,
.slot-value {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
  overflow-wrap: normal;
}
.scheme-label > * {
  flex-shrink: 0;
}
.rec.plan :deep(.window-cell) {
  white-space: normal;
}
.rec.plan :deep(th.window-cell) {
  width: auto;
}
.rec.plan :deep(td.window-cell .slot-value) {
  white-space: normal;
  overflow-wrap: normal;
}
.rec.plan :deep(td.window-cell) {
  font-variant-numeric: tabular-nums;
}
.rec :deep(.window-cell) {
  background: rgba(32, 160, 140, 0.055);
}
.plan-card {
  background: var(--panel-bg);
  font-variant-numeric: tabular-nums;
  display: grid;
  align-content: start;
  gap: 6px;
  min-width: 0;
  padding: 10px 12px;
  border: 1px solid var(--panel-edge);
  border-radius: 8px;
}

.node-card {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 8px;
  align-items: center;
  padding: 8px 12px;
  border: 1px solid var(--panel-edge);
  border-radius: 8px;
  font-size: 13px;
}

.plan-head {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 8px;
  align-items: center;
}

.plan-actions {
  display: inline-flex;
  gap: 6px;
  margin-left: auto;
}

.plan-note {
  font-size: 12px;
  line-height: 18px;
  opacity: 0.75;
}

.rec :deep(th.sel),
.rec :deep(td.sel) {
  background: var(--panel-tint);
}

.chart-filter {
  padding: 7px 12px;
  border-radius: 7px;
  background: var(--panel-inset);
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  align-items: center;
}

/* the charts are two to a row: the one that is left alone in its row takes the whole of it, so there is no empty place */
.chart-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.chart-cell {
  border: 1px solid var(--panel-edge);
  background: var(--panel-bg);
  padding: 8px;
  border-radius: 8px;
  min-width: 0;
}

.chart-cell:last-child:nth-child(odd) {
  grid-column: 1 / -1;
}

@media (max-width: 1100px) {
  .chart-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

.skeleton-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 10px;
}

.quantiles :deep(th.key),
.quantiles :deep(td.key),
.rec :deep(th.key),
.rec :deep(td.key) {
  font-weight: 600;
}

.rec {
  table-layout: fixed;
  width: 100%;
}

.rec :deep(td),
.rec :deep(th) {
  overflow-wrap: anywhere;
}

/* a tag in these tables wraps inside its cell, it does not stretch the table */
.rec :deep(.n-tag) {
  max-width: 100%;
  height: auto;
  white-space: normal;
}

.rec :deep(.n-tag__content) {
  white-space: normal;
  line-height: 18px;
  padding: 2px 0;
}

.scheme-name {
  vertical-align: top;
}

.help-pop {
  max-width: 380px;
  line-height: 20px;
  overflow-wrap: anywhere;
}

.help-pop > * + * {
  margin-top: 4px;
}

/* a table wider than the page scrolls in its own box, it does not push the page sideways */
.table-scroll {
  max-width: 100%;
  overflow-x: auto;
}
</style>
