<script setup lang="ts">
import { computed, h, onMounted, reactive, ref, watch } from 'vue';
import { NButton, NFormItemGi, NSelect, NTag } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import BatchActions from '@/components/business/batch-actions.vue';
import ListSearchCard from '@/components/business/list-search-card.vue';
import ListTablePanel from '@/components/business/list-table-panel.vue';
import TimeRangeField from '@/components/business/time-range-field.vue';
import { useAuth } from '@/hooks/business/auth';
import { lastHours, rangeParams, useForecastModules } from '@/hooks/business/use-forecast-modules';
import { usePagedList } from '@/hooks/business/use-paged-list';
import { useTableColumnConfig } from '@/hooks/business/use-table-column-config';
import {
  fetchBatchDeleteRecords,
  fetchGetRecommendationEvaluations,
  fetchRunRecommendationEvaluation
} from '@/service/api';
import { copyCell } from '@/utils/copy-cell';
import { formatDateTime } from '@/utils/date';
import { formatBytes, formatMilli, formatPercent, roundedBytes, roundedCores } from '@/utils/format';
import { reasonText } from '@/utils/reason';
import { CALIBERS, EVALUATION_STATS, statColumns, statText } from '@/utils/recommendation-mode';

defineOptions({ name: 'RecommendationModeEvaluations' });

type Row = Api.RecommendationMode.Evaluation;

const { t } = useI18n();
const search = reactive({
  moduleId: null as number | null,
  caliber: null as string | null,
  covered: null as string | null,
  range: lastHours(24 * 30) as [number, number] | null
});
const { moduleOptions, loadModules, cluster, clusterOptions, multipleClusters } = useForecastModules({
  get: () => search.moduleId,
  set: id => (search.moduleId = id)
});
const caliberOptions = CALIBERS.map(value => ({ label: value, value }));
const coveredOptions = computed(() => [
  { label: t('page.recommendationMode.fitted'), value: 'yes' },
  { label: t('page.recommendationMode.short'), value: 'no' }
]);
const list = usePagedList<Row>(async (page, pageSize) => {
  const { data } = await fetchGetRecommendationEvaluations({
    module_id: search.moduleId ?? undefined,
    cluster: cluster.value ?? undefined,
    caliber: search.caliber ?? undefined,
    covered: search.covered ?? undefined,
    ...rangeParams(search.range),
    page,
    page_size: pageSize
  });
  return data;
});

/** deleting records and evaluating now are buttons of their own: a role that only reads the page has neither */
const { hasAuth } = useAuth();
const canDelete = hasAuth('recommendation-mode:evaluations:delete');
const canRun = hasAuth('recommendation-mode:evaluations:run');
const checkedRowKeys = ref<number[]>([]);
const batchActions = computed(() => [{ key: 'delete', label: t('common.delete'), danger: true }]);
async function runBatch() {
  const { data, error } = await fetchBatchDeleteRecords({
    kind: 'recommendation_evaluations',
    ids: checkedRowKeys.value
  });
  if (error || !data) return;
  window.$message?.success(t('common.batchDone', { done: data.done }));
  checkedRowKeys.value = [];
  await list.reload();
}
const evaluating = ref(false);
async function evaluateNow() {
  evaluating.value = true;
  const { data, error } = await fetchRunRecommendationEvaluation(search.moduleId ?? undefined);
  evaluating.value = false;
  if (error || !data) return;
  if (data.done > 0) window.$message?.success(t('page.recommendationMode.evaluated', { n: data.done }));
  else window.$message?.info(t('page.recommendationMode.nothingDue'));
  if (data.failed) window.$message?.warning(reasonText(data.failed));
  await list.reload();
}

function resetSearch() {
  Object.assign(search, { moduleId: null, caliber: null, covered: null, range: lastHours(24 * 30) });
}

/** a share of what was offered, red when the use went above it */
const usedTag = (checked: boolean, covered: boolean, used: number) =>
  checked
    ? h(NTag, { size: 'small', bordered: false, type: covered ? 'success' : 'error' }, () => formatPercent(used, 0))
    : '-';

const word = (key: string) => t(`page.recommendationMode.${key}`);

/** one column of a statistic: its own value, nothing beside it */
const stat = (key: string, title: string, render: (row: Row) => unknown) => ({
  [key]: { title, key, width: 112, align: 'center', render }
});

/** the P90, P95, P99 and the peak the use of each resource had afterwards, each in a column of its own */
const statistics: Record<string, any> = Object.assign(
  {},
  ...statColumns().map(column =>
    stat(
      column.key,
      `${word(`resource_${column.resource}`)} ${column.stat === 'max' ? word('peak') : column.stat.toUpperCase()}`,
      (row: Row) => statText(row, column.resource, column.stat)
    )
  )
);

