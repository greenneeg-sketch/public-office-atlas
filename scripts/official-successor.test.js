import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { listedIn } from '../src/headline-match.js';
import { detectSuccessors, officeTargets } from '../src/extended-autoapply.js';
import { applyPageSuccessor, holdersIn, learnSpots, nameAtSpots, pageSuccessor, rememberPage, successorOffices, twoDays } from './official-successor.js';

const at = day => new Date(`2026-12-${String(day).padStart(2, '0')}T03:00:00Z`);
const art = (title, day = 18) => ({ title, link: `https://n.example/${encodeURIComponent(title)}`, date: at(day) });
const both = (title, day) => [art(`${title} - 가신문`, day), art(`${title} - 나일보`, day)];
const TODAY = '2026-12-24', URL1 = 'https://naacc.go.kr/chief';
const org = (id, name, parentId) => ({ id, name, country: 'KR', kind: 'agency', parentId });
function catalog() {
  return {
    organizations: [org('executive', '행정부'), org('land', '국토교통부', 'executive'), org('sci', '중대범죄수사청', 'land'), org('sci-seoul', '서울지방중대범죄수사청', 'sci')], sources: [],
    offices: [
      { id: 'naacc-chief', organizationId: 'land', title: '행정중심복합도시건설청장', aliases: ['행복청장'] },
      { id: 'nssc-chair', organizationId: 'executive', title: '원자력안전위원장', aliases: ['원안위원장'], parentId: 'prime-minister' },
      { id: 'fsc-chair', organizationId: 'executive', title: '금융위원장', parentId: 'prime-minister' },
      { id: 'secretary-spokesperson', organizationId: 'executive', title: '대변인', parentId: 'presidential-communications-senior' },
      { id: 'sci-deputy', organizationId: 'sci', title: '중대범죄수사청 차장', aliases: ['중수청 차장'] },
      { id: 'sci-chief', organizationId: 'sci', title: '중대범죄수사청장', aliases: ['중수청장'] },
      { id: 'sci-seoul-chief', organizationId: 'sci-seoul', title: '서울지방중대범죄수사청장', aliases: ['서울중수청장'] }
    ],
    people: [{ id: 'old', name: '김형렬' }, { id: 'older', name: '이상래' }, { id: 'n', name: '유국희' }, { id: 'f', name: '김병환' }, { id: 's', name: '강유정' }],
    terms: [
      { officeId: 'naacc-chief', personId: 'older', startsOn: '2022-05-13', endsOn: '2023-07-02', sourceIds: [] },
      { officeId: 'naacc-chief', personId: 'old', startsOn: '2023-07-03', endsOn: null, sourceIds: [] },
      { officeId: 'nssc-chair', personId: 'n', startsOn: '2022-06-01', endsOn: null, sourceIds: [] },
      { officeId: 'fsc-chair', personId: 'f', startsOn: '2024-07-31', endsOn: null, sourceIds: [] },
      { officeId: 'secretary-spokesperson', personId: 's', startsOn: '2025-06-01', endsOn: null, sourceIds: [] }
    ]
  };
}
const found = (articles, c = catalog()) => detectSuccessors(articles, officeTargets(c)).map(f => `${f.officeId} ${f.name}`);

