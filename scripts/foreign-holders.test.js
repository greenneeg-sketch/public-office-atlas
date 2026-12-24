import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { decide, incumbentOf, renderForeignReport, termRecord } from '../src/foreign-holders.js';
import { applyRoster } from '../src/roster-autoapply.js';

const box = value => `{{Infobox official post\n| post = Secretary\n| incumbent = ${value}\n| incumbentsince = January 1, 2026\n}}`;

test('직책 문서에서 현직자, 대행, 공석을 읽는다', () => {
  assert.deepEqual(incumbentOf(box('[[Scott Turner (politician)|Scott Turner]]')), { article: 'Scott Turner (politician)', acting: false });
  assert.deepEqual(incumbentOf(box('[[Jane Roe]]<br />{{small|Acting}}')), { article: 'Jane Roe', acting: true });
  assert.deepEqual(incumbentOf(box("'''Vacant'''")), { article: null, acting: false });
  assert.deepEqual(incumbentOf(box('<!-- [[Old Man]] -->[[New Man]]<ref>acting</ref>')), { article: 'New Man', acting: false });
  assert.equal(incumbentOf('{{Infobox official post\n| post = Secretary\n}}'), null);
  assert.equal(incumbentOf(box('')), null);
});

const claim = (position, start, end, rank = 'normal') => ({ rank, mainsnak: { datavalue: { value: { id: position } } },
  qualifiers: { ...(start ? { P580: [{ datavalue: { value: { time: `+${start}T00:00:00Z`, precision: start.endsWith('-00') ? 9 : 11 } } }] } : {}), ...(end ? { P582: [{}] } : {}) } });
test('위키데이터 인물 기록에서 재임 여부와 취임일을 읽는다', () => {
  const entity = { claims: { P39: [claim('Q1', '2017-01-20', true), claim('Q1', '2025-01-20'), claim('Q2', '2020-01-01')] } };
  assert.deepEqual(termRecord(entity, ['Q1']), { open: true, ended: false, startsOn: '2025-01-20' });
  assert.deepEqual(termRecord({ claims: { P39: [claim('Q1', '2017-01-20', true)] } }, ['Q1']), { open: false, ended: true, startsOn: null });
  assert.deepEqual(termRecord({ claims: { P39: [claim('Q1', '2025-00-00')] } }, ['Q1']), { open: true, ended: false, startsOn: null });
  assert.deepEqual(termRecord({ claims: { P39: [claim('Q1', '2025-01-20', false, 'deprecated')] } }, ['Q1']), { open: false, ended: false, startsOn: null });
  assert.deepEqual(termRecord({}, ['Q1']), { open: false, ended: false, startsOn: null });
});

const old = ['옛사람:Q10'];
const seen = extra => ({ officeId: 'us-x', person: { name: '새사람', no: 'Q20' }, acting: false,
  record: { open: true, ended: false, startsOn: '2027-01-03' }, previousRecord: { open: false, ended: true }, ...extra });
const step = (row, pending, today) => decide([row], { 'us-x': old }, pending, today);

test('같은 사람이 이틀 이어지고 위키데이터도 재임으로 적을 때만 바꾼다', () => {
  const first = step(seen(), {}, '2027-01-04');
  assert.deepEqual(first.seats[0].people, [{ name: '옛사람', no: 'Q10' }]);
  assert.deepEqual(first.pending, { 'us-x': { want: 'Q20', name: '새사람', since: '2027-01-04' } });
  assert.deepEqual(step(seen(), first.pending, '2027-01-04').seats[0].people[0].no, 'Q10');
  const second = step(seen(), first.pending, '2027-01-05');
  assert.deepEqual(second.seats[0].people, [{ name: '새사람', no: 'Q20' }]);
  assert.equal(second.seats[0].startsOn, '2027-01-03');
  assert.deepEqual(second.pending, {});
});

