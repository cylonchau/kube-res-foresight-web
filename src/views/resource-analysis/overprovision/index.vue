<script setup lang="ts">
import { computed, h, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue';
import { NButton, NCard, NInput, NInputNumber, NSelect, NTag } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import ListTablePanel from '@/components/business/list-table-panel.vue';
import OverprovisionAiAdvice from '@/components/business/overprovision-ai-advice.vue';
import IconTooltip from '@/components/common/icon-tooltip.vue';
import { periodCost } from '@/utils/period-cost';
import { useClusters } from '@/hooks/business/use-clusters';
import { useRouterPush } from '@/hooks/common/router';
import { useOverprovisionListState } from '@/hooks/business/use-overprovision-list-state';
import { useTableColumnConfig } from '@/hooks/business/use-table-column-config';
import { fetchGetForecastModules, fetchGetOverprovisionImpact, fetchGetOverprovisionResources } from '@/service/api';
import ResourceClassTag from '@/components/business/resource-class-tag.vue';
import { helpTitle } from '@/utils/help-title';
import { formatBytes, formatCores, formatDecimal } from '@/utils/format';
import { operateWidth } from '@/utils/operate-width';
import { getAdaptivePageSize, getAdaptivePageSizes } from '@/utils/pagination';
import { operateProps } from '@/utils/operate-button';
import { reasonText } from '@/utils/reason';
import AssistantEntry from '@/components/business/assistant-entry.vue';
import { useAskAi } from '@/hooks/business/use-ask-ai';
import { figureKind } from '@/utils/figure-why';
import AiIcon from '@/components/custom/ai-icon.vue';

defineOptions({ name: 'ForecastResultsOverprovision' });

/**
 * The resource dashboard, first level: the list of the modules. Choose a namespace or search, and open a module: its analysis is a page of its own (the second
 * level, `resource-analysis_overprovision-detail`), and coming back from it brings this list back as it was left. The rows are the modules of the module
 * management, every one of them, a row to a line and a page at a time (previous and next). The table has the resource class of each module beside its name and the CPU and memory
 * requests and limits of one Pod, read as the analysis of a module reads them: the Pod template the operator reports, else the module's Prometheus metrics; a figure
 * that is not there says why. The cluster has its own dashboard.
 */
const { t } = useI18n();
const p = (key: string, named?: Record<string, unknown>) => t(`page.overprovision.${key}`, named ?? {});
const assistant = useAskAi();
const { routerPushByKey } = useRouterPush();
const keep = useOverprovisionListState();
const { clusterOptions, multiple: multipleClusters, nameOf, labelOf, loadClusters } = useClusters();

const modules = shallowRef<Api.Forecast.Module[]>([]);
const modulesLoading = ref(false);
const resources = shallowRef<Map<number, Api.Overprovision.ModuleResources>>(new Map());
const resourcesLoading = ref(false);
const resourcesError = ref('');
/** how many modules are still being read */
const resourcesPending = ref(0);
const impact = shallowRef<Api.Overprovision.ResourceImpact | null>(null);
const impactByModule = computed(() => new Map((impact.value?.modules ?? []).map(row => [row.module_id, row])));

const dayOptions = computed(() => ([1, 7, 30] as const).map(value => ({ label: p(`impactDays_${value}`), value })));

let impactSeq = 0;
const impactFailed = ref(false);
async function loadImpact() {
  const seq = ++impactSeq;
  impact.value = null;
  impactFailed.value = false;
  const { data } = await fetchGetOverprovisionImpact({
    days: keep.days,
    cluster: keep.cluster ?? undefined
  });
  if (seq !== impactSeq) return;
  impact.value = data ?? null;
  impactFailed.value = !data;
}

const periodFees = computed(() => {
  const fees = new Map<number, string[]>();
  let up = 0;
  let down = 0;
  let complete = Boolean(impact.value?.modules.length);
  for (const m of impact.value?.modules ?? []) {
    const added = periodCost(m.node_share_per_pod, m.pods_added, keep.nodeMonthlyCost, keep.days);
    const removed = periodCost(m.node_share_per_pod, m.pods_reduced, keep.nodeMonthlyCost, keep.days);
    if (added === null || removed === null) complete = false;
    up += added ?? 0;
    down += removed ?? 0;
    fees.set(m.module_id, [money(added), money(removed)]);
  }
  return { fees, up: money(complete ? up : null), down: money(complete ? down : null) };
});
function money(value: number | null) {
  return value === null ? '—' : formatDecimal(value, 2);
}

/** every module of the module management, in the pages the server gives (200 at most a page), enabled or not */
async function loadModules() {
  modulesLoading.value = true;
  try {
    const all: Api.Forecast.Module[] = [];
    for (let page = 1; page <= 50; page += 1) {
      const { data } = await fetchGetForecastModules({ page, page_size: 200 });
      if (!data) break;
      all.push(...data.list);
      if (!data.list.length || all.length >= data.total) break;
    }
    modules.value = all.sort((a, b) => a.id - b.id);
  } finally {
    modulesLoading.value = false;
  }
}

function reasonOf(error: unknown) {
  const response = (error as any)?.response;
  return reasonText(response?.data?.msg || response?.data?.message || (error as any)?.message);
}

/**
 * the requests and limits come in requests of their own, so the list is there at once and the figures follow, module by module: each answer carries what has been read, and the page asks
 * again while modules are still being read (a module that is slow holds back its own row only)
 */
let resourcesSeq = 0;
const RESOURCE_ASK_AGAIN_MS = 3000;
const RESOURCE_WAIT_MS = 330_000;
async function loadResources() {
  resourcesSeq += 1;
  const seq = resourcesSeq;
  resourcesLoading.value = true;
  resourcesError.value = '';
  const started = Date.now();
  try {
    for (;;) {
      const { data, error } = await fetchGetOverprovisionResources();
      if (seq !== resourcesSeq) return;
      if (!data) {
        resourcesError.value = reasonOf(error);
        return;
      }
      resources.value = new Map(data.rows.map(row => [row.module_id, row]));
      resourcesPending.value = data.pending;
      // the figures that came are on the page: the spinner of the table goes with the first answer
      resourcesLoading.value = false;
      if (!data.pending || Date.now() - started > RESOURCE_WAIT_MS) return;
      await new Promise(resolve => setTimeout(resolve, RESOURCE_ASK_AGAIN_MS));
      if (seq !== resourcesSeq) return;
    }
  } finally {
    if (seq === resourcesSeq) resourcesLoading.value = false;
  }
}
onBeforeUnmount(() => {
  // a page that is left asks no more
  resourcesSeq += 1;
});

function reload() {
  loadModules();
  loadResources();
  loadImpact();
}

watch(
  () => [keep.days, keep.cluster],
  () => {
    loadImpact();
  }
);

const namespaceOptions = computed(() =>
  [...new Set(modules.value.map(row => row.namespace))].sort().map(value => ({ label: value, value }))
);
const listRows = computed(() => {
  const keyword = keep.keyword.trim().toLowerCase();
  return modules.value.filter(
    row =>
      (!keep.namespace || row.namespace === keep.namespace) &&
      (!keep.cluster || nameOf(row.cluster) === keep.cluster) &&
      (!keyword || `${row.name} ${row.namespace} ${row.workload}`.toLowerCase().includes(keyword))
  );
});

// the page and its size stay in the list state, so coming back from a module lands on the same page; a new search starts on the first page
const pagination = reactive({
  page: keep.page,
  pageSize: keep.pageSize || getAdaptivePageSize(),
  pageSizes: getAdaptivePageSizes(),
  showSizePicker: true,
  onChange: (page: number) => {
    pagination.page = page;
    keep.page = page;
  },
  onUpdatePageSize: (size: number) => {
    pagination.pageSize = size;
    pagination.page = 1;
    keep.pageSize = size;
    keep.page = 1;
  }
});
watch(
  () => [keep.namespace, keep.cluster, keep.keyword],
  () => {
    pagination.page = 1;
    keep.page = 1;
  }
);

/** a module is opened as the second level; what is chosen here stays in the list state */
function open(row: Api.Forecast.Module) {
  routerPushByKey('resource-analysis_overprovision-detail', { query: { module: String(row.id) } });
}

// ---- the table: the requests and limits of one Pod, from Prometheus

/** what the list shows of one module, as the lines that go with a question about it */
function factsOf(row: Api.Forecast.Module) {
  const got = resources.value.get(row.id);
  const amount = (field: Field) => {
    const value = got?.[field];
    if (value === null || value === undefined) return reasonText(got?.errors?.[field] || got?.errors?.all || '') || '-';
    return field.startsWith('memory') ? formatBytes(value, 2) : formatCores(value, 2);
  };
  return [
    `${p('colName')}: ${row.name}`,
    ...(multipleClusters.value ? [`${t('page.forecast.modules.cluster')}: ${nameOf(row.cluster)}`] : []),
    `${p('colWorkload')}: ${row.namespace}/${row.workload_kind}/${row.workload}`,
    `${p('colCpuRequest')}: ${amount('cpu_request')}`,
    `${p('colCpuLimit')}: ${amount('cpu_limit')}`,
    `${p('colMemRequest')}: ${amount('memory_request')}`,
    `${p('colMemLimit')}: ${amount('memory_limit')}`
  ];
}
/** the width of the icon-only "ask AI" button of a row (a round tiny button) */
const ICON_BUTTON = 24;
function askModule(row: Api.Forecast.Module) {
  assistant.ask({
    topic: 'resources',
    moduleId: row.id,
    moduleName: labelOf(row.name, row.cluster),
    facts: factsOf(row)
  });
}

/** the resource class of every row at one basis, or each at the basis of its module */
const classOptions = computed(() => [
  { label: p('classCaliberOwn'), value: '' },
  ...(['P90', 'P95', 'P99', 'MAX'] as const).map(value => ({ label: p('classCaliberAt', { c: value }), value }))
]);

type Field = 'cpu_request' | 'cpu_limit' | 'memory_request' | 'memory_limit';
const figure = (row: Api.Forecast.Module, field: Field) => {
  const got = resources.value.get(row.id);
  const value = got?.[field] ?? null;
  const memory = field.startsWith('memory');
  const text = value === null || value === undefined ? '-' : memory ? formatBytes(value, 2) : formatCores(value, 2);
  const from = got?.sources?.[field];
  if (text !== '-') return from ? h('span', { title: p(`figureFrom_${from}`) }, text) : text;
  if (got?.pending) return h('span', { class: 'opacity-60', 'data-no-copy': true }, p('figurePending'));
  // a figure that is not there says why in the cell, not only on hover: not set on the Pod, the metric the module has not bound, or the query that failed
  const why = got?.errors?.[field] || got?.errors?.all || '';
  if (!why) return text;
  return h('span', { class: 'opacity-60', title: reasonText(why), 'data-no-copy': true }, p(figureKind(why)));
};

const figureColumn = (key: Field, title: string) => ({
  title,
  key,
  width: 120,
  render: (row: Api.Forecast.Module) => figure(row, key)
});

const columnMap: Record<string, any> = {
  name: {
    title: p('colName'),
    key: 'name',
    minWidth: 260,
    // the namespace and the workload are in the tooltip and in the columns of their own
    render: (row: Api.Forecast.Module) =>
      h(
        'span',
        { class: 'whitespace-nowrap', title: `${row.namespace}/${row.workload_kind}/${row.workload}` },
        row.enabled ? row.name : `${row.name} (${p('disabled')})`
      )
  },
  cluster: {
    title: t('page.forecast.modules.cluster'),
    key: 'cluster',
    minWidth: 120,
    ellipsis: { tooltip: true },
    render: (row: Api.Forecast.Module) => nameOf(row.cluster) || '-'
  },
  module_class: {
    title: () => helpTitle(p('colClass'), p('colClassHelp')),
    key: 'module_class',
    width: 120,
    align: 'center',
    render: (row: Api.Forecast.Module) => {
      const got = resources.value.get(row.id);
      if (!got) return '-';
      return h(ResourceClassTag, { value: keep.classCaliber ? got.classes?.[keep.classCaliber] : got.class });
    }
  },
  namespace: { title: p('namespace'), key: 'namespace', minWidth: 130, ellipsis: { tooltip: true } },
  workload: {
    title: p('colWorkload'),
    key: 'workload',
    minWidth: 200,
    ellipsis: { tooltip: true },
    render: (row: Api.Forecast.Module) => `${row.workload_kind}/${row.workload}`
  },
  cpu_request: figureColumn('cpu_request', p('colCpuRequest')),
  cpu_limit: figureColumn('cpu_limit', p('colCpuLimit')),
  memory_request: figureColumn('memory_request', p('colMemRequest')),
  memory_limit: figureColumn('memory_limit', p('colMemLimit')),
  scaling_pods: {
    title: () => helpTitle(p('colScalingPods'), p('colScalingPodsHelp')),
    key: 'scaling_pods',
    width: 170,
    render: (row: Api.Forecast.Module) => {
      const m = impactByModule.value.get(row.id);
      if (!m || (!m.scale_up_count && !m.scale_down_count))
        return h('span', { class: 'opacity-60', 'data-no-copy': true }, '-');
      const net = m.net_pods_reduced;
      const netTag =
        net > 0
          ? h(NTag, { size: 'tiny', bordered: false, type: 'success' }, () => p('impactPodsNetDown', { n: net }))
          : net < 0
            ? h(NTag, { size: 'tiny', bordered: false, type: 'warning' }, () => p('impactPodsNetUp', { n: -net }))
            : null;
      return h('span', { class: 'inline-flex flex-wrap items-center gap-4px' }, [
        h('span', p('impactPodsDetail', { reduced: m.pods_reduced, added: m.pods_added })),
        netTag
      ]);
    }
  },
  est_nodes: {
    title: () => helpTitle(p('colEstNodes'), p('colEstNodesHelp')),
    key: 'est_nodes',
    width: 120,
    align: 'right',
    render: (row: Api.Forecast.Module) => {
      const m = impactByModule.value.get(row.id);
      if (!m || !m.estimated_nodes_reduced) return h('span', { class: 'opacity-60', 'data-no-copy': true }, '-');
      return p('impactNodeUnit', { n: formatDecimal(m.estimated_nodes_reduced, 2) });
    }
  },
  est_saving: {
    title: () => helpTitle(p('colEstSaving'), p('colEstSavingHelp')),
    key: 'est_saving',
    width: 168,
    align: 'right',
    render: (row: Api.Forecast.Module) => {
      const fees = periodFees.value.fees.get(row.id);
      if (!fees) return '—';
      return h('div', { class: 'fee-lines' }, [
        h('div', p('feeUp') + '  ' + fees[0]),
        h('div', p('feeDown') + '  ' + fees[1])
      ]);
    }
  },
  operate: {
    title: t('common.operate'),
    key: 'operate',
    width: operateWidth([p('analyze')]) + 6 + ICON_BUTTON,
    fixed: 'right',
    align: 'center',
    render: (row: Api.Forecast.Module) =>
      h('span', { class: 'inline-flex items-center gap-6px' }, [
        assistant.available.value
          ? h(
              NButton,
              {
                size: 'tiny',
                circle: true,
                quaternary: true,
                title: t('page.assistant.askAi'),
                'aria-label': t('page.assistant.askAi'),
                'data-assistant-entry': '',
                onClick: () => askModule(row)
              },
              { icon: () => h(AiIcon, { size: 18 }) }
            )
          : null,
        h(NButton, { size: 'tiny', ...operateProps('run'), onClick: () => open(row) }, () => p('analyze'))
      ])
  }
};
const cfg = useTableColumnConfig({
  pageCode: 'forecast_overprovision_modules',
  columnMap,
  defaultKeys: [
    'name',
    'cluster',
    'scaling_pods',
    'est_saving',
    'module_class',
    'est_nodes',
    'cpu_request',
    'memory_request',
    'operate'
  ],
  columnMinWidths: { operate: 130 }
});

onMounted(() => {
  cfg.initColumnConfig();
  loadClusters();
  reload();
});
</script>

<template>
  <div class="h-full flex-col gap-10px overflow-hidden">
    <NCard :bordered="false" size="small" class="rounded-16px shadow-sm">
      <div class="filter-bar">
        <NSelect
          v-model:value="keep.namespace"
          clearable
          filterable
          size="small"
          class="w-180px"
          :placeholder="p('namespace')"
          :options="namespaceOptions"
        />
        <NSelect
          v-model:value="keep.cluster"
          clearable
          filterable
          size="small"
          class="w-180px"
          data-cluster-filter
          :placeholder="t('page.forecast.modules.cluster')"
          :options="clusterOptions"
        />
        <span class="w-260px">
          <NInput v-model:value="keep.keyword" clearable size="small" :placeholder="p('keyword')" />
        </span>
        <NSelect
          v-model:value="keep.classCaliber"
          size="small"
          class="w-220px"
          :consistent-menu-width="false"
          :options="classOptions"
        />
        <NSelect
          v-model:value="keep.days"
          size="small"
          class="w-120px"
          :consistent-menu-width="false"
          :options="dayOptions"
        />
        <NInputNumber
          v-model:value="keep.nodeMonthlyCost"
          size="small"
          clearable
          :min="0"
          :precision="2"
          :show-button="false"
          class="w-170px"
          :placeholder="p('impactHostCostPlaceholder')"
        />
        <div class="filter-actions">
          <NTag v-if="resourcesError" size="small" :bordered="false" type="warning" :title="resourcesError">
            {{ p('resourcesFailed') }}
          </NTag>
          <NTag v-else-if="resourcesPending" size="small" :bordered="false" type="info">
            {{ p('resourcesPending', { n: resourcesPending }) }}
          </NTag>
          <NButton v-if="resourcesError || resourcesPending" size="small" secondary @click="loadResources">
            {{ p('retry') }}
          </NButton>
          <AssistantEntry topic="resources" />
        </div>
      </div>
    </NCard>

    <NTag v-if="impactFailed" type="warning">{{ p('impactFailure') }}</NTag>
    <NCard v-if="impact" :bordered="false" size="small" class="rounded-16px shadow-sm">
      <div class="impact-strip">
        <div class="impact-item">
          <div class="impact-label">
            <span>{{ p('impactHosts') }}</span>
            <IconTooltip icon="mdi-help-circle" placement="top">
              <div class="max-w-320px leading-20px">{{ p('impactHostsHelp') }}</div>
            </IconTooltip>
          </div>
          <div class="impact-value">
            <template v-if="impact.nodes.total > 0">{{ impact.nodes.ready }} / {{ impact.nodes.total }}</template>
            <span v-else class="text-12px font-normal opacity-60">{{ p('impactNoHosts') }}</span>
          </div>
          <div v-if="impact.nodes.has_trend" class="impact-sub">
            <NTag
              size="tiny"
              :bordered="false"
              :type="
                impact.nodes.observed_delta > 0 ? 'success' : impact.nodes.observed_delta < 0 ? 'warning' : 'default'
              "
            >
              {{
                impact.nodes.observed_delta > 0
                  ? p('impactHostsDeltaDown', { n: impact.nodes.observed_delta })
                  : impact.nodes.observed_delta < 0
                    ? p('impactHostsDeltaUp', { n: -impact.nodes.observed_delta })
                    : p('impactHostsDeltaSame')
              }}
            </NTag>
          </div>
        </div>

        <div class="impact-item">
          <div class="impact-label">
            <span>{{ p('impactClusterRes') }}</span>
            <IconTooltip icon="mdi-help-circle" placement="top">
              <div class="max-w-320px leading-20px">{{ p('impactClusterResHelp') }}</div>
            </IconTooltip>
          </div>
          <div class="impact-value">
            <template v-if="impact.nodes.total > 0">
              {{ formatCores(impact.nodes.alloc_cpu_milli / 1000, 1) }} /
              {{ formatBytes(impact.nodes.alloc_memory_bytes, 1) }}
            </template>
            <template v-else>-</template>
          </div>
          <div v-if="impact.nodes.total > 0" class="impact-sub">
            {{
              p('impactAvgNode', {
                cpu: formatCores(impact.nodes.avg_alloc_cpu_milli / 1000, 1),
                mem: formatBytes(impact.nodes.avg_alloc_memory_bytes, 1)
              })
            }}
          </div>
        </div>

        <div class="impact-item">
          <div class="impact-label">
            <span>{{ p('impactPods') }}</span>
            <IconTooltip icon="mdi-help-circle" placement="top">
              <div class="max-w-320px leading-20px">{{ p('impactPodsHelp') }}</div>
            </IconTooltip>
          </div>
          <div class="impact-value">
            {{ p('impactPodsDetail', { reduced: impact.totals.pods_reduced, added: impact.totals.pods_added }) }}
          </div>
          <div class="impact-sub">
            <NTag
              v-if="impact.totals.net_pods_reduced !== 0"
              size="tiny"
              :bordered="false"
              :type="impact.totals.net_pods_reduced > 0 ? 'success' : 'warning'"
            >
              {{
                impact.totals.net_pods_reduced > 0
                  ? p('impactPodsNetDown', { n: impact.totals.net_pods_reduced })
                  : p('impactPodsNetUp', { n: -impact.totals.net_pods_reduced })
              }}
            </NTag>
            <span v-else>-</span>
          </div>
        </div>

        <div class="impact-item">
          <div class="impact-label">
            <span>{{ p('impactEstNodes') }}</span>
            <IconTooltip icon="mdi-help-circle" placement="top">
              <div class="max-w-340px leading-20px">{{ p('impactEstNodesHelp') }}</div>
            </IconTooltip>
          </div>
          <div class="impact-value">
            {{
              impact.totals.estimated_nodes_reduced
                ? p('impactNodeUnit', { n: formatDecimal(impact.totals.estimated_nodes_reduced, 2) })
                : '-'
            }}
          </div>
          <div v-if="impact.totals.saved_cpu_milli || impact.totals.saved_memory_bytes" class="impact-sub">
            {{ formatCores(impact.totals.saved_cpu_milli / 1000, 2) }} /
            {{ formatBytes(impact.totals.saved_memory_bytes, 2) }}
          </div>
        </div>

        <div class="impact-item">
          <div class="impact-label">
            <span>{{ p('impactEstSaving') }}</span>
            <IconTooltip icon="mdi-help-circle" placement="top">
              <div class="max-w-340px leading-20px">{{ p('impactEstSavingHelp') }}</div>
            </IconTooltip>
          </div>
          <div class="impact-value">
            {{ p('feeUp') }} {{ periodFees.up }}
            <br />
            {{ p('feeDown') }} {{ periodFees.down }}
          </div>
          <div class="impact-sub">
            {{ p(`impactDays_${keep.days}`) }}
          </div>
        </div>
      </div>
    </NCard>

    <OverprovisionAiAdvice />

    <div class="min-h-0 flex-1 flex-col">
      <ListTablePanel
        :title="p('listTitle')"
        :help="p('listHelp')"
        :cfg="cfg"
        :loading="modulesLoading || resourcesLoading"
        :data="listRows"
        :pagination="pagination"
        :row-key="(row: any) => row.id"
        :remote="false"
        :empty-hint="p('noModules')"
        @refresh="reload"
      />
    </div>
  </div>
</template>

<style scoped>
.filter-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
}
.filter-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}
:deep(.fee-lines),
.impact-value {
  font-variant-numeric: tabular-nums;
}
.impact-strip {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 10px 16px;
}
.impact-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.impact-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  opacity: 0.72;
}
.impact-value {
  font-size: 16px;
  font-weight: 600;
  line-height: 22px;
}
.impact-sub {
  font-size: 12px;
  opacity: 0.75;
}
</style>