test('기관장 직책은 제목에 대통령이 없어도 읽고, 비서관급은 여전히 청와대 이야기일 때만 읽는다', () => {
  assert.deepEqual(found(both('차정인 신임 원안위원장 “조직 정상화 추진”')), ['nssc-chair 차정인']);
  assert.deepEqual(found(both('신임 대변인에 홍길동')), []);
  assert.deepEqual(found(both('청와대 신임 대변인에 홍길동')), ['secretary-spokesperson 홍길동']);
});
test('청문회를 거치는 기관장은 재가나 취임이 적힌 제목만 인정한다', () => {
  assert.deepEqual(found(both('신임 금융위원장에 이억원')), []);
  assert.deepEqual(found(both('李대통령, 금융위원장에 이억원 임명')), []);
  assert.deepEqual(found(both('이억원 금융위원장 취임')), ['fsc-chair 이억원']);
});
test('직책과 이름만 나열한 인사 제목을 읽는다', () => {
  const seoul = ['서울중수청장'], deputy = ['중수청 차장'];
  for (const title of ['서울중수청장 최재민·중수청 차장 전종민…광주 임은정(종합2보)', '초대 서울중수청장 최재민·중수청 차장 전종민', '[1보] 초대 서울중수청장 최재민·중수청 차장 전종민…첫 인사 단행',
    '중수청 차장 전종민·서울중수청장 최재민… 중수청 첫 인사']) {
    assert.equal(listedIn(title, seoul), '최재민', title);
    assert.equal(listedIn(title, deputy), '전종민', title);
  }
  assert.equal(listedIn('권익위 부위원장 이명순·조소영…원자력안전위원장 최원호', ['원자력안전위원장']), '최원호');
});
test('인사 발표가 아닌 나열은 읽지 않는다', () => {
  for (const title of ['서울중수청장 최재민', '전 서울중수청장 최재민·중수청 차장 전종민', '서울중수청장 최재민·중수청 차장 전종민, 현장 점검', '서울중수청장 최재민·중수청 차장 전종민 회동',
    '서울중수청장 최재민·중수청 차장 전종민 유력', '서울중수청장·중수청 차장 전종민', '[포토] 서울중수청장 최재민·중수청 차장 전종민', '[부고] 서울중수청장 최재민·중수청 차장 전종민']) {
    assert.equal(listedIn(title, ['서울중수청장']), null, title);
  }
});
test('나열 제목은 매체 두 곳이 있어야 반영하고, 청문회를 거치는 직책과 후보 단계는 반영하지 않는다', () => {
  assert.deepEqual(found(both('서울중수청장 최재민·중수청 차장 전종민')).sort(), ['sci-deputy 전종민', 'sci-seoul-chief 최재민']);
  assert.deepEqual(found([art('서울중수청장 최재민·중수청 차장 전종민 - 가신문')]), []);
  assert.deepEqual(found(both('중수청장 홍길동·중수청 차장 전종민')), ['sci-deputy 전종민']);
  assert.deepEqual(found(both('[단독] 차기 서울중수청장 최재민·중수청 차장 전종민')), []);
});

