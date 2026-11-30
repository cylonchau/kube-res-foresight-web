<script setup lang="ts">
import { computed, h, onMounted, reactive, ref } from 'vue';
import { NFormItemGi, NSelect, NTag } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import ListSearchCard from '@/components/business/list-search-card.vue';
import ListTablePanel from '@/components/business/list-table-panel.vue';
import TimeRangeField from '@/components/business/time-range-field.vue';
import { lastHours, rangeParams, useForecastModules } from '@/hooks/business/use-forecast-modules';
import { useTableColumnConfig } from '@/hooks/business/use-table-column-config';
import { fetchGetRecommendationLeaderboard } from '@/service/api';
import { formatPercent } from '@/utils/format';

defineOptions({ name: 'RecommendationModeLeaderboard' });

type Row = Api.RecommendationMode.Score;

const { t } = useI18n();
const { modules, loadModules } = useForecastModules();
const moduleOptions = computed(() =>
  modules.value.filter(item => item.decision_source === 'rule').map(item => ({ label: item.name, value: item.id }))
);
const search = reactive({
  moduleId: null as number | null,
  range: lastHours(24 * 30) as [number, number] | null
});
const rows = ref<Row[]>([]);
const loading = ref(false);

async function load() {
  loading.value = true;
  const { data } = await fetchGetRecommendationLeaderboard({
    module_id: search.moduleId ?? undefined,
    ...rangeParams(search.range)
  });
  loading.value = false;
  rows.value = data?.list || [];
}

function resetSearch() {
  Object.assign(search, { moduleId: null, range: lastHours(24 * 30) });
  load();
}

const share = (checked: number, covered: number) => (checked ? `${covered}/${checked}` : '-');
const spare = (checked: number, value: number) => (checked ? formatPercent(value, 0) : '-');

const columnMap: Record<string, any> = {
  rank: { title: t('page.forecast.evaluation.rank'), key: 'rank', width: 80, align: 'center' },
  caliber: {
    title: t('page.recommendationMode.caliber'),
    key: 'caliber',
    width: 110,
    align: 'center',
    render: (row: Row) => h(NTag, { size: 'small', bordered: false, type: 'info' }, () => row.caliber)
  },
  evaluations: {
    title: t('page.recommendationMode.evaluations'),
    key: 'evaluations',
    width: 100,
    align: 'center'
  },
  cover_rate: {
    title: t('page.recommendationMode.coverRate'),
    key: 'cover_rate',
    width: 110,
    align: 'center',
    render: (row: Row) => formatPercent(row.cover_rate, 1)
  },
  cpu_covered: {
    title: t('page.recommendationMode.cpuFitted'),
    key: 'cpu_covered',
    width: 120,
    align: 'center',
    render: (row: Row) => share(row.cpu_checked, row.cpu_covered)
  },
  cpu_spare: {
    title: t('page.recommendationMode.cpuSpare'),
    key: 'cpu_spare',
    width: 110,
    align: 'center',
    render: (row: Row) => spare(row.cpu_checked, row.cpu_spare)
  },
  memory_covered: {
    title: t('page.recommendationMode.memoryFitted'),
    key: 'memory_covered',
    width: 120,
    align: 'center',
    render: (row: Row) => share(row.memory_checked, row.memory_covered)
  },
  memory_spare: {
    title: t('page.recommendationMode.memorySpare'),
    key: 'memory_spare',
    width: 110,
    align: 'center',
    render: (row: Row) => spare(row.memory_checked, row.memory_spare)
  }
};
const cfg = useTableColumnConfig({
  pageCode: 'recommendation_leaderboard',
  columnMap,
  defaultKeys: [
    'rank',
    'caliber',
    'cover_rate',
    'cpu_spare',
    'memory_spare',
    'evaluations',
    'cpu_covered',
    'memory_covered'
  ]
});

onMounted(async () => {
  cfg.initColumnConfig();
  await loadModules();
  load();
});
</script>

<template>
  <div class="h-full flex-col overflow-hidden gap-12px">
    <ListSearchCard :model="search" :action-span="4" @search="load" @reset="resetSearch">
      <NFormItemGi class="list-search-select-field" :span="7" :label="t('page.forecast.modules.name')">
        <NSelect
          v-model:value="search.moduleId"
          filterable
          clearable
          :options="moduleOptions"
          :placeholder="t('page.recommendationMode.allModules')"
        />
      </NFormItemGi>
      <NFormItemGi :span="9" :label="t('common.timeRange')">
        <TimeRangeField v-model="search.range" />
      </NFormItemGi>
    </ListSearchCard>
    <ListTablePanel
      :title="t('page.recommendationMode.leaderboardTitle')"
      :help="t('page.recommendationMode.leaderboardHelp')"
      :cfg="cfg"
      :loading="loading"
      :data="rows"
      :remote="false"
      :row-key="(row: any) => row.caliber"
      :empty-hint="t('page.recommendationMode.evaluationEmpty')"
      @refresh="load"
    />
  </div>
</template>
