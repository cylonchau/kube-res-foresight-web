<script setup lang="ts">
import { computed } from 'vue';
import { NAlert, NTag } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import { formatDateTime } from '@/utils/date';
import { formatBytes, formatCores, formatDecimal } from '@/utils/format';
import { reasonText } from '@/utils/reason';

/**
 * One calculation of the recommendation mode, field by field: what each recommended figure is, what it stands against, and the basis it rests on (MAX: the largest need of P90, P95 and
 * P99; or one percentile), with the percentiles of the real use it was worked out of and the formulas with their numbers. Used where a recommendation is explained and in its dispatch detail.
 */
defineOptions({ name: 'RuleCalculation' });

const props = defineProps<{ calculation: Api.Rule.Decision; unavailable?: string }>();
const { t, locale } = useI18n();
const cpuCores = (value: number) => formatDecimal(value, 3) + (locale.value.startsWith('zh') ? ' 核' : ' cores');
const r = (key: string, named?: Record<string, unknown>) => t(`page.rule.${key}`, named ?? {});

const basis = computed(() => props.calculation.caliber || 'MAX');
const dash = '-';
const cores = (milli: number) => (milli > 0 ? formatCores(milli / 1000, 3) : dash);
const bytes = (value: number) => (value > 0 ? formatBytes(value, 2) : dash);
const count = (value: number) => (value > 0 ? formatDecimal(value, 0) : dash);

const steps = computed(() => {
  try {
    const data = JSON.parse(props.calculation.resource_steps || '{}');
    return (['cpu', 'memory'] as const).flatMap(resource => {
      const candidates: Api.Overprovision.Candidate[] = data?.[resource];
      if (!Array.isArray(candidates) || !candidates.length) return [];
      const cpu = resource === 'cpu';
      const format = (value: number) => (cpu ? cpuCores(value) : formatBytes(value, 2));
      const c = props.calculation;
      return [
        {
          title: r(cpu ? 'cpuRequest' : 'memoryRequest'),
          result: cpu
            ? c.cpu_set
              ? cpuCores(c.cpu_recommended_milli / 1000)
              : dash
            : bytes(c.memory_recommended_bytes),
          parts: candidates.map(part => ({
            name: part.name,
            use: format(part.use),
            target: formatDecimal(part.target * 100, 2) + '%',
            need: format(part.needed),
            selected: candidates.length === 1 || part.decides
          }))
        }
      ];
    });
  } catch {
    return [];
  }
});

interface FieldRow {
  key: string;
  current: string;
  recommended: string;
  from: string;
}

const rows = computed<FieldRow[]>(() => {
  const c = props.calculation;
  const cpuUse = `P90 ${formatCores(c.cpu_p90, 3)} · P95 ${formatCores(c.cpu_p95, 3)} · P99 ${formatCores(c.cpu_p99, 3)}`;
  const memoryUse = `P90 ${formatBytes(c.memory_p90, 2)} · P95 ${formatBytes(c.memory_p95, 2)} · P99 ${formatBytes(c.memory_p99, 2)}`;
  const requestsFrom = (use: string) => r('fromRequests', { basis: basis.value, use });
  const limitsFrom = r('fromLimits');
  return [
    {
      key: 'cpuRequest',
      current: c.cpu_set ? cores(c.cpu_current_milli) : dash,
      recommended: c.cpu_set ? cores(c.cpu_recommended_milli) : dash,
      from: requestsFrom(cpuUse)
    },
    { key: 'cpuLimit', current: dash, recommended: c.cpu_set ? cores(c.cpu_limit_milli) : dash, from: limitsFrom },
    {
      key: 'memoryRequest',
      current: c.memory_set ? bytes(c.memory_current_bytes) : dash,
      recommended: c.memory_set ? bytes(c.memory_recommended_bytes) : dash,
      from: requestsFrom(memoryUse)
    },
    {
      key: 'memoryLimit',
      current: dash,
      recommended: c.memory_set ? bytes(c.memory_limit_bytes) : dash,
      from: limitsFrom
    },
    {
      key: 'replicas',
      current: c.replicas_set ? count(c.current_replicas) : dash,
      recommended: c.replicas_set
        ? `${count(c.recommended_replicas)}${c.current_replicas && c.replicas_delta ? ` (${c.replicas_delta > 0 ? '+' : ''}${c.replicas_delta})` : ''}`
        : dash,
      from: r('fromReplicas', { basis: basis.value })
    }
  ];
});
/** the formulas with their numbers, one to a line */
const formulaLines = computed(() =>
  `${props.calculation.formula || ''}\n${props.calculation.replicas_formula || ''}`
    .split('\n')
    .filter(Boolean)
    .map(line => reasonText(line))
);
</script>

