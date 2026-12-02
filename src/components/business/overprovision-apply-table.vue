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
  outcomes
} from '@/utils/overprovision-apply';
import { formatBytes, formatDecimal } from '@/utils/format';

defineOptions({ name: 'OverprovisionApplyTable' });

/**
 * What the resource dashboard recommends, with the fields of the module it goes in and what those fields hold now. The CPU and the memory are two cards side by side, each with the
 * fields its Requests go in (the Pod request the module states and the default it falls back to), the ratio of its Limits, and under them what is applied and why; what has no
 * resource (the node pool, the replicas) is below, one row to each. The floor and the cap of the module are not fields to put a recommendation in: the figure that is applied is already
 * held to them, and the card says when it was. The rows that are ticked are what the parent puts in the module; nothing is changed here.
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
  /** the fields ticked of a Requests item */
  fields: ApplyField[];
}
const state = ref<Record<string, State>>({});

watch(
  () => props.items,
  () => {
    const next: Record<string, State> = {};
    for (const item of props.items) {
      next[item.key] = {
        checked: item.targets.length > 0,
        field: item.targets[0]?.field ?? 'node_pool_enabled',
        fields: item.multi ? [...(item.usual ?? [])] : []
      };
    }
    state.value = next;
  },
  { immediate: true }
);

/** a value of a field as the page writes it: CPU in millicores as the module keeps it, bytes as GiB or MiB, a ratio as a multiple, the rest as a count */
function fieldText(field: ApplyField, value: number | undefined) {
  if (field === 'node_pool_enabled') {
    return value ? t('page.overprovision.applyPoolOn') : t('page.overprovision.applyPoolOff');
  }
  if (value === undefined || value === null || !Number.isFinite(value) || value <= 0) return '-';
  if (field.endsWith('_milli')) return `${formatDecimal(value, 0)}m`;
  if (field.endsWith('_bytes')) return formatBytes(value, 3);
  if (field.endsWith('_ratio')) return `× ${formatDecimal(value, 2)}`;
  return formatDecimal(value, 0);
}

/** a figure of the dashboard (cores, bytes) as the module keeps it: millicores, bytes */
const figure = (item: ApplyItem, value: number) =>
  item.kind === 'memory' || item.key === 'memoryLimits'
    ? formatBytes(value, 3)
    : `${formatDecimal(Math.round(value * 1000), 0)}m`;
/** a figure already in millicores or bytes */
const unitFigure = (kind: string, value: number) =>
  kind === 'memory' ? formatBytes(value, 3) : `${formatDecimal(value, 0)}m`;

/** the labels of a node pool as the Node Selector writes them */
const selectorText = (selector: Record<string, string>) =>
  Object.entries(selector)
    .map(([key, value]) => `${key}=${value}`)
    .join(', ');

/** a field of a Requests item is ticked or not */
function tick(key: string, field: ApplyField, on: boolean) {
  const pick = state.value[key];
  if (!pick) return;
  pick.fields = on
    ? [...pick.fields.filter(name => name !== field), field]
    : pick.fields.filter(name => name !== field);
}

/** the field a one-field row goes in, with the value it puts there */
function picked(item: ApplyItem): ApplyTarget {
  return item.targets.find(candidate => candidate.field === state.value[item.key]?.field) ?? item.targets[0];
}

