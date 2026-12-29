<script setup lang="ts">
import { computed } from 'vue';
import { NTable, NTag } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import IconTooltip from '@/components/common/icon-tooltip.vue';
import { formatDateTime } from '@/utils/date';
import { amountText } from '@/utils/amount';
import { spanOf } from '@/utils/module-report';
import { type ReplicaCalc, appliedGuard, exactNeed, replicaWhy } from '@/utils/replica-calc';

defineOptions({ name: 'ReplicaCalcView' });

/**
 * How the replicas of a decision of the recommendation mode were worked out, written in full: the percentile it rests on, the three counts (what runs, what the use asks for, what
 * was decided), what each resource asked for with the figures that went into it, why the count is what it is, and the settings that held it. Nothing is cut short.
 */
const props = defineProps<{ guard?: Api.Rule.ReplicaGuard; calc: ReplicaCalc; decided: number | null }>();
const { t } = useI18n();
const p = (key: string, named?: Record<string, unknown>) => t(`page.forecast.replicaCalc.${key}`, named ?? {});

const plan = computed(() => props.calc.plan);
const resourceName = (resource: string) => t(`page.forecast.explain.field_${resource}`, resource);
const asResource = (resource: string) => (resource === 'memory' ? 'memory' : 'cpu');
const amount = (resource: string, value: number) => amountText(asResource(resource), value);
const percent = (value: number) => `${Math.round(value * 1000) / 10}%`;
const maxOfThree = computed(() => props.calc.caliber === 'MAX');
/** the peak the Limits guard is held to: the percentile the count rests on (P99 for MAX) */
const guardPeak = computed(() => (maxOfThree.value ? 'P99' : props.calc.caliber));

/** the parts of each resource that took part, written as the formula with its figures */
const rows = computed(() =>
  plan.value.resources.map(need => ({
    key: need.resource,
    name: resourceName(need.resource),
    binding: need.resource === plan.value.binding,
    exact: exactNeed(need),
    rounded: need.needed,
    parts: need.parts
      .filter(part => part.counted)
      .map(part => ({
        name: part.name,
        use: amount(need.resource, part.total),
        request: amount(need.resource, need.request),
        target: percent(part.target),
        needed: part.needed.toFixed(2)
      })),
    // the Limits guard asks too, and decides when it is the larger
    guard: need.limit > 0 && need.limit_needed > 0 ? need.limit_needed.toFixed(2) : '',
    limit: need.limit > 0 ? amount(need.resource, need.limit) : ''
  }))
);

const evidence = computed(() => appliedGuard(props.guard));
const why = computed(() => replicaWhy(props.calc, evidence.value ? null : props.decided, resourceName));
const formula = computed(() =>
  Object.entries(evidence.value?.inputs ?? {})
    .filter(([, v]) => v > 0)
    .map(([k, v]) => p(k) + ' ' + v)
    .join(', ')
);
const cause = computed(() => {
  const e = evidence.value;
  if (!e?.g.hold) return '';
  const w = e.trigger;
  const issue = e.g.issue || w?.issue;
  const label = w ? resourceName(w.resource) + ' · ' + (w.minutes ? w.minutes + ' min' : p('emergency')) + ' · ' : '';
  if (issue) return label + t('page.rule.guard.' + (['coverage', 'request'].includes(issue) ? issue + 'Issue' : issue));
  if (w) return label + p('pressure', { n: w.need });
  if (e.g.stable_since)
    return p('stableHold', { time: formatDateTime(e.g.stable_since * 1000), n: e.g.settings.stable });
  return p('unknownHold');
});
const second = (value: number) =>
  value > 0 ? spanOf(value, (key, named) => t(`page.moduleState.${key}`, named ?? {})) : p('none');
const settings = computed(() => {
  const limits = plan.value.limits;
  const count = (value: number) => (value > 0 ? String(value) : p('unset'));
  return [
    { label: p('setMin'), value: count(limits.min) },
    { label: p('setMax'), value: count(limits.max) },
    { label: p('setStepUp'), value: count(limits.scale_up_step) },
    { label: p('setStepDown'), value: count(limits.scale_down_step) },
    { label: p('setCoolUp'), value: second(props.calc.cooldown_up_seconds) },
    { label: p('setCoolDown'), value: second(props.calc.cooldown_down_seconds) },
    { label: p('setTolerance'), value: props.calc.tolerance > 0 ? percent(props.calc.tolerance) : p('none') }
  ];
});
</script>

