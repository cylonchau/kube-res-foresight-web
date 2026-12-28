/** A comparison in the chart only. The published job version remains authoritative. */
type Guard = Api.Rule.ReplicaGuard;
type WindowRow = NonNullable<Guard['windows']>[number];

export function planWindows(guard?: Guard, observations: Api.Overprovision.UsageWindow[] = []) {
  if (!guard && !observations.length) return [];
  const c = guard?.settings;
  // Keep the configured intervals visible independently of evidence freshness.
  const slots = observations.length
    ? [...new Set(observations.map(w => w.minutes))]
    : c
      ? [c.fast, c.medium, c.slow].filter(n => n > 0)
      : [];
  if (c && (c.cpu_alarm || (c.memory && c.memory_alarm))) slots.push(0);
  return slots.map(minutes => {
    const rows = !guard?.settings.mode || guard.issue ? [] : (guard.windows ?? []).filter(w => w.minutes === minutes);
    return {
      minutes,
      rows,
      observations: observations.filter(w => w.minutes === minutes),
      confirmed: Math.max(0, ...rows.filter(w => !w.issue).map(w => w.confirmed))
    };
  });
}

export function planComparison(base: number, guard: Guard | undefined, limits: { min: number; max: number }) {
  if (!base || !guard?.settings.mode || guard.issue || !guard.at) return null;
  const target = Math.max(base, guard.short, guard.emergency, guard.hold ? guard.current : 0, limits.min);
  return limits.max > 0 ? Math.min(limits.max, target) : target;
}

/** Window samples are workload totals. Dividing by the slot replica count is an estimate, never a Pod spec. */
export function planUsage(row: WindowRow | undefined, current: number, total: boolean) {
  if (!row || row.issue || (!total && current <= 0)) return null;
  return total ? row.usage : row.usage / current;
}

export function profileKey(profile: number, mode: number, emergency: boolean) {
  if (profile === 1) return 'historyOnly';
  if (profile === 2) return 'dualMax';
  if (profile === 3) return 'dualEmergency';
  if (!mode) return 'historyOnly';
  return emergency ? 'dualEmergency' : 'dualMax';
}
