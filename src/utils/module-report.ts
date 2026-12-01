import type { DecisionMode } from './decision-mode.ts';
import {
  formatBytes,
  formatDecimal,
  formatMilli,
  roundedBytes,
  roundedCores,
  roundedMilli,
  workedOut
} from './format.ts';
import { sourceWord } from './source-tag.ts';

/**
 * What the report of a module says, written out of its figures: the sentence its state rests on, the figures that fell back with the condition that made them, the basis of the
 * way that decides it with a worked line, and how the replicas asked for stand to the ones that run. The words come from the caller (`say`), so the lines follow the language
 * of the page; `said` translates a sentence of the platform.
 */
export type Say = (key: string, named?: Record<string, unknown>) => string;
export interface ReportWords {
  say: Say;
  said: (text: string | undefined) => string;
  time: (value: string | undefined) => string;
}

type Report = Api.Forecast.ModuleReport;
type Field = Api.Forecast.ReportField;

/** the mode of the module list out of the name the platform gives a way of deciding */
export function decisionKey(mode: string): DecisionMode {
  if (mode === 'strategy:periods') return 'periods';
  if (mode === 'strategy:triggers') return 'triggers';
  if (mode === 'strategy:fixed_replicas') return 'fixed';
  if (mode === 'algorithm') return 'algorithm';
  if (mode === 'recommend') return 'recommend';
  return 'none';
}

/** a length of time in seconds, in whole minutes when it is */
export function spanOf(seconds: number, say: Say) {
  return seconds > 0 && seconds % 60 === 0 ? say('minutes', { n: seconds / 60 }) : say('seconds', { n: seconds });
}

/** a figure of a field with its unit */
export function fieldValue(field: Field['field'], value: number, say: Say, source?: string) {
  // a figure the platform worked out is rounded for reading, one that was set is shown as set
  if (field === 'cpu') return workedOut(source) ? roundedMilli(value) : formatMilli(value);
  if (field === 'memory') return workedOut(source) ? roundedBytes(value) : formatBytes(value, 2);
  if (field === 'gpu') return say('gpus', { n: value });
  return say('replicasCount', { n: value });
}

/** what is in force for a field: its value and where it came from, or that the workload keeps what it has */
export function inForce(field: Field, say: Say) {
  if (!field.set) return say('keptOriginal');
  return say('valueFrom', {
    value: fieldValue(field.field, field.value, say, field.source),
    source: say(`from_${sourceWord(field.source, Boolean(field.code))}`)
  });
}

/** why the module is in its state: the figures the judgement rests on */
export function stateBasis(report: Report, words: ReportWords) {
  const { say, said, time } = words;
  const rec = report.recommendation;
  const named = {
    n: report.run.failures,
    error: said(report.run.last_error) || '-',
    version: rec ? rec.version_label || `v${rec.version}` : '-',
    why: said(rec?.advisory_reason) || '-',
    at: time(rec?.computed_at),
    until: time(rec?.valid_until),
    ttl: rec ? spanOf(rec.ttl_seconds, say) : '-',
    fields: report.fields
      .filter(f => f.code)
      .map(f => say(`field_${f.field}`))
      .join(say('join'))
  };
  // a module of the recommendation mode that waits for the calculation after a change says what it waits for
  const pending = report.state === 'waiting' && rec?.advisory_kind === 'pending';
  return say(pending ? 'why_pending' : `why_${report.state}`, named);
}

export interface DegradedRow {
  key: string;
  field: string;
  reason: string;
  condition: string;
  using: string;
  note: string;
}

/** the figures that fell back: why, the condition that makes that reason, and what is in force instead */
export function degradedRows(report: Report, words: ReportWords): DegradedRow[] {
  const { say, said } = words;
  const named = {
    ttl: spanOf(report.recommendation?.ttl_seconds ?? 0, say),
    need: report.degradation?.need_cycles ?? '-',
    healthy: report.degradation?.healthy_cycles ?? 0,
    score: formatDecimal(report.min_score, 1),
    minutes: report.rule_max_age_minutes,
    seasons: report.min_seasons
  };
  return report.fields
    .filter(field => field.code)
    .map(field => ({
      key: field.field,
      field: say(`field_${field.field}`),
      reason: say(`code_${field.code}`),
      condition: say(`condition_${field.code}`, named),
      using: inForce(field, say),
      note: said(field.note)
    }));
}

