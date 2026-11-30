<script setup lang="ts">
import { computed, h, onMounted, reactive } from 'vue';
import { NFormItemGi, NSelect, NTag, NTooltip } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import ListSearchCard from '@/components/business/list-search-card.vue';
import ListTablePanel from '@/components/business/list-table-panel.vue';
import TimeRangeField from '@/components/business/time-range-field.vue';
import { lastHours, rangeParams, useForecastModules } from '@/hooks/business/use-forecast-modules';
import { usePagedList } from '@/hooks/business/use-paged-list';
import { useTableColumnConfig } from '@/hooks/business/use-table-column-config';
import { fetchGetRecommendationEffect } from '@/service/api';
import { copyCell } from '@/utils/copy-cell';
import { formatDateTime } from '@/utils/date';
import { formatBytes, formatMilli, formatPercent } from '@/utils/format';
import { reasonText } from '@/utils/reason';

defineOptions({ name: 'RecommendationModeEffect' });

type Row = Api.RecommendationMode.Effect;

const { t, locale } = useI18n();
/** the platform writes its reasons in English: the Chinese page translates the ones it knows */
const said = (text: string) => (locale.value === 'zh-CN' ? reasonText(text) : text);
const { modules, loadModules } = useForecastModules();
const moduleOptions = computed(() =>
  modules.value.filter(item => item.decision_source === 'rule').map(item => ({ label: item.name, value: item.id }))
);
const search = reactive({
  moduleId: null as number | null,
  range: lastHours(24 * 7) as [number, number] | null
});
const list = usePagedList<Row>(async (page, pageSize) => {
  const { data } = await fetchGetRecommendationEffect({
    module_id: search.moduleId ?? undefined,
    ...rangeParams(search.range),
    page,
    page_size: pageSize
  });
  return data;
});

function resetSearch() {
  Object.assign(search, { moduleId: null, range: lastHours(24 * 7) });
}

/** a recommended figure beside the one the workload has */
const compared = (set: boolean | undefined, now: string, next: string) => (set ? `${now} → ${next}` : '-');

function coverage(score: Api.RecommendationMode.Score | null) {
  if (!score) return h('span', { class: 'text-gray-400' }, t('page.recommendationMode.notEvaluated'));
  return h(
    NTag,
    { size: 'small', bordered: false, type: score.covered === score.evaluations ? 'success' : 'warning' },
    () =>
      t('page.recommendationMode.coveredOf', {
        covered: score.covered,
        total: score.evaluations,
        rate: formatPercent(score.cover_rate, 0)
      })
  );
}

const spare = (score: Api.RecommendationMode.Score | null, kind: 'cpu' | 'memory') => {
  if (!score) return '-';
  const checked = kind === 'cpu' ? score.cpu_checked : score.memory_checked;
  return checked ? formatPercent(kind === 'cpu' ? score.cpu_spare : score.memory_spare, 0) : '-';
};

const columnMap: Record<string, any> = {
  module: {
    title: t('page.forecast.modules.name'),
    key: 'module',
    width: 200,
    resizable: true,
    // the basis the module has chosen stands beside its name
    render: (row: Row) =>
      h('span', { class: 'inline-flex items-center gap-6px whitespace-nowrap' }, [
        copyCell(row.name),
        h(
          NTag,
          { size: 'small', bordered: false, type: 'info', title: t('page.recommendationMode.chosenCaliber') },
          () => row.caliber
        )
      ])
  },
  cpu: {
    title: t('page.recommendationMode.cpuRequests'),
    key: 'cpu',
    width: 190,
    align: 'center',
    render: (row: Row) =>
      compared(
        row.latest?.cpu_set,
        row.latest?.cpu_current_milli ? formatMilli(row.latest.cpu_current_milli) : t('page.recommendationMode.unset'),
        formatMilli(row.latest?.cpu_milli)
      )
  },
  memory: {
    title: t('page.recommendationMode.memoryRequests'),
    key: 'memory',
    width: 200,
    align: 'center',
    render: (row: Row) =>
      compared(
        row.latest?.memory_set,
        row.latest?.memory_current_bytes
          ? formatBytes(row.latest.memory_current_bytes, 2)
          : t('page.recommendationMode.unset'),
        formatBytes(row.latest?.memory_bytes, 2)
      )
  },
  replicas: {
    title: t('page.recommendationMode.replicas'),
    key: 'replicas',
    width: 100,
    align: 'center',
    render: (row: Row) =>
      compared(row.latest?.replicas_set, String(row.latest?.current_replicas || '-'), String(row.latest?.replicas))
  },
  state: {
    title: t('page.recommendationMode.latest'),
    key: 'state',
    width: 170,
    align: 'center',
    render: (row: Row) => {
      if (!row.latest) return h('span', { class: 'text-gray-400' }, t('page.recommendationMode.noCycle'));
      const at = formatDateTime(row.latest.computed_at);
      if (row.latest.certain) return at;
      return h(NTooltip, null, {
        trigger: () =>
          h(NTag, { size: 'small', bordered: false, type: 'warning' }, () => t('page.recommendationMode.uncertain')),
        default: () => `${at} · ${said(row.latest?.caution || '')}`
      });
    }
  },
  cycles: {
    title: t('page.recommendationMode.cycles'),
    key: 'cycles',
    width: 170,
    align: 'center',
    render: (row: Row) =>
      t('page.recommendationMode.cycleCounts', {
        computed: row.computed,
        uncertain: row.uncertain,
        failed: row.failed
      })
  },
  actual: {
    title: t('page.recommendationMode.actualCoverage'),
    key: 'actual',
    width: 170,
    align: 'center',
    render: (row: Row) => coverage(row.actual)
  },
  cpu_spare: {
    title: t('page.recommendationMode.cpuSpare'),
    key: 'cpu_spare',
    width: 100,
    align: 'center',
    render: (row: Row) => spare(row.actual, 'cpu')
  },
  memory_spare: {
    title: t('page.recommendationMode.memorySpare'),
    key: 'memory_spare',
    width: 100,
    align: 'center',
    render: (row: Row) => spare(row.actual, 'memory')
  },
  best: {
    title: t('page.recommendationMode.bestCaliber'),
    key: 'best',
    width: 120,
    align: 'center',
    render: (row: Row) =>
      row.best ? h(NTag, { size: 'small', bordered: false, type: 'success' }, () => row.best?.caliber) : '-'
  }
};
const cfg = useTableColumnConfig({
  pageCode: 'recommendation_effect',
  columnMap,
  defaultKeys: ['module', 'cpu', 'memory', 'replicas', 'actual', 'best', 'state', 'cycles', 'cpu_spare', 'memory_spare']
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
      <NFormItemGi :span="9" :label="t('common.timeRange')">
        <TimeRangeField v-model="search.range" />
      </NFormItemGi>
    </ListSearchCard>
    <ListTablePanel
      :title="t('page.recommendationMode.effectTitle')"
      :help="t('page.recommendationMode.effectHelp')"
      :cfg="cfg"
      :loading="list.loading.value"
      :data="list.rows.value"
      :pagination="list.pagination"
      :row-key="(row: any) => row.module_id"
      :empty-hint="t('page.recommendationMode.noModule')"
      @refresh="list.reload"
    />
  </div>
</template>
