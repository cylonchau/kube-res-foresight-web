/**
 * The columns of a list whose value is worth copying: names, identifiers, settings and the figures of a resource. The shared list table gives their cells a copy icon; a column may say
 * `copy: true` or `copy: false` itself.
 */
export const COPY_KEYS: ReadonlySet<string> = new Set([
  'name',
  'module',
  'workload',
  'namespace',
  'target',
  'target_name',
  'cluster',
  'node_pool',
  'node_selector',
  'node_labels',
  'datasource_name',
  'mapping_name',
  'username',
  'nickName',
  'user_name',
  'owner_name',
  'client_name',
  'email',
  'phone',
  'code',
  'metric',
  'component',
  'hpa_name',
  'request_uid',
  'request_id',
  'record_id',
  'access_key',
  'version',
  'model_version',
  'decision_version',
  'algorithm',
  'algorithm_id',
  'config_key',
  'config_value',
  'base_url',
  'endpoint',
  'model',
  'query',
  'cron_expr',
  'path',
  'client_ip',
  'params',
  'spec',
  'fe_route',
  'fe_component',
  'cpu',
  'memory',
  'gpu',
  'replicas',
  'cpu_milli',
  'memory_bytes',
  'recommended_cpu',
  'recommended_memory',
  'cpu_request',
  'cpu_limit',
  'memory_request',
  'memory_limit',
  'requests',
  'limits',
  'current',
  'desired',
  'recommended',
  'original',
  'hpa_replicas',
  'hpa_bounds'
]);

export function wantsCopy(column: { key?: string | number; type?: string; copy?: boolean }) {
  if (column.type || column.key === undefined) return false;
  return column.copy ?? COPY_KEYS.has(String(column.key));
}

/**
 * What a cell copies: its text without the tags that qualify it ("fixed formula" beside a figure), unless the tags are all there is. Nothing for an empty cell.
 */
export function copyValue(text: string, tags: string[]) {
  const clean = (value: string) => value.replace(/\s+/g, ' ').trim();
  const whole = clean(text);
  const bare = clean(tags.reduce((rest, tag) => (clean(tag) ? rest.replace(tag, ' ') : rest), text));
  const value = bare && bare !== '-' ? bare : whole;
  return value === '-' ? '' : value;
}
