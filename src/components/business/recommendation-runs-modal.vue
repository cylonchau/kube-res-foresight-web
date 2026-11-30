<script setup lang="ts">
import { computed, h, ref, watch } from 'vue';
import { NDataTable, NModal, NSelect, NTag } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import { usePagedList } from '@/hooks/business/use-paged-list';
import { fetchGetRecommendationRuns } from '@/service/api';
import { formatDateTime } from '@/utils/date';
import { formatDecimal } from '@/utils/format';
import { reasonText } from '@/utils/reason';

defineOptions({ name: 'RecommendationRunsModal' });

/** The cycles of the background calculation of one module, newest first: when, at which basis and window, how it went and why not. */
const props = defineProps<{ module: Api.RecommendationMode.Module | null }>();
const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();

const STATUSES: Api.RecommendationMode.RunStatus[] = ['computed', 'uncertain', 'failed'];
const statusType = { computed: 'success', uncertain: 'warning', failed: 'error' } as const;
const status = ref<Api.RecommendationMode.RunStatus | null>(null);
const counts = ref<Api.RecommendationMode.RunPage['counts'] | null>(null);
const statusOptions = computed(() =>
  STATUSES.map(value => ({
    label: `${t(`page.recommendationMode.state_${value}`)}${counts.value ? ` (${counts.value[value]})` : ''}`,
    value
  }))
);

const list = usePagedList<Api.RecommendationMode.Run>(async (page, pageSize) => {
  if (!props.module) return null;
  const { data } = await fetchGetRecommendationRuns({
    module_id: props.module.module_id,
    status: status.value ?? undefined,
    page,
    page_size: pageSize
  });
  counts.value = data?.counts || null;
  return data;
});

const columns = computed(() => [
  {
    title: t('page.recommendationMode.startedAt'),
    key: 'started_at',
    width: 170,
    render: (row: Api.RecommendationMode.Run) => formatDateTime(row.started_at)
  },
  {
    title: t('page.recommendationMode.state'),
    key: 'status',
    width: 90,
    render: (row: Api.RecommendationMode.Run) =>
      h(NTag, { size: 'small', bordered: false, type: statusType[row.status] }, () =>
        t(`page.recommendationMode.state_${row.status}`)
      )
  },
  { title: t('page.recommendationMode.caliber'), key: 'caliber', width: 80 },
  { title: t('page.recommendationMode.window'), key: 'period', width: 80 },
  {
    title: t('page.recommendationMode.duration'),
    key: 'duration_ms',
    width: 80,
    render: (row: Api.RecommendationMode.Run) => `${formatDecimal(row.duration_ms / 1000, 1)} s`
  },
  {
    title: t('page.recommendationMode.message'),
    key: 'message',
    minWidth: 260,
    ellipsis: { tooltip: true },
    render: (row: Api.RecommendationMode.Run) => (row.message ? reasonText(row.message) : '-')
  }
]);

watch(
  () => props.module?.module_id,
  id => {
    status.value = null;
    counts.value = null;
    if (id) list.search();
  }
);
</script>

<template>
  <NModal
    :show="Boolean(module)"
    preset="card"
    :title="t('page.recommendationMode.runsTitle', { name: module?.name ?? '' })"
    class="w-960px max-w-95vw"
    @update:show="value => !value && emit('close')"
  >
    <div class="flex flex-col gap-10px">
      <span class="w-220px">
        <NSelect
          v-model:value="status"
          clearable
          :options="statusOptions"
          :placeholder="t('common.selectField', { field: t('page.recommendationMode.state') })"
          @update:value="list.search"
        />
      </span>
      <NDataTable
        remote
        size="small"
        max-height="52vh"
        :scroll-x="780"
        :columns="columns"
        :data="list.rows.value"
        :loading="list.loading.value"
        :pagination="list.pagination.itemCount > 0 ? list.pagination : false"
        :row-key="(row: Api.RecommendationMode.Run) => row.id"
      >
        <template #empty>{{ t('page.recommendationMode.runsEmpty') }}</template>
      </NDataTable>
    </div>
  </NModal>
</template>
