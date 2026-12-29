<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { versionText } from '@/utils/version-label';
import IconTooltip from '@/components/common/icon-tooltip.vue';
import ReplicaGuardView from '@/components/business/replica-guard-view.vue';

defineProps<{ need: Api.Forecast.NeedDetail; version?: number; label?: string; guard?: Api.Rule.ReplicaGuard }>();
const { t } = useI18n();
const p = (k: string) => t('page.forecast.need.' + k);
</script>

<template>
  <section class="snapshot-basis">
    <div class="basis-items">
      <strong v-if="version">{{ p('snapshotSource') }} · {{ versionText(label, version) }}</strong>
      <strong v-else>{{ p('previewSource') }}</strong>
      <template v-if="need.replicas.current || need.replicas.recommended || need.replicas.needed">
        <span>
          {{ p('decisionCount') }}
          <b>{{ need.replicas.current || '—' }}</b>
        </span>
        <span v-if="need.basis === 'rule'">
          {{ p('ruleCount') }}
          <b>{{ need.replicas.needed || '—' }}</b>
        </span>
        <span>
          {{ p('finalCount') }}
          <b>{{ need.replicas.recommended || '—' }}</b>
        </span>
      </template>
      <IconTooltip :desc="p(version ? 'snapshotHelp' : 'estimateHelp')" />
    </div>
    <details v-if="guard">
      <summary>{{ p('guardDetail') }}</summary>
      <ReplicaGuardView :guard="guard" />
    </details>
  </section>
</template>

<style scoped>
.snapshot-basis {
  padding: 8px 12px;
  background: var(--panel-inset);
  border-radius: 6px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.basis-items {
  display: flex;
  align-items: center;
  gap: 5px 16px;
  flex-wrap: wrap;
}
.basis-items span {
  white-space: nowrap;
  color: var(--panel-muted);
}
.basis-items b {
  margin-left: 4px;
  color: var(--panel-ink);
}
summary {
  cursor: pointer;
  margin-top: 5px;
  color: var(--panel-accent);
}
</style>
