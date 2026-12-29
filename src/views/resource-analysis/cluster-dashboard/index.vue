<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { NButton, NCard, NSelect, NInput } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import ImpactModuleList from '@/components/business/impact-module-list.vue';
import MetricStrip from '@/components/business/metric-strip.vue';
import { useClusters } from '@/hooks/business/use-clusters';
import { formatBytes, formatCores } from '@/utils/format';
import { fetchGetOverprovisionImpact } from '@/service/api';
defineOptions({ name: 'ForecastResultsClusterDashboard' });
const keyword = ref('');
const { t } = useI18n();
const p = (key: string, named?: Record<string, unknown>) => t(`page.overprovision.${key}`, named ?? {});
// Operator reports are keyed by registered cluster, independently of Prometheus template availability.
const { clusterOptions, defaultCluster, loadClusters } = useClusters();
const operatorCluster = ref<string | null>(null);
const days = ref<1 | 7 | 30>(1);
const activity = shallowRef<Api.Overprovision.ResourceImpact | null>(null);
const activityError = ref(false);
let activitySeq = 0;
async function loadActivity() {
  const seq = ++activitySeq;
  activity.value = null;
  activityError.value = false;
  const { data } = await fetchGetOverprovisionImpact({
    days: days.value,
    cluster: operatorCluster.value ?? undefined
  });
  if (seq !== activitySeq) return;
  activity.value = data ?? null;
  activityError.value = !data;
}
watch([operatorCluster, days], loadActivity);
onMounted(async () => {
  const registered = await loadClusters();
  const name = defaultCluster.value || registered[0]?.name;
  if (name) operatorCluster.value = name;
  else loadActivity();
});
const stats = computed(() => {
  const data = activity.value;
  if (!data) return [] as const;
  const { nodes, totals } = data;
  return [
    [p('impactHosts'), nodes.total ? `${nodes.ready} / ${nodes.total}` : '—', 'mdi:server-outline', 'primary'],
    [
      p('impactClusterRes'),
      nodes.total
        ? `${formatCores(nodes.alloc_cpu_milli / 1000, 1)} / ${formatBytes(nodes.alloc_memory_bytes, 1)}`
        : '—',
      'mdi:memory',
      'blue'
    ],
    [p('scaledUp'), totals.scale_up_count, 'mdi:arrow-top-right', 'teal'],
    [p('scaledDown'), totals.scale_down_count, 'mdi:arrow-bottom-right', 'amber'],
    [
      p('impactPods'),
      p('impactPodsDetail', { reduced: totals.pods_reduced, added: totals.pods_added }),
      'mdi:cube-outline',
      'purple'
    ]
  ] as const;
});

const rows = computed(() =>
  (activity.value?.modules ?? []).filter(m =>
    [m.name, m.namespace, m.workload].join(' ').toLowerCase().includes(keyword.value.trim().toLowerCase())
  )
);
</script>

<template>
  <div class="h-full flex-col gap-10px overflow-y-auto">
    <NCard size="small" :bordered="false" class="shrink-0 rounded-16px shadow-sm">
      <div class="mb-12px flex flex-wrap items-center gap-12px">
        <NSelect
          v-if="clusterOptions.length"
          v-model:value="operatorCluster"
          size="small"
          class="w-170px"
          :options="clusterOptions"
        />
        <NSelect
          v-model:value="days"
          class="mr-8px w-120px"
          size="small"
          :options="[1, 7, 30].map(value => ({ value, label: p('impactDays_' + value) }))"
        />
        <NInput v-model:value="keyword" clearable size="small" class="max-w-260px" :placeholder="p('keyword')" />
        <NButton class="ml-auto" size="small" :loading="!activity && !activityError" @click="loadActivity">
          {{ t('common.refresh') }}
        </NButton>
      </div>
      <div v-if="activityError" class="text-warning">{{ p('impactFailure') }}</div>
      <MetricStrip v-if="stats.length" :items="stats" />
      <div class="mt-8px text-12px opacity-70">
        <span v-if="activity?.nodes.has_trend" class="mr-12px">
          {{
            activity.nodes.observed_delta === 0
              ? p('impactHostsDeltaSame')
              : p(activity.nodes.observed_delta > 0 ? 'impactHostsDeltaDown' : 'impactHostsDeltaUp', {
                  n: Math.abs(activity.nodes.observed_delta)
                })
          }}
        </span>
        {{ p('scaledHint') }}
      </div>
    </NCard>
    <ImpactModuleList cluster-view :rows="rows" :loading="!activity && !activityError" @refresh="loadActivity" />
  </div>
</template>
