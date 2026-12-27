// 통일부 권력기구도, 청와대 비서관급 명단, 해외 직책 문서, 여러 명이 함께 맡는 자리(shared)의 명단에서 바뀐 자리를 data/catalog.json에 반영한다.
//   node scripts/apply-official-rosters.js north-korea|secretariat|foreign|shared|local [결과 폴더(shared, local만)]
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { applyRoster, confirmHolders, confirmNominees, portalNumbers, snapshot } from '../src/roster-autoapply.js';
import { SHARED_SEATS, renderShared, settleShared } from '../src/shared-seats.js';
import { joinPages, listPage, localSeats, parseLocalHeads, renderLocalHeads, settleLocalHeads } from '../src/local-heads.js';
import { settleStructure } from '../src/roster-structure.js';
import { decide, settleActing } from '../src/foreign-holders.js';
import { commonsPortrait, foreignRows } from './foreign-sources.js';
import { CHART_URLS, chartList, chartSeat, chartSeats, newChartOffice, parseChart } from './north-korea-chart.js';
import { PATIENT, download } from './official-download.js';
import { pageHtml } from './official-pages.js';
import { ROSTER_URL, newSecretary, parseRoster, rosterList, rosterSeats } from './secretariat-roster.js';

const roster = process.argv[2];
const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
const read = async name => JSON.parse(await readFile(`data/${name}.json`, 'utf8'));
const catalog = await read('catalog');
const remembered = await read('official-rosters');
const before = JSON.stringify(catalog);
const holds = test => person => catalog.terms.some(t => t.personId === person.id && test(t.officeId));

// 생기거나 사라진 직책을 먼저 정한 뒤, 새 직책까지 포함해 사람을 반영한다.
function settle(listed, options) {
  const done = settleStructure(catalog, listed, remembered[roster], remembered[`${roster}-pending`], { today, ...options });
  remembered[roster] = done.memory;
  remembered[`${roster}-pending`] = done.pending;
  return done;
}

const chartPage = key => (/^(?:조선노동당|당중앙|정치국|비서국|전문부서|도직할시특별시당)/.test(key) ? 'party' : key.startsWith('외곽기구') ? 'outer' : 'state');
async function northKorea() {
  const pages = Object.fromEntries(await Promise.all(Object.entries(CHART_URLS).map(async ([page, url]) => [page, await download(url, { waits: PATIENT })])));
  const chart = parseChart(pages);
  const structure = settle(chartList(chart, catalog), { sourceId: seat => `nk-chart-${seat.page ?? chartPage(seat.key)}-${today}`,
    officeFor: key => catalog.offices.find(o => o.id.startsWith('nk-') && !o.structureUntil && chartSeat(o) === key), create: seat => newChartOffice(seat, catalog), fields: seat => ({ chartKey: seat.key }) });
  const seats = chartSeats(chart, catalog).map(seat => ({ ...seat, sourceId: `nk-chart-${seat.page}-${today}` }));
  const result = applyRoster(catalog, seats, remembered[roster], { today, belongs: holds(id => id.startsWith('nk-')) });
  if (chart.session) result.applied.push(...confirmNominees(catalog, seats, chart.session, today));
  result.structure = structure;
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
  const rows = parseRoster(await download(ROSTER_URL));
  const listed = rosterList(rows, catalog);
  const structure = settle(listed, { sourceId: () => `president-roster-${today}`, create: seat => newSecretary(seat, listed, catalog) });
  const seats = rosterSeats(rows, catalog).map(seat => ({ ...seat, sourceId: `president-roster-${today}` }));
  const executive = new Set(catalog.offices.filter(o => o.organizationId === 'executive').map(o => o.id));
  const result = applyRoster(catalog, seats, remembered[roster], { today, belongs: holds(id => executive.has(id)), flagNamesakes: true });
  result.structure = structure;
  return { seats, result, sources: [{ id: `president-roster-${today}`, kind: 'official',
    title: `청와대 · 대통령비서실 비서관급 공개 명단 (${today} 확인)`, url: ROSTER_URL, datedOn: today }] };
}

