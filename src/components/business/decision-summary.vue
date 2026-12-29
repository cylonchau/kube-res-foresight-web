<script setup lang="ts">
import { computed } from 'vue';
import { NTable, NTag } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import { formatCpuMilli, formatMemoryBytes, roundedResource, workedOut } from '@/utils/format';
import { reasonText } from '@/utils/reason';
import { directionOf, sourceType, sourceWord } from '@/utils/source-tag';
import { spanOf } from '@/utils/module-report';
import { type BasisDetail, caliberText, sourceOfDecision, windowText } from '@/utils/recommendation-basis';
import { inParens } from '@/utils/punctuation';
import { appliedGuard, parseReplicaCalc } from '@/utils/replica-calc';
import ReplicaCalcView from '@/components/business/replica-calc-view.vue';

defineOptions({ name: 'DecisionSummary' });

/**
 * What a recommendation decided, one card per resource, ahead of the calculation behind it: what runs now, what was decided,
 * what was worked out as needed when that differs, where the figure comes from and why.
 */
interface Field {
  set: boolean;
  value: number;
  source: string;
  reason: string;
  detail?: string;
  clamped?: boolean;
  floored?: boolean;
  floor_capped?: boolean;
}

interface Detail extends BasisDetail {
  replica_guard?: Api.Rule.ReplicaGuard;
  cpu?: Field;
  memory?: Field;
  gpu?: Field;
  replicas?: Field;
  need?: Api.Forecast.NeedDetail;
  degraded?: Record<string, string>;
  degrade_notes?: Record<string, string>;
  rule?: {
    replicas_taken?: boolean;
    replicas_first?: boolean;
    calculation?: { caliber?: string; period?: string; replicas_plan?: string } | null;
  };
}

const props = defineProps<{ detail: Detail }>();
const { t } = useI18n();

type Resource = 'replicas' | 'cpu' | 'memory' | 'gpu';

/** a figure as it is set */
const amount = (resource: Resource, value: number) => {
  if (resource === 'cpu') return formatCpuMilli(value);
  if (resource === 'memory') return formatMemoryBytes(value);
  return String(value);
};
/** a figure the platform worked out, rounded for reading */
const rounded = (resource: Resource, value: number) =>
  resource === 'cpu' || resource === 'memory' ? roundedResource(resource, value) : String(value);
const decidedText = (resource: Resource, value: number, source: string) =>
  workedOut(source) ? rounded(resource, value) : amount(resource, value);

const needOf = (resource: Resource) => {
  const need = props.detail.need;
  if (!need || resource === 'gpu') return undefined;
  if (resource === 'cpu') return need.cpu_milli;
  if (resource === 'memory') return need.memory_bytes;
  return need.replicas;
};

const guard = computed(() =>
  props.detail.replicas?.source === 'rule' ? appliedGuard(props.detail.replica_guard)?.g : undefined
);
const runningReplicas = computed(() => guard.value?.current || props.detail.need?.replicas.current || 0);
const cards = computed(() =>
  (['replicas', 'cpu', 'memory', 'gpu'] as const).flatMap(resource => {
    const field = props.detail[resource];
    const code = props.detail.degraded?.[resource];
    if (!field || (resource === 'gpu' && !field.set && !code)) return [];
    const need = needOf(resource);
    const current = resource === 'replicas' ? runningReplicas.value : (need?.current ?? 0);
    const flags: Array<{ text: string; type: 'warning' | 'error' | 'info' }> = [];
    if (code) flags.push({ text: t(`page.forecast.fallbacks.reason_${code}`, code), type: 'error' });
    if (field.clamped) flags.push({ text: t('page.forecast.explain.clamped'), type: 'warning' });
    if (field.floored) flags.push({ text: t('page.forecast.explain.floored'), type: 'error' });
    if (field.floor_capped) flags.push({ text: t('page.forecast.explain.floorCapped'), type: 'error' });

    return [
      {
        resource,
        source: sourceWord(field.source, Boolean(code)),
        held: need?.held,
        flags,
        current: current > 0 ? amount(resource, current) : '-',
        decided: field.set
          ? decidedText(resource, field.value, field.source)
          : t('page.forecast.recommendations.keepOriginal'),
        direction: field.set ? directionOf(current, field.value) : '',
        needed: need && need.needed > 0 && need.needed !== field.value ? rounded(resource, need.needed) : '',
        algorithm: field.source === 'algorithm' ? (field.detail ?? '') : '',
        note: code
          ? reasonText(props.detail.degrade_notes?.[resource])
          : sourceWord(field.source, false) === 'module_default'
            ? t('page.forecast.recommendations.moduleDefaultWhy')
            : '',
        reason: reasonText(field.reason)
      }
    ];
  })
);

