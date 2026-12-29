<script setup lang="ts">
import { computed, h, onMounted, reactive, ref, watch } from 'vue';
import { NButton, NCard, NModal, NRadioButton, NRadioGroup, NSpin, NTable, NTag } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import ListTablePanel from '@/components/business/list-table-panel.vue';
import HelpLabel from '@/components/common/help-label.vue';
import SvgIcon from '@/components/custom/svg-icon.vue';
import { type ECOption, useEcharts } from '@/hooks/common/echarts';
import { useClusters } from '@/hooks/business/use-clusters';
import { useRouterPush } from '@/hooks/common/router';
import { useTableColumnConfig } from '@/hooks/business/use-table-column-config';
import { fetchGetDashboard } from '@/service/api';
import { useThemeStore } from '@/store/modules/theme';
import { axisTimeLabel, formatDateTime } from '@/utils/date';
import { operateWidth } from '@/utils/operate-width';
import { getAdaptivePageSize, getAdaptivePageSizes } from '@/utils/pagination';
import { reasonText } from '@/utils/reason';
import { inParens } from '@/utils/punctuation';

defineOptions({ name: 'Dashboard' });

/**
 * The home page: is the platform doing its work, and which modules need someone to look. The counts of the modules by what they are and by how they run, the replica changes the
 * operator applied and the runs that failed over a window, and the modules with something wrong. It shows stored facts only and changes nothing.
 */
const { t } = useI18n();
const theme = useThemeStore();
const { routerPushByKey } = useRouterPush();
const { labelOf, nameOf, loadClusters } = useClusters();
const p = (key: string, named?: Record<string, unknown>) => t(`page.dashboard.${key}`, named ?? {});

/** the window of the figures, in hours: a day, a week or a month back from now */
const WINDOWS = [24, 168, 720] as const;
const hours = ref<number>(24);
const data = ref<Api.Forecast.Dashboard | null>(null);
const loading = ref(false);
const pagination = reactive({
  page: 1,
  pageSize: getAdaptivePageSize(),
  showSizePicker: true,
  pageSizes: getAdaptivePageSizes(),
  onChange: (page: number) => (pagination.page = page),
  onUpdatePageSize: (size: number) => {
    pagination.pageSize = size;
    pagination.page = 1;
  }
});

async function load() {
  loading.value = true;
  try {
    const { data: result } = await fetchGetDashboard(hours.value);
    data.value = result ?? null;
    pagination.page = 1;
  } finally {
    loading.value = false;
  }
}
watch(hours, load);

// ---- the colours: one for each way a module runs, one for each way the replicas changed; they pass the colour-vision checks pairwise on both surfaces
const PALETTE = {
  light: {
    auto: '#2a78d6',
    recommend: '#1baf7a',
    admission: '#eb6834',
    observe: '#8e2c8a',
    up: '#2563eb',
    down: '#0d9488'
  },
  dark: {
    auto: '#3987e5',
    recommend: '#199e70',
    admission: '#d95926',
    observe: '#b55bb0',
    up: '#3987e5',
    down: '#199e70'
  }
};
const colors = computed(() => PALETTE[theme.darkMode ? 'dark' : 'light']);
const MODES = ['auto', 'recommend', 'admission', 'observe'] as const;

const modeRows = computed(() => {
  const m = data.value?.modules;
  if (!m) return [];
  const total = MODES.reduce((sum, key) => sum + m[key], 0);
  return MODES.map(key => ({
    key,
    label: t(`page.forecast.modules.mode_${key}`),
    count: m[key],
    share: total ? m[key] / total : 0,
    color: colors.value[key]
  }));
});

/** how many of the modules that need a look have each reason, in the order of the list */
const flagCounts = computed(() => {
  const counts = new Map<string, number>();
  for (const row of data.value?.attention ?? [])
    for (const flag of row.flags) counts.set(flag, (counts.get(flag) ?? 0) + 1);
  return [...counts.entries()].map(([flag, n]) => ({ flag, n }));
});

const scaleTotal = computed(() => (data.value?.totals.scale_ups ?? 0) + (data.value?.totals.scale_downs ?? 0));
const updatedAt = computed(() => (data.value ? formatDateTime(data.value.at) : '-'));

// ---- the replica changes the operator applied: one stacked bar per stretch of the window, every stretch present
const { domRef, updateOptions } = useEcharts(
  () =>
    ({
      animation: false,
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, confine: true },
      legend: { show: false },
      grid: { left: 36, right: 12, top: 12, bottom: 26 },
      xAxis: { type: 'category', data: [] as number[], axisLabel: { formatter: (v: string) => axisTimeLabel(v) } },
      yAxis: { type: 'value', minInterval: 1 },
      series: []
    }) as ECOption,
  { onRender: () => {}, onUpdated: () => {} }
);