<template>
  <section class="replica-calc" data-replica-calc>
    <div class="flex flex-wrap items-center gap-8px">
      <span class="text-14px font-semibold">{{ p('title') }}</span>
      <IconTooltip icon="mdi-help-circle" placement="top">
        <div class="max-w-460px leading-22px">{{ p('help') }}</div>
      </IconTooltip>
      <NTag size="small" :bordered="false" type="info" data-replica-caliber>{{ calc.caliber }}</NTag>
      <span class="text-12px opacity-75">
        {{ maxOfThree ? p('caliberMax') : p('caliberOne', { caliber: calc.caliber }) }}
      </span>
    </div>

    <!-- the three counts: what runs, what the use asks for, what was decided -->
    <div class="counts" data-replica-counts>
      <span class="count">
        <small>{{ p(evidence ? 'historical' : 'current') }}</small>
        <b>{{ plan.current || '-' }}</b>
      </span>
      <span class="arrow">→</span>
      <span class="count">
        <small>{{ p('needed') }}</small>
        <b>{{ plan.raw }}</b>
      </span>
      <span class="arrow">→</span>
      <template v-if="evidence">
        <span class="count">
          <small>{{ p('sample') }}</small>
          <b>{{ evidence.g.current || '—' }}</b>
        </span>
        <span class="arrow">→</span>
      </template>
      <span class="count is-final">
        <small>{{ p('decided') }}</small>
        <b>{{ decided ?? plan.needed }}</b>
      </span>
    </div>

    <div class="overflow-x-auto">
      <div v-if="evidence" class="guard-proof" data-guard-proof>
        <strong>max({{ formula }}) = {{ evidence.peak }}</strong>
        <span v-if="evidence.peak !== evidence.g.target">· {{ p('bounded', { n: evidence.g.target }) }}</span>
        <span v-if="decided && decided !== evidence.g.target">· {{ p('afterGuard', { n: decided }) }}</span>
        <span v-else-if="evidence.maintained">· {{ p('keep', { n: evidence.g.current }) }}</span>
        <div v-if="cause">{{ p('holdReason') }} · {{ cause }}</div>
        <div class="text-12px opacity-75">
          <span v-if="evidence.g.rule_at">{{ p('base') }} {{ formatDateTime(evidence.g.rule_at * 1000) }} ·</span>
          <span v-if="evidence.g.at">{{ p('sample') }} {{ formatDateTime(evidence.g.at * 1000) }} ·</span>
          {{ p('observed', { desired: evidence.g.current || '—', ready: evidence.g.ready ?? '—' }) }}
        </div>
      </div>
      <NTable size="small" :single-line="false" class="calc-table">
        <thead>
          <tr>
            <th>{{ p('colResource') }}</th>
            <th>{{ p('colFormula') }}</th>
            <th>{{ p('colNeed') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.key" :class="{ 'is-binding': row.binding }">
            <td>
              {{ row.name }}
              <NTag v-if="row.binding" size="small" :bordered="false" type="warning">{{ p('decides') }}</NTag>
            </td>
            <td class="formula-cell">
              <div v-for="part in row.parts" :key="part.name">
                <b>{{ part.name }}</b>
                {{ p('useOfAll') }} {{ part.use }} ÷ ({{ p('requestOfOne') }} {{ part.request }} × {{ p('share') }}
                {{ part.target }}) =
                <b>{{ part.needed }}</b>
              </div>
              <div v-if="row.guard" class="opacity-80">
                {{ p('guard', { caliber: guardPeak }) }} {{ row.limit }} →
                <b>{{ row.guard }}</b>
              </div>
            </td>
            <td>
              <b>{{ row.exact.toFixed(2) }}</b>
              → {{ p('roundUp') }}
              <b>{{ row.rounded }}</b>
            </td>
          </tr>
        </tbody>
      </NTable>
    </div>

    <ul class="why" data-replica-why>
      <li v-for="item in why" :key="item.key">{{ p(`why_${item.key}`, item.params) }}</li>
    </ul>

    <div class="settings" data-replica-settings>
      <span class="opacity-65">{{ p('settings') }}</span>
      <span v-for="item in settings" :key="item.label">
        {{ item.label }}
        <b>{{ item.value }}</b>
      </span>
    </div>
  </section>
</template>

<style scoped>
.replica-calc {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid rgba(128, 128, 128, 0.25);
  border-left: 4px solid #2080f0;
  border-radius: 8px;
  background: rgba(32, 128, 240, 0.05);
}
.guard-proof {
  padding: 8px 12px;
  border-radius: 6px;
  background: rgba(32, 128, 240, 0.08);
  line-height: 1.65;
}
.counts {
  flex-wrap: wrap;
  display: flex;
  align-items: flex-end;
  gap: 12px;
}
.count {
  display: flex;
  flex-direction: column;
}
.count small {
  font-size: 12px;
  opacity: 0.65;
}
.count b {
  font-size: 20px;
  line-height: 26px;
}
.count.is-final b {
  color: #2080f0;
}
.arrow {
  font-size: 18px;
  line-height: 26px;
}
.formula-cell {
  line-height: 22px;
  overflow-wrap: anywhere;
}
.is-binding td {
  background: rgba(240, 160, 32, 0.08);
}
.why {
  margin: 0;
  padding-left: 18px;
  font-size: 13px;
  line-height: 22px;
  overflow-wrap: anywhere;
}
.settings {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 18px;
  font-size: 12px;
  line-height: 20px;
}
</style>
