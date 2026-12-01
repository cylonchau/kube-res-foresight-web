import { computed, onMounted, watch } from 'vue';
import { type AssistantSubject, useAssistantStore } from '@/store/modules/assistant';
import { useAuthStore } from '@/store/modules/auth';

/** Whether "问 AI" is offered here: for a role that may ask the assistant, while the assistant is switched on. */
export function useAskAi() {
  const store = useAssistantStore();
  const authStore = useAuthStore();
  const mayAsk = computed(() => authStore.userInfo.buttons.includes('assistant:chat'));
  const read = () => {
    if (mayAsk.value && !store.status) store.loadStatus();
  };
  onMounted(read);
  watch(mayAsk, read);
  return {
    available: computed(() => mayAsk.value && store.enabled),
    ask: (subject: AssistantSubject) => store.askAbout(subject)
  };
}
