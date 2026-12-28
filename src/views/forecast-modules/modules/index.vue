<script setup lang="tsx">
import ReplicaGuardSettings from '@/components/business/replica-guard-settings.vue';
import { computed, h, nextTick, onMounted, reactive, ref } from 'vue';
import {
  NAlert,
  NButton,
  NCheckbox,
  NCheckboxGroup,
  NForm,
  NFormItem,
  NFormItemGi,
  NInput,
  NInputNumber,
  NModal,
  NPopconfirm,
  NSelect,
  NSpace,
  NTag,
  useMessage
} from 'naive-ui';
import { useI18n } from 'vue-i18n';
import StatusSelect from '@/components/business/status-select.vue';
import PeriodEditor from '@/components/business/period-editor.vue';
import BatchActions from '@/components/business/batch-actions.vue';
import ListSearchCard from '@/components/business/list-search-card.vue';
import PromqlTester from '@/components/business/promql-tester.vue';
import ModuleDisplayMetrics from '@/components/business/module-display-metrics.vue';
import FormulaView from '@/components/common/formula-view.vue';
import ParamLabel from '@/components/common/param-label.vue';
import CapacityCard, { type CapacityCardData } from '@/components/business/capacity-card.vue';
import TriggerEditor from '@/components/business/trigger-editor.vue';
import ModuleMetrics from '@/components/business/module-metrics.vue';
import ModuleBatchCopyModal from '@/components/business/module-batch-copy-modal.vue';
import ModuleNeedModal from '@/components/business/module-need-modal.vue';
import ModuleStateModal from '@/components/business/module-state-modal.vue';
import AssistantEntry from '@/components/business/assistant-entry.vue';
import ResourceClassTag from '@/components/business/resource-class-tag.vue';
import ModuleParamsModal from '@/components/business/module-params-modal.vue';
import type { QueryConfig } from '@/components/business/query-test-result.vue';
import ListTablePanel from '@/components/business/list-table-panel.vue';
import IconTooltip from '@/components/common/icon-tooltip.vue';
import DurationInput from '@/components/advanced/duration-input.vue';
import { useTableColumnConfig } from '@/hooks/business/use-table-column-config';
import {
  fetchBatchModules,
  fetchCopyModuleConfig,
  fetchGetForecastModule,
  fetchCreateForecastModule,
  fetchCreateModuleSource,
  fetchCreatePeriod,
  fetchDeleteForecastModule,
  fetchGetAlgorithms,
  fetchGetClusters,
  fetchCreateTrigger,
  fetchGetConfig,
  fetchGetForecastModules,
  fetchGetModuleCapacity,
  fetchGetModuleSources,
  fetchGetPeriods,
  fetchGetTriggers,
  fetchUpdateForecastModule
} from '@/service/api';
import SvgIcon from '@/components/custom/svg-icon.vue';
import { formatDateTime } from '@/utils/date';
import { getAdaptivePageSize, getAdaptivePageSizes } from '@/utils/pagination';
import { copyCell } from '@/utils/copy-cell';
import { formatResource, roundedResource } from '@/utils/format';
import {
  type CoefficientForm,
  type FormulaLine,
  moduleFormulaLines,
  coef as coefToken,
  name as nameToken,
  op as opToken,
  res as resToken
} from '@/utils/formula';
import { type DocForm, type ParamId, paramDoc } from '@/utils/param-docs';
import {
  DECISION_MODES,
  STRATEGY_MODES,
  type DecisionMode,
  decisionModeOf,
  flagsOfMode,
  modeBlocking
} from '@/utils/decision-mode';
import { helpTitle } from '@/utils/help-title';
import { MODULE_STATES, MODULE_STATE_ICON, MODULE_STATE_TYPE } from '@/utils/module-state';
import { reasonText } from '@/utils/reason';
import { operateWidth } from '@/utils/operate-width';
import { EMPTY_SYSTEM, type SystemParams } from '@/utils/module-params';
import { operateProps } from '@/utils/operate-button';
import { versionText } from '@/utils/version-label';
import { joinClauses, joinList, labelled } from '@/utils/punctuation';
import AskFormLabels from '@/components/business/ask-form-labels.vue';

const PAGE_CODE = 'forecast_module_manage';
const { t } = useI18n();
const message = useMessage();
const MIB = 1024 * 1024;
const WORKLOAD_KINDS = ['Deployment', 'StatefulSet', 'DaemonSet'] as const;

const loading = ref(false);
const saving = ref(false);
const rows = ref<Api.Forecast.Module[]>([]);
const checkedRowKeys = ref<number[]>([]);
const editing = ref<Api.Forecast.Module>();
const visible = ref(false);

const searchParams = reactive<{
  keyword: string;
  cluster: string | null;
  mode: Api.Forecast.Mode | null;
  enabled: 'true' | 'false' | null;
}>({
  keyword: '',
  cluster: null,
  mode: null,
  enabled: null
});

/** the registered clusters: the form of a module asks for one only when there is more than one (the default one is the empty value) */
const clusters = ref<Api.Cluster.Cluster[]>([]);
const clusterOptions = computed(() =>
  clusters.value.map(c => ({
    label: c.is_default ? `${c.name} (${t('page.datasource.clusters.default')})` : c.name,
    value: c.is_default ? '' : c.name
  }))
);
/** the cluster to search in: the name of one (the default cluster's too holds the modules that name none) */
const clusterFilterOptions = computed(() => clusters.value.map(c => ({ label: c.name, value: c.name })));
async function loadClusters() {
  const { data } = await fetchGetClusters();
  clusters.value = data?.list || [];
}

const modeOptions = computed(() =>
  (['observe', 'recommend', 'admission', 'auto'] as const).map(value => ({
    label: t(`page.forecast.modules.mode_${value}`),
    value
  }))
);
/** the basis of the recommendation mode: MAX (stored empty) or one percentile alone */
const caliberOptions = computed(() =>
  (['', 'P90', 'P95', 'P99'] as const).map(value => ({
    label: t(`page.forecast.modules.caliber_${value || 'MAX'}`),
    value
  }))
);
const predictModeOptions = computed(() =>
  (['dynamic', 'fixed', 'none'] as const).map(value => ({
    label: t(`page.forecast.modules.predictMode_${value}`),
    value
  }))
);
/** the algorithms a module can be fixed to: every algorithm of the platform */
const algorithmOptions = ref<Array<{ label: string; value: string }>>([]);
async function loadAlgorithms() {
  const { data } = await fetchGetAlgorithms({ page: 1, page_size: 200 });
  algorithmOptions.value = (data?.list || []).map(item => ({ label: item.id, value: item.id }));
}
const replicaModeOptions = computed(() =>
  (['fixed', 'dynamic'] as const).map(value => ({ label: t(`page.forecast.modules.replicaMode_${value}`), value }))
);
const kindOptions = WORKLOAD_KINDS.map(value => ({ label: value, value }));
const enabledOptions = computed(() => [
  { label: t('common.enable'), value: 'true' },
  { label: t('common.disable'), value: 'false' }
]);

const pagination = reactive({
  page: 1,
  pageSize: getAdaptivePageSize(),
  showSizePicker: true,
  pageSizes: getAdaptivePageSizes(),
  itemCount: 0,
  onChange: (page: number) => {
    pagination.page = page;
    load();
  },
  onUpdatePageSize: (pageSize: number) => {
    pagination.pageSize = pageSize;
    pagination.page = 1;
    load();
  }
});

async function load() {
  loading.value = true;
  try {
    const { data } = await fetchGetForecastModules({
      page: pagination.page,
      page_size: pagination.pageSize,
      keyword: searchParams.keyword.trim() || undefined,
      cluster: searchParams.cluster ?? undefined,
      mode: searchParams.mode ?? undefined,
      enabled: searchParams.enabled === null ? undefined : searchParams.enabled === 'true'
    });
    rows.value = data?.list || [];
    pagination.itemCount = data?.total || 0;
  } finally {
    loading.value = false;
  }
}

function search() {
  pagination.page = 1;
  load();
}

function resetSearch() {
  searchParams.keyword = '';
  searchParams.cluster = null;
  searchParams.mode = null;
  searchParams.enabled = null;
  search();
}

// ---- create / edit
function emptyForm() {
  return {
    name: '',
    description: '',
    enabled: true,
    mode: 'observe' as Api.Forecast.Mode,
    predict_enabled: false,
    predict_mode: 'dynamic' as Api.Forecast.PredictMode,
    predict_algorithm: '',
    cluster: '',
    namespace: '',
    workload_kind: 'Deployment' as Api.Forecast.WorkloadKind,
    workload: '',
    service: '',
    container: '',
    lookback_hours: 720,
    horizon_minutes: 15,
    step_seconds: 0,
    window_steps: 0,
    min_points: 0,
    run_interval_minutes: 0,
    max_fill_steps: 3,
    fallback_min_history_ratio: 0.8,
    max_missing_ratio: 0.3,
    replica_mode: 'fixed' as Api.Forecast.ReplicaMode,
    capacity_mode: 'manual' as Api.Forecast.CapacityMode,
    pod_cpu_request_milli: 0,
    pod_memory_request_mib: 0,
    target_utilization: 0,
    rec_p90_target: 0,
    rec_p95_target: 0,
    rec_p99_target: 0,
    rec_limit_guard: 0,
    rec_protection: '',
    rec_sustain_minutes: 0,
    rec_cpu_request_headroom: 0,
    rec_memory_request_headroom: 0,
    rec_cpu_limit_factor: 0,
    rec_memory_limit_factor: 0,
    oom_calc_working_set_ratio: 1,
    oom_calc_limit_ratio: 1,
    oom_calc_history_ratio: 1,
    floor_ratio: 0,
    floor_cpu_factor: 0,
    floor_memory_factor: 0,
    max_shortfall: 0.5,
    ttl_seconds: 900,
    min_cpu_milli: 0,
    max_cpu_milli: 0,
    min_memory_mib: 0,
    max_memory_mib: 0,
    min_replicas: 0,
    max_replicas: 0,
    fallback_cpu_milli: 0,
    fallback_memory_mib: 0,
    fallback_replicas: 0,
    fixed_replicas: 0,
    fixed_replicas_enabled: false,
    periods_enabled: false,
    triggers_enabled: false,
    node_pool_enabled: false,
    rec_caliber: '' as Api.Forecast.Module['rec_caliber'],
    decision_source: 'algorithm' as 'algorithm' | 'rule',
    headroom_ratio: 1,
    limit_cpu_ratio: 0,
    limit_memory_ratio: 0,
    scale_up_max_step: 0,
    scale_down_max_step: 0,
    scale_up_cooldown_seconds: 0,
    scale_down_cooldown_seconds: 0,
    rec_window_minutes: 0,
    rec_coverage_percent: 0,
    resource_class: '' as Api.Forecast.Module['resource_class'],
    pod_capacity_rps: 0,
    timezone: 'Asia/Shanghai',
    min_score: 0,
    min_gpu: 0,
    max_gpu: 0,
    fallback_gpu: 0,
    oom_lookback_days: 14,
    oom_memory_uplift: 1.2,
    oom_weight_enabled: false,
    oom_weight: 0.2,
    jvm_heap_pressure: 0.85,
    recover_cycles: 2
  };
}
const form = reactive(emptyForm());
/** the floor coefficient is a number with a switch: the form holds the effective figure (0 = off), and the switch remembers the last one so turning it on again restores it */
const FLOOR_START = 0.5;
let floorMemo = FLOOR_START;
const floorOn = computed({
  get: () => form.floor_ratio > 0,
  set: (on: boolean) => {
    if (on) {
      form.floor_ratio = floorMemo > 0 ? floorMemo : FLOOR_START;
    } else {
      if (form.floor_ratio > 0) floorMemo = form.floor_ratio;
      form.floor_ratio = 0;
    }
  }
});
/** The module a clone is taken from; its metric sources and fixed periods are copied once the clone exists. Algorithms are platform-wide and apply to the clone by themselves. */
const cloneSource = ref<Api.Forecast.Module>();
const periodEditor = ref<InstanceType<typeof PeriodEditor>>();
const triggerEditor = ref<InstanceType<typeof TriggerEditor>>();
const jvmMetricsEditor = ref<InstanceType<typeof ModuleMetrics>>();
const metricsEditor = ref<InstanceType<typeof ModuleMetrics>>();
const oomMetricsEditor = ref<InstanceType<typeof ModuleMetrics>>();
const boardMetricsEditor = ref<InstanceType<typeof ModuleDisplayMetrics>>();
/** the module whose need (replicas, CPU, memory) is being read, before it is configured to act */
const needTarget = ref<Api.Forecast.Module>();
const paramsTarget = ref<Api.Forecast.Module | null>(null);
const paramsShow = ref(false);
/** the formulas of the calculation with the coefficients the form holds right now: they change as a coefficient is typed */
const coefficientLines = computed(() => {
  const m = (key: string) => t(`page.forecast.modules.${key}`);
  return moduleFormulaLines(form as unknown as CoefficientForm, {
    cpu: m('formulaCpu'),
    memory: m('formulaMemory'),
    peak: m('formulaPeak'),
    headroom: m('headroom'),
    reserve: m('coeffReserve'),
    oom: m('coeffOomCalc'),
    workingSet: m('coeffOomWorkingSet'),
    limit: m('coeffOomLimit'),
    history: m('coeffOomHistory'),
    uplift: m('oomMemoryUplift'),
    floor: m('coeffFloor'),
    statedRequest: m('formulaStatedRequest'),
    board: m('formulaBoard'),
    boardLimits: m('formulaBoardLimits'),
    cpuRequests: m('formulaCpuRequests'),
    memoryRequests: m('formulaMemoryRequests'),
    cpuLimits: m('formulaCpuLimits'),
    memoryLimits: m('formulaMemoryLimits'),
    requestHeadroom: m('coeffCpuRequestHeadroom'),
    limitFactor: m('coeffCpuLimitFactor'),
    system: m('formulaSystem'),
    keepsNeed: ''
  });
});