<template>
  <div class="flex flex-col gap-6px">
    <div class="flex flex-wrap items-center gap-8px text-13px">
      <span class="font-medium">{{ r('calcTitle') }}</span>
      <NTag size="small" :bordered="false" type="info">{{ r('basisTag', { basis }) }}</NTag>
      <NTag size="small" :bordered="false" :type="calculation.certain ? 'success' : 'warning'">
        {{ calculation.certain ? r('certain') : r('uncertain') }}
      </NTag>
      <span class="opacity-70">
        {{ r('calcAt', { period: calculation.period || dash, at: formatDateTime(calculation.checked_at) }) }}
      </span>
    </div>
    <NAlert v-if="unavailable || !calculation.certain" type="warning" :show-icon="false">
      {{ r('notActedOn', { why: reasonText(calculation.caution || unavailable) || dash }) }}
    </NAlert>
    <div class="step-grid">
      <section v-for="step in steps" :key="step.title" class="step">
        <strong>{{ step.title }}</strong>
        <table class="calc">
          <thead>
            <tr>
              <th>{{ r('stepBasis') }}</th>
              <th>{{ r('stepUse') }}</th>
              <th>{{ r('stepTarget') }}</th>
              <th>{{ r('stepNeed') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="part in step.parts" :key="part.name" :class="{ strong: part.selected }">
              <td>{{ part.name }}</td>
              <td>{{ part.use }}</td>
              <td>{{ part.target }}</td>
              <td>{{ part.need }}</td>
            </tr>
          </tbody>
        </table>
        <div class="flex justify-between">
          <span>{{ r('calcRecommended') }}</span>
          <strong>{{ step.result }}</strong>
        </div>
      </section>
    </div>
    <table class="calc">
      <thead>
        <tr>
          <th>{{ r('calcField') }}</th>
          <th>{{ r('now') }}</th>
          <th>{{ r('calcRecommended') }}</th>
          <th>{{ r('calcFrom') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.key">
          <td>{{ r(row.key) }}</td>
          <td>{{ row.current }}</td>
          <td class="strong">{{ row.recommended }}</td>
          <td class="from">{{ row.from }}</td>
        </tr>
      </tbody>
    </table>
    <details v-if="formulaLines.length" :open="!steps.length">
      <summary class="cursor-pointer">{{ r('stepRaw') }}</summary>
      <div v-for="(line, i) in formulaLines" :key="i" class="note mono">{{ line }}</div>
    </details>
  </div>
</template>

<style scoped>
.step-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 360px), 1fr));
  gap: 12px;
}
.step {
  padding: 12px;
  border: 1px solid rgba(128, 128, 128, 0.22);
  border-radius: 10px;
  overflow: auto;
}
.step table {
  margin: 8px 0 12px;
}
.calc {
  font-variant-numeric: tabular-nums;
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.calc th,
.calc td {
  padding: 5px 8px;
  border-top: 1px solid rgba(128, 128, 128, 0.2);
  text-align: left;
  vertical-align: top;
}
.calc th {
  border-top: 0;
  opacity: 0.75;
  font-weight: 600;
}
.calc .strong {
  font-weight: 600;
  white-space: nowrap;
}
.calc .from {
  font-size: 12px;
  opacity: 0.8;
}
.note {
  font-size: 12px;
  line-height: 20px;
  opacity: 0.8;
}
.note.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
