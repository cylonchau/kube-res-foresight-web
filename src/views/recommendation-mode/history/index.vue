<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { NCard, NEmpty, NFormItemGi, NSelect, NSpin } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import ListSearchCard from '@/components/business/list-search-card.vue';
import TimeRangeField from '@/components/business/time-range-field.vue';
import { lastHours, rangeParams, useForecastModules } from '@/hooks/business/use-forecast-modules';
import { type ECOption, useEcharts } from '@/hooks/common/echarts';
import { fetchGetRecommendationHistory } from '@/service/api';
import { axisTimeLabel, axisTooltip } from '@/utils/date';
import { type HistoryMetric, historyLines, historyValue } from '@/utils/recommendation-mode';

defineOptions({ name: 'RecommendationModeHistory' });

const { t, locale } = useI18n();
const { modules, loadModules } = useForecastModules();
// only the modules of the recommendation mode have a history here
const moduleOptions = computed(() =>
  modules.value.filter(item => item.decision_source === 'rule').map(item => ({ label: item.name, value: item.id }))
);
const search = reactive({
  moduleId: null as number | null,
  metric: 'cpu_milli' as HistoryMetric,
  range: lastHours(24 * 7) as [number, number] | null
});
const metricOptions = computed(() => [
  { label: t('page.recommendationMode.cpuRequests'), value: 'cpu_milli' },
  { label: t('page.recommendationMode.memoryRequests'), value: 'memory_bytes' },
  { label: t('page.recommendationMode.replicas'), value: 'replicas' }
]);

const history = ref<Api.RecommendationMode.History | null>(null);
const loading = ref(false);
const lines = computed(() =>
  history.value ? historyLines(history.value, search.metric, t('page.recommendationMode.running')) : []
);

const { domRef, updateOptions } = useEcharts(
  () =>
    ({
      animation: false,
      tooltip: { trigger: 'axis', confine: true },
      legend: { type: 'scroll', top: 0 },
      grid: { left: 80, right: 24, top: 40, bottom: 56 },
      xAxis: { type: 'time', axisLabel: { formatter: axisTimeLabel } },
      yAxis: { type: 'value', scale: true },
      dataZoom: [{ type: 'inside' }, { type: 'slider', height: 18 }],
      series: []
    }) as ECOption,
  { onRender: () => {}, onUpdated: () => {} }
);

async function draw() {
  if (!lines.value.length) return;
  const metric = search.metric;
  await updateOptions(opts => ({
    ...opts,
    tooltip: {
      trigger: 'axis',
      confine: true,
      formatter: axisTooltip((value: unknown) => historyValue(metric, value as number | null))
    },
    yAxis: {
      type: 'value',
      scale: true,
      minInterval: metric === 'replicas' ? 1 : undefined,
      axisLabel: { formatter: (value: number) => historyValue(metric, value) }
    },
    series: lines.value.map(line => ({
      name: line.name,
      type: 'line',
      step: 'end',
      showSymbol: line.data.length < 40,
      data: line.data,
      lineStyle: { width: line.dashed ? 2 : 1.5, type: line.dashed ? 'dashed' : 'solid' }
    })) as never
  }));
}

async function load() {
  if (!search.moduleId) {
    history.value = null;
    return;
  }
  loading.value = true;
  const { data } = await fetchGetRecommendationHistory({ module_id: search.moduleId, ...rangeParams(search.range) });
  loading.value = false;
  history.value = data || null;
}

function resetSearch() {
  Object.assign(search, {
    moduleId: moduleOptions.value[0]?.value ?? null,
    metric: 'cpu_milli',
    range: lastHours(24 * 7)
  });
  load();
}

watch(lines, draw, { flush: 'post' });
watch(locale, draw);

onMounted(async () => {
  await loadModules();
  // the search is submitted by the list-search plugin when a filter changes
  search.moduleId = moduleOptions.value[0]?.value ?? null;
});
</script>

<template>
  <div class="h-full flex-col overflow-hidden gap-12px">
    <ListSearchCard :model="search" :action-span="4" @search="load" @reset="resetSearch">
      <NFormItemGi class="list-search-select-field" :span="7" :label="t('page.forecast.modules.name')">
        <NSelect
          v-model:value="search.moduleId"
          filterable
          :options="moduleOptions"
          :placeholder="t('common.selectField', { field: t('page.forecast.modules.name') })"
        />
      </NFormItemGi>
      <NFormItemGi
        class="list-search-select-field list-search-short-field"
        :span="4"
        :label="t('page.recommendationMode.figure')"
      >
        <NSelect v-model:value="search.metric" :options="metricOptions" />
      </NFormItemGi>
      <NFormItemGi :span="9" :label="t('common.timeRange')">
        <TimeRangeField v-model="search.range" />
      </NFormItemGi>
    </ListSearchCard>
    <NCard
      :bordered="false"
      size="small"
      class="flex-1-hidden card-wrapper"
      :title="t('page.recommendationMode.historyTitle')"
    >
      <NSpin :show="loading" class="h-full">
        <NEmpty
          v-if="!lines.length"
          class="h-360px justify-center"
          :description="
            moduleOptions.length ? t('page.recommendationMode.historyEmpty') : t('page.recommendationMode.noModule')
          "
        />
        <div v-show="lines.length" ref="domRef" class="h-460px w-full"></div>
      </NSpin>
    </NCard>
  </div>
</template>