/** the formulas of the forecast mode, and those of the recommendation mode (the Requests and Limits of its percentiles), each shown with its own coefficients */
const recommendLabels = computed(() =>
  ['formulaCpuRequests', 'formulaMemoryRequests', 'formulaCpuLimits', 'formulaMemoryLimits'].map(key =>
    t(`page.forecast.modules.${key}`)
  )
);
const forecastLines = computed(() =>
  coefficientLines.value.filter(line => !recommendLabels.value.includes(line.label))
);
const recommendModeLines = computed(() =>
  coefficientLines.value.filter(line => recommendLabels.value.includes(line.label))
);

/** what the system settings say where a module leaves a share at 0: read once, shown in the examples of the "?" (0 = not read) */
const system = reactive({
  guardProfile: 0,
  guardMode: 0,
  guardMemory: -1,
  p90: 0,
  p95: 0,
  p99: 0,
  limitFactor: 0,
  limitGuard: 0,
  sustain: 0
});
async function loadSystemDefaults() {
  const keys = {
    guardProfile: 'analysis.guard_profile',
    guardMode: 'analysis.guard_mode',
    guardMemory: 'analysis.guard_memory',
    p90: 'analysis.rec_p90_target_percent',
    p95: 'analysis.rec_p95_target_percent',
    p99: 'analysis.rec_p99_target_percent',
    limitFactor: 'analysis.rec_limit_factor_percent',
    limitGuard: 'analysis.rec_limit_guard_percent',
    sustain: 'analysis.rec_sustain_minutes'
  } as const;
  await Promise.all(
    (Object.keys(keys) as Array<keyof typeof keys>).map(async name => {
      const { data } = await fetchGetConfig(keys[name]);
      const value = Number(data?.config_value);
      // the percentages of the settings are shares; the sustain window is minutes
      if (name === 'guardProfile' || name === 'guardMode' || name === 'guardMemory') {
        if (Number.isInteger(value)) system[name] = value;
        return;
      }
      if (Number.isFinite(value) && value > 0) system[name] = name === 'sustain' ? value : value / 100;
    })
  );
}

/** the times of the operator's outage rules in seconds, read from the system parameters (null = not read): the flow under the fallback names them */
const operatorTimes = reactive<Record<'cache' | 'hold' | 'cooldown' | 'answers' | 'stable', number | null>>({
  cache: null,
  hold: null,
  cooldown: null,
  answers: null,
  stable: null
});
async function loadOperatorTimes() {
  const keys = {
    cache: 'operator.decision_cache_ttl_seconds',
    hold: 'operator.degrade_hold_seconds',
    cooldown: 'operator.degrade_cooldown_seconds',
    answers: 'operator.recover_answers',
    stable: 'operator.recover_stable_seconds'
  } as const;
  await Promise.all(
    (Object.keys(keys) as Array<keyof typeof keys>).map(async name => {
      const { data } = await fetchGetConfig(keys[name]);
      const value = Number(data?.config_value);
      if (data?.config_value !== undefined && data.config_value !== '' && Number.isFinite(value) && value >= 0) {
        operatorTimes[name] = value;
      }
    })
  );
}

/**
 * The system settings the "Parameters" window shows next to the module's own figures: the ones a module follows (read above) and the ones only the system has (the reasonable bands
 * of the percentiles, the throttle limit, the period, the grades). They are read once, when the window is first opened, so the list does not ask for them.
 */
const viewSystem = reactive<SystemParams>({ ...EMPTY_SYSTEM });
let viewSystemRead = false;
async function openParams(row: Api.Forecast.Module) {
  paramsTarget.value = row;
  paramsShow.value = true;
  if (viewSystemRead) return;
  viewSystemRead = true;
  const keys = {
    p90Low: 'analysis.rec_p90_low_percent',
    p90High: 'analysis.rec_p90_high_percent',
    p95Low: 'analysis.rec_p95_low_percent',
    p95High: 'analysis.rec_p95_high_percent',
    p99Low: 'analysis.rec_p99_low_percent',
    p99High: 'analysis.rec_p99_high_percent',
    throttle: 'analysis.throttle_percent',
    baseline: 'analysis.baseline_window_days',
    coverage: 'analysis.coverage_medium_percent',
    severe: 'analysis.grade_severe_percent',
    moderate: 'analysis.grade_moderate_percent'
  } as const;
  await Promise.all(
    (Object.keys(keys) as Array<keyof typeof keys>).map(async name => {
      const { data } = await fetchGetConfig(keys[name]);
      const value = Number(data?.config_value);
      if (Number.isFinite(value) && value > 0) viewSystem[name] = name === 'baseline' ? value : value / 100;
    })
  );
}
const paramsSystem = computed<SystemParams>(() => ({ ...viewSystem, ...system }));

/** the "?" of a parameter: its definition, what it does, its formula, an example with the figures of the form and where it applies */
const docOf = (id: ParamId) =>
  paramDoc(id, form as unknown as DocForm, { t: (key, named) => t(key, named ?? {}), system });

const formatNumber = (v: number) => String(Number(v.toFixed(2)));

/** the capacity of one Pod as the platform reads it (the entered figure and what the history says), for the module being edited; none for a module that is not saved */
const capacityReport = ref<Api.Forecast.CapacityReport | null>(null);
async function loadCapacity(id?: number) {
  capacityReport.value = null;
  if (!id) return;
  const { data } = await fetchGetModuleCapacity(id);
  capacityReport.value = data ?? null;
}

/**
 * What the capacity settings come to, worked out from the form and shown beside it: the utilization of a Pod's request, the safe load of a Pod in requests per second, and
 * what the least and the most replicas can carry. A card with no figure behind it says why (not set, no history, not enough data, calculation failed); it never shows a
 * number that has no source, and a module that is not saved has no history to read.
 */
const capacityCards = computed<CapacityCardData[]>(() => {
  const m = (key: string, named?: Record<string, unknown>) => t(`page.forecast.modules.${key}`, named ?? {});
  const fx = (v: number) => formatNumber(v);
  const fmtPct = (v: number) => `${formatNumber(v * 100)}%`;
  const line = (label: string, ...tokens: FormulaLine['tokens']): FormulaLine[] => [{ label, tokens }];
  const report = capacityReport.value;
  const reserveSet = form.target_utilization > 0 && form.target_utilization <= 1;

  // the safe load of one Pod: the figure that was entered; what the history says of it is only shown beside it (see the capacity cards)
  let pod: Pick<CapacityCardData, 'state' | 'value' | 'sub'> & { number: number };
  if (form.pod_capacity_rps > 0) {
    pod = {
      state: 'ready',
      value: `${fx(form.pod_capacity_rps)} RPS`,
      sub: m('capPodManualSub'),
      number: form.pod_capacity_rps
    };
  } else {
    pod = { state: 'not_set', value: '', sub: m('capPodNotSet'), number: 0 };
  }

  const total = (replicas: number, what: string): Pick<CapacityCardData, 'state' | 'value' | 'sub'> => {
    if (!(replicas > 0)) return { state: 'not_set', value: '', sub: m('capTotalNoReplicas', { what }) };
    if (pod.state !== 'ready') return { state: pod.state, value: '', sub: m('capTotalNoPod') };
    return {
      state: 'ready',
      value: `${fx(pod.number * replicas)} RPS`,
      sub: m('capTotalSub', { replicas, rps: fx(pod.number) })
    };
  };
  const minTotal = total(form.min_replicas, m('capReplicasMin'));
  const maxTotal = total(form.max_replicas, m('capReplicasMax'));
  return [
    {
      key: 'util',
      label: m('capCardUtil'),
      state: reserveSet ? 'ready' : 'not_set',
      value: fmtPct(form.target_utilization),
      sub: reserveSet ? m('capUtilSub', { value: fx(form.target_utilization) }) : m('capUtilNotSet'),
      meaning: m('capMeaningUtil'),
      source: m('capSourceUtil'),
      formula: line(m('capFormulaUtil'), nameToken(m('capFormulaUtil')), opToken('='), coefToken(m('coeffReserve'))),
      period: m('capPeriodUtil')
    },
    {
      key: 'pod',
      label: m('capCardPod'),
      ...pod,
      // what the history says is a figure inferred from the load: shown beside the entered capacity, never used as it
      sub:
        pod.sub +
        (report?.estimate_state === 'ready' && report.estimate > 0
          ? ` · ${m('capPodReference', { rps: fx(report.estimate) })}`
          : ''),
      meaning: m('capMeaningPod'),
      source: m('capSourcePodManual'),
      formula: line(
        m('capFormulaPodManual'),
        nameToken(m('capFormulaPodManual')),
        opToken('='),
        resToken(m('podCapacity'))
      ),
      period: m('capPeriodPodManual')
    },
    {
      key: 'min',
      label: m('capCardMin'),
      ...minTotal,
      meaning: m('capMeaningTotal'),
      source: m('capSourceTotal'),
      formula: line(
        m('capFormulaMin'),
        nameToken(m('capFormulaMin')),
        opToken('='),
        nameToken(m('capReplicasMin')),
        opToken('×'),
        nameToken(m('capCardPod'))
      ),
      period: m('capPeriodTotal')
    },
    {
      key: 'max',
      label: m('capCardMax'),
      ...maxTotal,
      meaning: m('capMeaningTotal'),
      source: m('capSourceTotal'),
      formula: line(
        m('capFormulaMax'),
        nameToken(m('capFormulaMax')),
        opToken('='),
        nameToken(m('capReplicasMax')),
        opToken('×'),
        nameToken(m('capCardPod'))
      ),
      period: m('capPeriodTotal')
    }
  ];
});

/** how the replicas are worked out with the settings of the form: which items take part and which lack what they need, then the largest of them inside the bounds */
const replicaFlow = computed(() => {
  const m = (key: string, named?: Record<string, unknown>) => t(`page.forecast.modules.${key}`, named ?? {});
  const headroom = formatNumber(form.headroom_ratio || 1);
  const cap = form.pod_capacity_rps;
  const lines: Array<{ on: boolean; text: string }> = [];
  if (form.replica_mode === 'fixed') {
    lines.push(
      cap > 0
        ? { on: true, text: m('flowFixed', { headroom, cap: formatNumber(cap) }) }
        : { on: false, text: m('flowFixedOff') }
    );
  } else {
    lines.push(
      cap > 0
        ? { on: true, text: m('flowThroughputOn', { headroom, cap: formatNumber(cap) }) }
        : { on: false, text: m('flowThroughputOff') }
    );
    lines.push(
      form.pod_cpu_request_milli > 0
        ? { on: true, text: m('flowCpuOn', { headroom, request: form.pod_cpu_request_milli }) }
        : { on: false, text: m('flowCpuOff') }
    );
    lines.push(
      form.pod_memory_request_mib > 0
        ? { on: true, text: m('flowMemoryOn', { headroom, request: formatNumber(form.pod_memory_request_mib) }) }
        : { on: false, text: m('flowMemoryOff') }
    );
    lines.push(
      form.jvm_heap_pressure > 0
        ? { on: true, text: m('flowJvmOn', { threshold: formatNumber(form.jvm_heap_pressure) }) }
        : { on: false, text: m('flowJvmOff') }
    );
    lines.push({ on: true, text: m('flowResult', { min: form.min_replicas || '-', max: form.max_replicas || '-' }) });
  }
  lines.push({ on: true, text: m('flowRps') });
  return lines;
});

/** what decides the module now: one mode at a time (the forecast, the recommendation mode, or one of the three strategies), or nothing */
const modeKey = computed<DecisionMode>(() => decisionModeOf(form));
/** the forecast is part of the module only while it decides: the data it trains on and the score that holds an algorithm back are for it alone */
const predicts = computed(() => modeKey.value === 'algorithm' && form.predict_mode !== 'none');
/** the modes in the order they are listed, each with whether it is on and what has to be switched off before it can be */
const decisionRows = computed(() =>
  DECISION_MODES.map(key => {
    const blocking = modeBlocking(modeKey.value, key);
    return {
      key,
      on: modeKey.value === key,
      strategy: STRATEGY_MODES.includes(key),
      blockedBy: blocking ? t(`page.forecast.modules.decision_${blocking}`) : ''
    };
  })
);
/** switches a mode on (the others are off by then: a mode that conflicts cannot be switched on) or off (nothing decides) */
function setMode(key: DecisionMode, on: boolean) {
  if (on && modeBlocking(modeKey.value, key)) return;
  Object.assign(form, flagsOfMode(on ? key : 'none'));
  if (on && key === 'algorithm' && form.predict_mode === 'none') form.predict_mode = 'dynamic';
}
/** the sentence that says what decides now, and what the run mode lets the decision do to the cluster */
const decisionText = computed(() => t(`page.forecast.modules.decisionNow_${modeKey.value}`));
const modeText = computed(() => {
  const label = modeOptions.value.find(option => option.value === form.mode)?.label ?? form.mode;
  return t('page.forecast.modules.strategyMode', {
    mode: label,
    effect: t(`page.forecast.modules.strategyMode_${form.mode}`)
  });
});

/** the replica bounds in one sentence with the figures of the form: what the ceiling is now and what the hard maximum and the expansion speed do (or that they do nothing) */
const boundsNote = computed(() => {
  const m = (key: string, named?: Record<string, unknown>) => t(`page.forecast.modules.${key}`, named ?? {});
  const { min_replicas: min, max_replicas: max } = form;
  if (!(max > 0)) return m('boundsMissing', { what: m('boundsMissingMax'), side: m('boundsSideMax') });
  if (!(min > 0)) return `${m('boundsFixed', { min: 0, max })}`;
  return m('boundsFixed', { min, max });
});

/** a floor set times its coefficient, rounded up (0 = no floor; no coefficient = 1) */
function scaledFloor(floor: number, factor: number) {
  if (!(floor > 0)) return 0;
  return Math.ceil(floor * (factor > 0 ? factor : 1));
}

