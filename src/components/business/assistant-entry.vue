<script setup lang="ts">
import { NButton } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import AiIcon from '@/components/custom/ai-icon.vue';
import { useAskAi } from '@/hooks/business/use-ask-ai';
import type { AssistantTopic } from '@/store/modules/assistant';
import { windowFacts } from '@/utils/window-facts';

defineOptions({ name: 'AssistantEntry' });

/**
 * The "问 AI" of a page or a window: opens the assistant beside it, about what is on the screen. Like the button of the header it is
 * there only for a role that may ask the assistant, while the assistant is switched on.
 */
const props = defineProps<{
  topic: AssistantTopic;
  moduleId?: number | null;
  moduleName?: string;
  /** what goes with the question; without it, the form fields and table rows of the window the button is in */
  facts?: () => string[];
  /** the questions that suit what the window shows now, offered before the usual ones */
  starters?: () => string[];
}>();

const { t } = useI18n();
const { available, ask } = useAskAi();

function open(event: MouseEvent) {
  const around = (event.currentTarget as HTMLElement).closest('.n-modal, .n-drawer, .n-layout-content, body');
  ask({
    topic: props.topic,
    moduleId: props.moduleId ?? undefined,
    moduleName: props.moduleName ?? '',
    facts: props.facts ? props.facts() : windowFacts(around),
    starters: props.starters?.()
  });
}
</script>

<template>
  <NButton v-if="available" size="small" secondary type="info" data-assistant-entry @click="open">
    <template #icon><AiIcon :size="14" /></template>
    {{ t('page.assistant.askAi') }}
  </NButton>
</template>