export interface BasisRow {
  label: string;
  value: string;
  /** a figure that was worked out or a strategy's state, which "问 AI" is offered on */
  ask?: boolean;
}

const caliberName = (caliber: string) => caliber || 'MAX';

function forecastRows(basis: Api.Forecast.ReportForecast, say: Say): BasisRow[] {
  const rows: BasisRow[] = [
    {
      label: say('algorithm'),
      value: basis.algorithm
        ? say('algorithmScore', { name: basis.algorithm, score: formatDecimal(basis.score, 1) })
        : say('noAlgorithm')
    },
    {
      label: say('predictMode'),
      value: say(basis.predict_mode === 'fixed' ? 'predictFixed' : 'predictDynamic')
    }
  ];
  const peaks = [
    basis.cpu_peak > 0 ? `CPU ${roundedCores(basis.cpu_peak)}` : '',
    basis.memory_peak > 0 ? `${say('field_memory')} ${roundedBytes(basis.memory_peak)}` : '',
    basis.rps_peak > 0 ? `RPS ${formatDecimal(basis.rps_peak, 1)}` : ''
  ].filter(Boolean);
  rows.push({ label: say('peaks'), value: peaks.join(say('join')) || say('noPeak'), ask: true });
  rows.push({
    label: say('coefficients'),
    ask: true,
    value: say('coefficientValues', {
      headroom: formatDecimal(basis.headroom, 3),
      reserve: formatDecimal(basis.reserve, 3),
      rps: basis.pod_rps > 0 ? formatDecimal(basis.pod_rps, 1) : '-'
    })
  });
  for (const c of basis.plan?.constraints ?? []) {
    rows.push({ label: say(`constraint_${c.name}`), value: say('constraintNeeds', { n: c.needed }), ask: true });
  }
  return rows;
}

function ruleRows(rule: Api.Forecast.ReportRule, words: ReportWords): BasisRow[] {
  const { say, said, time } = words;
  const rows: BasisRow[] = [
    { label: say('caliber'), value: caliberName(rule.caliber) },
    { label: say('window'), value: rule.period || '-' },
    {
      label: say('calculatedAt'),
      value: `${time(rule.checked_at)}${rule.certain ? '' : ` · ${say('uncertain', { why: said(rule.caution) })}`}`
    }
  ];
  if (rule.cpu_set) {
    rows.push({
      label: say('cpuUse'),
      value: [rule.cpu_p90, rule.cpu_p95, rule.cpu_p99].map(v => roundedCores(v)).join(' / '),
      ask: true
    });
    rows.push({
      label: 'CPU Requests',
      ask: true,
      value: say('nowToTarget', {
        now: rule.cpu_current_milli > 0 ? formatMilli(rule.cpu_current_milli) : '-',
        target: roundedMilli(rule.cpu_recommended_milli)
      })
    });
  }
  if (rule.memory_set) {
    rows.push({
      label: say('memoryUse'),
      value: [rule.memory_p90, rule.memory_p95, rule.memory_p99].map(v => roundedBytes(v)).join(' / '),
      ask: true
    });
    rows.push({
      label: say('memoryRequests'),
      ask: true,
      value: say('nowToTarget', {
        now: rule.memory_current_bytes > 0 ? formatBytes(rule.memory_current_bytes, 2) : '-',
        target: roundedBytes(rule.memory_recommended_bytes)
      })
    });
  }
  for (const line of (rule.formula || '').split('\n').filter(Boolean)) {
    rows.push({ label: say('formula'), value: said(line) });
  }
  return rows;
}

function periodValue(period: Api.Forecast.ReportPeriod, say: Say) {
  const parts = [say(period.active ? 'periodActive' : period.enabled ? 'periodIdle' : 'periodOff')];
  if (period.replicas > 0) parts.push(say(`periodReplicas_${period.replica_mode || 'fixed'}`, { n: period.replicas }));
  if (period.cpu_milli > 0) parts.push(`CPU ${formatMilli(period.cpu_milli)}`);
  if (period.memory_bytes > 0) parts.push(`${say('field_memory')} ${formatBytes(period.memory_bytes, 2)}`);
  return parts.join(say('join'));
}