/** where the result comes from, on what basis and over which stretch of time */
const word = (key: string, named?: Record<string, unknown>) => t(`page.forecast.recommendations.${key}`, named ?? {});
const basis = computed(() => {
  const mode = sourceOfDecision(props.detail.decision_mode);
  if (!mode) return [];
  return [
    { label: word('from'), value: word(`from_${mode}`) },
    { label: word('caliber'), value: caliberText(mode, props.detail, word) },
    { label: word('window'), value: windowText(mode, props.detail, word) }
  ];
});

/** why figures did not come the way that should decide them: the reason, the condition that makes it, what was seen, and what holds */
const degraded = computed(() => {
  const policy = props.detail.policy ?? {};
  const named = {
    ttl: spanOf(policy.ttl_seconds ?? 0, (key, p) => t(`page.moduleState.${key}`, p ?? {})),
    score: policy.min_score ?? '-',
    seasons: policy.min_seasons ?? '-',
    minutes: policy.rule_max_age_minutes ?? 30
  };
  return Object.entries(props.detail.degraded ?? {}).map(([resource, code]) => {
    const field = props.detail[resource as Resource];
    return {
      resource,
      field: t(`page.forecast.explain.field_${resource}`, resource),
      reason: t(`page.forecast.fallbacks.reason_${code}`, code),
      // the conditions that count cycles of a recovery are said by the note, which has the figures
      condition: code === 'recovering' ? '-' : t(`page.moduleState.condition_${code}`, named),
      evidence: reasonText(props.detail.degrade_notes?.[resource]) || '-',
      using: field?.set
        ? `${decidedText(resource as Resource, field.value, field.source)}${inParens(t(`page.forecast.recommendations.source_${field.source}`, field.source))}`
        : t('page.forecast.recommendations.keepOriginal')
    };
  });
});

/**
 * Whether a result of the fixed formula changes both the replicas and the Pod: each was worked out with the other as it
 * runs now, so they are two ways to the same end and not one change.
 */
const twoWays = computed(() => {
  const { rule, replicas, cpu, memory } = props.detail;
  const running = runningReplicas.value;
  if (!rule || rule.replicas_first || !replicas?.set || !(cpu?.set || memory?.set)) return false;
  return running > 0 && replicas.value !== running;
});

/** how the replicas of a result of the fixed formula were worked out, when the platform kept it with the result */
const replicaCalc = computed(() => parseReplicaCalc(props.detail.rule?.calculation?.replicas_plan));

/** what the need was worked out from names the figure that differs from the decision */
const neededLabel = computed(() => {
  const from = props.detail.need?.basis;
  return from ? t(`page.forecast.need.needed_${from}`) : '';
});
const currentFrom = computed(() => {
  const from = props.detail.need?.current_from;
  return from ? t(`page.forecast.explain.currentFrom_${from}`) : '';
});
</script>

