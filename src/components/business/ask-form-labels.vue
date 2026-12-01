<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import SvgIcon from '@/components/custom/svg-icon.vue';
import { useAskAi } from '@/hooks/business/use-ask-ai';
import type { AssistantTopic } from '@/store/modules/assistant';
import { labelOfItem, valueOfItem, windowFacts } from '@/utils/window-facts';

defineOptions({ name: 'AskFormLabels' });

/**
 * Gives every form label inside it a "问 AI" about that field with what it holds now, whichever component the field comes from. The
 * question carries the other fields of the window too, saved or not.
 */
const props = defineProps<{ topic: AssistantTopic; moduleId?: number | null; moduleName?: string }>();
const { t } = useI18n();
const { available, ask } = useAskAi();

const root = ref<HTMLElement | null>(null);
interface Target {
  id: number;
  el: Element;
}
const labels = shallowRef<Target[]>([]);
const ids = new WeakMap<Element, number>();
let next = 0;
let frame = 0;

/** the labels on the page now; the list is only replaced when they changed (the icons put into them are changes too) */
function collect() {
  frame = 0;
  const found = Array.from(root.value?.querySelectorAll('.n-form-item-label__text') ?? [], el => {
    if (!ids.has(el)) {
      next += 1;
      ids.set(el, next);
    }
    return { id: ids.get(el) as number, el };
  });
  if (found.length === labels.value.length && found.every((item, i) => item.el === labels.value[i].el)) return;
  labels.value = found;
}

const observer = new MutationObserver(() => {
  if (!frame) frame = requestAnimationFrame(collect);
});
onMounted(() => {
  if (root.value) observer.observe(root.value, { childList: true, subtree: true });
  collect();
});
onBeforeUnmount(() => {
  observer.disconnect();
  cancelAnimationFrame(frame);
});

function open(event: Event) {
  const item = (event.currentTarget as HTMLElement).closest('.n-form-item');
  const label = labelOfItem(item);
  if (!label) return;
  ask({
    topic: props.topic,
    moduleId: props.moduleId ?? undefined,
    moduleName: props.moduleName ?? '',
    field: { label, value: valueOfItem(item) },
    facts: windowFacts(root.value)
  });
}
</script>

<template>
  <div ref="root">
    <slot />
    <template v-if="available">
      <Teleport v-for="item in labels" :key="item.id" :to="item.el">
        <span
          class="ask-label"
          role="button"
          tabindex="0"
          :title="t('page.assistant.askAi')"
          :aria-label="t('page.assistant.askAi')"
          data-ask-field
          @click.stop.prevent="open"
          @keydown.enter.stop="open"
        >
          <SvgIcon icon="carbon:bot" />
        </span>
      </Teleport>
    </template>
  </div>
</template>

<style scoped>
.ask-label {
  display: inline-flex;
  margin-left: 4px;
  vertical-align: -2px;
  cursor: pointer;
  font-size: 13px;
  opacity: 0.4;
}
.ask-label:hover {
  opacity: 1;
  color: rgb(var(--primary-color));
}
</style>
