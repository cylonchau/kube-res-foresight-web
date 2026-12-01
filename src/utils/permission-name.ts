/**
 * The name of a menu or a button of a page in the language of the page: a menu is named as the side menu names it, a button by its own
 * words; one the console has no words for keeps the name stored with it.
 */
export interface NamedPermission {
  name?: string;
  code?: string;
  type?: string;
}

export function permissionName(
  item: NamedPermission,
  stored: string,
  words: { t: (key: any) => string; te: (key: any) => boolean }
) {
  const code = item.code || '';
  const key = item.type === 'BUTTON' ? `page.manage.role.button.${code.replace(/[:.]/g, '_')}` : `route.${code}`;
  return code && words.te(key) ? words.t(key) : stored;
}
