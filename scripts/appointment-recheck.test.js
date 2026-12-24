import test from 'node:test';
import assert from 'node:assert/strict';
import { appointeeIn, cancelledIn, servingIn } from '../src/headline-match.js';
import { confirmFromArticles } from '../src/appointment-autoapply.js';
import { applySuccessor } from '../src/extended-autoapply.js';
import { judge, recentAppointments, record, renderRecheck, undoAppointment, withoutReversed } from '../src/appointment-recheck.js';

const keywords = ['병무청장'];
const at = day => new Date(`2026-12-${day}T03:00:00Z`);
const said = (title, day, outlets = ['연합뉴스', 'KBS']) => outlets.map(outlet => ({ title: `${title} - ${outlet}`, link: `https://x/${outlet}`, date: at(day) }));
function world() {
  const catalog = {
    organizations: [{ id: 'mma', name: '병무청' }],
    offices: [{ id: 'mma-head', organizationId: 'mma', title: '병무청장' }, { id: 'old-post', organizationId: 'mma', title: '병무청 차장' }],
    people: [{ id: 'before', name: '김이전', relatedSourceIds: [] }],
    sources: [{ id: 's', title: '취임', url: 'https://s' }],
    terms: [{ officeId: 'mma-head', personId: 'before', startsOn: '2025-01-01', endsOn: null, lastVerifiedOn: '2026-12-01', sourceIds: ['s'], verificationSourceIds: [] }]
  };
  const before = structuredClone(catalog);
  applySuccessor(catalog, { officeId: 'mma-head', title: '병무청장', name: '홍길동', startsOn: '2026-12-10', articles: said('병무청장에 홍길동 임명', 10) });
  return { catalog, before, entry: () => recentAppointments(catalog, '2026-12-12')[0] };
}

test('임명 취소·철회·오보 제목을 새 임명으로 읽지 않는다', () => {
  for (const title of ['홍길동 병무청장 임명 취소', '병무청장에 홍길동 임명 취소', '홍길동 병무청장 임명 철회', '홍길동 병무청장 임명은 오보']) {
    assert.equal(appointeeIn(title, keywords), null, title);
  }
  assert.equal(appointeeIn('홍길동 병무청장 임명', keywords), '홍길동');
  assert.equal(confirmFromArticles(said('홍길동 병무청장 임명안 재가 취소', 10), { name: '홍길동', keywords }), null);
});

test('취소가 확정된 제목만 취소로 읽고, 요구·주장·소송은 읽지 않는다', () => {
  for (const title of ['홍길동 병무청장 임명 취소', '정부, 병무청장 홍길동 임명 철회', '홍길동 병무청장 임명 보도는 오보', '홍길동 병무청장 임명안 전격 철회했다']) {
    assert.ok(cancelledIn(title, keywords, '홍길동'), title);
  }
  for (const title of ['홍길동 병무청장 임명 철회 요구', '야당 "홍길동 병무청장 임명 철회하라"', '홍길동 병무청장 임명 취소 소송', '홍길동 병무청장 임명 취소해야',
    '홍길동 병무청장 임명 철회 없다', '홍길동 병무청장 임명 철회 검토', '홍길동 병무청장 임명 취소되나', '홍길동 병무청장, 행사 취소', '김철수 병무청장 임명 취소',
    '홍길동 병무청장 임명 철회 않기로', '홍길동 병무청장 임명 취소 가처분 신청']) {
    assert.ok(!cancelledIn(title, keywords, '홍길동'), title);
  }
});

test('현직으로 부르는 제목만 재임 근거로 본다', () => {
  for (const title of ['홍길동 병무청장, 신병 교육대 방문', '홍길동 신임 병무청장 "병역 공정"', '병무청장 홍길동, 국회 출석']) assert.ok(servingIn(title, keywords, '홍길동'), title);
  for (const title of ['홍길동 병무청장 후보자 청문회', '홍길동 전 병무청장 별세', '홍길동, 병무청장 하마평', '홍길동 병무청장 내정', '홍길동 병무청장 임명 취소']) {
    assert.ok(!servingIn(title, keywords, '홍길동'), title);
  }
});

