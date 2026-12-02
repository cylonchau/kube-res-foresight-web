/**
 * What a figure of the resource dashboard list says when it is missing, from the reason the platform gives (see ModuleResources.Errors): a Pod template that sets none, a
 * metric the module has not bound, Prometheus that has nothing in the last hour, a total that cannot be divided, a read that ran out of time, or a read that failed.
 */
export type FigureKind =
  | 'figureUnset'
  | 'figureNoMetric'
  | 'figureNoData'
  | 'figureNeedReplicas'
  | 'figureTimeout'
  | 'figureFailed';

export function figureKind(why: string): FigureKind {
  if (why.includes('Pod template sets none')) return 'figureUnset';
  if (why.includes('has no k8s_')) return 'figureNoMetric';
  if (why.includes('has no data for it')) return 'figureNoData';
  if (why.includes('needs a replicas metric')) return 'figureNeedReplicas';
  if (/deadline exceeded|timeout|timed out/i.test(why)) return 'figureTimeout';
  return 'figureFailed';
}
