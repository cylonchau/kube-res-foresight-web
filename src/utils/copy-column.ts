import { h, isVNode } from 'vue';
import CopyText from '@/components/common/copy-text.vue';
import CopyableCell from '@/components/common/copyable-cell.vue';

/** the content of a cell with a copy icon; an empty cell and a cell that already has its own icon are left as they are */
export function copyable(content: unknown) {
  if (content === undefined || content === null || content === '' || content === '-') return content ?? '-';
  // a cell that already has its own icon, or one that says there is no value (data-no-copy)
  if (isVNode(content) && (content.type === CopyText || content.props?.['data-no-copy'])) return content;
  return h(CopyableCell, null, { default: () => content });
}
