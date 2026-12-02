<script setup lang="ts">
import { computed, watch } from 'vue';
import { useRoute } from 'vue-router';
import { NDrawer, NDrawerContent } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import AssistantChat from '@/components/business/assistant-chat.vue';
import { useAssistantStore } from '@/store/modules/assistant';
import AiIcon from '@/components/custom/ai-icon.vue';

defineOptions({ name: 'AssistantDrawer' });

/**
 * The assistant beside a page and the windows open on it: the same conversation as in the header, with the module or the
 * window it was opened from going with each question, and questions about that ready to ask.
 */
const { t } = useI18n();
const store = useAssistantStore();

const title = computed(() => {
  const name = store.subject?.moduleName;
  return name ? `${t('page.assistant.title')} · ${name}` : t('page.assistant.title');
});
const starters = computed(() => {
  const topic = store.subject?.topic;
  if (!topic) return undefined;
  // a window about one module asks about that module; without one, about modules and their parameters
  if (topic === 'resources') {
    return ['resourceVerdict', 'resourceRecommended', 'resourceReplicas'].map(key => ({
      key,
      text: t(`page.assistant.ask_${key}` as App.I18n.I18nKey)
    }));
  }
  const keys = store.subject?.moduleId
    ? ['moduleSettings', 'moduleState', 'moduleProblem', 'modulePace']
    : ['formMeaning', 'formReplicas', 'formDecision'];
  if (topic === 'params' && store.subject?.moduleId) keys.splice(1, 1, 'paramsEffective');
  // what stands out in the window is asked about first
  const own = (store.subject?.starters ?? []).map((text, i) => ({ key: `own${i}`, text }));
  return [...own, ...keys.map(key => ({ key, text: t(`page.assistant.ask_${key}` as App.I18n.I18nKey) }))].slice(0, 4);
});

// it was opened about what is on the screen: another page closes it
const route = useRoute();
watch(
  () => route.path,
  () => store.closeDrawer()
);
</script>

<template>
  <NDrawer
    :show="store.drawerOpen"
    placement="right"
    :mask-closable="true"
    width="min(680px, 100vw)"
    @update:show="value => !value && store.closeDrawer()"
  >
    <NDrawerContent closable body-content-style="display: flex; flex-direction: column; height: 100%; padding: 0">
      <template #header>
        <span class="inline-flex items-center gap-8px">
          <AiIcon :size="14" />
          {{ title }}
        </span>
      </template>
      <div v-if="store.subject?.topic === 'edit'" class="px-12px pt-8px text-12px opacity-70">
        {{ t('page.assistant.formSent') }}
      </div>
      <AssistantChat class="min-h-0 flex-1" :suggestions="starters" />
    </NDrawerContent>
  </NDrawer>
</template>
