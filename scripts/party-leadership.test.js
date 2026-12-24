import test from 'node:test';
import assert from 'node:assert/strict';
import { partyLeadersIn } from '../src/party-headline.js';
import { applyPartyLeadership, detectPartyLeadership } from '../src/extended-autoapply.js';
import { recentParty, undoParty } from '../src/departure-recheck.js';

const read = title => partyLeadersIn(title).map(l => `${l.party} ${l.role} ${l.name}`);
// 아래 제목은 2026년에 실제로 나온 기사 제목이다.
test('줄인 당명과 꾸밈말이 있는 실제 제목을 읽는다', () => {
  for (const [title, ...expected] of [
    ['민주당 새 원내대표에 한병도 선출', '더불어민주당 원내대표 한병도'],
    ['[뷰리핑] 민주 새 원내대표에 3선 한병도', '더불어민주당 원내대표 한병도'],
    ['국민의힘, 새 원내대표로 당권파 정점식 선출…비당권파 “쇄신보다 수구”', '국민의힘 원내대표 정점식'],
    ["국민의힘 새 원내대표에 '친윤' 정점식‥장동혁 사퇴론 물 건너가나?", '국민의힘 원내대표 정점식'],
    ['국힘 신임 원내대표에 당권파 3선 정점식…김도읍에 7표차 승리(종합)', '국민의힘 원내대표 정점식'],
    ['김민석, 민주당 새 대표 선출…최종 54.08% 득표', '더불어민주당 당대표 김민석'],
    ['더불어민주당 신임 당대표에 김민석 전 총리', '더불어민주당 당대표 김민석'],
    ['진보당 새 대표에 김종훈 전 울산 동구청장…4기 지도부 출범', '진보당 당대표 김종훈'],
    ['조국혁신당, 신장식 대표 선출…“민주당과 통합은 가치와 비전 전제로”', '조국혁신당 당대표 신장식'],
    ['신장식, 조국혁신당 신임 대표로 선출', '조국혁신당 당대표 신장식'],
    ['민주당 사무총장에 한정애, 정책위의장 권칠승 임명', '더불어민주당 사무총장 한정애', '더불어민주당 정책위의장 권칠승'],
    ['국힘, 임이자 정책위의장 임명추인…노동운동가 출신 경북 3선', '국민의힘 정책위의장 임이자'],
    ['개혁신당 비대위원장에 이기인 임명…임기 내년 7월까지', '개혁신당 비상대책위원장 이기인'],
    ['송치용 대한수의사회 정무부회장, 사회민주당 당대표 당선', '사회민주당 당대표 송치용'],
    ['국힘, 민주 한병도 원내대표 선출에 “새 술은 새 부대에, 진솔한 정책대화 제안”', '더불어민주당 원내대표 한병도']
  ]) assert.deepEqual(read(title), expected, title);
});

test('다른 당·지방의회·외국·후보·내정·전당대회 준비 조직의 제목은 읽지 않는다', () => {
  for (const title of [
    '국힘, 김민석 與 당대표 당선에 "\'이재명 방탄\' 아닌 책임 있는 여당 돼야"',
    '남양주시의회 민주당 원내대표에 초선 김수연 의원 선출', '고양시의회 원 구성 협상 본궤도… 국힘 원내대표 길종성 선출',
    '미국 민주 상원 원내대표에 척 슈머 재선출…다시 트럼프 견제 선봉에', '국힘 정책위의장에 3선 임이자 내정…20일 의총서 추인',
    '국힘 새 원내대표는 누구? 김도읍·정점식·성일종 3파전', '민주당, 오늘 의총서 원내대표 선출···한병도 추대 전망',
    '민주, 전대 조직 구성...전준위 이학영·선관위 소병훈·사무총장 유동수 임명', '더불어민주당 차기 당대표 김민석 후보 선출',
    '김도읍, 국민의힘 정책위의장 사퇴…임명 4개월만', '민주당 원내대표 직무대행에 홍길동 선임', '민주당 원내대표 비서실장에 홍길동 임명'
  ]) assert.deepEqual(read(title), [], title);
});

const art = (title, day = 10) => ({ title, link: 'https://x', date: new Date(`2026-12-${day}T03:00:00Z`) });
const world = () => ({ members: [{ id: 'm1', name: '정점식', party: '국민의힘' }, { id: 'm2', name: '한병도', party: '더불어민주당' }], leadership: { asOf: '2026-01-01', sources: { x: { title: 'x', url: 'https://x' } }, parties: {
  '국민의힘': [{ title: '당대표', name: '장동혁', memberId: null, sourceId: 'x' }, { title: '원내대표', name: '송언석', memberId: null, sourceId: 'x' }] } } });

test('원내대표는 그 당 현직 의원일 때만, 처음 보도된 날로 반영한다', () => {
  const found = detectPartyLeadership([art('국힘 새 원내대표에 정점식 선출 - KBS', 10), art('국민의힘 신임 원내대표에 PK 3선 정점식 - 연합뉴스', 11)], world());
  assert.deepEqual(found.map(f => [f.party, f.title, f.name, f.startsOn]), [['국민의힘', '원내대표', '정점식', '2026-12-10']]);
  assert.deepEqual(detectPartyLeadership([art('국힘 원내대표에 길종성 선출 - KBS'), art('국민의힘 원내대표 길종성 선출 - 연합뉴스')], world()), []);
  assert.deepEqual(detectPartyLeadership([art('국힘 새 원내대표에 정점식 선출 - KBS')], world()), []);
});

test('당대표가 비상대책위원장으로 바뀌면 직함도 바꾸고, 취소되면 함께 되돌린다', () => {
  const assembly = world(), original = structuredClone(assembly);
  const [change] = detectPartyLeadership([art('국힘 비대위원장에 홍길동 임명 - KBS'), art('국민의힘, 홍길동 비상대책위원장 임명 - 연합뉴스')], assembly);
  applyPartyLeadership(assembly, change);
  assert.deepEqual([assembly.leadership.parties['국민의힘'][0].title, assembly.leadership.parties['국민의힘'][0].name], ['비상대책위원장', '홍길동']);
  assert.equal(undoParty(assembly, recentParty(assembly, '2026-12-12')[0]), true);
  assert.deepEqual(assembly.leadership.parties, original.leadership.parties);
});
