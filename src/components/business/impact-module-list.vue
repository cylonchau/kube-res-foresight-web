<script setup lang="ts">
import { h, onMounted, reactive, watch } from 'vue';
import { NButton } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import ListTablePanel from '@/components/business/list-table-panel.vue';
import { useTableColumnConfig } from '@/hooks/business/use-table-column-config';
import { useRouterPush } from '@/hooks/common/router';
import { getAdaptivePageSize, getAdaptivePageSizes } from '@/utils/pagination';
import { formatBytes, formatCores, formatDecimal } from '@/utils/format';
import { helpTitle } from '@/utils/help-title';
import { useClusters } from '@/hooks/business/use-clusters';
type Row = Api.Overprovision.ModuleImpactRow;
const props = defineProps<{ rows: Row[]; loading: boolean; clusterView?: boolean; fees?: Map<number, string[]> }>();
defineEmits<{ refresh: [] }>();
const { t } = useI18n();
const p = (key: string) => t('page.overprovision.' + key);
const { routerPushByKey } = useRouterPush();
const { labelOf } = useClusters();
const columns = [
  {
    title: p('impactModule'),
    key: 'name',
    width: 215,
    ellipsis: { tooltip: true },
    render: (m: Row) => (props.clusterView ? m.name : labelOf(m.name, m.cluster))
  },
  { title: p('namespace'), key: 'namespace', width: 145, ellipsis: { tooltip: true } },
  { title: t('page.forecast.modules.workload'), key: 'workload', width: 190, ellipsis: { tooltip: true } },
  {
    title: p('colCpuRequest'),
    key: 'pod_cpu_milli',
    width: 145,
    render: (m: Row) => (m.pod_cpu_milli ? formatCores(m.pod_cpu_milli / 1000, 2) : '—')
  },
  {
    title: p('colMemRequest'),
    key: 'pod_memory_bytes',
    width: 150,
    render: (m: Row) => (m.pod_memory_bytes ? formatBytes(m.pod_memory_bytes, 1) : '—')
  },
  {
    title: p('scaledUp'),
    key: 'scale_up_count',
    width: 115,
    sorter: (a: Row, b: Row) => a.scale_up_count - b.scale_up_count
  },
  {
    title: p('scaledDown'),
    key: 'scale_down_count',
    width: 115,
    sorter: (a: Row, b: Row) => a.scale_down_count - b.scale_down_count
  },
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
  ...(props.clusterView ? [] : ['addedFee', 'removedFee']).map((k, i) => ({
    title: () => helpTitle(p(k), p('colEstSavingHelp')),
    key: k,
    width: 145,
    render: (m: Row) => props.fees?.get(m.module_id)?.[i] ?? '—'
  }))
];
const columnMap = Object.fromEntries(columns.map(col => [col.key, { ...col, resizable: true }]));
const cfg = useTableColumnConfig({
  pageCode: props.clusterView ? 'forecast_cluster_modules' : 'forecast_resource_impact',
  columnMap: {
    ...columnMap,
    operate: {
      key: 'operate',
      title: t('common.operate'),
      width: 100,
      fixed: 'right',
      align: 'center',
      render: (row: Row) =>
        h(
          NButton,
          {
            size: 'tiny',
            onClick: () =>
              routerPushByKey('resource-analysis_overprovision-detail', { query: { module: String(row.module_id) } })
          },
          () => p('analyze')
        )
    }
  },
  defaultKeys: props.clusterView
    ? [
        'name',
        'namespace',
        'workload',
        'pod_cpu_milli',
        'pod_memory_bytes',
        'scale_up_count',
        'scale_down_count',
        'pods_added',
        'pods_reduced',
        'operate'
      ]
    : [
        'name',
        'namespace',
        'pods_added',
        'pods_reduced',
        'addedFee',
        'removedFee',
        'estimated_nodes_reduced',
        'saved_cpu_milli',
        'saved_memory_bytes',
        'operate'
      ]
});
const pagination = reactive({
  page: 1,
  pageSize: getAdaptivePageSize(),
  pageSizes: getAdaptivePageSizes(),
  showSizePicker: true,
  onChange: (page: number) => {
    pagination.page = page;
  },
  onUpdatePageSize: (size: number) => {
    pagination.page = 1;
    pagination.pageSize = size;
  }
});
watch(
  () => props.rows,
  () => {
    pagination.page = 1;
  }
);
onMounted(() => cfg.initColumnConfig());
</script>

<template>
  <div class="min-h-0 flex-1 flex-col">
    <ListTablePanel
      :title="p(clusterView ? 'listTitle' : 'changesDetail') + ' · ' + rows.length"
      :help="clusterView ? p('impactSource') : p('impactPodsHelp')"
      :cfg="cfg"
      :data="rows"
      :pagination="pagination"
      :loading="loading"
      :remote="false"
      :row-key="(row: Row) => row.module_id"
      @refresh="$emit('refresh')"
    />
  </div>
</template>