/** the effective floors with the figures of the form: the floor set times its coefficient (0 = the floor as it is), as the platform works them out; the floor set is not changed by it */
const effectiveFloor = computed(() => ({
  cpu: scaledFloor(form.min_cpu_milli, form.floor_cpu_factor),
  memory: scaledFloor(form.min_memory_mib, form.floor_memory_factor)
}));
const floorFactorNote = computed(() => {
  const m = (key: string, named?: Record<string, unknown>) => t(`page.forecast.modules.${key}`, named ?? {});
  const factor = (value: number) => formatNumber(value > 0 ? value : 1);
  return m('floorFactorNote', {
    cpuSet: form.min_cpu_milli || 0,
    cpuFactor: factor(form.floor_cpu_factor),
    cpu: effectiveFloor.value.cpu,
    memorySet: form.min_memory_mib || 0,
    memoryFactor: factor(form.floor_memory_factor),
    memory: formatNumber(effectiveFloor.value.memory)
  });
});

/** the floor coefficient with the figures of the form: the stated Pod request times it, against the fixed floor value, the larger is the lower bound */
const floorNote = computed(() => {
  const m = (key: string, named?: Record<string, unknown>) => t(`page.forecast.modules.${key}`, named ?? {});
  const stated = form.pod_cpu_request_milli;
  if (!(stated > 0)) return m('floorNoteNoRequest');
  const byRatio = Math.ceil(stated * form.floor_ratio);
  const fixed = effectiveFloor.value.cpu;
  return m('floorNote', {
    stated,
    ratio: formatNumber(form.floor_ratio),
    byRatio,
    fixed: fixed > 0 ? fixed : '-',
    floor: Math.max(byRatio, fixed)
  });
});

/** what the fixed replicas do now: on and holding a count, off with a count kept, or not set */
const fixedNote = computed(() => {
  const m = (key: string, named?: Record<string, unknown>) => t(`page.forecast.modules.${key}`, named ?? {});
  if (form.fixed_replicas_enabled) return m('fixedNoteOn', { n: form.fixed_replicas || '-' });
  if (form.fixed_replicas > 0) return m('fixedNoteOffKept', { n: form.fixed_replicas });
  return m('fixedNoteOff');
});

/** what the step and the cooldown of a direction add up to */
function paceLine(direction: 'up' | 'down', step: number, cooldown: number) {
  const m = (key: string, named?: Record<string, unknown>) => t(`page.forecast.modules.${key}`, named ?? {});
  const parts = [
    step > 0 ? m('paceStep', { step }) : '',
    cooldown > 0 ? m('paceCooldown', { sec: cooldown }) : ''
  ].filter(Boolean);
  return m('paceLine', {
    dir: m(direction === 'up' ? 'paceUp' : 'paceDown'),
    parts: parts.length ? parts.join(m('paceJoin')) : m('paceNone')
  });
}
const paceNote = computed(() => ({
  up: paceLine('up', form.scale_up_max_step, form.scale_up_cooldown_seconds),
  down: paceLine('down', form.scale_down_max_step, form.scale_down_cooldown_seconds)
}));

/** a time in seconds as the flow writes it: whole minutes as minutes, else seconds; "-" when the parameter was not read */
function spanText(seconds: number | null) {
  if (seconds === null) return '-';
  if (seconds > 0 && seconds % 60 === 0) return t('page.forecast.modules.spanMinutes', { n: seconds / 60 });
  return t('page.forecast.modules.spanSeconds', { n: seconds });
}

/** the way of an outage of the platform and of its end, with the times the system parameters hold */
const fallbackFlow = computed(() => {
  const m = (key: string, named?: Record<string, unknown>) => t(`page.forecast.modules.${key}`, named ?? {});
  return [
    m('flowOk'),
    m('flowCache', { cache: spanText(operatorTimes.cache) }),
    m('flowHold', { hold: spanText(operatorTimes.hold) }),
    m('flowDegraded', { cooldown: spanText(operatorTimes.cooldown) }),
    m('flowRecover', { answers: operatorTimes.answers ?? '-', stable: spanText(operatorTimes.stable) }),
    m('flowRecord')
  ];
});

/** the bounds that have a "?" of the full kind (definition, formula, example, scope) */
const boundDocs: Record<string, ParamId | undefined> = { min_cpu_milli: 'minCpu', min_memory_mib: 'minMemory' };

const paceFields = ['scaleUpMaxStep', 'scaleDownMaxStep', 'scaleUpCooldown', 'scaleDownCooldown'] as const;
const paceModel = {
  scaleUpMaxStep: 'scale_up_max_step',
  scaleDownMaxStep: 'scale_down_max_step',
  scaleUpCooldown: 'scale_up_cooldown_seconds',
  scaleDownCooldown: 'scale_down_cooldown_seconds'
} as const;
const resourceClassOptions = computed(() =>
  (['', 'cpu', 'memory', 'gpu', 'balanced'] as const).map(value => ({
    label: t(`page.forecast.modules.resourceClass_${value || 'auto'}`),
    value
  }))
);
/**
 * The resource class of the module being edited as the form now has it: at the basis chosen, with the class set in the form. When a class that was set is taken away, what the use
 * says is known only after saving.
 */
const classShown = computed<Api.Forecast.ModuleClass | null>(() => {
  const measured = editing.value?.classes?.[form.rec_caliber || 'MAX'] ?? null;
  if (form.resource_class) {
    return measured ? { ...measured, class: form.resource_class, from: 'module' } : null;
  }
  return editing.value?.resource_class ? null : measured;
});
/** the share of the window that must have data: the system's, or the module's own */
const recCoverageOptions = computed(() =>
  ([0, 10, 20, 25, 30, 40, 50, 60, 70, 80] as const).map(value => ({
    label: value === 0 ? t('page.forecast.modules.recCoverage_0') : `${value}%`,
    value
  }))
);
// the floor and the cap that hold a recommendation: a guardrail on the result, not a forecast (0 = not set)
const resourceBounds = [
  { model: 'min_cpu_milli', label: 'minCpu', hint: 'floorHint' },
  { model: 'max_cpu_milli', label: 'maxCpu', hint: 'capHint' },
  { model: 'min_memory_mib', label: 'minMemory', hint: 'floorHint' },
  { model: 'max_memory_mib', label: 'maxMemory', hint: 'capHint' },
  { model: 'min_gpu', label: 'minGpu', hint: 'floorHint' },
  { model: 'max_gpu', label: 'maxGpu', hint: 'capHint' }
] as const;

// ---- the preview of a metric, asked for on demand: choose the module and its metric, then the same query test dialog as the
// Metrics dataset page runs the PromQL against Prometheus (the dialog also takes a PromQL typed by hand, e.g. a log metric)
const testerVisible = ref(false);
const testerInitial = ref<Partial<QueryConfig>>({});
const pickVisible = ref(false);
const pick = reactive({ moduleId: null as number | null, key: null as string | null });
const pickSources = ref<Api.Forecast.DatasetSource[]>([]);
const moduleChoices = computed(() => rows.value.map(item => ({ label: item.name, value: item.id })));
const metricChoices = computed(() => pickSources.value.map(item => ({ label: item.name, value: item.key })));

async function loadPickSources() {
  pick.key = null;
  pickSources.value = [];
  if (!pick.moduleId) return;
  const { data } = await fetchGetModuleSources(pick.moduleId);
  pickSources.value = data || [];
  pick.key = pickSources.value[0]?.key ?? null;
}

function openPreview() {
  pick.moduleId = rows.value[0]?.id ?? null;
  pickVisible.value = true;
  loadPickSources();
}

/** The module whose workload fills the variables of the query being previewed. */
const testerModuleId = ref<number | null>(null);

/** Shows what a metric of a module returns now: its query is run at once against Prometheus, in the preview dialog. */
function showPreview(
  moduleId: number | null,
  source?: Pick<Api.Forecast.DatasetSource, 'datasource_id' | 'query' | 'level' | 'unit' | 'step_seconds'> & {
    kind: string;
  } & Partial<Pick<Api.Forecast.DatasetSource, 'query_step_seconds' | 'scale' | 'precision'>>
) {
  testerModuleId.value = moduleId;
  testerInitial.value = source
    ? {
        datasource_id: source.datasource_id,
        query: source.query,
        level: source.level,
        metric: source.kind,
        unit: source.unit,
        step_seconds: source.query_step_seconds || source.step_seconds,
        scale: source.scale,
        precision: source.precision
      }
    : {};
  pickVisible.value = false;
  testerVisible.value = true;
}

function runPreview() {
  showPreview(
    pick.moduleId,
    pickSources.value.find(item => item.key === pick.key)
  );
}

/** what a registered module still lacks, in words, for a tooltip or the notice of the form */
function blockersText(codes?: string[] | null) {
  return joinClauses((codes ?? []).map(code => t(`page.forecast.modules.blocker_${code}`)));
}

// ---- what a module needs before it can do anything: the person is guided to the few parameters to fill, not to a recommendation of the dashboard (a new module has no analysis to read)
interface GuideItem {
  key: string;
  done: boolean;
}
const guide = computed<GuideItem[]>(() => [
  { key: 'workload', done: Boolean(form.namespace.trim() && form.workload.trim()) },
  { key: 'podRequests', done: form.pod_cpu_request_milli > 0 && form.pod_memory_request_mib > 0 },
  { key: 'replicaBounds', done: form.max_replicas > 0 && form.max_replicas >= form.min_replicas }
]);
const guideOpen = computed(() => guide.value.some(item => !item.done));

// ---- the parameters of another module onto this one (a module is switched off to take them; it is one step, and the form is then edited as usual)
const copyFrom = ref<number | null>(null);
const copyGroups = ref<string[]>(['replicas', 'data', 'resources', 'predict', 'sources', 'periods']);
const copyOptions = ref<Array<{ label: string; value: number }>>([]);
const copying = ref(false);
/** what the last copy did: what was taken, and what was left and why (shown under the button, so the reasons are not lost with a toast) */
const copyResult = ref<{ copied: string[]; skipped: Array<{ what: string; reason: string }> } | null>(null);
const COPY_GROUPS = ['replicas', 'data', 'resources', 'predict', 'sources', 'periods'] as const;

async function searchCopySources(keyword = '') {
  const { data } = await fetchGetForecastModules({ page: 1, page_size: 20, keyword: keyword || undefined });
  copyOptions.value = (data?.list ?? [])
    .filter(item => item.id !== editing.value?.id)
    .map(item => ({
      label: `${item.name} (${item.namespace}/${item.workload}${item.cluster ? ` · ${item.cluster}` : ''})`,
      value: item.id
    }));
}

async function copyFromModule() {
  const target = editing.value;
  if (!target || !copyFrom.value) {
    message.warning(t('page.forecast.modules.copyPick'));
    return;
  }
  if (!copyGroups.value.length) {
    message.warning(t('page.forecast.modules.copyGroupsNone'));
    return;
  }
  copying.value = true;
  try {
    const { data, error } = await fetchCopyModuleConfig(target.id, {
      from_id: copyFrom.value,
      groups: copyGroups.value
    });
    if (error || !data) return;
    message.success(t('page.forecast.modules.copyDone', { groups: joinList(data.copied) || '-' }));
    // the form shows what the module has now (what was typed and not saved is replaced), and the list too
    const fresh = await fetchGetForecastModule(target.id);
    if (fresh.data) open(fresh.data);
    copyResult.value = { copied: data.copied ?? [], skipped: data.skipped ?? [] };
    load();
  } finally {
    copying.value = false;
  }
}

function open(row?: Api.Forecast.Module) {
  editing.value = row;
  copyFrom.value = null;
  copyResult.value = null;
  if (row && !row.enabled) searchCopySources();
  cloneSource.value = undefined;
  Object.assign(form, emptyForm());
  if (row) {
    Object.assign(form, {
      ...row,
      pod_memory_request_mib: (row.pod_memory_request_bytes || 0) / MIB,
      target_utilization: row.target_utilization || 0,
      oom_calc_working_set_ratio: row.oom_calc_working_set_ratio || 1,
      oom_calc_limit_ratio: row.oom_calc_limit_ratio || 1,
      oom_calc_history_ratio: row.oom_calc_history_ratio || 1,
      max_shortfall: row.max_shortfall || 0.5,
      min_memory_mib: row.min_memory_bytes / MIB,
      max_memory_mib: row.max_memory_bytes / MIB,
      fallback_memory_mib: row.fallback_memory_bytes / MIB
    });
    // a stored module with two modes on (an upgrade leaves none, an old API could) is shown as what really decides it
    Object.assign(form, flagsOfMode(decisionModeOf(form)));
  }
  visible.value = true;
  loadCapacity(row?.id);
  nextTick(() => {
    periodEditor.value?.load(row?.id);
    triggerEditor.value?.load(row?.id);
    metricsEditor.value?.load(row?.id);
    oomMetricsEditor.value?.load(row?.id);
    jvmMetricsEditor.value?.load(row?.id);
    boardMetricsEditor.value?.load(row?.id);
  });
}

