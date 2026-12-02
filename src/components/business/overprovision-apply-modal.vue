<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NAlert, NButton, NModal, NSpace, useMessage } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import OverprovisionApplyTable from '@/components/business/overprovision-apply-table.vue';
import { fetchGetForecastModule, fetchUpdateForecastModule } from '@/service/api';
import {
  type ApplyCaliber,
  type ApplyScheme,
  type ApplyTarget,
  applyItems,
  figuresOf,
  notWritten,
  payloadOf
} from '@/utils/overprovision-apply';
import { reasonText } from '@/utils/reason';

defineOptions({ name: 'OverprovisionApplyModal' });

/**
 * The recommendations of one way of the resource dashboard put in the module: the replicas (the Pod stays), or the Pod (the Requests of the CPU and the memory and the ratio of their
 * Limits; the replicas stay). The two are applied one at a time, each at the caliber chosen on the page. Each recommendation goes in the field the person chooses (the usual one
 * first); only the ticked rows are sent. What changes is the module's parameters; the workload in the cluster is not touched.
 */
interface Props {
  show: boolean;
  moduleId: number;
  detail: Api.Overprovision.Detail | null;
  scheme: ApplyScheme;
  caliber: ApplyCaliber;
}
const props = defineProps<Props>();
const emit = defineEmits<{ 'update:show': [value: boolean]; applied: [] }>();
const { t } = useI18n();
const message = useMessage();

const visible = computed({ get: () => props.show, set: value => emit('update:show', value) });
const items = computed(() => applyItems(props.detail, props.scheme, props.caliber));
const caliberName = computed(() => (props.caliber === 'all' ? 'MAX' : props.caliber));
const chosen = ref<ApplyTarget[]>([]);
const module = ref<Api.Forecast.Module | null>(null);
const saving = ref(false);

const current = computed(() => figuresOf(module.value));
/** why the last try was not kept, and the figures the module answered with that are not the ones put in */
const failure = ref('');

watch(
  () => props.show,
  async shown => {
    if (!shown) return;
    module.value = null;
    failure.value = '';
    const { data } = await fetchGetForecastModule(props.moduleId);
    module.value = data ?? null;
  }
);

async function apply() {
  if (!chosen.value.length) {
    message.warning(t('page.overprovision.applyNone'));
    return;
  }
  saving.value = true;
  failure.value = '';
  try {
    const { data, error } = await fetchUpdateForecastModule(
      props.moduleId,
      payloadOf(chosen.value) as Api.Forecast.ModulePayload
    );
    if (error) {
      const response = (error as any)?.response?.data;
      failure.value = t('page.overprovision.applyFailed', {
        reason: reasonText(response?.msg || response?.message || (error as any)?.message)
      });
      return;
    }
    // what the module answered is read back against what was put in: a figure it kept as another is said, not reported as applied
    const kept = notWritten(chosen.value, data);
    module.value = data ?? module.value;
    emit('applied');
    if (kept.length) {
      failure.value = t('page.overprovision.applyNotKept', {
        fields: kept.map(target => t(`page.overprovision.applyField_${target.field}`)).join('、')
      });
      return;
    }
    message.success(t('page.overprovision.applyDone', { n: chosen.value.length }));
    visible.value = false;
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <NModal
    v-model:show="visible"
    preset="card"
    :title="
      t(`page.overprovision.applyTitle${scheme === 'replicas' ? 'Replicas' : 'Config'}`, { caliber: caliberName })
    "
    class="w-880px max-w-95vw"
  >
    <div class="flex-col gap-10px">
      <div class="text-12px leading-20px opacity-75">
        {{
          t(`page.overprovision.applyDesc${scheme === 'replicas' ? 'Replicas' : 'Config'}`, { caliber: caliberName })
        }}
        {{ t('page.overprovision.applyDesc') }}
      </div>
      <NAlert v-if="module?.enabled" type="warning" :show-icon="false">
        {{ t('page.overprovision.applyEnabled') }}
      </NAlert>
      <NAlert v-if="failure" type="error" :show-icon="false" data-apply-failure>{{ failure }}</NAlert>
      <div v-if="!items.length" class="py-16px text-center opacity-70">{{ t('page.overprovision.applyEmpty') }}</div>
      <OverprovisionApplyTable v-else v-model="chosen" :items="items" :current="current" />
      <NSpace justify="end">
        <NButton @click="visible = false">{{ t('common.cancel') }}</NButton>
        <NButton type="primary" :loading="saving" :disabled="!items.length || !chosen.length" @click="apply">
          {{ t('page.overprovision.applyRun', { n: chosen.length }) }}
        </NButton>
      </NSpace>
    </div>
  </NModal>
</template>
