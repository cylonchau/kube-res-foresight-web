<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import SvgIcon from '@/components/custom/svg-icon.vue';
import { copyText } from '@/utils/copy';
import { copyValue } from '@/utils/copy-keys';

defineOptions({ name: 'CopyableCell' });

/** Whatever a cell shows, with a copy icon beside it that copies the text on the screen. */
const { t } = useI18n();
const shown = ref<HTMLElement | null>(null);

function read() {
  const el = shown.value;
  if (!el) return '';
  const tags = Array.from(el.querySelectorAll<HTMLElement>('.n-tag'), tag => tag.innerText);
  return copyValue(el.innerText, tags);
}

async function copy() {
  const text = read();
  if (!text) return;
  if (await copyText(text)) window.$message?.success(t('common.copied'));
  else window.$message?.error(t('common.copyFailed'));
}

/** a value cut short by the width of the column is readable on hover */
function name() {
  const el = shown.value;
  if (el) el.title = el.scrollWidth > el.clientWidth ? read() : '';
}
</script>

<template>
  <span class="copyable">
    <span ref="shown" class="copyable__value" @mouseenter="name"><slot /></span>
    <span
      class="copyable__icon"
      role="button"
      tabindex="0"
      :title="t('common.copy')"
      :aria-label="t('common.copy')"
      data-copy-cell
      @click.stop="copy"
      @keydown.enter.stop="copy"
    >
      <SvgIcon icon="mdi:content-copy" />
    </span>
  </span>
</template>

<style scoped>
.copyable {
  display: inline-flex;
  max-width: 100%;
  align-items: center;
  gap: 4px;
  vertical-align: middle;
}
.copyable__value {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.copyable__icon {
  display: inline-flex;
  flex-shrink: 0;
  cursor: pointer;
  font-size: 12px;
  opacity: 0.35;
}
.copyable__icon:hover {
  opacity: 1;
  color: rgb(var(--primary-color));
}
</style>
