<script setup lang="ts">
import SnapshotBasis from '@/components/business/snapshot-basis.vue';
import IconTooltip from '@/components/common/icon-tooltip.vue';
import { sourceWord } from '@/utils/source-tag';
import AssistantEntry from '@/components/business/assistant-entry.vue';
import { computed, ref, watch } from 'vue';
import { NAlert, NModal, NSpin, NTable, NTag } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import ResourceClassTag from '@/components/business/resource-class-tag.vue';
import { fetchModuleState } from '@/service/api';
import { formatDateTime } from '@/utils/date';
import {
  type ReportWords,
  basisRows,
  decisionKey,
  decisionWays,
  operatorState,
  replicaFacts,
  resourceFormula,
  degradedRows,
  inForce,
  fieldValue,
  protectionLine,
  replicasLine,
  stateBasis
} from '@/utils/module-report';
import type { AskItem } from '@/utils/ask-prompt';
import { MODULE_STATE_TYPE } from '@/utils/module-state';
import { reasonText, scalingActionText } from '@/utils/reason';
import AskField from '@/components/business/ask-field.vue';

defineOptions({ name: 'ModuleStateModal' });

/**
 * One window for a module: its state and what the judgement rests on, every figure that fell back and why, the way that decides it with the figures it is made of and a worked
 * line, the replicas that run next to the ones asked for, and what the operator did last. All of it is the platform's report of what is stored.
 */
const props = defineProps<{ moduleId: number | null }>();
const emit = defineEmits<{ close: [] }>();
const { t, te, locale } = useI18n();

const loading = ref(false);
const report = ref<Api.Forecast.ModuleReport | null>(null);

const words = computed<ReportWords>(() => ({
  say: (key, named) => t(`page.moduleState.${key}`, named ?? {}),
  said: text => reasonText(text),
  time: value => (value ? formatDateTime(value) : '-')
}));
// the lines are written again when the language changes
const written = computed(() => {
  const r = report.value;
  if (!r || !locale.value) return null;
  const w = words.value;
  return {
    why: stateBasis(r, w),
    degraded: degradedRows(r, w),
    basis: basisRows(r, w),
    replicas: replicasLine(r, w.say),
    ways: decisionWays(r),
    facts: replicaFacts(r, w),
    protection: protectionLine(r, w.say),
    resources: r.fields
      .filter(f => f.field !== 'replicas')
      .map(f => ({
        key: f.field,
        name: w.say(`field_${f.field}`),
        value: inForce(f, w.say),
        amount: f.set ? fieldValue(f.field, f.value, w.say, f.source) : w.say('keptOriginal'),
        origin: f.set ? w.say('from_' + sourceWord(f.source, Boolean(f.code))) : '—',
        formula: resourceFormula(r, f.field, w)
      }))
  };
});
const decision = computed(() => decisionKey(report.value?.decision_mode ?? ''));
/** the ways of deciding, the basis and the replica figures each raise their own question (see utils/ask-prompt) */
const wayInForce = computed(() =>
  t('page.assistant.ctx_decision', { way: t(`page.forecast.modules.decision_${decision.value}`) })
);
const BASIS_KIND: Record<string, AskItem['kind']> = {
  forecast: 'metric',
  rule: 'metric',
  periods: 'strategy',
  triggers: 'strategy',
  fixed: 'setting'
};
const basisKind = computed(() => BASIS_KIND[report.value?.basis.kind ?? ''] ?? 'runtime');
/** the replicas asked for and the ready ones, when they differ */
const replicaGap = computed(() => {
  const r = report.value?.replicas;
  if (!r?.applies || !r.set || r.ready === undefined || r.ready === null || r.ready === r.value) return null;
  return { target: r.value, ready: r.ready };
});
function factAsk(fact: { key: string; value: string }) {
  const gap = fact.key !== 'current' && replicaGap.value;
  if (gap) return { kind: 'runtime' as const, variant: 'replicaGap' as const, params: gap, missing: false };
  const kind = fact.key === 'target' ? ('metric' as const) : ('runtime' as const);
  return { kind, variant: undefined, params: undefined, missing: fact.value === t('page.moduleState.unknown') };
}
/** what stands out in this window, as questions to start with */
function starters() {
  const r = report.value;
  const w = written.value;
  if (!r || !w) return [];
  const out: string[] = [];
  if (!w.ways.some(item => item.on)) out.push(t('page.assistant.start_noWay'));
  if (w.degraded.length) {
    const fields = w.degraded.map(row => row.field).join(t('page.moduleState.join'));
    out.push(t('page.assistant.start_degraded', { fields }));
  }
  if (replicaGap.value) out.push(t('page.assistant.start_replicaGap', replicaGap.value));
  if (r.run_mode === 'auto' && r.replicas.applies && (r.operator_offline || !r.operator_seen_at))
    out.push(t('page.assistant.start_operator'));
  return out;
}
const resultText = (result: string) => {
  const key = `page.forecast.recommendations.result_${result}`;
  return te(key) ? t(key) : result;
};
const operatorLine = computed(() => {
  const r = report.value;
  if (!r) return '';
  const e = r.operator;
  const last = e
    ? t('page.moduleState.operatorLine', {
        at: formatDateTime(e.created_at),
        action: locale.value === 'zh-CN' ? scalingActionText(e.action) : e.action,
        from: e.current,
        to: e.desired,
        result: resultText(e.result),
        reason: reasonText(e.reason) || '-'
      })
    : '';
  return operatorState(r, words.value, last);
});