const columnMap: Record<string, any> = {
  __selection__: { type: 'selection', width: 42, minWidth: 42 },
  computed_at: {
    title: t('page.recommendationMode.computedAt'),
    key: 'computed_at',
    width: 170,
    render: (row: Row) =>
      h('span', { title: `${formatDateTime(row.from)} ~ ${formatDateTime(row.to)}` }, formatDateTime(row.computed_at))
  },
  module: {
    title: t('page.forecast.modules.name'),
    key: 'module',
    width: 140,
    resizable: true,
    render: (row: Row) => copyCell(row.module || String(row.module_id))
  },
  verdict: {
    title: t('page.recommendationMode.verdict'),
    key: 'verdict',
    width: 150,
    align: 'center',
    render: (row: Row) =>
      h('span', { class: 'inline-flex items-center gap-4px' }, [
        h(
          NTag,
          { size: 'small', bordered: false, type: row.covered ? 'success' : 'error' },
          () => `${row.caliber} ${t(row.covered ? 'page.recommendationMode.fitted' : 'page.recommendationMode.short')}`
        ),
        row.adopted ? h(NTag, { size: 'small', bordered: false }, () => t('page.recommendationMode.adopted')) : null
      ])
  },
  recommended_cpu: {
    title: word('recommendedCpu'),
    key: 'recommended_cpu',
    width: 130,
    align: 'center',
    render: (row: Row) =>
      h('b', { title: formatMilli(row.cpu_milli) }, row.cpu_milli ? roundedCores(row.cpu_milli / 1000) : '-')
  },
  recommended_memory: {
    title: word('recommendedMemory'),
    key: 'recommended_memory',
    width: 130,
    align: 'center',
    render: (row: Row) =>
      h('b', { title: formatBytes(row.memory_bytes) }, row.memory_bytes ? roundedBytes(row.memory_bytes) : '-')
  },
  ...statistics,
  ...stat('stat_cpu_used', word('cpuUsed'), (row: Row) => usedTag(row.cpu_checked, row.cpu_covered, row.cpu_used)),
  ...stat('stat_memory_limit', word('recommendedMemoryLimit'), (row: Row) =>
    row.memory_limit_bytes ? roundedBytes(row.memory_limit_bytes) : '-'
  ),
  ...stat('stat_memory_used', word('memoryUsed'), (row: Row) =>
    usedTag(row.memory_checked, row.memory_covered, row.memory_used)
  ),
  ...stat('stat_replicas', word('recommendedReplicas'), (row: Row) => row.replicas || '-'),
  ...stat('stat_replicas_actual', word('actualReplicas'), (row: Row) => row.actual_replicas || '-')
};
if (!canDelete) delete columnMap.__selection__;
const cfg = useTableColumnConfig({
  pageCode: 'recommendation_evaluation',
  columnMap,
  defaultKeys: ['__selection__', 'computed_at', 'module', 'verdict', ...EVALUATION_STATS].filter(
    key => canDelete || key !== '__selection__'
  )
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
    <ListSearchCard :model="search" :action-span="4" @search="list.search" @reset="resetSearch">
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
      <NFormItemGi class="list-search-select-field" :span="6" :label="t('page.forecast.modules.name')">
        <NSelect
          v-model:value="search.moduleId"
          filterable
          clearable
          :options="moduleOptions"
          :placeholder="t('common.selectField', { field: t('page.forecast.modules.name') })"
        />
      </NFormItemGi>
      <NFormItemGi
        class="list-search-select-field list-search-short-field"
        :span="3"
        :label="t('page.recommendationMode.caliber')"
      >
        <NSelect
          v-model:value="search.caliber"
          clearable
          :options="caliberOptions"
          :placeholder="t('common.selectField', { field: t('page.recommendationMode.caliber') })"
        />
      </NFormItemGi>
      <NFormItemGi
        class="list-search-select-field list-search-short-field"
        :span="3"
        :label="t('page.recommendationMode.verdict')"
      >
        <NSelect
          v-model:value="search.covered"
          clearable
          :options="coveredOptions"
          :placeholder="t('common.selectField', { field: t('page.recommendationMode.verdict') })"
        />
      </NFormItemGi>
      <NFormItemGi :span="9" :label="t('common.timeRange')">
        <TimeRangeField v-model="search.range" />
      </NFormItemGi>
    </ListSearchCard>
    <ListTablePanel
      v-model:checked-row-keys="checkedRowKeys"
      :title="t('page.recommendationMode.evaluationTitle')"
      :help="t('page.recommendationMode.evaluationHelp')"
      :cfg="cfg"
      :loading="list.loading.value"
      :data="list.rows.value"
      :pagination="list.pagination"
      :empty-hint="t('page.recommendationMode.evaluationEmpty')"
      @refresh="list.reload"
    >
      <template #suffix>
        <NButton v-if="canRun" size="small" type="primary" :loading="evaluating" @click="evaluateNow">
          {{ t('page.recommendationMode.evaluateNow') }}
        </NButton>
        <BatchActions v-if="canDelete" :count="checkedRowKeys.length" :actions="batchActions" @run="runBatch" />
      </template>
    </ListTablePanel>
  </div>
</template>
