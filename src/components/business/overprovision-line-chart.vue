<script setup lang="ts">
import { computed, onMounted, watch } from 'vue';
import { NEmpty } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import { type ECOption, useEcharts } from '@/hooks/common/echarts';
import { valueAxisFor } from '@/utils/chart-axis';
import { type ChartGroup, chartGroups, groupShown } from '@/utils/chart-groups';
import { axisTimeLabelFor, formatDateTime } from '@/utils/date';
import { sampleStats } from '@/utils/dashboard-stats';
import { formatMeasured } from '@/utils/format';

defineOptions({ name: 'OverprovisionLineChart' });

/**
 * One chart of the resource dashboard: the lines of what the module measures (the use of the CPU, the heap of the JVM ...) and the horizontal reference lines
 * that go with them (Requests, the recommended Requests, Limits, P90, P95 and P99). The dashboard makes one chart for each thing the module has set up and draws no
 * other; the figures of the references are written above the plot, so nothing is drawn over a line.
 */
export interface ChartLine {
  name: string;
  ts: number[];
  value: number[];
  color?: string;
  /** the group it is filtered with (see utils/chart-groups); none = always shown */
  group?: ChartGroup;
}
export interface ChartRef {
  name: string;
  value: number;
  color: string;
  /** dashed (a configuration), dash-dot (a Limits), solid and thick (a recommendation) or dotted (a quantile): two lines that meet differ in how they are drawn */
  style?: 'dashed' | 'dotted' | 'dashdot' | 'solid';
  group?: ChartGroup;
}
export interface ChartSpec {
  key: string;
  title: string;
  /** the unit of the values as the platform stores it: cores, bytes, seconds, or none */
  unit: string;
  lines: ChartLine[];
  refs: ChartRef[];
  /** a line of text under the title (what the references are, in figures) */
  figures?: string;
}

interface Props {
  spec: ChartSpec;
  /** the height of the plot */
  plotHeight?: number;
}
const props = withDefaults(defineProps<Props>(), { plotHeight: 230 });
const { t, locale } = useI18n();
const LEGEND_HEIGHT = 28;

/** the width of the Requests and of the Limits, the same for both: 70% of the 5.6 the Requests was drawn with when it sat under another line */
const CONFIG_WIDTH = 3.9;
const LINE_COLORS = ['#2080f0', '#18a058', '#f0a020', '#8e44ad', '#00a3a3', '#d03050'];

const lines = computed(() => props.spec.lines.filter(line => line.ts.length > 0 && groupShown(line.group)));
const refs = computed(() => props.spec.refs.filter(ref => ref.value > 0 && groupShown(ref.group)));
const summary = computed(() => {
  const line = lines.value[0];
  return lines.value.length === 1 ? sampleStats(line.ts, line.value) : null;
});
/**
 * Lines that sit on one value (a Requests that is also the recommended Requests) would hide each other: they are drawn as stripes, the first the widest and at the bottom,
 * each next one narrower and above it, so every one of them shows at its edge.
 */
const stripes = computed(() => {
  const list = refs.value;
  const map = new Map<string, { width: number; z: number }>();
  const used = new Set<number>();
  list.forEach((a, i) => {
    if (used.has(i)) return;
    const group = [i];
    for (let j = i + 1; j < list.length; j += 1) {
      if (!used.has(j) && Math.abs(list[j].value - a.value) <= Math.max(a.value, list[j].value) * 0.01) group.push(j);
    }
    group.forEach(index => used.add(index));
    if (group.length < 2) return;
    // the Requests and the Limits keep their one width wherever they sit; a line over them is narrower, so its edge shows
    group.forEach((index, rank) =>
      map.set(list[index].name, { width: list[index].group === 'config' ? CONFIG_WIDTH : 2, z: 2 + rank })
    );
  });
  return map;
});
const hasCurves = computed(() => props.spec.lines.some(line => line.ts.length > 0));
const hasData = computed(() => lines.value.length > 0 || refs.value.length > 0);

const { domRef, updateOptions } = useEcharts(
  () => ({ animation: false, tooltip: { trigger: 'axis', confine: true }, series: [] }) as ECOption,
  { onRender: () => {}, onUpdated: () => {} }
);

