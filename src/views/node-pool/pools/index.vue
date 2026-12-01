<script setup lang="tsx">
import { computed, h, onMounted, reactive, ref } from 'vue';
import {
  NButton,
  NDynamicInput,
  NForm,
  NFormItem,
  NFormItemGi,
  NInput,
  NModal,
  NPopconfirm,
  NSelect,
  NSpace,
  NTag,
  useDialog,
  useMessage
} from 'naive-ui';
import { useI18n } from 'vue-i18n';
import ListSearchCard from '@/components/business/list-search-card.vue';
import ListTablePanel from '@/components/business/list-table-panel.vue';
import NodePoolModulesModal from '@/components/business/node-pool-modules-modal.vue';
import StatusSelect from '@/components/business/status-select.vue';
import IconTooltip from '@/components/common/icon-tooltip.vue';
import { usePagedList } from '@/hooks/business/use-paged-list';
import { useTableColumnConfig } from '@/hooks/business/use-table-column-config';
import {
  fetchBatchDeleteNodePools,
  fetchCreateNodePool,
  fetchDeleteNodePool,
  fetchGetNodePools,
  fetchUpdateNodePool
} from '@/service/api/nodepool';
import { formatDateTime } from '@/utils/date';
import { operateWidth } from '@/utils/operate-width';
import { CLASS_TAG_TYPE, RESOURCE_CLASSES } from '@/utils/resource-class';

defineOptions({ name: 'NodePoolPools' });

/**
 * The node pools: groups of Kubernetes nodes, each with its type (one of the four resource classes), the Node Selector put on a Pod that goes there and the labels its nodes
 * carry. A module is recommended a pool of the type its resource class is; whether it is moved there is decided by its run mode (admission puts the Node Selector on a new Pod,
 * auto lets the operator write it on the workload).
 */
const { t } = useI18n();
const message = useMessage();
const dialog = useDialog();
const KINDS = RESOURCE_CLASSES;
/** which pool each module is recommended, opened over the page */
const modulesShown = ref(false);

const checkedRowKeys = ref<number[]>([]);
const search = reactive<{ keyword: string; kind: Api.NodePool.Kind | null; enabled: 'true' | 'false' | null }>({
  keyword: '',
  kind: null,
  enabled: null
});

const kindOptions = computed(() => KINDS.map(value => ({ label: t(`page.nodePool.kind_${value}`), value })));
const enabledOptions = computed(() => [
  { label: t('common.enable'), value: 'true' },
  { label: t('common.disable'), value: 'false' }
]);
const isKind = (kind: string): kind is Api.NodePool.Kind => (KINDS as string[]).includes(kind);

const list = usePagedList<Api.NodePool.Pool>(async (page, pageSize) => {
  const { data } = await fetchGetNodePools({
    page,
    page_size: pageSize,
    keyword: search.keyword.trim() || undefined,
    kind: search.kind ?? undefined,
    enabled: search.enabled === null ? undefined : search.enabled === 'true'
  });
  return data;
});
const runSearch = () => list.search();
const reload = () => list.reload();
function resetSearch() {
  Object.assign(search, { keyword: '', kind: null, enabled: null });
  runSearch();
}

// ---- form
interface Label {
  key: string;
  value: string;
}
interface FormState {
  name: string;
  kind: Api.NodePool.Kind | null;
  selector: Label[];
  labels: Label[];
  enabled: boolean;
}
const emptyForm = (): FormState => ({
  name: '',
  kind: null,
  selector: [{ key: '', value: '' }],
  labels: [],
  enabled: true
});
const form = reactive<FormState>(emptyForm());
const visible = ref(false);
const saving = ref(false);
const editing = ref<Api.NodePool.Pool | null>(null);

const pairs = (set: Record<string, string> | null | undefined): Label[] =>
  Object.entries(set ?? {}).map(([key, value]) => ({ key, value }));
const toSet = (labels: Label[]) => {
  const out: Record<string, string> = {};
  for (const { key, value } of labels) if (key.trim()) out[key.trim()] = value.trim();
  return out;
};

function open(row?: Api.NodePool.Pool) {
  editing.value = row ?? null;
  Object.assign(form, emptyForm());
  if (row) {
    Object.assign(form, {
      name: row.name,
      kind: isKind(row.kind) ? row.kind : null,
      selector: pairs(row.node_selector),
      labels: pairs(row.node_labels),
      enabled: row.enabled
    });
    if (!form.selector.length) form.selector.push({ key: '', value: '' });
  }
  visible.value = true;
}

