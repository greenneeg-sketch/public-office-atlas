import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { holdersFromCatalog, diffHolders, pickRun, runPhase } from '../workers/update-check/scan-logic.js';
import { officeTargets, detectSuccessors, detectVacancies } from '../src/extended-autoapply.js';

const catalog = JSON.parse(await readFile(new URL('../data/catalog.json', import.meta.url), 'utf8'));
const article = (title, date = '2026-12-19T01:00:00Z') => ({ title, link: 'https://example.com', date: new Date(date) });

test('holdersFromCatalog와 diffHolders가 반영 변동을 찾는다', () => {
  const fixture = {
    offices: [{ id: 'unification-minister', title: '통일부 장관' }],
    people: [{ id: 'test-old', name: '전임자', relatedSourceIds: [] }],
    terms: [{ officeId: 'unification-minister', personId: 'test-old', startsOn: '2025-07-25', endsOn: null }]
  };
  const before = holdersFromCatalog(fixture);
  const changed = structuredClone(fixture);
  const term = changed.terms.find(t => t.officeId === 'unification-minister' && !t.endsOn);
  changed.people.push({ id: 'test-new', name: '홍익표', relatedSourceIds: [] });
  term.endsOn = '2026-12-19';
  changed.terms.push({ officeId: 'unification-minister', personId: 'test-new', startsOn: '2026-12-20', endsOn: null });
  const diff = diffHolders(before, holdersFromCatalog(changed));
  assert.equal(diff.length, 1);
  assert.equal(diff[0].after, '홍익표');
});

test('pickRun은 dispatch 이후 실행만 고른다', () => {
  const startedAt = Date.parse('2026-12-19T03:00:00Z');
  const runs = [
    { id: 1, event: 'schedule', created_at: '2026-12-19T03:01:00Z', status: 'completed', conclusion: 'success' },
    { id: 2, event: 'workflow_dispatch', created_at: '2026-12-19T02:00:00Z', status: 'completed', conclusion: 'success' },
    { id: 3, event: 'workflow_dispatch', created_at: '2026-12-19T03:00:30Z', status: 'in_progress', conclusion: null }
  ];
  assert.equal(pickRun(runs, startedAt).id, 3);
  assert.equal(runPhase(runs[2]), 'running');
  assert.equal(runPhase(null), 'queued');
});

test('자동 반영 대상이 국내 직책 대부분을 덮는다', () => {
  const targets = officeTargets(catalog);
  assert.ok(targets.length >= 550, `targets=${targets.length}`);
  const titles = new Set(targets.map(t => t.title));
  for (const title of ['서울특별시 시장', '경기도 도지사', '경찰청장', '검찰총장', '대법원장', '헌법재판소장', '정무수석비서관']) {
    assert.ok(titles.has(title) || targets.some(t => t.keywords.some(k => k.includes(title))), title);
  }
  // 북한·해외 직책은 제외
  assert.ok(!targets.some(t => t.title === '내각 총리'));
  assert.ok(!targets.some(t => t.title === '국무부 장관'));
  // 고성군수 두 곳은 시도명이 붙은 키워드로 구분
  const goseong = targets.filter(t => t.title === '고성군수');
  assert.equal(goseong.length, 2);
  assert.ok(goseong.every(t => t.keywords.some(k => k.includes('고성군수') && k.length > 4)));
});

test('차관 후임 확정 보도를 반영 대상으로 판정한다', () => {
  const targets = officeTargets(catalog);
  const found = detectSuccessors([
    article('교육부 차관에 홍길동 임명 - 연합뉴스'),
    article('홍길동, 교육부 차관 임명…취임 - 뉴시스')
  ], targets);
  assert.equal(found.length, 1);
  assert.equal(found[0].name, '홍길동');
});

test('사의 표명 단계는 이탈로 판정하지 않는다', () => {
  const targets = officeTargets(catalog);
  const holder = targets.find(t => t.title === '경찰청장');
  const found = detectVacancies([
    article(`${holder.holderName} 경찰청장 사의 표명 - 연합뉴스`),
    article(`${holder.holderName} 경찰청장 사의 표명 - 뉴시스`)
  ], targets);
  assert.equal(found.length, 0);
});
