<script setup lang="ts">
import { computed, h, onMounted, reactive, ref, watch } from 'vue';
import { NButton, NFormItemGi, NModal, NSelect, NTag } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import ListSearchCard from '@/components/business/list-search-card.vue';
import ListTablePanel from '@/components/business/list-table-panel.vue';
import RecommendationExplain from '@/components/business/recommendation-explain.vue';
import TimeRangeField from '@/components/business/time-range-field.vue';
import { lastHours, rangeParams, useForecastModules } from '@/hooks/business/use-forecast-modules';
import { usePagedList } from '@/hooks/business/use-paged-list';
import { useTableColumnConfig } from '@/hooks/business/use-table-column-config';
import { useTableSort } from '@/hooks/business/use-table-sort';
import { fetchGetFallbacks, fetchGetSnapshot } from '@/service/api';
import { formatDateTime } from '@/utils/date';
import { decisionLabel } from '@/utils/decision-mode';
import { formatResource } from '@/utils/format';
import { helpTitle } from '@/utils/help-title';
import { operateWidth } from '@/utils/operate-width';
import { operateProps } from '@/utils/operate-button';
import { reasonText } from '@/utils/reason';
import { versionText } from '@/utils/version-label';

defineOptions({ name: 'ForecastActionsFallbacks' });

/**
 * Two different things, kept apart. A degradation is the system switching to a safe preset because the forecast, the data or the
 * decision service is not usable. A rollback is a change that was decided and not applied, so the workload stays on the configuration
 * that was valid before. Each record says why, from which configuration to which, what became of it, and when.
 */
const REASONS: Api.Forecast.DegradeReason[] = [
  'no_data',
  'stale_data',
  'insufficient_history',
  'predictor_failed',
  'no_prediction',
  'stale_prediction',
  'no_eligible_model',
  'no_forecast_metric',
  'rule_unavailable',
  'rule_no_data',
  'rule_uncertain',
  'recovering',
  'held_last',
  'low_score',
  'short_history',
  'predict_timeout',
  'oom_floor'
];

const { t } = useI18n();
const search = reactive({
  moduleId: null as number | null,
  kind: null as string | null,
  reason: null as string | null,
  range: lastHours(24 * 7) as [number, number] | null
});
const { moduleOptions, moduleName, loadModules, cluster, clusterOptions } = useForecastModules({
  get: () => search.moduleId,
  set: id => (search.moduleId = id)
});
const detail = ref<Api.Forecast.FallbackRecord | null>(null);
const snapshot = ref<Api.Forecast.Snapshot | null>(null);

/**
 * One row is one resource of one record: a module whose CPU and memory both changed has two rows, each with its own original and
 * target configuration and its own trigger. What the record says as a whole (the result, when it recovered) is repeated on its rows.
 */
interface FallbackRow {
  key: string;
  record: Api.Forecast.FallbackRecord;
  change: Api.Forecast.FallbackChange;
}

const kindOptions = computed(() =>
  (['degrade', 'rollback'] as const).map(value => ({ label: t(`page.forecast.fallbacks.kind_${value}`), value }))
);
const reasonOptions = computed(() =>
  [...REASONS, 'decision_unavailable'].map(value => ({ label: t(`page.forecast.fallbacks.reason_${value}`), value }))
);

// the list below reads the sort parameters, and a change of the sort searches it again
let searchList: () => void = () => {};
const { handleSorterChange, sortParams } = useTableSort(() => searchList());
const list = usePagedList<Api.Forecast.FallbackRecord>(async (page, pageSize) => {
  const { data } = await fetchGetFallbacks({
    module_id: search.moduleId ?? undefined,
    cluster: cluster.value ?? undefined,
    kind: (search.kind as Api.Forecast.FallbackKind) ?? undefined,
    reason: search.reason ?? undefined,
    ...rangeParams(search.range),
    page,
    page_size: pageSize,
    ...sortParams()
  });
  return data;
});
searchList = () => {
  list.search();
};

const rows = computed<FallbackRow[]>(() =>
  list.rows.value.flatMap(record =>
    record.changes.map(change => ({ key: `${record.id}/${change.field}`, record, change }))
  )
);

function resetSearch() {
  cluster.value = null;
  Object.assign(search, { moduleId: null, kind: null, reason: null, range: lastHours(24 * 7) });
}

async function openDetail(row: Api.Forecast.FallbackRecord) {
  detail.value = row;
  snapshot.value = null;
  if (row.snapshot_id) {
    const { data } = await fetchGetSnapshot(row.snapshot_id);
    snapshot.value = data ?? null;
  }
}

function duration(seconds: number) {
  const say = (key: string, n: number | string) => t(`page.forecast.fallbacks.${key}`, { n });
  if (seconds < 60) return say('seconds', seconds);
  if (seconds < 3600) return say('minutes', Math.round(seconds / 60));
  return say('hours', (seconds / 3600).toFixed(2));
}

const causeText = (code: string) => t(`page.forecast.fallbacks.reason_${code}`, code);

