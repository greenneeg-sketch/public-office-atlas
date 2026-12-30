import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { officeTargets, detectSuccessors, detectVacancies, detectActing, applyVacancy, applyActing, applySuccessor } from '../src/extended-autoapply.js';
import { actingIn, cleanTitle } from '../src/headline-match.js';
import { applyAppointment } from '../src/appointment-autoapply.js';
import { createSearch, incomplete } from './personnel-search.js';

const live = JSON.parse(readFileSync(new URL('../data/catalog.json', import.meta.url), 'utf8'));
const day = new Date('2026-11-23T01:00:00Z');
const two = title => ['연합뉴스', '뉴시스'].map(outlet => ({ title: `${title} - ${outlet}`, link: 'https://example.com', date: day }));

// 실제 직책 구성에 가상의 현직자를 앉혀, 실제 인사가 바뀌어도 시험 결과가 달라지지 않게 한다.
function seated(holders) {
  const c = structuredClone(live);
  for (const [officeId, name] of Object.entries(holders)) {
    c.terms = c.terms.filter(t => t.officeId !== officeId && t.officeId !== `${officeId}-acting`);
    c.offices = c.offices.filter(o => o.id !== `${officeId}-acting`);
    delete c.offices.find(o => o.id === officeId).vacant;
    c.people.push({ id: `test-${officeId}`, name });
    c.terms.push({ officeId, personId: `test-${officeId}`, startsOn: '2025-09-12', endsOn: null, lastVerifiedOn: '2026-11-01', sourceIds: [] });
  }
  return c;
}
const c = seated({ 'police-chief': '김종철', 'nts-chief': '안덕수', 'dapa-chief': '김일동', 'education-minister': '최교진', 'education-vice-minister': '한차관', 'army-chief': '박현직' });
const targets = officeTargets(c);
const successors = title => detectSuccessors(two(title), targets).map(f => `${f.officeId} ${f.name}`);
const officeId = (org, title) => {
  const orgId = live.organizations.find(o => o.name === org).id;
  return live.offices.find(o => o.organizationId === orgId && o.title === title).id;
};

test('다른 지역·외국·정당·회사의 같은 직책 이름을 국내 직책으로 읽지 않는다', () => {
  for (const title of ['신임 전북경찰청장 취임', '서울경찰청장 임명', '인천국세청장 취임', '서울지방국세청장 임명', '남해지방해양경찰청장 취임',
    '김철수 신임 인천국세청장 취임', '인천시의회 대변인 임명', '김철수 국민의힘 대변인 임명', '홍길동 경기도의회 대변인에 임명',
    '우크라 육군참모총장 임명', '이스라엘 주미대사에 론프로 임명', '김철수 부산시 정책실장 임명', '홍길동 LG전자 정책실장 선임·임명',
    '국회의장으로 선출된 의원이 당선 인사']) {
    assert.deepEqual(successors(title), [], title);
  }
});

test('가족 부고와 부하 직원 징계를 현직자의 이탈로 읽지 않는다', () => {
  for (const title of ['안덕수 국세청장 부친 사망', '안덕수 국세청장 모친상 별세', '김종철 경찰청장, 비위 경찰관 파면', '김일동 방위사업청장, 비리 직원 면직 처리',
    '최교진 교육부 장관 사퇴 촉구', '최교진 교육부 장관 해임 건의', '최교진 교육부 장관 "사퇴 안 한다"']) {
    assert.deepEqual(detectVacancies(two(title), targets), [], title);
  }
});

test('실제 보도에 쓰이는 여러 제목 형식에서 후임을 읽는다', () => {
  const vice = officeId('국방부', '차관');
  for (const title of ['李대통령, 국방부 차관에 홍길동 임명', '국방차관에 홍길동 임명', '국방부 차관에 홍길동 전 합참차장 임명',
    '신임 국방부 차관에 홍길동', '홍길동 국방부 차관 취임', '홍길동 신임 국방부 차관 "소임 다할 것"']) {
    assert.deepEqual(successors(title), [`${vice} 홍길동`], title);
  }
  assert.deepEqual(successors('홍길동 산업부 차관 임명'), [`${officeId('산업통상부', '차관')} 홍길동`]);
  assert.deepEqual(successors('홍길동 제53대 육군참모총장 취임'), ['army-chief 홍길동']);
  assert.deepEqual(successors('李대통령, 방위사업청장에 홍길동·소방청장에 김철수 임명').sort(), ['dapa-chief 홍길동', 'fire-chief 김철수']);
});