function payloadFromForm(): Api.Forecast.ModulePayload {
  return {
    name: form.name.trim(),
    description: form.description,
    enabled: form.enabled,
    mode: form.mode,
    predict_enabled: form.predict_enabled,
    predict_mode: form.predict_mode,
    predict_algorithm: form.predict_mode === 'fixed' ? form.predict_algorithm : '',
    cluster: form.cluster,
    namespace: form.namespace.trim(),
    workload_kind: form.workload_kind,
    workload: form.workload.trim(),
    service: form.service.trim(),
    container: form.container.trim(),
    lookback_hours: form.lookback_hours,
    horizon_minutes: form.horizon_minutes,
    step_seconds: form.step_seconds,
    window_steps: form.window_steps,
    min_points: form.min_points,
    run_interval_minutes: form.run_interval_minutes,
    max_fill_steps: form.max_fill_steps,
    fallback_min_history_ratio: form.fallback_min_history_ratio,
    max_missing_ratio: form.max_missing_ratio,
    replica_mode: form.replica_mode,
    capacity_mode: form.capacity_mode,
    pod_cpu_request_milli: form.pod_cpu_request_milli,
    pod_memory_request_bytes: Math.round(form.pod_memory_request_mib * MIB),
    target_utilization: form.target_utilization,
    rec_p90_target: form.rec_p90_target,
    rec_p95_target: form.rec_p95_target,
    rec_p99_target: form.rec_p99_target,
    rec_limit_guard: form.rec_limit_guard,
    rec_protection: form.rec_protection,
    rec_sustain_minutes: form.rec_sustain_minutes,
    rec_cpu_request_headroom: form.rec_cpu_request_headroom,
    rec_memory_request_headroom: form.rec_memory_request_headroom,
    rec_cpu_limit_factor: form.rec_cpu_limit_factor,
    rec_memory_limit_factor: form.rec_memory_limit_factor,
    oom_calc_working_set_ratio: form.oom_calc_working_set_ratio,
    oom_calc_limit_ratio: form.oom_calc_limit_ratio,
    oom_calc_history_ratio: form.oom_calc_history_ratio,
    floor_ratio: form.floor_ratio,
    floor_cpu_factor: form.floor_cpu_factor || 0,
    floor_memory_factor: form.floor_memory_factor || 0,
    max_shortfall: form.max_shortfall,
    ttl_seconds: form.ttl_seconds,
    min_cpu_milli: form.min_cpu_milli,
    max_cpu_milli: form.max_cpu_milli,
    min_memory_bytes: Math.round(form.min_memory_mib * MIB),
    max_memory_bytes: Math.round(form.max_memory_mib * MIB),
    min_replicas: form.min_replicas,
    max_replicas: form.max_replicas,
    fallback_cpu_milli: form.fallback_cpu_milli,
    fallback_memory_bytes: Math.round(form.fallback_memory_mib * MIB),
    fallback_replicas: form.fallback_replicas,
    fixed_replicas: form.fixed_replicas,
    fixed_replicas_enabled: form.fixed_replicas_enabled,
    periods_enabled: form.periods_enabled,
    triggers_enabled: form.triggers_enabled,
    node_pool_enabled: form.node_pool_enabled,
    rec_caliber: form.rec_caliber,
    decision_source: form.decision_source,
    headroom_ratio: form.headroom_ratio,
    limit_cpu_ratio: form.limit_cpu_ratio,
    limit_memory_ratio: form.limit_memory_ratio,
    scale_up_max_step: form.scale_up_max_step,
    scale_down_max_step: form.scale_down_max_step,
    scale_up_cooldown_seconds: form.scale_up_cooldown_seconds,
    scale_down_cooldown_seconds: form.scale_down_cooldown_seconds,
    rec_window_minutes: form.rec_window_minutes,
    rec_coverage_percent: form.rec_coverage_percent,
    resource_class: form.resource_class,
    pod_capacity_rps: form.pod_capacity_rps,
    timezone: form.timezone.trim() || 'Asia/Shanghai',
    min_score: form.min_score,
    min_gpu: form.min_gpu,
    max_gpu: form.max_gpu,
    fallback_gpu: form.fallback_gpu,
    oom_lookback_days: form.oom_lookback_days,
    oom_memory_uplift: form.oom_memory_uplift,
    oom_weight_enabled: form.oom_weight_enabled,
    oom_weight: form.oom_weight,
    jvm_heap_pressure: form.jvm_heap_pressure,
    recover_cycles: form.recover_cycles
  };
}

function clone(row: Api.Forecast.Module) {
  open(row);
  editing.value = undefined;
  cloneSource.value = row;
  Object.assign(form, { name: `${row.name}-copy`, enabled: false });
  // the periods and metrics are copied from the source once the clone exists, so the editors start empty
  nextTick(() => {
    periodEditor.value?.load();
    triggerEditor.value?.load();
    metricsEditor.value?.load();
    oomMetricsEditor.value?.load();
    jvmMetricsEditor.value?.load();
    boardMetricsEditor.value?.load();
  });
}

async function copyConfiguration(sourceId: number, targetId: number) {
  const [sourceList, periodList, triggerList] = await Promise.all([
    fetchGetModuleSources(sourceId),
    fetchGetPeriods(sourceId),
    fetchGetTriggers(sourceId)
  ]);
  // creating the sources in their original order gives them the same series keys
  for (const source of [...(sourceList.data || [])].sort((a, b) => a.id - b.id)) {
    await fetchCreateModuleSource(targetId, {
      name: source.name,
      kind: source.kind,
      resource: source.resource,
      mapping_id: source.mapping_id,
      priority: source.priority,
      weight: source.weight,
      stat: source.stat,
      basis: source.basis,
      window_hours: source.window_hours,
      threshold: source.threshold,
      enabled: source.enabled,
      remark: source.remark
    });
  }
  for (const p of periodList.data || []) {
    const { id: _id, module_id: _moduleId, ...rest } = p;
    await fetchCreatePeriod(targetId, rest);
  }
  for (const trigger of triggerList.data || []) {
    const { id: _id, module_id: _moduleId, ...rest } = trigger;
    await fetchCreateTrigger(targetId, rest);
  }
}

async function save() {
  if (!form.name.trim() || !form.namespace.trim() || !form.workload.trim()) {
    message.warning(t('page.forecast.modules.required'));
    return;
  }
  if (form.fixed_replicas_enabled && !(form.fixed_replicas >= 1)) {
    message.warning(t('page.forecast.modules.fixedReplicasRequired'));
    return;
  }
  if (form.predict_enabled && form.predict_mode === 'fixed' && !form.predict_algorithm) {
    message.warning(t('page.forecast.modules.predictAlgorithmRequired'));
    return;
  }
  const editorProblem =
    metricsEditor.value?.problem(form.step_seconds) ||
    oomMetricsEditor.value?.problem(form.step_seconds) ||
    jvmMetricsEditor.value?.problem(form.step_seconds) ||
    boardMetricsEditor.value?.problem(form.step_seconds) ||
    periodEditor.value?.problem() ||
    triggerEditor.value?.problem();
  if (editorProblem) {
    message.warning(editorProblem);
    return;
  }
  saving.value = true;
  try {
    const id = editing.value?.id;
    const payload = payloadFromForm();
    const { data, error } = id
      ? await fetchUpdateForecastModule(id, payload)
      : await fetchCreateForecastModule(payload);
    if (!error) {
      if (!id && cloneSource.value && data) await copyConfiguration(cloneSource.value.id, data.id);
      cloneSource.value = undefined;
      const savedId = id ?? data?.id;
      // each part says what failed; the success message is only for a save in which every part went through
      let complete = true;
      if (savedId && (await periodEditor.value?.save(savedId)) === false) {
        complete = false;
        message.warning(t('page.forecast.periods.saveFailed'));
      }
      const metricsSaved = !savedId || (await metricsEditor.value?.save(savedId)) !== false;
      const oomSaved = !savedId || (await oomMetricsEditor.value?.save(savedId)) !== false;
      const jvmSaved = !savedId || (await jvmMetricsEditor.value?.save(savedId)) !== false;
      const boardSaved = !savedId || (await boardMetricsEditor.value?.save(savedId)) !== false;
      // a trigger reads a metric of the module, so the triggers are written after the metrics
      if (savedId && (await triggerEditor.value?.save(savedId)) === false) {
        complete = false;
        message.warning(t('page.forecast.triggers.saveFailed'));
      }
      if (!metricsSaved || !oomSaved || !jvmSaved || !boardSaved) {
        complete = false;
        message.warning(t('page.forecast.moduleMetrics.saveFailed'));
      }
      if (complete) {
        visible.value = false;
        message.success(id ? t('common.modifySuccess') : t('common.addSuccess'));
      } else if (savedId) {
        // the window stays open. The module exists now, so the next save updates it and cannot make a second one; the rows
        // are read again from the server, so what is shown is what is stored and a retry cannot repeat what went through
        if (!id && data) editing.value = data;
        await Promise.all([
          periodEditor.value?.load(savedId),
          triggerEditor.value?.load(savedId),
          metricsEditor.value?.load(savedId),
          oomMetricsEditor.value?.load(savedId),
          jvmMetricsEditor.value?.load(savedId),
          boardMetricsEditor.value?.load(savedId),
          loadCapacity(savedId)
        ]);
      }
      await load();
    }
  } finally {
    saving.value = false;
  }
}

const batchActions = computed(() => [
  { key: 'enable', label: t('common.enable') },
  { key: 'disable', label: t('common.disable') },
  { key: 'copy', label: t('page.forecast.modules.batchCopy') },
  { key: 'delete', label: t('common.delete'), danger: true }
]);

/** the parameters of one module onto the ones that are selected */
const batchCopyShow = ref(false);
/** the module whose running state and decision basis are shown */
const stateOf = ref<number | null>(null);

async function runBatch(action: string) {
  if (action === 'copy') {
    batchCopyShow.value = true;
    return;
  }
  const { data, error } = await fetchBatchModules({
    action: action as 'enable' | 'disable' | 'delete',
    ids: checkedRowKeys.value
  });
  if (error || !data) return;
  if (data.failed.length) {
    message.warning(
      t('common.batchPartial', {
        done: data.done,
        failed: data.failed.length,
        reason: reasonText(data.failed[0].error)
      })
    );
  } else {
    message.success(t('common.batchDone', { done: data.done }));
  }
  checkedRowKeys.value = [];
  await load();
}

async function remove(id: number) {
  const { error } = await fetchDeleteForecastModule(id);
  if (!error) {
    message.success(t('common.deleteSuccess'));
    await load();
  }
}

// ---- table

/** the width of the row buttons */
function actionsWidth() {
  return operateWidth([
    t('common.edit'),
    t('common.delete'),
    t('page.moduleState.button'),
    t('page.forecast.modules.clone'),
    t('page.forecast.modules.need'),
    t('page.forecast.modules.paramsView.button')
  ]);
}

/** how the running state is judged: the states in their order, each with what it means */
const stateHelp = () =>
  `${t('page.moduleState.order')} ${MODULE_STATES.map(state =>
    labelled(t(`page.moduleState.state_${state}`), t(`page.moduleState.stateShort_${state}`))
  ).join(' ')}`;

/**
 * The chips of the table (the run mode, the switch and the state) are made one way: the same size, an icon in front, and one colour for one meaning (grey nothing
 * is running or asked, blue it only recommends, orange it changes the Pod when it is created, green it is on and well).
 */
interface ChipLook {
  type: 'default' | 'info' | 'success' | 'warning' | 'error';
  icon: string;
}
const MODE_LOOK: Record<string, ChipLook> = {
  observe: { type: 'default', icon: 'carbon:view' },
  recommend: { type: 'info', icon: 'carbon:idea' },
  admission: { type: 'warning', icon: 'carbon:security' },
  auto: { type: 'success', icon: 'carbon:automatic' }
};
function chip(look: ChipLook, text: string, title?: string) {
  return h(
    NTag,
    { type: look.type, bordered: false, size: 'small', title },
    {
      icon: () => h(SvgIcon, { icon: look.icon }),
      default: () => text
    }
  );
}

