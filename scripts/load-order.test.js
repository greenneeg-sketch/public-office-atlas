import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import test from 'node:test';
import { createQueue, loadRank, persist } from '../src/load-order.js';

test('건물을 먼저, 괴수와 용은 나중에 받는다', async () => {
  const started = [];
  const queue = createQueue(1);
  await Promise.all(['kaiju.glb', 'ground.glb', 'dragon.glb', 'bluehouse.glb', 'police.glb', 'ground-extras.glb']
    .map(file => queue(loadRank(file), async () => { started.push(file); })));
  assert.deepEqual(started, ['bluehouse.glb', 'police.glb', 'ground.glb', 'kaiju.glb', 'dragon.glb', 'ground-extras.glb']);
});

test('한 번에 정한 개수만 받고, 하나가 실패해도 나머지를 끝까지 받는다', async () => {
  let running = 0, most = 0;
  const queue = createQueue(2);
  const results = await Promise.allSettled([1, 2, 3, 4, 5].map(n => queue(0, async () => {
    most = Math.max(most, ++running);
    await new Promise(resolve => setTimeout(resolve, 3));
    running--;
    if (n === 2) throw new Error('끊김');
    return n;
  })));
  assert.equal(most, 2);
  assert.deepEqual(results.map(result => result.value), [1, undefined, 3, 4, 5]);
});

test('순서표의 모형 파일이 모두 있다', async () => {
  const files = await readdir(new URL('../assets/models/', import.meta.url));
  const ranked = files.filter(file => file.endsWith('.glb') && loadRank(file) < 4);
  assert.equal(ranked.length, 23);
});

test('모형을 받다가 끊기면 쉬었다 다시 받고, 끝내 안 되면 그 까닭을 알린다', async () => {
  const waits = [], wait = async ms => { waits.push(ms); };
  const tries = [];
  assert.equal(await persist(async again => { tries.push(again); if (again < 2) throw new Error('끊김'); return '모형'; }, wait), '모형');
  assert.deepEqual(tries, [0, 1, 2]);
  assert.ok(waits.length === 2 && waits[0] < waits[1]);
  let count = 0;
  await assert.rejects(persist(async () => { count++; throw new Error('끊김'); }, wait), /끊김/);
  assert.equal(count, 4);
});
