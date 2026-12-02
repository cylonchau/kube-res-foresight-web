<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NCheckbox, NSelect, NTag } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import {
  type ApplyField,
  type ApplyItem,
  type ApplyTarget,
  type ModuleFigures,
  type Outcome,
  firstTicked,
  outcomes
} from '@/utils/overprovision-apply';
import { formatBytes, formatCores, formatDecimal } from '@/utils/format';

defineOptions({ name: 'OverprovisionApplyTable' });

/**
 * What the resource dashboard recommends, one group of rows for each, with the fields of the module it goes in and what those fields hold now. The Requests of the Pod go in
 * several fields at once, each ticked on its own (the Pod request the module states and the default it falls back to; the floor and the cap too when they would hold the
 * recommendation off); the rest goes in the one field that is chosen. Under a Requests or a Limits recommendation the table says what the module will make of it once the ticked
 * fields are put in, so a figure that does not become the recommended one is said before it is saved. The rows that are ticked are what the parent puts in the module; nothing is
 * changed here.
 */
interface Props {
  items: ApplyItem[];
  /** what the module holds now in each field, in the unit the module keeps it in (absent = not set) */
  current: ModuleFigures;
}
const props = defineProps<Props>();
const chosen = defineModel<ApplyTarget[]>({ default: () => [] });
const { t } = useI18n();

interface State {
  /** a row of the one-field kind is ticked */
  checked: boolean;
  /** the field a row of the one-field kind goes in */
  field: ApplyField;
  /** the fields ticked of a Requests row */
  fields: ApplyField[];
}
const state = ref<Record<string, State>>({});

watch(
  [() => props.items, () => props.current],
  () => {
    const next: Record<string, State> = {};
    for (const item of props.items) {
      next[item.key] = {
        checked: item.targets.length > 0,
        field: item.targets[0]?.field ?? 'node_pool_enabled',
        fields: item.multi ? firstTicked(item, props.current) : []
      };
    }
    state.value = next;
  },
  { immediate: true }
);

/** a value of a field as the page writes it: millicores as cores, bytes as GiB or MiB, a ratio as a multiple, the rest as a count */
function fieldText(field: ApplyField, value: number | undefined) {
  if (field === 'node_pool_enabled')
    return value ? t('page.overprovision.applyPoolOn') : t('page.overprovision.applyPoolOff');
  if (value === undefined || value === null || !Number.isFinite(value) || value <= 0) return '-';
  if (field.endsWith('_milli')) return `${formatCores(value / 1000, 3)}`;
  if (field.endsWith('_bytes')) return formatBytes(value, 3);
  if (field.endsWith('_ratio')) return `× ${formatDecimal(value, 2)}`;
  return formatDecimal(value, 0);
}

function recommendedText(item: ApplyItem) {
  switch (item.kind) {
    case 'cpu':
      return formatCores(item.recommended, 3);
    case 'memory':
      return formatBytes(item.recommended, 3);
    case 'ratio':
      return `${item.key === 'cpuLimits' ? formatCores(item.recommended, 3) : formatBytes(item.recommended, 3)} (${fieldText(item.targets[0].field, item.targets[0].value)})`;
    case 'pool':
      return item.pool?.name ?? '';
    default:
      return formatDecimal(item.recommended, 0);
  }
}

/** the labels of a node pool as the Node Selector writes them */
const selectorText = (selector: Record<string, string>) =>
  Object.entries(selector)
    .map(([key, value]) => `${key}=${value}`)
    .join(', ');

/** the field a one-field row goes in, with the value it puts there */
function picked(item: ApplyItem): ApplyTarget {
  return item.targets.find(candidate => candidate.field === state.value[item.key]?.field) ?? item.targets[0];
}

/** a field of a Requests row is ticked or not */
function tick(key: string, field: ApplyField, on: boolean) {
  const pick = state.value[key];
  if (!pick) return;
  pick.fields = on
    ? [...pick.fields.filter(name => name !== field), field]
    : pick.fields.filter(name => name !== field);
}

