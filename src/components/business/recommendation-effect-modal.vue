<script setup lang="ts">
import { computed, h } from 'vue';
import { NAlert, NDataTable, NDescriptions, NDescriptionsItem, NModal, NTag } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import { formatDateTime } from '@/utils/date';
import { formatBytes, formatMilli, formatPercent, roundedBytes, roundedMilli } from '@/utils/format';
import { reasonText } from '@/utils/reason';

defineOptions({ name: 'RecommendationEffectModal' });

/**
 * The whole effect report of one module of the recommendation mode: the newest recommended configuration against what runs, what every
 * basis gave in the newest cycle, how every basis did against the use that came, and how the cycles of the period went.
 */
const props = defineProps<{ row: Api.RecommendationMode.Effect | null }>();
const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();

type Result = Api.RecommendationMode.Result;
type Score = Api.RecommendationMode.Score;

const unset = () => t('page.recommendationMode.unset');
const latest = computed(() => props.row?.latest ?? null);

/** the configuration of the chosen basis, one line a resource: what runs, what is recommended, the recommended limit */
const configRows = computed(() => {
  const got = latest.value;
  if (!got) return [];
  return [
    {
      key: 'cpu',
      name: t('page.recommendationMode.cpuRequests'),
      now: got.cpu_current_milli > 0 ? formatMilli(got.cpu_current_milli) : unset(),
      next: got.cpu_set ? roundedMilli(got.cpu_milli) : '-',
      limit: got.cpu_set && got.cpu_limit_milli > 0 ? roundedMilli(got.cpu_limit_milli) : '-'
    },
    {
      key: 'memory',
      name: t('page.recommendationMode.memoryRequests'),
      now: got.memory_current_bytes > 0 ? formatBytes(got.memory_current_bytes, 2) : unset(),
      next: got.memory_set ? roundedBytes(got.memory_bytes) : '-',
      limit: got.memory_set && got.memory_limit_bytes > 0 ? roundedBytes(got.memory_limit_bytes) : '-'
    },
    {
      key: 'replicas',
      name: t('page.recommendationMode.replicas'),
      now: got.current_replicas > 0 ? String(got.current_replicas) : unset(),
      next: got.replicas_set ? String(got.replicas) : '-',
      limit: '-'
    }
  ];
});
const configColumns = computed(() => [
  { title: t('page.recommendationMode.item'), key: 'name', width: 200 },
  { title: t('page.recommendationMode.now'), key: 'now', width: 160 },
  { title: t('page.recommendationMode.recommended'), key: 'next', width: 160 },
  { title: t('page.recommendationMode.recommendedLimit'), key: 'limit', width: 160 }
]);

const chosenTag = (caliber: string) =>
  h('span', { class: 'inline-flex items-center gap-4px' }, [
    h('b', caliber),
    caliber === props.row?.caliber
      ? h(NTag, { size: 'small', bordered: false, type: 'info' }, () => t('page.recommendationMode.chosen'))
      : null
  ]);

const resultColumns = computed(() => [
  {
    title: t('page.recommendationMode.caliber'),
    key: 'caliber',
    width: 130,
    render: (r: Result) => chosenTag(r.caliber)
  },
  {
    title: t('page.recommendationMode.cpuRequests'),
    key: 'cpu',
    width: 140,
    render: (r: Result) => (r.cpu_set ? roundedMilli(r.cpu_milli) : '-')
  },
  {
    title: t('page.recommendationMode.memoryRequests'),
    key: 'memory',
    width: 140,
    render: (r: Result) => (r.memory_set ? roundedBytes(r.memory_bytes) : '-')
  },
  {
    title: t('page.recommendationMode.replicas'),
    key: 'replicas',
    width: 90,
    render: (r: Result) => (r.replicas_set ? String(r.replicas) : '-')
  },
  {
    title: t('page.recommendationMode.verdictCertain'),
    key: 'certain',
    minWidth: 240,
    ellipsis: { tooltip: true },
    render: (r: Result) =>
      r.certain
        ? t('page.recommendationMode.certain')
        : `${t('page.recommendationMode.uncertain')}${r.caution ? ` · ${reasonText(r.caution)}` : ''}`
  }
]);

