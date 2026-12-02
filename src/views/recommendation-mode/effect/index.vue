<script setup lang="ts">
import { h, onMounted, reactive, ref, watch } from 'vue';
import { NButton, NFormItemGi, NSelect, NTag, NTooltip } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import ListSearchCard from '@/components/business/list-search-card.vue';
import ListTablePanel from '@/components/business/list-table-panel.vue';
import TimeRangeField from '@/components/business/time-range-field.vue';
import { lastHours, rangeParams, useForecastModules } from '@/hooks/business/use-forecast-modules';
import { usePagedList } from '@/hooks/business/use-paged-list';
import { useTableColumnConfig } from '@/hooks/business/use-table-column-config';
import { fetchGetRecommendationEffect } from '@/service/api';
import { copyCell } from '@/utils/copy-cell';
import { helpTitle } from '@/utils/help-title';
import { formatDateTime } from '@/utils/date';
import { formatBytes, formatMilli, formatPercent, roundedBytes, roundedMilli } from '@/utils/format';
import { reasonText } from '@/utils/reason';
import { operateWidth } from '@/utils/operate-width';
import RecommendationEffectModal from '@/components/business/recommendation-effect-modal.vue';

defineOptions({ name: 'RecommendationModeEffect' });

type Row = Api.RecommendationMode.Effect;

const { t, locale } = useI18n();
/** the platform writes its reasons in English: the Chinese page translates the ones it knows */
const said = (text: string) => (locale.value === 'zh-CN' ? reasonText(text) : text);
const search = reactive({
  moduleId: null as number | null,
  range: lastHours(24 * 7) as [number, number] | null
});
const { moduleOptions, loadModules, cluster, clusterOptions, multipleClusters } = useForecastModules({
  get: () => search.moduleId,
  set: id => (search.moduleId = id)
});
const list = usePagedList<Row>(async (page, pageSize) => {
  const { data } = await fetchGetRecommendationEffect({
    module_id: search.moduleId ?? undefined,
    cluster: cluster.value ?? undefined,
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

/** the module whose whole report is open */
const opened = ref<Row | null>(null);

const columnMap: Record<string, any> = {
  module: {
    title: t('page.forecast.modules.name'),
    key: 'module',
    width: 200,
    resizable: true,
    render: (row: Row) =>
      h('span', { class: 'inline-flex items-center gap-6px whitespace-nowrap' }, [
        copyCell(row.name),
        row.following ? null : h(NTag, { size: 'small', bordered: false }, () => t('page.recommendationMode.leftMode'))
      ])
  },
  caliber: {
    title: t('page.recommendationMode.chosenCaliber'),
    key: 'caliber',
    width: 120,
    align: 'center',
    render: (row: Row) => h(NTag, { size: 'small', bordered: false, type: 'info' }, () => row.caliber)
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
        roundedMilli(row.latest?.cpu_milli)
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
        roundedBytes(row.latest?.memory_bytes)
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
    title: () =>
      helpTitle(t('page.recommendationMode.actualCoverage'), t('page.recommendationMode.actualCoverageHelp')),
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
  },
  actions: {
    title: t('common.operate'),
    key: 'actions',
    width: operateWidth([t('page.recommendationMode.viewDetail')]),
    fixed: 'right',
    align: 'center',
    render: (row: Row) =>
      h(NButton, { size: 'tiny', type: 'primary', onClick: () => (opened.value = row) }, () =>
        t('page.recommendationMode.viewDetail')
      )
  }
};
const cfg = useTableColumnConfig({
  pageCode: 'recommendation_effect',
  columnMap,
  // the first five are shown; the rest can be switched on, and all of it is in the detail of a module
  defaultKeys: [
    'module',
    'caliber',
    'actual',
    'best',
    'state',
    'actions',
    'cpu',
    'memory',
    'replicas',
    'cycles',
    'cpu_spare',
    'memory_spare'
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
    <RecommendationEffectModal :row="opened" @close="opened = null" />
  </div>
</template>
