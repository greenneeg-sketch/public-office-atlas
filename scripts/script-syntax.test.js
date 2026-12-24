// 예약 실행만 부르는 스크립트는 다른 시험이 불러오지 않아 문법 오류를 놓칠 수 있다.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const folder = fileURLToPath(new URL('.', import.meta.url));
test('예약 실행이 부르는 스크립트에 문법 오류가 없다', () => {
  for (const name of readdirSync(folder)) {
    if (!/\.(?:js|sh)$/.test(name) || name.endsWith('.test.js')) continue;
    const [command, option] = name.endsWith('.js') ? [process.execPath, '--check'] : ['bash', '-n'];
    const { status, stderr } = spawnSync(command, [option, folder + name], { encoding: 'utf8' });
    assert.equal(status, 0, `${name}\n${stderr}`);
  }
});
