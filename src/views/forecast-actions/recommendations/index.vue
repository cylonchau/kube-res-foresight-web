<script setup lang="ts">
import { computed, h, onMounted, reactive, ref, watch } from 'vue';
import { NButton, NFormItemGi, NModal, NSelect, NSpace, NTag } from 'naive-ui';
import { useRoute } from 'vue-router';
import { useI18n } from 'vue-i18n';
import ListSearchCard from '@/components/business/list-search-card.vue';
import ListTablePanel from '@/components/business/list-table-panel.vue';
import RecommendationExplain from '@/components/business/recommendation-explain.vue';
import RuleDispatchModal from '@/components/business/rule-dispatch-modal.vue';
import SnapshotHistoryModal from '@/components/business/snapshot-history-modal.vue';
import { useForecastModules } from '@/hooks/business/use-forecast-modules';
import { usePagedList } from '@/hooks/business/use-paged-list';
import { useTableColumnConfig } from '@/hooks/business/use-table-column-config';
import { useTableSort } from '@/hooks/business/use-table-sort';
import { fetchGetRecommendations } from '@/service/api';
import { copyCell } from '@/utils/copy-cell';
import { formatDateTime } from '@/utils/date';
import { decisionModeOf, decisionModeOfName } from '@/utils/decision-mode';
import { formatResource, roundedResource, workedOut } from '@/utils/format';
import { helpTitle } from '@/utils/help-title';
import { operateWidth } from '@/utils/operate-width';
import { reasonText } from '@/utils/reason';
import { sourceType, sourceWord } from '@/utils/source-tag';
import { versionText } from '@/utils/version-label';
import { basisDetailOf, caliberText, sourceOfDecision, windowText } from '@/utils/recommendation-basis';

defineOptions({ name: 'ForecastActionsRecommendations' });

const { t } = useI18n();
const route = useRoute();

/** the module whose snapshot history is open over the page */
const historyOf = ref<number | null>(null);
function openSnapshots(row: Api.Forecast.Recommendation) {
  historyOf.value = row.module_id;
}
const search = reactive({
  moduleId: null as number | null,
  source: null as string | null,
  degraded: null as string | null
});
const { modules, moduleOptions, moduleName, loadModules, cluster, clusterOptions, multipleClusters } =
  useForecastModules({ get: () => search.moduleId, set: id => (search.moduleId = id) });
const detail = ref<Api.Forecast.Recommendation | null>(null);
/** the versions of the module of the open snapshot: the page lists the current one, the older ones are read here */
const versions = ref<Api.Forecast.Recommendation[]>([]);
const versionOptions = computed(() =>
  versions.value.map(item => ({
    label: `${versionText(item.version_label, item.version)} · ${formatDateTime(item.created_at)}`,
    value: item.id
  }))
);

async function openDetail(row: Api.Forecast.Recommendation) {
  detail.value = row;
  versions.value = [];
  const { data } = await fetchGetRecommendations({ module_id: row.module_id, page: 1, page_size: 20 });
  versions.value = data?.list || [];
}
function pickVersion(id: number) {
  const found = versions.value.find(item => item.id === id);
  if (found) detail.value = found;
}

const sourceOptions = computed(() =>
  ['algorithm', 'rule', 'trigger', 'fixed_period', 'fixed_count', 'fallback', 'original', 'bypass', 'oom_floor'].map(
    value => ({
      label: t(`page.forecast.recommendations.source_${value}`),
      value
    })
  )
);
const degradedOptions = computed(() => [
  { label: t('page.forecast.recommendations.degradedOnly'), value: 'true' },
  { label: t('page.forecast.recommendations.healthyOnly'), value: 'false' }
]);

// the list below reads the sort parameters, and a change of the sort searches it again
let searchList: () => void = () => {};
const { handleSorterChange, sortParams } = useTableSort(() => searchList());
function filters() {
  return {
    module_id: search.moduleId ?? undefined,
    cluster: cluster.value ?? undefined,
    source: search.source ?? undefined,
    degraded: search.degraded === null ? undefined : search.degraded === 'true',
    // one row per module: the current snapshot
    latest: true
  };
}
const list = usePagedList<Api.Forecast.Recommendation>(async (page, pageSize) => {
  const { data } = await fetchGetRecommendations({ ...filters(), page, page_size: pageSize, ...sortParams() });
  return data;
});
searchList = () => {
  list.search();
};