const office = (c = catalog(), id = 'naacc-chief') => successorOffices([{ url: URL1, officeIds: [id] }], c, TODAY)[0];
const pageOf = text => [{ url: URL1, text: `행정중심복합도시건설청 청장 인사말 ${text}` }];
const serving = [art('강주엽 행복청장 "세종 완성에 최선" - 가신문', 20), art('강주엽 행복청장, 현장 점검 - 나일보', 21)];
test('등록된 이름이 사라진 공식 페이지에 새 이름이 있고 보도도 같은 사람을 부르면 교체로 본다', () => {
  const result = pageSuccessor(office(), pageOf('청장 강 주 엽'), serving, TODAY);
  assert.equal(result.name, '강주엽');
  assert.equal(result.url, URL1);
  // 공식 페이지에서 직책과 이름이 붙어 있으면 보도는 한 매체여도 된다.
  assert.equal(pageSuccessor(office(), pageOf('청장 강 주 엽'), serving.slice(0, 1), TODAY).name, '강주엽');
});
test('하나라도 어긋나면 고치지 않고 이유를 남긴다', () => {
  const reason = (texts, articles, c) => pageSuccessor(office(c), texts, articles, TODAY).reason;
  assert.match(reason(pageOf('청장 김형렬, 새 청장 강주엽'), serving), /전임자/);
  assert.match(reason(pageOf('페이지를 찾을 수 없습니다'), serving), /새 이름/);
  assert.match(reason(pageOf('청장 강주엽'), []), /보도/);
  assert.match(reason(pageOf(`청장 소개 ${'가'.repeat(80)} 담당 강주엽`), serving.slice(0, 1)), /한 곳/);
  assert.match(reason([], serving), /열지 못/);
  const two = [...serving, art('홍길동 행복청장, 간담회 - 가신문', 21), art('홍길동 행복청장, 포럼 참석 - 나일보', 21)];
  assert.match(reason(pageOf('청장 강주엽 비서 홍길동'), two), /여럿/);
  // 보도에서 전임자를 더 나중까지 현직으로 부르면 기다린다.
  assert.match(reason(pageOf('청장 강주엽'), [...serving, ...both('김형렬 행복청장, 준공식 참석', 23)]), /현직으로/);
  // 예전에 맡았던 사람이 다시 나오면 옛 글일 수 있다.
  assert.match(reason(pageOf('청장 이상래'), both('이상래 행복청장, 회의 주재', 21)), /새 이름|예전/);
});
test('후보·직무대행·전직을 부르는 제목에서는 이름을 가져오지 않는다', () => {
  for (const title of ['강주엽 행복청장 후보자 청문회', '강주엽 행복청장 직무대행', '강주엽 전 행복청장 소환', '행복청장에 강주엽 내정', '행복청장 직무대행 강주엽', '행복청장 "강주엽 만나겠다"']) {
    assert.deepEqual(holdersIn(title, ['행복청장']), [], title);
  }
  assert.deepEqual(holdersIn('강주엽 행복청장, 현장 점검', ['행복청장']), ['강주엽']);
  assert.deepEqual(holdersIn('신임 행복청장에 강주엽', ['행복청장']), ['강주엽']);
});
test('여러 사람을 싣는 페이지, 취임 14일 안의 직책, 두 명이 맡는 직책은 다루지 않는다', () => {
  assert.deepEqual(successorOffices([{ url: URL1, officeIds: ['naacc-chief', 'fsc-chair'] }], catalog(), TODAY), []);
  const recent = catalog();
  Object.assign(recent.terms[1], { startsOn: '2026-12-15' });
  assert.deepEqual(successorOffices([{ url: URL1, officeIds: ['naacc-chief'] }], recent, TODAY), []);
});
test('공석인 직책도 공식 페이지에 새 사람이 오르면 채운다', () => {
  const c = catalog();
  Object.assign(c.terms[1], { endsOn: '2026-12-01' });
  Object.assign(c.offices[0], { vacant: true });
  assert.equal(pageSuccessor(office(c), pageOf('청장 강주엽'), serving, TODAY).name, '강주엽');
  assert.match(pageSuccessor(office(c), pageOf('청장 김형렬'), serving, TODAY).reason, /전임자/);
});
test('반영하면 전임자 임기를 닫고, 모르는 취임일은 지어내지 않고, 공식 페이지를 근거로 남긴다', () => {
  const c = catalog();
  const change = pageSuccessor(office(c), pageOf('청장 강주엽'), serving, TODAY);
  applyPageSuccessor(c, change, TODAY);
  const term = c.terms.find(t => t.officeId === 'naacc-chief' && !t.endsOn);
  assert.equal(c.people.find(p => p.id === term.personId).name, '강주엽');
  assert.equal(term.startsOn, undefined);
  assert.equal(term.appointmentAnnouncedOn, undefined);
  assert.equal(term.firstVerifiedOn, TODAY);
  assert.ok(term.sourceIds[0].startsWith('auto-naacc-chief-'));
  assert.ok(term.verificationSourceIds.some(id => c.sources.find(s => s.id === id)?.url === URL1));
  const old = c.terms.find(t => t.personId === 'old');
  assert.ok(old.endsOn && old.endsOnEstimated);
  // 취임 보도가 있으면 그날을 쓴다.
  const d = catalog();
  applyPageSuccessor(d, pageSuccessor(office(d), pageOf('청장 강주엽'), [...serving, art('강주엽 행복청장 취임 - 가신문', 14)], TODAY), TODAY);
  assert.equal(d.terms.find(t => t.officeId === 'naacc-chief' && !t.endsOn).appointmentAnnouncedOn, '2026-12-14');
});
const greeting = name => `${filler} 행정중심복합도시건설청 청장 인사말 안녕하십니까 행정중심복합도시건설청장 ${name}입니다. 방문을 환영합니다 ${filler}`;
const filler = '누리집 안내 자료와 연혁을 소개합니다';
test('현직자 이름이 적힌 자리를 기억했다가 같은 자리의 새 이름을 읽는다', () => {
  const spots = learnSpots(greeting('김형렬'), '김형렬');
  assert.equal(spots.length, 1);
  assert.equal(nameAtSpots(greeting('강 주 엽'), spots), '강주엽');
  assert.equal(nameAtSpots(greeting('남궁민수'), spots), '남궁민수');
  // 이름이 아니거나, 자리가 없어졌거나, 자리마다 다른 이름이면 읽지 않는다.
  for (const text of [greeting('홈페이지'), greeting('점검중'), '전혀 다른 페이지로 개편되었습니다', greeting('')]) assert.equal(nameAtSpots(text, spots), null, text);
  const twice = name => `${greeting(name[0])} 청장 약력과 경력 사항 ${name[1]} 학력과 주요 경력 안내`;
  assert.equal(nameAtSpots(twice(['강주엽', '홍길동']), learnSpots(twice(['김형렬', '김형렬']), '김형렬')), null);
});
test('보도가 없으면 다른 날 두 번 같은 이름을 읽었을 때만 반영한다', () => {
  const seen = {};
  const target = office();
  rememberPage(seen, URL1, target.previous, greeting('김형렬'));
  const read = [{ url: URL1, text: greeting('강주엽') }];
  const none = pageSuccessor(target, read, [], TODAY);
  const first = twoDays(target, read, none, seen, TODAY);
  assert.match(first.reason, /다른 날 한 번 더/);
  assert.match(twoDays(target, read, none, seen, TODAY).reason, /다른 날 한 번 더/);
  const second = twoDays(target, read, none, seen, '2026-12-25');
  assert.equal(second.name, '강주엽');
  const c = catalog();
  applyPageSuccessor(c, second, '2026-12-25');
  const term = c.terms.find(t => t.officeId === 'naacc-chief' && !t.endsOn);
  assert.equal(term.appointmentAnnouncedOn, undefined);
  assert.match(c.sources.find(s => s.id === term.sourceIds[0]).title, /강주엽 · 기관 공식 페이지/);
});
test('그사이 이름이 달라지거나 되돌아오면 처음부터 다시 센다', () => {
  const seen = {}, target = office();
  rememberPage(seen, URL1, target.previous, greeting('김형렬'));
  const day = (name, today) => { const read = [{ url: URL1, text: greeting(name) }]; return twoDays(target, read, pageSuccessor(target, read, [], today), seen, today); };
  day('강주엽', '2026-12-24');
  assert.ok(day('홍길동', '2026-12-25').reason);
  assert.equal(day('홍길동', '2026-12-26').name, '홍길동');
  rememberPage(seen, URL1, target.previous, greeting('김형렬'));
  assert.equal(seen[URL1].next, undefined);
});
test('직무대행이거나 예전에 맡았던 사람이거나 보도가 전임자를 현직이라 하면 이틀이 지나도 반영하지 않는다', () => {
  const run = (text, news = []) => {
    const seen = {}, target = office(), read = [{ url: URL1, text }];
    rememberPage(seen, URL1, target.previous, text.replace(/강주엽|이상래/, '김형렬'));
    let last;
    for (const today of ['2026-12-24', '2026-12-25', '2026-12-26']) last = twoDays(target, read, pageSuccessor(target, read, news, today), seen, today, news);
    return last.reason;
  };
  assert.match(run(`${greeting('강주엽')} 직무대행 체제`), /대행/);
  assert.ok(run(greeting('이상래')));
  assert.match(run(greeting('강주엽'), both('김형렬 행복청장, 준공식 참석', 25)), /현직으로/);
  // 페이지가 바뀌기 전의 보도는 막지 않는다.
  assert.equal(run(greeting('강주엽'), both('김형렬 행복청장, 준공식 참석', 22)), undefined);
});
test('기억 파일은 등록된 공식 페이지만 담고, 반영 작업이 함께 저장한다', () => {
  const seen = JSON.parse(readFileSync(new URL('../data/official-page-names.json', import.meta.url)));
  const urls = new Set(JSON.parse(readFileSync(new URL('../data/official-pages.json', import.meta.url))).map(p => p.url));
  assert.ok(Object.keys(seen).length > 100);
  for (const url of Object.keys(seen)) assert.ok(urls.has(url), url);
  assert.match(readFileSync(new URL('./publish-rosters.sh', import.meta.url), 'utf8'), /data=\([^)]*official-page-names\.json/);
});
test('공식 페이지 작업은 반영을 함께 돌리고 main에 쓸 권한이 있다', () => {
  const workflow = readFileSync(new URL('../.github/workflows/official-pages.yml', import.meta.url), 'utf8');
  const compare = workflow.slice(workflow.indexOf('  compare:'), workflow.indexOf('  north-korea:'));
  assert.match(compare, /contents: write/);
  assert.match(compare, /publish-rosters\.sh pages "\$RUNNER_TEMP\/official-pages"/);
});
