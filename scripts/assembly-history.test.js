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
  assert.equal(before.meta.assemblyCoverage, 'partial');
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
