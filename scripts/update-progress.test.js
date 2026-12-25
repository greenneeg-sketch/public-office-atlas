import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { STAGES, issueLines, progressOf, recentChanges } from '../src/update-progress.js';
import { automationMethods } from './automation-methods.js';
import { stepsOf } from '../workers/update-check/scan-logic.js';

const json = name => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const T0 = Date.parse('2026-12-24T03:00:00Z');
const step = (name, from, to) => ({ name, status: to == null ? 'in_progress' : 'completed', startedAt: T0 + from * 1000, completedAt: to == null ? null : T0 + to * 1000 });
const state = (steps, extra) => ({ phase: 'running', startedAt: T0, steps, ...extra });

test('단계 이름은 실제 작업 파일에 있는 이름과 같다', () => {
  const workflow = readFileSync(new URL('../.github/workflows/assembly-observations.yml', import.meta.url), 'utf8');
  for (const name of STAGES.flatMap(s => s.steps)) {
    assert.ok(name === 'Set up job' || workflow.includes(`- name: ${name}\n`), name);
  }
});
test('끝난 단계만큼 오르고, 도는 단계는 끝나기 전에 다 찬 것으로 보이지 않는다', () => {
  assert.ok(progressOf({ phase: 'queued', startedAt: T0 }, T0 + 5000).percent <= 3);
  const first = progressOf(state([step('Set up job', 0, 2), step('Apply confirmed appointments', 5)]), T0 + 10_000);
  const later = progressOf(state([step('Set up job', 0, 2), step('Apply confirmed appointments', 5)]), T0 + 3600_000);
  const next = progressOf(state([step('Set up job', 0, 2), step('Apply confirmed appointments', 5, 40), step('Check personnel news', 50)]), T0 + 51_000);
  assert.ok(first.percent < later.percent && later.percent < next.percent, `${first.percent} ${later.percent} ${next.percent}`);
  assert.deepEqual(next.stages.slice(0, 3).map(s => s.state), ['done', 'done', 'running']);
  assert.equal(next.stages.at(-1).state, 'waiting');
});
test('전부 끝나야 100%이고, 실패하면 멈춘 곳을 보여 준다', () => {
  const all = STAGES.flatMap(s => s.steps).map((name, i) => step(name, i, i + 1));
  assert.ok(progressOf(state(all), T0 + 999_000).percent < 100);
  assert.equal(progressOf(state(all, { phase: 'done' }), T0).percent, 100);
  const failed = progressOf(state([step('Set up job', 0, 2), { ...step('Apply confirmed appointments', 3, 9), conclusion: 'failure' }], { phase: 'failed' }), T0 + 9000);
  assert.ok(failed.percent < 100);
  assert.equal(failed.stages[1].state, 'failed');
  // 단계 정보를 주지 않는 예전 서버
  assert.equal(progressOf({ phase: 'running', startedAt: T0 }, T0), null);
});
test('GitHub 작업 목록에서 단계만 추린다', () => {
  assert.deepEqual(stepsOf({ jobs: [{ name: 'observe', steps: [{ name: 'Set up job', status: 'completed', conclusion: 'success', started_at: '2026-12-24T03:00:00Z', completed_at: '2026-12-24T03:00:02Z' }, { name: 'Later', status: 'queued', conclusion: null, started_at: null, completed_at: null }] }] }),
    [{ name: 'Set up job', status: 'completed', conclusion: 'success', startedAt: T0, completedAt: T0 + 2000 }]);
  assert.deepEqual(stepsOf({}), []);
});
test('자동으로 바뀐 사람만 이전 사람과 함께 보여 준다', () => {
  const catalog = {
    organizations: [{ id: 'a', name: '가나부' }, { id: 'executive', name: '행정부' }], people: [{ id: 'o', name: '전임자' }, { id: 'n', name: '새사람' }, { id: 'v', name: '떠난이' }, { id: 'm', name: '손으로' }],
    offices: [{ id: 'x', title: '차관', organizationId: 'a' }, { id: 'y', title: '금융위원장', organizationId: 'executive' }, { id: 'z', title: '가나부 장관', organizationId: 'a' }],
    sources: [{ id: 'auto-x-2026-12-20', url: 'https://n.example/1', datedOn: '2026-12-20' }, { id: 'auto-y-2026-12-22', url: 'https://n.example/2', datedOn: '2026-12-22' }, { id: 'hand', url: 'https://n.example/3', datedOn: '2026-12-22' }],
    terms: [{ officeId: 'x', personId: 'o', endsOn: '2026-12-19', verificationSourceIds: ['auto-x-2026-12-20'] }, { officeId: 'x', personId: 'n', endsOn: null, sourceIds: ['auto-x-2026-12-20'] },
      { officeId: 'y', personId: 'v', endsOn: '2026-12-21', verificationSourceIds: ['auto-y-2026-12-22'] }, { officeId: 'z', personId: 'm', endsOn: null, sourceIds: ['hand'] }]
  };
  assert.deepEqual(recentChanges(catalog, '2026-12-24', 30).map(c => [c.title, c.before, c.after, c.on]),
    [['금융위원장', '떠난이', null, '2026-12-22'], ['가나부 차관', '전임자', '새사람', '2026-12-20']]);
  assert.deepEqual(recentChanges(catalog, '2027-03-01', 30), []);
  const real = recentChanges(json('catalog'), '2026-12-24', 30);
  assert.ok(real.some(c => c.after === '김규하'));
});
test('검토 이슈의 항목만 글로 읽고 댓글로 더해진 내용이 있으면 알린다', () => {
  const issues = [{ title: '[명단 차이] 공식 페이지', html_url: 'https://github.com/a/b/issues/1', comments: 0, body: '설명\n\n- **가나청장**: 이름이 [확인 페이지](https://a.go.kr/x)에 없음\n- **다라청장** 후임: 홍길동\n\n끝' },
    { title: 'PR', html_url: 'https://github.com/a/b/pull/2', pull_request: {}, body: '- **x**' }, { title: '[인사 검토] 단서', html_url: 'https://github.com/a/b/issues/3', comments: 2, body: '- **마바** 후임: 김철수' }];
  const lines = issueLines(issues);
  assert.deepEqual(lines.map(l => [l.title, l.items, l.more]), [['공식 페이지', ['가나청장: 이름이 확인 페이지에 없음', '다라청장 후임: 홍길동'], 0], ['단서', ['마바 후임: 김철수'], 2]]);
});
test('모든 직위의 자동 교체 방법을 세고, 안 되는 자리는 이유와 함께 남긴다', () => {
  const catalog = json('catalog');
  const found = automationMethods(catalog, { rosters: json('official-rosters'), foreign: json('foreign-offices'), pages: json('official-pages'), seen: json('official-page-names') });
  assert.equal(found.total, catalog.offices.filter(o => !o.structureUntil).length);
  assert.equal(found.official + found.news + found.manual.length, found.total);
  assert.ok(found.official > 650 && found.news < 130, JSON.stringify(found));
  // 여러 명이 함께 맡는 자리도 공식 명단으로 고친다(2026-12-25). 남은 것은 사람을 등록하지 않은 북한 기구뿐이다.
  assert.ok(!found.manual.some(m => /여러 명/.test(m.reason)), JSON.stringify(found.manual));
  assert.ok(!found.manual.some(m => /당대표|직무대행|권한대행/.test(m.title)));
});