async function save() {
  const body: Api.NodePool.Payload = {
    name: form.name.trim(),
    kind: form.kind ?? undefined,
    node_selector: toSet(form.selector),
    node_labels: toSet(form.labels),
    enabled: form.enabled
  };
  if (!body.name) return message.warning(t('page.nodePool.nameRequired'));
  if (!body.kind) return message.warning(t('page.nodePool.kindRequired'));
  if (!Object.keys(body.node_selector ?? {}).length) return message.warning(t('page.nodePool.selectorRequired'));
  saving.value = true;
  try {
    const { error } = editing.value
      ? await fetchUpdateNodePool(editing.value.id, body)
      : await fetchCreateNodePool(body);
    if (error) return;
    message.success(t('common.saveSuccess'));
    visible.value = false;
    await reload();
  } finally {
    saving.value = false;
  }
}

async function remove(id: number) {
  const { error } = await fetchDeleteNodePool(id);
  if (!error) {
    message.success(t('common.deleteSuccess'));
    checkedRowKeys.value = checkedRowKeys.value.filter(key => key !== id);
    await reload();
  }
}

function batchRemove() {
  if (!checkedRowKeys.value.length) return;
  dialog.warning({
    title: t('common.tip'),
    content: t('common.confirmBatchDelete'),
    positiveText: t('common.confirm'),
    negativeText: t('common.cancel'),
    async onPositiveClick() {
      const { error } = await fetchBatchDeleteNodePools(checkedRowKeys.value);
      if (error) return;
      checkedRowKeys.value = [];
      message.success(t('common.deleteSuccess'));
      await reload();
    }
  });
}

const labelText = (set: Record<string, string> | null) =>
  Object.entries(set ?? {})
    .map(([key, value]) => `${key}=${value}`)
    .join(', ') || '-';

const columnMap: Record<string, any> = {
  __selection__: { type: 'selection', width: 42, minWidth: 42 },
  id: { title: t('common.id'), key: 'id', width: 70, align: 'center' },
  name: { title: t('page.nodePool.name'), key: 'name', width: 180, resizable: true },
  kind: {
    title: t('page.nodePool.kind'),
    key: 'kind',
    width: 140,
    align: 'center',
    render: (row: Api.NodePool.Pool) =>
      isKind(row.kind)
        ? h(NTag, { size: 'small', bordered: false, type: CLASS_TAG_TYPE[row.kind] }, () =>
            t(`page.nodePool.kind_${row.kind}`)
          )
        : h(NTag, { size: 'small', bordered: false, type: 'error', title: t('page.nodePool.kindMissingHelp') }, () =>
            t('page.nodePool.kindMissing')
          )
  },
  node_selector: {
    title: t('page.nodePool.selector'),
    key: 'node_selector',
    width: 280,
    resizable: true,
    ellipsis: { tooltip: true },
    render: (row: Api.NodePool.Pool) => labelText(row.node_selector)
  },
  node_labels: {
    title: t('page.nodePool.nodeLabels'),
    key: 'node_labels',
    width: 280,
    resizable: true,
    ellipsis: { tooltip: true },
    render: (row: Api.NodePool.Pool) => labelText(row.node_labels)
  },
  enabled: {
    title: t('page.datasource.connections.enabled'),
    key: 'enabled',
    width: 100,
    align: 'center',
    render: (row: Api.NodePool.Pool) =>
      h(
        NTag,
        { size: 'small', type: row.enabled ? 'success' : 'default', bordered: false },
        { default: () => (row.enabled ? t('common.enable') : t('common.disable')) }
      )
  },
  created_at: {
    title: t('common.createTime'),
    key: 'created_at',
    width: 170,
    align: 'center',
    render: (row: Api.NodePool.Pool) => formatDateTime(row.created_at)
  },
  actions: {
    title: t('common.operate'),
    key: 'actions',
    width: operateWidth([t('common.edit'), t('common.delete')]),
    fixed: 'right',
    align: 'center',
    render: (row: Api.NodePool.Pool) =>
      h(NSpace, { justify: 'center', size: 6, wrap: false }, () => [
        h(NButton, { size: 'tiny', type: 'primary', onClick: () => open(row) }, () => t('common.edit')),
        h(
          NPopconfirm,
          { onPositiveClick: () => remove(row.id) },
          {
            trigger: () => h(NButton, { size: 'tiny', type: 'error' }, () => t('common.delete')),
            default: () => t('common.confirmDelete')
          }
        )
      ])
  }
};

const cfg = useTableColumnConfig({
  pageCode: 'node_pool_manage',
  columnMap,
  defaultKeys: ['__selection__', 'name', 'kind', 'node_selector', 'node_labels', 'enabled', 'actions']
});

