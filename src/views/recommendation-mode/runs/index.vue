<script setup lang="ts">
import { computed, h, onMounted, reactive, ref, watch } from 'vue';
import { NButton, NFormItemGi, NSelect, NTag } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import ListSearchCard from '@/components/business/list-search-card.vue';
import ListTablePanel from '@/components/business/list-table-panel.vue';
import RecommendationResultsModal from '@/components/business/recommendation-results-modal.vue';
import RecommendationRunsModal from '@/components/business/recommendation-runs-modal.vue';
import { useAuth } from '@/hooks/business/auth';
import { useForecastModules } from '@/hooks/business/use-forecast-modules';
import { usePagedList } from '@/hooks/business/use-paged-list';
import { useTableColumnConfig } from '@/hooks/business/use-table-column-config';
import { fetchGetRecommendationModules, fetchRunRuleDecision } from '@/service/api';
import { copyCell } from '@/utils/copy-cell';
import { formatDateTime } from '@/utils/date';
import { roundedBytes, roundedMilli } from '@/utils/format';
import { operateWidth } from '@/utils/operate-width';
import { reasonText } from '@/utils/reason';

defineOptions({ name: 'RecommendationModeRuns' });

/** The modules of the recommendation mode, one row each: how the newest calculation went and what it gave; the cycles before it are opened per module. */
type Row = Api.RecommendationMode.Module;

const STATES: Api.RecommendationMode.ModuleState[] = ['computed', 'uncertain', 'failed', 'waiting', 'disabled'];
const stateType = {
  computed: 'success',
  uncertain: 'warning',
  failed: 'error',
  waiting: 'info',
  disabled: 'default'
} as const;

const { t } = useI18n();
const search = reactive({
  moduleId: null as number | null,
  state: null as Api.RecommendationMode.ModuleState | null
});
const { moduleOptions, loadModules, cluster, clusterOptions, multipleClusters } = useForecastModules({
  get: () => search.moduleId,
  set: id => (search.moduleId = id)
});
const counts = ref<Api.RecommendationMode.ModulePage['counts'] | null>(null);
/** how many modules follow the mode at all, to tell "none matches" from "none uses the mode" */
const using = ref<number | null>(null);
const opened = ref<Row | null>(null);
const results = ref<Row | null>(null);
const stateOptions = computed(() =>
  STATES.map(value => ({ label: t(`page.recommendationMode.state_${value}`), value }))
);

const list = usePagedList<Row>(async (page, pageSize) => {
  const { data } = await fetchGetRecommendationModules({
    module_id: search.moduleId ?? undefined,
    cluster: cluster.value ?? undefined,
    state: search.state ?? undefined,
    page,
    page_size: pageSize
  });
  counts.value = data?.counts || null;
  using.value = data?.modules ?? null;
  return data;
});

/** calculating now is a button of its own */
const canCalculate = useAuth().hasAuth('recommendation-mode:runs:calculate');
const calculating = ref(0);
async function calculate(row: Row) {
  calculating.value = row.module_id;
  const { error } = await fetchRunRuleDecision(row.module_id);
  calculating.value = 0;
  if (!error) window.$message?.success(t('page.recommendationMode.calculated', { name: row.name }));
  await list.reload();
}
const buttons = () => [
  t('page.recommendationMode.results'),
  t('page.recommendationMode.runs'),
  ...(canCalculate ? [t('page.recommendationMode.calculateNow')] : [])
];
function resetSearch() {
  Object.assign(search, { moduleId: null, state: null });
  list.search();
}

/** why the newest cycle is in its state: its own reason, else what the state means */
const stateReason = (row: Row) =>
  row.state === row.run?.status && row.run?.message
    ? reasonText(row.run.message)
    : t(`page.recommendationMode.stateHelp_${row.state}`);

