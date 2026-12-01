/** Words put together in the punctuation of the page's language. */
import { $t } from '@/locales';

export const joinList = (items: unknown[]) => items.join($t('common.listSep'));
export const joinClauses = (items: unknown[]) => items.join($t('common.semicolon'));
export const inParens = (text: string | number) => $t('common.inParens', { text });
export const labelled = (label: string, value: string | number) => `${label}${$t('common.colon')}${value}`;
