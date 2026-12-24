// 통일부 권력기구도나 청와대 비서관급 명단에서 바뀐 자리를 data/catalog.json에 반영한다.
//   node scripts/apply-official-rosters.js north-korea|secretariat
import { readFile, writeFile } from 'node:fs/promises';
import { applyRoster, confirmNominees, portalNumbers, snapshot } from '../src/roster-autoapply.js';
import { CHART_URLS, chartSeats, parseChart } from './north-korea-chart.js';
import { download } from './official-download.js';
import { ROSTER_URL, parseRoster, rosterSeats } from './secretariat-roster.js';

const roster = process.argv[2];
const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
const read = async name => JSON.parse(await readFile(`data/${name}.json`, 'utf8'));
const catalog = await read('catalog');
const remembered = await read('official-rosters');
const before = JSON.stringify(catalog);
const holds = test => person => catalog.terms.some(t => t.personId === person.id && test(t.officeId));

async function northKorea() {
  const pages = Object.fromEntries(await Promise.all(Object.entries(CHART_URLS).map(async ([page, url]) => [page, await download(url)])));
  const chart = parseChart(pages);
  const seats = chartSeats(chart, catalog).map(seat => ({ ...seat, sourceId: `nk-chart-${seat.page}-${today}` }));
  const result = applyRoster(catalog, seats, remembered[roster], { today, belongs: holds(id => id.startsWith('nk-')) });
  if (chart.session) result.applied.push(...confirmNominees(catalog, seats, chart.session, today));
  const names = { party: '노동당', state: '국가기구', outer: '외곽기구' };
  const sources = Object.entries(CHART_URLS).map(([page, url]) => ({ id: `nk-chart-${page}-${today}`, kind: 'official',
    title: `통일부 북한정보포털 · ${names[page]} 권력기구도 (${today} 확인)`, url, datedOn: today }));
  // 사진은 포털의 인물 번호로 찾으므로 동명이인과 섞이지 않는다. 못 찾아도 인사 반영은 그대로 한다.
  const numbers = portalNumbers(catalog);
  for (const person of result.added) {
    const url = `https://nkinfo.unikorea.go.kr/nkp/prsn/view.do?prsnMngNo=${numbers.get(person.id)}`;
    const page = numbers.has(person.id) ? await download(url).catch(() => '') : '';
    const image = page.match(/https:\/\/nkinfo\.unikorea\.go\.kr\/nkp\/attach\/person_photo\/(\d{12})\.(?:png|jpg)/);
    if (!image || Number(image[1]) !== Number(numbers.get(person.id))) continue;
    const sourceId = `${person.id}-photo`;
    sources.push({ id: sourceId, title: '북한정보포털 · 인물 사진 원문', url });
    person.photo = { url: image[0], sourceId, credit: '북한정보포털(통일부)', rights: '비영리 이용·출처표시 (상업적 이용은 통일부와 사전 협의)' };
  }
  return { seats, result, sources };
}

async function secretariat() {
  const seats = rosterSeats(parseRoster(await download(ROSTER_URL)), catalog).map(seat => ({ ...seat, sourceId: `president-roster-${today}` }));
  const executive = new Set(catalog.offices.filter(o => o.organizationId === 'executive').map(o => o.id));
  const result = applyRoster(catalog, seats, remembered[roster], { today, belongs: holds(id => executive.has(id)), flagNamesakes: true });
  return { seats, result, sources: [{ id: `president-roster-${today}`, kind: 'official',
    title: `청와대 · 대통령비서실 비서관급 공개 명단 (${today} 확인)`, url: ROSTER_URL, datedOn: today }] };
}

const work = { 'north-korea': northKorea, secretariat }[roster];
if (!work) throw new Error('north-korea 또는 secretariat 중 하나를 적어야 합니다.');
const { seats, result, sources } = await work();
const text = JSON.stringify(catalog);
for (const source of sources) {
  if (text.includes(`"${source.id}"`) && !catalog.sources.some(s => s.id === source.id)) catalog.sources.push(source);
}
if (JSON.stringify(catalog) !== before) await writeFile('data/catalog.json', JSON.stringify(catalog, null, 1) + '\n');
// 읽히지 않은 자리는 지난 기억을 남긴다.
const next = { ...remembered, [roster]: { ...remembered[roster], ...snapshot(seats, { previous: remembered[roster], skipped: result.skipped }) } };
const lines = Object.entries(next).map(([name, list]) =>
  ` ${JSON.stringify(name)}: {\n${Object.entries(list).map(([key, people]) => `  ${JSON.stringify(key)}: ${JSON.stringify(people)}`).join(',\n')}\n }`);
await writeFile('data/official-rosters.json', `{\n${lines.join(',\n')}\n}\n`);
for (const { text: line } of result.applied) console.log(`반영: ${line}`);
for (const seat of result.skipped) console.log(`보류(같은 이름이 여럿): ${seat.key}`);
console.log(`공식 명단 ${seats.length}자리 확인, 자동 반영 ${result.applied.length}건, 새 인물 ${result.added.length}명`);
