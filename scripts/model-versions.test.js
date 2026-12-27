import assert from 'node:assert/strict';
import test from 'node:test';
import { modelVersions, writtenVersions } from './model-versions.js';

// 2026-12-27: 옥상 모형을 다시 굽고도 손으로 적는 버전을 바꾸지 않아, 새 코드가 옛 모형과 섞일 뻔했다.
test('모형 파일이 바뀌면 화면이 받는 주소도 바뀐다', () => {
  assert.deepEqual(writtenVersions(), modelVersions(), 'node scripts/model-versions.js 를 실행해 주세요.');
});
