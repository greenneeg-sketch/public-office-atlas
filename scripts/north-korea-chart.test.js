import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { chartSeat, chartSeats, compareChart, latestAssemblySession, parseChart, renderReport } from './north-korea-chart.js';

const face = ([name, no]) => `<div><img src="x.png" ${no ? `onclick="go_detail('${no}');"` : ''} alt="${name}"><p class="name">${name}</p></div>`;
const seat = (role, ...people) => `<div class="unit"><p class="head long">${role}</p>${people.map(face).join('')}</div>`;
const mass = text => `<div class="boxes"><p>${text}</p></div>`;
const party = `<h3>조선노동당</h3><p class="name">총비서(김정은)</p><h3>당 대 회 *</h3><p class="name">(당대표자회**)</p><h3>정치국</h3>${seat('위원', ['가 나', '1'], ['다라마', '2'])}
  <h3>도 <span>(직할시·특별시)</span> 당위원회</h3>${seat('개성시', ['박성철', '49927'])}${seat('자강도', ['박성철', '12641'])}`;
const state = `<p class="txt01">※최고인민회의 제15기 제1차 회의(’26.3.22.~23.) 결과 반영 등<br>※최고인민회의 상임위원회 제15기 제2차 전원회의(’26.11.5.) 결과</p>
  <ul><li><span class="top">국<br>방<br>성</span><img onclick="go_detail('7');"><span class="name">국방인</span></li></ul>
  <h3>최고인민회의</h3>${seat('부의장', ['김형식', '3'], ['-', ''])}
  <h3>내 각</h3>${seat('부총리 겸<br>농업위원회', ['리철만', '4'])}${seat('부총리', ['리두일', '5'])}${seat('육해운성', ['박영조', '6'])}<!-- ${seat('옛 성', ['옛사람', '9'])} -->`;
const outer = mass('세계인민들과의<br>연대성조선위원회<br><strong>위원장 서호원</strong>') + mass('조선여성협회') + mass('조선종교인협의회<br><strong>회장 강지영</strong>');
const pages = { party, state, outer };

const office = (id, title) => ({ id, title });
const fixture = holders => ({
  offices: holders.map(([id, title]) => office(id, title)).filter((o, i, all) => all.findIndex(x => x.id === o.id) === i),
  sources: holders.filter(h => h[3]).map(h => ({ id: `s${h[3]}`, url: `https://nkinfo.unikorea.go.kr/nkp/prsn/view.do?prsnMngNo=${h[3]}` })),
  people: holders.map(([, , name, no], i) => ({ id: `p${i}`, name, ...(no ? { photo: { sourceId: `s${no}` } } : {}) })),
  terms: holders.map(([id, , , , extra], i) => ({ officeId: id, personId: `p${i}`, endsOn: null, ...extra }))
});
const same = [
  ['nk-party-general-secretary', '총비서', '김정은'],
  ['nk-party-politburo-member', '정치국 위원', '다라마', '2'], ['nk-party-politburo-member', '정치국 위원', '가나', '1'],
  ['nk-province-party-3', '개성시 당위원회 책임비서', '박성철', '49927'], ['nk-province-party-11', '자강도 당위원회 책임비서', '박성철', '12641'],
  ['nk-defense-minister', '국방상', '국방인'], ['nk-spa-vice-chair', '부의장', '김형식'],
  ['nk-cabinet-vice-premier', '부총리', '리철만'], ['nk-cabinet-vice-premier', '부총리', '리두일'], ['nk-cabinet-ministry-9', '육해운상', '박영조'],
  ['nk-mass-7', '세계인민들과의 연대성조선위원회 위원장', '서호원'], ['nk-mass-21', '조선종교인협의회 회장', '강지영']
];
const compare = (holders, chart = pages) => compareChart(parseChart(chart, 1), fixture(holders));
const brief = findings => findings.map(f => [f.type, f.title, f.official.map(p => p.name), f.catalog.map(p => p.name)]);

test('기구도에서 자리마다 이름과 인물 번호를 읽고 공석과 주석은 뺀다', () => {
  const seats = parseChart(pages, 1);
  assert.deepEqual(seats.get('정치국/위원').people, [{ name: '가나', no: '1' }, { name: '다라마', no: '2' }]);
  assert.deepEqual(seats.get('국방성/').people, [{ name: '국방인', no: '7' }]);
  assert.deepEqual(seats.get('최고인민회의/부의장').people, [{ name: '김형식', no: '3' }]);
  assert.deepEqual(seats.get('외곽기구/세계인민들과의연대성조선위원회위원장').people, [{ name: '서호원', no: null }]);
  assert.ok(![...seats.keys()].some(key => key.includes('옛성') || key.includes('여성협회') || key.includes('당대회')));
});

