<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { NButton, NCard, NDataTable, NInput, NInputNumber, NSelect } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import { useClusters } from '@/hooks/business/use-clusters';
import { useOverprovisionListState } from '@/hooks/business/use-overprovision-list-state';
import { fetchGetOverprovisionImpact } from '@/service/api';
import { periodCost } from '@/utils/period-cost';
import { formatDecimal, formatBytes, formatCores } from '@/utils/format';
import { helpTitle } from '@/utils/help-title';

const { t } = useI18n();
const p = (key: string, named?: Record<string, unknown>) => t(`page.overprovision.${key}`, named ?? {});
const keep = useOverprovisionListState();
const { clusterOptions, loadClusters, labelOf } = useClusters();
const keyword = ref('');
const cluster = ref<string | null>(keep.cluster);
const impact = shallowRef<Api.Overprovision.ResourceImpact | null>(null);

const dayOptions = computed(() => ([1, 7, 30] as const).map(value => ({ label: p(`impactDays_${value}`), value })));

let impactSeq = 0;
const impactFailed = ref(false);
async function loadImpact() {
  const seq = ++impactSeq;
  impact.value = null;
  impactFailed.value = false;
  const { data } = await fetchGetOverprovisionImpact({
    days: keep.days,
    cluster: cluster.value ?? undefined
  });
  if (seq !== impactSeq) return;
  impact.value = data ?? null;
  impactFailed.value = !data;
}

const periodFees = computed(() => {
  const fees = new Map<number, string[]>();
  let up = 0;
  let down = 0;
  let complete = Boolean(impact.value?.modules.length);
  for (const m of impact.value?.modules ?? []) {
    const added = periodCost(m.node_share_per_pod, m.pods_added, keep.nodeMonthlyCost, keep.days);
    const removed = periodCost(m.node_share_per_pod, m.pods_reduced, keep.nodeMonthlyCost, keep.days);
    if (added === null || removed === null) complete = false;
    up += added ?? 0;
    down += removed ?? 0;
    fees.set(m.module_id, [money(added), money(removed)]);
  }
  return { fees, up: money(complete ? up : null), down: money(complete ? down : null) };
});
function money(value: number | null) {
  return value === null ? '—' : formatDecimal(value, 2);
}

watch(() => [keep.days, cluster.value], loadImpact, { immediate: true });
onMounted(() => {
  loadClusters();
});
type Row = Api.Overprovision.ModuleImpactRow;
const rows = computed(() =>
  (impact.value?.modules ?? []).filter(m =>
    [m.name, m.namespace, m.workload].join(' ').toLowerCase().includes(keyword.value.trim().toLowerCase())
  )
);
const columns = computed(() => [
  {
    title: p('impactModule'),
    key: 'name',
    width: 215,
    ellipsis: { tooltip: true },
    render: (m: Row) => labelOf(m.name, m.cluster)
  },
  { title: p('namespace'), key: 'namespace', width: 145, ellipsis: { tooltip: true } },
  { title: p('increasePods'), key: 'pods_added', width: 115, sorter: (a: Row, b: Row) => a.pods_added - b.pods_added },
  {
    title: p('reducePods'),
    key: 'pods_reduced',
    width: 115,
    sorter: (a: Row, b: Row) => a.pods_reduced - b.pods_reduced
  },
  {
    title: () => helpTitle(p('netHosts'), p('colEstNodesHelp')),
    key: 'estimated_nodes_reduced',
    width: 142,
    render: (m: Row) => (m.node_share_per_pod ? formatDecimal(m.estimated_nodes_reduced, 2) : '—')
  },
  {
    title: p('netCpu'),
    key: 'saved_cpu_milli',
    width: 140,
    render: (m: Row) => (m.pod_cpu_milli ? formatCores(m.saved_cpu_milli / 1000, 2) : '—')
  },
  {
    title: p('netMem'),
    key: 'saved_memory_bytes',
    width: 140,
    render: (m: Row) => (m.pod_memory_bytes ? formatBytes(m.saved_memory_bytes, 2) : '—')
  },
  ...['addedFee', 'removedFee'].map((k, i) => ({
    title: () => helpTitle(p(k), p('colEstSavingHelp')),
    key: k,
    width: 145,
    render: (m: Row) => periodFees.value.fees.get(m.module_id)?.[i] ?? '—'
  }))
]);
const summary = computed(() => {
  const v = impact.value?.totals;
  if (!v) return [];
  return [
    [p('increasePods'), v.pods_added],
    [p('reducePods'), v.pods_reduced],
    [p('addedFee'), periodFees.value.up],
    [p('removedFee'), periodFees.value.down],
    [p('activeImpactModules'), v.active_modules],
    [p('netHosts'), impact.value?.nodes.total ? formatDecimal(v.estimated_nodes_reduced, 2) : '—'],
    [p('netCpu'), formatCores(v.saved_cpu_milli / 1000, 2)],
    [p('netMem'), formatBytes(v.saved_memory_bytes, 2)]
  ];
});
</script>

<template>
  <div class="h-full overflow-y-auto">
    <NCard :bordered="false" class="rounded-16px" :title="t('route.resource-analysis_resource-impact')">
      <div class="flex flex-wrap items-center gap-16px">
        <NSelect
          v-if="clusterOptions.length"
          v-model:value="cluster"
          class="w-200px"
          clearable
          :options="clusterOptions"
          :placeholder="t('page.forecast.modules.cluster')"
        />
        <NSelect v-model:value="keep.days" class="w-150px" :options="dayOptions" />
        <NInputNumber
          v-model:value="keep.nodeMonthlyCost"
          class="w-220px"
          clearable
          :min="0"
          :precision="2"
          :show-button="false"
          :placeholder="p('impactHostCostPlaceholder')"
        />
        <NButton :loading="!impact && !impactFailed" @click="loadImpact">{{ t('common.refresh') }}</NButton>
      </div>
      <p class="mt-16px opacity-75">{{ p('impactPodsHelp') }}</p>
      <div v-if="impactFailed" class="text-warning">{{ p('impactFailure') }}</div>
      <div class="summary">
        <div v-for="[label, value] in summary" :key="label">
          <div class="opacity-75">{{ label }}</div>
          <strong>{{ value }}</strong>
        </div>
      </div>
      <p class="leading-22px opacity-75">{{ p('netHint') }} {{ p('impactEstSavingHelp') }}</p>
    </NCard>
    <NCard :bordered="false" class="mt-16px rounded-16px" :title="p('changesDetail')">
      <NInput v-model:value="keyword" class="mb-16px max-w-360px" clearable :placeholder="p('keyword')" />
      <NDataTable
        :columns="columns"
        :data="rows"
        :row-key="(row: Row) => row.module_id"
        :loading="!impact && !impactFailed"
        :scroll-x="1302"
        :pagination="{ pageSize: 15 }"
      />
    </NCard>
  </div>
</template>

<style scoped>
.summary {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 22px 16px;
  margin: 24px 0;
  font-variant-numeric: tabular-nums;
}
.summary > div {
  padding: 8px 14px;
  border-left: 3px solid rgba(115, 140, 170, 0.4);
  overflow-wrap: anywhere;
}
.summary strong {
  display: block;
  font-size: 22px;
  line-height: 1.5;
  margin-top: 6px;
}
@media (max-width: 900px) {
  .summary {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
