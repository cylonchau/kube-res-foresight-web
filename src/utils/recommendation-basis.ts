/**
 * Where a recommendation comes from, on what basis its figures were worked out and over which stretch of time: the same words in the
 * list of the recommendations and in the explanation of one.
 */
import { decisionModeOfName } from './decision-mode.ts';

export interface BasisDetail {
  decision_mode?: string;
  algorithm?: string;
  score?: number;
  rule?: { calculation?: { caliber?: string; period?: string } | null };
  /** why a figure did not come the way that should decide it, by resource */
  degraded?: Record<string, string>;
  policy?: {
    headroom_ratio?: number;
    capacity_reserve?: number;
    horizon_minutes?: number;
    lookback_hours?: number;
    min_score?: number;
    min_seasons?: number;
    ttl_seconds?: number;
    rule_max_age_minutes?: number;
  };
}

type Say = (key: string, named?: Record<string, unknown>) => string;

/** the detail of a recommendation as stored (JSON text) or already read */
export function basisDetailOf(detail: string | object | null | undefined): BasisDetail {
  if (!detail) return {};
  if (typeof detail !== 'string') return detail as BasisDetail;
  try {
    return JSON.parse(detail) as BasisDetail;
  } catch {
    return {};
  }
}

/** forecast, fixed formula, one of the strategies, or nothing; "" for a recommendation made before the way was recorded */
export const sourceOfDecision = (name: string | null | undefined) => (name ? decisionModeOfName(name) : '');

/** the basis of the figures: the percentile of the fixed formula, the algorithm of a forecast, else what the strategy sets */
export function caliberText(mode: string, detail: BasisDetail, say: Say) {
  if (mode === 'recommend') return detail.rule?.calculation?.caliber || 'MAX';
  if (mode === 'algorithm')
    return detail.algorithm ? say('caliberForecast', { algorithm: detail.algorithm }) : say('caliberNoForecast');
  if (mode === 'none') return say('caliberNone');
  return mode ? say('caliberStrategy') : '-';
}

/** the stretch of time the figures stand on: the statistics window of the formula, the horizon and history of a forecast */
export function windowText(mode: string, detail: BasisDetail, say: Say) {
  if (mode === 'recommend') return detail.rule?.calculation?.period || '-';
  if (mode === 'algorithm' && detail.policy?.horizon_minutes)
    return say('windowForecast', {
      horizon: detail.policy.horizon_minutes,
      lookback: detail.policy.lookback_hours ?? '-'
    });
  return '-';
}