async function foreign() {
  const offices = await read('foreign-offices');
  const rows = await foreignRows(offices, remembered.foreign);
  const unread = rows.filter(row => row.unread);
  if (unread.length > rows.length / 3) throw new Error(`해외 직책 ${rows.length}개 중 ${unread.length}개를 읽지 못했습니다.`);
  const { seats: decided, pending } = decide(rows, remembered.foreign, remembered['foreign-pending'] ?? {}, today);
  const seats = decided.map(seat => ({ ...seat, sourceId: `foreign-${seat.officeId}-${today}` }));
  const ids = new Set(offices.map(o => o.officeId));
  const result = applyRoster(catalog, seats, remembered.foreign, { today, belongs: holds(id => ids.has(id)) });
  result.applied.push(...settleActing(catalog, rows, today));
  remembered['foreign-pending'] = pending;
  const title = id => catalog.offices.find(o => o.id === id).title;
  const sources = offices.map(({ officeId, article }) => ({ id: `foreign-${officeId}-${today}`, title: `영문 위키백과 · ${title(officeId)} (${today} 확인)`,
    url: `https://en.wikipedia.org/wiki/${encodeURIComponent(article.replaceAll(' ', '_'))}`, datedOn: today }));
  for (const person of result.added) {
    const row = rows.find(r => r.person?.no === person.wikidataId);
    person.nativeName = row.native;
    const photo = row.image ? await commonsPortrait(row.image).catch(() => null) : null;
    if (!photo) continue;
    const { page, ...shown } = photo;
    person.photo = { ...shown, sourceId: `${person.id}-photo` };
    sources.push({ id: `${person.id}-photo`, title: '위키미디어 공용 · 사진 원문과 이용 조건', url: page });
  }
  // 읽지 못한 문서는 지난 기억으로 대신하므로 확인한 것으로 치지 않는다.
  return { seats, result, sources, read: rows.filter(row => !row.unread && row.person).map(row => ({ officeId: row.officeId, people: [row.person] })) };
}

// 대법관·헌법재판관·국회부의장·예결위원장. 한 곳이 막혀도 나머지는 반영하고, 막힌 곳은 결과 폴더의 unread.txt에 남겨 작업을 실패로 끝낸다.
async function shared() {
  // 대법원 누리집은 EUC-KR이라 페이지에 적힌 글자 방식으로 읽는다.
  const pages = new Map(); // 국회 위원장들은 한 페이지에 함께 있다
  const open = url => pages.get(url) ?? pages.set(url, download(url, { read: async res => pageHtml(new Uint8Array(await res.arrayBuffer()), res.headers.get('content-type') ?? '') })).get(url);
  const folder = process.argv[3], failures = [], unread = [];
  const { members } = await read('assembly-members');
  const seats = (await Promise.all(SHARED_SEATS.map(async ({ officeId, url, parse, startsUrl, parseStarts }) => {
    const { title } = catalog.offices.find(o => o.id === officeId);
    try {
      const people = parse(await open(url));
      // 취임일 연혁은 없어도 사람은 바꿀 수 있다.
      const known = startsUrl ? await open(startsUrl).then(parseStarts).catch(() => ({})) : {};
      return { key: officeId, officeId, title, people: people.map(p => (known[p.name] ? { ...p, startsOn: known[p.name] } : p)) };
    } catch (error) { failures.push(`${title}: ${error.message}`); unread.push(url); return null; }
  }))).filter(Boolean);
  const done = settleShared(catalog, seats, { memory: remembered.shared ?? {}, pending: remembered['shared-pending'] }, { today, members });
  const confirmed = confirmHolders(catalog, seats, today);
  const report = renderShared(catalog, seats, done, failures, today);
  if (folder) {
    await mkdir(folder, { recursive: true });
    await writeFile(`${folder}/summary.md`, report.summary);
    await writeFile(`${folder}/unread.txt`, unread.join('\n'));
    if (report.issue) await writeFile(`${folder}/issue.md`, report.issue); else await rm(`${folder}/issue.md`, { force: true });
  }
  if (JSON.stringify(catalog) !== before) await writeFile('data/catalog.json', JSON.stringify(catalog, null, 1) + '\n');
  await saveRosters({ ...remembered, shared: done.memory, 'shared-pending': done.pending });
  console.log(`확인일을 올린 현직자 ${confirmed}명`);
  console.log(report.summary);
}

