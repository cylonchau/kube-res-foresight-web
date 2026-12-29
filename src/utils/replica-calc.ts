/**
 * The calculation of the replicas of a result of the recommendation mode, as the explanation of a decision writes it out: which percentile it rests on, what each resource asked of
 * the replicas (the use of all the Pods, the Requests of one, the share wanted, the count before it is rounded), and what held the count (the bounds, the pace, the tolerance of a
 * scale-in). The platform keeps it with the result (RuleDecision.replicas_plan); nothing here decides anything, it only reads what was used.
 */
export interface ReplicaCalc {
  plan: Api.Overprovision.ReplicaPlan;
  /** P90, P95, P99, or MAX (the largest of the three) */
  caliber: string;
  /** a count below the one that runs is taken only when the need is under this share of it less than whole (0.1 = 10%) */
  tolerance: number;
  cooldown_up_seconds: number;
  cooldown_down_seconds: number;
  provisional?: boolean;
}

/** the calculation kept with a result; null for a result stored before it was kept, or text that is not one */
export function parseReplicaCalc(text: string | null | undefined): ReplicaCalc | null {
  if (!text) return null;
  try {
    const value = JSON.parse(text) as ReplicaCalc;
    return value?.plan && Array.isArray(value.plan.resources) ? value : null;
  } catch {
    return null;
  }
}

/** what a resource asks of the replicas before it is rounded up: the largest of the parts that counted and of the guard of the Limits */
export function exactNeed(need: Api.Overprovision.ReplicaNeed): number {
  if (typeof need.exact === 'number') return need.exact;
  const counted = (need.parts ?? []).filter(part => part.counted).map(part => part.needed);
  return Math.max(0, need.limit_needed ?? 0, ...counted);
}

/** the part that asks the most among those that counted (the one that decided the count of the resource) */
export function decidingPart(need: Api.Overprovision.ReplicaNeed) {
  const counted = (need.parts ?? []).filter(part => part.counted);
  return counted.reduce<Api.Overprovision.ReplicaPart | null>(
    (best, part) => (!best || part.needed > best.needed ? part : best),
    null
  );
}

export interface ReplicaWhy {
  /** the key of the sentence (page.forecast.replicaCalc.why_<key>) and what it is told */
  key: string;
  params: Record<string, string | number>;
}

/**
 * Why the count is what it is, one sentence for each thing that took part. decided is the replicas of the decision after everything else (periods, a bypass), and running what
 * the workload has now. The figures are said as they are: the count before it is rounded is shown with two decimals.
 */
export function replicaWhy(
  calc: ReplicaCalc,
  decided: number | null,
  name: (resource: string) => string
): ReplicaWhy[] {
  const { plan } = calc;
  const out: ReplicaWhy[] = [];
  const needs = plan.resources ?? [];
  const bound = needs.find(need => need.resource === plan.binding) ?? needs[0];
  if (bound) {
    const exact = exactNeed(bound);
    out.push({
      key: exact < 1 ? 'least' : 'binding',
      params: { resource: name(bound.resource), exact: exact.toFixed(2), raw: plan.raw }
    });
  }
  const reasons = plan.reasons ?? [];
  if (reasons.includes('replicas_floor')) out.push({ key: 'floor', params: { min: plan.limits.min } });
  if (reasons.includes('replicas_ceiling')) out.push({ key: 'ceiling', params: { max: plan.limits.max } });
  if (reasons.includes('replicas_limit')) out.push({ key: 'guard', params: {} });
  if (reasons.includes('replicas_limited')) out.push({ key: 'limited', params: {} });
  if (reasons.includes('replicas_band') && bound) {
    const exact = exactNeed(bound);
    const clear = Math.max(plan.raw, 1);
    out.push({
      key: 'band',
      params: {
        tolerance: Math.round(calc.tolerance * 100),
        exact: exact.toFixed(2),
        count: clear,
        limit: (clear * (1 - calc.tolerance)).toFixed(2),
        needed: plan.needed
      }
    });
  }
  if (plan.this_round && plan.this_round !== plan.needed) {
    out.push({ key: 'step', params: { needed: plan.needed, round: plan.this_round } });
  }
  if (plan.direction === 'in' && calc.cooldown_down_seconds <= 0) out.push({ key: 'nocooldown', params: {} });
  if (calc.provisional) out.push({ key: 'provisional', params: { running: plan.current } });
  if (decided !== null && decided > 0 && decided !== plan.needed) {
    out.push({ key: 'final', params: { needed: plan.needed, decided } });
  }
  return out;
}

/** Read only the inputs retained with this decision. A trial has no effect. */
export function appliedGuard(g?: Api.Rule.ReplicaGuard) {
  if (g?.settings?.mode !== 2 || !g.target) return null;
  const floor = g.hold && g.current > 0 ? g.current : 0;
  const demand = Math.max(g.base, g.short || 0, g.emergency || 0);
  const inputs = { base: g.base, short: g.short, emergency: g.emergency, floor };
  const trigger = g.hold
    ? g.windows?.find(w => w.issue || w.need >= g.current || (!w.minutes && w.need > 0))
    : undefined;
  return { g, inputs, peak: Math.max(demand, floor), trigger, maintained: floor > demand && g.target === floor };
}
