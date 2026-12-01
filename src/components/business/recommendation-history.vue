<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NButton, NCard, NEmpty, NSelect, NSpin, NTag } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import IconTooltip from '@/components/common/icon-tooltip.vue';
import { type RangeValue, rangeParams } from '@/hooks/business/use-forecast-modules';
import { type ECOption, useEcharts } from '@/hooks/common/echarts';
import { fetchGetRecommendationHistory } from '@/service/api';
import { axisTimeLabel, axisTooltip, formatDateTime } from '@/utils/date';
import { type HistoryMetric, historyLines, historyValue } from '@/utils/recommendation-mode';

defineOptions({ name: 'RecommendationHistory' });

/**
 * The history of the fixed formula of one module: what every cycle recommended at P90, P95, P99 and MAX, beside what the workload had. A chart and nothing else, like the chart of
 * the forecasts it stands under, over the same module and time.
 */
const props = defineProps<{
  moduleId: number | null;
  /** the figure the metric chosen above reads as */
  figure: HistoryMetric;
  range: RangeValue | [number, number] | null;
  /** says that the module is not in the recommendation mode now, so the history is of when it was */
  following: boolean;
  /** counts the searches of the page: the chart is read again with each */
  version: number;
}>();
const emit = defineEmits<{ jump: [at: string] }>();

const { t, locale } = useI18n();
const figure = ref<HistoryMetric>(props.figure);
watch(
  () => props.figure,
  value => (figure.value = value)
);
const figureOptions = computed(() => [
  { label: t('page.recommendationMode.cpuRequests'), value: 'cpu_milli' },
  { label: t('page.recommendationMode.memoryRequests'), value: 'memory_bytes' },
  { label: t('page.recommendationMode.replicas'), value: 'replicas' }
]);

const history = ref<Api.RecommendationMode.History | null>(null);
const loading = ref(false);
const lines = computed(() =>
  history.value ? historyLines(history.value, figure.value, t('page.recommendationMode.running')) : []
);

const { domRef, updateOptions } = useEcharts(
  () =>
    ({
      animation: false,
      tooltip: { trigger: 'axis', confine: true },
      legend: { top: 0 },
      grid: { left: 80, right: 24, top: 40, bottom: 44 },
      xAxis: { type: 'time', axisLabel: { formatter: axisTimeLabel } },
      yAxis: { type: 'value', scale: true },
      dataZoom: [{ type: 'inside' }, { type: 'slider', height: 16, bottom: 6 }],
      series: []
    }) as ECOption,
  { onRender: () => {}, onUpdated: () => {} }
);

/** the window the chart on the screen was read over: the time axis is it, so that a single cycle sits at its own time */
let drawn: { from?: string; to?: string } = {};
const moment = (at?: string) => (at ? new Date(at).getTime() : undefined);

async function draw() {
  if (!lines.value.length) return;
  const metric = figure.value;
  await updateOptions(opts => ({
    ...opts,
    xAxis: { type: 'time', min: moment(drawn.from), max: moment(drawn.to), axisLabel: { formatter: axisTimeLabel } },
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

let seq = 0;
async function load() {
  seq += 1;
  const asked = seq;
  if (!props.moduleId) {
    history.value = null;
    return;
  }
  loading.value = true;
  const range = rangeParams(props.range);
  const { data } = await fetchGetRecommendationHistory({ module_id: props.moduleId, ...range });
  if (asked !== seq) return;
  loading.value = false;
  drawn = range;
  history.value = data || null;
}

watch(() => props.version, load);
watch(lines, draw, { flush: 'post' });
watch(locale, draw);
</script>

<template>
  <NCard :bordered="false" size="small" class="flex-shrink-0 rounded-16px shadow-sm" data-recommendation-history>
    <template #header>
      <div class="flex flex-wrap items-center gap-8px">
        <span>{{ t('page.recommendationMode.historyTitle') }}</span>
        <IconTooltip icon="mdi-help-circle" placement="top">
          <div class="max-w-360px leading-22px">{{ t('page.recommendationMode.historyHelp') }}</div>
        </IconTooltip>
        <NTag v-if="moduleId && !following" size="small" :bordered="false">
          {{ t('page.recommendationMode.notFollowing') }}
        </NTag>
      </div>
    </template>
    <template #header-extra>
      <NSelect v-model:value="figure" size="small" class="w-180px" :options="figureOptions" />
    </template>
    <NSpin :show="loading">
      <NEmpty
        v-if="!lines.length"
        class="h-300px justify-center"
        :description="
          history?.latest_at
            ? t('page.recommendationMode.historyLatest', { at: formatDateTime(history.latest_at) })
            : t('page.recommendationMode.historyEmpty')
        "
      >
        <template v-if="history?.latest_at" #extra>
          <NButton size="small" secondary type="primary" @click="emit('jump', history!.latest_at!)">
            {{ t('page.forecast.compare.showThatTime') }}
          </NButton>
        </template>
      </NEmpty>
      <div v-show="lines.length" ref="domRef" class="h-340px w-full"></div>
    </NSpin>
  </NCard>
</template>
