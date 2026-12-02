/**
 * What a figure of the resource dashboard list says when it is missing, from the reason the platform gives (see ModuleResources.Errors): a Pod template that sets none, a metric
 * the module has not bound, nothing in Prometheus in the last hour, a total that cannot be divided, neither source having it, a read that ran out of time, or one that failed. When
 * both sources were asked the reasons of the two are in one text, apart by " | ".
 */
export type FigureKind =
  | 'figureUnset'
  | 'figureNoMetric'
  | 'figureNoData'
  | 'figureNeedReplicas'
  | 'figureNoSource'
  | 'figureTimeout'
  | 'figureFailed';

/** a reason that says the source has nothing to give (as against one that says reading it failed) */
const EMPTY_SOURCE = [
  'the operator has not reported',
  'the operator did not find',
  'the report of the operator has no Pod template',
  'the last report of the operator is',
  'has no k8s_',
  'has no data for it',
  'needs a replicas metric'
];

export function figureKind(why: string): FigureKind {
  if (/deadline exceeded|timeout|timed out/i.test(why)) return 'figureTimeout';
  if (why.includes(' | ')) {
    // both sources were asked: if neither failed, neither has the figure
    return why.split(' | ').every(part => EMPTY_SOURCE.some(text => part.includes(text)))
      ? 'figureNoSource'
      : 'figureFailed';
  }
  if (why.includes('Pod template sets none')) return 'figureUnset';
  if (why.includes('has no k8s_')) return 'figureNoMetric';
  if (why.includes('has no data for it')) return 'figureNoData';
  if (why.includes('needs a replicas metric')) return 'figureNeedReplicas';
  return 'figureFailed';
}