function resetSearch() {
  Object.assign(search, { moduleId: null, source: null, degraded: null });
}

/** a tag beside a figure or in the state of a row */
const tag = (text: string, type: 'success' | 'info' | 'warning' | 'error' | 'default', title?: string) =>
  h(NTag, { size: 'small', bordered: false, type, title }, () => text);
const cell = (...parts: unknown[]) =>
  h('div', { class: 'flex flex-wrap items-center justify-center gap-6px' }, parts as any);

/** the sources that are the ordinary way of a decision: the column of the source of a row says them, a figure of any other source says its own */
const ORDINARY = new Set(['algorithm', 'rule', 'trigger', 'fixed_period', 'fixed_count']);
/** a figure the platform worked out is rounded for reading, with the exact one on hover; one that was set is shown as set */
function readable(field: 'cpu' | 'memory', value: number, source: string) {
  const exact = formatResource(field, value);
  return workedOut(source) ? h('span', { title: exact }, roundedResource(field, value)) : exact;
}

/** the word the source of one figure of a row goes by */
const wordOf = (row: Api.Forecast.Recommendation, field: string, source: string) =>
  sourceWord(source, Boolean(basisDetailOf(row.detail).degraded?.[field]));

/** one figure of a recommendation; one that did not come the ordinary way says where from, one that is not set that the workload keeps its own */
function figure(from: string, set: boolean, text: ReturnType<typeof readable>) {
  if (set) {
    const odd = ORDINARY.has(from)
      ? null
      : tag(
          t(`page.forecast.recommendations.source_${from}`, from),
          sourceType(from),
          from === 'module_default' ? t('page.forecast.recommendations.moduleDefaultWhy') : undefined
        );
    return cell(h('b', text), odd);
  }
  const word = from === 'bypass' ? 'source_bypass' : 'keepOriginal';
  const kept = tag(t(`page.forecast.recommendations.${word}`), sourceType(from === 'bypass' ? from : 'original'));
  return h('div', { class: 'flex justify-center', 'data-no-copy': true }, [kept]);
}

/** where the result of a row comes from, said as one of the five ways or none */
const basisWord = (key: string, named?: Record<string, unknown>) =>
  t(`page.forecast.recommendations.${key}`, named ?? {});
function sourceCell(row: Api.Forecast.Recommendation) {
  const mode = sourceOfDecision(row.decision_mode);
  if (!mode) return '-';
  const type =
    mode === 'recommend' ? 'success' : mode === 'algorithm' ? 'info' : mode === 'none' ? 'default' : 'warning';
  return tag(basisWord(`from_${mode}`), type);
}

/** whether a module has anything that decides GPUs: without it the column says the module does not use them */
function usesGPU(moduleId: number) {
  const module = modules.value.find(item => item.id === moduleId);
  if (!module) return true;
  return module.fallback_gpu > 0 || Boolean(module.sources?.some(item => item.enabled && item.resource === 'gpu'));
}

/** what the module is decided by now, when the recommendation shown was made by another way: the next calculation uses it */
function changedTo(row: Api.Forecast.Recommendation) {
  const module = modules.value.find(item => item.id === row.module_id);
  if (!module || !row.decision_mode) return '';
  const now = decisionModeOf(module);
  return now === decisionModeOfName(row.decision_mode) ? '' : t(`page.forecast.modules.decision_${now}`);
}
const dispatchModule = ref(0);

/** the fields of a recommendation that fell back, in words, for the tag that says it is degraded */
function degradedText(row: Api.Forecast.Recommendation) {
  try {
    return Object.entries(JSON.parse(row.degrade_reasons || '{}') as Record<string, string>)
      .map(
        ([field, code]) =>
          `${t(`page.forecast.explain.field_${field}`, field)}: ${t(`page.forecast.fallbacks.reason_${code}`, code)}`
      )
      .join('\n');
  } catch {
    return '';
  }
}

