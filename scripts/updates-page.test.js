import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { countText } from '../updates/updates.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
test('자리 수는 점검 결과에서 계산하고, 숫자가 맞지 않으면 보여 주지 않는다', () => {
  const found = countText({ total: 794, official: 411, news: 379, manual: [{}, {}, {}, {}] });
  assert.equal(found.text, '등록된 794개 자리 가운데 790개는 사람이 바뀌면 자동으로 고칠 방법이 있습니다.');
  assert.deepEqual(found.parts.map(p => p.count), [411, 379, 4]);
  for (const bad of [undefined, {}, { total: 794, official: 411, news: 379, manual: [] }, { total: 0, official: 0, news: 0, manual: [] }]) assert.equal(countText(bad), null);
});
test('안내 페이지에는 낡을 수 있는 자리 수를 글로 박아 두지 않는다', () => {
  assert.doesNotMatch(read('../updates/index.html'), /\d{3}개/);
});
test('최신 정보 확인 창과 뉴스 페이지에서 안내로 갈 수 있고, 로컬 서버도 내보낸다', () => {
  assert.match(read('../src/update-check.js'), /href="\.\/updates\/"/);
  assert.match(read('../news/index.html'), /href="\.\.\/updates\/"/);
  for (const file of ['/updates/', '/updates/updates.css', '/updates/updates.js']) assert.ok(read('../src/server.js').includes(`['${file}'`), file);
});
