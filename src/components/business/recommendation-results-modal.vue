<script setup lang="ts">
import { computed, h } from 'vue';
import { NDataTable, NModal, NTag } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import { formatDateTime } from '@/utils/date';
import { formatBytes, formatMilli } from '@/utils/format';
import { reasonText } from '@/utils/reason';
import { CLASS_TAG_TYPE } from '@/utils/resource-class';

defineOptions({ name: 'RecommendationResultsModal' });

/** What the newest cycle of the fixed formula gave for one module, at each basis: the Requests and Limits of a Pod, the replicas and the resource class, the chosen basis marked. */
const props = defineProps<{ module: Api.RecommendationMode.Module | null }>();
const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();

type Row = Api.RecommendationMode.Result;
const rows = computed<Row[]>(() => props.module?.results || []);

/** "current → recommended / limit" */
function compared(set: boolean, now: number, next: number, limit: number, text: (value: number) => string) {
  if (!set) return '-';
  const line = `${now > 0 ? text(now) : t('page.recommendationMode.unset')} → ${text(next)}`;
  return limit > 0 ? `${line} / ${text(limit)}` : line;
}
const columns = computed(() => [
  {
    title: t('page.recommendationMode.caliber'),
    key: 'caliber',
    width: 130,
    render: (row: Row) =>
      h('span', { class: 'inline-flex items-center gap-4px' }, [
        h('b', row.caliber),
        row.adopted
          ? h(NTag, { size: 'small', bordered: false, type: 'info' }, () => t('page.recommendationMode.adopted'))
          : null
      ])
  },
  {
    title: t('page.recommendationMode.cpuRequestsLimits'),
    key: 'cpu',
    width: 220,
    render: (row: Row) =>
      compared(row.cpu_set, row.cpu_current_milli, row.cpu_milli, row.cpu_limit_milli, value => formatMilli(value))
  },
  {
    title: t('page.recommendationMode.memoryRequestsLimits'),
    key: 'memory',
    width: 250,
    render: (row: Row) =>
      compared(row.memory_set, row.memory_current_bytes, row.memory_bytes, row.memory_limit_bytes, value =>
        formatBytes(value, 2)
      )
  },
  {
    title: t('page.recommendationMode.replicas'),
    key: 'replicas',
    width: 110,
    render: (row: Row) => (row.replicas_set ? `${row.current_replicas || '-'} → ${row.replicas}` : '-')
  },
  {
    title: t('page.forecast.modules.resourceClass'),
    key: 'resource_class',
    width: 130,
    render: (row: Row) =>
      h(
        NTag,
        { size: 'small', bordered: false, type: row.resource_class ? CLASS_TAG_TYPE[row.resource_class] : 'default' },
        () => t(`page.resourceClass.${row.resource_class || 'unknown'}`)
      )
  },
  {
    title: t('page.recommendationMode.verdictCertain'),
    key: 'certain',
    minWidth: 160,
    ellipsis: { tooltip: true },
    render: (row: Row) =>
      row.certain
        ? t('page.recommendationMode.certain')
        : `${t('page.recommendationMode.uncertain')}${row.caution ? ` · ${reasonText(row.caution)}` : ''}`
  }
]);
</script>

<template>
  <NModal
    :show="Boolean(module)"
    preset="card"
    :title="t('page.recommendationMode.resultsTitle', { name: module?.name ?? '' })"
    class="w-1080px max-w-95vw"
    @update:show="value => !value && emit('close')"
  >
    <div class="flex flex-col gap-10px">
      <span v-if="rows.length" class="text-12px opacity-70">
        {{
          t('page.recommendationMode.resultsAt', {
            at: formatDateTime(rows[0].computed_at),
            window: rows[0].period
          })
        }}
      </span>
      <NDataTable size="small" :columns="columns" :data="rows" :scroll-x="1000" :row-key="(row: Row) => row.caliber" />
    </div>
  </NModal>
</template>
