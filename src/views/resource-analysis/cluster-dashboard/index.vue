<script setup lang="ts">
import { computed, h, onMounted, ref, shallowRef, watch } from 'vue';
import { NButton, NCard, NSelect, NTag } from 'naive-ui';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import ClusterDataSources from '@/components/business/cluster-data-sources.vue';
import GrafanaLink from '@/components/business/grafana-link.vue';
import ListTablePanel from '@/components/business/list-table-panel.vue';
import OverprovisionClusterCard from '@/components/business/overprovision-cluster-card.vue';
import { useClusters } from '@/hooks/business/use-clusters';
import { formatBytes, formatCores } from '@/utils/format';
import { useTableColumnConfig } from '@/hooks/business/use-table-column-config';
import { fetchGetGrafanaSettings, fetchGetOverprovisionClusters, fetchGetOverprovisionImpact } from '@/service/api';
import { operateWidth } from '@/utils/operate-width';
import { grafanaUrl } from '@/utils/resource-links';
import { joinList } from '@/utils/punctuation';
import { reasonText } from '@/utils/reason';

defineOptions({ name: 'ForecastResultsClusterDashboard' });

/**
 * The cluster dashboard: a page of its own, apart from the resource dashboard of the modules. It shows how many clusters the platform manages (the Prometheus
 * data sources that have cluster metric templates declared, and the one the system parameter names), the list of them with how much of the set of cluster
 * metrics each declares, and for the cluster chosen the figures of its nodes, Pods, CPU and memory, every one the answer of Prometheus now. A figure whose
 * template is not declared is not asked: the page says which to declare, in the metric templates, as a cluster metric. The cluster chosen is in the address
 * (`?cluster=`), so a reload or the back button lands on the same one.
 */
const { t } = useI18n();
const p = (key: string, named?: Record<string, unknown>) => t(`page.overprovision.${key}`, named ?? {});
const route = useRoute();
const router = useRouter();

const clusters = ref<Api.Overprovision.ClusterEntry[]>([]);
const count = ref(0);
const loading = ref(false);
const failure = ref('');
const selected = ref(0);
const grafana = ref<Api.Grafana.Settings | null>(null);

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
    summary: true,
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
  if (!data) return [];
  const { nodes, totals } = data;
  return [
    [p('impactHosts'), nodes.total ? `${nodes.ready} / ${nodes.total}` : '—'],
    [
      p('impactClusterRes'),
      nodes.total
        ? `${formatCores(nodes.alloc_cpu_milli / 1000, 1)} / ${formatBytes(nodes.alloc_memory_bytes, 1)}`
        : '—'
    ],
    [p('scaledUp'), totals.scale_up_count],
    [p('scaledDown'), totals.scale_down_count],
    [p('impactPods'), p('impactPodsDetail', { reduced: totals.pods_reduced, added: totals.pods_added })]
  ] as const;
});

function reasonOf(error: unknown) {
  const response = (error as any)?.response;
  return reasonText(response?.data?.msg || response?.data?.message || (error as any)?.message);
}

async function load() {
  loading.value = true;
  failure.value = '';
  try {
    const { data, error } = await fetchGetOverprovisionClusters();
    if (!data) {
      failure.value = reasonOf(error);
      return;
    }
    clusters.value = data.clusters;
    count.value = data.count;
    const wanted = Number(Array.isArray(route.query.cluster) ? route.query.cluster[0] : route.query.cluster);
    const hit = data.clusters.find(item => item.datasource_id === wanted) ?? data.clusters[0];
    selected.value = hit?.datasource_id ?? 0;
  } finally {
    loading.value = false;
  }
}

function choose(id: number) {
  selected.value = id;
  router.replace({ name: route.name as string, query: { cluster: String(id) } });
}

const clusterGrafana = computed(() => grafanaUrl(grafana.value, {}, {}));
const goSetup = () => router.push({ path: '/datasource/metric-mappings' });

