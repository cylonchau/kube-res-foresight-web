/**
 * A reason the platform gave, in the language of the page: translated on a Chinese page (see utils/reason-rules.ts), as written on an English one.
 */
import { getLocale } from '@/locales';
import { formatPodResources, translateReason } from './reason-rules';

export function reasonText(text: string | null | undefined): string {
  if (!text) return '';
  if (getLocale() !== 'zh-CN') return formatPodResources(text.trim());
  // the reasons of two sources of one figure are in one text, apart by " | "
  return text.includes(' | ') ? text.split(' | ').map(translateReason).join('；') : translateReason(text);
}

/** The actions an operator reports, in the language of the page. */
export function scalingActionText(action: string): string {
  if (getLocale() !== 'zh-CN') return action;
  return (
    ({ ScaleUp: '扩容', ScaleDown: '缩容', None: '无动作', none: '无动作' } as Record<string, string>)[action] || action
  );
}
