<script setup lang="ts">
import { computed } from 'vue';
import { NTag } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import { formatCpuMilli, formatMemoryBytes } from '@/utils/format';
import { reasonText } from '@/utils/reason';
import { directionOf, sourceType } from '@/utils/source-tag';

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

interface Detail {
  cpu?: Field;
  memory?: Field;
  gpu?: Field;
  replicas?: Field;
  need?: Api.Forecast.NeedDetail;
  degraded?: Record<string, string>;
  degrade_notes?: Record<string, string>;
  rule?: { replicas_first?: boolean };
}

const props = defineProps<{ detail: Detail }>();
const { t } = useI18n();

type Resource = 'replicas' | 'cpu' | 'memory' | 'gpu';

const amount = (resource: Resource, value: number) => {
  if (resource === 'cpu') return formatCpuMilli(value);
  if (resource === 'memory') return formatMemoryBytes(value);
  return String(value);
};

const needOf = (resource: Resource) => {
  const need = props.detail.need;
  if (!need || resource === 'gpu') return undefined;
  if (resource === 'cpu') return need.cpu_milli;
  if (resource === 'memory') return need.memory_bytes;
  return need.replicas;
};

const cards = computed(() =>
  (['replicas', 'cpu', 'memory', 'gpu'] as const).flatMap(resource => {
    const field = props.detail[resource];
    const code = props.detail.degraded?.[resource];
    if (!field || (resource === 'gpu' && !field.set && !code)) return [];
    const need = needOf(resource);
    const current = need?.current ?? 0;
    const flags: Array<{ text: string; type: 'warning' | 'error' | 'info' }> = [];
    if (code) flags.push({ text: t(`page.forecast.fallbacks.reason_${code}`, code), type: 'error' });
    if (field.clamped) flags.push({ text: t('page.forecast.explain.clamped'), type: 'warning' });
    if (field.floored) flags.push({ text: t('page.forecast.explain.floored'), type: 'error' });
    if (field.floor_capped) flags.push({ text: t('page.forecast.explain.floorCapped'), type: 'error' });
    if (need?.held) flags.push({ text: t('page.forecast.recommendations.specHeld'), type: 'info' });
    return [
      {
        resource,
        source: field.source,
        flags,
        current: current > 0 ? amount(resource, current) : '-',
        decided: field.set ? amount(resource, field.value) : t('page.forecast.recommendations.keepOriginal'),
        direction: field.set ? directionOf(current, field.value) : '',
        needed: need && need.needed > 0 && need.needed !== field.value ? amount(resource, need.needed) : '',
        algorithm: field.source === 'algorithm' ? (field.detail ?? '') : '',
        note: code ? reasonText(props.detail.degrade_notes?.[resource]) : '',
        reason: reasonText(field.reason)
      }
    ];
  })
);

/**
 * Whether a result of the fixed formula changes both the replicas and the Pod: each was worked out with the other as it
 * runs now, so they are two ways to the same end and not one change.
 */
const twoWays = computed(() => {
  const { rule, replicas, cpu, memory } = props.detail;
  const running = props.detail.need?.replicas.current ?? 0;
  if (!rule || rule.replicas_first || !replicas?.set || !(cpu?.set || memory?.set)) return false;
  return running > 0 && replicas.value !== running;
});

/** what the need was worked out from names the figure that differs from the decision */
const neededLabel = computed(() => {
  const basis = props.detail.need?.basis;
  return basis ? t(`page.forecast.need.needed_${basis}`) : '';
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
    <div v-if="detail.rule?.replicas_first" class="one-way">{{ t('page.forecast.explain.replicasFirst') }}</div>
    <div v-else-if="twoWays" class="one-way">{{ t('page.forecast.explain.twoWays') }}</div>
    <div class="cards">
      <div v-for="card in cards" :key="card.resource" class="card" :class="`is-${card.direction || 'none'}`">
        <div class="flex flex-wrap items-center gap-6px">
          <span class="font-semibold">{{ t(`page.forecast.explain.field_${card.resource}`) }}</span>
          <NTag size="small" :bordered="false" :type="sourceType(card.source)">
            {{ t(`page.forecast.recommendations.source_${card.source}`, card.source) }}
          </NTag>
          <NTag v-for="flag in card.flags" :key="flag.text" size="small" :bordered="false" :type="flag.type">
            {{ flag.text }}
          </NTag>
        </div>
        <div class="figures">
          <span class="now">
            <small>{{ t('page.forecast.need.current') }}</small>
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
        <div v-if="card.reason" class="why" :title="card.reason">{{ card.reason }}</div>
      </div>
    </div>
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
/* a long formula is written out in full below: the card keeps its first lines */
.why {
  display: -webkit-box;
  overflow: hidden;
  font-size: 12px;
  line-height: 18px;
  opacity: 0.75;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}
.one-way {
  padding: 8px 12px;
  border-radius: 6px;
  background: rgba(32, 128, 240, 0.1);
  font-size: 13px;
}
</style>