const columnMap: Record<string, any> = {
  name: {
    title: p('clusterName'),
    key: 'name',
    minWidth: 180,
    ellipsis: { tooltip: true },
    render: (row: Api.Overprovision.ClusterEntry) =>
      h('span', { class: 'inline-flex items-center gap-6px' }, [
        row.name,
        row.primary ? h(NTag, { size: 'tiny', type: 'info', bordered: false }, () => p('clusterPrimary')) : null,
        row.datasource_id === selected.value
          ? h(NTag, { size: 'tiny', type: 'success', bordered: false }, () => p('clusterShown'))
          : null
      ])
  },
  declared: {
    title: p('clusterDeclared'),
    key: 'declared',
    width: 130,
    align: 'center',
    render: (row: Api.Overprovision.ClusterEntry) =>
      h(
        NTag,
        { size: 'small', type: row.declared === row.total ? 'success' : 'warning', bordered: false },
        () => `${row.declared} / ${row.total}`
      )
  },
  missing: {
    title: p('clusterUndeclared'),
    key: 'missing',
    minWidth: 260,
    ellipsis: { tooltip: true },
    render: (row: Api.Overprovision.ClusterEntry) =>
      row.missing.length ? joinList(row.missing.map(kind => t(`page.datasource.mappings.metric_${kind}`))) : '-'
  },
  operate: {
    title: t('common.operate'),
    key: 'operate',
    width: operateWidth([p('clusterView')]),
    fixed: 'right',
    align: 'center',
    render: (row: Api.Overprovision.ClusterEntry) =>
      h(
        NButton,
        {
          size: 'tiny',
          type: 'primary',
          secondary: true,
          disabled: row.datasource_id === selected.value,
          onClick: () => choose(row.datasource_id)
        },
        () => p('clusterView')
      )
  }
};
const cfg = useTableColumnConfig({
  pageCode: 'forecast_cluster_dashboard',
  columnMap,
  defaultKeys: ['name', 'declared', 'missing', 'operate'],
  columnMinWidths: { operate: 70 }
});

onMounted(() => {
  cfg.initColumnConfig();
  fetchGetGrafanaSettings().then(({ data }) => {
    grafana.value = data ?? null;
  });
  load();
});
</script>

<template>
  <div class="h-full flex-col gap-10px overflow-y-auto">
    <NCard size="small" :bordered="false" class="shrink-0 rounded-16px shadow-sm" :title="p('noTemplate')">
      <div class="mb-12px flex flex-wrap items-center gap-12px">
        <NSelect
          v-model:value="days"
          class="mr-8px w-120px"
          size="small"
          :options="[1, 7, 30].map(value => ({ value, label: p('impactDays_' + value) }))"
        />
        <NSelect
          v-if="clusterOptions.length"
          v-model:value="operatorCluster"
          size="small"
          class="w-170px"
          :options="clusterOptions"
        />
        <NButton class="ml-8px" size="small" :loading="!activity && !activityError" @click="loadActivity">
          {{ t('common.refresh') }}
        </NButton>
      </div>
      <div v-if="activityError" class="text-warning">{{ p('impactFailure') }}</div>
      <div class="operator-stats">
        <div v-for="[label, value] in stats" :key="label">
          <div class="text-12px opacity-70">{{ label }}</div>
          <strong class="text-18px">{{ value }}</strong>
        </div>
      </div>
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
    <h3 class="mx-4px text-16px font-medium">{{ p('withTemplate') }}</h3>
    <!-- the clusters: the same list panel as the other pages, with the count and the Grafana link in its toolbar -->
    <div class="shrink-0 flex-col" :style="{ height: `${Math.min(360, Math.max(200, 180 + count * 37))}px` }">
      <ListTablePanel
        :title="p('clusterListTitle')"
        :help="p('clusterListHelp')"
        :cfg="cfg"
        :loading="loading"
        :data="clusters"
        :row-key="(row: any) => row.datasource_id"
        :remote="false"
        :empty-hint="failure"
        @refresh="load"
      >
        <template #after-refresh>
          <NTag size="small" :bordered="false" type="info">{{ p('clusterCount') }} {{ count }}</NTag>
          <GrafanaLink :url="clusterGrafana" :label="p('invGrafanaCluster')" />
        </template>
      </ListTablePanel>
    </div>

    <!-- no cluster: the way to declare one -->
    <NCard v-if="!loading && !failure && !count" :bordered="false" size="small" class="shrink-0 rounded-16px shadow-sm">
      <div class="text-14px font-medium">{{ p('clusterNone') }}</div>
      <div class="mt-4px text-12px opacity-80">{{ p('clusterNoneHint') }}</div>
      <NButton size="small" type="primary" secondary class="mt-8px" @click="goSetup">{{ p('clusterGoSetup') }}</NButton>
    </NCard>

    <!-- the cluster chosen: its figures -->
    <NCard v-if="selected" :bordered="false" size="small" class="shrink-0 rounded-16px shadow-sm">
      <OverprovisionClusterCard :key="selected" open :datasource-id="selected" :grafana-url="clusterGrafana" />
    </NCard>

    <!-- where the figures come from: below the figures, it is read when asked for -->
    <NCard :bordered="false" size="small" class="shrink-0 rounded-16px shadow-sm">
      <ClusterDataSources />
    </NCard>
  </div>
</template>

<style scoped>
.operator-stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 20px;
  padding: 12px 0;
  font-variant-numeric: tabular-nums;
}
</style>