/** what a chosen field of an item is, as the parent puts it in the module */
function targetsOf(item: ApplyItem): ApplyTarget[] {
  const pick = state.value[item.key];
  if (!pick) return [];
  if (item.multi) return item.targets.filter(target => pick.fields.includes(target.field));
  if (!pick.checked) return [];
  const target = item.targets.find(candidate => candidate.field === pick.field) ?? item.targets[0];
  return target ? [target] : [];
}

watch(
  [state, () => props.items],
  () => {
    chosen.value = props.items.flatMap(item => targetsOf(item));
  },
  { deep: true, immediate: true }
);

const results = computed<Record<string, Outcome>>(() => outcomes(props.items, props.current, chosen.value));

const label = (item: ApplyItem) => t(`page.overprovision.applyItem_${item.key}`);
const fieldLabel = (field: ApplyField) => t(`page.overprovision.applyField_${field}`);
const cell = (item: ApplyItem, unit: number | null) =>
  unit === null
    ? '-'
    : item.kind === 'memory' || item.key === 'memoryLimits'
      ? formatBytes(unit, 3)
      : formatCores(unit, 3);

/** the sentence under a Requests or Limits row: what the module will make of the recommendation with the fields that are ticked */
function note(item: ApplyItem): { text: string; warn: boolean } | null {
  const outcome = results.value[item.key];
  if (!outcome) return null;
  if (item.kind === 'cpu' || item.kind === 'memory') {
    if (outcome.held) {
      return {
        warn: true,
        text: t(`page.overprovision.applyHeld_${outcome.held.by}`, {
          value: cell(item, outcome.effective),
          bound: cell(item, outcome.held.bound / (item.kind === 'cpu' ? 1000 : 1))
        })
      };
    }
    return { warn: false, text: t('page.overprovision.applyHeldOk', { value: cell(item, outcome.effective) }) };
  }
  if (item.kind === 'ratio') {
    if (outcome.effective === null) return { warn: true, text: t('page.overprovision.applyLimitOff') };
    const ratio = props.current[item.targets[0].field];
    const param = { value: cell(item, outcome.effective), wanted: cell(item, item.recommended) };
    if (outcome.differs) return { warn: true, text: t('page.overprovision.applyLimitDiffers', param) };
    return {
      warn: false,
      text: t('page.overprovision.applyLimitOk', { ...param, ratio: formatDecimal(chosenRatio(item, ratio), 2) })
    };
  }
  return null;
}
/** the ratio the Limits will be made with: the one put in when it is ticked, else the one the module holds */
function chosenRatio(item: ApplyItem, now: number | undefined) {
  const put = chosen.value.find(target => target.field === item.targets[0].field);
  return put?.value ?? now ?? 0;
}

/** the row of a node pool that cannot be recommended: why */
const poolWhy = (item: ApplyItem) =>
  t(`page.overprovision.nodePool_${item.why?.code ?? 'none'}`, {
    kind: item.why?.kind ? t(`page.resourceClass.${item.why.kind}`) : ''
  });
</script>

