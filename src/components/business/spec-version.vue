<script setup lang="ts">
import { NTooltip } from 'naive-ui';
import { useI18n } from 'vue-i18n';
defineProps<{ version?: number; held?: boolean; help?: string }>();
const { t } = useI18n();
</script>

<template>
  <NTooltip trigger="hover" :style="{ maxWidth: '360px' }">
    <template #trigger>
      <span
        tabindex="0"
        class="version"
        :aria-label="t('page.forecast.recommendations.specVersionTag', { version: version || 1 })"
      >
        v{{ version || 1 }}
        <span v-if="held" class="held-dot" />
      </span>
    </template>
    <div>{{ t('page.forecast.recommendations.specVersionTag', { version: version || 1 }) }}</div>
    <div v-if="held">{{ t('page.forecast.recommendations.specHeld') }}</div>
    <div v-if="help || held">{{ help || t('page.forecast.need.heldHelp') }}</div>
  </NTooltip>
</template>

<style scoped>
.version {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-variant-numeric: tabular-nums;
  cursor: help;
  text-decoration: underline dotted;
  text-underline-offset: 4px;
}
.held-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #d97706;
}
</style>
