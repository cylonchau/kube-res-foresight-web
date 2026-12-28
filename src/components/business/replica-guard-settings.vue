<script setup lang="ts">
import { computed } from 'vue';
import { NInputNumber, NSelect } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import IconTooltip from '@/components/common/icon-tooltip.vue';

const value = defineModel<string>({ required: true });
const { t } = useI18n();
const r = (key: string) => t(`page.rule.guard.${key}`);
const settings = computed<Record<string, number>>(() => JSON.parse(value.value || '{}'));
const fields = [
  { key: 'mode', min: 0, max: 2 },
  { key: 'memory', min: 0, max: 1 },
  { key: 'step', min: 15, max: 60 },
  { key: 'fast', min: 1, max: 60 },
  { key: 'medium', min: 2, max: 90 },
  { key: 'slow', min: 3, max: 120 },
  { key: 'coverage', min: 50, max: 100 },
  { key: 'cpu_target', min: 10, max: 200 },
  { key: 'memory_target', min: 10, max: 100 },
  { key: 'cpu_alarm', min: 0, max: 300 },
  { key: 'memory_alarm', min: 0, max: 100 },
  { key: 'confirm', min: 1, max: 10 },
  { key: 'points', min: 2, max: 10 },
  { key: 'stable', min: 1, max: 240 },
  { key: 'short', min: 0, max: 1 }
];
function set(key: string, n: number | null) {
  const next = { ...settings.value };
  if (n === null) Reflect.deleteProperty(next, key);
  else next[key] = n;
  value.value = Object.keys(next).length ? JSON.stringify(next) : '';
}
function options(key: string) {
  if (key === 'step') return [15, 20, 30, 60].map(seconds => ({ label: String(seconds), value: seconds }));
  const choices: Record<string, string[]> = {
    mode: ['offOption', 'shadowOption', 'applyOption'],
    memory: ['memoryNo', 'memoryYes']
  };
  const names = choices[key] ?? ['off', 'on'];
  return names.map((name, index) => ({ label: r(name), value: index }));
}
</script>

<template>
  <section class="guard-form">
    <strong>{{ r('title') }}</strong>
    <IconTooltip>
      <div class="max-w-300px">{{ r('help') }}</div>
    </IconTooltip>
    <div class="settings mt-8px">
      <label v-for="field in fields.slice(0, 2)" :key="field.key">
        {{ r(field.key) }}
        <IconTooltip>
          <div class="max-w-300px whitespace-pre-line leading-20px">{{ r(field.key + 'Help') }}</div>
        </IconTooltip>
        <NSelect
          clearable
          :value="settings[field.key] ?? null"
          :placeholder="r('inherit')"
          :options="options(field.key)"
          @update:value="set(field.key, $event)"
        />
      </label>
    </div>
    <details v-if="settings.mode !== 0" class="mt-10px">
      <summary class="cursor-pointer">{{ r('advanced') }}</summary>
      <div class="settings mt-8px">
        <label v-for="field in fields.slice(2)" :key="field.key">
          {{ r(field.key) }}
          <IconTooltip>
            <div class="max-w-300px whitespace-pre-line leading-20px">{{ r(field.key + 'Help') }}</div>
          </IconTooltip>
          <NSelect
            v-if="field.max === 1 || field.key === 'step'"
            clearable
            :value="settings[field.key] ?? null"
            :placeholder="r('inherit')"
            :options="options(field.key)"
            @update:value="set(field.key, $event)"
          />
          <NInputNumber
            v-else
            clearable
            :value="settings[field.key] ?? null"
            :min="field.min"
            :max="field.max"
            :precision="0"
            :placeholder="r('inherit')"
            @update:value="set(field.key, $event)"
          />
        </label>
      </div>
    </details>
  </section>
</template>

<style scoped>
.guard-form {
  padding: 12px;
  margin-bottom: 16px;
  border: 1px solid rgba(128, 128, 128, 0.24);
  border-radius: 10px;
}
.settings {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr));
  gap: 10px;
}
.settings label {
  font-size: 13px;
  line-height: 24px;
}
</style>
