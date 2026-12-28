import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { atlasLink, linkedView } from '../src/atlas-link.js';

const home = 'https://example.test/atlas/';

test('인물과 건물을 주소에 적고 그대로 읽는다', () => {
  const link = atlasLink(home + '?now=2027', { person: 'party:정당:이름', office: 'x' });
  assert.deepEqual(linkedView(link), { person: 'party:정당:이름', office: 'x' });
  assert.match(link, /now=2027/);
  assert.deepEqual(linkedView(atlasLink(link, { building: 'police' })), { building: 'police' });
  assert.equal(atlasLink(atlasLink(home, { person: 'a' })), home);
});

test('네 화면 모두 공유 미리보기를 갖고 인물 링크를 바꾸는 og:url은 없다', () => {
  for (const page of ['index.html', 'classic.html', 'news/index.html', 'updates/index.html']) {
    const html = readFileSync(new URL('../' + page, import.meta.url), 'utf8');
    for (const name of ['og:title', 'og:description', 'og:image']) assert.match(html, new RegExp(`property="${name}" content="[^"]+"`), page);
    assert.doesNotMatch(html, /property="og:url"/, page);
  }
});
