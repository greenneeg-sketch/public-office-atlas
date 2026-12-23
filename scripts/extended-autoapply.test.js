import test from 'node:test';
import assert from 'node:assert/strict';
import { officeTargets, detectVacancies, detectSuccessors, detectActing,
  detectPartyLeadership, applyVacancy, applySuccessor, applyActing, applyPartyLeadership }
  from '../src/extended-autoapply.js';

const art = (title, day = 18) => ({ title, link: 'https://example.com', date: new Date(Date.UTC(2026, 11, day, 3)) });

function catalog() {
  return {
    organizations: [], sources: [],
    offices: [
      { id: 'local-suwon-head', organizationId: 'local-suwon', title: '수원시장', aliases: ['시장', '기초자치단체장', '수원시장'] },
      { id: 'local-goseong-head', organizationId: 'local-goseong', title: '고성군수', aliases: ['군수', '기초자치단체장', '고성군수'] },
      { id: 'district-court-seoul-central-chief', organizationId: 'x', title: '서울중앙지방법원장', aliases: ['지방법원장', '서울중앙지법장'] },
      { id: 'gyeonggi-superintendent', organizationId: 'y', title: '경기도교육감', aliases: ['교육감'] }
    ],
    people: [
      { id: 'p1', name: '이재준' }, { id: 'p2', name: '오민석' }, { id: 'p3', name: '안민석' },
      { id: 'p4', name: '김민수' }, { id: 'p5', name: '김민수' }
    ],
    terms: [
      { officeId: 'local-suwon-head', personId: 'p1', startsOn: '2026-07-01', endsOn: null, sourceIds: [] },
      { officeId: 'district-court-seoul-central-chief', personId: 'p2', startsOn: '2025-02-10', endsOn: null, sourceIds: [] },
      { officeId: 'gyeonggi-superintendent', personId: 'p3', startsOn: '2026-07-01', endsOn: null, sourceIds: [] }
    ]
  };
}

test('대상 직책은 기초단체장·법원장·교육감만 잡는다', () => {
  const targets = officeTargets(catalog());
  assert.equal(targets.length, 4);
  assert.equal(targets.find(t => t.officeId === 'local-suwon-head').holderName, '이재준');
});

test('사임 확정 보도 2곳이면 공석으로 판정하고 재임을 끝낸다', () => {
  const c = catalog();
  const found = detectVacancies([
    art('이재준 수원시장 사임했다…후임 보궐선거 - 연합뉴스'),
    art('수원시장 이재준 사퇴했다 - 뉴시스')
  ], officeTargets(c));
  assert.equal(found.length, 1);
  assert.equal(found[0].type, 'resignation');
  applyVacancy(c, found[0]);
  const term = c.terms.find(t => t.officeId === 'local-suwon-head');
  assert.equal(term.endsOn, '2026-12-17');
  assert.equal(term.endsOnEstimated, true);
  assert.equal(c.offices.find(o => o.id === 'local-suwon-head').vacant, true);
});

test('사의 표명 단계는 반영하지 않는다', () => {
  const found = detectVacancies([
    art('이재준 수원시장 사의 표명…사임 검토 - 연합뉴스'),
    art('수원시장 이재준 사퇴 의사 밝혔다 - 뉴시스')
  ], officeTargets(catalog()));
  assert.equal(found.length, 0);
});

test('다른 지역 동명이인 기사는 반영하지 않는다', () => {
  const found = detectVacancies([
    art('이재준 고성군수 사임했다 - 연합뉴스'),
    art('고성군수 이재준 사퇴했다 - 뉴시스')
  ], officeTargets(catalog()));
  assert.equal(found.length, 0);
});

test('직무정지는 재임을 끝내지 않고 상태로 표시한다', () => {
  const c = catalog();
  const found = detectVacancies([
    art('안민석 경기도교육감 직무정지 결정 - 연합뉴스'),
    art('경기도교육감 안민석 직무 정지 - 한겨레')
  ], officeTargets(c));
  assert.equal(found[0].type, 'suspension');
  applyVacancy(c, found[0]);
  const term = c.terms.find(t => t.officeId === 'gyeonggi-superintendent');
  assert.equal(term.endsOn, null);
  assert.equal(term.status.label, '직무정지');
});

test('보궐선거 당선 후임을 반영하고 동명이인은 새 인물로 만든다', () => {
  const c = catalog();
  const found = detectSuccessors([
    art('수원시장 보궐선거 김민수 당선 - 연합뉴스'),
    art('김민수, 수원시장 취임 - 뉴시스')
  ], officeTargets(c));
  assert.equal(found.length, 1);
  const person = applySuccessor(c, found[0]);
  assert.notEqual(person.id, 'p4');
  assert.notEqual(person.id, 'p5');
  assert.equal(c.terms.find(t => t.officeId === 'local-suwon-head' && !t.endsOn).personId, person.id);
  assert.equal(c.terms.find(t => t.personId === 'p1').endsOn, '2026-12-17');
});

test('후보·출마 단계 후임은 반영하지 않는다', () => {
  const found = detectSuccessors([
    art('김민수 수원시장 후보 출마 선언 - 연합뉴스'),
    art('수원시장에 김민수 당선 전망 - 뉴시스')
  ], officeTargets(catalog()));
  assert.equal(found.length, 0);
});

test('법원장 보임 후임을 반영한다', () => {
  const found = detectSuccessors([
    art('서울중앙지방법원장에 홍길동 보임 - 연합뉴스'),
    art('홍길동 서울중앙지법장 취임 - 법률신문')
  ], officeTargets(catalog()));
  assert.equal(found.length, 1);
  assert.equal(found[0].name, '홍길동');
});