test('한 곳만 바뀌었거나 다음 날 되돌아오면 바꾸지 않는다', () => {
  const pending = { 'us-x': { want: 'Q20', name: '새사람', since: '2027-01-04' } };
  const single = step(seen({ record: { open: false, ended: false, startsOn: null } }), pending, '2027-01-05');
  assert.equal(single.seats[0].people[0].no, 'Q10');
  assert.equal(single.pending['us-x'].since, '2027-01-04');
  const reverted = step(seen({ person: { name: '옛사람', no: 'Q10' } }), pending, '2027-01-05');
  assert.deepEqual([reverted.seats[0].people[0].no, reverted.pending], ['Q10', {}]);
  const other = step(seen({ person: { name: '딴사람', no: 'Q30' } }), pending, '2027-01-05');
  assert.equal(other.pending['us-x'].since, '2027-01-05');
});

test('대행과 공석은 전임자의 임기가 끝났다고 적혀 있을 때 바꾼다', () => {
  const none = { open: false, ended: false, startsOn: null };
  const acting = seen({ acting: true, record: none });
  const pending = { 'us-x': { want: 'Q20 acting', name: '새사람', since: '2027-01-04' } };
  assert.equal(step(acting, pending, '2027-01-05').seats[0].label, '직무대행');
  assert.equal(step({ ...acting, previousRecord: { open: true, ended: false } }, pending, '2027-01-05').seats[0].people[0].no, 'Q10');
  const vacant = step(seen({ person: null, record: null }), { 'us-x': { want: 'vacant', since: '2027-01-04' } }, '2027-01-05');
  assert.deepEqual(vacant.seats[0].people, []);
});

test('읽지 못한 직책은 그대로 두고, 사흘 넘게 정해지지 않으면 이슈로 알린다', () => {
  const unread = decide([{ officeId: 'us-x', unread: true }], { 'us-x': old }, {}, '2027-01-04');
  assert.equal(unread.seats[0].people[0].no, 'Q10');
  assert.equal(unread.pending['us-x'].want, 'unread');
  const catalog = { offices: [{ id: 'us-x', title: '국무부 장관', organizationId: 'us' }], organizations: [{ id: 'us', name: '미국 국무부' }] };
  assert.equal(renderForeignReport({ 'us-x': old }, unread.pending, catalog, '2027-01-06').issue, null);
  assert.match(renderForeignReport({ 'us-x': old }, unread.pending, catalog, '2027-01-07').issue, /국무부 장관[\s\S]*<!-- foreign-holders:[0-9a-f]{16} -->/);
});

test('취임일을 알면 시작일로 적고 전임자를 그 전날 닫는다', () => {
  const catalog = { sources: [], offices: [{ id: 'us-x', title: '장관' }], people: [{ id: 'a', name: '옛사람', wikidataId: 'Q10' }],
    terms: [{ officeId: 'us-x', personId: 'a', startsOn: '2025-01-20', endsOn: null, sourceIds: [], verificationSourceIds: [] }] };
  const { seats } = step(seen(), { 'us-x': { want: 'Q20', name: '새사람', since: '2027-01-04' } }, '2027-01-05');
  const { added } = applyRoster(catalog, seats.map(s => ({ ...s, sourceId: 'w' })), { 'us-x': old }, { today: '2027-01-05' });
  assert.equal(catalog.terms[0].endsOn, '2027-01-02');
  assert.equal(catalog.terms[1].startsOn, '2027-01-03');
  assert.equal(catalog.terms[1].firstVerifiedOn, undefined);
  assert.deepEqual([added[0].id, added[0].wikidataId], ['wikidata-Q20', 'Q20']);
});

test('해외 직책은 모두 대조 목록에 있고 현직자마다 고유 번호가 있다', () => {
  const read = name => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url)));
  const catalog = read('catalog'), list = read('foreign-offices');
  const orgs = new Map(catalog.organizations.map(o => [o.id, o]));
  const foreign = catalog.offices.filter(o => !['KR', 'KP'].includes(o.country ?? orgs.get(o.organizationId)?.country ?? 'KR') && !o.id.startsWith('nk-'));
  assert.deepEqual(foreign.map(o => o.id).sort(), list.map(o => o.officeId).sort());
  for (const { officeId } of list) for (const term of catalog.terms.filter(t => t.officeId === officeId && !t.endsOn)) {
    assert.match(catalog.people.find(p => p.id === term.personId).wikidataId ?? '', /^Q\d+$/, officeId);
  }
});
