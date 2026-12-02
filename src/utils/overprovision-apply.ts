/**
 * What the resource dashboard recommends, as figures a module can take: for each recommendation (the Requests of the CPU and of the memory, the ratio of their Limits to their
 * Requests, the replicas) the fields of the module it can be put in, the first of them being the usual one. The figures are the dashboard's own (the analysis of the
 * recommendation period); nothing is worked out here but the unit a field is kept in (millicores, bytes, a count, a ratio).
 */

const MIB = 1024 * 1024;

/** the fields of a module a recommendation can be put in (the names of the API) */
export type ApplyField =
  | 'pod_cpu_request_milli'
  | 'min_cpu_milli'
  | 'max_cpu_milli'
  | 'fallback_cpu_milli'
  | 'pod_memory_request_bytes'
  | 'min_memory_bytes'
  | 'max_memory_bytes'
  | 'fallback_memory_bytes'
  | 'limit_cpu_ratio'
  | 'limit_memory_ratio'
  | 'min_replicas'
  | 'max_replicas'
  | 'fallback_replicas'
  | 'fixed_replicas'
  | 'node_pool_enabled';

export type ApplyKind = 'cpu' | 'memory' | 'ratio' | 'replicas' | 'pool';

export interface ApplyTarget {
  field: ApplyField;
  /** the value in the unit the module keeps the field in */
  value: number;
}

export interface ApplyItem {
  /** cpuRequests, memoryRequests, cpuLimits, memoryLimits, replicas, normalReplicas or peakReplicas */
  key: string;
  kind: ApplyKind;
  /** the recommendation as the dashboard says it: cores, bytes, a ratio or a count */
  recommended: number;
  /** where it can go; the first is the usual one */
  targets: ApplyTarget[];
  /**
   * the Requests of the Pod are put in several fields at once (the Pod request the module states and the default it falls back to), each ticked on its own; the guardrails
   * (the floor and the cap) are ticked only when they would hold the recommendation off. The rest is put in one field, chosen from a list.
   */
  multi?: boolean;
  /** the fields ticked at first of a `multi` item */
  usual?: ApplyField[];
  /** the node pool recommended, with the labels that select its nodes (a `pool` item); absent with `why` when none is */
  pool?: { name: string; selector: Record<string, string>; nodes?: number };
  /** the words of the code of the answer when the recommendation is that there is no node pool, and the class it is of */
  why?: { code: string; kind?: string };
}

/** a request is never put as 0: that is "not set" to the module, and a tiny recommendation stays a recommendation */
const cpu = (cores: number) => Math.max(Math.round(cores * 1000), 1);
/** the ratio of a Limits to its Requests as the module keeps it: four decimals, so that Requests x ratio is the Limits recommended to the milli-core and the MiB */
const ratioOf = (limit: number, request: number) => Math.round((limit / request) * 10000) / 10000;
const memory = (bytes: number) => Math.max(Math.round(bytes / MIB), 1) * MIB;

function resultOf(window: Api.Overprovision.Window | null | undefined, resource: 'cpu' | 'memory') {
  const result = window?.[resource];
  return result && result.suggested > 0 ? result : null;
}

/** the two ways to a recommendation: the replicas change (the Pod stays), or the Pod changes (the replicas stay); each is applied on its own */
export type ApplyScheme = 'replicas' | 'config';

/** the caliber of a recommendation: the largest of the three percentiles (MAX), or one of them alone */
export type ApplyCaliber = 'all' | 'P90' | 'P95' | 'P99';

/**
 * the recommendations of the analysis of a module, as items; none when the dashboard recommends nothing yet. `scheme` keeps the ones of one way only, `caliber` takes the figures
 * of one percentile instead of the largest of the three.
 */
