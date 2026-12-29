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
