<script setup lang="ts">
import { NTag } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import { formatDateTime } from '@/utils/date';
import { formatCores, formatBytes } from '@/utils/format';

const props = defineProps<{ guard?: Api.Rule.ReplicaGuard }>();
const { t } = useI18n();
const r = (key: string) => t(`page.rule.guard.${key}`);
const quantity = (resource: string, value: number) =>
  resource === 'cpu' ? formatCores(value, 3) : formatBytes(value, 2);
const why = (issue: string) => r(['coverage', 'request'].includes(issue) ? issue + 'Issue' : issue);
function status(emergency: boolean) {
  const g = props.guard;
  if (!g || g.issue) return '—';
  const rows = g.windows?.filter(w => (w.minutes === 0) === emergency) ?? [];
  if (!rows.length) return r('off');
  const n = emergency ? g.emergency : g.short;
  if (n) return String(n);
  if (rows.every(w => w.issue)) return r('unavailable');
  if (!emergency && rows.some(w => w.need > g.current)) return r('pendingConfirm');
  return r('noTrigger');
}
</script>

<template>
  <section v-if="guard" class="guard">
    <div class="flex flex-wrap items-center gap-8px">
      <strong>{{ r('title') }}</strong>
      <span>
        {{
          r(
            guard.settings.mode === 0
              ? 'historyOnly'
              : guard.settings.profile === 2
                ? 'dualMax'
                : guard.settings.profile === 3
                  ? 'dualEmergency'
                  : 'legacyProfile'
          )
        }}
      </span>
      <NTag size="small" type="info" :bordered="false">{{ r(['off', 'shadow', 'apply'][guard.settings.mode]) }}</NTag>
      <NTag
        v-if="guard.hold && guard.settings.mode === 2 && !guard.issue"
        size="small"
        type="warning"
        :bordered="false"
      >
        {{ r('hold') }}
      </NTag>
      <span v-if="guard.issue">{{ guard.settings.profile === 1 ? r('longOnlyHint') : why(guard.issue) }}</span>
      <span v-if="!guard.base">{{ r('noBase') }}</span>
    </div>
    <div class="numbers">
      <div>
        {{ r('ready') }}
        <b>{{ guard.current ? guard.ready : '—' }} / {{ guard.current || '—' }}</b>
      </div>
      <div>
        {{ r('baseline') }} · {{ guard.caliber }}
        <b>{{ guard.base || '—' }}</b>
      </div>
      <div>
        {{ r('shortLabel') }}
        <b>{{ guard.settings.mode ? status(false) : r('off') }}</b>
      </div>
      <div>
        {{ r('urgent') }}
        <b>{{ guard.settings.mode ? status(true) : r('off') }}</b>
      </div>
      <div v-if="guard.settings.mode">
        {{ r(guard.settings.mode === 1 ? 'preview' : 'target') }}
        <b>{{ guard.target || '—' }}</b>
      </div>
      <div v-if="guard.version">
        {{ r('published') }} #{{ guard.version }}
        <b>{{ guard.published || '—' }}</b>
      </div>
    </div>
    <div class="explain">
      <p v-if="guard.settings.mode && guard.current">
        {{ t('page.forecast.replicaCalc.observed', { desired: guard.current, ready: guard.ready ?? '—' }) }}
      </p>
      <p>
        <strong>{{ r('history') }}</strong>
        {{ guard.period }} {{ guard.caliber }} · {{ r('historyHint') }}
      </p>
      <template v-if="guard.settings.mode">
        <p v-if="guard.settings.short">
          <strong>{{ r('live') }}</strong>
          {{
            t('page.rule.guard.liveHint', {
              fast: guard.settings.fast,
              medium: guard.settings.medium,
              slow: guard.settings.slow,
              n: guard.settings.confirm
            })
          }}
        </p>
        <p v-if="guard.settings.cpu_alarm || (guard.settings.memory && guard.settings.memory_alarm)">
          <strong>{{ r('urgent') }}</strong>
          {{
            t('page.rule.guard.alarmHint', {
              n: guard.settings.points,
              cpu: guard.settings.cpu_alarm || r('off'),
              mem: guard.settings.memory && guard.settings.memory_alarm ? guard.settings.memory_alarm : r('off')
            })
          }}
        </p>
        <p v-if="guard.target">
          <strong>{{ r('fusion') }}</strong>
          {{ r(guard.settings.mode === 1 ? 'shadowHint' : 'applyHint') }}
          {{
            t('page.rule.guard.compare', {
              base: guard.base,
              short: guard.short || '—',
              alarm: guard.emergency || '—',
              floor: guard.hold && guard.current > 0 ? guard.current : '—',
              target: guard.target
            })
          }}
        </p>
      </template>
    </div>
    <details v-if="guard.windows?.length || guard.baseline?.length" class="overflow-x-auto mb-12px" open>
      <summary class="cursor-pointer text-13px leading-22px">{{ r('formula') }}</summary>
      <table>
        <thead>
          <tr>
            <th>{{ r('basis') }}</th>
            <th>{{ r('samples') }}</th>
            <th>{{ r('usage') }}</th>
            <th>{{ r('request') }}</th>
            <th>{{ r('alarm') }}</th>
            <th>{{ r('need') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="b in guard.baseline" :key="b.resource + b.name">
            <td>
              {{ b.resource === 'cpu' ? 'CPU' : t('page.forecast.explain.field_memory') }} · {{ guard.period }}
              {{ b.name }}
            </td>
            <td>{{ b.sustain_minutes ? t('page.rule.guard.smoothing', { n: b.sustain_minutes }) : '—' }}</td>
            <td>
              <div>{{ quantity(b.resource, b.usage) }}</div>
              <small v-if="b.raw !== undefined">{{ r('raw') }} {{ quantity(b.resource, b.raw) }}</small>
            </td>
            <td>{{ quantity(b.resource, b.request) }} / {{ Number(b.target.toFixed(2)) }}%</td>
            <td>—</td>
            <td>{{ b.need }} / —</td>
          </tr>
          <tr v-for="w in guard.windows" :key="w.resource + w.minutes" :class="{ hit: w.confirmed > 0 }">
            <td>
              {{ w.resource === 'cpu' ? 'CPU' : t('page.forecast.explain.field_memory') }} ·
              {{ w.minutes ? w.minutes + r('mean') : r('minimum') }}
            </td>
            <td v-if="w.issue" colspan="5">{{ why(w.issue) }}</td>
            <template v-else>
              <td>{{ w.points }} / {{ w.step }}s</td>
              <td>{{ quantity(w.resource, w.usage) }}</td>
              <td>{{ quantity(w.resource, w.request) }} / {{ w.target }}%</td>
              <td>{{ w.threshold ? quantity(w.resource, w.threshold) : '—' }}</td>
              <td>
                {{ w.need || '—' }} / {{ w.confirmed || '—' }}
                <div v-if="w.recent?.length" class="text-12px opacity-75">
                  {{ t('page.rule.guard.rounds', { n: w.recent.length, total: guard.settings.confirm }) }}
                </div>
              </td>
            </template>
          </tr>
        </tbody>
      </table>
    </details>
    <div class="flex flex-wrap gap-12px text-12px opacity-70">
      <span v-if="guard.rule_at">{{ r('baseAt') }} {{ formatDateTime(guard.rule_at * 1000) }}</span>
      <span v-if="guard.at">{{ r('stamp') }} {{ formatDateTime(guard.at * 1000) }}</span>
      <span v-if="guard.stable_since">{{ r('recover') }} {{ formatDateTime(guard.stable_since * 1000) }}</span>
    </div>
  </section>
</template>

<style scoped>
.guard {
  padding: 14px;
  margin-bottom: 10px;
  border: 1px solid rgba(128, 128, 128, 0.25);
  border-radius: 12px;
  font-size: 14px;
  font-variant-numeric: tabular-nums;
}
.numbers {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(118px, 1fr));
  gap: 18px;
  margin: 20px 0;
}
.numbers b {
  display: block;
  font-size: 18px;
}
.explain {
  display: grid;
  gap: 8px;
  line-height: 1.65;
  margin: 16px 0;
  font-size: 13px;
}
.explain strong {
  margin-right: 8px;
}
table {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 10px;
  white-space: normal;
  overflow-wrap: anywhere;
  font-size: 13px;
}
th,
td {
  padding: 8px 6px;
  text-align: left;
  border-bottom: 1px solid rgba(128, 128, 128, 0.18);
}
.hit {
  font-weight: 600;
  background: rgba(50, 145, 200, 0.1);
}
</style>