function triggerValue(trigger: Api.Forecast.ReportTrigger, words: ReportWords) {
  const { say, said } = words;
  if (!trigger.samples) return said(trigger.reason) || say('triggerNoData');
  return say(trigger.fired ? 'triggerFired' : 'triggerQuiet', {
    metric: trigger.metric,
    minutes: trigger.window_minutes,
    stat: say(`stat_${trigger.stat}`),
    value: formatDecimal(trigger.value, 4),
    operator: say(`operator_${trigger.operator}`),
    threshold: formatDecimal(trigger.threshold, 4)
  });
}

/** the figures the way that decides the module is made of, one to a line */
export function basisRows(report: Report, words: ReportWords): BasisRow[] {
  const { say } = words;
  const { basis } = report;
  if (basis.kind === 'forecast') return basis.forecast ? forecastRows(basis.forecast, say) : [];
  if (basis.kind === 'rule') {
    return basis.rule
      ? ruleRows(basis.rule, words)
      : [{ label: say('calculation'), value: words.said(basis.rule_why) }];
  }
  if (basis.kind === 'periods') {
    return (basis.periods ?? []).map(period => ({ label: period.name, value: periodValue(period, say), ask: true }));
  }
  if (basis.kind === 'triggers') {
    return (basis.triggers ?? []).map(trigger => ({
      label: trigger.name,
      value: triggerValue(trigger, words),
      ask: true
    }));
  }
  if (basis.kind === 'fixed')
    return [{ label: say('fixedCount'), value: say('replicasCount', { n: basis.fixed }), ask: true }];
  return [];
}

/** the target the recommendation holds, '-' when it holds none */
const targetOf = (report: Report) => (report.replicas.set ? String(report.replicas.value) : '-');

/** how the target replicas come out of the figures, written with the numbers of this module */
export function workedLine(report: Report, words: ReportWords) {
  const { say, said } = words;
  const { basis, replicas } = report;
  if (!replicas.applies) return say('noReplicas');
  if (!report.recommendation) return '';
  if (!replicas.set) return say('workedNone', { why: said(replicas.reason) || '-' });
  const tail = say('boundTail', {
    min: replicas.min || '-',
    max: replicas.max || '-',
    target: targetOf(report)
  });
  const parts = basis.forecast?.parts;
  if (basis.kind === 'forecast' && replicas.source === 'algorithm' && parts) {
    const amount = (unit: string, value: number) => {
      if (unit === 'cores') return roundedCores(value);
      if (unit === 'bytes') return roundedBytes(value);
      return `${formatDecimal(value, 1)} rps`;
    };
    return `${say('workedForecast', {
      resource: say(`resource_${parts.forecast.resource}`),
      peak: amount(parts.forecast.unit, parts.forecast.value),
      perPod: amount(parts.forecast.unit, parts.per_pod),
      alone: parts.forecast.replicas,
      margin: parts.margin.replicas,
      needed: replicas.needed || parts.forecast.replicas + parts.margin.replicas
    })}${tail}`;
  }
  if (basis.kind === 'rule' && replicas.source === 'rule' && basis.rule?.replicas_set) {
    return `${say('workedRule', {
      caliber: caliberName(basis.rule.caliber),
      period: basis.rule.period,
      needed: basis.rule.recommended_replicas,
      formula: said(basis.rule.replicas_formula) || '-'
    })}${tail}`;
  }
  if (basis.kind === 'periods') {
    const active = (basis.periods ?? []).filter(p => p.active).map(p => p.name);
    if (!active.length) return `${say('workedNoPeriod', { current: replicas.current ?? '-' })}${tail}`;
    return `${say('workedPeriod', { names: active.join(say('join')) })}${tail}`;
  }
  if (basis.kind === 'triggers') {
    const outcome = basis.trigger_outcome;
    if (!outcome) return `${say('workedNoTrigger', { current: replicas.current ?? '-' })}${tail}`;
    return `${say('workedTrigger', { current: outcome.current, result: outcome.result, rule: said(outcome.rule) })}${tail}`;
  }
  if (basis.kind === 'fixed') return `${say('workedFixed', { n: basis.fixed })}${tail}`;
  // a figure that did not come from the way of deciding says where it did come from
  return `${say('workedOther', { using: inForce(replicas, say), why: said(replicas.reason) || '-' })}${tail}`;
}