test('공석이라고 적힌 자리는 사람 없는 자리로 남기고 차이로 알리지 않는다', () => {
  const vacant = { ...pages, state: state.replace(seat('육해운성', ['박영조', '6']), seat('육해운성', ['-', ''])) };
  const seats = parseChart(vacant, 1);
  assert.deepEqual(seats.get('내각/육해운성').people, []);
  const data = fixture(same);
  assert.deepEqual(chartSeats(seats, data).find(s => s.key === '내각/육해운성'), { officeId: 'nk-cabinet-ministry-9', key: '내각/육해운성', page: 'state', people: [] });
  data.terms = data.terms.filter(t => t.officeId !== 'nk-cabinet-ministry-9');
  assert.deepEqual(compareChart(seats, data), []);
});

test('일부만 읽힌 기구도는 변동으로 보지 않고 실패한다', () => {
  assert.throws(() => parseChart(pages), /명만 읽/);
  assert.throws(() => parseChart({ ...pages, outer: '<html>점검 중</html>' }, 1), /외곽기구/);
});

test('같은 명단이면 순서나 띄어쓰기가 달라도 차이가 없다', () => assert.deepEqual(compare(same), []));

test('교체, 새 자리, 사라진 자리를 알린다', () => {
  const holders = same.map(h => h[0] === 'nk-cabinet-ministry-9' ? [h[0], h[1], '조정룡'] : h)
    .filter(h => h[0] !== 'nk-mass-21').concat([['nk-cabinet-ministry-4', '금속공업상', '김광남']]);
  assert.deepEqual(brief(compare(holders)).sort(), [
    ['changed', '육해운상', ['박영조'], ['조정룡']],
    ['missing', '외곽기구 조선종교인협의회 회장', ['강지영'], []],
    ['unlisted', '금속공업상', [], ['김광남']]
  ]);
});

test('이름이 같아도 인물 번호가 다르면 동명이인으로 알린다', () => {
  const holders = same.map(h => h[0] === 'nk-province-party-11' ? [h[0], h[1], h[2], '49927'] : h);
  assert.deepEqual(brief(compare(holders)), [['identity', '자강도 당위원회 책임비서', ['박성철'], ['박성철']]]);
  const member = same.map(h => h[2] === '다라마' ? [h[0], h[1], h[2], '8'] : h);
  assert.deepEqual(brief(compare(member)), [['identity', '정치국 위원', ['다라마'], ['다라마']]]);
});

test('사진이 없어도 한 사람에게 묶인 두 자리의 인물 번호가 다르면 알린다', () => {
  const data = fixture(same.map(h => h[2] === '박성철' ? h.slice(0, 3) : h));
  const [first, second] = data.terms.filter(t => t.officeId.startsWith('nk-province-party-'));
  assert.deepEqual(compareChart(parseChart(pages, 1), data), []);
  second.personId = first.personId;
  assert.deepEqual(brief(compareChart(parseChart(pages, 1), data)), [['identity', '자강도 당위원회 책임비서', ['박성철'], ['박성철']]]);
});

test('내정 뒤에 최고인민회의가 열린 것이 기구도에 적히면 확정 여부를 묻는다', () => {
  const nominee = same.map(h => h[2] === '박영조' ? [h[0], h[1], h[2], '6', { appointmentAnnouncedOn: '2026-12-22', label: '전원회의에서 내정' }] : h);
  assert.equal(latestAssemblySession(state), '2026-03-22');
  assert.deepEqual(compare(nominee), []);
  const later = { ...pages, state: state.replace('<p class="txt01">', '<p class="txt01">※최고인민회의 제15기 제3차 회의(’26.12.28.~29.) 결과 반영<br>') };
  assert.deepEqual(brief(compare(nominee, later)), [['confirm', '육해운상', ['박영조'], ['박영조']]]);
});

test('차이가 없으면 이슈를 만들지 않고, 같은 차이는 같은 표식을 쓴다', () => {
  assert.equal(renderReport([], 250).issue, null);
  const [a, b] = ['가', '나'].map(title => ({ type: 'changed', title, official: [{ name: '김', no: '1' }], catalog: [] }));
  assert.equal(renderReport([a, b], 250).fingerprint, renderReport([b, a], 250).fingerprint);
  assert.match(renderReport([a], 250).issue, /<!-- north-korea-chart:[0-9a-f]{16} -->/);
});

test('등록된 북한 현직 자리는 모두 기구도의 자리와 이어진다', () => {
  const catalog = JSON.parse(readFileSync(new URL('../data/catalog.json', import.meta.url)));
  const held = catalog.offices.filter(o => o.id.startsWith('nk-') && catalog.terms.some(t => t.officeId === o.id && !t.endsOn));
  const seats = held.map(chartSeat);
  assert.ok(seats.every(Boolean), held.filter(o => !chartSeat(o)).map(o => o.title).join());
  assert.equal(new Set(seats).size, seats.length);
});