export function applyItems(
  detail: Api.Overprovision.Detail | null | undefined,
  scheme?: ApplyScheme,
  caliber: ApplyCaliber = 'all'
): ApplyItem[] {
  const window = detail?.recommend ?? detail?.windows?.[0];
  if (!window) return [];
  const items: ApplyItem[] = [];
  // the figures of one resource at the caliber asked for: MAX is the result itself, a percentile alone is its candidate
  const figures = (resource: 'cpu' | 'memory') => {
    const result = resultOf(window, resource);
    if (!result || caliber === 'all') return result;
    const one = result.candidates?.find(candidate => candidate.name === caliber);
    return one && one.suggested > 0
      ? { ...result, suggested: one.suggested, suggested_limit: one.suggested_limit }
      : null;
  };

  const c = scheme === 'replicas' ? null : figures('cpu');
  if (c) {
    const milli = cpu(c.suggested);
    items.push({
      key: 'cpuRequests',
      kind: 'cpu',
      recommended: c.suggested,
      multi: true,
      usual: ['pod_cpu_request_milli', 'fallback_cpu_milli'],
      targets: (['pod_cpu_request_milli', 'fallback_cpu_milli', 'min_cpu_milli', 'max_cpu_milli'] as const).map(
        field => ({ field, value: milli })
      )
    });
    if (c.suggested_limit >= c.suggested) {
      const ratio = Math.min(Math.max(ratioOf(c.suggested_limit, milli / 1000), 1), 10);
      items.push({
        key: 'cpuLimits',
        kind: 'ratio',
        recommended: c.suggested_limit,
        targets: [{ field: 'limit_cpu_ratio', value: ratio }]
      });
    }
  }

  const m = scheme === 'replicas' ? null : figures('memory');
  if (m) {
    const bytes = memory(m.suggested);
    items.push({
      key: 'memoryRequests',
      kind: 'memory',
      recommended: m.suggested,
      multi: true,
      usual: ['pod_memory_request_bytes', 'fallback_memory_bytes'],
      targets: (
        ['pod_memory_request_bytes', 'fallback_memory_bytes', 'min_memory_bytes', 'max_memory_bytes'] as const
      ).map(field => ({ field, value: bytes }))
    });
    if (m.suggested_limit >= m.suggested) {
      const ratio = Math.min(Math.max(ratioOf(m.suggested_limit, bytes), 1), 10);
      items.push({
        key: 'memoryLimits',
        kind: 'ratio',
        recommended: m.suggested_limit,
        targets: [{ field: 'limit_memory_ratio', value: ratio }]
      });
    }
  }

  if (scheme !== 'replicas') {
    const advice = detail?.node ? (detail.node.by_caliber?.[caliber === 'all' ? 'MAX' : caliber] ?? detail.node) : null;
    const choice = advice?.pools;
    if (choice?.pool) {
      items.push({
        key: 'nodePool',
        kind: 'pool',
        recommended: 0,
        targets: [{ field: 'node_pool_enabled', value: 1 }],
        pool: { name: choice.pool.name, selector: choice.pool.node_selector ?? {}, nodes: choice.pool.matched_nodes }
      });
    } else if (choice) {
      items.push({
        key: 'nodePool',
        kind: 'pool',
        recommended: 0,
        targets: [],
        why: { code: choice.code, kind: choice.class }
      });
    }
  }

  if (scheme === 'config') return items;
  const plan = caliber === 'all' ? window.replica_plan : window.replica_plan?.by_caliber?.[caliber];
  if (plan && plan.needed > 0) {
    const n = Math.round(plan.needed);
    items.push({
      key: 'replicas',
      kind: 'replicas',
      recommended: n,
      targets: (['fallback_replicas', 'min_replicas', 'max_replicas', 'fixed_replicas'] as const).map(field => ({
        field,
        value: n
      }))
    });
  }
  const profile = window.load_profile;
  if (profile && profile.normal > 0) {
    items.push({
      key: 'normalReplicas',
      kind: 'replicas',
      recommended: profile.normal,
      targets: [{ field: 'min_replicas', value: Math.round(profile.normal) }]
    });
  }
  if (profile && profile.peak > 0) {
    items.push({
      key: 'peakReplicas',
      kind: 'replicas',
      recommended: profile.peak,
      targets: [{ field: 'max_replicas', value: Math.round(profile.peak) }]
    });
  }
  return items;
}