async function drawActivity() {
  const buckets = data.value?.activity ?? [];
  const mark = (color: string) => ({ color, borderRadius: [3, 3, 0, 0] });
  await updateOptions(opts => ({
    ...opts,
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      confine: true,
      formatter: (params: any) => {
        const list = (Array.isArray(params) ? params : [params]) as any[];
        const rows = [`<b>${formatDateTime(Number(list[0]?.axisValue))}</b>`];
        for (const item of list) rows.push(`${item.marker}${item.seriesName}: ${item.value}`);
        return rows.join('<br/>');
      }
    },
    xAxis: {
      type: 'category',
      data: buckets.map(b => new Date(b.at).getTime()),
      axisTick: { show: false },
      axisLabel: { formatter: (v: string) => axisTimeLabel(v) }
    },
    yAxis: { type: 'value', minInterval: 1, splitLine: { lineStyle: { type: 'dashed', opacity: 0.35 } } },
    series: [
      {
        name: p('scaleUps'),
        type: 'bar',
        stack: 'scale',
        barMaxWidth: 22,
        data: buckets.map(b => b.ups),
        itemStyle: mark(colors.value.up)
      },
      {
        name: p('scaleDowns'),
        type: 'bar',
        stack: 'scale',
        barMaxWidth: 22,
        data: buckets.map(b => b.downs),
        itemStyle: mark(colors.value.down)
      }
    ]
  }));
}

// ---- how the modules run: the ring of the four ways, with the number of modules in its middle
const { domRef: ringRef, updateOptions: updateRing } = useEcharts(
  () => ({ animation: false, tooltip: { trigger: 'item', confine: true }, series: [] }) as ECOption,
  { onRender: () => {}, onUpdated: () => {} }
);

async function drawRing() {
  const rows = modeRows.value;
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const dark = theme.darkMode;
  await updateRing(opts => ({
    ...opts,
    tooltip: {
      trigger: 'item',
      confine: true,
      formatter: (item: any) => `${item.marker}${item.name}: ${item.value} (${Math.round(item.percent)}%)`
    },
    title: {
      text: String(total),
      subtext: p('modulesInModes'),
      left: 'center',
      top: '36%',
      textStyle: { fontSize: 26, fontWeight: 600, color: dark ? '#e5e7eb' : '#1f2937' },
      subtextStyle: { fontSize: 12, color: dark ? '#9ca3af' : '#6b7280' }
    },
    series: [
      {
        type: 'pie',
        radius: ['58%', '82%'],
        center: ['50%', '50%'],
        avoidLabelOverlap: true,
        label: { show: false },
        labelLine: { show: false },
        // a 2px gap of the surface between the arcs, so neighbours of near colours stay apart
        itemStyle: { borderWidth: 2, borderColor: dark ? '#18181c' : '#ffffff', borderRadius: 4 },
        emphasis: { scale: true, scaleSize: 4 },
        data: rows.map(row => ({ name: row.label, value: row.count, itemStyle: { color: row.color } }))
      }
    ]
  }));
}
watch([data, () => theme.darkMode], () => {
  drawActivity();
  drawRing();
});

const flagType: Record<string, 'error' | 'warning' | 'info' | 'default'> = {
  failing: 'error',
  degraded: 'warning',
  stale: 'warning',
  no_recommendation: 'info',
  bypass: 'default'
};

/** the modules that need a look are opened from their card: which ones, and for which reason */
const showAttention = ref(false);
const FLAGS = ['failing', 'degraded', 'stale', 'no_recommendation', 'bypass'] as const;