const columnMap: Record<string, any> = {
  name: {
    title: t('page.forecast.modules.name'),
    key: 'name',
    width: 180,
    resizable: true,
    render: (row: Row) => copyCell(row.name)
  },
  state: {
    title: t('page.recommendationMode.state'),
    key: 'state',
    width: 320,
    resizable: true,
    render: (row: Row) =>
      h('span', { class: 'inline-flex items-center gap-8px max-w-full', title: stateReason(row) }, [
        h(NTag, { size: 'small', bordered: false, type: stateType[row.state] }, () =>
          t(`page.recommendationMode.state_${row.state}`)
        ),
        row.state === 'computed' ? null : h('span', { class: 'truncate opacity-70' }, stateReason(row))
      ])
  },
  replicas: {
    title: t('page.recommendationMode.replicas'),
    key: 'replicas',
    width: 130,
    align: 'center',
    render: (row: Row) => {
      const got = row.result;
      if (!got?.replicas_set) return '-';
      return got.current_replicas > 0 ? `${got.current_replicas} → ${got.replicas}` : String(got.replicas);
    }
  },
  cpu: {
    title: t('page.recommendationMode.cpuRequests'),
    key: 'cpu',
    width: 140,
    align: 'center',
    render: (row: Row) =>
      row.result?.cpu_set && row.result.cpu_milli > 0 ? copyCell(roundedMilli(row.result.cpu_milli)) : '-'
  },
  memory: {
    title: t('page.recommendationMode.memoryRequests'),
    key: 'memory',
    width: 150,
    align: 'center',
    render: (row: Row) =>
      row.result?.memory_set && row.result.memory_bytes > 0 ? copyCell(roundedBytes(row.result.memory_bytes)) : '-'
  },
  caliber: {
    title: t('page.recommendationMode.caliber'),
    key: 'caliber',
    width: 110,
    align: 'center',
    render: (row: Row) => row.caliber
  },
  period: {
    title: t('page.recommendationMode.window'),
    key: 'period',
    width: 120,
    align: 'center',
    render: (row: Row) => row.period
  },
  computed_at: {
    title: t('page.recommendationMode.lastRun'),
    key: 'computed_at',
    width: 170,
    align: 'center',
    render: (row: Row) => (row.run ? formatDateTime(row.run.started_at) : '-')
  },
  namespace: { title: t('page.forecast.modules.namespace'), key: 'namespace', width: 140, resizable: true },
  workload: {
    title: t('page.forecast.modules.workload'),
    key: 'workload',
    width: 180,
    resizable: true,
    render: (row: Row) => copyCell(row.workload)
  },
  actions: {
    title: t('common.operate'),
    key: 'actions',
    width: operateWidth(buttons()),
    minWidth: operateWidth(buttons()),
    fixed: 'right',
    align: 'center',
    render: (row: Row) =>
      h('span', { class: 'inline-flex items-center justify-center gap-6px whitespace-nowrap' }, [
        h(
          NButton,
          { size: 'tiny', type: 'primary', disabled: !row.results?.length, onClick: () => (results.value = row) },
          () => t('page.recommendationMode.results')
        ),
        h(NButton, { size: 'tiny', type: 'primary', secondary: true, onClick: () => (opened.value = row) }, () =>
          t('page.recommendationMode.runs')
        ),
        canCalculate
          ? h(
              NButton,
              {
                size: 'tiny',
                type: 'info',
                secondary: true,
                disabled: !row.enabled,
                loading: calculating.value === row.module_id,
                onClick: () => calculate(row)
              },
              () => t('page.recommendationMode.calculateNow')
            )
          : null
      ])
  }
};
const cfg = useTableColumnConfig({
  pageCode: 'recommendation_task_modules',
  columnMap,
  defaultKeys: [
    'name',
    'state',
    'replicas',
    'cpu',
    'memory',
    'actions',
    'caliber',
    'period',
    'computed_at',
    'namespace',
    'workload'
  ]
});

watch(cluster, () => list.search());

onMounted(async () => {
  cfg.initColumnConfig();
  await loadModules();
  list.search();
});
</script>

<template>
  <div class="h-full flex-col overflow-hidden gap-12px">
    <ListSearchCard :model="search" :action-span="6" @search="list.search" @reset="resetSearch">
      <NFormItemGi
        v-if="multipleClusters"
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
      <NFormItemGi class="list-search-select-field" :span="9" :label="t('page.forecast.modules.name')">
        <NSelect
          v-model:value="search.moduleId"
          filterable
          clearable
          :options="moduleOptions"
          :placeholder="t('page.forecast.algorithmRuns.allModules')"
        />
      </NFormItemGi>
      <NFormItemGi
        class="list-search-select-field list-search-short-field"
        :span="5"
        :label="t('page.recommendationMode.state')"
      >
        <NSelect
          v-model:value="search.state"
          clearable
          :options="stateOptions"
          :placeholder="t('common.selectField', { field: t('page.recommendationMode.state') })"
        />
      </NFormItemGi>
    </ListSearchCard>
    <ListTablePanel
      :title="t('page.recommendationMode.title')"
      :help="t('page.recommendationMode.help')"
      :cfg="cfg"
      :loading="list.loading.value"
      :data="list.rows.value"
      :pagination="list.pagination"
      :row-key="(row: any) => row.module_id"
      :empty-hint="using === 0 ? t('page.recommendationMode.emptyNone') : t('page.recommendationMode.emptyFiltered')"
      @refresh="list.reload"
    >
      <template #suffix>
        <span v-if="counts" class="inline-flex items-center gap-8px">
          <template v-for="state in STATES" :key="state">
            <NTag v-if="counts[state]" size="small" :bordered="false" :type="stateType[state]">
              {{ t(`page.recommendationMode.state_${state}`) }} {{ counts[state] }}
            </NTag>
          </template>
        </span>
      </template>
    </ListTablePanel>
    <RecommendationRunsModal :module="opened" @close="opened = null" />
    <RecommendationResultsModal :module="results" @close="results = null" />
  </div>
</template>
