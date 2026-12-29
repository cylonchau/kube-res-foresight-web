const names: Record<string, [string, string]> = {
  'forecast.rule': ['长期历史计算', 'Long-term history'],
  'forecast.replica_guard': ['短期实时与紧急保护', 'Short-term and emergency protection'],
  'forecast.run': ['预测与推荐流水线', 'Forecast and recommendation'],
  'forecast.overprovision': ['资源超配分析', 'Resource analysis'],
  'forecast.score': ['算法评分与排名', 'Algorithm scoring'],
  'forecast.evaluate': ['预测实测评估', 'Forecast evaluation'],
  'forecast.backtest': ['算法回测', 'Backtesting'],
  'inventory.prune': ['资源快照清理', 'Inventory cleanup'],
  'cluster.prune': ['集群事件清理', 'Cluster event cleanup'],
  'cluster.fill_usage': ['集群用量回填', 'Cluster usage backfill'],
  'ai.schedule': ['AI 定时任务', 'Scheduled AI tasks'],
  'ldap.sync': ['LDAP 用户同步', 'LDAP sync']
};
export function taskName(kind: string, locale: string) {
  return names[kind]?.[locale.startsWith('zh') ? 0 : 1] ?? kind;
}
export function taskOption(kind: string, locale: string) {
  const name = taskName(kind, locale);
  return name === kind ? kind : name + ' · ' + kind;
}
export function taskCatalog(rows: Api.System.Task[], defaults: Api.System.Task[]) {
  const seen = new Set(rows.map(row => row.task_type));
  const missing = defaults
    .filter(row => !seen.has(row.task_type))
    .map((row, index) => ({ ...row, id: -index - 1, catalogOnly: true, enabled: false }));
  const priority = (kind: string) => (kind === 'forecast.rule' ? 0 : kind === 'forecast.replica_guard' ? 1 : 2);
  return [...rows, ...missing].sort((a, b) => priority(a.task_type) - priority(b.task_type));
}

export function taskSearchTerms(kind: string) {
  if (kind === 'forecast.rule') return '长期计算 长期历史 长期保护 P90 P95 P99 MAX';
  if (kind === 'forecast.replica_guard') return '短期计算 短期保护 短期实时 紧急保护 双 MAX 双MAX';
  return '';
}

/** Match a complete window length, including when the system has changed its shortest window. */
export function matchesTaskWindow(query: string, minutes?: number[]) {
  const match = /^(\d+)\s*(?:分钟|min(?:utes?)?)$/i.exec(query.trim());
  return Boolean(match && minutes?.includes(Number(match[1])));
}
