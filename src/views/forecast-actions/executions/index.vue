<script setup lang="ts">
import { computed, h, onMounted, reactive, ref, watch } from 'vue';
import { NButton, NDescriptions, NDescriptionsItem, NFormItemGi, NInput, NModal, NSelect, NTag } from 'naive-ui';
import { useRoute } from 'vue-router';
import { useI18n } from 'vue-i18n';
import ListSearchCard from '@/components/business/list-search-card.vue';
import BatchActions from '@/components/business/batch-actions.vue';
import ListTablePanel from '@/components/business/list-table-panel.vue';
import ScaleOutcomeModal from '@/components/business/scale-outcome-modal.vue';
import SnapshotHistoryModal from '@/components/business/snapshot-history-modal.vue';
import TimeRangeField from '@/components/business/time-range-field.vue';
import { useForecastModules, lastHours, rangeParams } from '@/hooks/business/use-forecast-modules';
import { usePagedList } from '@/hooks/business/use-paged-list';
import { useTableColumnConfig } from '@/hooks/business/use-table-column-config';
import { useTableSort } from '@/hooks/business/use-table-sort';
import { fetchGetExecutions, fetchBatchDeleteRecords } from '@/service/api';
import { formatDateTime } from '@/utils/date';
import { decisionLabel } from '@/utils/decision-mode';
import { copyCell } from '@/utils/copy-cell';
import { helpTitle } from '@/utils/help-title';
import { reasonText, scalingActionText } from '@/utils/reason';
import { operateWidth } from '@/utils/operate-width';
import { versionText } from '@/utils/version-label';
import { useAuth } from '@/hooks/business/auth';

defineOptions({ name: 'ForecastActionsExecutions' });

const { t } = useI18n();
const route = useRoute();
const search = reactive({
  moduleId: null as number | null,
  source: null as string | null,
  result: null as string | null,
  action: null as string | null,
  keyword: '',
  range: lastHours(24 * 7) as [number, number] | null
});
const { moduleOptions, moduleName, loadModules, cluster, clusterOptions } = useForecastModules({
  plainNames: true,
  get: () => search.moduleId,
  set: id => (search.moduleId = id)
});

/** who changed the replicas */
const originOptions = computed(() =>
  ['operator', 'hpa'].map(value => ({ label: t(`page.forecast.executions.origin_${value}`), value }))
);
const resultOptions = computed(() =>
  ['applied', 'held', 'conflict', 'error'].map(value => ({
    label:
      value === 'applied' ? t('page.forecast.executions.changed') : t(`page.forecast.recommendations.result_${value}`),
    value
  }))
);
const actionOptions = computed(() =>
  ['ScaleUp', 'ScaleDown'].map(value => ({ label: t(`page.forecast.executions.action_${value}`), value }))
);

