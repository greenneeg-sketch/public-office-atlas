import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { COURT_TURN, courtTurn, isCourt } from './official-pages.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const pages = JSON.parse(read('../data/official-pages.json'));
const courts = pages.filter(p => isCourt(p.url));
const at = hour => Date.parse('2026-12-25T00:17:00Z') + hour * 3600_000;
const day = Array.from({ length: 24 }, (_, hour) => courtTurn(pages, at(hour)));

test('한 번에 서버가 받아 주는 만큼만 법원 페이지를 읽는다', () => {
  assert.ok(COURT_TURN <= 7);
  for (const turn of day) {
    assert.ok(turn.length > 0 && turn.length <= COURT_TURN);
    assert.ok(turn.every(p => isCourt(p.url)));
  }
});
test('하루 동안 모든 법원을 네 번씩 읽는다', () => {
  assert.equal(courts.length, 39);
  const count = Map.groupBy(day.flat(), p => p.url);
  for (const { url } of courts) assert.equal(count.get(url)?.length, 4, url);
});
test('다음 차례에는 같은 법원이라도 읽는 순서가 바뀐다', () => {
  const [first, second] = [day[0], day[6]].map(turn => turn.map(p => p.url));
  assert.deepEqual([...first].sort(), [...second].sort());
  assert.notEqual(first[0], second[0]);
});
test('매시간 점검이 법원 차례를 따로 돌리고, 그 결과로 이슈를 열거나 닫지 않는다', () => {
  const workflow = read('../.github/workflows/personnel-watch.yml');
  const job = workflow.slice(workflow.indexOf('  courts:'), workflow.indexOf('  stalled:'));
  assert.match(job, /runs-on: ubuntu-latest/);
  assert.match(job, /contents: write/);
  assert.match(job, /publish-rosters\.sh courts "\$RUNNER_TEMP\/courts"/);
  assert.doesNotMatch(job, /gh issue|publish-secretariat-roster/);
  assert.match(read('./publish-rosters.sh'), /= courts \].*--apply --courts/);
});