<template>
  <section class="flex flex-col gap-8px">
    <div class="flex flex-wrap items-baseline gap-10px">
      <span class="text-15px font-semibold">{{ t('page.forecast.explain.summary') }}</span>
      <span v-if="currentFrom" class="text-12px opacity-70">{{ currentFrom }}</span>
    </div>
    <div v-if="basis.length" class="flex flex-wrap gap-x-24px gap-y-4px text-13px" data-decision-basis>
      <span v-for="item in basis" :key="item.label">
        <span class="opacity-65">{{ item.label }}</span>
        <b class="ml-6px">{{ item.value }}</b>
      </span>
    </div>
    <div v-if="degraded.length" class="overflow-x-auto" data-degraded-why>
      <div class="mb-4px text-13px font-semibold text-error">{{ t('page.forecast.explain.degradedWhy') }}</div>
      <NTable size="small" :single-line="false">
        <thead>
          <tr>
            <th>{{ t('page.forecast.explain.degradedItem') }}</th>
            <th>{{ t('page.forecast.explain.degradedReason') }}</th>
            <th>{{ t('page.forecast.explain.degradedCondition') }}</th>
            <th>{{ t('page.forecast.explain.degradedEvidence') }}</th>
            <th>{{ t('page.forecast.explain.degradedUsing') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in degraded" :key="row.resource">
            <td>{{ row.field }}</td>
            <td>{{ row.reason }}</td>
            <td>{{ row.condition }}</td>
            <td>{{ row.evidence }}</td>
            <td>{{ row.using }}</td>
          </tr>
        </tbody>
      </NTable>
    </div>
    <div v-if="detail.rule?.replicas_first" class="one-way">{{ t('page.forecast.explain.replicasFirst') }}</div>
    <div v-else-if="twoWays" class="one-way">{{ t('page.forecast.explain.twoWays') }}</div>
    <div class="cards">
      <div v-for="card in cards" :key="card.resource" class="card" :class="`is-${card.direction || 'none'}`">
        <div class="flex flex-wrap items-center gap-6px">
          <span class="font-semibold">{{ t(`page.forecast.explain.field_${card.resource}`) }}</span>
          <NTag size="small" :bordered="false" :type="sourceType(card.source)">
            {{ t(`page.forecast.recommendations.source_${card.source}`, card.source) }}
          </NTag>
          <IconTooltip v-if="card.held">{{ t('page.forecast.need.heldHelp') }}</IconTooltip>
          <NTag v-for="flag in card.flags" :key="flag.text" size="small" :bordered="false" :type="flag.type">
            {{ flag.text }}
          </NTag>
        </div>
        <div class="figures">
          <span class="now">
            <small>
              {{
                card.resource === 'replicas' && guard?.current
                  ? t('page.forecast.replicaCalc.sample')
                  : t('page.forecast.need.current')
              }}
            </small>
            <b>{{ card.current }}</b>
          </span>
          <span class="arrow">{{ card.direction === 'up' ? '↗' : card.direction === 'down' ? '↘' : '→' }}</span>
          <span class="next">
            <small>{{ t('page.forecast.explain.decided') }}</small>
            <b>{{ card.decided }}</b>
          </span>
        </div>
        <div v-if="card.needed" class="text-12px">{{ neededLabel }} · {{ card.needed }}</div>
        <div v-if="card.algorithm" class="text-12px">
          {{ t('page.forecast.modules.algorithm') }} · {{ card.algorithm }}
        </div>
        <div v-if="card.note" class="text-12px leading-18px text-error">{{ card.note }}</div>
        <div v-if="card.reason" class="why">{{ card.reason }}</div>
      </div>
    </div>
    <ReplicaCalcView
      v-if="replicaCalc && detail.rule?.replicas_taken !== false"
      :calc="replicaCalc"
      :guard="guard"
      :decided="detail.replicas?.set ? detail.replicas.value : null"
    />
  </section>
</template>

<style scoped>
.cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: 10px;
}
.card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid rgba(128, 128, 128, 0.25);
  border-left: 4px solid rgba(128, 128, 128, 0.45);
  border-radius: 8px;
}
.card.is-up {
  border-left-color: #f0a020;
  background: rgba(240, 160, 32, 0.07);
}
.card.is-down {
  border-left-color: #18a058;
  background: rgba(24, 160, 88, 0.07);
}
.card.is-same {
  border-left-color: #2080f0;
  background: rgba(32, 128, 240, 0.06);
}
.figures {
  display: flex;
  align-items: flex-end;
  gap: 12px;
}
.figures span {
  display: flex;
  flex-direction: column;
}
.figures small {
  font-size: 12px;
  opacity: 0.65;
}
.figures .now b {
  font-size: 16px;
  font-weight: 500;
  opacity: 0.8;
}
.figures .next b {
  font-size: 22px;
  line-height: 28px;
}
.figures .arrow {
  font-size: 20px;
  line-height: 28px;
}
/* the formula is written out in full: nothing is cut off, a long line wraps */
.why {
  font-size: 12px;
  line-height: 18px;
  opacity: 0.8;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
.one-way {
  padding: 8px 12px;
  border-radius: 6px;
  background: rgba(32, 128, 240, 0.1);
  font-size: 13px;
}
</style>
