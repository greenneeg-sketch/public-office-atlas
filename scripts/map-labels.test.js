import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeMapLabels } from '../src/map-labels.js';

const label = (anchorX, anchorY, width, height) => ({ anchorX, anchorY, width, height });

test('moves overlapping building labels by the nearest clear vertical distance', () => {
  const labels = [label(195, 340, 80, 33), label(201, 326, 56, 29), label(330, 326, 70, 33)];
  placeMapLabels(labels, 390, 80, 760);
  assert.deepEqual(labels.map(({ x, y }) => [x, y]), [[195, 340], [201, 302], [330, 326]]);
});

test('uses each label width at the screen edge and fits the next row below the header', () => {
  const labels = [label(-2, 84, 80, 34), label(8, 89, 100, 30)];
  placeMapLabels(labels, 390, 80, 760);
  assert.deepEqual(labels.map(({ x, y }) => [x, y]), [[45, 114], [55, 149]]);
});
