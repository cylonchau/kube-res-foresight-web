<script setup lang="ts">
import SnapshotBasis from '@/components/business/snapshot-basis.vue';
import { computed, ref, watch } from 'vue';
import { NModal, NSpin } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import NeedCompare from '@/components/business/need-compare.vue';
import { fetchModuleNeed } from '@/service/api';
import { reasonText } from '@/utils/reason';

defineOptions({ name: 'ModuleNeedModal' });

/**
 * What a module needs now, asked before it is configured to act: read-only, it works for a module that is disabled or only observes. The
 * bounds can be changed from here when they are what holds the recommendation away from the need.
 */
interface Props {
  moduleId: number | null;
  name?: string;
}
const props = withDefaults(defineProps<Props>(), { name: '' });
const emit = defineEmits<{ close: []; applied: [] }>();
const { t } = useI18n();

const loading = ref(false);
const result = ref<Api.Forecast.ModuleNeed | null>(null);
const failed = ref('');

let loadSeq = 0;
async function load() {
  const id = props.moduleId;
  const seq = ++loadSeq;
  if (!id) return;
  loading.value = true;
  result.value = null;
  failed.value = '';
  try {
    const { data, error } = await fetchModuleNeed(id);
    if (seq !== loadSeq) return;
    if (error || !data) failed.value = t('page.forecast.need.failed');
    else result.value = data;
  } finally {
    if (seq === loadSeq) loading.value = false;
  }
}

/** the figures that fell back, those with the same reason said in one line */
const notes = computed(() => {
  const grouped = new Map<string, string[]>();
  for (const [field, note] of Object.entries(result.value?.degrade_notes ?? {})) {
    const text = reasonText(String(note));
    grouped.set(text, [...(grouped.get(text) ?? []), t(`page.moduleState.field_${field}`)]);
  }
  return [...grouped].map(([text, fields]) => ({ text, fields: fields.join(t('page.moduleState.join')) }));
});

function applied() {
  load();
  emit('applied');
}

watch(() => props.moduleId, load);
</script>

<template>
  <NModal
    :show="Boolean(moduleId)"
    preset="card"
    :title="t('page.forecast.need.modalTitle', { name })"
    class="w-900px max-w-95vw"
    @update:show="value => !value && emit('close')"
  >
    <NSpin :show="loading">
      <div class="max-h-70vh overflow-auto min-h-160px flex flex-col gap-10px">
        <div v-if="failed" class="text-13px">{{ failed }}</div>
        <template v-if="result">
          <SnapshotBasis
            :version="result.version"
            :label="result.version_label"
            :need="result.need"
            :guard="result.replica_guard"
          />
          <div v-if="notes.length" class="flex flex-col gap-2px text-13px opacity-80">
            <span v-for="note in notes" :key="note.text">
              {{ note.fields }}{{ t('page.moduleState.colon') }}{{ note.text }}
            </span>
          </div>
          <NeedCompare :need="result.need" :module-id="moduleId ?? undefined" @applied="applied" />
        </template>
      </div>
    </NSpin>
  </NModal>
</template>
