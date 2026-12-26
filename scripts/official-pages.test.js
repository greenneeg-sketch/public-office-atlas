import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { chairText, comparePages, isOfficialPage, isPostPage, pageText, readSites, renderReport, rotate } from './official-pages.js';
import { PATIENT, download } from './official-download.js';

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
    'https://mcee.go.kr/minister/web/index.do?menuId=364', 'https://www.army.mil.kr/army/6/subview.do', 'https://council.gangwon.kr/kr/chairman/greetingsCnts.do',
    'https://www.scourt.go.kr/supreme/composition/chief/profile/index.html', 'https://www.mofe.go.kr/mi/mh/mhhis.do?menuNo=9020100']) assert.equal(isOfficialPage(url), true, url);
  for (const url of ['https://blog.gangwon.kr/kr/chairman/greetingsCnts.do', 'https://army-mil.kr/army/6/subview.do', 'https://www.mofe.go.kr/mi/vcmnstr/his.do']) assert.equal(isOfficialPage(url), false, url);
});
test('의장이 바뀌고 전임자가 의원 명단에 남아 있으면 현직으로 치지 않는다', () => {
  const office = { title: '강원특별자치도의회 의장' }, roster = '의원 김가나 박길선 부의장 이다라 부의장 박길선 ';
  assert.match(chairText(`${roster}도의회 의장 박길선 입니다`, ['박길선'], office), /박길선/);
  const after = chairText(`${roster}도의회 의장 최마바 입니다`, ['박길선'], office);
  assert.doesNotMatch(after, /박길선/);
  assert.match(after, /최마바/);
  assert.match(chairText('홍길동 인사말', ['홍길동'], { title: '강원특별자치도지사' }), /홍길동/, '의장이 아닌 자리는 그대로 둔다');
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

test('법원은 날마다 시작하는 곳을 바꿔 엿새면 모두 한 번씩 앞쪽에서 읽는다', () => {
  const courts = Array.from({ length: 39 }, (_, i) => `court${i}`);
  const first = new Set();
  for (let day = 24; day < 30; day++) {
    const order = rotate(courts, `2026-12-${day}`);
    assert.deepEqual([...order].sort(), [...courts].sort());
    order.slice(0, 7).forEach(court => first.add(court));
  }
  assert.equal(first.size, 39);
  assert.deepEqual(rotate([], '2026-12-24'), []);
});

test('연결이 안 되면 정한 시간만큼 기다리며 다시 시도하고, 끝내 안 되면 실패로 끝낸다', async () => {
  const waits = [];
  let calls = 0;
  const wait = async ms => { waits.push(ms); };
  const fetcher = async () => { if (++calls < 4) throw new Error('timeout'); return { ok: true, status: 200, text: async () => '글' }; };
  assert.equal(await download('https://x', { waits: PATIENT, wait, fetcher }), '글');
  assert.deepEqual(waits, PATIENT.slice(0, 3));
  await assert.rejects(download('https://x', { waits: [1], wait, fetcher: async () => { throw new Error('timeout'); } }), /열기 실패/);
});

test('기관 사이트가 거의 모두 막힌 컴퓨터에서는 바로 멈추고, 한 기관만 막혔으면 그 기관만 건너뛴다', async () => {
  const many = Array.from({ length: 60 }, (_, i) => `https://www.agency${i}.go.kr/chief`), one = Array.from({ length: 20 }, (_, i) => `https://s${i}.spo.go.kr/chief`);
  let tried = 0;
  await assert.rejects(readSites([...many, ...one], async url => { tried++; return url.includes('agency5.') ? '본문' : null; }, { today: '2026-12-26' }), /연결되지 않는 컴퓨터/);
  assert.ok(tried < 80, String(tried));
  const { texts, skipped } = await readSites([...many, ...one], async url => (url.includes('spo.go.kr') ? null : '본문'), { today: '2026-12-26' });
  assert.equal(texts.size, 60);
  assert.ok(skipped.length >= 15, String(skipped.length));
  let now = 0, most = 0;
  const all = await readSites([...many, ...one], async () => { most = Math.max(most, ++now); await new Promise(r => setTimeout(r, 1)); now--; return '본문'; }, { today: '2026-12-26' });
  assert.deepEqual([all.texts.size, most <= 16], [80, true]);
});

test('차단 안내처럼 직책과 상관없는 화면은 교체로 보지 않는다', () => {
  const holders = new Map([['x', { title: '제주특별자치도의회 의장', names: ['송영훈'] }]]);
  assert.equal(isPostPage('접속이 제한된 지역입니다. 관리자에게 문의하세요.', ['x'], holders), false);
  assert.equal(isPostPage('제주특별자치도의회 의장 홍길동입니다', ['x'], holders), true, '이름이 바뀐 페이지는 그대로 견준다');
  assert.equal(isPostPage('송영훈 인사말', ['x'], holders), true);
});
