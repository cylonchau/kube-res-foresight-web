<script setup lang="ts">
import { ref, shallowRef, watch } from 'vue';
import { NButton, NCard } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import { fetchReplicaAnalysis } from '@/service/api';
import { formatDateTime } from '@/utils/date';
import ReplicaGuardView from './replica-guard-view.vue';
const props = defineProps<{ moduleId: number }>();
const { t } = useI18n();
const r = (key: string) => t(`page.rule.guard.${key}`);
const job = shallowRef<Awaited<ReturnType<typeof fetchReplicaAnalysis>>['data']>();
const trial = shallowRef<Api.Rule.ReplicaGuard>();
const busy = ref(false);
const failed = ref(false);
let seq = 0;
async function load(preview = false) {
  const n = ++seq;
  trial.value = undefined;
  failed.value = false;
  if (!props.moduleId) return;
  busy.value = true;
  try {
    const { data } = await fetchReplicaAnalysis(props.moduleId, preview);
    if (n !== seq) return;
    failed.value = !data;
    if (!data) return;
    if (preview && data.guard) trial.value = data.guard;
    else job.value = data;
  } finally {
    if (n === seq) busy.value = false;
  }
}
watch(
  () => props.moduleId,
  () => {
    job.value = undefined;
    load();
  },
  { immediate: true }
);
</script>

<template>
  <NCard :bordered="false" class="mb-16px rounded-16px">
    <div class="mb-12px flex flex-wrap items-center gap-12px">
      <h3 class="mr-auto text-16px font-semibold">{{ r('analysisTitle') }}</h3>
      <NButton :loading="busy" @click="load()">{{ r('readJob') }}</NButton>
      <NButton v-if="job?.guard" :disabled="busy" secondary type="primary" @click="load(true)">
        {{ r('trial') }}
      </NButton>
    </div>
    <p class="mb-16px text-13px leading-22px opacity-75">{{ r('scope') }}</p>
    <p v-if="failed" class="text-warning">{{ r('readFailed') }}</p>
    <p v-if="job?.issue">{{ r(job.issue) }}</p>
    <ReplicaGuardView v-if="job?.guard" :guard="job.guard" />
    <div v-if="job?.execution" class="flex flex-wrap gap-10px">
      <strong>{{ r('action') }} #{{ job.execution.decision_version }}</strong>
      <span>{{ formatDateTime(job.execution.created_at) }}</span>
      <span>{{ job.execution.current }} → {{ job.execution.desired }}</span>
      <span>{{ t(`page.forecast.recommendations.result_${job.execution.result}`, job.execution.result) }}</span>
    </div>
    <p v-else-if="job?.guard?.version" class="opacity-75">{{ r('noAction') }}</p>
    <div v-if="trial" class="mt-18px">
      <strong>{{ r('trial') }}</strong>
      <p class="my-8px leading-22px">{{ r('trialHint') }}</p>
      <ReplicaGuardView :guard="trial" />
    </div>
  </NCard>
</template>
