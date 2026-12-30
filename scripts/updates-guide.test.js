// 업데이트 방식이 추가되거나 바뀌면 안내 페이지(updates/index.html)도 함께 고치게 한다.
// 여기서 실패하면: 안내 글을 먼저 고치고, 그 방식을 설명하는 문장을 아래 목록에 적는다.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const page = read('../updates/index.html').replace(/<[^>]+>/g, '');
const HELP = '업데이트 방식이 바뀌었습니다. updates/index.html의 글을 고치고 scripts/updates-guide.test.js의 목록도 맞춰 주세요.';

// 자동 점검 작업 → 그 일을 설명하는 안내 페이지의 문장
const JOBS = {
  'personnel-watch.yml check': '매시간 인사 뉴스를 검색하고',
  'personnel-watch.yml courts': '법원장은 매시간 몇 곳씩 돌아가며 법원 홈페이지에서',
  'personnel-watch.yml stalled': '점검이 멈추거나',
  'assembly-observations.yml observe': '국회의원은 3시간마다',
  'assembly-observations.yml coverage': '어디까지 자동인가요?',
  'official-pages.yml compare': '정부 기관',
  'official-pages.yml north-korea': '북한',
  'official-pages.yml foreign': '해외 주요 인사',
  'official-pages.yml shared': '공식 자료와 비교합니다',
  'official-pages.yml local-heads': '시장, 군수, 구청장은 매일 아침 협의회의 회원 명단과',
  'official-pages.yml recheck': '임명이 취소되면 되돌립니다',
  'official-pages.yml portraits': '공식 사진을 찾아 넣습니다',
  'secretariat-roster.yml compare': '청와대',
  'secretariat-roster.yml agencies': '부처가 새로 생기거나 없어졌는지'
};
// 실제로 점검을 부르는 시각(UTC) → 안내 페이지에서 쓰는 말
const TIMES = { '17,29 * * * *': '매시간', '47 21 * * *': '매일 아침', '19 23 * * *': '매일 아침', '41 */3 * * *': '3시간마다' };

test('자동 점검 작업은 모두 안내 페이지에 설명되어 있다', () => {
  const folder = new URL('../.github/workflows/', import.meta.url);
  const jobs = readdirSync(folder).filter(f => /\.ya?ml$/.test(f)).flatMap(file => {
    const text = readFileSync(new URL(file, folder), 'utf8');
    return [...text.slice(text.search(/^jobs:/m)).matchAll(/^  ([\w-]+):\s*$/gm)].map(m => `${file} ${m[1]}`);
  });
  assert.deepEqual(jobs.sort(), Object.keys(JOBS).sort(), HELP);
  for (const [job, words] of Object.entries(JOBS)) assert.ok(page.includes(words), `${job}: '${words}' 문장이 없습니다. ${HELP}`);
});
test('안내 페이지에 적은 점검 주기가 실제 예약과 같다', () => {
  const crons = JSON.parse(/"crons":\s*(\[[^\]]*\])/.exec(read('../workers/update-check/wrangler.jsonc'))[1]);
  assert.deepEqual(crons.sort(), Object.keys(TIMES).sort(), HELP);
  for (const words of Object.values(TIMES)) assert.ok(page.includes(words), HELP);
});