const columnMap: Record<string, any> = {
  __selection__: { type: 'selection', width: 42, minWidth: 42 },
  id: { title: t('common.id'), key: 'id', width: 70, align: 'center' },
  name: {
    title: t('page.forecast.modules.name'),
    key: 'name',
    width: 170,
    resizable: true,
    render: (row: Api.Forecast.Module) => copyCell(row.name)
  },
  cluster: {
    title: t('page.forecast.modules.cluster'),
    key: 'cluster',
    width: 120,
    resizable: true,
    render: (row: Api.Forecast.Module) => row.cluster || clusters.value.find(c => c.is_default)?.name || '-'
  },
  namespace: { title: t('page.forecast.modules.namespace'), key: 'namespace', width: 140, resizable: true },
  workload: {
    title: t('page.forecast.modules.workload'),
    key: 'workload',
    width: 160,
    resizable: true,
    render: (row: Api.Forecast.Module) => copyCell(row.workload)
  },
  workload_kind: { title: t('page.forecast.modules.workloadKind'), key: 'workload_kind', width: 130, resizable: true },
  mode: {
    title: t('page.forecast.modules.mode'),
    key: 'mode',
    width: 130,
    align: 'center',
    render: (row: Api.Forecast.Module) =>
      chip(MODE_LOOK[row.mode] ?? MODE_LOOK.observe, t(`page.forecast.modules.mode_${row.mode}`))
  },
  enabled: {
    title: t('page.datasource.connections.enabled'),
    key: 'enabled',
    width: 100,
    align: 'center',
    render: (row: Api.Forecast.Module) =>
      row.enabled
        ? chip({ type: 'success', icon: 'carbon:checkmark-filled' }, t('common.enable'))
        : chip({ type: 'default', icon: 'carbon:subtract-alt' }, t('common.disable'))
  },
  status: {
    title: () => helpTitle(t('page.forecast.modules.runState'), stateHelp()),
    key: 'status',
    width: 200,
    render: (row: Api.Forecast.Module) => {
      const state = row.summary?.state ?? (row.enabled ? 'waiting' : 'disabled');
      const tags: ReturnType<typeof h>[] = [];
      if (state === 'disabled' && row.auto_registered) {
        tags.push(
          chip(
            { type: 'warning', icon: 'carbon:warning-alt' },
            row.enable_blockers?.length
              ? t('page.forecast.modules.registeredPending')
              : t('page.forecast.modules.registeredReady'),
            blockersText(row.enable_blockers)
          )
        );
      } else {
        // a degraded module names the figures that fell back; the reasons are in the window the state opens
        const fields = Object.keys(row.summary?.degraded_fields ?? {}).map(field =>
          t(`page.moduleState.short_${field}`)
        );
        const words = t(`page.moduleState.state_${state}`);
        tags.push(
          chip(
            { type: MODULE_STATE_TYPE[state], icon: MODULE_STATE_ICON[state] },
            state === 'degraded' && fields.length
              ? `${words}${t('page.moduleState.colon')}${fields.join(t('page.moduleState.join'))}`
              : words,
            t(`page.moduleState.stateShort_${state}`)
          )
        );
      }
      if (row.summary?.oom_floor)
        tags.push(chip({ type: 'error', icon: 'carbon:warning-filled' }, t('page.forecast.recommendations.oomFloor')));
      return h(
        'span',
        { class: 'inline-flex flex-wrap items-center gap-4px cursor-pointer', onClick: () => (stateOf.value = row.id) },
        tags
      );
    }
  },
  // the replicas that run now next to the ones the newest recommendation asks for
  replicas: {
    title: () => helpTitle(t('page.forecast.modules.colReplicas'), t('page.forecast.modules.replicasHelp')),
    key: 'replicas',
    width: 140,
    align: 'center',
    // two figures and an arrow: there is no one value to copy
    copy: false,
    render: (row: Api.Forecast.Module) => {
      if (row.workload_kind === 'DaemonSet') return '-';
      const now = row.summary?.actual_replicas;
      const target = row.summary?.replicas;
      return `${now ?? '-'} → ${target ?? '-'}`;
    }
  },
  predict: {
    title: () => helpTitle(t('page.forecast.modules.colDecision'), t('page.forecast.modules.decisionHint')),
    key: 'predict',
    width: 160,
    align: 'center',
    render: (row: Api.Forecast.Module) => {
      const mode = decisionModeOf(row);
      const label = t(`page.forecast.modules.decision_${mode}`);
      const text = mode === 'algorithm' && row.predict_mode === 'fixed' ? `${label} · ${row.predict_algorithm}` : label;
      const type = mode === 'none' ? 'default' : STRATEGY_MODES.includes(mode) ? 'warning' : 'success';
      return h(
        NTag,
        { type, bordered: false, size: 'small', class: 'cursor-pointer', onClick: () => (stateOf.value = row.id) },
        () => text
      );
    }
  },
  module_class: {
    title: () => helpTitle(t('page.forecast.modules.colClass'), t('page.forecast.modules.colClassHelp')),
    key: 'module_class',
    width: 120,
    align: 'center',
    render: (row: Api.Forecast.Module) => h(ResourceClassTag, { value: row.class })
  },
  cpu: {
    title: () => helpTitle(t('page.forecast.modules.colCpu'), t('page.forecast.modules.currentConfigHelp')),
    key: 'cpu',
    width: 130,
    align: 'center',
    render: (row: Api.Forecast.Module) =>
      h(
        'span',
        { title: formatResource('cpu', row.summary?.cpu_milli) },
        roundedResource('cpu', row.summary?.cpu_milli)
      )
  },
  memory: {
    title: () => helpTitle(t('page.forecast.modules.colMemory'), t('page.forecast.modules.currentConfigHelp')),
    key: 'memory',
    width: 130,
    align: 'center',
    render: (row: Api.Forecast.Module) =>
      h(
        'span',
        { title: formatResource('memory', row.summary?.memory_bytes) },
        roundedResource('memory', row.summary?.memory_bytes)
      )
  },
  gpu: {
    title: () => helpTitle(t('page.forecast.modules.colGpu'), t('page.forecast.modules.currentConfigHelp')),
    key: 'gpu',
    width: 100,
    align: 'center',
    render: (row: Api.Forecast.Module) => formatResource('gpu', row.summary?.gpu)
  },
  links: {
    title: t('page.forecast.modules.links'),
    key: 'links',
    width: 300,
    ellipsis: { tooltip: true },
    render: (row: Api.Forecast.Module) =>
      row.summary
        ? t('page.forecast.modules.linksText', {
            sources: row.sources?.filter(item => item.enabled).length ?? 0,
            total: row.sources?.length ?? 0,
            version: versionText(row.summary.latest_label, row.summary.latest_version)
          })
        : '-'
  },
  created_at: {
    title: t('common.createTime'),
    key: 'created_at',
    width: 170,
    align: 'center',
    render: (row: Api.Forecast.Module) => formatDateTime(row.created_at)
  },
  actions: {
    title: t('common.operate'),
    key: 'actions',
    // six buttons are wider than the table gives an operate column by itself: the width is also its minimum, so no button is cut
    width: actionsWidth(),
    minWidth: actionsWidth(),
    fixed: 'right',
    align: 'center',
    render: (row: Api.Forecast.Module) =>
      h(NSpace, { justify: 'center', size: 6, wrap: false }, () => [
        h(NButton, { size: 'tiny', type: 'primary', onClick: () => open(row) }, () => t('common.edit')),
        h(
          NPopconfirm,
          { onPositiveClick: () => remove(row.id) },
          {
            trigger: () => h(NButton, { size: 'tiny', type: 'error' }, () => t('common.delete')),
            default: () => t('common.confirmDelete')
          }
        ),
        h(NButton, { size: 'tiny', ...operateProps('view'), onClick: () => (stateOf.value = row.id) }, () =>
          t('page.moduleState.button')
        ),
        h(NButton, { size: 'tiny', ...operateProps('copy'), onClick: () => clone(row) }, () =>
          t('page.forecast.modules.clone')
        ),
        h(NButton, { size: 'tiny', ...operateProps('view'), onClick: () => (needTarget.value = row) }, () =>
          t('page.forecast.modules.need')
        ),
        h(NButton, { size: 'tiny', ...operateProps('view'), onClick: () => openParams(row) }, () =>
          t('page.forecast.modules.paramsView.button')
        )
      ])
  }
};
// the resource class is always shown; of the others the first ones within the platform's allowance are on by default
const defaultColumnKeys = [
  '__selection__',
  'name',
  'module_class',
  'predict',
  'status',
  'replicas',
  'mode',
  'enabled',
  'workload',
  'workload_kind',
  'cpu',
  'memory',
  'gpu',
  'actions'
];

const cfg = useTableColumnConfig({ pageCode: PAGE_CODE, columnMap, defaultKeys: defaultColumnKeys });

const modalTitle = computed(() =>
  editing.value ? t('page.forecast.modules.editTitle') : t('page.forecast.modules.addTitle')
);

onMounted(() => {
  cfg.initColumnConfig();
  loadAlgorithms();
  loadSystemDefaults();
  loadOperatorTimes();
  loadClusters();
  load();
});
</script>