const share = (checked: number, value: number) => (checked ? formatPercent(value, 0) : '-');
const scoreColumns = computed(() => [
  { title: t('page.recommendationMode.rank'), key: 'rank', width: 70 },
  {
    title: t('page.recommendationMode.caliber'),
    key: 'caliber',
    width: 130,
    render: (s: Score) => chosenTag(s.caliber)
  },
  { title: t('page.recommendationMode.evaluationCount'), key: 'evaluations', width: 100 },
  { title: t('page.recommendationMode.coveredCount'), key: 'covered', width: 100 },
  {
    title: t('page.recommendationMode.coverRate'),
    key: 'cover_rate',
    width: 100,
    render: (s: Score) => formatPercent(s.cover_rate, 0)
  },
  {
    title: t('page.recommendationMode.cpuSpare'),
    key: 'cpu_spare',
    width: 110,
    render: (s: Score) => share(s.cpu_checked, s.cpu_spare)
  },
  {
    title: t('page.recommendationMode.memorySpare'),
    key: 'memory_spare',
    width: 110,
    render: (s: Score) => share(s.memory_checked, s.memory_spare)
  }
]);
</script>

<template>
  <NModal
    :show="Boolean(row)"
    preset="card"
    :title="t('page.recommendationMode.detailTitle', { name: row?.name ?? '' })"
    class="w-1000px max-w-95vw"
    @update:show="value => !value && emit('close')"
  >
    <div v-if="row" class="max-h-70vh flex flex-col gap-14px overflow-auto pr-4px" data-effect-detail>
      <NDescriptions size="small" label-placement="left" bordered :column="2">
        <NDescriptionsItem :label="t('page.forecast.modules.name')">{{ row.name }}</NDescriptionsItem>
        <NDescriptionsItem :label="t('page.forecast.modules.workload')">
          {{ row.namespace }} / {{ row.workload }}
        </NDescriptionsItem>
        <NDescriptionsItem :label="t('page.recommendationMode.chosenCaliber')">{{ row.caliber }}</NDescriptionsItem>
        <NDescriptionsItem :label="t('page.recommendationMode.window')">{{ latest?.period || '-' }}</NDescriptionsItem>
        <NDescriptionsItem :label="t('page.recommendationMode.lastRun')">
          {{ latest ? formatDateTime(latest.computed_at) : t('page.recommendationMode.noCycle') }}
        </NDescriptionsItem>
        <NDescriptionsItem :label="t('page.recommendationMode.dataWindow')">
          {{ latest ? `${formatDateTime(latest.window_from)} ~ ${formatDateTime(latest.window_to)}` : '-' }}
        </NDescriptionsItem>
        <NDescriptionsItem :label="t('page.recommendationMode.cycles')">
          {{
            t('page.recommendationMode.cycleCounts', {
              computed: row.computed,
              uncertain: row.uncertain,
              failed: row.failed
            })
          }}
        </NDescriptionsItem>
        <NDescriptionsItem :label="t('page.recommendationMode.bestCaliber')">
          {{ row.best?.caliber ?? t('page.recommendationMode.notEvaluated') }}
        </NDescriptionsItem>
      </NDescriptions>
      <NAlert v-if="latest && !latest.certain" type="warning" :show-icon="false">
        {{ t('page.recommendationMode.uncertain') }} · {{ reasonText(latest.caution) }}
      </NAlert>
      <section>
        <div class="mb-6px font-medium">{{ t('page.recommendationMode.recommendedConfig') }}</div>
        <NDataTable size="small" :columns="configColumns" :data="configRows" :row-key="(r: any) => r.key" />
      </section>
      <section>
        <div class="mb-6px font-medium">{{ t('page.recommendationMode.everyCaliber') }}</div>
        <NDataTable
          size="small"
          :columns="resultColumns"
          :data="row.results || []"
          :row-key="(r: Result) => r.caliber"
        />
      </section>
      <section>
        <div class="mb-6px font-medium">{{ t('page.recommendationMode.againstUse') }}</div>
        <NDataTable size="small" :columns="scoreColumns" :data="row.calibers || []" :row-key="(s: Score) => s.caliber">
          <template #empty>{{ t('page.recommendationMode.notEvaluated') }}</template>
        </NDataTable>
      </section>
    </div>
  </NModal>
</template>