/** what a chosen field of an item is, as the parent puts it in the module */
function targetsOf(item: ApplyItem): ApplyTarget[] {
  const pick = state.value[item.key];
  if (!pick) return [];
  if (item.multi) return item.targets.filter(target => pick.fields.includes(target.field));
  if (!pick.checked) return [];
  const target = picked(item);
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

const find = (key: string) => props.items.find(item => item.key === key);
/** the CPU and the memory: the Requests item and the Limits item of each */
const resources = computed(() =>
  (['cpu', 'memory'] as const)
    .map(kind => ({ kind, requests: find(`${kind}Requests`), limits: find(`${kind}Limits`) }))
    .filter(card => card.requests || card.limits)
);
/** what is not a resource: the node pool and the replicas */
const others = computed(() => props.items.filter(item => !/^(cpu|memory)(Requests|Limits)$/.test(item.key)));

const label = (item: ApplyItem) => t(`page.overprovision.applyItem_${item.key}`);
const fieldLabel = (field: ApplyField) => t(`page.overprovision.applyField_${field}`);

/** the sentence under the Requests of a card: what was recommended, what is applied, and what the floor or the cap did to it */
function requestsNote(item: ApplyItem): { text: string; warn: boolean } | null {
  const bound = item.bound;
  if (!bound) return null;
  const named = {
    raw: unitFigure(item.kind, bound.raw),
    value: unitFigure(item.kind, bound.value),
    floor: unitFigure(item.kind, bound.floor),
    floorSet: unitFigure(item.kind, bound.floorSet),
    cap: unitFigure(item.kind, bound.cap),
    factor: formatDecimal(bound.factor, 2)
  };
  if (bound.by === 'floor') {
    const key = bound.factor > 0 && bound.factor !== 1 ? 'applyBound_floorFactor' : 'applyBound_floor';
    return { warn: true, text: t(`page.overprovision.${key}`, named) };
  }
  if (bound.by === 'cap') return { warn: true, text: t('page.overprovision.applyBound_cap', named) };
  return { warn: false, text: t('page.overprovision.applyBound_none', named) };
}

/** the sentence under the Limits of a card */
function limitsNote(item: ApplyItem): { text: string; warn: boolean } | null {
  const outcome = results.value[item.key];
  if (!outcome) return null;
  if (outcome.effective === null) return { warn: true, text: t('page.overprovision.applyLimitOff') };
  const put = chosen.value.find(target => target.field === item.targets[0].field);
  const ratio = put?.value ?? props.current[item.targets[0].field] ?? 0;
  const param = {
    value: figure(item, outcome.effective),
    wanted: figure(item, item.recommended),
    ratio: formatDecimal(ratio, 2)
  };
  return outcome.differs
    ? { warn: true, text: t('page.overprovision.applyLimitDiffers', param) }
    : { warn: false, text: t('page.overprovision.applyLimitOk', param) };
}

/** the row of a node pool that cannot be recommended: why */
const poolWhy = (item: ApplyItem) =>
  t(`page.overprovision.nodePool_${item.why?.code ?? 'none'}`, {
    kind: item.why?.kind ? t(`page.resourceClass.${item.why.kind}`) : ''
  });
</script>

<template>
  <div class="apply">
    <!-- the CPU and the memory side by side: the fields the Requests go in, the ratio of the Limits, and what is applied -->
    <div class="apply-cards">
      <section v-for="card in resources" :key="card.kind" class="apply-card" :data-apply-card="card.kind">
        <header class="apply-card-title">{{ t(`page.overprovision.applyCard_${card.kind}`) }}</header>
        <div class="apply-head">
          <span></span>
          <span>{{ t('page.overprovision.applyColumnPut') }}</span>
          <span>{{ t('page.overprovision.applyColumnNow') }}</span>
          <span>{{ t('page.overprovision.applyColumnNew') }}</span>
        </div>
        <template v-if="card.requests && state[card.requests.key]">
          <div v-for="target in card.requests.targets" :key="target.field" class="apply-row">
            <NCheckbox
              :checked="state[card.requests.key].fields.includes(target.field)"
              :data-apply-field="target.field"
              @update:checked="value => tick(card.requests!.key, target.field, value)"
            />
            <span>{{ fieldLabel(target.field) }}</span>
            <span class="opacity-75">{{ fieldText(target.field, current[target.field]) }}</span>
            <span class="font-medium">{{ fieldText(target.field, target.value) }}</span>
          </div>
          <div
            v-if="requestsNote(card.requests)"
            class="apply-note"
            :class="{ 'is-warn': requestsNote(card.requests)?.warn }"
            data-apply-note
          >
            {{ requestsNote(card.requests)?.text }}
          </div>
        </template>
        <template v-if="card.limits && state[card.limits.key]">
          <div class="apply-row">
            <NCheckbox
              v-model:checked="state[card.limits.key].checked"
              :data-apply-field="card.limits.targets[0].field"
            />
            <span>{{ fieldLabel(card.limits.targets[0].field) }}</span>
            <span class="opacity-75">
              {{ fieldText(card.limits.targets[0].field, current[card.limits.targets[0].field]) }}
            </span>
            <span class="font-medium">
              {{ fieldText(card.limits.targets[0].field, card.limits.targets[0].value) }}
            </span>
          </div>
          <div
            v-if="limitsNote(card.limits)"
            class="apply-note"
            :class="{ 'is-warn': limitsNote(card.limits)?.warn }"
            data-apply-note
          >
            {{ limitsNote(card.limits)?.text }}
          </div>
        </template>
      </section>
    </div>

    <!-- what is not a resource: one row to each -->
    <table v-if="others.length" class="apply-table">
      <tbody>
        <template v-for="item in others" :key="item.key">
          <tr v-if="state[item.key]" class="is-first" :data-apply-item="item.key">
            <td class="apply-check">
              <NCheckbox v-if="item.targets.length" v-model:checked="state[item.key].checked" />
            </td>
            <td>
              <div class="font-medium">{{ label(item) }}</div>
              <template v-if="item.kind === 'pool'">
                <div v-if="item.pool" class="pool-labels">
                  <span class="opacity-75">{{ item.pool.name }}</span>
                  <NTag
                    v-for="(value, key) in item.pool.selector"
                    :key="key"
                    size="small"
                    :bordered="false"
                    type="info"
                  >
                    {{ key }}={{ value }}
                  </NTag>
                </div>
                <div v-else class="opacity-75">{{ poolWhy(item) }}</div>
              </template>
              <div v-else class="opacity-75">{{ formatDecimal(item.recommended, 0) }}</div>
            </td>
            <template v-if="item.targets.length">
              <td>
                <NSelect
                  v-if="item.kind !== 'pool' && item.targets.length > 1"
                  v-model:value="state[item.key].field"
                  size="small"
                  :options="
                    item.targets.map(candidate => ({ label: fieldLabel(candidate.field), value: candidate.field }))
                  "
                  class="w-220px"
                />
                <span v-else>{{ fieldLabel(item.targets[0].field) }}</span>
              </td>
              <td class="opacity-75">{{ fieldText(picked(item).field, current[picked(item).field]) }}</td>
              <td class="font-medium">{{ fieldText(picked(item).field, picked(item).value) }}</td>
            </template>
            <td v-else colspan="3" class="opacity-75">{{ t('page.overprovision.applyPoolNone') }}</td>
          </tr>
          <tr v-if="item.kind === 'pool' && item.pool" class="note-row">
            <td></td>
            <td colspan="4" class="apply-note-cell">
              {{ t('page.overprovision.applyPoolNote', { labels: selectorText(item.pool.selector) }) }}
            </td>
          </tr>
        </template>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.apply {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.apply-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(420px, 1fr));
  gap: 10px;
}

.apply-card {
  padding: 8px 12px 10px;
  border: 1px solid rgba(128, 128, 128, 0.25);
  border-radius: 8px;
  font-size: 12px;
  line-height: 20px;
}

.apply-card-title {
  margin-bottom: 4px;
  font-size: 13px;
  font-weight: 600;
}

.apply-head,
.apply-row {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr) 84px 84px;
  align-items: center;
  column-gap: 8px;
  padding: 3px 0;
}

.apply-head {
  font-weight: 600;
  opacity: 0.7;
}

.apply-row {
  border-top: 1px solid rgba(128, 128, 128, 0.15);
}

.apply-note {
  margin: 2px 0 4px 32px;
  opacity: 0.75;
}

.apply-note.is-warn {
  color: #c77d0a;
  opacity: 1;
}

.apply-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  line-height: 20px;
}

.apply-table td {
  padding: 4px 8px;
  border-top: 1px solid rgba(128, 128, 128, 0.2);
  vertical-align: middle;
}

.apply-check {
  width: 24px;
}

.apply-table tr.note-row td {
  padding-top: 0;
  border-top-color: transparent;
}

.apply-note-cell {
  opacity: 0.75;
}

.pool-labels {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  margin-top: 2px;
}
</style>
