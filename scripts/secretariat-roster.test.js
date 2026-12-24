import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { ROSTER_URL, compareRoster, parseRoster, renderReport, rosterSeats } from './secretariat-roster.js';

const table = (caption, rows) => `<table><caption>${caption}</caption><thead><tr><th scope="col">실장수석비서관</th><th scope="col">성명</th></tr></thead>` +
  rows.map(([title, name]) => `<tbody><tr>\n<th scope="row">${title}</th>\n<td>${name}</td></tr></tbody>`).join('') + '</table>';
const filler = Array.from({ length: 30 }, (_, i) => [`가상${i}비서관`, `김${i}`]);

const source = { id: 'roster', title: '명단', url: ROSTER_URL };
const fixture = entries => ({
  asOf: '2026-12-22', sources: [source],
  people: entries.filter(e => e[1]).map(([title, name]) => ({ id: name, name, relatedSourceIds: [] })),
  offices: entries.map(([title, , extra]) => ({ id: title, title, organizationId: 'executive', ...extra })),
  terms: entries.filter(e => e[1]).map(([title, name]) => ({ officeId: title, personId: name,
    firstVerifiedOn: '2026-12-22', endsOn: null, lastVerifiedOn: '2026-12-22', sourceIds: ['roster'], verificationSourceIds: [] }))
});

test('비서관급 표만 읽고 공석과 공백 문자를 처리한다', () => {
  const html = table('대통령비서실 실별 업무 분장', [['정무수석실', '국회']])
    + table('대통령비서실 비서관급 인사 첫번째 안내표', [['의전비서관', '&nbsp;홍길동 '], ['교육비서관', '공석']])
    + table('대통령비서실 비서관급 인사 두번째 안내표', filler);
  const rows = parseRoster(html);
  assert.equal(rows.length, 32);
  assert.deepEqual(rows.slice(0, 2), [{ title: '의전비서관', name: '홍길동' }, { title: '교육비서관', name: null }]);
});

test('페이지 구조가 바뀌거나 일부만 읽히면 변동으로 보지 않고 실패한다', () => {
  assert.throws(() => parseRoster('<html>점검 중</html>'), /0명만/);
  assert.throws(() => parseRoster(table('비서관급 인사', filler.slice(0, 5))), /5명만/);
});

test('교체, 빠진 직책, 명단에 없는 직책, 공석을 구분한다', () => {
  const catalog = fixture([['의전비서관', '김옛날'], ['법무비서관', '이그대로'], ['관리비서관', '박미등재'],
    ['교육비서관', '최사임'], ['국가전략투자보좌관', '정별칭', { aliases: ['메가프로젝트 보좌관'] }]]);
  const findings = compareRoster([{ title: '의전 비서관', name: '홍새로' }, { title: '법무비서관', name: '이그대로' },
    { title: '국민안전비서관', name: '한추가' }, { title: '교육비서관', name: null },
    { title: '메가프로젝트보좌관', name: '정별칭' }], catalog);
  assert.deepEqual(findings.map(f => [f.type, f.title, f.official, f.catalog]), [
    ['changed', '의전 비서관', ['홍새로'], ['김옛날']],
    ['missing', '국민안전비서관', ['한추가'], []],
    ['changed', '교육비서관', [], ['최사임']],
    ['unlisted', '관리비서관', [], ['박미등재']]
  ]);
});

test('명단에 없다고 이미 표시한 직책은 다시 알리지 않는다', () => {
  const catalog = fixture([['관리비서관', '박미등재']]);
  assert.equal(compareRoster([], catalog).length, 1);
  catalog.terms[0].label = '공식 명단에 직책 없음 · 재직 여부 미확인';
  assert.deepEqual(compareRoster([], catalog), []);
});

test('공개 명단의 자리를 이름이나 별칭으로 등록된 직책과 잇는다', () => {
  const catalog = fixture([['의전비서관', '김옛날'], ['국가전략투자보좌관', '정별칭', { aliases: ['메가프로젝트 보좌관'] }]]);
  assert.deepEqual(rosterSeats([{ title: '의전 비서관', name: '홍새로' }, { title: '메가프로젝트보좌관', name: null }, { title: '없는비서관', name: '한추가' }], catalog), [
    { officeId: '의전비서관', key: '의전비서관', people: [{ name: '홍새로', no: null }] },
    { officeId: '국가전략투자보좌관', key: '메가프로젝트보좌관', people: [] }
  ]);
});

test('차이가 없으면 이슈를 만들지 않고, 순서만 다르면 같은 차이로 본다', () => {
  assert.equal(renderReport([], 48).issue, null);
  const a = { type: 'missing', title: '가', official: ['김'], catalog: [] };
  const b = { type: 'missing', title: '나', official: ['이'], catalog: [] };
  assert.equal(renderReport([a, b], 48).fingerprint, renderReport([b, a], 48).fingerprint);
  assert.notEqual(renderReport([a], 48).fingerprint, renderReport([a, b], 48).fingerprint);
});

test('이슈는 새 차이에만 알리고 차이가 없어지면 닫는다', () => {
  const dir = mkdtempSync(join(tmpdir(), 'secretariat-'));
  try {
    writeFileSync(join(dir, 'gh'), `#!/usr/bin/env bash
echo "$1 $2" >> "$GH_LOG"
case "$1 $2" in
  "issue list") printf '%s' "$GH_OPEN" ;;
  "issue view") printf '%s' "$GH_BODY" ;;
esac
`);
    chmodSync(join(dir, 'gh'), 0o755);
    const log = join(dir, 'log');
    const run = (findings, open, body = '') => {
      const report = renderReport(findings, 48);
      for (const file of ['issue.md', 'log']) rmSync(join(dir, file), { force: true });
      writeFileSync(join(dir, 'summary.md'), report.summary);
      if (report.issue) writeFileSync(join(dir, 'issue.md'), report.issue);
      execFileSync('bash', [fileURLToPath(new URL('./publish-secretariat-roster.sh', import.meta.url)), dir],
        { env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, GH_LOG: log, GH_OPEN: open, GH_BODY: body } });
      return existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : [];
    };
    const finding = [{ type: 'missing', title: '가', official: ['김'], catalog: [] }];
    assert.deepEqual(run(finding, ''), ['issue list', 'label create', 'issue create']);
    assert.deepEqual(run(finding, '7', renderReport(finding, 48).issue), ['issue list', 'issue view']);
    assert.deepEqual(run(finding, '7', '이전 내용'), ['issue list', 'issue view', 'issue edit', 'issue comment']);
    assert.deepEqual(run([], '7'), ['issue list', 'issue close']);
    assert.deepEqual(run([], ''), ['issue list']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
