import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createPeopleApi } from '../src/people-api.js';

const read = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));
const root = new URL('../', import.meta.url);

test('조직도 하나에 필요한 수백 번의 조회가 전체 자료를 다시 훑지 않는다', () => {
  const catalog = read('data/catalog.json');
  let scans = 0;
  const { offices } = catalog;
  Object.defineProperty(catalog, 'offices', { get() { scans++; return offices; } });
  const api = createPeopleApi(catalog, read('data/assembly-members.json'), root);
  api.search({ q: '대통령' });
  const first = scans;
  for (const person of catalog.people.slice(0, 300)) api.search({ id: person.id });
  api.search({ q: '장관', limit: 100 });
  assert.equal(scans, first);
});

test('날짜를 바꾸거나 자정이 지나면 명단을 새로 만든다', t => {
  const catalog = {
    demo: false, asOf: '2026-12-01', sources: [], organizations: [{ id: 'o', name: '기관', country: 'KR' }],
    offices: [{ id: 'chief', organizationId: 'o', title: '기관장' }],
    people: [{ id: 'old', name: '전임', relatedSourceIds: [] }, { id: 'new', name: '후임', relatedSourceIds: [] }],
    terms: [
      { personId: 'old', officeId: 'chief', startsOn: '2024-01-01', endsOn: '2026-12-26', lastVerifiedOn: '2026-12-26', sourceIds: [] },
      { personId: 'new', officeId: 'chief', startsOn: '2026-12-27', endsOn: null, appointmentAnnouncedOn: '2026-12-20', lastVerifiedOn: '2026-12-27', sourceIds: [] }
    ]
  };
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-26T23:59:00+09:00') });
  const api = createPeopleApi(catalog, null, root);
  const names = options => api.search({ q: '기관장', ...options }).data.map(p => p.name);
  assert.deepEqual(names(), ['전임']);
  t.mock.timers.setTime(Date.parse('2026-12-27T00:01:00+09:00'));
  assert.deepEqual(names(), ['후임']);
  assert.deepEqual(names({ date: '2026-11-01' }), ['전임']);
  assert.deepEqual(names(), ['후임']);
});
