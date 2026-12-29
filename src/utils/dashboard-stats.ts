/** Count a workload once across matching modules, even if multiple containers are registered. */
export function moduleCounts(
  rows: ReadonlyArray<{ cluster: string; namespace: string; workload_kind: string; workload: string; enabled: boolean }>
) {
  const namespaces = new Set<string>();
  const workloads = new Set<string>();
  let enabled = 0;
  for (const row of rows) {
    namespaces.add(JSON.stringify([row.cluster, row.namespace]));
    workloads.add(JSON.stringify([row.cluster, row.namespace, row.workload_kind, row.workload]));
    if (row.enabled) enabled++;
  }
  return { modules: rows.length, enabled, namespaces: namespaces.size, workloads: workloads.size };
}

/** Summarize plotted observations only. Do not fold in targets or reference lines. */
export function sampleStats(ts: number[], values: number[]) {
  let lastAt = -Infinity;
  let last = 0;
  let peak = -Infinity;
  for (let i = 0; i < ts.length; i++) {
    const value = values[i];
    if (!Number.isFinite(ts[i]) || !Number.isFinite(value)) continue;
    if (ts[i] >= lastAt) {
      lastAt = ts[i];
      last = value;
    }
    peak = Math.max(peak, value);
  }
  return lastAt === -Infinity ? null : { lastAt, last, peak };
}
