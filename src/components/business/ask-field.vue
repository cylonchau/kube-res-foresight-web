<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import SvgIcon from '@/components/custom/svg-icon.vue';
import { useAskAi } from '@/hooks/business/use-ask-ai';
import type { AssistantTopic } from '@/store/modules/assistant';
import { windowFacts } from '@/utils/window-facts';

defineOptions({ name: 'AskField' });

/** The "问 AI" of one item of a window: asks the assistant what this item means and rests on, with the value it shows. */
const props = withDefaults(
  defineProps<{
    topic: AssistantTopic;
    label: string;
    value?: string | number | null;
    moduleId?: number | null;
    moduleName?: string;
  }>(),
  { value: '', moduleId: null, moduleName: '' }
);
const { t } = useI18n();
const { available, ask } = useAskAi();

function open(event: Event) {
  const around = (event.currentTarget as HTMLElement).closest('.n-modal, .n-drawer, .n-layout-content, body');
  ask({
    topic: props.topic,
    moduleId: props.moduleId ?? undefined,
    moduleName: props.moduleName,
    field: { label: props.label, value: String(props.value ?? '') },
    facts: windowFacts(around)
  });
}
</script>

<template>
  <span
    v-if="available"
    class="ask-field"
    role="button"
    tabindex="0"
    :title="`${t('page.assistant.askAi')} · ${label}`"
    :aria-label="`${t('page.assistant.askAi')} · ${label}`"
    data-ask-field
    @click.stop.prevent="open"
    @keydown.enter.stop="open"
  >
    <SvgIcon icon="carbon:bot" />
  </span>
</template>

<style scoped>
.ask-field {
  display: inline-flex;
  flex-shrink: 0;
  cursor: pointer;
  font-size: 13px;
  opacity: 0.45;
}
.ask-field:hover {
  opacity: 1;
  color: rgb(var(--primary-color));
}
</style>