test('자동 반영한 현직만 30일 동안 다시 확인한다', () => {
  const { catalog } = world();
  assert.deepEqual(recentAppointments(catalog, '2026-12-12').map(e => [e.name, e.appliedOn, e.previousNames]), [['홍길동', '2026-12-10', ['김이전']]]);
  assert.equal(recentAppointments(catalog, '2027-01-20').length, 0);
});

test('다음 날부터 두 매체가 직함으로 부르거나 공식 페이지에 이름이 오르면 확인된 것으로 적는다', () => {
  const { catalog, entry } = world();
  assert.equal(judge(entry(), said('홍길동 병무청장 취임', 10), [], '2026-12-12').result, 'waiting');
  assert.equal(judge(entry(), said('홍길동 병무청장, 부대 방문', 12, ['KBS']), [], '2026-12-12').result, 'waiting');
  const news = judge(entry(), said('홍길동 병무청장, 부대 방문', 12), [], '2026-12-12');
  assert.equal(news.result, 'news');
  record(catalog, entry(), news, '2026-12-12');
  assert.deepEqual(entry().term.recheck, { on: '2026-12-12', by: 'news' });
  const page = judge(entry(), [], [{ url: 'https://www.mma.go.kr/chief', text: '병무청장 홍 길 동 인사말' }], '2026-12-13');
  assert.equal(page.result, 'official');
  record(catalog, entry(), page, '2026-12-13');
  assert.deepEqual(entry().term.recheck, { on: '2026-12-13', by: 'official' });
  assert.equal(entry().term.lastVerifiedOn, '2026-12-13');
  assert.ok(entry().term.verificationSourceIds.every(id => catalog.sources.some(s => s.id === id)));
  assert.equal(judge(entry(), [], [{ url: 'https://www.mma.go.kr/chief', text: '홍길동' }], '2026-12-14').result, 'settled');
});

test('두 매체가 취소를 보도하면 전임자를 되살리고 반영 전과 같아진다', () => {
  const { catalog, before, entry } = world();
  const verdict = judge(entry(), said('홍길동 병무청장 임명 취소', 12), [], '2026-12-12');
  assert.equal(verdict.result, 'cancelled');
  assert.equal(undoAppointment(catalog, entry(), '2026-12-12'), true);
  assert.deepEqual(catalog.terms, before.terms);
  assert.deepEqual(catalog.people, before.people);
  assert.deepEqual(catalog.sources, before.sources);
  assert.ok(!catalog.offices[0].vacant);
});

test('옮겨 온 사람의 전 직책도 함께 되돌린다', () => {
  const { before } = world();
  const catalog = structuredClone(before);
  catalog.people.push({ id: 'gil', name: '홍길동', relatedSourceIds: [] });
  catalog.terms.push({ officeId: 'old-post', personId: 'gil', startsOn: '2025-02-01', endsOn: null, sourceIds: ['s'], verificationSourceIds: [] });
  const original = structuredClone(catalog);
  applySuccessor(catalog, { officeId: 'mma-head', title: '병무청장', name: '홍길동', previousOfficeId: 'old-post', startsOn: '2026-12-10', articles: said('x', 10) });
  assert.equal(undoAppointment(catalog, recentAppointments(catalog, '2026-12-12')[0], '2026-12-12'), true);
  assert.deepEqual(catalog.terms, original.terms);
  assert.deepEqual(catalog.people, original.people);
  assert.ok(catalog.offices.every(o => !o.vacant));
});