async function draw() {
  if (!hasData.value || !domRef.value) return;
  const { spec } = props;
  // the time axis is that of the measured use, shown or not: the references are drawn across it
  const all = props.spec.lines.flatMap(line => line.ts);
  const first = Math.min(...all) * 1000;
  const last = Math.max(...all) * 1000;
  const spanMs = Math.max(last - first, 1);
  const flat = (value: number) => [[first, value] as [number, number], [last, value] as [number, number]];

  const series: Array<Record<string, unknown>> = [];
  lines.value.forEach((line, index) => {
    const color = line.color ?? LINE_COLORS[index % LINE_COLORS.length];
    series.push({
      id: `line:${index}`,
      name: line.name,
      type: 'line',
      showSymbol: false,
      data: line.ts.map((ts, k) => [ts * 1000, line.value[k]] as [number, number]),
      lineStyle: { width: 1.6, color },
      itemStyle: { color },
      areaStyle: lines.value.length === 1 ? { opacity: 0.08, color } : undefined
    });
  });
  for (const ref of refs.value) {
    const solid = ref.style === 'solid';
    series.push({
      id: `ref:${ref.name}`,
      name: ref.name,
      type: 'line',
      showSymbol: solid,
      symbol: 'diamond',
      symbolSize: 7,
      silent: true,
      // the recommended line is drawn over the Requests: solid, thick and with markers, so two lines that sit on one value are both seen
      z: stripes.value.get(ref.name)?.z ?? (solid ? 5 : 2),
      data: flat(ref.value),
      lineStyle: {
        width: ref.group === 'config' ? CONFIG_WIDTH : (stripes.value.get(ref.name)?.width ?? (solid ? 2.6 : 1.4)),
        type: ref.style === 'dashdot' ? [10, 4, 2, 4] : (ref.style ?? 'dashed'),
        color: ref.color
      },
      itemStyle: { color: ref.color }
    });
  }
  const values = [...lines.value.flatMap(line => line.value), ...refs.value.map(ref => ref.value)].filter(
    v => Number.isFinite(v) && v > 0
  );
  const axis = valueAxisFor(spec.unit, values);
  // a size in bytes has its ticks on round numbers of its unit: the top is the next one up, so no odd figure is written at the top of the axis
  const interval = 'interval' in axis ? (axis.interval as number | undefined) : undefined;
  const names = series.map(item => item.name as string);
  await updateOptions(
    opts =>
      ({
        ...opts,
        legend: {
          type: 'scroll',
          top: 0,
          left: 4,
          right: 4,
          itemWidth: 16,
          itemHeight: 8,
          itemGap: 12,
          textStyle: { fontSize: 12 },
          data: names
        },
        grid: { top: LEGEND_HEIGHT, height: props.plotHeight, left: 8, right: 14, containLabel: true },
        xAxis: {
          type: 'time',
          min: first,
          max: last,
          axisLabel: { formatter: (value: number) => axisTimeLabelFor(value, spanMs), hideOverlap: true },
          splitLine: { show: false }
        },
        yAxis: {
          type: 'value',
          scale: false,
          min: 0,
          max: interval ? Math.ceil(Math.max(...values, 0) / interval) * interval : undefined,
          splitLine: { lineStyle: { type: 'solid', opacity: 0.55 } },
          ...axis,
          name: ''
        },
        dataZoom: [{ type: 'inside', zoomOnMouseWheel: 'shift', moveOnMouseMove: true, filterMode: 'none' }],
        tooltip: {
          trigger: 'axis',
          confine: true,
          transitionDuration: 0,
          formatter: (params: unknown) => {
            const items = (Array.isArray(params) ? params : [params]) as Array<{
              axisValue?: number;
              seriesName?: string;
              marker?: string;
              value?: unknown;
            }>;
            if (!items.length) return '';
            const rows = [`<b>${formatDateTime(Number(items[0].axisValue))}</b>`];
            for (const item of items) {
              const raw = Array.isArray(item.value) ? item.value[1] : item.value;
              if (raw === null || raw === undefined) continue;
              rows.push(`${item.marker ?? ''}${item.seriesName}: ${formatMeasured(Number(raw), spec.unit)}`);
            }
            return rows.join('<br/>');
          }
        },
        series: series as never
      }) as ECOption
  );
}

watch(() => [props.spec, props.plotHeight], draw, { flush: 'post', deep: false });
watch(chartGroups, draw, { flush: 'post', deep: true });
watch(locale, draw, { flush: 'post' });
onMounted(draw);
</script>

<template>
  <div class="min-w-0">
    <header class="panel-heading">
      <strong>{{ spec.title }}</strong>
      <span v-if="summary" class="panel-values">
        <span :title="formatDateTime(summary.lastAt * 1000)">
          {{ t('page.overprovision.panelLast') }}
          <b>{{ formatMeasured(summary.last, spec.unit) }}</b>
        </span>
        <span>
          {{ t('page.overprovision.panelPeak') }}
          <b>{{ formatMeasured(summary.peak, spec.unit) }}</b>
        </span>
      </span>
    </header>
    <div v-if="spec.figures && hasData" class="panel-refs">{{ spec.figures }}</div>
    <NEmpty v-if="!hasCurves" class="h-120px justify-center" :description="t('page.overprovision.noData')" />
    <div v-else-if="!hasData" class="all-hidden">{{ t('page.overprovision.chartAllHidden') }}</div>
    <div v-show="hasData" ref="domRef" class="w-full" :style="{ height: plotHeight + LEGEND_HEIGHT + 30 + 'px' }"></div>
  </div>
</template>

<style scoped>
.panel-heading,
.panel-values {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 5px 14px;
}
.panel-heading {
  justify-content: space-between;
  padding: 3px 5px 7px;
  color: var(--panel-ink);
  overflow-wrap: anywhere;
}
.panel-values,
.panel-refs {
  color: var(--panel-muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.panel-values b {
  color: var(--panel-ink);
  font-weight: 600;
}
.panel-refs {
  border-top: 1px solid var(--panel-edge);
  padding: 6px 5px 3px;
  line-height: 1.65;
  overflow-wrap: anywhere;
}
.all-hidden {
  padding: 24px 0;
  font-size: 12px;
  text-align: center;
  opacity: 0.6;
}
</style>