// ---- the recently scaled modules: what the operator changed in the window, one row for each module
const actionType = (action: string) => (action === 'ScaleUp' ? 'info' : 'success');
const columnMap = {
  name: {
    title: t('page.forecast.modules.name'),
    key: 'name',
    minWidth: 200,
    ellipsis: { tooltip: true },
    render: (row: Api.Forecast.DashboardScaled) => labelOf(row.name, row.cluster)
  },
  cluster: {
    title: t('page.forecast.modules.cluster'),
    key: 'cluster',
    minWidth: 120,
    ellipsis: { tooltip: true },
    render: (row: Api.Forecast.DashboardScaled) => nameOf(row.cluster) || '-'
  },
  workload: {
    title: t('page.forecast.modules.workload'),
    key: 'workload',
    minWidth: 200,
    ellipsis: { tooltip: true },
    render: (row: Api.Forecast.DashboardScaled) => `${row.namespace}/${row.workload}`
  },
  ups: { title: p('colUps'), key: 'ups', width: 100, align: 'center' },
  downs: { title: p('colDowns'), key: 'downs', width: 100, align: 'center' },
  last_at: {
    title: p('colLastAt'),
    key: 'last_at',
    width: 170,
    render: (row: Api.Forecast.DashboardScaled) => formatDateTime(row.last_at)
  },
  last_change: {
    title: p('colLastChange'),
    key: 'last_change',
    width: 190,
    render: (row: Api.Forecast.DashboardScaled) =>
      h('span', { class: 'inline-flex items-center gap-6px whitespace-nowrap' }, [
        h(NTag, { size: 'small', bordered: false, type: actionType(row.last_action) }, () =>
          t(`page.forecast.executions.action_${row.last_action}`)
        ),
        `${row.last_from} → ${row.last_to}`
      ])
  },
  source: {
    title: p('colSource'),
    key: 'source',
    width: 130,
    render: (row: Api.Forecast.DashboardScaled) =>
      row.decision_source ? t(`page.forecast.executions.source_${row.decision_source}`, row.decision_source) : '-'
  },
  operate: {
    title: t('common.operate'),
    key: 'operate',
    width: operateWidth([p('openRecords')]),
    fixed: 'right',
    align: 'center',
    render: (row: Api.Forecast.DashboardScaled) =>
      h(
        NButton,
        {
          size: 'tiny',
          type: 'primary',
          secondary: true,
          onClick: () => routerPushByKey('forecast-actions_executions', { query: { module: String(row.id) } })
        },
        () => p('openRecords')
      )
  }
};
const cfg = useTableColumnConfig({
  pageCode: 'dashboard_scaled',
  columnMap,
  defaultKeys: ['name', 'ups', 'downs', 'last_at', 'last_change', 'workload', 'source', 'operate'],
  columnMinWidths: { operate: 100 }
});

onMounted(() => {
  cfg.initColumnConfig();
  loadClusters();
  load();
});
</script>

