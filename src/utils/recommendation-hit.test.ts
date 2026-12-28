import assert from 'node:assert/strict';
import test from 'node:test';
import { recommendationHits } from './recommendation-hit.ts';
const project = (axis: number, at: number, value: number) => [at, axis ? value * 10 : value];
const curve = (name: string, value: number, axis = 0) => ({
  rule: { name, axis },
  points: [
    { at: 0, value },
    { at: 100, value }
  ]
});
test('all four coincident percentiles are identifiable on both axes', () => {
  const names = ['P90', 'P95', 'P99', 'MAX'];
  const lines = [...names.map(n => curve(n, 24)), ...names.map(n => curve(n + ' replicas', 5, 1)), curve('nearby', 30)];
  assert.deepEqual(
    recommendationHits(lines, 50, 50, 25, project).map(h => h.name),
    names
  );
  assert.deepEqual(
    recommendationHits(lines, 50, 50, 51, project).map(h => h.name),
    names.map(n => n + ' replicas')
  );
  assert.equal(recommendationHits(lines, 50, 50, 75, project).length, 0);
});
test('end-step hits do not interpolate or bridge missing samples', () => {
  const line = {
    rule: { name: 'P95', axis: 0 },
    points: [
      { at: 0, value: 24 },
      { at: 40, value: 60 },
      { at: 50, value: 60 },
      { at: 51, value: null },
      { at: 100, value: 60 }
    ]
  };
  const pick = (x: number, y: number) => recommendationHits([line], x, x, y, project)[0];
  assert.equal(pick(20, 24).value, 24);
  assert.equal(pick(39, 45).value, 60);
  assert.equal(pick(40, 60).at, 40);
  assert.equal(pick(75, 60), undefined);
  assert.equal(pick(130, 60), undefined);
});

test('equidistant separate lines are not grouped as overlapping', () => {
  const hits = recommendationHits([curve('P90', 24), curve('P99', 30)], 50, 50, 27, project);
  assert.equal(hits.length, 1);
});
