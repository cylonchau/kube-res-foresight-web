/** Hit-test end-step curves in plot pixels. Never bridge a missing interval. */
type Point = { at: number; value: number | null };
type Hit = { name: string; axis: number; at: number; value: number; x: number; y: number };
type Curve = { rule: { name: string; axis: number }; points: Point[] };

export function recommendationHits(
  curves: Curve[],
  at: number,
  x: number,
  y: number,
  project: (axis: number, at: number, value: number) => number[],
  radius = 7
) {
  const candidates: (Hit & { distance: number })[] = [];

  for (const { rule, points } of curves) {
    let lo = 0;
    let hi = points.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (points[mid].at <= at) lo = mid + 1;
      else hi = mid;
    }
    const left = points[lo - 1];
    const right = points[lo];
    const closest: { hit?: Hit } = {};
    let distance = Infinity;
    const consider = (point: Point, time: number, px: number, py: number) => {
      const d = Math.hypot(x - px, y - py);
      if (point.value === null || d > radius || !(d < distance)) return;
      distance = d;
      closest.hit = { name: rule.name, axis: rule.axis, at: time, value: point.value, x: px, y: py };
    };
    if (left && left.value !== null) {
      const extending = right && right.value !== null;
      const time = extending ? at : left.at;
      const [px, py] = project(rule.axis, time, left.value);
      consider(left, time, px, py);
    }
    // At a vertical edge show the new step value, never an interpolated replica count.
    for (const index of [lo, lo - 1]) {
      const point = points[index];
      if (!point || point.value === null) continue;
      const [px, py] = project(rule.axis, point.at, point.value);
      if (Math.abs(px - x) > radius) continue;
      const before = points[index - 1];
      const oldY = before && before.value !== null ? project(rule.axis, point.at, before.value)[1] : py;
      consider(point, point.at, px, Math.max(Math.min(py, oldY), Math.min(y, Math.max(py, oldY))));
    }
    if (closest.hit) candidates.push({ ...closest.hit, distance });
  }
  candidates.sort((a, b) => a.distance - b.distance);
  const nearest = candidates[0];
  return candidates.filter(hit => Math.hypot(hit.x - nearest.x, hit.y - nearest.y) <= 0.5);
}
