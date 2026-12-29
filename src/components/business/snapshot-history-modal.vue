<script setup lang="ts">
import SpecVersion from '@/components/business/spec-version.vue';
import { computed, h, ref, watch } from 'vue';
import { NButton, NDataTable, NDescriptions, NDescriptionsItem, NModal, NTag } from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import RecommendationExplain from '@/components/business/recommendation-explain.vue';
import { usePagedList } from '@/hooks/business/use-paged-list';
import { fetchGetSnapshot, fetchGetSnapshots, fetchGetExecutions, fetchGetAdmissions } from '@/service/api';
import { formatDateTime } from '@/utils/date';
import { formatCpuMilli, formatMemoryBytes, formatResource, roundedResource, workedOut } from '@/utils/format';
import { snapshotReasonText } from '@/utils/snapshot-text';
import { operateWidth } from '@/utils/operate-width';
import { operateProps } from '@/utils/operate-button';
import { reasonText, scalingActionText } from '@/utils/reason';
import { versionText } from '@/utils/version-label';
import { joinClauses } from '@/utils/punctuation';

defineOptions({ name: 'SnapshotHistoryModal' });

/**
 * The history of one module's recommendations, opened from the resource recommendation page: the versions it kept, and for one
 * version, in separate parts, which module and version it is, what it recommended, why the version exists, and the configuration
 * and calculation it was made with. There is no page of snapshots of its own.
 */
const props = defineProps<{
  show: boolean;
  moduleId: number | null;
  moduleName: string;
  /** open on the snapshot that covers this recommendation version (an execution names the version it acted on) */
  focusVersion?: number | null;
  report?: Api.Forecast.Execution;
}>();
const emit = defineEmits<{ 'update:show': [value: boolean] }>();
const { t } = useI18n();

const detail = ref<Api.Forecast.Snapshot | null>(null);
const list = usePagedList<Api.Forecast.Snapshot>(async (page, pageSize) => {
  if (!props.moduleId) return null;
  const { data } = await fetchGetSnapshots({ module_id: props.moduleId, page, page_size: pageSize });
  return data;
});
list.pagination.pageSize = 8;
list.pagination.showSizePicker = false;

watch(
  () => props.show,
  async open => {
    detail.value = null;
    if (!open) return;
    list.search();
    if (props.focusVersion && props.moduleId) {
      // a version that repeats an unchanged recommendation belongs to the snapshot before it
      const { data } = await fetchGetSnapshots({
        module_id: props.moduleId,
        covers_version: props.focusVersion,
        page: 1,
        page_size: 1
      });
      const found = data?.list?.[0];
      if (found) await openDetail(found);
    }
  }
);

/** the module and the version of one of its recommendations */
const snapshotName = (row: Api.Forecast.Snapshot) =>
  t('page.forecast.snapshots.name', { module: props.moduleName, version: versionText(row.version_label, row.version) });

/** from which version on a snapshot stands, and the one that took its place */
function spanText(row: Api.Forecast.Snapshot) {
  const from = versionText(row.version_label, row.version);
  return row.span_end
    ? t('page.forecast.snapshots.span', { from, to: versionText(row.next_label, row.span_end) })
    : t('page.forecast.snapshots.spanOpen', { from });
}

const stateType = (state: Api.Forecast.SnapshotState) =>
  ({ applied: 'success', failed: 'error', pending: 'info', expired: 'default', advisory: 'warning' })[state] as
    | 'success'
    | 'error'
    | 'info'
    | 'default'
    | 'warning';

function whyText(reason: string) {
  const { key, params } = snapshotReasonText(reason);
  return t(`page.forecast.snapshots.${key}`, params);
}

/** what the state rests on, in words: the figures the operator and the admission reported for the span */
function outcomeText(item: Api.Forecast.Snapshot) {
  const o = item.outcome;
  const parts: string[] = [];
  if (o.Applied) parts.push(t('page.forecast.snapshots.outcomeApplied', { applied: o.Applied }));
  if (o.Observed) parts.push(t('page.forecast.snapshots.outcomeObserved', { observed: o.Observed }));
  if (o.Admitted) parts.push(t('page.forecast.snapshots.outcomeAdmitted', { admitted: o.Admitted }));
  if (item.state === 'failed')
    parts.push(t('page.forecast.snapshots.outcomeFailed', { error: o.Error, conflict: o.Conflict }));
  if (o.Held && item.state === 'pending') parts.push(t('page.forecast.snapshots.outcomeHeld', { held: o.Held }));
  if (!parts.length)
    parts.push(t(`page.forecast.snapshots.outcome${item.state[0].toUpperCase()}${item.state.slice(1)}`));
  return joinClauses(parts);
}

const valueOrOriginal = (set: boolean, text: string) => (set ? text : t('page.forecast.recommendations.keepOriginal'));
/** a figure the platform worked out is rounded for reading; one that was set is shown as set */
const readable = (field: 'cpu' | 'memory', value: number, source: string) =>
  workedOut(source) ? roundedResource(field, value) : formatResource(field, value);

