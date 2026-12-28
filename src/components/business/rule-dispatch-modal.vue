<script setup lang="ts">
import ReplicaGuardView from '@/components/business/replica-guard-view.vue';
import { computed, ref, watch } from 'vue';
import { NAlert, NButton, NModal, NSpace, NSpin, NTag } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import RuleCalculation from '@/components/business/rule-calculation.vue';
import { fetchGetModuleDispatch, fetchRunRuleDecision } from '@/service/api';
import { formatDateTime } from '@/utils/date';
import { formatResource, roundedResource, workedOut } from '@/utils/format';
import { inParens } from '@/utils/punctuation';
import { sourceWord } from '@/utils/source-tag';
import { stateStep, stateType } from '@/utils/rule-state';

import { reasonText } from '@/utils/reason';
import { versionText } from '@/utils/version-label';
import { useAuth } from '@/hooks/business/auth';

defineOptions({ name: 'RuleDispatchModal' });

/**
 * The dispatch detail of a module of the recommendation mode: the newest calculation field by field (what each figure is and what it rests on), what the mode of the module lets the
 * decision do, whether the newest recommendation took it, and what the operator did. One page, in the order a decision goes.
 */
interface Props {
  show: boolean;
  moduleId: number;
}
const props = defineProps<Props>();
const emit = defineEmits<{ 'update:show': [value: boolean]; changed: [] }>();
const { t } = useI18n();
const r = (key: string, named?: Record<string, unknown>) => t(`page.rule.${key}`, named ?? {});

const visible = computed({ get: () => props.show, set: value => emit('update:show', value) });
const loading = ref(false);
const running = ref(false);
const canCalculate = useAuth().hasAuth('forecast-actions:recommendations:calculate');
const failure = ref('');
const detail = ref<Api.Rule.Dispatch | null>(null);

async function load() {
  loading.value = true;
  failure.value = '';
  try {
    const { data, error } = await fetchGetModuleDispatch(props.moduleId);
    detail.value = data ?? null;
    if (!data) failure.value = (error as { message?: string } | null)?.message || r('loadFailed');
  } finally {
    loading.value = false;
  }
}

async function calculate() {
  running.value = true;
  try {
    const { error } = await fetchRunRuleDecision(props.moduleId);
    if (error) return;
    await load();
    emit('changed');
  } finally {
    running.value = false;
  }
}

watch(
  () => props.show,
  shown => {
    if (shown && props.moduleId) {
      detail.value = null;
      void load();
    }
  },
  { immediate: true }
);

const rule = computed(() => detail.value?.rule ?? null);
const followed = computed(() => detail.value?.decision_source === 'rule');

/** a figure of the recommendation: rounded for reading when the platform worked it out, as set otherwise */
const amount = (field: 'cpu' | 'memory', value: number, source: string) => {
  if (!(value > 0)) return '-';
  return workedOut(source) ? roundedResource(field, value) : formatResource(field, value);
};
const sourceName = (source: string) => {
  const word = sourceWord(source, Boolean(detail.value?.effective?.degraded));
  return word ? t(`page.forecast.recommendations.source_${word}`, word) : '-';
};

/** the steps a decision goes: the calculation, the recommendation that took it, the mode, the operator */
const steps = computed(() => {
  const d = detail.value;
  if (!d) return [];
  const reached = stateStep(d.state);
  return ['calculated', 'taken', 'mode', 'executed'].map((key, index) => ({
    key,
    done: followed.value && reached > index,
    label: r(`step_${key}`)
  }));
});
</script>