onMounted(() => {
  cfg.initColumnConfig();
  runSearch();
});
</script>

<template>
  <div class="h-full flex-col overflow-hidden gap-12px">
    <ListSearchCard :model="search" :action-span="6" @search="runSearch" @reset="resetSearch">
      <NFormItemGi :span="8" :label="t('page.nodePool.keyword')">
        <NInput
          v-model:value="search.keyword"
          clearable
          :placeholder="t('page.nodePool.keywordPlaceholder')"
          @keyup.enter="runSearch"
        />
      </NFormItemGi>
      <NFormItemGi class="list-search-select-field list-search-short-field" :span="5" :label="t('page.nodePool.kind')">
        <NSelect
          v-model:value="search.kind"
          clearable
          :placeholder="t('common.selectField', { field: t('page.nodePool.kind') })"
          :options="kindOptions"
        />
      </NFormItemGi>
      <NFormItemGi
        class="list-search-select-field list-search-short-field"
        :span="5"
        :label="t('page.datasource.connections.enabled')"
      >
        <NSelect
          v-model:value="search.enabled"
          clearable
          :placeholder="t('common.selectField', { field: t('page.datasource.connections.enabled') })"
          :options="enabledOptions"
        />
      </NFormItemGi>
    </ListSearchCard>

    <ListTablePanel
      v-model:checked-row-keys="checkedRowKeys"
      :title="t('page.nodePool.title')"
      :help="t('page.nodePool.help')"
      :cfg="cfg"
      :loading="list.loading.value"
      :data="list.rows.value"
      :pagination="list.pagination"
      :row-key="(row: any) => row.id"
      show-add
      show-delete
      :disabled-delete="checkedRowKeys.length === 0"
      @add="open()"
      @delete="batchRemove"
      @refresh="reload"
    >
      <template #suffix>
        <NButton size="small" type="primary" secondary @click="modulesShown = true">
          {{ t('page.nodePool.modules') }}
        </NButton>
      </template>
    </ListTablePanel>
    <NodePoolModulesModal v-model:show="modulesShown" />

    <NModal
      v-model:show="visible"
      preset="card"
      :title="editing ? t('page.nodePool.editTitle') : t('page.nodePool.addTitle')"
      class="w-640px max-w-95vw"
    >
      <NForm :model="form" label-placement="top">
        <NFormItem :label="t('page.nodePool.name')">
          <NInput v-model:value="form.name" :placeholder="t('page.nodePool.namePlaceholder')" />
        </NFormItem>
        <NFormItem>
          <template #label>
            <span class="inline-flex items-center gap-4px">
              {{ t('page.nodePool.kind') }}
              <IconTooltip icon="mdi-help-circle" placement="top">
                <div class="max-w-420px leading-22px">{{ t('page.nodePool.kindHelp') }}</div>
              </IconTooltip>
            </span>
          </template>
          <NSelect
            v-model:value="form.kind"
            :options="kindOptions"
            :placeholder="t('common.selectField', { field: t('page.nodePool.kind') })"
          />
        </NFormItem>
        <NFormItem>
          <template #label>
            <span class="inline-flex items-center gap-4px">
              {{ t('page.nodePool.selector') }}
              <IconTooltip icon="mdi-help-circle" placement="top">
                <div class="max-w-420px leading-22px">{{ t('page.nodePool.selectorHelp') }}</div>
              </IconTooltip>
            </span>
          </template>
          <NDynamicInput
            v-model:value="form.selector"
            preset="pair"
            :key-placeholder="t('page.nodePool.labelKey')"
            :value-placeholder="t('page.nodePool.labelValue')"
          />
        </NFormItem>
        <NFormItem>
          <template #label>
            <span class="inline-flex items-center gap-4px">
              {{ t('page.nodePool.nodeLabels') }}
              <IconTooltip icon="mdi-help-circle" placement="top">
                <div class="max-w-420px leading-22px">{{ t('page.nodePool.nodeLabelsHelp') }}</div>
              </IconTooltip>
            </span>
          </template>
          <NDynamicInput
            v-model:value="form.labels"
            preset="pair"
            :key-placeholder="t('page.nodePool.labelKey')"
            :value-placeholder="t('page.nodePool.labelValue')"
          />
        </NFormItem>
        <NFormItem :label="t('page.datasource.connections.enabled')">
          <StatusSelect v-model:value="form.enabled" />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="visible = false">{{ t('common.cancel') }}</NButton>
          <NButton type="primary" :loading="saving" @click="save">{{ t('common.save') }}</NButton>
        </NSpace>
      </template>
    </NModal>
  </div>
</template>