test('새 직책 뒤에 적힌 전 직책을 후임 인사로 읽지 않는다', () => {
  const vice = officeId('법무부', '차관');
  assert.deepEqual(successors('이 대통령, 법무부 차관에 홍길동 서울동부지방공소청장 임명'), [`${vice} 홍길동`]);
});

test('다른 자리에 임명된 현직자를 그 자리의 후임으로 읽지 않는다', () => {
  for (const title of ['신임 대통령 비서실장, 홍길동 국세청장 임명', '이 대통령, 신임 비서실장 홍길동 국세청장 임명']) {
    assert.ok(!successors(title).some(found => found.startsWith('nts-chief')), title);
  }
  assert.ok(successors('李대통령, 신임 비서실장에 홍길동 국세청장 임명').every(found => !found.startsWith('nts-chief')));
  assert.equal(successors('李대통령, 신임 비서실장에 홍길동 국세청장 임명').length, 1);
  assert.deepEqual(successors('이 대통령, 당대표 비서실장에 홍길동 임명'), []);
});

test('이름이 같은 구는 제목에 적힌 시도로 구분한다', () => {
  const head = title => live.offices.find(o => o.title === title).id;
  assert.deepEqual(successors('대구 중구청장에 홍길동 당선'), [`${head('대구 중구청장')} 홍길동`]);
  assert.deepEqual(successors('부산 강서구, 홍길동 강서구청장 취임'), []);
  assert.deepEqual(successors('중구청장에 홍길동 당선'), []);
  assert.deepEqual(successors('서울 중구청장에 홍길동 당선'), [`${head('중구청장')} 홍길동`]);
});

test('광역단체장의 흔한 표기를 읽는다', () => {
  const of = (org, title) => officeId(org, title);
  assert.deepEqual(successors('서울시장에 홍길동 당선'), [`${of('서울특별시', '시장')} 홍길동`]);
  assert.deepEqual(successors('홍길동 경기지사 취임'), [`${of('경기도', '도지사')} 홍길동`]);
  assert.deepEqual(successors('국민연금공단 제주지사 홍길동 취임'), []);
});

test('취임 100일이나 당선무효를 새 인사로 읽지 않는다', () => {
  for (const title of ['홍길동 경찰청장 취임 100일', '홍길동 경찰청장, 취임 1주년 간담회', '홍길동 서울시장 당선무효형 확정',
    '서울시의회 운영위원장에 홍길동 선출']) assert.deepEqual(successors(title), [], title);
  assert.deepEqual(successors('소방청장에 전주 출신 홍길동 임명'), ['fire-chief 홍길동']);
});

test('장관급은 지명 단계에서 바꾸지 않고 임명안 재가나 취임 보도로 바꾼다', () => {
  assert.deepEqual(successors('교육부 장관에 홍길동 지명'), []);
  assert.deepEqual(successors('李대통령, 홍길동 교육부 장관 임명'), []);
  assert.deepEqual(successors('李대통령, 홍길동 교육부 장관 임명안 재가'), ['education-minister 홍길동']);
  assert.deepEqual(successors('이 대통령, 홍길동 행안장관·김철수 문체장관 임명안 재가').sort(), ['culture-minister 김철수', 'interior-minister 홍길동']);
});

test('장관 면직과 직무대행을 차례로 반영한다', () => {
  const catalog = structuredClone(c);
  const [left] = detectVacancies(two('李대통령, 최교진 교육부 장관 면직안 재가'), officeTargets(catalog));
  assert.equal(left.officeId, 'education-minister');
  applyVacancy(catalog, left);
  assert.equal(catalog.offices.find(o => o.id === 'education-minister').vacant, true);
  const vice = catalog.terms.find(t => t.officeId === 'education-vice-minister' && !t.endsOn);
  const name = catalog.people.find(p => p.id === vice.personId).name;
  const [acting] = detectActing(two(`${name} 교육부 장관 직무대행, 간부회의 주재`), officeTargets(catalog));
  assert.equal(acting.actingWord, '직무대행');
  assert.equal(applyActing(catalog, acting).id, vice.personId);
  assert.equal(catalog.offices.at(-1).title, '교육부 장관 직무대행');
});

test('예전 기사가 다시 올라와도 물러난 사람을 되돌리지 않고 사람이 확인하게 한다', () => {
  const catalog = structuredClone(c);
  catalog.people.push({ id: 'test-former', name: '김전임' });
  catalog.terms.push({ officeId: 'fire-chief', personId: 'test-former', startsOn: '2024-01-01', endsOn: '2025-09-11', sourceIds: [] });
  const review = [];
  assert.deepEqual(detectSuccessors(two('소방청장에 김전임 임명'), officeTargets(catalog), review), []);
  assert.equal(review[0].reason, '전에 이 직책을 맡았던 사람');
});

