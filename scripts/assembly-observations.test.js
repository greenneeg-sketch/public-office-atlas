import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareRosters, parseEyes, parseModu, reviewIssue, reviewObservation } from './assembly-observations.js';

const first = { name: '가나', party: '가당', district: '광주 서구갑' };
const second = { name: '다라', party: '나당', district: '서울 중구' };
const koreaEvening = new Date('2026-12-13T09:37:00Z');
const data = (members, date = '2026-12-13') => ({ date, members });

test('preserves a verified prefix variant and ignores source ordering and IDs', () => {
  const eyes = data([{ ...first, url: 'eyes/1' }, second]);
  const modu = data([second, { ...first, district: '전남광주통합특별시 서구갑', url: 'modu/2' }]);
  const report = reviewObservation(eyes, modu, eyes, eyes, koreaEvening);
  assert.equal(report.status, 'matched');
  assert.equal(report.changes.length, 0);
  assert.equal(report.snapshot.members[0].crossCheckDistrict, '전남광주통합특별시 서구갑');
  assert.equal(report.snapshot.members[0].crossCheckUrl, 'modu/2');
});

test('finds additions, departures, party changes, and real district changes', () => {
  const previous = data([first, second, { ...second, name: '나다' }]);
  const after = data([
    { ...first, party: '나당', district: '전남광주통합특별시 서구갑' },
    { ...second, district: '서울 동구' },
    { ...first, name: '바사' }
  ]);
  const changes = compareRosters(previous, after);
  assert.deepEqual(changes.find(x => x.name === '가나').fields, ['party']);
  assert.deepEqual(changes.find(x => x.name === '다라').fields, ['district']);
  assert.equal(changes.find(x => x.name === '나다').type, 'left_roster');
  assert.equal(changes.find(x => x.name === '바사').type, 'joined_roster');
});

test('leaves identical names for manual identity review', () => {
  const homonym = { ...second, name: first.name };
  const previous = data([first, homonym]);
  const after = data([{ ...first, party: '다당' }, homonym]);
  const [change] = compareRosters(previous, after);
  assert.equal(change.type, 'identity_review');
  assert.equal(change.before.length, 2);
  assert.equal(change.after.length, 2);
});

test('no archive snapshot for conflicting, stale or opposite-day sources', () => {
  const roster = data([first, second]);
  for (const pair of [
    [roster, data([{ ...first, party: '나당' }, second])],
    [roster, data([first, second], '2026-12-10')],
    [data([first, second], '2026-12-01'), data([first, second], '2026-12-01')]
  ]) {
    const report = reviewObservation(...pair, roster, roster, koreaEvening);
    assert.equal(report.status, 'review_required');
    assert.equal(report.snapshot, undefined);
  }
});

test('rejects incomplete or duplicate upstream records', () => {
  const sample = Array.from({ length: 250 }, (_, i) => ({ ...first, id: 'm' + i, name: '사람' + i }));
  assert.equal(parseEyes({ generatedAt: '2026-12-13', members: sample, count: 250 }).members.length, 250);
  assert.throws(() => parseEyes({ generatedAt: '2026-12-13', members: sample.slice(1), count: 250 }), /의원 수/);
  assert.throws(() => parseEyes({ generatedAt: '2026-12-13', members: [...sample.slice(1), sample[1]], count: 250 }), /중복/);
  assert.throws(() => parseModu('<html>명단을 불러올 수 없음</html>'), /기준일/);
});

test('review issue is raised only when a human must check a change', () => {
  const roster = data([first, second]);
  const quiet = reviewObservation(roster, roster, roster, roster, koreaEvening);
  assert.equal(reviewIssue(quiet), null);

  const changed = data([{ ...first, party: '나당', url: 'https://example.com/1' }, second]);
  const report = reviewObservation(changed, changed, roster, roster, koreaEvening);
  const issue = reviewIssue(report);
  assert.match(issue.title, /2026-12-13/);
  assert.match(issue.body, /가나 · 가당/);
  assert.match(issue.body, /가나 · 나당/);
  assert.match(issue.body, /검토 체크리스트/);
  assert.match(issue.body, /change-reviews\.md/);

  const conflict = reviewObservation(roster, changed, roster, roster, koreaEvening);
  assert.equal(conflict.status, 'review_required');
  assert.match(reviewIssue(conflict).body, /검토 사유/);
});

test('a one-day source lag with identical rosters is matched, not a false alarm', () => {
  const roster = data([first, second]);
  const lagging = data([first, second], '2026-12-12');
  const report = reviewObservation(roster, lagging, roster, roster, koreaEvening);
  assert.equal(report.status, 'matched');
  assert.equal(report.snapshot.date, '2026-12-12');
  assert.equal(report.changes.length, 0);
  assert.equal(reviewIssue(report), null);
  // But a lagging source that disagrees still needs review.
  const conflict = reviewObservation(roster, data([{ ...first, party: '나당' }, second], '2026-12-12'), roster, roster, koreaEvening);
  assert.equal(conflict.status, 'review_required');
});
