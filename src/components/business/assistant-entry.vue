<script setup lang="ts">
import { computed, onMounted, watch } from 'vue';
import { NButton } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import SvgIcon from '@/components/custom/svg-icon.vue';
import { type AssistantTopic, useAssistantStore } from '@/store/modules/assistant';
import { useAuthStore } from '@/store/modules/auth';

defineOptions({ name: 'AssistantEntry' });

/**
 * The button of a page or a window that opens the assistant beside it, about what is on the screen. Like the button of the
 * header it is there only for a role that may ask the assistant, while the assistant is switched on.
 */
const props = defineProps<{
  topic: AssistantTopic;
  moduleId?: number | null;
  moduleName?: string;
}>();

const { t } = useI18n();
const store = useAssistantStore();
const authStore = useAuthStore();
const mayAsk = computed(() => authStore.userInfo.buttons.includes('assistant:chat'));

function read() {
  if (mayAsk.value && !store.status) store.loadStatus();
}
onMounted(read);
watch(mayAsk, read);

function open() {
  store.askAbout({ topic: props.topic, moduleId: props.moduleId ?? undefined, moduleName: props.moduleName ?? '' });
}
</script>

<template>
  <NButton v-if="mayAsk && store.enabled" size="small" secondary type="info" data-assistant-entry @click="open">
    <template #icon><SvgIcon icon="carbon:bot" /></template>
    {{ t('page.assistant.askAssistant') }}
  </NButton>
</template>
