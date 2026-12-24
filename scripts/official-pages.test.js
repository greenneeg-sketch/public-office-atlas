import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { comparePages, isOfficialPage, pageText, renderReport } from './official-pages.js';
import { readSite } from './official-download.js';

const filler = ' 기관 소개와 연혁 안내'.repeat(20);
const catalog = (startsOn = '2026-02-09') => ({
  organizations: [{ id: 'court', name: '가나법원' }], people: [{ id: 'a', name: '홍길동' }, { id: 'b', name: '김철수' }],
  offices: [{ id: 'x', title: '가나법원장', organizationId: 'court' }, { id: 'y', title: '사무국장', organizationId: 'court' }],
  terms: [{ officeId: 'x', personId: 'a', startsOn, endsOn: null }, { officeId: 'y', personId: 'b', startsOn: '2026-01-01', endsOn: null }]
});
const page = { url: 'https://a.go.kr/chief', officeIds: ['x'] };
const compare = (texts, c = catalog(), pages = [page]) => comparePages(pages, new Map(texts), c, '2026-12-23');

test('이름이 사라진 직책만 알린다', () => {
  assert.equal(compare([[page.url, `법원장 홍 길 동${filler}`]]).missing.length, 0);
  assert.deepEqual(compare([[page.url, `법원장 이영희${filler}`]]).missing.map(m => [m.officeId, m.name]), [['x', '홍길동']]);
});
test('취임 14일 안이거나 다른 페이지에 이름이 있으면 알리지 않는다', () => {
  assert.equal(compare([[page.url, `법원장 이영희${filler}`]], catalog('2026-12-15')).missing.length, 0);
  const verified = catalog(); // 최근에 처음 확인했을 뿐인 오래된 현직자는 유예하지 않는다
  Object.assign(verified.terms[0], { startsOn: undefined, firstVerifiedOn: '2026-12-15', sourceIds: ['page'] });
  assert.equal(compare([[page.url, `법원장 이영희${filler}`]], verified).missing.length, 1);
  verified.terms[0].sourceIds = ['auto-x-2026-12-15'];
  assert.equal(compare([[page.url, `법원장 이영희${filler}`]], verified).missing.length, 0);
  const second = { url: 'https://b.go.kr/chief', officeIds: ['x'] };
  assert.equal(compare([[page.url, `이영희${filler}`], [second.url, `홍길동${filler}`]], catalog(), [page, second]).missing.length, 0);
});
test('열지 못했거나 거의 빈 페이지는 차이가 아니라 확인 실패로 센다', () => {
  assert.deepEqual(compare([]).unread, [page.url]);
  const blank = compare([[page.url, '점검 중']]);
  assert.deepEqual([blank.unread.length, blank.missing.length, blank.checked.size], [1, 0, 0]);
});
test('날짜가 박힌 글, 회의록, 개인 페이지, 첫 화면은 쓰지 않는다', () => {
  for (const url of ['https://www.moj.go.kr/bbs/moj/182/1/artclView.do', 'https://record.assembly.go.kr/assembly/viewer/minutes/xml.do?id=1',
    'https://mofe.go.kr/mi/mh/mhhis.do', 'https://council.gyeongnam.go.kr/member/1/main.do', 'https://www.motir.go.kr/', 'https://news.example.com/a',
    'https://www.president.go.kr/information-disclosure/proactive']) assert.equal(isOfficialPage(url), false, url);
  for (const url of ['https://seoul.scourt.go.kr/jibubmgr/intro/ChiefCourt.work', 'https://www.spo.go.kr/site/seoul/ex/general/General_List.do',
    'https://mcee.go.kr/minister/web/index.do?menuId=364']) assert.equal(isOfficialPage(url), true, url);
});
test('EUC-KR 문서와 그림 설명 속 이름을 읽는다', () => {
  const euc = Uint8Array.from([...Buffer.from('<meta charset="euc-kr"><p>'), 0xc8, 0xab, 0xb1, 0xe6, 0xb5, 0xbf, ...Buffer.from('</p>')]);
  assert.match(pageText(euc), /홍길동/);
  assert.match(pageText(Buffer.from('<img src="a.png" alt="청장\n홍길동">')), /청장 홍길동/);
});
test('등록된 페이지는 모두 규칙에 맞고 있는 직책을 가리킨다', () => {
  const pages = JSON.parse(readFileSync(new URL('../data/official-pages.json', import.meta.url)));
  const ids = new Set(JSON.parse(readFileSync(new URL('../data/catalog.json', import.meta.url))).offices.map(o => o.id));
  assert.ok(pages.length > 100);
  for (const { url, officeIds } of pages) {
    assert.ok(url.startsWith('https://ko.wikipedia.org/') || isOfficialPage(url), url);
    assert.ok(officeIds.length && officeIds.every(id => ids.has(id)), url);
  }
});
test('이슈를 열고, 같은 차이는 다시 알리지 않고, 페이지를 못 연 날에는 닫지 않는다', () => {
  const dir = mkdtempSync(join(tmpdir(), 'official-pages-'));
  try {
    const log = join(dir, 'log');
    writeFileSync(join(dir, 'gh'), `#!/bin/sh\necho "$1 $2" >> '${log}'\ncase "$1 $2" in\n"issue list") cat '${dir}/number' ;;\n"issue view") cat '${dir}/body' ;;\nesac\n`);
    chmodSync(join(dir, 'gh'), 0o755);
    const run = (texts, number, body = '') => {
      const report = renderReport(compare(texts), 1);
      for (const [name, text] of [['summary.md', report.summary], ['unread.txt', report.unread], ['issue.md', report.issue], ['number', number], ['body', body], ['log', '']]) {
        if (text === null) rmSync(join(dir, name), { force: true }); else writeFileSync(join(dir, name), text);
      }
      execFileSync('bash', [fileURLToPath(new URL('./publish-secretariat-roster.sh', import.meta.url)), dir, 'official-pages', '제목', '설명'],
        { env: { ...process.env, PATH: `${dir}:${process.env.PATH}` } });
      return { calls: readFileSync(log, 'utf8'), issue: report.issue };
    };
    const gone = [[page.url, `이영희${filler}`]];
    const opened = run(gone, '');
    assert.match(opened.calls, /issue create/);
    assert.doesNotMatch(run(gone, '7', opened.issue).calls, /issue (edit|comment|close|create)/);
    assert.doesNotMatch(run([], '7', opened.issue).calls, /issue (edit|comment|close|create)/);
    assert.match(run([[page.url, `홍길동${filler}`]], '7', opened.issue).calls, /issue close/);
  } finally { rmSync(dir, { recursive: true }); }
});

test('법원처럼 한 서버를 함께 쓰는 곳은 하나씩 쉬어 가며 읽고, 끊기면 오래 쉬었다가 다시 읽는다', async () => {
  const waits = [], tried = [];
  let blocked = 2;
  const read = async url => { tried.push(url); return url === 'b' && blocked-- > 0 ? null : `글 ${url}`; };
  const texts = await readSite(['a', 'b', 'c'], read, { gap: 4000, rest: 45_000, wait: async ms => { waits.push(ms); } });
  assert.deepEqual([...texts.keys()], ['a', 'b', 'c']);
  assert.deepEqual(tried, ['a', 'b', 'b', 'b', 'c']);
  assert.deepEqual(waits, [4000, 45_000, 45_000, 4000]);
});

test('계속 끊기면 남은 페이지를 더 두드리지 않는다', async () => {
  const tried = [];
  const texts = await readSite(['a', 'b', 'c'], async url => { tried.push(url); return null; }, { gap: 1, rest: 1, wait: async () => {} });
  assert.equal(texts.size, 0);
  assert.deepEqual(tried, ['a', 'a', 'a']);
});
