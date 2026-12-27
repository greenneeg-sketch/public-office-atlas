import assert from 'node:assert/strict';
import test from 'node:test';
import { confirmHolders } from '../src/roster-autoapply.js';
import { comparePages } from './official-pages.js';

const build = terms => ({
  sources: [], organizations: [{ id: 'o', name: '기관' }], offices: ['a', 'b'].map(id => ({ id, title: `${id}청장`, organizationId: 'o' })),
  people: [{ id: 'kim', name: '김 하나' }, { id: 'lee', name: '이두리', portalId: '7' }, { id: 'park', name: '박세나' }],
  terms: terms.map(t => ({ officeId: 'a', personId: 'kim', startsOn: '2026-01-01', endsOn: null, lastVerifiedOn: '2026-12-01', ...t }))
});
const day = '2026-12-27', dates = catalog => catalog.terms.map(t => t.lastVerifiedOn);

test('공식 명단에 그대로 있는 현직자만 확인일을 올린다', () => {
  const catalog = build([{}, { personId: 'park' }, { officeId: 'b' }, { endsOn: '2026-12-05' }, { electionOnly: true }]);
  assert.equal(confirmHolders(catalog, [{ officeId: 'a', people: [{ name: '김하나' }] }], day), 1);
  assert.deepEqual(dates(catalog), [day, '2026-12-01', '2026-12-01', '2026-12-01', '2026-12-01']);
});

test('확인한 지 7일이 안 됐으면 그대로 둔다', () => {
  const catalog = build([{ lastVerifiedOn: '2026-12-21' }]);
  assert.equal(confirmHolders(catalog, [{ officeId: 'a', people: [{ name: '김하나' }] }], day), 0);
});

test('이름이 같아도 인물 번호가 다르면 올리지 않는다', () => {
  const catalog = build([{ personId: 'lee' }]);
  assert.equal(confirmHolders(catalog, [{ officeId: 'a', people: [{ name: '이두리', no: '8' }] }], day), 0);
  assert.equal(confirmHolders(catalog, [{ officeId: 'a', people: [{ name: '이두리', no: '7' }] }], day), 1);
});

test('공식 페이지는 이름이 실제로 적혀 있고 읽힌 곳만 확인으로 친다', () => {
  const catalog = build([{ personId: 'lee' }, { officeId: 'b', personId: 'park' }]);
  const pages = [{ url: 'x', officeIds: ['a'] }, { url: 'y', officeIds: ['b'] }];
  const text = `a청장 이두리 ${'인사말 '.repeat(60)}`;
  assert.deepEqual(comparePages(pages, new Map([['x', text]]), catalog, day).confirmed, [{ officeId: 'a', people: [{ name: '이두리' }] }]);
  assert.deepEqual(comparePages(pages, new Map([['x', '접속 오류 '.repeat(40)]]), catalog, day).confirmed, []);
});
