import { formatBytes, formatMilli } from './format.ts';

/** The bases in the order the platform shows them. */
export const CALIBERS: Api.RecommendationMode.Caliber[] = ['P90', 'P95', 'P99', 'MAX'];

export type HistoryMetric = 'cpu_milli' | 'memory_bytes' | 'replicas';

export interface HistoryLine {
  name: string;
  /** [time in ms, value]; a null value leaves a gap */
  data: Array<[number, number | null]>;
  dashed?: boolean;
}

/**
 * The lines of the history chart for one figure: one per basis that has any value, and the line of what the workload had (dashed) when it
 * was known.
 */
export function historyLines(history: Api.RecommendationMode.History, metric: HistoryMetric, currentName: string) {
  const points = (list: Api.RecommendationMode.HistoryPoint[]) =>
    list.map(point => [point.at * 1000, point[metric]] as [number, number | null]);
  const lines: HistoryLine[] = CALIBERS.map(caliber => ({
    name: caliber,
    data: points(history.series[caliber] || [])
  }));
  lines.push({ name: currentName, data: points(history.current || []), dashed: true });
  return lines.filter(line => line.data.some(point => point[1] !== null));
}

/** A figure of the history as it is read: CPU in millicores or cores, memory in binary units, replicas as a count. */
export function historyValue(metric: HistoryMetric, value: number | null | undefined) {
  if (value === null || value === undefined) return '-';
  if (metric === 'cpu_milli') return formatMilli(value);
  if (metric === 'memory_bytes') return formatBytes(value, 2);
  return String(value);
}

/** "P90 / P95 / P99 / MAX" of a use, each in the unit given; '-' when nothing was measured. */
export function useQuad(values: number[], unit: 'cpu' | 'memory') {
  if (values.every(value => !value)) return '-';
  return values.map(value => (unit === 'cpu' ? formatMilli(value * 1000) : formatBytes(value, 1))).join(' / ');
}

/** The figure of the fixed formula a metric of a module reads as: memory and replicas as themselves, everything else beside the CPU. */
export function figureOfKind(kind: string): HistoryMetric {
  if (kind === 'memory') return 'memory_bytes';
  if (kind === 'replicas') return 'replicas';
  return 'cpu_milli';
}