const vacated = () => {
  const c = catalog();
  c.terms.find(t => t.officeId === 'local-suwon-head').endsOn = '2026-12-17';
  c.offices.find(o => o.id === 'local-suwon-head').vacant = true;
  return c;
};

test('현직자가 등록돼 있으면 대행 보도만으로 바꾸지 않고 사람이 확인한다', () => {
  const review = [];
  const found = detectActing([
    art('수원시장 권한대행에 최영희 - 연합뉴스'),
    art('최영희, 수원시장 권한대행 맡아 - 뉴시스')
  ], officeTargets(catalog()), review);
  assert.equal(found.length, 0);
  assert.equal(review[0].name, '최영희');
});

test('권한대행 지정을 판정한다', () => {
  const found = detectActing([
    art('수원시장 권한대행에 박부시장 - 연합뉴스'),
    art('박부시장, 수원시장 권한대행 맡아 - 뉴시스')
  ], officeTargets(catalog()));
  // '박부시장'은 직책성 이름이라 걸러져 반영하지 않는다
  assert.equal(found.length, 0);
  const found2 = detectActing([
    art('수원시장 권한대행에 최영희 - 연합뉴스'),
    art('최영희, 수원시장 권한대행 맡아 - 뉴시스')
  ], officeTargets(vacated()));
  assert.equal(found2.length, 1);
});

test('정당 지도부 선출을 반영하고 의원 ID를 연결한다', () => {
  const assembly = {
    members: [{ id: 'm999', name: '홍길동', party: '더불어민주당' }],
    leadership: { asOf: '2026-12-12', sources: {}, parties: {
      '더불어민주당': [{ title: '당대표', name: '김민석', memberId: 'm031', sourceId: 'x' }]
    } }
  };
  const found = detectPartyLeadership([
    art('더불어민주당 당대표에 홍길동 선출 - 연합뉴스'),
    art('홍길동, 더불어민주당 당대표 당선 - 뉴시스')
  ], assembly);
  assert.equal(found.length, 1);
  applyPartyLeadership(assembly, found[0]);
  const role = assembly.leadership.parties['더불어민주당'][0];
  assert.equal(role.name, '홍길동');
  assert.equal(role.memberId, 'm999');
  assert.equal(assembly.leadership.asOf, '2026-12-18');
});

test('정당 지도부 경선·후보 단계는 반영하지 않는다', () => {
  const assembly = { members: [], leadership: { sources: {}, parties: {
    '국민의힘': [{ title: '원내대표', name: '정점식', memberId: 'm215', sourceId: 'x' }]
  } } };
  const found = detectPartyLeadership([
    art('국민의힘 원내대표 후보에 홍길동 출마 - 연합뉴스'),
    art('홍길동 국민의힘 원내대표 선출 전망 - 뉴시스')
  ], assembly);
  assert.equal(found.length, 0);
});

test('시도의회 의장 선출을 자동 반영 대상으로 잡는다', () => {
  const cat = catalog();
  cat.offices.push({ id: 'council-seoul-chair', organizationId: 'council-seoul', title: '서울특별시의회 의장', aliases: ['시도의회 의장', '서울특별시의회 의장', '서울시의회 의장'] });
  cat.people.push({ id: 'council-seoul-chair-holder', name: '임만균' });
  cat.terms.push({ officeId: 'council-seoul-chair', personId: 'council-seoul-chair-holder', startsOn: '2026-07-07', endsOn: null });
  const targets = officeTargets(cat);
  assert.ok(targets.some(t => t.officeId === 'council-seoul-chair' && t.kind === 'council-chair'));
  const found = detectSuccessors([
    art('서울시의회 의장에 홍길동 선출 - 연합뉴스'),
    art('홍길동, 서울특별시의회 의장 선출 - 뉴시스')
  ], targets);
  assert.equal(found.length, 1);
  assert.equal(found[0].name, '홍길동');
});

const change = (officeId, title, name) => ({ officeId, title, name, startsOn: '2026-12-18', articles: [art('취임')] });

test('이름이 하나뿐이어도 다른 직책의 인물과 합치지 않는다', () => {
  const c = catalog();
  const person = applySuccessor(c, change('local-suwon-head', '수원시장', '오민석'));
  assert.notEqual(person.id, 'p2');
  assert.deepEqual(person.identityReviewIds, ['p2']);
});

test('보도일은 취임일로 단정하지 않고 첫 확인일로 기록한다', () => {
  const c = catalog();
  const person = applySuccessor(c, change('local-suwon-head', '수원시장', '홍길동'));
  const term = c.terms.find(t => t.personId === person.id);
  assert.equal(term.startsOn, undefined);
  assert.equal(term.firstVerifiedOn, '2026-12-18');
  assert.equal(c.terms.find(t => t.personId === 'p1').endsOnEstimated, true);
});

test('이미 등록된 권한대행 직책을 쓰고 후임 취임 때 함께 끝낸다', () => {
  const c = catalog();
  c.offices.push({ id: 'acting-suwon', organizationId: 'local-suwon', title: '수원시장 권한대행' });
  applyActing(c, change('local-suwon-head', '수원시장', '최영희'));
  assert.equal(c.offices.filter(o => o.title === '수원시장 권한대행').length, 1);
  assert.equal(c.terms.at(-1).officeId, 'acting-suwon');
  applySuccessor(c, { ...change('local-suwon-head', '수원시장', '홍길동'), startsOn: '2026-12-20' });
  assert.equal(c.terms.find(t => t.officeId === 'acting-suwon').endsOn, '2026-12-19');
});
