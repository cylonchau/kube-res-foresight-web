<script setup lang="ts">
import { NTag } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import { formatDateTime } from '@/utils/date';
import { formatCores, formatBytes } from '@/utils/format';

defineProps<{ guard?: Api.Rule.ReplicaGuard }>();
const { t } = useI18n();
const r = (key: string) => t(`page.rule.guard.${key}`);
const quantity = (resource: string, value: number) =>
  resource === 'cpu' ? formatCores(value, 3) : formatBytes(value, 2);
const why = (issue: string) => r(['coverage', 'request'].includes(issue) ? issue + 'Issue' : issue);
</script>

<template>
  <section v-if="guard" class="guard">
    <div class="flex flex-wrap items-center gap-8px">
      <strong>{{ r('title') }}</strong>
      <NTag size="small" type="info" :bordered="false">{{ r(guard.settings.mode === 1 ? 'shadow' : 'apply') }}</NTag>
      <NTag v-if="guard.hold" size="small" type="warning" :bordered="false">{{ r('hold') }}</NTag>
      <span v-if="guard.issue">{{ why(guard.issue) }}</span>
      <span v-if="!guard.base">{{ r('noBase') }}</span>
    </div>
    <div v-if="guard.at" class="numbers">
      <div>
        {{ r('ready') }}
        <b>{{ guard.ready }} / {{ guard.current || '—' }}</b>
      </div>
      <div>
        {{ r('baseline') }} · {{ guard.caliber }}
        <b>{{ guard.base || '—' }}</b>
      </div>
      <div>
        {{ r('shortLabel') }}
        <b>{{ guard.short || '—' }}</b>
      </div>
      <div>
        {{ r('urgent') }}
        <b>{{ guard.emergency || '—' }}</b>
      </div>
      <div>
        {{ r(guard.settings.mode === 1 ? 'preview' : 'target') }}
        <b>{{ guard.target || '—' }}</b>
      </div>
      <div v-if="guard.version">
        {{ r('published') }} #{{ guard.version }}
        <b>{{ guard.published || '—' }}</b>
      </div>
    </div>
    <div v-if="guard.windows?.length || guard.baseline?.length" class="overflow-x-auto">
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
            <td>—</td>
            <td>{{ quantity(b.resource, b.usage) }}</td>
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
              <td>{{ w.need || '—' }} / {{ w.confirmed || '—' }}</td>
            </template>
          </tr>
        </tbody>
      </table>
    </div>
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
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.numbers {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(118px, 1fr));
  gap: 10px;
  margin: 12px 0;
}
.numbers b {
  display: block;
  font-size: 18px;
}
table {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 10px;
  white-space: nowrap;
}
th,
td {
  padding: 6px 10px;
  text-align: left;
  border-bottom: 1px solid rgba(128, 128, 128, 0.18);
}
.hit {
  font-weight: 600;
  background: rgba(50, 145, 200, 0.1);
}
</style>