// the list below reads the sort parameters, and a change of the sort searches it again
let searchList: () => void = () => {};
const { handleSorterChange, sortParams } = useTableSort(() => searchList());
const list = usePagedList<Api.Forecast.Execution>(async (page, pageSize) => {
  const { data } = await fetchGetExecutions({
    changes_only: true,
    module_id: search.moduleId ?? undefined,
    cluster: cluster.value ?? undefined,
    source: search.source ?? undefined,
    result: search.result ?? undefined,
    action: search.action ?? undefined,
    keyword: search.keyword.trim() || undefined,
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

/** deleting records is a button of its own: a role that only reads the page has neither it nor the row selection */
const canDelete = useAuth().hasAuth('forecast-actions:executions:delete');
const checkedRowKeys = ref<number[]>([]);
const batchActions = computed(() => [{ key: 'delete', label: t('common.delete'), danger: true }]);

async function runBatch() {
  const { data, error } = await fetchBatchDeleteRecords({ kind: 'executions', ids: checkedRowKeys.value });
  if (error || !data) return;
  window.$message?.success(t('common.batchDone', { done: data.done }));
  checkedRowKeys.value = [];
  await list.reload();
}

function resetSearch() {
  cluster.value = null;
  Object.assign(search, {
    moduleId: null,
    source: null,
    result: null,
    action: null,
    keyword: '',
    range: lastHours(24 * 7)
  });
}

function executionReason(row: Api.Forecast.Execution) {
  const reason = reasonText(row.reason);
  if (row.result === 'held' && (!row.reason || /^decision from [^;]+$/.test(row.reason)))
    return t('page.forecast.executions.reasonMissing');
  if (reason) return reason;
  if (row.result === 'conflict') return t('page.forecast.executions.controllerConflict');
  if (row.result === 'held' || row.result === 'error') return t('page.forecast.executions.reasonMissing');
  return '—';
}
const resultType = (result: string) =>
  result === 'applied'
    ? 'success'
    : result === 'error' || result === 'conflict'
      ? 'error'
      : result === 'held'
        ? 'warning'
        : 'default';

const fromHPA = (row: Api.Forecast.Execution) => row.source === 'hpa';
const originTag = (row: Api.Forecast.Execution) =>
  h(NTag, { size: 'small', bordered: false, type: fromHPA(row) ? 'warning' : 'info' }, () =>
    t(`page.forecast.executions.origin_${fromHPA(row) ? 'hpa' : 'operator'}`)
  );
const hpaBounds = (row: Api.Forecast.Execution) => (row.hpa_max ? `${row.hpa_min} ~ ${row.hpa_max}` : '-');

/** the autoscaler record whose figures are open */
const hpaOf = ref<Api.Forecast.Execution | null>(null);
const hpaFigures = computed(() => {
  const row = hpaOf.value;
  if (!row) return [];
  const say = (key: string) => t(`page.forecast.executions.${key}`);
  return [
    { label: say('hpaName'), value: `${row.namespace}/${row.hpa_name}` },
    { label: t('page.forecast.recommendations.target'), value: `${row.target_kind}/${row.target_name}` },
    { label: say('hpaChange'), value: `${row.current} → ${row.desired} · ${scalingActionText(row.action)}` },
    { label: say('hpaReplicas'), value: row.hpa_replicas || '-' },
    { label: say('hpaBounds'), value: hpaBounds(row) },
    { label: say('hpaMetrics'), value: row.hpa_metrics || '-' },
    { label: say('hpaCondition'), value: reasonText(row.reason) || '-' },
    { label: say('hpaActedAt'), value: formatDateTime(row.created_at) },
    { label: say('reportedAt'), value: formatDateTime(row.reported_at) },
    { label: say('recordId'), value: row.record_id || '-' }
  ];
});

const columnMap: Record<string, any> = {
  __selection__: { type: 'selection', width: 42, minWidth: 42 },
  created_at: {
    title: t('common.createTime'),
    key: 'created_at',
    width: 170,
    sorter: true,
    render: (row: Api.Forecast.Execution) => formatDateTime(row.created_at)
  },
  module: {
    title: t('page.forecast.modules.name'),
    key: 'module',
    width: 150,
    resizable: true,
    render: (row: Api.Forecast.Execution) => moduleName(row.module_id)
  },
  source: {
    title: () => helpTitle(t('page.forecast.executions.origin'), t('page.forecast.executions.originHelp')),
    key: 'source',
    width: 110,
    align: 'center',
    render: originTag
  },
  target: {
    title: t('page.forecast.recommendations.target'),
    key: 'target',
    width: 230,
    resizable: true,
    render: (row: Api.Forecast.Execution) => copyCell(`${row.namespace}/${row.target_kind}/${row.target_name}`)
  },
  current: {
    title: t('page.forecast.recommendations.current'),
    key: 'current',
    width: 90,
    align: 'center',
    sorter: true
  },
  ready: {
    title: t('page.forecast.recommendations.ready'),
    key: 'ready',
    width: 90,
    align: 'center',
    // an autoscaler reports no ready count
    render: (row: Api.Forecast.Execution) => (fromHPA(row) ? '-' : row.ready)
  },
  desired: {
    title: t('page.forecast.recommendations.desired'),
    key: 'desired',
    width: 90,
    align: 'center',
    sorter: true
  },
  action: {
    title: t('page.forecast.recommendations.action'),
    key: 'action',
    width: 128,
    align: 'center',
    resizable: true,
    render(row: Api.Forecast.Execution) {
      const change = ['ScaleUp', 'ScaleDown'].includes(row.action) ? scalingActionText(row.action) : '';
      const result = t(`page.forecast.recommendations.result_${row.result}`, row.result);
      const label =
        row.result === 'applied' && row.reason?.includes('Pod spec written (') && !change
          ? t('page.forecast.snapshots.podWritten')
          : change && row.result === 'applied'
            ? change
            : [change, result].filter(Boolean).join(' · ');
      const tag = h(
        NTag,
        { size: 'small', bordered: false, type: resultType(row.result), title: executionReason(row) },
        () => label
      );
      return tag;
    }
  },
  decision_version: {
    title: t('page.forecast.executions.decisionVersion'),
    key: 'decision_version',
    width: 120,
    align: 'center',
    sorter: true,
    render: (row: Api.Forecast.Execution) => versionText(row.decision_label, row.decision_version)
  },
  hpa_name: {
    title: t('page.forecast.executions.hpaName'),
    key: 'hpa_name',
    width: 180,
    resizable: true,
    render: (row: Api.Forecast.Execution) => (row.hpa_name ? copyCell(row.hpa_name) : '-')
  },
  hpa_replicas: {
    title: t('page.forecast.executions.hpaReplicas'),
    key: 'hpa_replicas',
    width: 130,
    align: 'center',
    render: (row: Api.Forecast.Execution) => (fromHPA(row) ? row.hpa_replicas || '-' : '-')
  },
  hpa_bounds: {
    title: t('page.forecast.executions.hpaBounds'),
    key: 'hpa_bounds',
    width: 110,
    align: 'center',
    render: (row: Api.Forecast.Execution) => (fromHPA(row) ? hpaBounds(row) : '-')
  },
  hpa_metrics: {
    title: t('page.forecast.executions.hpaMetrics'),
    key: 'hpa_metrics',
    minWidth: 240,
    ellipsis: { tooltip: true },
    render: (row: Api.Forecast.Execution) => row.hpa_metrics || '-'
  },
  record_id: {
    title: t('page.forecast.executions.recordId'),
    key: 'record_id',
    width: 190,
    render: (row: Api.Forecast.Execution) => copyCell(row.record_id, true)
  },
  degrade_state: {
    title: t('page.forecast.executions.state'),
    key: 'degrade_state',
    width: 110,
    align: 'center',
    render: (row: Api.Forecast.Execution) => {
      const state = row.degrade_state;
      if (!state) return '-';
      return h(NTag, { size: 'small', bordered: false, type: state === 'normal' ? 'default' : 'warning' }, () =>
        t(`page.forecast.executions.state_${state}`, state)
      );
    }
  },
  decision_mode: {
    title: t('page.forecast.modules.decision'),
    key: 'decision_mode',
    width: 130,
    align: 'center',
    render: (row: Api.Forecast.Execution) => decisionLabel(row.decision_mode, t)
  },
  decision_source: {
    title: t('page.forecast.executions.source'),
    key: 'decision_source',
    width: 110,
    align: 'center',
    render: (row: Api.Forecast.Execution) => {
      const source = row.decision_source;
      return source ? t(`page.forecast.executions.source_${source}`, source) : '-';
    }
  },
  reported_at: {
    title: t('page.forecast.executions.reportedAt'),
    key: 'reported_at',
    width: 170,
    render: (row: Api.Forecast.Execution) => formatDateTime(row.reported_at)
  },
  reason: {
    title: t('page.forecast.evaluation.reason'),
    key: 'reason',
    width: 340,
    resizable: true,
    render: (row: Api.Forecast.Execution) => h('div', { class: 'break-words leading-18px' }, executionReason(row))
  },
  operate: {
    title: t('common.operate'),
    key: 'operate',
    width: Math.max(
      operateWidth([t('page.forecast.recommendations.explain')]),
      operateWidth([t('page.forecast.executions.hpaDetail')])
    ),
    fixed: 'right',
    align: 'center',
    render: (row: Api.Forecast.Execution) => {
      if (fromHPA(row)) {
        return h(NButton, { size: 'tiny', type: 'primary', secondary: true, onClick: () => (hpaOf.value = row) }, () =>
          t('page.forecast.executions.hpaDetail')
        );
      }
      return row.decision_version
        ? h(NButton, { size: 'tiny', type: 'primary', secondary: true, onClick: () => openSnapshot(row) }, () =>
            t('page.forecast.recommendations.explain')
          )
        : '-';
    }
  }
};
if (!canDelete) delete columnMap.__selection__;
const cfg = useTableColumnConfig({
  pageCode: 'forecast_execution',
  columnMap,
  defaultKeys: [
    '__selection__',
    'created_at',
    'module',
    'source',
    'current',
    'desired',
    'action',
    'reason',
    'target',
    'decision_mode',
    'operate'
  ].filter(key => canDelete || key !== '__selection__')
});

/** The snapshot an execution acted on, opened over this page: no other page is opened. */
const snapshotOf = ref<{ moduleId: number; version: number; report: Api.Forecast.Execution } | null>(null);
const showOutcomes = ref(false);
function openSnapshot(row: Api.Forecast.Execution) {
  snapshotOf.value = { moduleId: row.module_id, version: row.decision_version, report: row };
}

watch(cluster, () => list.search());

onMounted(async () => {
  cfg.initColumnConfig();
  const modules = await loadModules();
  // the home page opens the records of one module: ?module=<id>
  const asked = Number(route.query.module);
  if (asked && modules.some(item => item.id === asked)) search.moduleId = asked;
  list.search();
});
</script>

<template>
  <div class="h-full flex-col overflow-hidden gap-12px">
    <ListSearchCard :model="search" :action-span="4" @search="list.search" @reset="resetSearch">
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
        :label="t('page.forecast.executions.origin')"
      >
        <NSelect
          v-model:value="search.source"
          clearable
          :options="originOptions"
          :placeholder="t('common.selectField', { field: t('page.forecast.executions.origin') })"
        />
      </NFormItemGi>
      <NFormItemGi
        class="list-search-select-field list-search-short-field"
        :span="3"
        :label="t('page.forecast.recommendations.result')"
      >
        <NSelect
          v-model:value="search.result"
          clearable
          :options="resultOptions"
          :placeholder="t('common.selectField', { field: t('page.forecast.recommendations.result') })"
        />
      </NFormItemGi>
      <NFormItemGi
        class="list-search-select-field list-search-short-field"
        :span="3"
        :label="t('page.forecast.recommendations.action')"
      >
        <NSelect
          v-model:value="search.action"
          clearable
          :options="actionOptions"
          :placeholder="t('common.selectField', { field: t('page.forecast.recommendations.action') })"
        />
      </NFormItemGi>
      <NFormItemGi class="list-search-short-field" :span="4" :label="t('common.keyword')">
        <NInput
          v-model:value="search.keyword"
          clearable
          :placeholder="t('page.forecast.executions.keywordPlaceholder')"
        />
      </NFormItemGi>
      <NFormItemGi :span="9" :label="t('common.timeRange')">
        <TimeRangeField v-model="search.range" />
      </NFormItemGi>
    </ListSearchCard>
    <ListTablePanel
      v-model:checked-row-keys="checkedRowKeys"
      :title="t('page.forecast.recommendations.executions')"
      :help="t('page.forecast.recommendations.executionsHelp')"
      :cfg="cfg"
      :loading="list.loading.value"
      :data="list.rows.value"
      :pagination="list.pagination"
      :empty-hint="t('page.forecast.executions.empty')"
      @refresh="list.reload"
      @sorter="handleSorterChange"
    >
      <template #suffix>
        <NButton size="small" secondary type="primary" @click="showOutcomes = true">
          {{ t('page.forecast.explain.aheadHistory') }}
        </NButton>
        <BatchActions v-if="canDelete" :count="checkedRowKeys.length" :actions="batchActions" @run="runBatch" />
      </template>
    </ListTablePanel>
    <NModal
      :show="hpaOf !== null"
      preset="card"
      :title="t('page.forecast.executions.hpaDetailTitle')"
      class="edit-modal-wide"
      @update:show="value => !value && (hpaOf = null)"
    >
      <NDescriptions bordered size="small" label-placement="left" :column="1">
        <NDescriptionsItem v-for="figure in hpaFigures" :key="figure.label" :label="figure.label">
          {{ figure.value }}
        </NDescriptionsItem>
      </NDescriptions>
    </NModal>
    <ScaleOutcomeModal v-model:show="showOutcomes" :module-id="search.moduleId" :module-name="moduleName" />
    <SnapshotHistoryModal
      :show="snapshotOf !== null"
      :module-id="snapshotOf?.moduleId ?? null"
      :module-name="snapshotOf ? moduleName(snapshotOf.moduleId) : ''"
      :focus-version="snapshotOf?.version ?? null"
      :report="snapshotOf?.report"
      @update:show="value => !value && (snapshotOf = null)"
    />
  </div>
</template>