test('매체가 한 곳이거나 이름이 두 글자면 반영하지 않고 단서로 남긴다', () => {
  const review = [];
  assert.deepEqual(detectSuccessors(two('소방청장에 홍길동 임명').slice(1), targets, review), []);
  assert.deepEqual(detectSuccessors(two('소방청장에 허준 임명'), targets, review), []);
  assert.deepEqual(review.map(r => r.reason), ['매체 한 곳', '두 글자 이름']);
});

test('검색어를 바꾸지 않고 보내며, 실패를 변동 없음과 구분한다', async () => {
  const asked = [];
  const rss = '<rss><channel><item><title>제목 - 매체</title><link>https://example.com</link><pubDate>Mon, 23 Nov 2026 01:00:00 GMT</pubDate></item></channel></rss>';
  const wait = async () => {};
  const good = createSearch({ wait, fetcher: async url => { asked.push(new URL(url).searchParams.get('q')); return { ok: true, text: async () => rss }; } });
  assert.equal((await good.searchAll(['차관 (임명 OR 취임)'])).length, 1);
  assert.deepEqual(asked, ['차관 (임명 OR 취임) when:3d']);
  assert.equal(incomplete(good.stats), false);
  const bad = createSearch({ wait, fetcher: async () => ({ ok: false, status: 429 }) });
  assert.deepEqual(await bad.searchAll(['차관 임명']), []);
  assert.equal(bad.stats.failures[0].reason, 'HTTP 429');
  assert.equal(incomplete(bad.stats), true);
});

test('승진한 사람의 전 직책을 비우고 같은 인물 기록을 쓴다', () => {
  const eastern = live.offices.find(o => o.title === '서울동부지방공소청장').id;
  const vice = officeId('법무부', '차관');
  const run = title => {
    const catalog = seated({ [eastern]: '홍길동', [vice]: '전차관' });
    const [change] = detectSuccessors(two(title), officeTargets(catalog));
    return { catalog, person: applySuccessor(catalog, change) };
  };
  const moved = run('이 대통령, 법무부 차관에 홍길동 서울동부지방공소청장 임명');
  assert.equal(moved.person.id, `test-${eastern}`);
  assert.equal(moved.catalog.offices.find(o => o.id === eastern).vacant, true);
  assert.ok(moved.catalog.terms.every(t => t.officeId !== eastern || t.endsOn));
  // 전 직책이 적혀 있지 않으면 이름이 같아도 다른 사람일 수 있어 그대로 둔다.
  const other = run('이 대통령, 법무부 차관에 홍길동 임명');
  assert.notEqual(other.person.id, `test-${eastern}`);
  assert.ok(other.catalog.terms.some(t => t.officeId === eastern && !t.endsOn));
});

test('공석이던 장관이 후보 목록을 거쳐 임명되면 공석과 직무대행이 함께 끝난다', () => {
  const catalog = structuredClone(c);
  applyVacancy(catalog, detectVacancies(two('최교진 교육부 장관 면직안 재가'), officeTargets(catalog))[0]);
  applyActing(catalog, detectActing(two('한차관 교육부 장관 직무대행, 회의 주재'), officeTargets(catalog))[0]);
  const person = applyAppointment(catalog, { name: '홍길동', officeId: 'education-minister', keywords: ['교육부 장관'] },
    { approvalOn: '2026-12-20', startsOn: null, articles: two('홍길동 교육부 장관 임명안 재가') });
  assert.equal(catalog.offices.find(o => o.id === 'education-minister').vacant, undefined);
  const open = catalog.terms.filter(t => t.officeId.startsWith('education-minister') && !t.endsOn);
  assert.deepEqual(open.map(t => t.personId), [person.id]);
});

test('"권한대행인데"처럼 이어지는 말을 이름으로 읽지 않는다', () => {
  for (const title of [
    '"천대엽이 대법원장 권한대행인데 무슨 정치적 이익?" #shorts - 오마이TV',
    '대법원장 권한대행인가 아닌가 - 뉴스', '대법원장 권한대행이란 무엇인가 - 뉴스', '대법원장 직무대행이냐 공석이냐 - 뉴스'
  ]) assert.equal(actingIn(cleanTitle(title), ['대법원장']), null, title);
  for (const title of ['대법원장 권한대행에 최영희 - 뉴스', '대법원장 권한대행 최영희 "국민께 송구" - 뉴스', '최영희 대법원장 권한대행 - 뉴스', '대법원장 권한대행으로 최영희 - 뉴스'])
    assert.equal(actingIn(cleanTitle(title), ['대법원장']), '최영희', title);
});
