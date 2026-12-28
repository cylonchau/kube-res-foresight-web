<script setup lang="ts">
import { computed, h, ref, watch } from 'vue';
import { NDataTable, NInput, NModal, NSelect, NTag } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import ResourceClassTag from '@/components/business/resource-class-tag.vue';
import { useClusters } from '@/hooks/business/use-clusters';
import { usePagedList } from '@/hooks/business/use-paged-list';
import { fetchGetModulePools } from '@/service/api/nodepool';
import { copyCell } from '@/utils/copy-cell';
import { decisionModeOfName } from '@/utils/decision-mode';
import { reasonText } from '@/utils/reason';

defineOptions({ name: 'NodePoolModulesModal' });

/**
 * The node pool recommended for each module, worked out now: the resource class of the module at its basis (the one every page shows) and the pool of that type, with why there is
 * none when there is none. A module whose node pool recommendation is off is listed too, marked: its pool is not part of its recommendation.
 */
const props = defineProps<{ show: boolean }>();
const emit = defineEmits<{ 'update:show': [value: boolean] }>();
const { t } = useI18n();
const { clusterOptions, loadClusters } = useClusters();
const cluster = ref<string | null>(null);
const keyword = ref('');

type Row = Api.NodePool.ModulePool;
const list = usePagedList<Row>(async (page, pageSize) => {
  const { data } = await fetchGetModulePools({
    cluster: cluster.value ?? undefined,
    keyword: keyword.value.trim() || undefined,
    page,
    page_size: pageSize
  });
  return data;
});

function poolText(row: Row) {
  const choice = row.choice;
  if (!choice) return '-';
  if (choice.pool) {
    const nodes = choice.pool.matched_nodes;
    return nodes === undefined ? choice.pool.name : t('page.nodePool.poolNodes', { name: choice.pool.name, n: nodes });
  }
  return reasonText(choice.reason);
}

const columns = computed(() => [
  {
    title: t('page.forecast.modules.name'),
    key: 'name',
    width: 170,
    render: (row: Row) => copyCell(row.name)
  },
  {
    title: t('page.forecast.modules.decision'),
    key: 'decision_mode',
    width: 130,
    render: (row: Row) => t(`page.forecast.modules.decision_${decisionModeOfName(row.decision_mode)}`)
  },
  {
    title: t('page.forecast.modules.resourceClass'),
    key: 'class',
    width: 140,
    render: (row: Row) => h(ResourceClassTag, { value: row.class })
  },
  { title: t('page.recommendationMode.caliber'), key: 'caliber', width: 80, render: (row: Row) => row.class.caliber },
  {
    title: t('page.nodePool.recommended'),
    key: 'pool',
    minWidth: 280,
    render: (row: Row) =>
      h('span', { class: 'inline-flex flex-wrap items-center gap-6px' }, [
        row.choice?.pool
          ? h(NTag, { size: 'small', bordered: false, type: 'success', title: reasonText(row.choice.reason) }, () =>
              poolText(row)
            )
          : h('span', { class: 'opacity-70' }, poolText(row)),
        row.pool_enabled
          ? null
          : h(NTag, { size: 'small', bordered: false, title: t('page.nodePool.offHelp') }, () => t('page.nodePool.off'))
      ])
  }
]);

watch(
  () => props.show,
  show => {
    if (!show) return;
    cluster.value = null;
    keyword.value = '';
    loadClusters();
    list.search();
  }
);
watch(cluster, () => {
  if (props.show) list.search();
});
</script>

<template>
  <NModal
    :show="show"
    preset="card"
    :title="t('page.nodePool.modulesTitle')"
    class="w-1000px max-w-95vw"
    @update:show="value => emit('update:show', value)"
  >
    <div class="flex flex-col gap-10px">
      <div class="flex flex-wrap items-center gap-8px">
        <span class="w-180px">
          <NSelect
            v-model:value="cluster"
            size="small"
            clearable
            filterable
            :options="clusterOptions"
            :placeholder="t('common.selectField', { field: t('page.forecast.modules.cluster') })"
          />
        </span>
        <span class="w-220px">
          <NInput
            v-model:value="keyword"
            size="small"
            clearable
            :placeholder="t('page.recommendationMode.keywordPlaceholder')"
            @keyup.enter="list.search"
            @clear="list.search"
          />
        </span>
      </div>
      <NDataTable
        remote
        size="small"
        max-height="56vh"
        :scroll-x="820"
        :columns="columns"
        :data="list.rows.value"
        :loading="list.loading.value"
        :pagination="list.pagination.itemCount > 0 ? list.pagination : false"
        :row-key="(row: Row) => row.module_id"
      />
    </div>
  </NModal>
</template>