const resultText = (row: Api.Forecast.Snapshot) =>
  [
    `${t('page.forecast.modules.replicas')} ${valueOrOriginal(row.replicas_set, String(row.replicas))}`,
    `CPU ${valueOrOriginal(row.cpu_set, readable('cpu', row.cpu_milli, row.cpu_source))}`,
    `${t('page.forecast.recommendations.memory')} ${valueOrOriginal(row.memory_set, readable('memory', row.memory_bytes, row.memory_source))}`
  ].join(' · ');

async function openDetail(row: Api.Forecast.Snapshot) {
  const { data } = await fetchGetSnapshot(row.id, false);
  detail.value = data ?? null;
}

const columns = computed<DataTableColumns<Api.Forecast.Snapshot>>(() => [
  {
    title: t('page.forecast.snapshots.snapshot'),
    key: 'version',
    width: 240,
    render: row =>
      h('span', [
        snapshotName(row),
        row.current
          ? h(NTag, { size: 'small', bordered: false, type: 'info', class: 'ml-6px' }, () =>
              t('page.forecast.snapshots.current')
            )
          : null
      ])
  },
  { title: t('common.createTime'), key: 'created_at', width: 160, render: row => formatDateTime(row.created_at) },
  {
    title: t('page.forecast.snapshots.state'),
    key: 'state',
    width: 90,
    align: 'center',
    render: row =>
      h(NTag, { size: 'small', bordered: false, type: stateType(row.state), title: outcomeText(row) }, () =>
        t(`page.forecast.snapshots.state_${row.state}`)
      )
  },
  {
    title: t('page.forecast.snapshots.why'),
    key: 'snapshot_reason',
    minWidth: 200,
    ellipsis: { tooltip: true },
    render: row => whyText(row.snapshot_reason)
  },
  {
    title: t('common.operate'),
    key: 'operate',
    width: operateWidth([t('page.forecast.recommendations.explain')]),
    align: 'center',
    render: row =>
      h(NButton, { size: 'tiny', ...operateProps('detail'), onClick: () => openDetail(row) }, () =>
        t('page.forecast.recommendations.explain')
      )
  }
]);

type RecordRow = Api.Forecast.Execution | Api.Forecast.Admission;
const snapshotKey = (row: Api.Forecast.Snapshot) => row.id;
const recordKind = ref<'execution' | 'admission' | null>(null);
const records = usePagedList<RecordRow>(async (page, pageSize) => {
  const d = detail.value;
  if (!d || !recordKind.value) return null;
  const params = {
    module_id: d.module_id,
    version_from: d.version,
    version_until: d.span_end || undefined,
    page,
    page_size: pageSize
  };
  if (recordKind.value === 'execution') return (await fetchGetExecutions({ ...params, changes_only: true })).data;
  return (await fetchGetAdmissions(params)).data;
});
records.pagination.pageSize = 8;
records.pagination.showSizePicker = false;
function showRecords(kind: 'execution' | 'admission') {
  recordKind.value = kind;
  records.rows.value = [];
  records.search();
}
watch(
  () => props.show,
  () => {
    recordKind.value = null;
  }
);
const recordColumns = computed<DataTableColumns<RecordRow>>(() => [
  { key: 'created_at', title: t('common.createTime'), width: 162, render: r => formatDateTime(r.created_at) },
  {
    key: 'version',
    title: t('page.forecast.recommendations.version'),
    width: 136,
    render: r =>
      'decision_version' in r
        ? versionText(r.decision_label, r.decision_version)
        : versionText(r.version_label, r.version)
  },
  {
    key: 'change',
    title: t('page.forecast.admissions.result'),
    width: 235,
    render: r => {
      if ('action' in r) {
        const action =
          r.current === r.desired
            ? r.reason?.includes('Pod spec written (')
              ? t('page.forecast.snapshots.podWritten')
              : t('page.forecast.recommendations.result_' + r.result, r.result)
            : scalingActionText(r.action);
        return action + ' · ' + r.current + ' → ' + r.desired;
      }
      const cpu = (n: number) => (n ? formatCpuMilli(n) : '—');
      const mem = (n: number) => (n ? formatMemoryBytes(n) : '—');
      return h('div', [
        h('b', t('page.forecast.admissions.' + (r.applied ? 'applied' : 'refused')) + ' · ' + r.container),
        h(
          'div',
          'Requests · ' +
            cpu(r.original_cpu_milli) +
            ' / ' +
            mem(r.original_memory_bytes) +
            ' → ' +
            cpu(r.cpu_milli) +
            ' / ' +
            mem(r.memory_bytes)
        ),
        h('div', 'Limits · ' + cpu(r.limit_cpu_milli) + ' / ' + mem(r.limit_memory_bytes))
      ]);
    }
  },
  { key: 'reason', title: t('page.forecast.admissions.reason'), render: r => reasonText(r.reason) || '—' }
]);
</script>