test('원래 비어 있던 자리는 되돌리면 다시 공석이 된다', () => {
  const { before } = world();
  const catalog = structuredClone(before);
  catalog.terms[0].endsOn = '2026-11-30'; catalog.offices[0].vacant = true;
  applySuccessor(catalog, { officeId: 'mma-head', title: '병무청장', name: '홍길동', startsOn: '2026-12-10', articles: said('x', 10) });
  assert.equal(undoAppointment(catalog, recentAppointments(catalog, '2026-12-12')[0], '2026-12-12'), true);
  assert.equal(catalog.offices[0].vacant, true);
  assert.equal(catalog.terms.length, 1);
  assert.equal(catalog.terms[0].endsOn, '2026-11-30');
});

test('근거가 엇갈리거나 되돌릴 자리가 바뀌었으면 고치지 않는다', () => {
  const { catalog, entry } = world();
  const cancelled = said('홍길동 병무청장 임명 취소', 12);
  assert.equal(judge(entry(), [...cancelled, ...said('홍길동 병무청장, 부대 방문', 13)], [], '2026-12-13').result, 'conflict');
  const later = said('홍길동 병무청장, 국회 출석', 12, ['SBS']).map(x => ({ ...x, date: new Date('2026-12-12T05:00:00Z') }));
  assert.equal(judge(entry(), [...cancelled, ...later], [], '2026-12-12').result, 'conflict', '같은 날이어도 취소 보도 뒤에 현직으로 부르면 멈춘다');
  assert.equal(judge(entry(), cancelled, [{ url: 'u', text: '병무청장 홍길동' }], '2026-12-13').result, 'conflict');
  assert.equal(judge(entry(), cancelled.slice(0, 1), [], '2026-12-13').result, 'conflict');
  assert.equal(judge(entry(), said('김이전 병무청장, 국회 출석', 13), [], '2026-12-13').result, 'conflict');
  catalog.people.push({ id: 'x', name: '박새로', relatedSourceIds: [] });
  catalog.offices.push({ id: 'new', organizationId: 'mma', title: '새 자리' });
  catalog.terms.push({ officeId: 'new', personId: 'before', startsOn: '2026-12-11', endsOn: null, sourceIds: ['s'] });
  const same = JSON.stringify(catalog);
  assert.equal(undoAppointment(catalog, entry(), '2026-12-13'), false);
  assert.equal(JSON.stringify(catalog), same);
});

test('되돌린 임명은 예전 기사로 다시 반영하지 않고, 나중에 다시 임명되면 반영한다', () => {
  const reversals = [{ officeId: 'mma-head', name: '홍길동', at: '2026-12-12T22:00:00.000Z' }];
  const old = said('병무청장에 홍길동 임명', 10), other = said('국세청장에 김철수 임명', 10), again = said('병무청장에 홍길동 임명', 20);
  assert.deepEqual(withoutReversed([...old, ...other, ...again], reversals), [...other, ...again]);
});

test('2주가 지나도 확인되지 않으면 알리고, 되돌린 일은 이레 동안 알린다', () => {
  const { entry } = world();
  assert.equal(judge(entry(), [], [], '2026-12-25').result, 'unconfirmed');
  const quiet = renderRecheck([{ entry: entry(), verdict: { result: 'waiting' } }], [], '2026-12-12');
  assert.equal(quiet.issue, null);
  const report = renderRecheck([{ entry: entry(), verdict: { result: 'unconfirmed', articles: [] } }],
    [{ officeId: 'mma-head', title: '병무청장', name: '박취소', at: '2026-12-12T22:00:00.000Z', articles: [{ title: '취소', link: 'https://x' }] }], '2026-12-15');
  assert.match(report.issue, /홍길동/);
  assert.match(report.issue, /박취소.*되돌/);
  assert.match(report.issue, /appointment-recheck:[0-9a-f]{16}/);
  assert.equal(renderRecheck([], [{ title: '병무청장', name: '박취소', at: '2026-12-01T22:00:00.000Z', articles: [] }], '2026-12-15').issue, null);
});
