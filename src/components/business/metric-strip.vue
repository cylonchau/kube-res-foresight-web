<script setup lang="ts">
defineProps<{
  items: ReadonlyArray<
    readonly [
      label: string,
      value: string | number,
      icon: string,
      tone: 'primary' | 'blue' | 'teal' | 'amber' | 'purple'
    ]
  >;
  compact?: boolean;
}>();
</script>

<template>
  <dl class="metric-strip" :class="{ 'is-compact': compact }">
    <div v-for="[label, value, icon, tone] in items" :key="label" :data-tone="tone">
      <dt>
        <SvgIcon :icon="icon" aria-hidden="true" />
        {{ label }}
      </dt>
      <dd>{{ value }}</dd>
    </div>
  </dl>
</template>

<style scoped>
.metric-strip {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(162px, 100%), 1fr));
  gap: 10px;
  margin: 0;
}
.metric-strip > div {
  --tone: var(--panel-accent);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-width: 0;
  gap: 8px;
  padding: 12px 14px;
  border: 1px solid var(--panel-edge);
  border-radius: 8px;
  background: var(--panel-bg);
  box-shadow: var(--panel-shadow);
}
.metric-strip [data-tone='teal'] {
  --tone: #0d9488;
}
.metric-strip [data-tone='blue'] {
  --tone: #3782e6;
}
.metric-strip [data-tone='amber'] {
  --tone: #d97706;
}
.metric-strip [data-tone='purple'] {
  --tone: #9061dc;
}
dt,
dd {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 0;
  overflow-wrap: anywhere;
}
dt {
  color: var(--panel-muted);
  font-size: 12px;
  font-weight: 500;
}
dt :deep(svg) {
  color: var(--tone);
  font-size: 17px;
  flex: none;
}
dd {
  font-size: clamp(17px, 1.4vw, 23px);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--panel-ink);
  line-height: 1.3;
}
.is-compact {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}
.is-compact > div {
  flex-direction: row;
  align-items: center;
  padding: 9px 14px;
}
@media (max-width: 920px) {
  .metric-strip,
  .is-compact {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
  }
  .metric-strip > div {
    padding: 8px 10px;
    gap: 4px;
  }
}
@media (max-height: 680px), (max-width: 520px) {
  .is-compact {
    display: flex;
    overflow-x: auto;
  }
  .is-compact > div {
    flex: none;
    gap: 8px;
    padding: 5px 9px;
  }
  .is-compact dd {
    font-size: 15px;
  }
}
</style>
