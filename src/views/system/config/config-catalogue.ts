import { CONFIG_NOTES, type ConfigNote } from './config-notes';

export type { ConfigNote };

export type ConfigCategory =
  | 'auth'
  | 'ldap'
  | 'forecast'
  | 'analysis'
  | 'operator'
  | 'cluster'
  | 'query'
  | 'assistant'
  | 'ui'
  | 'http'
  | 'notify';
export const CONFIG_CATEGORIES: ConfigCategory[] = [
  'auth',
  'ldap',
  'forecast',
  'analysis',
  'operator',
  'cluster',
  'query',
  'assistant',
  'ui',
  'http',
  'notify'
];
const PREFIXES: [string, ConfigCategory][] = [
  ['ldap.', 'ldap'],
  ['forecast.', 'forecast'],
  ['analysis.', 'analysis'],
  ['recommendation.', 'analysis'],
  ['operator.', 'operator'],
  ['cluster.', 'cluster'],
  ['inventory.', 'cluster'],
  ['upgrade.', 'cluster'],
  ['query.', 'query'],
  ['grafana.', 'query'],
  ['assistant.', 'assistant'],
  ['ui.', 'ui'],
  ['platform.', 'ui'],
  ['http.', 'http'],
  ['cache.', 'http'],
  ['notify.', 'notify']
];
export function categoryOf(key: string): ConfigCategory {
  return PREFIXES.find(([prefix]) => key.startsWith(prefix))?.[1] ?? 'auth';
}

export function noteOf(key: string): ConfigNote | undefined {
  return CONFIG_NOTES[key];
}