<template>
  <table class="apply-table">
    <thead>
      <tr>
        <th></th>
        <th>{{ t('page.overprovision.applyColumnRecommend') }}</th>
        <th>{{ t('page.overprovision.applyColumnPut') }}</th>
        <th>{{ t('page.overprovision.applyColumnNow') }}</th>
        <th>{{ t('page.overprovision.applyColumnNew') }}</th>
      </tr>
    </thead>
    <tbody v-for="item in items" :key="item.key" :data-apply-item="item.key">
      <!-- the Requests of the Pod: one row to each field it can go in, each ticked on its own -->
      <template v-if="item.multi && state[item.key]">
        <tr v-for="(target, index) in item.targets" :key="target.field" :class="{ 'is-first': index === 0 }">
          <td>
            <NCheckbox
              :checked="state[item.key].fields.includes(target.field)"
              :data-apply-field="target.field"
              @update:checked="value => tick(item.key, target.field, value)"
            />
          </td>
          <td>
            <template v-if="index === 0">
              <div class="font-medium">{{ label(item) }}</div>
              <div class="opacity-75">{{ recommendedText(item) }}</div>
            </template>
          </td>
          <td>{{ fieldLabel(target.field) }}</td>
          <td>{{ fieldText(target.field, current[target.field]) }}</td>
          <td class="font-medium">{{ fieldText(target.field, target.value) }}</td>
        </tr>
      </template>
      <!-- the node pool: its labels, and the switch of the module that follows it -->
      <template v-else-if="item.kind === 'pool' && state[item.key]">
        <tr class="is-first">
          <td><NCheckbox v-if="item.targets.length" v-model:checked="state[item.key].checked" /></td>
          <td>
            <div class="font-medium">{{ label(item) }}</div>
            <template v-if="item.pool">
              <div class="opacity-75">{{ item.pool.name }}</div>
              <div class="pool-labels">
                <NTag v-for="(value, key) in item.pool.selector" :key="key" size="small" :bordered="false" type="info">
                  {{ key }}={{ value }}
                </NTag>
              </div>
            </template>
            <div v-else class="opacity-75">{{ poolWhy(item) }}</div>
          </td>
          <template v-if="item.targets.length">
            <td>{{ fieldLabel('node_pool_enabled') }}</td>
            <td>{{ fieldText('node_pool_enabled', current.node_pool_enabled) }}</td>
            <td class="font-medium">{{ fieldText('node_pool_enabled', 1) }}</td>
          </template>
          <td v-else colspan="3" class="opacity-75">{{ t('page.overprovision.applyPoolNone') }}</td>
        </tr>
        <tr v-if="item.pool" class="note-row">
          <td></td>
          <td colspan="4" class="note">
            {{ t('page.overprovision.applyPoolNote', { labels: selectorText(item.pool.selector) }) }}
          </td>
        </tr>
      </template>
      <!-- the rest: one field, chosen from a list -->
      <tr v-else-if="state[item.key]" class="is-first">
        <td><NCheckbox v-model:checked="state[item.key].checked" /></td>
        <td>
          <div class="font-medium">{{ label(item) }}</div>
          <div class="opacity-75">{{ recommendedText(item) }}</div>
        </td>
        <td>
          <NSelect
            v-if="item.targets.length > 1"
            v-model:value="state[item.key].field"
            size="small"
            :options="item.targets.map(candidate => ({ label: fieldLabel(candidate.field), value: candidate.field }))"
            class="w-220px"
          />
          <span v-else>{{ fieldLabel(item.targets[0].field) }}</span>
        </td>
        <td>{{ fieldText(picked(item).field, current[picked(item).field]) }}</td>
        <td class="font-medium">{{ fieldText(picked(item).field, picked(item).value) }}</td>
      </tr>
      <tr v-if="note(item)" class="note-row">
        <td></td>
        <td colspan="4" class="note" :class="{ 'is-warn': note(item)?.warn }" data-apply-note>
          {{ note(item)?.text }}
        </td>
      </tr>
    </tbody>
  </table>
</template>

<style scoped>
.apply-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  line-height: 20px;
}

.apply-table th,
.apply-table td {
  padding: 6px 8px;
  border-top: 1px solid rgba(128, 128, 128, 0.2);
  text-align: left;
  vertical-align: middle;
}

.apply-table th {
  border-top: 0;
  font-weight: 600;
  opacity: 0.8;
}

/* the rows of one recommendation belong together: only the first has a line above it */
.apply-table tbody tr:not(.is-first) td {
  border-top-color: transparent;
}

.apply-table tbody tr.note-row td {
  padding-top: 0;
  border-top-color: transparent;
}

.note {
  opacity: 0.75;
}

.note.is-warn {
  color: #c77d0a;
  opacity: 1;
}

.pool-labels {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 2px;
}
</style>