<template>
  <div class="h-full flex-col overflow-hidden gap-12px">
    <ListSearchCard :model="searchParams" :action-span="6" @search="search" @reset="resetSearch">
      <NFormItemGi :span="8" :label="t('page.datasource.connections.keyword')">
        <NInput
          v-model:value="searchParams.keyword"
          clearable
          :placeholder="t('page.forecast.modules.keywordPlaceholder')"
          @keyup.enter="search"
        />
      </NFormItemGi>
      <NFormItemGi
        class="list-search-select-field list-search-short-field"
        :span="5"
        :label="t('page.forecast.modules.cluster')"
        data-cluster-filter
      >
        <NSelect
          v-model:value="searchParams.cluster"
          clearable
          filterable
          :placeholder="t('common.selectField', { field: t('page.forecast.modules.cluster') })"
          :options="clusterFilterOptions"
        />
      </NFormItemGi>
      <NFormItemGi
        class="list-search-select-field list-search-short-field"
        :span="5"
        :label="t('page.forecast.modules.mode')"
      >
        <NSelect
          v-model:value="searchParams.mode"
          clearable
          :placeholder="t('common.selectField', { field: t('page.forecast.modules.mode') })"
          :options="modeOptions"
        />
      </NFormItemGi>
      <NFormItemGi
        class="list-search-select-field list-search-short-field"
        :span="5"
        :label="t('page.datasource.connections.enabled')"
      >
        <NSelect
          v-model:value="searchParams.enabled"
          clearable
          :placeholder="t('common.selectField', { field: t('page.datasource.connections.enabled') })"
          :options="enabledOptions"
        />
      </NFormItemGi>
    </ListSearchCard>

    <ListTablePanel
      v-model:checked-row-keys="checkedRowKeys"
      :title="t('page.forecast.modules.title')"
      :help="t('page.forecast.modules.help')"
      :cfg="cfg"
      :loading="loading"
      :data="rows"
      :pagination="pagination"
      :row-key="(row: any) => row.id"
      show-add
      @add="open()"
      @refresh="load"
    >
      <template #suffix>
        <NButton size="small" @click="openPreview">{{ t('page.forecast.modules.previewMetric') }}</NButton>
        <BatchActions :count="checkedRowKeys.length" :actions="batchActions" @run="runBatch" />
      </template>
    </ListTablePanel>

    <ModuleBatchCopyModal
      v-model:show="batchCopyShow"
      :target-ids="checkedRowKeys"
      @done="
        load();
        checkedRowKeys = [];
      "
    />
    <ModuleStateModal :module-id="stateOf" @close="stateOf = null" />

    <!-- create / edit -->
    <NModal v-model:show="visible" preset="card" :title="modalTitle" class="edit-modal-wide">
      <template #header-extra>
        <AssistantEntry topic="edit" class="mr-8px" :module-id="editing?.id" :module-name="editing?.name" />
      </template>
      <AskFormLabels
        class="max-h-70vh overflow-y-auto pr-8px"
        topic="edit"
        :module-id="editing?.id"
        :module-name="editing?.name ?? form.name"
      >
        <NAlert
          v-if="editing?.auto_registered && editing?.enable_blockers?.length"
          type="warning"
          :show-icon="true"
          class="mb-12px"
        >
          <div class="font-medium">{{ t('page.forecast.modules.registeredTitle') }}</div>
          <div class="text-12px leading-20px">{{ t('page.forecast.modules.registeredHelp') }}</div>
          <ul class="m-0 pl-18px text-12px leading-20px">
            <li v-for="code in editing.enable_blockers" :key="code">
              {{ t(`page.forecast.modules.blocker_${code}`) }}
            </li>
          </ul>
        </NAlert>
        <section v-if="editing && !editing.enabled" class="mod-sec">
          <div class="mod-sec-title">
            <span>{{ t('page.forecast.modules.copyTitle') }}</span>
          </div>
          <div class="mod-sec-desc">{{ t('page.forecast.modules.copyDesc') }}</div>
          <div class="flex-col gap-8px">
            <NSelect
              v-model:value="copyFrom"
              filterable
              remote
              clearable
              :options="copyOptions"
              :placeholder="t('page.forecast.modules.copyPick')"
              @search="searchCopySources"
            />
            <NCheckboxGroup v-model:value="copyGroups">
              <NSpace>
                <NCheckbox
                  v-for="g in COPY_GROUPS"
                  :key="g"
                  :value="g"
                  :label="t(`page.forecast.modules.copyGroup_${g}`)"
                />
              </NSpace>
            </NCheckboxGroup>
            <div class="text-12px leading-20px opacity-70">{{ t('page.forecast.modules.copyNotCopied') }}</div>
            <div>
              <NButton type="primary" secondary :loading="copying" :disabled="!copyFrom" @click="copyFromModule">
                {{ t('page.forecast.modules.copyRun') }}
              </NButton>
            </div>
            <div v-if="copyResult" class="text-12px leading-20px">
              <div>{{ t('page.forecast.modules.copyDone', { groups: joinList(copyResult.copied) || '-' }) }}</div>
              <div v-if="copyResult.skipped.length" class="font-medium">
                {{ t('page.forecast.modules.copySkippedTitle') }}
              </div>
              <ul v-if="copyResult.skipped.length" class="m-0 pl-18px">
                <li v-for="item in copyResult.skipped" :key="item.what">
                  {{ labelled(item.what, reasonText(item.reason)) }}
                </li>
              </ul>
            </div>
          </div>
        </section>
        <section v-if="guideOpen" class="mod-sec guide-box">
          <div class="mod-sec-title">
            <span>{{ t('page.forecast.modules.guideTitle') }}</span>
          </div>
          <ul class="guide-list">
            <li v-for="item in guide" :key="item.key" :class="{ done: item.done }">
              <SvgIcon :icon="item.done ? 'carbon:checkmark-filled' : 'carbon:circle-dash'" />
              <span>{{ t(`page.forecast.modules.guide_${item.key}`) }}</span>
            </li>
          </ul>
        </section>
        <div class="mod-group">
          <div class="mod-group-title">{{ t('page.forecast.modules.groupBase') }}</div>
          <div class="mod-group-desc">{{ t('page.forecast.modules.groupBaseDesc') }}</div>
        </div>
        <section class="mod-sec">
          <div class="mod-sec-title">
            <span>{{ t('page.forecast.modules.sectionBasic') }}</span>
          </div>
          <div class="mod-sec-desc">{{ t('page.forecast.modules.descBasic') }}</div>
          <NForm :model="form" label-placement="top">
            <NFormItem :label="t('page.forecast.modules.name')">
              <NInput
                v-model:value="form.name"
                :placeholder="t('common.inputField', { field: t('page.forecast.modules.name') })"
              />
            </NFormItem>
            <NFormItem data-ask="setting">
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.mode') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="mode-help">
                      <div
                        v-for="value in ['observe', 'recommend', 'admission', 'auto']"
                        :key="value"
                        class="mode-help-row"
                      >
                        <b>{{ t(`page.forecast.modules.mode_${value}`) }}</b>
                        {{ t(`page.forecast.modules.modeHelp_${value}`) }}
                      </div>
                    </div>
                  </IconTooltip>
                </span>
              </template>
              <NSelect v-model:value="form.mode" :options="modeOptions" />
            </NFormItem>
            <div class="live-note form-note">{{ t(`page.forecast.modules.modeHelp_${form.mode}`) }}</div>
            <NFormItem v-if="clusters.length > 1">
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.cluster') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-320px leading-22px">{{ t('page.forecast.modules.clusterHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NSelect v-model:value="form.cluster" :options="clusterOptions" />
            </NFormItem>
            <NFormItem :label="t('page.forecast.modules.namespace')">
              <NInput
                v-model:value="form.namespace"
                :placeholder="t('common.inputField', { field: t('page.forecast.modules.namespace') })"
              />
            </NFormItem>
            <NFormItem>
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.workloadKind') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.workloadKindHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NSelect v-model:value="form.workload_kind" :options="kindOptions" />
            </NFormItem>
            <NFormItem :label="t('page.forecast.modules.workload')">
              <NInput
                v-model:value="form.workload"
                :placeholder="t('common.inputField', { field: t('page.forecast.modules.workload') })"
              />
            </NFormItem>
            <NFormItem data-ask="setting">
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.container') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.queryVariablesHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NInput v-model:value="form.container" :placeholder="t('page.forecast.modules.optional')" />
            </NFormItem>
            <NFormItem :label="t('page.datasource.connections.enabled')">
              <StatusSelect v-model:value="form.enabled" />
            </NFormItem>
            <NFormItem :label="t('common.remark')">
              <NInput
                v-model:value="form.description"
                :placeholder="t('common.inputField', { field: t('common.remark') })"
              />
            </NFormItem>
          </NForm>
        </section>

        <section v-if="predicts" class="mod-sec">
          <div class="mod-sec-title">
            <span>{{ t('page.forecast.modules.sectionData') }}</span>
            <IconTooltip icon="mdi-help-circle" placement="top">
              <div class="max-w-420px leading-22px">{{ t('page.forecast.modules.dataHint') }}</div>
            </IconTooltip>
          </div>
          <div class="mod-sec-desc">{{ t('page.forecast.modules.descData') }}</div>
          <NForm :model="form" label-placement="top">
            <NFormItem>
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.stepSeconds') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.stepSecondsHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <DurationInput
                v-model="form.step_seconds"
                unit="seconds"
                :min="15"
                :max="86400"
                :presets="[15, 30, 60, 300, 900, 1800, 3600, 86400]"
                :zero-label="t('page.forecast.modules.stepFollowSource')"
              />
            </NFormItem>
            <NFormItem>
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.lookbackHours') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.lookbackHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <DurationInput
                v-model="form.lookback_hours"
                unit="hours"
                :min="1"
                :max="4320"
                :presets="[86400, 604800, 2592000]"
              />
            </NFormItem>
            <NFormItem>
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.horizonMinutes') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.horizonHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <DurationInput
                v-model="form.horizon_minutes"
                unit="minutes"
                :min="1"
                :max="1440"
                :presets="[300, 900, 3600, 86400]"
              />
            </NFormItem>
            <NFormItem>
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.windowSteps') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.windowStepsHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NInputNumber v-model:value="form.window_steps" :min="0" :max="1000000" :precision="0" class="w-full" />
            </NFormItem>
            <NFormItem data-ask="setting">
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.minPoints') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.minPointsHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NInputNumber v-model:value="form.min_points" :min="0" :max="100000" :precision="0" class="w-full" />
            </NFormItem>
            <NFormItem>
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.runInterval') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.runIntervalHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <DurationInput
                v-model="form.run_interval_minutes"
                unit="minutes"
                :min="1"
                :max="43200"
                :presets="[300, 900, 3600, 86400]"
                :zero-label="t('page.forecast.modules.runEveryCycle')"
              />
            </NFormItem>
            <NFormItem>
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.maxFillSteps') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-320px leading-22px">{{ t('page.forecast.modules.maxFillStepsHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NInputNumber v-model:value="form.max_fill_steps" :min="0" :max="10000" :precision="0" class="w-full" />
            </NFormItem>
            <NFormItem data-ask="setting">
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.fallbackMinHistory') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-320px leading-22px">{{ t('page.forecast.modules.fallbackMinHistoryHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NInputNumber
                v-model:value="form.fallback_min_history_ratio"
                :min="0.05"
                :max="1"
                :step="0.05"
                class="w-full"
              />
            </NFormItem>
            <NFormItem data-ask="setting">
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.maxMissingRatio') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-320px leading-22px">{{ t('page.forecast.modules.maxMissingRatioHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NInputNumber v-model:value="form.max_missing_ratio" :min="0.01" :max="0.9" :step="0.05" class="w-full" />
            </NFormItem>
          </NForm>
        </section>

        <section class="mod-sec">
          <div class="mod-sec-title">
            <span>{{ t('page.forecast.moduleMetrics.title') }}</span>
            <IconTooltip icon="mdi-help-circle" placement="top">
              <div class="max-w-420px leading-22px">{{ t('page.forecast.moduleMetrics.rules') }}</div>
            </IconTooltip>
          </div>
          <div class="mod-sec-desc">{{ t('page.forecast.modules.descMetrics') }}</div>
          <ModuleMetrics
            ref="metricsEditor"
            scope="general"
            @preview="source => showPreview(editing?.id ?? null, source)"
            @move-display="item => boardMetricsEditor?.bind(item.kind, item.mappingId)"
          />
        </section>

        <section class="mod-sec">
          <div class="mod-sec-title">
            <span>{{ t('page.forecast.moduleMetrics.boardTitle') }}</span>
            <IconTooltip icon="mdi-help-circle" placement="top">
              <div class="max-w-420px leading-22px">{{ t('page.forecast.moduleMetrics.boardRules') }}</div>
            </IconTooltip>
          </div>
          <div class="mod-sec-desc">{{ t('page.forecast.modules.descBoard') }}</div>
          <ModuleDisplayMetrics
            ref="boardMetricsEditor"
            @preview="source => showPreview(editing?.id ?? null, source)"
          />
        </section>

        <div class="mod-group">
          <div class="mod-group-title">{{ t('page.forecast.modules.groupCalc') }}</div>
          <div class="mod-group-desc">{{ t('page.forecast.modules.groupCalcDesc') }}</div>
        </div>
        <section v-if="predicts" class="mod-sec">
          <div class="mod-sec-title">
            <span>{{ t('page.forecast.modules.sectionCapacity') }}</span>
            <IconTooltip icon="mdi-help-circle" placement="top">
              <div class="max-w-420px leading-22px">{{ t('page.forecast.modules.sectionReplicasHint') }}</div>
            </IconTooltip>
          </div>
          <div class="mod-sec-desc">{{ t('page.forecast.modules.descCapacity') }}</div>
          <NForm :model="form" label-placement="top">
            <NFormItem data-ask="setting">
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.replicaMode') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.replicaModeHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NSelect v-model:value="form.replica_mode" :options="replicaModeOptions" />
            </NFormItem>
            <NFormItem>
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.podCapacity') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-320px leading-22px">{{ t('page.forecast.modules.podCapacityHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NInputNumber v-model:value="form.pod_capacity_rps" :min="0" class="w-full" />
            </NFormItem>
            <template v-if="form.replica_mode === 'dynamic'">
              <NFormItem :label="t('page.forecast.modules.podCpuRequest')">
                <NInputNumber v-model:value="form.pod_cpu_request_milli" :min="0" class="w-full" />
              </NFormItem>
              <NFormItem :label="t('page.forecast.modules.podMemoryRequest')">
                <NInputNumber v-model:value="form.pod_memory_request_mib" :min="0" class="w-full" />
              </NFormItem>
            </template>
          </NForm>

          <div class="order-box">
            <div class="order-title">{{ t('page.forecast.modules.flowTitle') }}</div>
            <ul class="flow-list">
              <li v-for="(line, index) in replicaFlow" :key="index" :class="{ off: !line.on }">{{ line.text }}</li>
            </ul>
          </div>
          <div v-if="!editing && !cloneSource" class="cap-note">{{ t('page.forecast.modules.capNew') }}</div>
          <div class="cap-cards">
            <CapacityCard v-for="card in capacityCards" :key="card.key" :card="card" />
          </div>
        </section>

        <section v-if="modeKey === 'algorithm'" class="mod-sec">
          <div class="mod-sec-title">
            <span>{{ t('page.forecast.modules.sectionCoeffForecast') }}</span>
          </div>
          <div class="mod-sec-desc">{{ t('page.forecast.modules.descCoeffForecast') }}</div>
          <NForm :model="form" label-placement="top">
            <NFormItem data-ask="setting">
              <template #label>
                <ParamLabel :label="t('page.forecast.modules.coeffReserve')" :doc="docOf('reserve')" />
              </template>
              <NInputNumber v-model:value="form.target_utilization" :min="0" :max="1" :step="0.05" class="w-full" />
            </NFormItem>
            <NFormItem data-ask="setting">
              <template #label>
                <ParamLabel :label="t('page.forecast.modules.headroom')" :doc="docOf('headroom')" />
              </template>
              <NInputNumber v-model:value="form.headroom_ratio" :min="1" :max="10" :step="0.05" class="w-full" />
            </NFormItem>
            <NFormItem data-ask="setting">
              <template #label>
                <ParamLabel :label="t('page.forecast.modules.coeffShortfall')" :doc="docOf('shortfall')" />
              </template>
              <NInputNumber v-model:value="form.max_shortfall" :min="0.05" :max="0.9" :step="0.05" class="w-full" />
            </NFormItem>
          </NForm>
          <div class="live-note">{{ t('page.forecast.modules.coeffOomMoved') }}</div>
          <div class="coeff-preview">
            <div class="coeff-preview-title">{{ t('page.forecast.modules.coeffPreview') }}</div>
            <FormulaView :lines="forecastLines" />
          </div>
        </section>

        <section v-if="modeKey === 'recommend'" class="mod-sec">
          <div class="mod-sec-title">
            <span>{{ t('page.forecast.modules.sectionCoeffRule') }}</span>
          </div>
          <div class="mod-sec-desc">{{ t('page.forecast.modules.descCoeffRule') }}</div>
          <NForm :model="form" label-placement="top">
            <NFormItem data-ask="setting">
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.recCaliber') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-420px leading-22px">{{ t('page.forecast.modules.recCaliberHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NSelect v-model:value="form.rec_caliber" :options="caliberOptions" />
            </NFormItem>
            <ReplicaGuardSettings
              v-model="form.rec_protection"
              :system-profile="system.guardProfile"
              :system-mode="system.guardMode"
              :system-memory="system.guardMemory"
            />
            <div class="live-note form-note">
              {{ t(`page.forecast.modules.caliberNote_${form.rec_caliber || 'MAX'}`) }}
            </div>
            <NFormItem>
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.recWindow') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.recWindowHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <DurationInput
                v-model="form.rec_window_minutes"
                unit="minutes"
                :min="1"
                :max="43200"
                :presets="[900, 3600, 86400, 604800, 1296000, 2592000]"
                :zero-label="t('page.forecast.modules.recWindow_0')"
              />
            </NFormItem>
            <NFormItem data-ask="setting">
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.recCoverage') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.recCoverageHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NSelect v-model:value="form.rec_coverage_percent" :options="recCoverageOptions" />
            </NFormItem>
            <div v-if="form.rec_coverage_percent > 0" class="live-note form-note">
              {{ t('page.forecast.modules.recCoverageNote', { n: form.rec_coverage_percent }) }}
            </div>
            <div class="sub-title">{{ t('page.forecast.modules.coeffGroupRequests') }}</div>
            <div class="group-note">{{ t('page.forecast.modules.coeffGroupRequestsNote') }}</div>
            <NFormItem data-ask="setting">
              <template #label>
                <ParamLabel :label="t('page.forecast.modules.coeffP90')" :doc="docOf('p90')" />
              </template>
              <NInputNumber v-model:value="form.rec_p90_target" :min="0" :max="3" :step="0.05" class="w-full" />
            </NFormItem>
            <NFormItem data-ask="setting">
              <template #label>
                <ParamLabel :label="t('page.forecast.modules.coeffP95')" :doc="docOf('p95')" />
              </template>
              <NInputNumber v-model:value="form.rec_p95_target" :min="0" :max="3" :step="0.05" class="w-full" />
            </NFormItem>
            <NFormItem data-ask="setting">
              <template #label>
                <ParamLabel :label="t('page.forecast.modules.coeffP99')" :doc="docOf('p99')" />
              </template>
              <NInputNumber v-model:value="form.rec_p99_target" :min="0" :max="3" :step="0.05" class="w-full" />
            </NFormItem>
            <NFormItem data-ask="setting">
              <template #label>
                <ParamLabel :label="t('page.forecast.modules.coeffSustain')" :doc="docOf('sustain')" />
              </template>
              <NInputNumber
                v-model:value="form.rec_sustain_minutes"
                :min="0"
                :max="720"
                :precision="0"
                class="w-full"
              />
            </NFormItem>
            <NFormItem data-ask="setting">
              <template #label>
                <ParamLabel
                  :label="t('page.forecast.modules.coeffCpuRequestHeadroom')"
                  :doc="docOf('cpuRequestHeadroom')"
                />
              </template>
              <NInputNumber
                v-model:value="form.rec_cpu_request_headroom"
                :min="0"
                :max="3"
                :step="0.05"
                class="w-full"
              />
            </NFormItem>
            <NFormItem data-ask="setting">
              <template #label>
                <ParamLabel
                  :label="t('page.forecast.modules.coeffMemoryRequestHeadroom')"
                  :doc="docOf('memoryRequestHeadroom')"
                />
              </template>
              <NInputNumber
                v-model:value="form.rec_memory_request_headroom"
                :min="0"
                :max="3"
                :step="0.05"
                class="w-full"
              />
            </NFormItem>
            <div class="sub-title">{{ t('page.forecast.modules.coeffGroupLimits') }}</div>
            <div class="group-note">{{ t('page.forecast.modules.coeffGroupLimitsNote') }}</div>
            <NFormItem data-ask="setting">
              <template #label>
                <ParamLabel :label="t('page.forecast.modules.coeffCpuLimitFactor')" :doc="docOf('cpuLimitFactor')" />
              </template>
              <NInputNumber v-model:value="form.rec_cpu_limit_factor" :min="0" :max="5" :step="0.05" class="w-full" />
            </NFormItem>
            <NFormItem data-ask="setting">
              <template #label>
                <ParamLabel
                  :label="t('page.forecast.modules.coeffMemoryLimitFactor')"
                  :doc="docOf('memoryLimitFactor')"
                />
              </template>
              <NInputNumber
                v-model:value="form.rec_memory_limit_factor"
                :min="0"
                :max="5"
                :step="0.05"
                class="w-full"
              />
            </NFormItem>
            <NFormItem data-ask="setting">
              <template #label>
                <ParamLabel :label="t('page.forecast.modules.coeffLimitGuard')" :doc="docOf('limitGuard')" />
              </template>
              <NInputNumber v-model:value="form.rec_limit_guard" :min="0" :max="1" :step="0.05" class="w-full" />
            </NFormItem>
          </NForm>
          <div class="coeff-preview">
            <div class="coeff-preview-title">{{ t('page.forecast.modules.coeffPreview') }}</div>
            <FormulaView :lines="recommendModeLines" />
          </div>
        </section>

        <section class="mod-sec">
          <div class="mod-sec-title">
            <span>{{ t('page.forecast.modules.sectionSafety') }}</span>
            <IconTooltip icon="mdi-help-circle" placement="top">
              <div class="max-w-420px leading-22px">{{ t('page.forecast.modules.sectionSafetyHint') }}</div>
            </IconTooltip>
          </div>
          <div class="mod-sec-desc">{{ t('page.forecast.modules.descSafety') }}</div>
          <NForm :model="form" label-placement="top">
            <NFormItem v-for="bound in resourceBounds" :key="bound.model">
              <template #label>
                <ParamLabel
                  v-if="boundDocs[bound.model]"
                  :label="t(`page.forecast.modules.${bound.label}`)"
                  :doc="docOf(boundDocs[bound.model] as ParamId)"
                />
                <span v-else class="inline-flex items-center gap-4px">
                  {{ t(`page.forecast.modules.${bound.label}`) }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-320px leading-22px">{{ t(`page.forecast.modules.${bound.hint}`) }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NInputNumber
                v-model:value="form[bound.model]"
                :min="0"
                :precision="bound.model.endsWith('gpu') ? 0 : undefined"
                class="w-full"
              />
            </NFormItem>
            <NFormItem data-floor-factor="cpu">
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.floorCpuFactor') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.floorFactorHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NInputNumber v-model:value="form.floor_cpu_factor" :min="0" :max="1" :step="0.05" class="w-full" />
            </NFormItem>
            <NFormItem data-floor-factor="memory">
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.floorMemoryFactor') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.floorFactorHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NInputNumber v-model:value="form.floor_memory_factor" :min="0" :max="1" :step="0.05" class="w-full" />
            </NFormItem>
            <div class="live-note form-note" data-floor-factor-note>{{ floorFactorNote }}</div>
            <NFormItem data-ask="setting">
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.limitCpuRatio') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.limitRatioHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NInputNumber v-model:value="form.limit_cpu_ratio" :min="0" :max="10" :step="0.1" class="w-full" />
            </NFormItem>
            <NFormItem data-ask="setting">
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.limitMemoryRatio') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.limitRatioHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NInputNumber v-model:value="form.limit_memory_ratio" :min="0" :max="10" :step="0.1" class="w-full" />
            </NFormItem>
            <NFormItem data-ask="setting">
              <template #label>
                <ParamLabel :label="t('page.forecast.modules.coeffFloorSwitch')" :doc="docOf('floor')" />
              </template>
              <StatusSelect v-model:value="floorOn" />
            </NFormItem>
            <NFormItem v-if="floorOn" data-ask="setting">
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.coeffFloor') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.coeffFloorHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NInputNumber v-model:value="form.floor_ratio" :min="0.05" :max="1" :step="0.05" class="w-full" />
            </NFormItem>
          </NForm>
          <div class="live-note">{{ t('page.forecast.modules.floorValueNote') }}</div>
          <div v-if="floorOn" class="live-note">{{ floorNote }}</div>
          <div class="order-box">
            <div class="order-title">{{ t('page.forecast.modules.orderBoundsTitle') }}</div>
            <ol>
              <li v-for="n in 5" :key="n">{{ t(`page.forecast.modules.orderBounds${n}`) }}</li>
            </ol>
          </div>
        </section>

        <section class="mod-sec">
          <div class="mod-sec-title">
            <span>{{ t('page.forecast.modules.sectionOom') }}</span>
            <IconTooltip icon="mdi-help-circle" placement="top">
              <div class="max-w-420px leading-22px">{{ t('page.forecast.modules.protectionHint') }}</div>
            </IconTooltip>
          </div>
          <div class="mod-sec-desc">{{ t('page.forecast.modules.descOom') }}</div>
          <NForm :model="form" label-placement="top">
            <NFormItem data-ask="setting">
              <template #label>
                <ParamLabel :label="t('page.forecast.modules.oomMemoryUplift')" :doc="docOf('oomUplift')" />
              </template>
              <NInputNumber v-model:value="form.oom_memory_uplift" :min="1" :max="3" :step="0.05" class="w-full" />
            </NFormItem>
            <NFormItem>
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.oomLookbackDays') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-320px leading-22px">{{ t('page.forecast.modules.oomLookbackDaysHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NInputNumber v-model:value="form.oom_lookback_days" :min="1" :max="180" :precision="0" class="w-full" />
            </NFormItem>
            <NFormItem>
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.oomWeightEnabled') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.oomWeightEnabledHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <StatusSelect v-model:value="form.oom_weight_enabled" />
            </NFormItem>
            <NFormItem v-if="form.oom_weight_enabled" data-ask="setting">
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.oomWeight') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.oomWeightHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NInputNumber v-model:value="form.oom_weight" :min="0.01" :max="1" :step="0.05" class="w-full" />
            </NFormItem>
            <div class="sub-title">{{ t('page.forecast.modules.oomCoefTitle') }}</div>
            <NFormItem data-ask="setting">
              <template #label>
                <ParamLabel :label="t('page.forecast.modules.coeffOomWorkingSet')" :doc="docOf('oomWorkingSet')" />
              </template>
              <NInputNumber
                v-model:value="form.oom_calc_working_set_ratio"
                :min="0.1"
                :max="5"
                :step="0.1"
                class="w-full"
              />
            </NFormItem>
            <NFormItem data-ask="setting">
              <template #label>
                <ParamLabel :label="t('page.forecast.modules.coeffOomLimit')" :doc="docOf('oomLimit')" />
              </template>
              <NInputNumber v-model:value="form.oom_calc_limit_ratio" :min="0.1" :max="5" :step="0.1" class="w-full" />
            </NFormItem>
            <NFormItem data-ask="setting">
              <template #label>
                <ParamLabel :label="t('page.forecast.modules.coeffOomHistory')" :doc="docOf('oomHistory')" />
              </template>
              <NInputNumber
                v-model:value="form.oom_calc_history_ratio"
                :min="0.1"
                :max="5"
                :step="0.1"
                class="w-full"
              />
            </NFormItem>
          </NForm>
          <div class="live-note">{{ t('page.forecast.modules.oomCoefDesc') }}</div>
          <div class="mb-6px mt-8px flex items-center gap-6px text-13px opacity-80">
            {{ t('page.forecast.modules.oomMetricsTitle') }}
            <IconTooltip icon="mdi-help-circle" placement="top">
              <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.oomMetricsHint') }}</div>
            </IconTooltip>
          </div>
          <ModuleMetrics
            ref="oomMetricsEditor"
            scope="oom"
            @preview="source => showPreview(editing?.id ?? null, source)"
          />
        </section>

        <section class="mod-sec">
          <div class="mod-sec-title">
            <span>{{ t('page.forecast.modules.sectionJvm') }}</span>
          </div>
          <div class="mod-sec-desc">{{ t('page.forecast.modules.descJvm') }}</div>
          <NForm :model="form" label-placement="top">
            <NFormItem data-ask="setting">
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.jvmHeapPressure') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-320px leading-22px">{{ t('page.forecast.modules.jvmHeapPressureHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NInputNumber v-model:value="form.jvm_heap_pressure" :min="0" :max="1" :step="0.05" class="w-full" />
            </NFormItem>
          </NForm>
          <div class="live-note">
            {{
              form.jvm_heap_pressure > 0
                ? t('page.forecast.modules.jvmFormula')
                : t('page.forecast.modules.jvmDisabled')
            }}
          </div>
          <div class="order-box">
            <div class="order-title">{{ t('page.forecast.modules.jvmEffectTitle') }}</div>
            <ul class="flow-list">
              <li :class="{ off: form.jvm_heap_pressure > 0 }">{{ t('page.forecast.modules.jvmEffectNone') }}</li>
              <li :class="{ off: !(form.jvm_heap_pressure > 0) }">{{ t('page.forecast.modules.jvmEffectOn') }}</li>
              <li>{{ t('page.forecast.modules.jvmEffectWhere') }}</li>
            </ul>
          </div>
          <div class="mb-6px mt-8px flex items-center gap-6px text-13px opacity-80">
            {{ t('page.forecast.modules.jvmMetricsTitle') }}
          </div>
          <ModuleMetrics
            ref="jvmMetricsEditor"
            scope="jvm"
            @preview="source => showPreview(editing?.id ?? null, source)"
          />
        </section>
        <div class="mod-group">
          <div class="mod-group-title">{{ t('page.forecast.modules.groupSafety') }}</div>
          <div class="mod-group-desc">{{ t('page.forecast.modules.groupSafetyDesc') }}</div>
        </div>
        <!-- the Pod request the module states, where the capacity section does not hold it (that one is of the forecast mode with dynamic replicas): a recommendation applied from the resource dashboard goes in it, and the floor coefficient takes it as its base -->
        <section v-if="!(predicts && form.replica_mode === 'dynamic')" class="mod-sec" data-pod-spec>
          <div class="mod-sec-title">
            <span>{{ t('page.forecast.modules.sectionPodSpec') }}</span>
          </div>
          <div class="mod-sec-desc">{{ t('page.forecast.modules.descPodSpec') }}</div>
          <NForm :model="form" label-placement="top">
            <NFormItem :label="t('page.forecast.modules.podCpuRequest')">
              <NInputNumber v-model:value="form.pod_cpu_request_milli" :min="0" class="w-full" />
            </NFormItem>
            <NFormItem :label="t('page.forecast.modules.podMemoryRequest')">
              <NInputNumber v-model:value="form.pod_memory_request_mib" :min="0" class="w-full" />
            </NFormItem>
          </NForm>
        </section>
        <section class="mod-sec">
          <div class="mod-sec-title">
            <span>{{ t('page.forecast.modules.sectionBounds') }}</span>
          </div>
          <div class="mod-sec-desc">{{ t('page.forecast.modules.descBounds') }}</div>
          <NForm :model="form" label-placement="top">
            <NFormItem>
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.minReplicas') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.minReplicasHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NInputNumber v-model:value="form.min_replicas" :min="0" :precision="0" class="w-full" />
            </NFormItem>
            <NFormItem>
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.maxReplicas') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.maxReplicasHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NInputNumber v-model:value="form.max_replicas" :min="0" :precision="0" class="w-full" />
            </NFormItem>
          </NForm>
          <div class="live-note">{{ boundsNote }}</div>
        </section>

        <section class="mod-sec">
          <div class="mod-sec-title">
            <span>{{ t('page.forecast.modules.sectionPace') }}</span>
            <IconTooltip icon="mdi-help-circle" placement="top">
              <div class="max-w-480px leading-22px">
                <div>{{ t('page.forecast.modules.paceHint') }}</div>
                <div class="mt-6px font-medium">{{ t('page.forecast.modules.paceNowTitle') }}</div>
                <div>{{ paceNote.up }}</div>
                <div>{{ paceNote.down }}</div>
                <div class="mt-6px font-medium">{{ t('page.forecast.modules.replicaOrderTitle') }}</div>
                <ol class="m-0 pl-18px">
                  <li v-for="n in 5" :key="n">{{ t(`page.forecast.modules.replicaOrder${n}`) }}</li>
                </ol>
              </div>
            </IconTooltip>
          </div>
          <NForm :model="form" label-placement="top">
            <NFormItem v-for="key in paceFields" :key="key">
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t(`page.forecast.modules.${key}`) }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-320px leading-22px">{{ t(`page.forecast.modules.${key}Hint`) }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NInputNumber v-model:value="form[paceModel[key]]" :min="0" :precision="0" class="w-full" />
            </NFormItem>
          </NForm>
        </section>

        <section class="mod-sec">
          <div class="mod-sec-title">
            <span>{{ t('page.forecast.modules.sectionFallback') }}</span>
            <IconTooltip icon="mdi-help-circle" placement="top">
              <div class="max-w-420px leading-22px">{{ t('page.forecast.modules.fallbackHint') }}</div>
            </IconTooltip>
          </div>
          <div class="mod-sec-desc">{{ t('page.forecast.modules.descFallbackNew') }}</div>
          <NForm :model="form" label-placement="top">
            <NFormItem :label="t('page.forecast.modules.fallbackCpu')">
              <NInputNumber v-model:value="form.fallback_cpu_milli" :min="0" class="w-full" />
            </NFormItem>
            <NFormItem :label="t('page.forecast.modules.fallbackMemory')">
              <NInputNumber v-model:value="form.fallback_memory_mib" :min="0" class="w-full" />
            </NFormItem>
            <NFormItem :label="t('page.forecast.modules.fallbackGpu')">
              <NInputNumber v-model:value="form.fallback_gpu" :min="0" :precision="0" class="w-full" />
            </NFormItem>
            <NFormItem>
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.fallbackReplicas') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.fallbackReplicasHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NInputNumber v-model:value="form.fallback_replicas" :min="0" :precision="0" class="w-full" />
            </NFormItem>
            <NFormItem data-ask="setting">
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.recoverCycles') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-320px leading-22px">{{ t('page.forecast.modules.recoverCyclesHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NInputNumber v-model:value="form.recover_cycles" :min="1" :max="20" :precision="0" class="w-full" />
            </NFormItem>
          </NForm>
          <div class="order-box">
            <div class="order-title">{{ t('page.forecast.modules.fallbackFlowTitle') }}</div>
            <ol>
              <li v-for="step in fallbackFlow" :key="step">{{ step }}</li>
            </ol>
          </div>
        </section>

        <section class="mod-sec">
          <div class="mod-sec-title">
            <span>{{ t('page.forecast.modules.sectionApply') }}</span>
          </div>
          <div class="mod-sec-desc">{{ t('page.forecast.modules.descApply') }}</div>
          <NForm :model="form" label-placement="top">
            <NFormItem>
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.ttlSeconds') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-320px leading-22px">{{ t('page.forecast.modules.ttlHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NInputNumber v-model:value="form.ttl_seconds" :min="30" :max="86400" class="w-full" />
            </NFormItem>
            <NFormItem v-if="predicts" data-ask="setting">
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.minScore') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.minScoreHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NInputNumber v-model:value="form.min_score" :min="0" :max="100" class="w-full" />
            </NFormItem>
          </NForm>
        </section>

        <div class="mod-group">
          <div class="mod-group-title">{{ t('page.forecast.modules.groupStrategy') }}</div>
          <div class="mod-group-desc">{{ t('page.forecast.modules.groupStrategyDesc') }}</div>
        </div>
        <section class="mod-sec">
          <div class="mod-sec-title">
            <span>{{ t('page.forecast.modules.sectionDecision') }}</span>
            <IconTooltip icon="mdi-help-circle" placement="top">
              <div class="max-w-420px leading-22px">{{ t('page.forecast.modules.decisionRules') }}</div>
            </IconTooltip>
          </div>
          <div class="mod-sec-desc">{{ t('page.forecast.modules.descDecision') }}</div>
          <div class="decision-list">
            <div v-for="row in decisionRows" :key="row.key" class="decision-row" :class="{ on: row.on }">
              <div class="decision-text">
                <div class="decision-name">
                  {{ t(`page.forecast.modules.decision_${row.key}`) }}
                  <NTag v-if="row.strategy" size="tiny" :bordered="false" type="warning">
                    {{ t('page.forecast.modules.decisionStrategyTag') }}
                  </NTag>
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-420px leading-22px">{{ t(`page.forecast.modules.decisionHint_${row.key}`) }}</div>
                  </IconTooltip>
                </div>
                <div class="decision-desc">{{ t(`page.forecast.modules.decisionDesc_${row.key}`) }}</div>
                <div v-if="row.blockedBy" class="decision-blocked">
                  {{ t('page.forecast.modules.decisionBlocked', { mode: row.blockedBy }) }}
                </div>
              </div>
              <StatusSelect
                :value="row.on"
                :disabled="Boolean(row.blockedBy)"
                @update:value="on => setMode(row.key, on)"
              />
            </div>
          </div>
          <div class="live-note">{{ decisionText }}</div>
          <div class="live-note">{{ modeText }}</div>
          <NForm v-if="modeKey === 'periods' || modeKey === 'triggers'" :model="form" label-placement="top">
            <NFormItem :label="t('page.forecast.modules.timezone')">
              <NInput v-model:value="form.timezone" placeholder="UTC / Asia/Shanghai" />
            </NFormItem>
          </NForm>
        </section>

        <section v-if="modeKey === 'algorithm'" class="mod-sec">
          <div class="mod-sec-title">
            <span>{{ t('page.forecast.modules.sectionPredict') }}</span>
          </div>
          <div class="mod-sec-desc">{{ t('page.forecast.modules.descPredict') }}</div>
          <NForm :model="form" label-placement="top">
            <NFormItem data-ask="setting">
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.predictMode') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.predictModeHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NSelect v-model:value="form.predict_mode" :options="predictModeOptions" />
            </NFormItem>
            <NFormItem v-if="form.predict_mode === 'fixed'">
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.predictAlgorithm') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.predictAlgorithmHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NSelect v-model:value="form.predict_algorithm" filterable :options="algorithmOptions" />
            </NFormItem>
          </NForm>
        </section>

        <section v-if="modeKey === 'recommend'" class="mod-sec">
          <div class="mod-sec-title">
            <span>{{ t('page.forecast.modules.sectionRecommend') }}</span>
          </div>
          <div class="mod-sec-desc">{{ t('page.forecast.modules.descRecommend') }}</div>
          <div class="order-box">
            <div class="order-title">{{ t('page.forecast.modules.recommendTitle') }}</div>
            <ol>
              <li v-for="n in 4" :key="n">{{ t(`page.forecast.modules.recommendStep${n}`) }}</li>
            </ol>
          </div>
        </section>

        <section v-show="modeKey === 'periods'" class="mod-sec">
          <div class="mod-sec-title">
            <span>{{ t('page.forecast.modules.sectionPeriodsStrategy') }}</span>
            <IconTooltip icon="mdi-help-circle" placement="top">
              <div class="max-w-420px leading-22px">{{ t('page.forecast.periods.rules') }}</div>
            </IconTooltip>
          </div>
          <div class="mod-sec-desc">{{ t('page.forecast.modules.descPeriodsStrategy') }}</div>
          <PeriodEditor ref="periodEditor" />
        </section>

        <section v-show="modeKey === 'triggers'" class="mod-sec">
          <div class="mod-sec-title">
            <span>{{ t('page.forecast.modules.sectionTriggers') }}</span>
          </div>
          <div class="mod-sec-desc">{{ t('page.forecast.modules.descTriggers') }}</div>
          <div class="order-box">
            <div class="order-title">{{ t('page.forecast.modules.triggerRulesTitle') }}</div>
            <ol>
              <li v-for="n in 5" :key="n">{{ t(`page.forecast.modules.triggerRule${n}`) }}</li>
            </ol>
          </div>
          <TriggerEditor ref="triggerEditor" />
        </section>

        <section v-if="modeKey === 'fixed'" class="mod-sec">
          <div class="mod-sec-title">
            <span>{{ t('page.forecast.modules.sectionFixed') }}</span>
          </div>
          <div class="mod-sec-desc">{{ t('page.forecast.modules.descFixed') }}</div>
          <NForm :model="form" label-placement="top">
            <NFormItem data-ask="setting">
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.fixedReplicas') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.fixedReplicasHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NInputNumber v-model:value="form.fixed_replicas" :min="1" :precision="0" class="w-full" />
            </NFormItem>
          </NForm>
          <div class="live-note">{{ fixedNote }}</div>
        </section>

        <section class="mod-sec">
          <div class="mod-sec-title">
            <span>{{ t('page.forecast.modules.sectionNodePool') }}</span>
          </div>
          <div class="mod-sec-desc">{{ t('page.forecast.modules.descNodePool') }}</div>
          <NForm :model="form" label-placement="top">
            <NFormItem data-ask="setting">
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.resourceClass') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-360px leading-22px">{{ t('page.forecast.modules.resourceClassHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NSelect v-model:value="form.resource_class" :options="resourceClassOptions" />
            </NFormItem>
            <NFormItem v-if="modeKey !== 'recommend'" data-ask="setting">
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.classCaliber') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-420px leading-22px">{{ t('page.forecast.modules.classCaliberHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <NSelect v-model:value="form.rec_caliber" :options="caliberOptions" />
            </NFormItem>
            <NFormItem>
              <template #label>
                <span class="inline-flex items-center gap-4px">
                  {{ t('page.forecast.modules.nodePoolEnabled') }}
                  <IconTooltip icon="mdi-help-circle" placement="top">
                    <div class="max-w-420px leading-22px">{{ t('page.forecast.modules.nodePoolEnabledHint') }}</div>
                  </IconTooltip>
                </span>
              </template>
              <StatusSelect v-model:value="form.node_pool_enabled" />
            </NFormItem>
          </NForm>
          <div v-if="editing" class="live-note">
            <span>{{ t('page.forecast.modules.classNow', { caliber: form.rec_caliber || 'MAX' }) }}</span>
            <ResourceClassTag v-if="classShown" :value="classShown" explain />
            <span v-else class="opacity-75">{{ t('page.forecast.modules.classAfterSave') }}</span>
          </div>
          <div class="live-note">{{ t(`page.forecast.modules.nodePoolNote_${form.mode}`) }}</div>
        </section>
      </AskFormLabels>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="visible = false">{{ t('common.cancel') }}</NButton>
          <NButton type="primary" :loading="saving" @click="save">{{ t('common.save') }}</NButton>
        </NSpace>
      </template>
    </NModal>
    <PromqlTester v-model:show="testerVisible" :initial="testerInitial" :module-id="testerModuleId" auto-run />
    <NModal
      v-model:show="pickVisible"
      preset="card"
      :title="t('page.forecast.modules.previewMetric')"
      class="w-480px max-w-95vw"
    >
      <NForm label-placement="top">
        <NFormItem>
          <template #label>
            <span class="inline-flex items-center gap-4px">
              {{ t('page.forecast.modules.name') }}
              <IconTooltip icon="mdi-help-circle" placement="top">
                <div class="max-w-320px leading-22px">{{ t('page.forecast.modules.metricsPreviewHelp') }}</div>
              </IconTooltip>
            </span>
          </template>
          <NSelect v-model:value="pick.moduleId" filterable :options="moduleChoices" @update:value="loadPickSources" />
        </NFormItem>
        <NFormItem :label="t('page.forecast.modules.metricOf')">
          <NSelect v-model:value="pick.key" clearable filterable :options="metricChoices" />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="pickVisible = false">{{ t('common.cancel') }}</NButton>
          <NButton type="primary" @click="runPreview">{{ t('page.forecast.modules.previewMetric') }}</NButton>
        </NSpace>
      </template>
    </NModal>

    <!-- what the module needs, read before it is configured to act -->
    <ModuleParamsModal v-model:show="paramsShow" :module="paramsTarget" :system="paramsSystem" />
    <ModuleNeedModal
      :module-id="needTarget?.id ?? null"
      :name="needTarget?.name"
      @close="needTarget = undefined"
      @applied="load"
    />

    <!-- step result -->
  </div>
