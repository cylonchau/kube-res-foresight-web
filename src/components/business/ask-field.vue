<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import AiIcon from '@/components/custom/ai-icon.vue';
import { useAskAi } from '@/hooks/business/use-ask-ai';
import type { AssistantTopic } from '@/store/modules/assistant';
import type { AskItem } from '@/utils/ask-prompt';
import { windowFacts } from '@/utils/window-facts';

defineOptions({ name: 'AskField' });

/**
 * The "问 AI" beside one item a reader may have a question about. The question follows what the item is and what it shows (see utils/ask-prompt) and is put at
 * once, with the window it is asked from.
 */
const props = withDefaults(
  defineProps<{
    topic: AssistantTopic;
    label: string;
    kind: AskItem['kind'];
    value?: string | number | null;
    variant?: AskItem['variant'];
    /** the item shows nothing, when its value does not say so by being empty or "-" */
    missing?: boolean;
    /** the figures beside the item, each as a phrase */
    context?: string[];
    params?: AskItem['params'];
    moduleId?: number | null;
    moduleName?: string;
  }>(),
  {
    value: '',
    variant: undefined,
    missing: undefined,
    context: undefined,
    params: undefined,
    moduleId: null,
    moduleName: ''
  }
);
const { t } = useI18n();
const { available, ask } = useAskAi();

function open(event: Event) {
  const around = (event.currentTarget as HTMLElement).closest('.n-modal, .n-drawer, .n-layout-content, body');
  ask({
    topic: props.topic,
    moduleId: props.moduleId ?? undefined,
    moduleName: props.moduleName,
    field: {
      kind: props.kind,
      label: props.label,
      value: String(props.value ?? ''),
      variant: props.variant,
      missing: props.missing,
      context: props.context,
      params: props.params
    },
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
    <AiIcon variant="spark" :size="12" />
  </span>
</template>

<style scoped>
.ask-field {
  display: inline-flex;
  flex-shrink: 0;
  cursor: pointer;
  vertical-align: -2px;
  opacity: 0.75;
}
.ask-field:hover {
  opacity: 1;
}
</style>