/** what is sent to the module for the chosen targets: only these fields (turning the fixed replicas on is part of choosing them) */
export function payloadOf(
  chosen: ApplyTarget[]
): Partial<Record<ApplyField | 'fixed_replicas_enabled', number | boolean>> {
  const out: Partial<Record<ApplyField | 'fixed_replicas_enabled', number | boolean>> = {};
  for (const target of chosen) {
    out[target.field] = target.field === 'node_pool_enabled' ? target.value > 0 : target.value;
    if (target.field === 'fixed_replicas') out.fixed_replicas_enabled = true;
  }
  return out;
}

/** what the module holds in the fields a recommendation is put in, in the unit it keeps them in, and the coefficient of its floor */
export type ModuleFigures = Partial<Record<ApplyField, number>> & { floor_ratio?: number };

/** the fields of a module that hold the figures of one resource: the Pod request it states, the floor and the cap of a recommendation */
const BOUND_FIELDS = {
  cpu: { pod: 'pod_cpu_request_milli', min: 'min_cpu_milli', max: 'max_cpu_milli', ratio: 'limit_cpu_ratio' },
  memory: {
    pod: 'pod_memory_request_bytes',
    min: 'min_memory_bytes',
    max: 'max_memory_bytes',
    ratio: 'limit_memory_ratio'
  }
} as const;

/** what holds a recommendation off the figure it was made at: the floor the module sets, the floor its coefficient makes of the Pod request it states, or the cap */
export interface Held {
  by: 'min' | 'floorRatio' | 'max';
  bound: number;
}

/**
 * What a Requests recommendation becomes under the floor and the cap of the module, as the platform's own calculation holds it (the cap first, then the floor; the floor is the
 * module's minimum or the Pod request it states times the floor coefficient, whichever is more). `held` says what moved it, nothing when it stands as it was recommended.
 */
export function effectOf(
  resource: 'cpu' | 'memory',
  recommended: number,
  figures: ModuleFigures
): { value: number; held: Held | null } {
  const fields = BOUND_FIELDS[resource];
  const minimum = figures[fields.min] ?? 0;
  const cap = figures[fields.max] ?? 0;
  const stated = figures[fields.pod] ?? 0;
  const ratio = figures.floor_ratio ?? 0;
  const byRatio = ratio > 0 && stated > 0 ? Math.ceil(stated * ratio) : 0;
  const floor = Math.max(minimum, byRatio);
  if (cap > 0 && recommended > cap) return { value: cap, held: { by: 'max', bound: cap } };
  if (floor > 0 && recommended < floor) {
    return { value: floor, held: { by: byRatio > minimum ? 'floorRatio' : 'min', bound: floor } };
  }
  return { value: recommended, held: null };
}

/** the module as it will be once the chosen fields are put in */
export function afterApply(current: ModuleFigures, chosen: ApplyTarget[]): ModuleFigures {
  const out: ModuleFigures = { ...current };
  for (const target of chosen) out[target.field] = target.value;
  return out;
}

/**
 * The fields of a `multi` item that are ticked at first: the usual ones, and the floor or the cap too when it would hold the recommendation off (a recommendation that the module
 * then calculates at another figure is not the one that was applied).
 */
export function firstTicked(item: ApplyItem, current: ModuleFigures): ApplyField[] {
  const ticked: ApplyField[] = [...(item.usual ?? [])];
  if (item.kind !== 'cpu' && item.kind !== 'memory') return ticked;
  const resource = item.kind;
  const fields = BOUND_FIELDS[resource];
  const value = item.targets[0]?.value ?? 0;
  const after = afterApply(
    current,
    item.targets.filter(target => ticked.includes(target.field))
  );
  const held = effectOf(resource, value, after).held;
  if (held?.by === 'min') ticked.push(fields.min);
  if (held?.by === 'max') ticked.push(fields.max);
  return ticked;
}

