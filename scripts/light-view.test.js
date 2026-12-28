import assert from 'node:assert/strict';
import test from 'node:test';
import { drawnByCpu, recall, remember } from '../src/light-view.js';

test('그래픽 가속이 꺼진 브라우저를 이름으로 가린다', () => {
  for (const name of ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)', 'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11)', 'llvmpipe (LLVM 15.0.7, 256 bits)']) assert.ok(drawnByCpu(name), name);
  for (const name of ['ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0)', 'ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Pro)', undefined]) assert.ok(!drawnByCpu(name), name);
});

test('저장이 막힌 브라우저에서도 멈추지 않는다', () => {
  const blocked = () => { throw new Error('막힘'); };
  assert.equal(recall(blocked), null);
  assert.doesNotThrow(() => remember('on', blocked));
});