</template>

<style scoped>
.mod-sec {
  margin-bottom: 14px;
  padding: 10px 14px 4px;
  border: 1px solid rgba(128, 128, 128, 0.22);
  border-radius: 8px;
}

.mod-sec-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 600;
}

.mod-sec-desc {
  margin: 2px 0 8px;
  font-size: 12px;
  line-height: 18px;
  opacity: 0.7;
}

/* the fields of a section sit side by side, as many as the width holds, so a section is not a column a screen high */
.mod-sec :deep(.n-form) {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  column-gap: 16px;
  margin-top: 8px;
}

.sub-title {
  grid-column: 1 / -1;
  margin: 4px 0 6px;
  font-size: 12px;
  font-weight: 600;
  opacity: 0.75;
}

.cap-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 8px;
  margin: 2px 0 10px;
}

.cap-note,
.live-note {
  margin: 4px 0 8px;
  font-size: 12px;
  line-height: 18px;
  opacity: 0.75;
}

.mod-group {
  margin: 4px 0 8px;
  padding: 6px 10px;
  border-left: 4px solid #2080f0;
  border-radius: 4px;
  background: rgba(32, 128, 240, 0.08);
}

.guide-box {
  border-color: var(--n-primary-color, #2080f0);
}
.guide-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0;
  padding: 0;
  font-size: 13px;
  list-style: none;
}
.guide-list li {
  display: flex;
  gap: 6px;
  align-items: center;
  opacity: 0.8;
}
.guide-list li.done {
  opacity: 0.5;
  text-decoration: line-through;
}
.mod-group-title {
  font-size: 14px;
  font-weight: 700;
}

