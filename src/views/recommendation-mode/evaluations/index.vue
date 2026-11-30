<script setup lang="ts">
import { computed, h, onMounted, reactive } from 'vue';
import { NFormItemGi, NSelect, NTag } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import ListSearchCard from '@/components/business/list-search-card.vue';
import ListTablePanel from '@/components/business/list-table-panel.vue';
import TimeRangeField from '@/components/business/time-range-field.vue';
import { lastHours, rangeParams, useForecastModules } from '@/hooks/business/use-forecast-modules';
import { usePagedList } from '@/hooks/business/use-paged-list';
import { useTableColumnConfig } from '@/hooks/business/use-table-column-config';
import { fetchGetRecommendationEvaluations } from '@/service/api';
import { copyCell } from '@/utils/copy-cell';
import { formatDateTime } from '@/utils/date';
import { formatBytes, formatMilli, formatPercent } from '@/utils/format';
import { CALIBERS, useQuad } from '@/utils/recommendation-mode';

defineOptions({ name: 'RecommendationModeEvaluations' });

type Row = Api.RecommendationMode.Evaluation;

const { t } = useI18n();
const { modules, loadModules } = useForecastModules();
const moduleOptions = computed(() =>
  modules.value.filter(item => item.decision_source === 'rule').map(item => ({ label: item.name, value: item.id }))
);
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

function resetSearch() {
  Object.assign(search, { moduleId: null, caliber: null, covered: null, range: lastHours(24 * 30) });
}

/** a share of what was offered, red when the use went above it */
const usedTag = (checked: boolean, covered: boolean, used: number) =>
  checked
    ? h(NTag, { size: 'small', bordered: false, type: covered ? 'success' : 'error' }, () => formatPercent(used, 0))
    : '-';

const columnMap: Record<string, any> = {
  computed_at: {
    title: t('page.recommendationMode.computedAt'),
    key: 'computed_at',
    width: 170,
    render: (row: Row) => formatDateTime(row.computed_at)
  },
  module: {
    title: t('page.forecast.modules.name'),
    key: 'module',
    width: 150,
    resizable: true,
    render: (row: Row) => copyCell(row.module || String(row.module_id))
  },
  caliber: {
    title: t('page.recommendationMode.caliber'),
    key: 'caliber',
    width: 130,
    align: 'center',
    render: (row: Row) =>
      h('span', { class: 'inline-flex items-center gap-4px' }, [
        h(NTag, { size: 'small', bordered: false, type: 'info' }, () => row.caliber),
        row.adopted ? h(NTag, { size: 'small', bordered: false }, () => t('page.recommendationMode.adopted')) : null
      ])
  },
  covered: {
    title: t('page.recommendationMode.verdict'),
    key: 'covered',
    width: 100,
    align: 'center',
    render: (row: Row) =>
      h(NTag, { size: 'small', bordered: false, type: row.covered ? 'success' : 'error' }, () =>
        t(row.covered ? 'page.recommendationMode.fitted' : 'page.recommendationMode.short')
      )
  },
  cpu: {
    title: t('page.recommendationMode.cpuRequests'),
    key: 'cpu',
    width: 120,
    align: 'center',
    render: (row: Row) => (row.cpu_milli ? formatMilli(row.cpu_milli) : '-')
  },
  cpu_use: {
    title: t('page.recommendationMode.cpuActual'),
    key: 'cpu_use',
    width: 330,
    align: 'center',
    render: (row: Row) => useQuad([row.cpu_p90, row.cpu_p95, row.cpu_p99, row.cpu_max], 'cpu')
  },
  cpu_used: {
    title: t('page.recommendationMode.cpuUsed'),
    key: 'cpu_used',
    width: 100,
    align: 'center',
    render: (row: Row) => usedTag(row.cpu_checked, row.cpu_covered, row.cpu_used)
  },
  memory: {
    title: t('page.recommendationMode.memoryRecommended'),
    key: 'memory',
    width: 180,
    align: 'center',
    render: (row: Row) => {
      if (!row.memory_bytes) return '-';
      const limit = row.memory_limit_bytes ? formatBytes(row.memory_limit_bytes, 2) : '-';
      return `${formatBytes(row.memory_bytes, 2)} / ${limit}`;
    }
  },
  memory_use: {
    title: t('page.recommendationMode.memoryActual'),
    key: 'memory_use',
    width: 330,
    align: 'center',
    render: (row: Row) => useQuad([row.memory_p90, row.memory_p95, row.memory_p99, row.memory_max], 'memory')
  },
  memory_used: {
    title: t('page.recommendationMode.memoryUsed'),
    key: 'memory_used',
    width: 100,
    align: 'center',
    render: (row: Row) => usedTag(row.memory_checked, row.memory_covered, row.memory_used)
  },
  replicas: {
    title: t('page.recommendationMode.replicasCompared'),
    key: 'replicas',
    width: 130,
    align: 'center',
    render: (row: Row) => `${row.replicas || '-'} / ${row.actual_replicas || '-'}`
  },
  stretch: {
    title: t('page.recommendationMode.stretch'),
    key: 'stretch',
    width: 330,
    render: (row: Row) => `${formatDateTime(row.from)} ~ ${formatDateTime(row.to)}`
  }
};
const cfg = useTableColumnConfig({
  pageCode: 'recommendation_evaluation',
  columnMap,
  defaultKeys: [
    'computed_at',
    'module',
    'caliber',
    'covered',
    'cpu',
    'cpu_use',
    'cpu_used',
    'memory',
    'memory_use',
    'memory_used',
    'replicas'
  ]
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
      :title="t('page.recommendationMode.evaluationTitle')"
      :help="t('page.recommendationMode.evaluationHelp')"
      :cfg="cfg"
      :loading="list.loading.value"
      :data="list.rows.value"
      :pagination="list.pagination"
      :empty-hint="t('page.recommendationMode.evaluationEmpty')"
      @refresh="list.reload"
    />
  </div>
</template>