/** the replicas that run next to the ones asked for, and the difference */
export function replicasLine(report: Report, say: Say) {
  const r = report.replicas;
  if (!r.applies) return say('noReplicas');
  const current = r.current ?? null;
  if (!r.set) return current === null ? say('noTargetUnknown') : say('noTarget', { current });
  if (current === null) return say('noCurrent', { target: r.value });
  const named = { current, ready: r.ready ?? '-', target: r.value, n: Math.abs(r.value - current) };
  if (r.value > current) return say('toGrow', named);
  if (r.value < current) return say('toShrink', named);
  return say('same', named);
}

/** the five ways a module can be decided, in the order the page lists them, with whether each is on (at most one is) */
export const DECISION_WAYS = ['algorithm', 'recommend', 'fixed', 'periods', 'triggers'] as const;
export function decisionWays(report: Report) {
  const active = decisionKey(report.decision_mode);
  return DECISION_WAYS.map(way => ({ way, on: way === active }));
}

export interface ReplicaFact {
  key: string;
  label: string;
  value: string;
  basis: string;
}

/** the replica figures of a module one a row, each with what it was read from or worked out of */
export function replicaFacts(report: Report, words: ReportWords): ReplicaFact[] {
  const { say, time } = words;
  const r = report.replicas;
  if (!r.applies) return [];
  const from = r.current_from
    ? say(`currentSource_${r.current_from}`, { at: time(r.current_at) })
    : say('currentSource_none');
  const known = (value: number | null | undefined) =>
    value === undefined || value === null ? say('unknown') : String(value);
  return [
    { key: 'current', label: say('currentReplicas'), value: known(r.current), basis: from },
    {
      key: 'ready',
      label: say('readyReplicas'),
      value: known(r.ready),
      basis: r.ready === undefined || r.ready === null ? say('readyUnknown') : from
    },
    {
      key: 'target',
      label: say('targetReplicas'),
      value: r.set ? String(r.value) : say('keepCount'),
      basis: workedLine(report, words) || say('noRecommendationYet')
    }
  ];
}

/** what has actually come of it: whether an operator carries the module out, and the last thing it reported */
export function operatorState(report: Report, words: ReportWords, last: string) {
  const { say, time } = words;
  if (report.run_mode !== 'auto') return say('operatorNotUsed', { mode: say(`runMode_${report.run_mode}`) });
  if (report.operator)
    return report.operator_offline ? `${say('operatorGone', { at: time(report.operator_seen_at) })} ${last}` : last;
  if (!report.operator_seen_at) return say('operatorNever');
  if (report.operator_offline) return say('operatorGone', { at: time(report.operator_seen_at) });
  return say('operatorQuiet', { at: time(report.operator_seen_at) });
}

/** the formula behind the CPU or the memory of a module: the lines of the fixed formula for it, else what the decision says it did */
export function resourceFormula(report: Report, field: string, words: ReportWords) {
  const name = field === 'cpu' ? /^cpu/i : field === 'memory' ? /^memory/i : null;
  const found =
    report.basis.kind === 'rule' && name
      ? (report.basis.rule?.formula || '').split('\n').filter(line => name.test(line))
      : [];
  if (found.length) return found.map(line => words.said(line)).join(words.say('join'));
  return words.said(report.fields.find(f => f.field === field)?.reason);
}

/** what the scaling protection allows a change of that direction */
export function protectionLine(report: Report, say: Say) {
  const r = report.replicas;
  const current = r.current;
  if (!r.applies || !r.set || current === undefined || current === null || r.value === current) return '';
  const up = r.value > current;
  const { pace } = report;
  const step = up ? pace.step_up : pace.step_down;
  const cooldown = up ? pace.cooldown_up_seconds : pace.cooldown_down_seconds;
  const parts = [
    step > 0 ? say('paceStep', { n: step }) : '',
    cooldown > 0 ? say('paceCooldown', { time: spanOf(cooldown, say) }) : ''
  ].filter(Boolean);
  return parts.length ? parts.join(say('join')) : say('paceNone');
}