<template>
  <NModal
    :show="show"
    preset="card"
    :title="detail ? snapshotName(detail) : `${moduleName} · ${t('page.forecast.snapshots.history')}`"
    class="w-900px max-w-95vw"
    @update:show="value => emit('update:show', value)"
  >
    <div v-if="detail" class="max-h-70vh flex flex-col gap-14px overflow-y-auto pr-8px">
      <NButton size="small" class="self-start" @click="detail = null">
        {{ t('page.forecast.snapshots.backToHistory') }}
      </NButton>

      <section
        v-if="
          report &&
          report.decision_version >= detail.version &&
          (!detail.span_end || report.decision_version < detail.span_end)
        "
        class="rounded-6px bg-primary/5 p-10px"
      >
        <b>
          {{ t('page.forecast.snapshots.reportReason') }} ·
          {{ t('page.forecast.recommendations.result_' + report.result, report.result) }} · {{ report.current }} →
          {{ report.desired }}
        </b>
        <div>
          {{
            report.result === 'held' && (!report.reason || /^decision from [^;]+$/.test(report.reason))
              ? t('page.forecast.executions.reasonMissing')
              : reasonText(report.reason)
          }}
        </div>
      </section>
      <section>
        <div class="mb-6px font-medium">{{ t('page.forecast.snapshots.partVersion') }}</div>
        <NDescriptions :column="2" size="small" label-placement="left" bordered>
          <NDescriptionsItem :label="t('page.forecast.modules.name')">{{ moduleName }}</NDescriptionsItem>
          <NDescriptionsItem :label="t('page.forecast.recommendations.version')">
            {{ versionText(detail.version_label, detail.version) }}
            <NTag v-if="detail.current" size="small" :bordered="false" type="info" class="ml-6px">
              {{ t('page.forecast.snapshots.current') }}
            </NTag>
          </NDescriptionsItem>
          <NDescriptionsItem :label="t('common.createTime')">{{ formatDateTime(detail.created_at) }}</NDescriptionsItem>
          <NDescriptionsItem :label="t('page.forecast.recommendations.validUntil')">
            {{ formatDateTime(detail.valid_until) }}
          </NDescriptionsItem>
          <NDescriptionsItem :label="t('page.forecast.snapshots.state')" :span="2">
            <NTag size="small" :bordered="false" :type="stateType(detail.state)">
              {{ t(`page.forecast.snapshots.state_${detail.state}`) }}
            </NTag>
            <span class="ml-8px">{{ outcomeText(detail) }}</span>
          </NDescriptionsItem>
        </NDescriptions>
      </section>

      <section>
        <div class="mb-6px font-medium">{{ t('page.forecast.snapshots.partResult') }}</div>
        <NDescriptions :column="2" size="small" label-placement="left" bordered>
          <NDescriptionsItem :label="t('page.forecast.snapshots.recommendation')" :span="2">
            {{ resultText(detail) }}
          </NDescriptionsItem>
          <NDescriptionsItem :label="t('page.forecast.recommendations.algorithm')">
            {{ detail.algorithm ? `${detail.algorithm} (${detail.score.toFixed(2)})` : '-' }}
          </NDescriptionsItem>
          <NDescriptionsItem :label="t('page.forecast.recommendations.specVersion')">
            <SpecVersion :version="detail.resource_version" :held="detail.resource_held" />
          </NDescriptionsItem>
        </NDescriptions>
      </section>

      <section>
        <div class="mb-6px font-medium">{{ t('page.forecast.snapshots.partWhy') }}</div>
        <div class="text-13px leading-22px">{{ whyText(detail.snapshot_reason) }}</div>
        <div class="text-13px leading-22px opacity-70">{{ spanText(detail) }}</div>
        <div class="mt-8px flex gap-8px">
          <NButton size="small" @click="showRecords('execution')">
            {{ t('page.forecast.snapshots.executions') }}
          </NButton>
          <NButton size="small" @click="showRecords('admission')">
            {{ t('page.forecast.snapshots.admissionRecords') }}
          </NButton>
        </div>
      </section>

      <section>
        <div class="mb-6px font-medium">{{ t('page.forecast.snapshots.partConfig') }}</div>
        <RecommendationExplain
          :version="detail.version"
          :version-label="detail.version_label"
          :detail="detail.detail"
        />
      </section>
    </div>
    <NDataTable
      v-else
      remote
      size="small"
      :loading="list.loading.value"
      :columns="columns"
      :data="list.rows.value"
      :pagination="list.pagination"
      :row-key="snapshotKey"
      :scroll-x="720"
    />
  </NModal>
  <NModal
    :show="Boolean(recordKind && detail && show)"
    preset="card"
    class="w-980px max-w-95vw"
    :title="t('page.forecast.snapshots.' + (recordKind === 'execution' ? 'executions' : 'admissionRecords'))"
    @update:show="v => !v && (recordKind = null)"
  >
    <NDataTable
      remote
      size="small"
      :pagination="records.pagination"
      :data="records.rows.value"
      :columns="recordColumns"
      :loading="records.loading.value"
      :max-height="440"
      :row-key="(r: RecordRow) => r.id"
    />
  </NModal>
</template>
