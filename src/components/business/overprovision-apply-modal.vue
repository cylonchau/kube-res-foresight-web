<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NAlert, NButton, NModal, NSpace, NTag, useMessage } from 'naive-ui';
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
const module = ref<Api.Forecast.Module | null>(null);
/** what the module holds now: the floor and the cap hold the Requests that are applied, so the items are made from it (and made again when it is read) */
const current = computed(() => figuresOf(module.value));
const items = computed(() => applyItems(props.detail, props.scheme, props.caliber, current.value));
const caliberName = computed(() => (props.caliber === 'all' ? 'MAX' : props.caliber));
const chosen = ref<ApplyTarget[]>([]);
const saving = ref(false);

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
    :style="{ width: 'min(1240px, 94vw)' }"
    :content-style="{ maxHeight: 'calc(100vh - 220px)', overflowY: 'auto' }"
  >
    <template #header>
      <span class="inline-flex items-center gap-6px">
        {{
          t(`page.overprovision.applyTitle${scheme === 'replicas' ? 'Replicas' : 'Config'}`, { caliber: caliberName })
        }}
        <IconTooltip icon="mdi-help-circle" placement="bottom">
          <div class="max-w-460px leading-22px">
            {{
              t(`page.overprovision.applyDesc${scheme === 'replicas' ? 'Replicas' : 'Config'}`, {
                caliber: caliberName
              })
            }}
            {{ t('page.overprovision.applyDesc') }}
          </div>
        </IconTooltip>
      </span>
    </template>
    <div class="flex-col gap-10px">
      <!-- what this applies will change, and what it leaves alone, in colours that stand out -->
      <NAlert type="warning" :show-icon="false" class="impact" data-apply-impact>
        <div class="impact-line">
          <NTag size="small" type="warning" :bordered="false" class="impact-tag">
            {{ t('page.overprovision.applyImpactChange') }}
          </NTag>
          <span>{{ t(`page.overprovision.applyImpact_${scheme}_change`) }}</span>
        </div>
        <div class="impact-line">
          <NTag size="small" type="success" :bordered="false" class="impact-tag">
            {{ t('page.overprovision.applyImpactKeep') }}
          </NTag>
          <span>{{ t(`page.overprovision.applyImpact_${scheme}_keep`) }}</span>
        </div>
        <div class="impact-line">
          <NTag size="small" type="info" :bordered="false" class="impact-tag">
            {{ t('page.overprovision.applyImpactWhen') }}
          </NTag>
          <span>
            {{ module?.enabled ? `${t('page.overprovision.applyEnabled')} ` : ''
            }}{{ t(`page.overprovision.applyImpact_${scheme}_when`) }}
          </span>
        </div>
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

<style scoped>
.impact-line {
  display: flex;
  align-items: baseline;
  gap: 8px;
  line-height: 22px;
}

.impact-tag {
  flex-shrink: 0;
  font-weight: 600;
}
</style>