<template>
  <div class="home h-full flex-col gap-12px overflow-y-auto">
    <!-- the window of the figures: a day, a week or a month; no search to fill in -->
    <div class="home-tools flex items-center justify-between gap-8px">
      <div class="text-12px opacity-65">{{ p('updatedAt', { at: updatedAt }) }}</div>
      <div class="flex items-center gap-8px">
        <NRadioGroup v-model:value="hours" size="small" data-home-window>
          <NRadioButton v-for="n in WINDOWS" :key="n" :value="n">{{ p(`window_${n}`) }}</NRadioButton>
        </NRadioGroup>
        <NButton size="small" quaternary :loading="loading" @click="load">
          <template #icon><icon-ic-round-refresh /></template>
        </NButton>
      </div>
    </div>

    <NSpin :show="loading" content-class="home-spin">
      <!-- the four figures that say how the platform is doing -->
      <div class="home-stats">
        <NCard :bordered="false" size="small" class="stat rounded-16px shadow-sm" data-home-card="modules">
          <div class="stat-head">
            <span class="stat-icon" style="--tone: 42, 120, 214"><SvgIcon icon="mdi:cube-outline" /></span>
            <HelpLabel :label="p('enabled')" :help="p('enabledHelp')" class="text-13px opacity-80" />
          </div>
          <div class="stat-value">
            {{ data ? data.modules.enabled : '-' }}
            <span class="stat-of">/ {{ data ? data.modules.total : '-' }}</span>
          </div>
          <div class="stat-chips">
            <span v-if="data" class="chip">{{ p('predicting') }} {{ data.modules.predicting }}</span>
            <span v-if="data" class="chip">{{ p('bypassed') }} {{ data.modules.bypass }}</span>
          </div>
        </NCard>

        <NCard
          :bordered="false"
          size="small"
          class="stat rounded-16px shadow-sm"
          :class="{
            'stat-alert': (data?.modules.attention ?? 0) > 0,
            'stat-click': (data?.modules.attention ?? 0) > 0
          }"
          data-home-card="attention"
          @click="(data?.modules.attention ?? 0) > 0 && (showAttention = true)"
        >
          <div class="stat-head">
            <span
              class="stat-icon"
              :style="{ '--tone': (data?.modules.attention ?? 0) > 0 ? '224, 140, 20' : '24, 160, 88' }"
            >
              <SvgIcon
                :icon="(data?.modules.attention ?? 0) > 0 ? 'mdi:alert-circle-outline' : 'mdi:check-circle-outline'"
              />
            </span>
            <HelpLabel :label="p('attention')" :help="p('attentionHelp')" class="text-13px opacity-80" />
          </div>
          <div class="stat-value">{{ data ? data.modules.attention : '-' }}</div>
          <div class="stat-chips">
            <span v-for="item in flagCounts" :key="item.flag" class="chip">
              {{ p(`flag_${item.flag}`) }} {{ item.n }}
            </span>
            <span v-if="data && !flagCounts.length" class="chip">{{ p('allGood') }}</span>
          </div>
        </NCard>

        <NCard :bordered="false" size="small" class="stat rounded-16px shadow-sm" data-home-card="scaling">
          <div class="stat-head">
            <span class="stat-icon" style="--tone: 37, 99, 235"><SvgIcon icon="mdi:swap-vertical-bold" /></span>
            <HelpLabel :label="p('scaleTotal')" :help="p('scaleHelp')" class="text-13px opacity-80" />
          </div>
          <div class="stat-value">{{ data ? scaleTotal : '-' }}</div>
          <div class="stat-chips">
            <span class="chip">
              <i class="dot" :style="{ background: colors.up }"></i>
              {{ p('scaleUps') }} {{ data?.totals.scale_ups ?? '-' }}
            </span>
            <span class="chip">
              <i class="dot" :style="{ background: colors.down }"></i>
              {{ p('scaleDowns') }} {{ data?.totals.scale_downs ?? '-' }}
            </span>
          </div>
        </NCard>

        <NCard :bordered="false" size="small" class="stat rounded-16px shadow-sm" data-home-card="failed">
          <div class="stat-head">
            <span
              class="stat-icon"
              :style="{ '--tone': (data?.totals.failed_runs ?? 0) > 0 ? '208, 48, 80' : '110, 120, 140' }"
            >
              <SvgIcon icon="mdi:alert-octagon-outline" />
            </span>
            <HelpLabel :label="p('failedRuns')" :help="p('failedRunsHelp')" class="text-13px opacity-80" />
          </div>
          <div class="stat-value">{{ data ? data.totals.failed_runs : '-' }}</div>
          <div class="stat-chips">
            <span class="chip">{{ p(`window_${hours}`) }}</span>
          </div>
        </NCard>
      </div>

      <!-- the charts: the replica changes over the window, and how the modules run -->
      <div class="charts mt-12px">
        <NCard :bordered="false" size="small" class="rounded-16px shadow-sm" data-home-card="activity">
          <div class="flex flex-wrap items-center justify-between gap-8px">
            <HelpLabel :label="p('activity')" :help="p('activityHelp')" class="text-14px font-medium" />
            <div class="legend">
              <span>
                <i class="dot" :style="{ background: colors.up }"></i>
                {{ p('scaleUps') }}
              </span>
              <span>
                <i class="dot" :style="{ background: colors.down }"></i>
                {{ p('scaleDowns') }}
              </span>
            </div>
          </div>
          <div class="relative">
            <div ref="domRef" class="h-240px w-full"></div>
            <div v-if="data && scaleTotal === 0" class="empty-note">{{ p('noActivity') }}</div>
          </div>
        </NCard>

        <NCard :bordered="false" size="small" class="rounded-16px shadow-sm" data-home-card="modes">
          <HelpLabel :label="p('modesTitle')" :help="p('modeHelp')" class="text-14px font-medium" />
          <div ref="ringRef" class="h-180px w-full"></div>
          <div class="ring-legend">
            <div v-for="row in modeRows" :key="row.key" class="ring-row">
              <i class="dot" :style="{ background: row.color }"></i>
              <span class="flex-1">{{ row.label }}</span>
              <b>{{ row.count }}</b>
              <span class="share">{{ Math.round(row.share * 100) }}%</span>
            </div>
          </div>
        </NCard>
      </div>
    </NSpin>

    <div class="attention-list flex-shrink-0" data-home-scaled>
      <ListTablePanel
        :title="p('scaledList')"
        :help="p('scaledListHelp')"
        :cfg="cfg"
        :loading="loading"
        :data="data?.scaled ?? []"
        :remote="false"
        :pagination="pagination"
        :empty-hint="p('scaledNone')"
      >
        <template v-if="data && data.scaled_modules > data.scaled.length" #suffix>
          <span class="text-12px opacity-70">
            {{ p('scaledCount', { n: data.scaled_modules, m: data.scaled.length }) }}
          </span>
        </template>
      </ListTablePanel>
    </div>

    <!-- the modules that need a look: which, and the basis of each reason -->
    <NModal
      v-model:show="showAttention"
      preset="card"
      :title="p('attentionOpen')"
      style="width: min(900px, 94vw)"
      data-attention-modal
    >
      <div class="flex-col gap-10px">
        <div class="text-13px opacity-80">{{ p('attentionWhy') }}</div>
        <ul class="flag-help">
          <li v-for="flag in FLAGS" :key="flag">
            <NTag size="small" :bordered="false" :type="flagType[flag]">{{ p(`flag_${flag}`) }}</NTag>
            {{ p(`flagHelp_${flag}`) }}
          </li>
        </ul>
        <div class="overflow-x-auto">
          <NTable size="small" :single-line="false">
            <thead>
              <tr>
                <th>{{ t('page.forecast.modules.name') }}</th>
                <th>{{ t('page.forecast.modules.mode') }}</th>
                <th>{{ p('flags') }}</th>
                <th>{{ p('lastError') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in data?.attention ?? []" :key="row.id">
                <td>
                  {{ labelOf(row.name, row.cluster) }}
                  <div class="text-12px opacity-65">{{ row.namespace }}/{{ row.workload }}</div>
                </td>
                <td>{{ t(`page.forecast.modules.mode_${row.mode}`) }}</td>
                <td>
                  <span class="inline-flex flex-wrap gap-4px">
                    <NTag v-for="flag in row.flags" :key="flag" size="small" :bordered="false" :type="flagType[flag]">
                      {{ p(`flag_${flag}`) }}
                    </NTag>
                  </span>
                </td>
                <td>
                  {{
                    row.last_error
                      ? `${reasonText(row.last_error)}${inParens(p('failuresInRow', { n: row.consecutive_failures }))}`
                      : '-'
                  }}
                </td>
              </tr>
            </tbody>
          </NTable>
        </div>
      </div>
    </NModal>
  </div>
</template>

<style scoped>
.stat-click {
  cursor: pointer;
}
.flag-help {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding-left: 0;
  list-style: none;
  font-size: 13px;
  line-height: 22px;
}
.home :deep(.home-spin) {
  min-height: 120px;
}
.attention-list {
  display: flex;
  flex-direction: column;
  height: max(460px, calc(100vh - 380px));
}
.charts {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
}
@media (min-width: 1024px) {
  .charts {
    grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
  }
}
.stat {
  position: relative;
  overflow: hidden;
  font-variant-numeric: tabular-nums;
}
.stat-alert {
  box-shadow: inset 0 2px #e5a038;
}
.stat-click:hover {
  border-color: var(--panel-accent);
}
.stat-head {
  display: flex;
  flex-direction: row-reverse;
  justify-content: space-between;
  color: var(--panel-muted);
  font-weight: 500;
  align-items: center;
  gap: 8px;
}
.stat-icon {
  display: inline-flex;
  width: 30px;
  height: 30px;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  background: rgba(var(--tone), 0.1);
  color: rgb(var(--tone));
  font-size: 18px;
}
.stat-value {
  margin-top: 6px;
  font-size: clamp(26px, 2.4vw, 34px);
  letter-spacing: -0.035em;
  font-weight: 600;
  line-height: 40px;
}
.stat-of {
  font-size: 16px;
  font-weight: 400;
  opacity: 0.55;
}
.home-tools,
.home-stats {
  overflow-x: auto;
  white-space: nowrap;
  flex-shrink: 0;
  scrollbar-width: thin;
}
.home-tools > * {
  flex-shrink: 0;
}
.home-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(226px, 1fr));
  gap: 10px;
}
.home-stats .stat {
  min-width: 0;
}
.home-stats :deep(.n-card__content) {
  overflow-x: auto;
  scrollbar-width: thin;
  padding: 12px;
}
.stat-chips {
  display: flex;
  flex-wrap: nowrap;
  gap: 6px;
  min-height: 24px;
  margin-top: 6px;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 1px 8px;
  border-radius: 5px;
  background: var(--panel-inset);
  color: var(--panel-muted);
  border: 1px solid var(--panel-edge);
  font-size: 12px;
}
.dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.legend {
  display: inline-flex;
  gap: 14px;
  font-size: 12px;
}
.legend span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.empty-note {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  opacity: 0.55;
  pointer-events: none;
}
.ring-legend {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 4px;
  font-size: 13px;
}
.ring-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.ring-row .share {
  min-width: 36px;
  text-align: right;
  opacity: 0.6;
}
</style>
