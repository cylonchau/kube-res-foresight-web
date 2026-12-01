/** The colour of the tag that says where a recommended figure comes from, the same on every page that shows one. */
const TYPES: Record<string, 'success' | 'info' | 'warning' | 'error' | 'default'> = {
  algorithm: 'info',
  rule: 'success',
  fixed_period: 'warning',
  fixed_count: 'warning',
  trigger: 'warning',
  previous: 'warning',
  bypass: 'warning',
  fallback: 'error',
  oom_floor: 'error',
  original: 'default'
};

export function sourceType(source: string) {
  return TYPES[source] ?? 'default';
}

/** whether a recommended figure is above, below or the same as what runs now; '' when one of the two is not known */
export function directionOf(current: number | null | undefined, decided: number | null | undefined) {
  if (!current || !decided) return '';
  if (decided === current) return 'same';
  return decided > current ? 'up' : 'down';
}