.mod-group-desc {
  font-size: 12px;
  line-height: 18px;
  opacity: 0.75;
}

.order-box {
  margin: 4px 0 10px;
  padding: 8px 12px;
  border: 1px dashed rgba(128, 128, 128, 0.4);
  border-radius: 6px;
  font-size: 12px;
  line-height: 20px;
}

.order-title {
  margin-bottom: 2px;
  font-weight: 600;
  opacity: 0.8;
}

.decision-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 8px;
}
.decision-row {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  border: 1px solid rgba(128, 128, 128, 0.22);
  border-radius: 8px;
}
.decision-row.on {
  border-color: var(--n-color-target, #18a058);
  background: rgba(24, 160, 88, 0.06);
}
.decision-name {
  display: flex;
  gap: 6px;
  align-items: center;
  font-weight: 600;
}
.decision-desc {
  font-size: 12px;
  line-height: 20px;
  opacity: 0.75;
}
.decision-blocked {
  font-size: 12px;
  color: #f0a020;
}
.mode-help {
  max-width: 460px;
  line-height: 22px;
}
.mode-help-row + .mode-help-row {
  margin-top: 4px;
}
.flow-list {
  margin: 0;
  padding-left: 18px;
  font-size: 12px;
  line-height: 20px;
}
.flow-list li.off {
  opacity: 0.45;
}
.order-box ol {
  margin: 0;
  padding-left: 20px;
  list-style: decimal;
}

.coeff-preview {
  margin: 2px 0 10px;
}

.group-note {
  grid-column: 1 / -1;
  margin: -2px 0 6px;
  font-size: 12px;
  line-height: 18px;
  opacity: 0.7;
}

.coeff-preview-title {
  margin-bottom: 4px;
  font-size: 12px;
  font-weight: 600;
  opacity: 0.75;
}
</style>
