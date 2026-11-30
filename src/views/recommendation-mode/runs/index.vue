<script setup lang="ts">
import { computed, h, onMounted, reactive, ref } from 'vue';
import { NFormItemGi, NSelect, NTag } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import ListSearchCard from '@/components/business/list-search-card.vue';
import ListTablePanel from '@/components/business/list-table-panel.vue';
import TimeRangeField from '@/components/business/time-range-field.vue';
import { lastHours, rangeParams, useForecastModules } from '@/hooks/business/use-forecast-modules';
import { usePagedList } from '@/hooks/business/use-paged-list';
import { useTableColumnConfig } from '@/hooks/business/use-table-column-config';
import { fetchGetRecommendationRuns } from '@/service/api';
import { copyCell } from '@/utils/copy-cell';
import { formatDateTime } from '@/utils/date';
import { formatDecimal } from '@/utils/format';
import { reasonText } from '@/utils/reason';

defineOptions({ name: 'RecommendationModeRuns' });

type Row = Api.RecommendationMode.Run;

const STATUSES: Api.RecommendationMode.RunStatus[] = ['computed', 'uncertain', 'failed'];
const statusType = { computed: 'success', uncertain: 'warning', failed: 'error' } as const;

const { t, locale } = useI18n();
/** the platform writes its reasons in English: the Chinese page translates the ones it knows */
const said = (text: string) => (locale.value === 'zh-CN' ? reasonText(text) : text);
const { modules, loadModules } = useForecastModules();
const moduleOptions = computed(() =>
  modules.value.filter(item => item.decision_source === 'rule').map(item => ({ label: item.name, value: item.id }))
);
const search = reactive({
  moduleId: null as number | null,
  status: null as string | null,
  range: lastHours(24) as [number, number] | null
});
const statusOptions = computed(() =>
  STATUSES.map(value => ({ label: t(`page.recommendationMode.run_${value}`), value }))
);
const counts = ref<Api.RecommendationMode.RunPage['counts'] | null>(null);
const list = usePagedList<Row>(async (page, pageSize) => {
  const { data } = await fetchGetRecommendationRuns({
    module_id: search.moduleId ?? undefined,
    status: search.status ?? undefined,
    ...rangeParams(search.range),
    page,
    page_size: pageSize
  });
  counts.value = data?.counts || null;
  return data;
});

function resetSearch() {
  Object.assign(search, { moduleId: null, status: null, range: lastHours(24) });
}

const columnMap: Record<string, any> = {
  started_at: {
    title: t('page.recommendationMode.startedAt'),
    key: 'started_at',
    width: 180,
    render: (row: Row) => formatDateTime(row.started_at)
  },
  module: {
    title: t('page.forecast.modules.name'),
    key: 'module',
    width: 160,
    resizable: true,
    render: (row: Row) => copyCell(row.module || String(row.module_id))
  },
  status: {
    title: t('page.recommendationMode.runStatus'),
    key: 'status',
    width: 100,
    align: 'center',
    render: (row: Row) =>
      h(NTag, { size: 'small', bordered: false, type: statusType[row.status] }, () =>
        t(`page.recommendationMode.run_${row.status}`)
      )
  },
  caliber: { title: t('page.recommendationMode.chosenCaliber'), key: 'caliber', width: 100, align: 'center' },
  period: { title: t('page.recommendationMode.window'), key: 'period', width: 100, align: 'center' },
  duration: {
    title: t('page.recommendationMode.duration'),
    key: 'duration',
    width: 100,
    align: 'center',
    render: (row: Row) => `${formatDecimal(row.duration_ms / 1000, 1)} s`
  },
  message: {
    title: t('page.recommendationMode.message'),
    key: 'message',
    minWidth: 260,
    ellipsis: { tooltip: true },
    render: (row: Row) => (row.message ? said(row.message) : '-')
  }
};
const cfg = useTableColumnConfig({
  pageCode: 'recommendation_run',
  columnMap,
  defaultKeys: ['started_at', 'module', 'status', 'caliber', 'message', 'period', 'duration']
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
      <NFormItemGi class="list-search-select-field" :span="7" :label="t('page.forecast.modules.name')">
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
        :span="4"
        :label="t('page.recommendationMode.runStatus')"
      >
        <NSelect
          v-model:value="search.status"
          clearable
          :options="statusOptions"
          :placeholder="t('common.selectField', { field: t('page.recommendationMode.runStatus') })"
        />
      </NFormItemGi>
      <NFormItemGi :span="9" :label="t('common.timeRange')">
        <TimeRangeField v-model="search.range" />
      </NFormItemGi>
    </ListSearchCard>
    <ListTablePanel
      :title="t('page.recommendationMode.runsTitle')"
      :help="t('page.recommendationMode.runsHelp')"
      :cfg="cfg"
      :loading="list.loading.value"
      :data="list.rows.value"
      :pagination="list.pagination"
      :empty-hint="t('page.recommendationMode.runsEmpty')"
      @refresh="list.reload"
    >
      <template #suffix>
        <span v-if="counts" class="inline-flex items-center gap-8px">
          <NTag v-for="status in STATUSES" :key="status" size="small" :bordered="false" :type="statusType[status]">
            {{ t(`page.recommendationMode.run_${status}`) }} {{ counts[status] }}
          </NTag>
        </span>
      </template>
    </ListTablePanel>
  </div>
</template>