// 시장·군수·구청장. 협의회 누리집은 한 쪽에 20곳씩 보여 준다.
async function local() {
  const first = parseLocalHeads(await download(listPage(1), { waits: PATIENT })), pages = [first];
  for (let page = 2; page <= Math.ceil(first.total / Math.max(first.rows.length, 1)); page++) pages.push(parseLocalHeads(await download(listPage(page))));
  const seats = localSeats(joinPages(pages), catalog);
  const done = settleLocalHeads(catalog, seats, { memory: remembered.local ?? {}, pending: remembered['local-pending'] }, today);
  const confirmed = confirmHolders(catalog, seats, today);
  const report = renderLocalHeads(catalog, seats, done, today), folder = process.argv[3];
  if (folder) {
    await mkdir(folder, { recursive: true });
    await writeFile(`${folder}/summary.md`, report.summary);
    if (report.issue) await writeFile(`${folder}/issue.md`, report.issue); else await rm(`${folder}/issue.md`, { force: true });
  }
  if (JSON.stringify(catalog) !== before) await writeFile('data/catalog.json', JSON.stringify(catalog, null, 1) + '\n');
  await saveRosters({ ...remembered, local: done.memory, 'local-pending': done.pending });
  console.log(`확인일을 올린 현직자 ${confirmed}명`);
  console.log(report.summary);
}

async function saveRosters(next) {
  const lines = Object.entries(next).map(([name, list]) =>
    ` ${JSON.stringify(name)}: {\n${Object.entries(list).map(([key, people]) => `  ${JSON.stringify(key)}: ${JSON.stringify(people)}`).join(',\n')}\n }`);
  await writeFile('data/official-rosters.json', `{\n${lines.join(',\n')}\n}\n`);
}

if (roster === 'shared') { await shared(); process.exit(); }
if (roster === 'local') { await local(); process.exit(); }
const work = { 'north-korea': northKorea, secretariat, foreign }[roster];
if (!work) throw new Error('north-korea, secretariat, foreign, shared, local 중 하나를 적어야 합니다.');
const { seats, result, sources, read: readSeats = seats } = await work();
const confirmed = confirmHolders(catalog, readSeats, today);
const text = JSON.stringify(catalog);
for (const source of sources) {
  if (text.includes(`"${source.id}"`) && !catalog.sources.some(s => s.id === source.id)) catalog.sources.push(source);
}
if (JSON.stringify(catalog) !== before) await writeFile('data/catalog.json', JSON.stringify(catalog, null, 1) + '\n');
// 읽히지 않은 자리는 지난 기억을 남긴다.
await saveRosters({ ...remembered, [roster]: { ...remembered[roster], ...snapshot(seats, { previous: remembered[roster], skipped: result.skipped }) } });
const structure = result.structure ?? { applied: [], held: [] };
for (const { text: line } of [...structure.applied, ...result.applied]) console.log(`반영: ${line}`);
for (const seat of result.skipped) console.log(`보류(같은 이름이 여럿): ${seat.key}`);
for (const [reason, list] of Map.groupBy(structure.held, h => h.reason)) console.log(`직책 보류(${reason}): ${list.map(h => h.title).join(', ')}`);
console.log(`공식 명단 ${seats.length}자리 확인, 자동 반영 ${structure.applied.length + result.applied.length}건, 새 인물 ${result.added.length}명, 확인일을 올린 현직자 ${confirmed}명`);
