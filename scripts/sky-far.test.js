import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const read = name => readFileSync(new URL(`../assets/models/${name}.glb`, import.meta.url));
const names = file => {
  const { nodes, meshes } = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)));
  return [nodes.filter(node => node.mesh === undefined).map(node => node.name).sort(), meshes.map(mesh => mesh.name).sort()];
};

test('먼 하늘섬은 자세한 하늘섬과 같은 관절을 갖고 절반보다 가볍다', () => {
  const far = read('sky-far'), full = read('sky-island'), [joints, parts] = names(far), [allJoints, allParts] = names(full);
  assert.deepEqual(joints, allJoints);
  for (const part of parts) assert.ok(allParts.includes(part), part);
  assert.ok(gzipSync(far).length < gzipSync(full).length / 2);
});