/** the reasons of the degradation, each once, for the row */
function degradedReasons(row: Api.Forecast.Recommendation) {
  try {
    const codes = new Set(Object.values(JSON.parse(row.degrade_reasons || '{}') as Record<string, string>));
    return [...codes].map(code => t(`page.forecast.fallbacks.reason_${code}`, code)).join(' · ');
  } catch {
    return '';
  }
}

/** the state of a recommendation: what is wrong or special about it, else that it is in force */
function stateTags(row: Api.Forecast.Recommendation) {
  const word = (key: string, named?: Record<string, unknown>) => t(`page.forecast.recommendations.${key}`, named ?? {});
  const tags = [];
  // why a result is degraded is read in the row, not only when the pointer is over its tag
  if (row.degraded) tags.push(tag(word('degradedTag'), 'error', degradedText(row)));
  if (row.advisory) {
    const kind = row.advisory_kind || 'shown';
    tags.push(tag(word(`kind_${kind}`), kind === 'pending' ? 'info' : 'warning', reasonText(row.advisory_reason)));
  }
  if (new Date(row.valid_until).getTime() < Date.now()) tags.push(tag(word('expired'), 'default'));
  if (changedTo(row)) tags.push(tag(word('changed'), 'warning', word('changedHelp', { now: changedTo(row) })));
  if (!tags.length) tags.push(tag(word('inForce'), 'success'));
  const why = row.degraded ? degradedReasons(row) : '';
  return h('div', { class: 'flex flex-col items-center gap-2px' }, [
    cell(...tags),
    why ? h('span', { class: 'text-12px leading-16px text-error', title: degradedText(row) }, why) : null
  ]);
}

