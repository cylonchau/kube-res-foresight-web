<script setup lang="ts">
import { computed } from 'vue';
import { NTag } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import { classBasis } from '@/utils/resource-class';

defineOptions({ name: 'ResourceClassTag' });

/**
 * The resource class of a module, the one every page shows: CPU-intensive or memory-intensive, with what it comes from on hover; "not evaluated" while nothing says. With
 * `explain` the basis is written beside the tag.
 */
const props = withDefaults(defineProps<{ value?: Api.Forecast.ModuleClass | null; explain?: boolean }>(), {
  value: null,
  explain: false
});
const { t } = useI18n();
const basis = computed(() => classBasis(props.value, (key, named) => t(`page.resourceClass.${key}`, named ?? {})));
</script>

<template>
  <span class="inline-flex flex-wrap items-center gap-8px" :title="explain ? undefined : basis">
    <NTag
      size="small"
      :bordered="false"
      :type="value?.class === 'memory' ? 'warning' : value?.class === 'cpu' ? 'info' : 'default'"
    >
      {{ t(`page.resourceClass.${value?.class || 'unknown'}`) }}
    </NTag>
    <span v-if="explain" class="opacity-75">{{ basis }}</span>
  </span>
</template>
