import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FIGURE_STANDS_MS,
  GAP_FACTOR,
  MIN_BREAK_MS,
  breakAfter,
  brokenLine,
  countGaps,
  gapLimit,
  gapPairs,
  heldLine,
  holes,
  standsFor,
  usualSpacing,
  withBreaks
} from './series-gaps.ts';

const MIN = 60 * 1000;

test('a gap is more than two and a half buckets between neighbours', () => {
  assert.equal(gapLimit(60), 60 * 1000 * GAP_FACTOR);
  const regular = [0, 1, 2, 3, 4].map(i => i * MIN);
  assert.equal(countGaps(regular, 60), 0);
  assert.equal(countGaps([0, MIN, 2 * MIN, 3 * MIN + 30 * 1000], 60), 0, 'a late sample is jitter, not a gap');
  assert.equal(countGaps([0, MIN, 10 * MIN, 11 * MIN, 30 * MIN], 60), 2);
  assert.equal(countGaps([], 60), 0);
  assert.equal(countGaps([5], 60), 0);
});

test('a break is put into every gap, one bucket after the point before it', () => {
  const points = [0, 1, 2, 10, 11, 40].map(i => ({ time: i * MIN, value: i }));
  const out = withBreaks(
    points,
    60,
    p => p.time,
    p => [p.time, p.value],
    time => [time, null]
  ) as Array<[number, number | null]>;
  assert.equal(out.length, 8);
  assert.deepEqual(out[3], [3 * MIN, null]);
  assert.deepEqual(out[4], [10 * MIN, 10]);
  assert.deepEqual(out[6], [12 * MIN, null]);
  assert.equal(points.length, 6, 'the input is not modified');
  assert.deepEqual(
    withBreaks(
      [{ time: 0, value: 1 }],
      60,
      p => p.time,
      p => p.value,
      () => null
    ),
    [1]
  );
});

test('a gap is given as the point before it and the point after it, and the points are not changed', () => {
  const points = [0, 1, 2, 10, 11, 40].map(i => ({ time: i * MIN, value: i }));
  const pairs = gapPairs(
    points,
    60,
    p => p.time,
    p => p.value
  );
  assert.deepEqual(pairs, [
    { from: [2 * MIN, 2], to: [10 * MIN, 10] },
    { from: [11 * MIN, 11], to: [40 * MIN, 40] }
  ]);
  assert.deepEqual(
    gapPairs(
      [{ time: 0, value: 1 }],
      60,
      p => p.time,
      p => p.value
    ),
    []
  );
});

test('a measured line is drawn across a short hole and breaks over a long one', () => {
  const every = (list: number[]) => list.map(i => i * MIN);
  // a sample a minute: three missing ones are no break, six minutes are
  assert.equal(breakAfter(every([0, 1, 2, 3]), 60), MIN_BREAK_MS);
  // a figure every ten minutes: three of its own steps
  assert.equal(breakAfter(every([0, 10, 20, 30, 90]), 60), 30 * MIN);
  assert.equal(usualSpacing(every([0, 10, 20, 30, 90])), 10 * MIN);
  assert.equal(usualSpacing([5]), 0);
  const points = every([0, 1, 5, 20, 40, 41]);
  const line = brokenLine(
    points,
    at => at,
    MIN_BREAK_MS,
    (at, alone) => [at / MIN, alone],
    () => 'break'
  );
  assert.deepEqual(line, [[0, false], [1, false], [5, false], 'break', [20, true], 'break', [40, false], [41, false]]);
});

test('the holes of a window are those before the first value, between two and after the last', () => {
  assert.deepEqual(
    holes(
      [10, 11, 20, 21].map(i => i * MIN),
      0,
      40 * MIN,
      MIN_BREAK_MS
    ),
    [
      [0, 10 * MIN],
      [11 * MIN, 20 * MIN],
      [21 * MIN, 40 * MIN]
    ]
  );
  assert.deepEqual(holes([MIN, 2 * MIN], 0, 4 * MIN, MIN_BREAK_MS), []);
  assert.deepEqual(holes([], 0, 40 * MIN, MIN_BREAK_MS), [], 'a window without any value says so itself');
});

test('a figure of a cycle starts at the left edge, stands until the next and is carried on while it stands', () => {
  const at = (points: ReturnType<typeof heldLine>) => points.map(p => [p.at / MIN, p.value, p.made]);
  const stands = standsFor([0, 10, 20].map(i => i * MIN));
  assert.equal(stands, FIGURE_STANDS_MS);
  const points: Array<[number, number | null]> = [
    [50 * MIN, 1],
    [70 * MIN, 2],
    [80 * MIN, null],
    [150 * MIN, 3]
  ];
  assert.deepEqual(at(heldLine(points, { from: 60 * MIN, until: 165 * MIN, standsMs: stands })), [
    [60, 1, false],
    [70, 2, true],
    [100, 2, false],
    [100 + 1 / MIN, null, false],
    [150, 3, true],
    [165, 3, false]
  ]);
  // one that no longer stands when the window starts is not drawn, and the last is not carried past the time it stands
  assert.deepEqual(at(heldLine([[0, 1]], { from: 60 * MIN, until: 90 * MIN, standsMs: stands })), []);
  assert.deepEqual(at(heldLine([[60 * MIN, 4]], { from: 60 * MIN, until: 200 * MIN, standsMs: stands })), [
    [60, 4, true],
    [90, 4, false]
  ]);
  assert.equal(standsFor([0, 60, 120].map(i => i * MIN)), 150 * MIN, 'a thinned line stands longer');
});