/** a configuration value in the unit it is set in; a field the record leaves as it was says so */
function pointText(field: string, point: Api.Forecast.ConfigPoint) {
  if (!point.set) return t('page.forecast.fallbacks.keptOriginal');
  return formatResource(field, point.value);
}
const sourceText = (point: Api.Forecast.ConfigPoint) =>
  point.set && point.source ? t(`page.forecast.recommendations.source_${point.source}`, point.source) : '';

const kindType = (kind: Api.Forecast.FallbackKind) => (kind === 'rollback' ? 'error' : 'warning');
const resultTypes: Record<string, 'success' | 'error' | 'warning' | 'info' | 'default'> = {
  applied: 'success',
  failed: 'error',
  not_applied: 'error',
  held: 'warning',
  pending: 'info',
  advisory: 'warning'
};
const resultType = (state: string) => resultTypes[state] ?? 'default';

/** the sentence of the result, built from the figures of the record in Chinese */
function resultText(row: Api.Forecast.FallbackRecord) {
  const change = row.changes[0];
  if (row.execution_id && change) {
    const key = row.result_state === 'held' ? 'resultHeld' : 'resultNotApplied';
    return t(`page.forecast.fallbacks.${key}`, {
      current: change.target.value,
      desired: change.original.value,
      reason: reasonText(change.note)
    });
  }
  return t(`page.forecast.snapshots.state_${row.result_state}`, row.result_state);
}

