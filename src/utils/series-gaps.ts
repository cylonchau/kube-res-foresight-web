/**
 * Where a series has no values for a stretch of time the line must break there, not run straight across it: a line drawn
 * over a six hour hole says the value was known all along. A gap is a distance between two neighbouring points of more than
 * `GAP_FACTOR` buckets (a bucket is one step of the chart; a little jitter in the sampling is not a gap).
 */
export const GAP_FACTOR = 2.5;

export type TimedPoint = [number, number | null];

/** the longest distance in ms between two neighbouring points that is still one line */
export function gapLimit(bucketSeconds: number): number {
  return Math.max(bucketSeconds, 1) * 1000 * GAP_FACTOR;
}

/** how many times a time-ordered list of timestamps (ms) jumps over more than the limit */
export function countGaps(times: number[], bucketSeconds: number): number {
  const limit = gapLimit(bucketSeconds);
  let gaps = 0;
  for (let i = 1; i < times.length; i += 1) {
    if (times[i] - times[i - 1] > limit) gaps += 1;
  }
  return gaps;
}

/**
 * The points with a null point put into every gap, so the chart (which does not connect nulls) leaves the gap open. The
 * break sits one bucket after the point before it. The input must be ordered by time; it is not modified.
 */
export function withBreaks<T>(
  points: T[],
  bucketSeconds: number,
  timeOf: (point: T) => number,
  make: (point: T) => unknown,
  breakAt: (time: number) => unknown
): unknown[] {
  const limit = gapLimit(bucketSeconds);
  const out: unknown[] = [];
  points.forEach((point, index) => {
    if (index > 0 && timeOf(point) - timeOf(points[index - 1]) > limit) {
      out.push(breakAt(timeOf(points[index - 1]) + Math.max(bucketSeconds, 1) * 1000));
    }
    out.push(make(point));
  });
  return out;
}

// ---- the break rules of the history chart
//
// A measured or forecast line stays one line over a short hole (a few samples that never arrived) and breaks over a long one: nothing is filled in. A figure that
// is worked out in cycles (a recommendation, the configuration of that moment) stands until the next one, for a bounded time.

/** a hole up to this long never breaks a line */
export const MIN_BREAK_MS = 5 * 60 * 1000;
/** nor does a hole of up to this many of the line's own usual steps */
export const SPACINGS_PER_BREAK = 3;
/** how long a figure of a cycle stands without a newer one: as long as the platform decides by it */
export const FIGURE_STANDS_MS = 30 * 60 * 1000;

/** the usual distance between two neighbouring times (the median, so that holes do not stretch it); 0 under two times */
export function usualSpacing(times: number[]): number {
  if (times.length < 2) return 0;
  const steps = times
    .slice(1)
    .map((at, i) => at - times[i])
    .sort((a, b) => a - b);
  return steps[Math.floor((steps.length - 1) / 2)];
}

/** the longest hole in ms a measured or forecast line is still drawn across */
export function breakAfter(times: number[], bucketSeconds: number): number {
  return Math.max(MIN_BREAK_MS, SPACINGS_PER_BREAK * Math.max(usualSpacing(times), bucketSeconds * 1000));
}

/** how long a figure of a cycle stands on a line whose cycles are this far apart (a long window is thinned, and its figures stand longer) */
export function standsFor(times: number[]): number {
  return Math.max(FIGURE_STANDS_MS, 2.5 * usualSpacing(times));
}

/**
 * The points of a line with a break put into every hole longer than the limit. `alone` tells a point with a break on both sides, which needs a mark of its own to
 * be seen at all.
 */
export function brokenLine<T>(
  points: T[],
  timeOf: (point: T) => number,
  limitMs: number,
  make: (point: T, alone: boolean) => unknown,
  breakAt: (time: number) => unknown
): unknown[] {
  const parted = (i: number) => i <= 0 || i >= points.length || timeOf(points[i]) - timeOf(points[i - 1]) > limitMs;
  const out: unknown[] = [];
  points.forEach((point, index) => {
    if (index > 0 && parted(index)) out.push(breakAt(timeOf(points[index - 1]) + 1));
    out.push(make(point, parted(index) && parted(index + 1)));
  });
  return out;
}

/** the stretches of [from, until] longer than the limit that have no time in them: before the first, between two, after the last */
export function holes(times: number[], from: number, until: number, limitMs: number): Array<[number, number]> {
  if (!times.length) return [];
  const marks = [Math.min(from, times[0]), ...times, Math.max(until, times[times.length - 1])];
  const out: Array<[number, number]> = [];
  for (let i = 1; i < marks.length; i += 1) {
    if (marks[i] - marks[i - 1] > limitMs) out.push([marks[i - 1], marks[i]]);
  }
  return out;
}

export interface HeldPoint {
  at: number;
  /** null breaks the line */
  value: number | null;
  /** a figure that was worked out at this time; the other points only carry one on */
  made: boolean;
}

/**
 * A step line of figures worked out in cycles, over [from, until]: the figure in force when the window starts is drawn from its left edge, every figure stands until
 * the next one for at most `standsMs` and the line breaks beyond that, and the last one is carried to `until` while it still stands.
 */
export function heldLine(
  points: Array<[number, number | null]>,
  options: { from: number; until: number; standsMs: number }
): HeldPoint[] {
  const { from, until, standsMs } = options;
  const known = points.filter((point): point is [number, number] => point[1] !== null);
  const before = known.filter(point => point[0] < from).pop();
  const inside = known.filter(point => point[0] >= from);
  // [time it is drawn at, figure, time it was worked out]
  const figures: Array<[number, number, number]> = inside.map(([at, value]) => [at, value, at]);
  if (before && from - before[0] < standsMs && inside[0]?.[0] !== from) figures.unshift([from, before[1], before[0]]);
  const out: HeldPoint[] = [];
  figures.forEach(([at, value, madeAt], index) => {
    out.push({ at, value, made: at === madeAt });
    const ends = madeAt + standsMs;
    const next = figures[index + 1];
    if (next) {
      if (next[0] > ends) out.push({ at: ends, value, made: false }, { at: ends + 1, value: null, made: false });
      return;
    }
    const last = Math.min(until, ends);
    if (last > at) out.push({ at: last, value, made: false });
  });
  return out;
}

/**
 * The gaps of a series as pairs of the last point before and the first point after it. A line drawn between them is not data:
 * it only shows where the series is missing, in another line style, and the chart says so. The input must be ordered by time.
 */
export function gapPairs<T>(
  points: T[],
  bucketSeconds: number,
  timeOf: (point: T) => number,
  valueOf: (point: T) => number
): Array<{ from: [number, number]; to: [number, number] }> {
  const limit = gapLimit(bucketSeconds);
  const out: Array<{ from: [number, number]; to: [number, number] }> = [];
  for (let i = 1; i < points.length; i += 1) {
    if (timeOf(points[i]) - timeOf(points[i - 1]) > limit) {
      out.push({
        from: [timeOf(points[i - 1]), valueOf(points[i - 1])],
        to: [timeOf(points[i]), valueOf(points[i])]
      });
    }
  }
  return out;
}