/** what the module will do with a Requests or Limits recommendation once the chosen fields are put in */
export interface Outcome {
  /** the Requests (or the Limits) as the module will have them, in the unit of the dashboard (cores, bytes); null when the module does not decide them */
  effective: number | null;
  /** what moved a Requests figure off the recommendation */
  held: Held | null;
  /** the Limits come out at another figure than recommended (the Requests were moved, or the ratio is held at its greatest) */
  differs: boolean;
}

/** the least a ratio is, and the most (see the module's validation) */
export const RATIO_MAX = 10;

/** the outcome of each Requests and Limits item for the fields chosen, so a figure that does not become what was recommended is said before it is put in */
export function outcomes(items: ApplyItem[], current: ModuleFigures, chosen: ApplyTarget[]): Record<string, Outcome> {
  const after = afterApply(current, chosen);
  const out: Record<string, Outcome> = {};
  for (const resource of ['cpu', 'memory'] as const) {
    const requests = items.find(item => item.key === `${resource}Requests`);
    if (!requests) continue;
    const unit = resource === 'cpu' ? 1000 : 1;
    const recommended = requests.targets[0].value;
    const result = effectOf(resource, recommended, after);
    out[requests.key] = { effective: result.value / unit, held: result.held, differs: result.value !== recommended };
    const limits = items.find(item => item.key === `${resource}Limits`);
    if (!limits) continue;
    const ratio = after[BOUND_FIELDS[resource].ratio] ?? 0;
    if (ratio <= 0) {
      out[limits.key] = { effective: null, held: null, differs: false };
      continue;
    }
    // the Limits are the Requests as the floor and the cap leave them, times the ratio
    const wanted = limits.recommended;
    const effective = (result.value / unit) * ratio;
    const wide = Math.abs(effective - wanted) > Math.max(wanted * 0.005, resource === 'cpu' ? 0.001 : 1024 * 1024);
    out[limits.key] = { effective, held: null, differs: wide };
  }
  return out;
}

/** the field of the module form a field of the API is typed in (the memory fields are in MiB there), and the value in its unit */
export function formField(target: ApplyTarget): { key: string; value: number } {
  if (target.field.endsWith('_memory_request_bytes') || target.field.endsWith('_memory_bytes')) {
    return { key: target.field.replace('_bytes', '_mib'), value: target.value / MIB };
  }
  return { key: target.field, value: target.value };
}

/** what a module holds in the fields a recommendation is put in (a fixed count that is switched off holds nothing; the node pool is 1 or 0) */
export function figuresOf(module: Api.Forecast.Module | null | undefined): ModuleFigures {
  const out: ModuleFigures = {};
  if (!module) return out;
  for (const field of [
    'pod_cpu_request_milli',
    'min_cpu_milli',
    'max_cpu_milli',
    'fallback_cpu_milli',
    'pod_memory_request_bytes',
    'min_memory_bytes',
    'max_memory_bytes',
    'fallback_memory_bytes',
    'limit_cpu_ratio',
    'limit_memory_ratio',
    'min_replicas',
    'max_replicas',
    'fallback_replicas'
  ] as const) {
    out[field] = module[field] as number;
  }
  out.fixed_replicas = module.fixed_replicas_enabled ? module.fixed_replicas : 0;
  out.node_pool_enabled = module.node_pool_enabled ? 1 : 0;
  out.floor_ratio = module.floor_ratio;
  return out;
}

/** the fields the module answered with that are not what was put in (the module can refuse nothing silently, but it can keep another figure than the one sent) */
export function notWritten(chosen: ApplyTarget[], saved: Api.Forecast.Module | null | undefined): ApplyTarget[] {
  if (!saved) return chosen;
  const figures = figuresOf(saved);
  return chosen.filter(target => {
    const got = figures[target.field];
    return got === undefined || Math.abs(got - target.value) > 1e-6;
  });
}