const columnMap: Record<string, any> = {
  created_at: {
    title: t('page.forecast.fallbacks.at'),
    key: 'created_at',
    width: 170,
    sorter: true,
    render: (row: FallbackRow) => formatDateTime(row.record.at)
  },
  module: {
    title: t('page.forecast.modules.name'),
    key: 'module',
    width: 130,
    resizable: true,
    render: (row: FallbackRow) => moduleName(row.record.module_id)
  },
  decision_mode: {
    title: t('page.forecast.modules.decision'),
    key: 'decision_mode',
    width: 120,
    align: 'center',
    render: (row: FallbackRow) => decisionLabel(row.record.decision_mode, t)
  },
  kind: {
    title: () => helpTitle(t('page.forecast.fallbacks.kind'), t('page.forecast.fallbacks.kindHelp')),
    key: 'kind',
    width: 90,
    align: 'center',
    render: (row: FallbackRow) =>
      h(NTag, { size: 'small', bordered: false, type: kindType(row.record.kind) }, () =>
        t(`page.forecast.fallbacks.kind_${row.record.kind}`)
      )
  },
  version: {
    title: t('page.forecast.recommendations.version'),
    key: 'version',
    width: 140,
    render: (row: FallbackRow) => versionText(row.record.version_label, row.record.version)
  },
  resource: {
    title: t('page.forecast.fallbacks.resource'),
    key: 'resource',
    width: 130,
    render: (row: FallbackRow) => t(`page.forecast.fallbacks.field_${row.change.field}`)
  },
  fallback_trigger: {
    title: () => helpTitle(t('page.forecast.fallbacks.trigger'), t('page.forecast.fallbacks.triggerHelp')),
    key: 'fallback_trigger',
    width: 330,
    resizable: true,
    render: (row: FallbackRow) =>
      h('div', { class: 'flex flex-wrap items-center gap-6px' }, [
        h(
          NTag,
          {
            size: 'small',
            bordered: false,
            type: row.change.trigger === 'oom_floor' ? 'error' : 'warning',
            title: reasonText(row.change.note)
          },
          () => causeText(row.change.trigger)
        ),
        row.change.now_trigger
          ? h(NTag, { size: 'small', bordered: false, type: 'error', title: reasonText(row.change.now_note) }, () =>
              t(`page.forecast.fallbacks.${row.record.ongoing ? 'causeNow' : 'causeLast'}`, {
                cause: causeText(row.change.now_trigger!)
              })
            )
          : null
      ])
  },
  original: {
    title: () => helpTitle(t('page.forecast.fallbacks.original'), t('page.forecast.fallbacks.originalHelp')),
    key: 'original',
    width: 130,
    align: 'center',
    render: (row: FallbackRow) => pointText(row.change.field, row.change.original)
  },
  target: {
    title: () => helpTitle(t('page.forecast.fallbacks.target'), t('page.forecast.fallbacks.targetHelp')),
    key: 'target',
    width: 170,
    align: 'center',
    render: (row: FallbackRow) =>
      h('span', [
        pointText(row.change.field, row.change.target),
        sourceText(row.change.target)
          ? h('span', { class: 'ml-4px opacity-60' }, `(${sourceText(row.change.target)})`)
          : ''
      ])
  },
  result: {
    title: t('page.forecast.fallbacks.result'),
    key: 'result',
    minWidth: 260,
    ellipsis: { tooltip: true },
    render: (row: FallbackRow) => {
      const state = t(
        `page.forecast.snapshots.state_${row.record.result_state}`,
        t(`page.forecast.fallbacks.state_${row.record.result_state}`, row.record.result_state)
      );
      const said = resultText(row.record);
      return h('span', [
        h(
          NTag,
          { size: 'small', bordered: false, type: resultType(row.record.result_state), class: 'mr-6px' },
          () => state
        ),
        // a degradation has only its state to say: the tag says it
        said === state ? '' : said
      ]);
    }
  },
  duration: {
    title: t('page.forecast.fallbacks.duration'),
    key: 'duration',
    width: 100,
    align: 'center',
    render: (row: FallbackRow) => duration(row.record.duration_seconds)
  },
  recovered_at: {
    title: () => helpTitle(t('page.forecast.fallbacks.recoveredAt'), t('page.forecast.fallbacks.recoveredHelp')),
    key: 'recovered_at',
    width: 170,
    render: (row: FallbackRow) =>
      row.record.recovered_at
        ? formatDateTime(row.record.recovered_at)
        : h(NTag, { size: 'small', bordered: false, type: 'error' }, () => t('page.forecast.fallbacks.ongoing'))
  },
  operate: {
    title: t('common.operate'),
    key: 'operate',
    width: operateWidth([t('page.forecast.recommendations.explain')]),
    fixed: 'right',
    align: 'center',
    render: (row: FallbackRow) =>
      h(NButton, { size: 'tiny', ...operateProps('detail'), onClick: () => openDetail(row.record) }, () =>
        t('page.forecast.recommendations.explain')
      )
  }
};
const cfg = useTableColumnConfig({
  pageCode: 'forecast_fallback',
  columnMap,
  defaultKeys: [
    'created_at',
    'module',
    'kind',
    'resource',
    'fallback_trigger',
    'result',
    'decision_mode',
    'original',
    'target',
    'version',
    'operate'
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
    <ListSearchCard :model="search" :action-span="6" @search="list.search" @reset="resetSearch">
      <NFormItemGi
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
        :label="t('page.forecast.fallbacks.kind')"
      >
        <NSelect
          v-model:value="search.kind"
          clearable
          :options="kindOptions"
          :placeholder="t('common.selectField', { field: t('page.forecast.fallbacks.kind') })"
        />
      </NFormItemGi>
      <NFormItemGi class="list-search-select-field" :span="5" :label="t('page.forecast.fallbacks.reason')">
        <NSelect
          v-model:value="search.reason"
          clearable
          :options="reasonOptions"
          :placeholder="t('common.selectField', { field: t('page.forecast.fallbacks.reason') })"
        />
      </NFormItemGi>
      <NFormItemGi :span="6" :label="t('common.timeRange')">
        <TimeRangeField v-model="search.range" />
      </NFormItemGi>
    </ListSearchCard>
    <ListTablePanel
      :title="t('page.forecast.fallbacks.title')"
      :help="t('page.forecast.fallbacks.help')"
      :cfg="cfg"
      :loading="list.loading.value"
      :data="rows"
      :row-key="(row: FallbackRow) => row.key"
      :pagination="list.pagination"
      :empty-hint="t('page.forecast.fallbacks.empty')"
      @refresh="list.reload"
      @sorter="handleSorterChange"
    ></ListTablePanel>
    <NModal
      :show="detail !== null"
      preset="card"
      :title="t('page.forecast.fallbacks.detailTitle')"
      class="edit-modal-wide"
      @update:show="value => !value && (detail = null)"
    >
      <div v-if="detail" class="max-h-60vh flex flex-col gap-12px overflow-auto">
        <div class="flex flex-wrap items-center gap-8px text-13px">
          <NTag size="small" :bordered="false" :type="kindType(detail.kind)">
            {{ t(`page.forecast.fallbacks.kind_${detail.kind}`) }}
          </NTag>
          <span>{{ formatDateTime(detail.at) }}</span>
          <span v-if="detail.version" class="font-medium">
            {{ versionText(detail.version_label, detail.version) }}
          </span>
          <span>{{ resultText(detail) }}</span>
        </div>
        <div v-for="change in detail.changes" :key="change.field" class="text-13px leading-22px">
          <b>{{ t(`page.forecast.fallbacks.field_${change.field}`) }}</b>
          · {{ causeText(change.trigger) }} · {{ pointText(change.field, change.original) }} →
          {{ pointText(change.field, change.target) }}
          <span v-if="change.note" class="opacity-70">· {{ reasonText(change.note) }}</span>
          <div v-if="change.now_trigger" class="text-error">
            {{
              t(`page.forecast.fallbacks.${detail.ongoing ? 'causeNow' : 'causeLast'}`, {
                cause: causeText(change.now_trigger)
              })
            }}
            <span v-if="change.now_note" class="opacity-80">· {{ reasonText(change.now_note) }}</span>
          </div>
        </div>
        <RecommendationExplain
          v-if="snapshot"
          :version="snapshot.version"
          :version-label="snapshot.version_label"
          :detail="snapshot.detail"
        />
      </div>
    </NModal>
  </div>
</template>
