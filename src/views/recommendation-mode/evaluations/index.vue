<script setup lang="ts">
import { computed, h, onMounted, reactive, ref } from 'vue';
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
import { formatBytes, formatMilli, formatPercent } from '@/utils/format';
import { reasonText } from '@/utils/reason';
import { CALIBERS, useQuad } from '@/utils/recommendation-mode';

defineOptions({ name: 'RecommendationModeEvaluations' });

type Row = Api.RecommendationMode.Evaluation;

const { t } = useI18n();
const { moduleOptions, loadModules } = useForecastModules();
const search = reactive({
  moduleId: null as number | null,
  caliber: null as string | null,
  covered: null as string | null,
  range: lastHours(24 * 30) as [number, number] | null
});
const caliberOptions = CALIBERS.map(value => ({ label: value, value }));
const coveredOptions = computed(() => [
  { label: t('page.recommendationMode.fitted'), value: 'yes' },
  { label: t('page.recommendationMode.short'), value: 'no' }
]);
const list = usePagedList<Row>(async (page, pageSize) => {
  const { data } = await fetchGetRecommendationEvaluations({
    module_id: search.moduleId ?? undefined,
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

/** what was recommended beside what the use then was, with the share of it that was used */
const against = (recommended: string, actual: string, tag: ReturnType<typeof usedTag>) =>
  h('span', { class: 'inline-flex items-center gap-6px whitespace-nowrap' }, [
    h('b', recommended),
    h('span', { class: 'opacity-70' }, actual),
    tag === '-' ? null : tag
  ]);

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
  cpu: {
    title: t('page.recommendationMode.cpuCompared'),
    key: 'cpu',
    minWidth: 430,
    render: (row: Row) =>
      against(
        row.cpu_milli ? formatMilli(row.cpu_milli) : '-',
        useQuad([row.cpu_p90, row.cpu_p95, row.cpu_p99, row.cpu_max], 'cpu'),
        usedTag(row.cpu_checked, row.cpu_covered, row.cpu_used)
      )
  },
  memory: {
    title: t('page.recommendationMode.memoryCompared'),
    key: 'memory',
    minWidth: 450,
    render: (row: Row) => {
      const limit = row.memory_limit_bytes ? formatBytes(row.memory_limit_bytes, 1) : '-';
      return against(
        row.memory_bytes ? `${formatBytes(row.memory_bytes, 1)} / ${limit}` : '-',
        useQuad([row.memory_p90, row.memory_p95, row.memory_p99, row.memory_max], 'memory'),
        usedTag(row.memory_checked, row.memory_covered, row.memory_used)
      );
    }
  },
  replicas: {
    title: t('page.recommendationMode.replicasCompared'),
    key: 'replicas',
    width: 130,
    align: 'center',
    render: (row: Row) => `${row.replicas || '-'} / ${row.actual_replicas || '-'}`
  }
};
if (!canDelete) delete columnMap.__selection__;
const cfg = useTableColumnConfig({
  pageCode: 'recommendation_evaluation',
  columnMap,
  defaultKeys: ['__selection__', 'computed_at', 'module', 'verdict', 'cpu', 'memory', 'replicas'].filter(
    key => canDelete || key !== '__selection__'
  )
});

onMounted(async () => {
  cfg.initColumnConfig();
  await loadModules();
  list.search();
});
</script>

<template>
  <div class="h-full flex-col overflow-hidden gap-12px">
    <ListSearchCard :model="search" :action-span="4" @search="list.search" @reset="resetSearch">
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
