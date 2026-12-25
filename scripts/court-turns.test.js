import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { COURT_TURN, courtTurn, isCourt, readCourts } from './official-pages.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const pages = JSON.parse(read('../data/official-pages.json'));
const courts = pages.filter(p => isCourt(p.url));
const at = hour => Date.parse('2026-12-25T00:17:00Z') + hour * 3600_000;
const day = Array.from({ length: 24 }, (_, hour) => courtTurn(pages, at(hour)));

test('한 시간에 전체의 3분의 1만 읽는다', () => {
  for (const turn of day) {
    assert.ok(turn.length > 0 && turn.length <= COURT_TURN);
    assert.ok(turn.every(p => isCourt(p.url)));
  }
});
test('하루 동안 모든 법원을 여덟 번씩 읽는다', () => {
  assert.equal(courts.length, 39);
  const count = Map.groupBy(day.flat(), p => p.url);
  for (const { url } of courts) assert.equal(count.get(url)?.length, 8, url);
});
test('다음 차례에는 같은 법원이라도 읽는 순서가 바뀐다', () => {
  const [first, second] = [day[0], day[3]].map(turn => turn.map(p => p.url));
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

const fail = code => Object.assign(new Error('fetch failed'), { cause: { code } });
const reading = async (urls, answer) => {
  const asked = [], rests = [];
  const result = await readCourts(urls, async url => { asked.push(url); const a = answer(url, asked.filter(u => u === url).length); if (a instanceof Error) throw a; return a; }, async ms => { rests.push(ms); });
  return { ...result, asked, rests };
};
test('서버가 접속을 끊으면 20초씩 쉬며 다섯 번까지 읽는다', async () => {
  const { texts, failures, asked, rests } = await reading(['a', 'b'], (url, n) => (url === 'a' && n < 5) || url === 'b' ? fail('ECONNRESET') : '법원장');
  assert.equal(texts.get('a'), '법원장');
  assert.deepEqual([...failures], [['b', 'ECONNRESET']]);
  assert.equal(asked.filter(u => u === 'b').length, 5);
  assert.deepEqual([...new Set(rests)], [20_000]);
});
test('이 컴퓨터에서 아예 연결되지 않으면 두 곳만 두드려 보고 그만둔다', async () => {
  const { failures, asked } = await reading(['a', 'b', 'c', 'd'], () => fail('UND_ERR_CONNECT_TIMEOUT'));
  assert.deepEqual(asked, ['a', 'b']);
  assert.deepEqual([...failures.keys()], ['a', 'b', 'c', 'd']);
  assert.match(failures.get('c'), /이번에는 연결되지 않아/);
});
test('한 곳만 연결되지 않으면 나머지는 계속 읽는다', async () => {
  const { texts } = await reading(['a', 'b', 'c', 'd'], url => 'ac'.includes(url) ? fail('UND_ERR_CONNECT_TIMEOUT') : '법원장');
  assert.deepEqual([...texts.keys()], ['b', 'd']);
});
test('계속 끊겨도 쉬는 시간은 모두 5분을 넘지 않고, 모든 법원을 한 번은 두드린다', async () => {
  const urls = Array.from({ length: COURT_TURN }, (_, i) => `u${i}`);
  const { asked, rests } = await reading(urls, () => fail('ECONNRESET'));
  assert.ok(rests.reduce((a, b) => a + b, 0) <= 300_000);
  assert.equal(new Set(asked).size, COURT_TURN);
});
