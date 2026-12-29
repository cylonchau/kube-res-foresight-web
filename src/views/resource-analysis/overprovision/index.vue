<script setup lang="ts">
import { computed, h, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue';
import { NButton, NCard, NInput, NSelect, NTag, NCollapse, NCollapseItem } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import ListTablePanel from '@/components/business/list-table-panel.vue';
import OverprovisionAiAdvice from '@/components/business/overprovision-ai-advice.vue';
import { useClusters } from '@/hooks/business/use-clusters';
import { useRouterPush } from '@/hooks/common/router';
import { useOverprovisionListState } from '@/hooks/business/use-overprovision-list-state';
import { useTableColumnConfig } from '@/hooks/business/use-table-column-config';
import { fetchGetForecastModules, fetchGetOverprovisionResources } from '@/service/api';
import ResourceClassTag from '@/components/business/resource-class-tag.vue';
import { helpTitle } from '@/utils/help-title';
import { formatBytes, formatCores } from '@/utils/format';
import { operateWidth } from '@/utils/operate-width';
import { getAdaptivePageSize, getAdaptivePageSizes } from '@/utils/pagination';
import { operateProps } from '@/utils/operate-button';
import { reasonText } from '@/utils/reason';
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
const expanded = ref<Array<string | number>>(['search']);
const modulesLoading = ref(false);
const resources = shallowRef<Map<number, Api.Overprovision.ModuleResources>>(new Map());
const resourcesLoading = ref(false);
const resourcesError = ref('');
/** how many modules are still being read */
const resourcesPending = ref(0);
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
}
const clusterModules = computed(() =>
  modules.value.filter(row => !keep.cluster || nameOf(row.cluster) === keep.cluster)
);
const workloadOptions = computed(() =>
  [
    ...new Set(
      clusterModules.value.filter(row => !keep.namespace || row.namespace === keep.namespace).map(row => row.workload)
    )
  ]
    .sort()
    .map(value => ({ label: value, value }))
);
watch(
  () => keep.cluster,
  () => {
    keep.namespace = null;
    keep.workload = null;
  }
);
watch(
  () => keep.namespace,
  () => {
    keep.workload = null;
  }
);
const namespaceOptions = computed(() =>
  [...new Set(clusterModules.value.map(row => row.namespace))].sort().map(value => ({ label: value, value }))
);
const listRows = computed(() => {
  const keyword = keep.keyword.trim().toLowerCase();
  return modules.value.filter(
    row =>
      (!keep.namespace || row.namespace === keep.namespace) &&
      (!keep.workload || row.workload === keep.workload) &&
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
function resetFilters() {
  Object.assign(keep, { cluster: null, namespace: null, workload: null, keyword: '', classCaliber: '' });
  pagination.page = 1;
  keep.page = 1;
}
watch(
  () => [keep.cluster, keep.namespace, keep.workload, keep.keyword],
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
  defaultKeys: ['name', 'cluster', 'module_class', 'cpu_request', 'memory_request', 'operate'],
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
    <NCard :bordered="false" size="small" class="list-search-card shrink-0 shadow-sm">
      <NCollapse v-model:expanded-names="expanded" class="list-search-collapse">
        <NCollapseItem name="search" :title="t('common.search')">
          <template #header-extra>
            <div v-if="expanded.includes('search')" class="flex items-center gap-8px" @click.stop>
              <NButton size="small" @click="resetFilters">{{ t('common.reset') }}</NButton>
              <NButton size="small" type="primary" :loading="modulesLoading" @click="reload">
                {{ t('common.search') }}
              </NButton>
            </div>
          </template>
          <div class="filter-bar">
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
              v-model:value="keep.workload"
              clearable
              filterable
              size="small"
              class="w-200px"
              :placeholder="t('page.forecast.modules.workload')"
              :options="workloadOptions"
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
            </div>
          </div>
        </NCollapseItem>
      </NCollapse>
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
.filter-bar > :deep(.n-select),
.filter-bar > span {
  flex: 1 1 150px;
  min-width: 0;
}
.filter-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}
</style>