async function load(id: number) {
  loading.value = true;
  report.value = null;
  const { data } = await fetchModuleState(id);
  if (props.moduleId === id) {
    report.value = data || null;
    loading.value = false;
  }
}

watch(
  () => props.moduleId,
  id => {
    if (id) load(id);
  }
);
</script>

<template>
  <NModal
    :show="Boolean(moduleId)"
    preset="card"
    :title="t('page.moduleState.title', { name: report?.name ?? '' })"
    class="w-960px max-w-95vw"
    @update:show="value => !value && emit('close')"
  >
    <template #header-extra>
      <AssistantEntry
        topic="state"
        class="mr-8px"
        :module-id="moduleId"
        :module-name="report?.name"
        :starters="starters"
      />
    </template>
    <NSpin :show="loading">
      <div class="max-h-70vh min-h-200px flex-col gap-14px overflow-y-auto pr-4px text-13px leading-22px">
        <template v-if="report && written">
          <section class="flex-col gap-6px">
            <div class="state-grid">
              <div>
                <span>{{ words.say('stateLabel') }}</span>
                <NTag :bordered="false" size="small" :type="MODULE_STATE_TYPE[report.state]">
                  {{ words.say('state_' + report.state) }}
                </NTag>
              </div>
              <div>
                <span>
                  {{ words.say('runLabel') }}
                  <IconTooltip :desc="words.say('effect_' + report.run_mode)" />
                </span>
                <b>{{ words.say('runMode_' + report.run_mode) }}</b>
              </div>
              <div>
                <span>{{ words.say('decisionLabel') }}</span>
                <b>{{ t(`page.forecast.modules.decision_${decision}`) }}</b>
              </div>
              <div v-if="report.replicas.applies">
                <span>{{ words.say('autoPolicy') }}</span>
                <b>{{ t(report.run_mode === 'auto' ? 'common.enabled' : 'common.disabled') }}</b>
              </div>
              <div>
                <span>{{ words.say('actionLabel') }}</span>
                <b>
                  {{
                    report.operator
                      ? locale === 'zh-CN'
                        ? scalingActionText(report.operator.action)
                        : report.operator.action
                      : '—'
                  }}
                </b>
              </div>
            </div>
            <span v-if="report.recommendation" class="opacity-70">
              {{
                t('page.moduleState.computed', {
                  at: formatDateTime(report.recommendation.computed_at),
                  until: formatDateTime(report.recommendation.valid_until)
                })
              }}
            </span>
            <SnapshotBasis
              v-if="report.snapshot_need"
              :need="report.snapshot_need"
              :version="report.outdated ? undefined : report.recommendation?.version"
              :label="report.recommendation?.version_label"
              :guard="report.replica_guard"
            />
            <div>{{ written.why }}</div>
            <NAlert v-if="report.operator_offline" type="warning" :show-icon="false">
              {{
                t('page.moduleState.operatorAway', {
                  at: report.operator_seen_at ? formatDateTime(report.operator_seen_at) : t('page.moduleState.never')
                })
              }}
            </NAlert>
            <NAlert v-if="report.outdated" type="warning" :show-icon="false">
              {{
                t('page.moduleState.outdated', {
                  old: t(`page.forecast.modules.decision_${decisionKey(report.recommendation?.decision_mode ?? '')}`),
                  now: t(`page.forecast.modules.decision_${decision}`)
                })
              }}
            </NAlert>
          </section>

          <section class="flex-col gap-6px" data-decision-ways>
            <div class="sec-title">{{ t('page.moduleState.waysTitle') }}</div>
            <div class="flex flex-wrap gap-x-20px gap-y-6px">
              <span v-for="item in written.ways" :key="item.way" class="inline-flex items-center gap-6px">
                {{ t(`page.moduleState.way_${item.way}`) }}
                <AskField
                  topic="state"
                  :module-id="moduleId"
                  :module-name="report?.name"
                  kind="strategy"
                  :variant="item.on ? 'on' : 'off'"
                  :label="t(`page.moduleState.way_${item.way}`)"
                  :value="item.on ? t('page.moduleState.wayOn') : t('page.moduleState.wayOff')"
                  :context="[wayInForce]"
                />
                <NTag size="small" :bordered="false" :type="item.on ? 'success' : 'default'">
                  {{ item.on ? t('page.moduleState.wayOn') : t('page.moduleState.wayOff') }}
                </NTag>
              </span>
            </div>
            <NAlert v-if="!written.ways.some(item => item.on)" type="warning" :show-icon="false" data-no-way>
              {{ t('page.moduleState.noWay') }}
            </NAlert>
          </section>

          <section v-if="written.degraded.length" class="flex-col gap-6px">
            <div class="sec-title">{{ t('page.moduleState.degradedTitle') }}</div>
            <NTable size="small" :single-line="false">
              <thead>
                <tr>
                  <th>{{ t('page.moduleState.colField') }}</th>
                  <th>{{ t('page.moduleState.colReason') }}</th>
                  <th>{{ t('page.moduleState.colCondition') }}</th>
                  <th>{{ t('page.moduleState.colUsing') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in written.degraded" :key="row.key">
                  <td class="whitespace-nowrap">
                    <span class="inline-flex items-center gap-6px">
                      {{ row.field }}
                      <AskField
                        topic="state"
                        :module-id="moduleId"
                        :module-name="report?.name"
                        kind="runtime"
                        variant="degraded"
                        :label="row.field"
                        :value="row.reason"
                        :context="[row.condition, `${t('page.moduleState.colUsing')} ${row.using}`]"
                      />
                    </span>
                  </td>
                  <td>
                    {{ row.reason }}
                    <div v-if="row.note" class="opacity-65">{{ row.note }}</div>
                  </td>
                  <td>{{ row.condition }}</td>
                  <td>{{ row.using }}</td>
                </tr>
              </tbody>
            </NTable>
            <div v-if="report.degradation" class="opacity-75">
              {{
                t(report.degradation.need_cycles ? 'page.moduleState.episode' : 'page.moduleState.episodeNext', {
                  since: report.degradation.since ? formatDateTime(report.degradation.since) : '-',
                  healthy: report.degradation.healthy_cycles,
                  need: report.degradation.need_cycles
                })
              }}
            </div>
          </section>
          <div v-if="report.run.failures > 0" class="opacity-75">
            {{
              t('page.moduleState.failures', {
                n: report.run.failures,
                last: report.run.last_success_at ? formatDateTime(report.run.last_success_at) : '-',
                error: reasonText(report.run.last_error) || '-'
              })
            }}
          </div>
          <div v-if="report.oom" class="opacity-75">
            {{ t('page.moduleState.oom', { why: reasonText(report.oom.reason) }) }}
          </div>

          <section class="flex-col gap-6px">
            <div class="sec-title">{{ t('page.moduleState.basisTitle') }}</div>
            <div class="opacity-75">{{ t(`page.moduleState.basisHow_${report.basis.kind}`) }}</div>
            <NTable v-if="written.basis.length" size="small" :single-line="false">
              <tbody>
                <tr v-for="(row, i) in written.basis" :key="i">
                  <td class="w-200px">
                    <span class="inline-flex items-center gap-6px">
                      {{ row.label }}
                      <AskField
                        v-if="row.ask"
                        topic="state"
                        :module-id="moduleId"
                        :module-name="report?.name"
                        :kind="basisKind"
                        :variant="basisKind === 'strategy' ? 'on' : undefined"
                        :label="row.label"
                        :value="row.value"
                        :context="[wayInForce]"
                      />
                    </span>
                  </td>
                  <td class="break-all">{{ row.value }}</td>
                </tr>
              </tbody>
            </NTable>
          </section>

          <section class="flex-col gap-6px">
            <div class="sec-title">{{ t('page.moduleState.replicasTitle') }}</div>
            <div class="font-medium">{{ written.replicas }}</div>
            <NTable v-if="written.facts.length" size="small" :single-line="false" data-replica-facts>
              <thead>
                <tr>
                  <th class="w-160px">{{ t('page.moduleState.factItem') }}</th>
                  <th class="w-120px">{{ t('page.moduleState.factValue') }}</th>
                  <th>{{ t('page.moduleState.factBasis') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="fact in written.facts" :key="fact.key">
                  <td>
                    <span class="inline-flex items-center gap-6px">
                      {{ fact.label }}
                      <AskField
                        topic="state"
                        :module-id="moduleId"
                        :module-name="report?.name"
                        v-bind="factAsk(fact)"
                        :label="fact.label"
                        :value="fact.value"
                        :context="[fact.basis]"
                      />
                    </span>
                  </td>
                  <td>
                    <b>{{ fact.value }}</b>
                  </td>
                  <td>{{ fact.basis }}</td>
                </tr>
              </tbody>
            </NTable>
            <div v-if="written.protection" class="opacity-75">
              {{ t('page.moduleState.protection', { line: written.protection }) }}
            </div>
            <div v-if="report.replicas.applies" class="flex flex-wrap items-center gap-10px" data-operator-state>
              <template v-if="report.operator && report.run_mode === 'auto'">
                <span>Operator · {{ formatDateTime(report.operator.created_at) }}</span>
                <b>{{ report.operator.current }} → {{ report.operator.desired }}</b>
                <NTag size="small" :bordered="false">{{ resultText(report.operator.result) }}</NTag>
                <IconTooltip>
                  <div class="max-w-420px">{{ operatorLine }}</div>
                </IconTooltip>
              </template>
              <span v-else>{{ operatorLine }}</span>
              <AskField
                topic="state"
                kind="runtime"
                variant="operator"
                :module-id="moduleId"
                :module-name="report?.name"
                label="Operator"
                :value="operatorLine"
              />
            </div>
          </section>

          <section class="flex-col gap-6px">
            <div class="sec-title">{{ t('page.moduleState.resourcesTitle') }}</div>
            <NTable size="small">
              <thead>
                <tr>
                  <th>{{ words.say('colField') }}</th>
                  <th>{{ words.say('valueLabel') }}</th>
                  <th>{{ words.say('sourceLabel') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in written.resources" :key="row.key">
                  <td>
                    {{ row.name }}
                    <AskField
                      topic="state"
                      :module-id="moduleId"
                      :module-name="report?.name"
                      kind="metric"
                      variant="resource"
                      :label="row.name"
                      :value="row.value"
                      :context="[row.formula]"
                    />
                  </td>
                  <td>
                    <b>{{ row.amount }}</b>
                  </td>
                  <td>
                    <NTag size="small" :bordered="false">{{ row.origin }}</NTag>
                    <IconTooltip v-if="row.formula">
                      <div class="max-w-460px whitespace-pre-wrap font-mono">{{ row.formula }}</div>
                    </IconTooltip>
                  </td>
                </tr>
              </tbody>
            </NTable>
            <ResourceClassTag :value="report.class" explain />
          </section>
        </template>
      </div>
    </NSpin>
  </NModal>
</template>

<style scoped>
section {
  font-variant-numeric: tabular-nums;
}
section + section {
  border-top: 1px solid var(--panel-edge);
  padding-top: 12px;
}
.state-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 10px;
  background: var(--panel-inset);
  padding: 12px;
  border-radius: 8px;
  border: 1px solid var(--panel-edge);
}
.state-grid > div {
  display: grid;
  justify-items: start;
  gap: 5px;
}
.state-grid > div > span:first-child {
  color: var(--panel-muted);
  font-size: 12px;
}
.sec-title {
  font-weight: 600;
}
</style>