<template>
  <NModal v-model:show="visible" preset="card" :title="r('dispatchTitle')" class="w-980px max-w-95vw">
    <NSpin :show="loading">
      <div class="flex-col gap-12px">
        <NAlert v-if="failure" type="warning" :show-icon="false">{{ failure }}</NAlert>
        <template v-if="detail">
          <section class="sec">
            <div class="sec-title">{{ r('secSource') }}</div>
            <div class="kv">
              <span>{{ r('module') }}</span>
              <b>{{ detail.name }}</b>
              <span>{{ r('followsSource') }}</span>
              <span>
                <NTag size="small" :bordered="false" :type="followed ? 'info' : 'default'">
                  {{ r(`source_${detail.decision_source}`) }}
                </NTag>
              </span>
              <span>{{ r('mode') }}</span>
              <span>
                <NTag size="small" :bordered="false">{{ r(`mode_${detail.mode}`) }}</NTag>
              </span>
              <span>{{ r('state') }}</span>
              <span>
                <NTag size="small" :bordered="false" :type="stateType(detail.state)">
                  {{ r(`state_${detail.state}`) }}
                </NTag>
              </span>
            </div>
            <div class="note">{{ r(`modeEffect_${detail.mode}`) }}</div>
            <div class="note">{{ r(`stateNote_${detail.state}`) }}</div>
            <div v-if="detail.why" class="note warn">{{ reasonText(detail.why) }}</div>
          </section>

          <section class="sec">
            <ReplicaGuardView :guard="detail.replica_guard" />
            <RuleCalculation v-if="rule" :calculation="rule" :unavailable="detail.why" />
            <div v-else class="note">{{ r('noCalculation') }}</div>
          </section>

          <section class="sec">
            <div class="sec-title">{{ r('secPath') }}</div>
            <div class="steps">
              <span v-for="(step, index) in steps" :key="step.key" class="step" :class="{ done: step.done }">
                <i>{{ step.done ? '✓' : index + 1 }}</i>
                {{ step.label }}
              </span>
            </div>
            <div v-if="detail.effective" class="kv">
              <span>{{ r('recommendation') }}</span>
              <span>
                {{ versionText(detail.effective.version_label, detail.effective.version) }} ·
                {{ formatDateTime(detail.effective.created_at) }}
                <NTag
                  v-if="detail.effective.rule_decision_id"
                  size="small"
                  :bordered="false"
                  type="info"
                  class="ml-6px"
                >
                  {{ r('tookRule', { id: detail.effective.rule_decision_id }) }}
                </NTag>
              </span>
              <span>{{ r('replicas') }}</span>
              <span>
                {{ detail.effective.replicas_set ? detail.effective.replicas : '-' }}
                <span class="opacity-70">{{ inParens(sourceName(detail.effective.replicas_source)) }}</span>
              </span>
              <span>{{ r('cpuRequest') }}</span>
              <span>
                {{ amount('cpu', detail.effective.cpu_milli, detail.effective.cpu_source) }}
                <span class="opacity-70">{{ inParens(sourceName(detail.effective.cpu_source)) }}</span>
              </span>
              <span>{{ r('memoryRequest') }}</span>
              <span>
                {{ amount('memory', detail.effective.memory_bytes, detail.effective.memory_source) }}
                <span class="opacity-70">{{ inParens(sourceName(detail.effective.memory_source)) }}</span>
              </span>
            </div>
            <div v-else class="note">{{ r('noRecommendation') }}</div>

            <div class="sec-sub">{{ r('executions') }}</div>
            <table v-if="detail.executions.length" class="cmp">
              <thead>
                <tr>
                  <th>{{ r('time') }}</th>
                  <th>{{ r('action') }}</th>
                  <th>{{ r('fromTo') }}</th>
                  <th>{{ r('result') }}</th>
                  <th>{{ r('reason') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in detail.executions" :key="row.id">
                  <td>{{ formatDateTime(row.created_at) }}</td>
                  <td>{{ t(`page.forecast.executions.action_${row.action}`, row.action) }}</td>
                  <td>{{ row.current }} → {{ row.desired }}</td>
                  <td>{{ t(`page.forecast.recommendations.result_${row.result}`, row.result) }}</td>
                  <td>{{ reasonText(row.reason) || '-' }}</td>
                </tr>
              </tbody>
            </table>
            <div v-else class="note">{{ r('noExecutions') }}</div>
          </section>
        </template>
        <NSpace justify="end">
          <NButton v-if="canCalculate" size="small" :loading="running" @click="calculate">{{ r('calculate') }}</NButton>
          <NButton size="small" @click="visible = false">{{ t('common.close') }}</NButton>
        </NSpace>
      </div>
    </NSpin>
  </NModal>
</template>

<style scoped>
.sec {
  border: 1px solid rgba(128, 128, 128, 0.25);
  border-radius: 8px;
  padding: 10px 12px;
}
.sec-title {
  font-weight: 600;
  margin-bottom: 6px;
}
.sec-sub {
  font-weight: 600;
  margin: 10px 0 4px;
}
.kv {
  display: grid;
  grid-template-columns: max-content 1fr max-content 1fr;
  gap: 4px 14px;
  align-items: center;
  font-size: 13px;
}
.kv > span:nth-child(odd) {
  opacity: 0.7;
}
.note {
  margin-top: 6px;
  font-size: 12px;
  line-height: 20px;
  opacity: 0.8;
}
.note.warn {
  color: var(--warning-color, #f0a020);
  opacity: 1;
}
.note.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  white-space: pre-wrap;
  word-break: break-all;
}
.cmp {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.cmp th,
.cmp td {
  padding: 5px 8px;
  border-top: 1px solid rgba(128, 128, 128, 0.2);
  text-align: left;
}
.cmp th {
  border-top: 0;
  opacity: 0.75;
  font-weight: 600;
}
.cmp .strong {
  font-weight: 600;
}
.steps {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
  margin-bottom: 8px;
}
.step {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  opacity: 0.55;
  font-size: 13px;
}
.step.done {
  opacity: 1;
}
.step i {
  display: inline-flex;
  width: 18px;
  height: 18px;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  border: 1px solid currentColor;
  font-style: normal;
  font-size: 11px;
}
</style>
