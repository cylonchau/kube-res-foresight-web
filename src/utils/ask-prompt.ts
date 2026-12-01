/**
 * The question "问 AI" puts for one item of a window. What is asked follows what the item is (a figure that is worked out, a way of deciding, a setting or
 * running data) and what it shows now (nothing, switched off, taken from the system, replicas that do not match), so each question names the thing, its
 * present figure and the part a reader is likely to stumble on.
 */
export type AskKind = 'metric' | 'strategy' | 'setting' | 'runtime';

/** a narrower case with a question of its own */
export type AskVariant =
  // worked out figures
  | 'quantiles'
  | 'planConfig'
  | 'planReplicas'
  | 'ratio'
  | 'score'
  | 'nodeType'
  | 'resource'
  // ways of deciding
  | 'on'
  | 'off'
  // settings
  | 'system'
  | 'switch'
  | 'choice'
  // running data
  | 'replicaGap'
  | 'degraded'
  | 'operator';

export interface AskItem {
  kind: AskKind;
  label: string;
  /** what the item shows now */
  value: string;
  variant?: AskVariant;
  /** the item shows nothing: not set, not reported, not worked out. Without it, an empty value or "-" says so */
  missing?: boolean;
  /** the figures beside the item that the question is read against, each as a phrase */
  context?: string[];
  /** more figures the question of a variant names */
  params?: Record<string, string | number>;
}

const VARIANTS: Record<AskKind, AskVariant[]> = {
  metric: ['quantiles', 'planConfig', 'planReplicas', 'ratio', 'score', 'nodeType', 'resource'],
  strategy: ['on', 'off'],
  setting: ['system', 'switch', 'choice'],
  runtime: ['replicaGap', 'degraded', 'operator']
};

export const isMissing = (item: Pick<AskItem, 'value' | 'missing'>) =>
  item.missing ?? ['', '-'].includes(item.value.trim());

const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** the message of page.assistant that asks about the item */
export function questionKey(item: AskItem): string {
  const variant = item.variant && VARIANTS[item.kind].includes(item.variant) ? item.variant : undefined;
  // an item that shows nothing is asked about why, whatever its narrower case; a way of deciding always has a state
  if (item.kind !== 'strategy' && isMissing(item)) return `q_${item.kind}Missing`;
  return variant ? `q_${item.kind}${cap(variant)}` : `q_${item.kind}`;
}

/** every message the questions can use, for the check that the languages have them all */
export const QUESTION_KEYS = (Object.keys(VARIANTS) as AskKind[]).flatMap(kind => [
  `q_${kind}`,
  ...(kind === 'strategy' ? [] : [`q_${kind}Missing`]),
  ...VARIANTS[kind].map(variant => `q_${kind}${cap(variant)}`)
]);

export function questionOf(item: AskItem, say: (key: string, named: Record<string, unknown>) => string): string {
  const named = { ...item.params, label: item.label, value: item.value.trim() || '-' };
  const question = say(questionKey(item), named);
  // the sentence around them ends them: a part that brings its own full stop loses it
  const context = (item.context ?? [])
    .map(part => part.trim().replace(/[。.；;]+$/, ''))
    .filter(part => part && part !== '-');
  if (!context.length) return question;
  return `${question}\n${say('q_context', { context: context.join(say('q_contextJoin', {})) })}`;
}