const columnMap: Record<string, any> = {
  module: {
    title: t('page.forecast.modules.name'),
    key: 'module',
    width: 160,
    resizable: true,
    render: (row: Api.Forecast.Recommendation) => copyCell(moduleName(row.module_id))
  },
  decision_mode: {
    title: () => helpTitle(t('page.forecast.recommendations.from'), t('page.forecast.recommendations.fromHelp')),
    key: 'decision_mode',
    width: 130,
    align: 'center',
    render: sourceCell
  },
  rec_state: {
    title: () => helpTitle(t('page.forecast.recommendations.status'), t('page.forecast.recommendations.statusHelp')),
    key: 'rec_state',
    width: 220,
    align: 'center',
    render: stateTags
  },
  caliber: {
    title: t('page.forecast.recommendations.caliber'),
    key: 'caliber',
    width: 150,
    align: 'center',
    render: (row: Api.Forecast.Recommendation) =>
      caliberText(sourceOfDecision(row.decision_mode), basisDetailOf(row.detail), basisWord)
  },
  window: {
    title: t('page.forecast.recommendations.window'),
    key: 'window',
    width: 200,
    align: 'center',
    render: (row: Api.Forecast.Recommendation) =>
      windowText(sourceOfDecision(row.decision_mode), basisDetailOf(row.detail), basisWord)
  },
  version: {
    title: t('page.forecast.recommendations.version'),
    key: 'version',
    width: 150,
    align: 'center',
    sorter: true,
    render: (row: Api.Forecast.Recommendation) => versionText(row.version_label, row.version)
  },
  created_at: {
    title: t('common.createTime'),
    key: 'created_at',
    width: 170,
    sorter: true,
    render: (row: Api.Forecast.Recommendation) => formatDateTime(row.created_at)
  },
  valid_until: {
    title: t('page.forecast.recommendations.validUntil'),
    key: 'valid_until',
    width: 170,
    render: (row: Api.Forecast.Recommendation) => formatDateTime(row.valid_until)
  },
  cpu: {
    title: 'CPU',
    key: 'cpu',
    width: 180,
    align: 'center',
    resizable: true,
    render: (row: Api.Forecast.Recommendation) =>
      figure(wordOf(row, 'cpu', row.cpu_source), row.cpu_set, readable('cpu', row.cpu_milli, row.cpu_source))
  },
  memory: {
    title: t('page.forecast.recommendations.memory'),
    key: 'memory',
    width: 190,
    align: 'center',
    resizable: true,
    render: (row: Api.Forecast.Recommendation) => {
      const from = wordOf(row, 'memory', row.memory_source);
      const shown = figure(from, row.memory_set, readable('memory', row.memory_bytes, row.memory_source));
      if (!row.oom_floor || row.memory_source === 'oom_floor') return shown;
      return cell(shown, tag(t('page.forecast.recommendations.oomFloor'), 'error'));
    }
  },
  replicas: {
    title: t('page.forecast.modules.replicas'),
    key: 'replicas',
    width: 160,
    align: 'center',
    resizable: true,
    render: (row: Api.Forecast.Recommendation) => figure(row.replicas_source, row.replicas_set, String(row.replicas))
  },
  node_pool: {
    title: () =>
      helpTitle(t('page.forecast.recommendations.nodePool'), t('page.forecast.recommendations.nodePoolHelp')),
    key: 'node_pool',
    width: 160,
    resizable: true,
    render: (row: Api.Forecast.Recommendation) => row.node_pool || '-'
  },
  spec: {
    title: () => helpTitle(t('page.forecast.recommendations.specVersion'), t('page.forecast.recommendations.help')),
    key: 'spec',
    width: 150,
    align: 'center',
    render: (row: Api.Forecast.Recommendation) =>
      h(NSpace, { size: 4, justify: 'center', wrap: false }, () => [
        h(NTag, { size: 'small', bordered: false, type: 'info' }, () =>
          t('page.forecast.recommendations.specVersionTag', { version: row.resource_version || 1 })
        ),
        row.resource_held
          ? h(NTag, { size: 'small', bordered: false }, () => t('page.forecast.recommendations.specHeld'))
          : null
      ])
  },
  gpu: {
    title: 'GPU',
    key: 'gpu',
    width: 160,
    align: 'center',
    render: (row: Api.Forecast.Recommendation) =>
      row.gpu_set || usesGPU(row.module_id)
        ? figure(row.gpu_source, row.gpu_set, String(row.gpu))
        : cell(tag(t('page.forecast.recommendations.notUsed'), 'default'))
  },
  algorithm: {
    title: t('page.forecast.recommendations.algorithm'),
    key: 'algorithm',
    width: 190,
    ellipsis: { tooltip: true },
    render: (row: Api.Forecast.Recommendation) => (row.algorithm ? `${row.algorithm} (${row.score.toFixed(2)})` : '-')
  },
  effective_max: {
    title: t('page.forecast.recommendations.effectiveMax'),
    key: 'effective_max_replicas',
    width: 120,
    align: 'center',
    render: (row: Api.Forecast.Recommendation) => row.effective_max_replicas || '-'
  },
  operate: {
    title: t('common.operate'),
    key: 'operate',
    width: operateWidth([
      t('page.forecast.recommendations.explain'),
      t('page.forecast.recommendations.history'),
      t('page.forecast.recommendations.dispatch')
    ]),
    fixed: 'right',
    align: 'center',
    render: (row: Api.Forecast.Recommendation) =>
      h(NSpace, { justify: 'center', size: 6, wrap: false }, () => [
        h(NButton, { size: 'tiny', type: 'primary', onClick: () => openDetail(row) }, () =>
          t('page.forecast.recommendations.explain')
        ),
        h(NButton, { size: 'tiny', type: 'primary', secondary: true, onClick: () => openSnapshots(row) }, () =>
          t('page.forecast.recommendations.history')
        ),
        // the calculation of the recommendation mode and how far it has gone to the cluster
        row.decision_mode === 'recommend'
          ? h(
              NButton,
              { size: 'tiny', type: 'info', secondary: true, onClick: () => (dispatchModule.value = row.module_id) },
              () => t('page.forecast.recommendations.dispatch')
            )
          : null
      ])
  }
};
const cfg = useTableColumnConfig({
  pageCode: 'forecast_recommendation',
  columnMap,
  defaultKeys: [
    'module',
    'decision_mode',
    'cpu',
    'memory',
    'replicas',
    'rec_state',
    'caliber',
    'window',
    'version',
    'created_at',
    'node_pool',
    'spec',
    'gpu',
    'algorithm',
    'operate'
  ],
  // a width saved before the buttons grew must not clip them
  columnMinWidths: { operate: 150 }
});

