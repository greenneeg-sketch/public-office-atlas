import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { assemblyOn, partyChangesForMember } from '../src/assembly-members.js';
import { isDate } from '../src/catalog.js';
import { createEditingRecord, editingMemo } from '../src/editing-record.js';
import { createPeopleApi } from '../src/people-api.js';

const root = new URL('../', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const roster = read('data/assembly-members.json');
const api = createPeopleApi(read('data/catalog.json'), roster, root);

test('reviewed changes connect sourced, non-overlapping membership periods', () => {
  const records = roster.history.memberships;
  for (const after of records.filter(record => record.partyChange)) {
    const previous = records.filter(record => record.memberId === after.memberId && record.endsBefore === after.startsOn);
    assert.equal(previous.length, 1, after.memberId);
    assert.notEqual(previous[0].party, after.party);
    assert.ok(isDate(after.startsOn) && previous[0].startsOn < after.startsOn);
    assert.ok(after.partyChange.sourceIds.length);
    for (const sourceId of [...previous[0].sourceIds, ...after.sourceIds, ...after.partyChange.sourceIds]) {
      assert.equal(new URL(roster.history.sources[sourceId].url).protocol, 'https:');
    }
    const next = assemblyOn(roster, after.startsOn, false).members.filter(member => member.id === after.memberId);
    assert.deepEqual(next.map(member => member.party), [after.party]);
  }
});

test('김종민 search uses the party on the selected day and keeps photo and source provenance', () => {
  const search = date => api.search({ id: 'm058', date });
  const before = search('2024-08-31');
  const after = search('2024-09-01');
  const archived = search('2026-11-14');
  const latest = search();
  assert.equal(before.meta.assemblyCoverage, 'archived');
  assert.equal(before.data[0].membership.party, '새로운미래');
  assert.equal(before.data[0].membership.term.endsBefore, '2024-09-01');
  assert.equal(after.data[0].membership.party, '무소속');
  assert.equal(after.data[0].membership.term.startsOn, '2024-09-01');
  assert.equal(archived.meta.assemblyCoverage, 'archived');
  assert.equal(latest.meta.assemblyCoverage, 'current');
  assert.equal(search('2024-05-29').data.length, 0);
  const [change] = partyChangesForMember(roster, 'm058');
  assert.deepEqual([change.from, change.to, change.effectiveOn], ['새로운미래', '무소속', '2024-09-01']);
  for (const { data: [person] } of [before, after, archived, latest]) {
    assert.equal(person.membership.district, '세종특별자치시갑');
    assert.ok(person.membership.sources.some(source => source.url === change.sources[0].url));
    assert.match(person.photo.originalUrl, /^https:\/\/www\.assembly\.go\.kr\//);
    assert.equal(person.photo.capturedOn, null);
  }
  const memo = editingMemo(createEditingRecord(api, { id: 'm058', date: '2024-08-31' }));
  assert.match(memo, /의원 정보 \(2024-08-31\) 새로운미래/);
  assert.ok(memo.includes(change.sources[0].url));
});

test('reviewed vacancies connect the terms on either side without overlapping a member', () => {
  for (const { district, startsOn, endsBefore, lastVerifiedOn, sourceIds } of roster.history.vacancies) {
    const through = endsBefore ?? lastVerifiedOn;
    assert.ok(isDate(startsOn) && isDate(through) && startsOn <= through);
    assert.ok(sourceIds.length);
    for (const id of sourceIds) assert.equal(new URL(roster.history.sources[id].url).protocol, 'https:');
    const terms = roster.history.memberships.filter(record => record.district === district);
    assert.equal(terms.filter(record => record.endsBefore === startsOn).length, 1);
    if (endsBefore) assert.equal(terms.filter(record => record.startsOn === endsBefore).length, 1);
    const day = new Date(startsOn + 'T00:00:00Z');
    for (; day.toISOString().slice(0, 10) <= through
      && (!endsBefore || day.toISOString().slice(0, 10) < endsBefore); day.setUTCDate(day.getUTCDate() + 1)) {
      const result = assemblyOn(roster, day.toISOString().slice(0, 10), false);
      assert.equal(result.members.filter(member => member.district === district).length, 0);
      assert.equal(result.vacancies.filter(record => record.district === district).length, 1);
    }
  }
});

test('안산갑 lookup returns predecessor, vacancy, and successor at the date boundaries', () => {
  const search = date => api.search({ q: '안산갑', date });
  const select = result => [result.data.map(person => person.name), result.meta.assemblyVacancies.length];
  assert.deepEqual(select(search('2024-05-29')), [[], 0]);
  assert.deepEqual(select(search('2026-03-11')), [['양문석'], 0]);
  assert.deepEqual(select(search('2026-03-12')), [[], 1]);
  assert.deepEqual(select(search('2026-06-03')), [[], 1]);
  assert.deepEqual(select(search('2026-06-04')), [['김남국'], 0]);
  assert.deepEqual(select(search()), [['김남국'], 0]);
  assert.deepEqual(select(api.search({ q: '김종민', date: '2026-03-12' })), [['김종민'], 0]);

  const [predecessor] = search('2026-03-11').data;
  assert.match(predecessor.photo.originalUrl, /^https:\/\/www\.assembly\.go\.kr\//);
  assert.ok(predecessor.profileUrl);
  const memo = editingMemo(createEditingRecord(api, { id: predecessor.id, date: '2026-03-11' }));
  assert.match(memo, /2026-03-12 전까지/);
  assert.match(memo, /2026-03-12 의원직 상실/);
  assert.ok(memo.includes(roster.history.sources.yangCourt.url));
  assert.equal(createEditingRecord(api, { id: predecessor.id, date: '2026-03-12' }), null);
  const next = editingMemo(createEditingRecord(api, { id: 'm022', date: '2026-06-04' }));
  assert.match(next, /2026-06-04 재임 시작/);
  assert.ok(next.includes(roster.history.sources.nec.url));
});

test('계양을 and 아산을 show the two separate June 4 vacancies and their successors', () => {
  for (const [q, previous, next] of [['계양을', '이재명', '김남준'], ['아산을', '강훈식', '전은수']]) {
    const before = api.search({ q, date: '2025-06-03' });
    assert.deepEqual(before.data.map(person => person.name), [previous]);
    const [person] = before.data;
    assert.ok(person.photo.capturedOn);
    assert.equal(person.membership.term.endsBefore, '2025-06-04');
    for (const date of ['2025-06-04', '2026-06-03']) {
      const { data, meta } = api.search({ q, date });
      assert.equal(data.length, 0);
      assert.equal(meta.assemblyVacancies.length, 1);
      assert.equal(meta.assemblyVacancies[0].startsOn, '2025-06-04');
      assert.equal(meta.assemblyVacancies[0].endsBefore, '2026-06-04');
    }
    for (const date of ['2026-06-04', '']) {
      const after = api.search({ q, date });
      assert.deepEqual(after.data.map(person => person.name), [next]);
      assert.equal(after.meta.assemblyVacancies.length, 0);
      assert.ok(after.data[0].membership.sources.some(source => source.url === roster.history.sources.june2026ElectionReport.url));
    }
  }
});

test('the presidency and the previous Assembly seat share one identity at the handover', () => {
  const id = 'lee-jae-myung';
  const before = api.search({ id, date: '2025-06-03' });
  const after = api.search({ id, date: '2025-06-04' });
  assert.equal(before.data.length, 1);
  assert.equal(after.data.length, 1);
  assert.equal(before.data[0].membership.district, '인천 계양구을');
  assert.equal(before.data[0].photo.capturedOn, '2024-02-01');
  assert.equal(after.data[0].membership, null);
  assert.ok(after.data[0].roles.some(role => role.id === 'president'));
});

test('법사위원장 lookup follows the Assembly decision dates and exports the selected term', () => {
  for (const [date, name] of [['2024-06-10', '정청래'], ['2025-06-26', '정청래'],
    ['2025-06-27', '이춘석'], ['2025-08-05', '이춘석'], ['2025-08-20', '이춘석'],
    ['2025-08-21', '추미애'], ['2026-03-23', '추미애'], ['2026-03-30', '추미애'],
    ['2026-03-31', '서영교'], ['2026-06-30', '서영교']]) {
    const result = api.search({ q: '법사위원장', date });
    assert.deepEqual(result.data.map(person => person.name), [name]);
    const record = createEditingRecord(api, { id: result.data[0].id, date, officeId: 'legislation-judiciary-chair' });
    assert.ok(record.reference.sources.length);
    assert.ok(record.photo?.imageUrl, date);
    assert.ok(editingMemo(record).includes(name));
    if (name === '정청래') {
      assert.match(editingMemo(record), /2025-06-27 본회의 사임 처리/);
    }
    if (name === '추미애') {
      assert.equal(record.photo.capturedOn, '2026-07-27');
      assert.match(editingMemo(record), /2026-03-31 본회의 사임 처리/);
    }
  }
  assert.equal(api.search({ q: '법사위원장', date: '2024-06-09' }).data.length, 0);
  assert.equal(api.search({ q: '법사위원장', date: '2026-06-01' }).data.length, 0);
});

test('운영위원장 lookup follows election and resignation decision dates and exports the selected term', () => {
  for (const [date, name] of [['2024-06-10', '박찬대'], ['2025-06-26', '박찬대'],
    ['2025-06-27', '김병기'], ['2026-01-08', '김병기'],
    ['2026-01-15', '한병도'], ['2026-05-29', '한병도'], ['2026-06-30', '한병도']]) {
    const result = api.search({ q: '운영위원장', date });
    assert.deepEqual(result.data.map(person => person.name), [name], date);
    const record = createEditingRecord(api, { id: result.data[0].id, date, officeId: 'house-steering-chair' });
    assert.ok(record.reference.sources.length, date);
    assert.ok(record.photo?.imageUrl, date);
    assert.ok(editingMemo(record).includes(name), date);
    if (name === '박찬대') {
      assert.equal(record.photo.capturedOn, '2024-10-04');
      assert.match(editingMemo(record), /2025-06-27 본회의 사임 처리/);
    }
    if (name === '김병기') {
      assert.match(editingMemo(record), /2026-01-09 의장 허가/);
    }
  }
  for (const date of ['2024-06-09', '2026-01-09', '2026-01-14', '2026-06-01']) {
    assert.equal(api.search({ q: '운영위원장', date }).data.length, 0, date);
  }
});

test('전반기 상임·특별위원장 lookup follows election, resignation, and expiry dates', () => {
  const cases = [
    ['정무위원장', 'national-policy-chair', '2024-06-27', '윤한홍'],
    ['정무위원장', 'national-policy-chair', '2026-05-29', '윤한홍'],
    ['재경위원장', 'finance-planning-chair', '2025-07-09', '송언석'],
    ['재경위원장', 'finance-planning-chair', '2025-07-10', '임이자'],
    ['교육위원장', 'education-chair', '2024-06-10', '김영호'],
    ['과방위원장', 'science-ict-chair', '2026-05-29', '최민희'],
    ['외통위원장', 'foreign-affairs-chair', '2024-06-27', '김석기'],
    ['국방위원장', 'defense-chair', '2024-06-27', '성일종'],
    ['행안위원장', 'public-administration-chair', '2026-03-30', '신정훈'],
    ['행안위원장', 'public-administration-chair', '2026-03-31', '권칠승'],
    ['문체위원장', 'culture-tourism-chair', '2025-06-26', '전재수'],
    ['문체위원장', 'culture-tourism-chair', '2025-06-27', '김교흥'],
    ['농해수위원장', 'agriculture-oceans-chair', '2024-06-10', '어기구'],
    ['산자위원장', 'trade-smes-chair', '2026-05-29', '이철규'],
    ['복지위원장', 'health-welfare-chair', '2026-03-30', '박주민'],
    ['복지위원장', 'health-welfare-chair', '2026-03-31', '소병훈'],
    ['기후에너지환경노동위원장', 'climate-labor-chair', '2026-04-05', '안호영'],
    ['기후에너지환경노동위원장', 'climate-labor-chair', '2026-04-06', '김정호'],
    ['국토위원장', 'land-transport-chair', '2024-06-10', '맹성규'],
    ['정보위원장', 'intelligence-chair', '2024-06-27', '신성범'],
    ['성평등가족위원장', 'gender-family-chair', '2024-06-27', '이인선'],
    ['예결위원장', 'budget-accounts-chair', '2025-05-29', '박정'],
    ['예결위원장', 'budget-accounts-chair', '2025-06-27', '한병도'],
    ['예결위원장', 'budget-accounts-chair', '2026-01-04', '한병도'],
    ['예결위원장', 'budget-accounts-chair', '2026-03-12', '진성준'],
    ['예결위원장', 'budget-accounts-chair', '2026-05-29', '진성준']
  ];
  for (const [q, officeId, date, name] of cases) {
    const result = api.search({ q, date });
    assert.deepEqual(result.data.map(person => person.name), [name], `${q} ${date}`);
    const record = createEditingRecord(api, { id: result.data[0].id, date, officeId });
    assert.ok(record.reference.sources.length, `${q} ${date}`);
    assert.ok(record.photo?.imageUrl, `${q} ${date}`);
    assert.ok(editingMemo(record).includes(name), `${q} ${date}`);
    if (name === '한병도' && date === '2026-01-04') {
      assert.match(editingMemo(record), /공식 사임 처리일 미확인/);
    }
  }
  for (const [q, date] of [['정무위원장', '2024-06-26'], ['교육위원장', '2026-06-01'],
    ['예결위원장', '2025-06-01'], ['예결위원장', '2026-01-05'], ['예결위원장', '2026-03-11']]) {
    assert.equal(api.search({ q, date }).data.length, 0, `${q} ${date}`);
  }
});

test('June 2026 by-election districts connect predecessors, vacancies, and successors', () => {
  const cases = [
    ['서귀포', '위성곤', '2026-04-30', '김성범'],
    ['군산시김제시부안군갑', '신영대', '2026-01-08', '김의겸'],
    ['울산 남구갑', '김상욱', '2026-04-30', '김태규'],
    ['군산시김제시부안군을', '이원택', '2026-04-30', '박지원'],
    ['연수갑', '박찬대', '2026-04-30', '송영길'],
    ['평택을', '이병진', '2026-01-08', '유의동'],
    ['공주', '박수현', '2026-04-30', '윤용근'],
    ['하남갑', '추미애', '2026-04-30', '이광재'],
    ['달성군', '추경호', '2026-04-30', '이진숙'],
    ['광산을', '민형배', '2026-04-30', '임문영'],
    ['부산 북구갑', '전재수', '2026-04-30', '한동훈']
  ];
  const dayBefore = date => new Date(Date.parse(date + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);
  for (const [q, previous, vacancyStart, next] of cases) {
    const before = api.search({ q, date: dayBefore(vacancyStart) });
    assert.deepEqual(before.data.map(person => person.name), [previous], `${q} before`);
    assert.equal(before.meta.assemblyVacancies.length, 0, `${q} before vacancy`);
    for (const date of [vacancyStart, '2026-06-03']) {
      const during = api.search({ q, date });
      assert.equal(during.data.length, 0, `${q} ${date}`);
      assert.equal(during.meta.assemblyVacancies.length, 1, `${q} ${date} vacancy`);
      assert.equal(during.meta.assemblyVacancies[0].startsOn, vacancyStart);
      assert.equal(during.meta.assemblyVacancies[0].endsBefore, '2026-06-04');
    }
    const after = api.search({ q, date: '2026-06-04' });
    assert.deepEqual(after.data.map(person => person.name), [next], `${q} after`);
  }
  // 김상욱 party changes: 국민의힘 → 무소속 (2025-05-08) → 더불어민주당 (2025-05-18)
  for (const [date, party] of [['2025-05-07', '국민의힘'], ['2025-05-08', '무소속'],
    ['2025-05-17', '무소속'], ['2025-05-18', '더불어민주당'], ['2026-04-29', '더불어민주당']]) {
    const [person] = api.search({ q: '김상욱', date }).data;
    assert.equal(person.membership.party, party, `김상욱 ${date}`);
    assert.ok(person.photo?.imageUrl, `김상욱 photo ${date}`);
  }
  // 강릉 vacancy is still open at the latest verified date
  const gangneung = api.search({ q: '강릉', date: '2026-12-12' });
  assert.ok(gangneung.data.some(person => person.name === '김중남')); // 강릉시장 (기초단체장 추가 후)
  assert.equal(gangneung.meta.assemblyVacancies.length, 1);
  assert.equal(gangneung.meta.assemblyVacancies[0].startsOn, '2026-07-16');
  assert.equal(gangneung.meta.assemblyVacancies[0].endsBefore, null);
  assert.equal(gangneung.meta.assemblyVacancies[0].lastVerifiedOn, '2026-12-12');
  assert.deepEqual(api.search({ q: '강릉', date: '2026-07-15' }).data.map(person => person.name).sort(), ['권성동', '김중남'].sort()); // 국회의원 + 강릉시장
});

test('party-change lookup follows departure, expulsion, and return dates', () => {
  const cases = [
    ['우원식', '2024-06-05', '더불어민주당'], ['우원식', '2024-06-06', '무소속'],
    ['우원식', '2026-05-29', '무소속'], ['우원식', '2026-05-30', '더불어민주당'],
    ['손솔', '2025-06-12', '더불어민주당'], ['손솔', '2025-06-13', '무소속'],
    ['손솔', '2025-06-15', '무소속'], ['손솔', '2025-06-16', '진보당'],
    ['최혁진', '2025-06-12', '더불어민주당'], ['최혁진', '2025-06-13', '무소속'],
    ['이춘석', '2025-08-04', '더불어민주당'], ['이춘석', '2025-08-05', '무소속'],
    ['강선우', '2025-12-31', '더불어민주당'], ['강선우', '2026-01-01', '무소속'],
    ['김병기', '2026-01-18', '더불어민주당'], ['김병기', '2026-01-19', '무소속'],
    ['장경태', '2026-03-19', '더불어민주당'], ['장경태', '2026-03-20', '무소속']
  ];
  for (const [name, date, party] of cases) {
    const [person] = api.search({ q: name, date }).data;
    assert.equal(person?.name, name, `${name} ${date}`);
    assert.equal(person.membership.party, party, `${name} ${date}`);
    assert.ok(person.photo?.imageUrl, `${name} photo ${date}`);
  }
});

test('people API reports its version for agent integrations', () => {
  const { meta } = api.search({ q: '국회의장', date: '2026-06-05' });
  assert.equal(meta.apiVersion, 'v1');
  assert.equal(meta.assemblyCoverage, 'archived');
});

test('G20 leaders resolve on the latest date with photos', () => {
  const cases = [
    ['영국 총리', '앤디 번햄'], ['독일 연방총리', '프리드리히 메르츠'],
    ['인도 총리', '나렌드라 모디'], ['유럽집행위원장', '우르줄라 폰데어라이엔'],
    ['아프리카연합 집행위원장', '마흐무드 알리 유수프'], ['브라질 대통령', '루이스 이나시우 룰라 다 시우바']
  ];
  for (const [q, name] of cases) {
    const { data } = api.search({ q });
    assert.equal(data[0]?.name, name, q);
    assert.ok(data[0].photo?.imageUrl, q + ' photo');
  }
  assert.equal(api.search({ q: '영국 총리', date: '2026-07-19' }).data.length, 0);
  assert.equal(api.search({ q: '영국 총리', date: '2026-07-20' }).data[0].name, '앤디 번햄');
});

test('people API loads from local files without a server', async () => {
  const { loadPeopleApi } = await import('../src/people-api.js');
  const atlas = await loadPeopleApi();
  const { data, meta } = atlas.search({ q: '영국 총리' });
  assert.equal(data[0].name, '앤디 번햄');
  assert.equal(meta.apiVersion, 'v1');
});

test('full Assembly roster reconstructs back to 2024-05-30', async () => {
  const { loadPeopleApi } = await import('../src/people-api.js');
  const atlas = await loadPeopleApi();
  const counts = [['2024-05-30', 300], ['2024-12-12', 299], ['2025-06-04', 296],
    ['2025-06-09', 298], ['2026-04-30', 286], ['2026-06-04', 300], ['2026-11-13', 299]];
  for (const [date, total] of counts) {
    const { meta } = atlas.search({ q: '국회의원', date, limit: 1 });
    assert.equal(meta.assemblyCoverage, 'archived', date);
    assert.equal(meta.total, total, date);
  }
  assert.equal(atlas.search({ id: 'cho-kuk', date: '2024-12-11' }).data[0].name, '조국');
  assert.equal(atlas.search({ id: 'cho-kuk', date: '2024-12-12' }).data.length, 0);
  assert.equal(atlas.search({ q: '백선희', date: '2024-12-13' }).data[0].name, '백선희');
  assert.equal(atlas.search({ q: '김종민', date: '2024-08-31' }).data[0].membership.party, '새로운미래');
});

test('US cabinet lookup starts on the recorded swearing-in date', () => {
  const latest = api.search({ q: '장관', limit: 100 }).data;
  const cabinet = latest.flatMap(person => person.roles
    .filter(role => role.id?.startsWith('us-cabinet-'))
    .map(role => ({ role, photo: person.photo })));
  assert.equal(new Set(cabinet.map(({ role }) => role.id)).size, 15);
  assert.ok(cabinet.every(({ role, photo }) => role.date === '2026-12-13'
    && role.sources.length > 0 && photo?.originalUrl));
  assert.equal(api.search({ q: '미국 국무부 장관', date: '2025-01-20' }).meta.total, 0);
  assert.equal(api.search({ q: '미국 국무부 장관', date: '2025-01-21' }).meta.total, 1);
  const record = createEditingRecord(api, { id: 'marco-rubio', officeId: 'us-cabinet-state' });
  assert.equal(record.reference.term.startsOn, '2025-01-21');
  assert.equal(record.reference.term.firstVerifiedOn, undefined);
});

test('North Korean coal and education ministers named 리영철 are two people with their own photos', () => {
  const catalog = read('data/catalog.json');
  const holder = officeId => catalog.people.find(person => person.id === catalog.terms.find(term => term.officeId === officeId && !term.endsOn).personId);
  const coal = holder('nk-cabinet-ministry-7'), education = holder('nk-cabinet-ministry-32');
  assert.equal(coal.name, '리영철');
  assert.equal(education.name, '리영철');
  assert.notEqual(coal.id, education.id);
  assert.match(coal.photo.url, /000000049979\./);
  assert.match(education.photo.url, /000000049987\./);
});

test('North Korean officials who only share a name stay separate people', () => {
  const catalog = read('data/catalog.json');
  const holder = (officeId, name) => catalog.people.find(person => person.name === name
    && catalog.terms.some(term => term.officeId === officeId && term.personId === person.id && !term.endsOn));
  for (const [name, first, firstNo, second, secondNo] of [
    ['박성철', 'nk-province-party-3', '49927', 'nk-province-party-11', '12641'],
    ['강명철', 'nk-spa-standing-member', '43498', 'nk-party-inspection-member', '49929']
  ]) {
    const a = holder(first, name), b = holder(second, name);
    assert.notEqual(a.id, b.id, name);
    assert.ok(a.photo.url.includes(firstNo) && b.photo.url.includes(secondNo), name);
  }
});