watch(cluster, () => list.search());

onMounted(async () => {
  cfg.initColumnConfig();
  await loadModules();
  // an execution record links here with the module and the version it acted on
  const moduleId = Number(route.query.module_id);
  const version = Number(route.query.version);
  list.search();
  if (moduleId > 0 && version > 0) {
    const { data } = await fetchGetRecommendations({ module_id: moduleId, version, page: 1, page_size: 1 });
    if (data?.list?.[0]) openDetail(data.list[0]);
  }
});
</script>

<template>
  <div class="h-full flex-col overflow-hidden gap-12px">
    <ListSearchCard :model="search" :action-span="5" @search="list.search" @reset="resetSearch">
      <NFormItemGi
        v-if="multipleClusters"
        class="list-search-select-field list-search-short-field"
        :span="4"
        :label="t('page.forecast.modules.cluster')"
        data-cluster-filter
      >
        <NSelect
          v-model:value="cluster"
          filterable
          clearable
          :options="clusterOptions"
          :placeholder="t('common.selectField', { field: t('page.forecast.modules.cluster') })"
        />
      </NFormItemGi>
      <NFormItemGi class="list-search-select-field" :span="6" :label="t('page.forecast.modules.name')">
        <NSelect
          v-model:value="search.moduleId"
          filterable
          clearable
          :options="moduleOptions"
          :placeholder="t('common.selectField', { field: t('page.forecast.modules.name') })"
        />
      </NFormItemGi>
      <NFormItemGi
        class="list-search-select-field list-search-short-field"
        :span="3"
        :label="t('page.forecast.recommendations.sourceLabel')"
      >
        <NSelect
          v-model:value="search.source"
          clearable
          :options="sourceOptions"
          :placeholder="t('common.selectField', { field: t('page.forecast.recommendations.sourceLabel') })"
        />
      </NFormItemGi>
      <NFormItemGi
        class="list-search-select-field list-search-short-field"
        :span="4"
        :label="t('page.forecast.recommendations.degraded')"
      >
        <NSelect
          v-model:value="search.degraded"
          clearable
          :options="degradedOptions"
          :placeholder="t('common.selectField', { field: t('page.forecast.recommendations.degraded') })"
        />
      </NFormItemGi>
    </ListSearchCard>
    <ListTablePanel
      :title="t('page.forecast.recommendations.title')"
      :help="t('page.forecast.recommendations.help')"
      :cfg="cfg"
      :loading="list.loading.value"
      :data="list.rows.value"
      :pagination="list.pagination"
      :empty-hint="t('page.forecast.recommendations.empty')"
      @refresh="list.reload"
      @sorter="handleSorterChange"
    ></ListTablePanel>
    <NModal
      :show="detail !== null"
      preset="card"
      :title="
        detail
          ? `${t('page.forecast.recommendations.explain')} · ${moduleName(detail.module_id)} · ${versionText(detail.version_label, detail.version)}`
          : ''
      "
      class="edit-modal-wide"
      @update:show="value => !value && (detail = null)"
    >
      <div v-if="versionOptions.length > 1" class="mb-8px flex items-center gap-8px">
        <span class="text-13px opacity-70">{{ t('page.forecast.recommendations.version') }}</span>
        <NSelect
          :value="detail?.id"
          :options="versionOptions"
          size="small"
          class="w-340px"
          @update:value="pickVersion"
        />
      </div>
      <div class="max-h-60vh overflow-auto">
        <RecommendationExplain v-if="detail" :detail="detail.detail" :module-id="detail.module_id" />
      </div>
    </NModal>
    <SnapshotHistoryModal
      :show="historyOf !== null"
      :module-id="historyOf"
      :module-name="historyOf ? moduleName(historyOf) : ''"
      @update:show="value => !value && (historyOf = null)"
    />
    <RuleDispatchModal
      v-if="dispatchModule"
      :show="true"
      :module-id="dispatchModule"
      @update:show="value => !value && (dispatchModule = 0)"
      @changed="list.reload()"
    />
  </div>
</template>
