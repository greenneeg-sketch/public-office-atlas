// 인물 사진 파일이 취임일보다 오래됐는지 살핀다. 데이터는 고치지 않는다.
//   node scripts/check-photo-dates.js                       모든 현직자의 사진
//   node scripts/check-photo-dates.js --since origin/main   그 뒤로 넣거나 바꾼 사진만 (사진을 올리기 전에)
//   --catalog <파일>  다른 자료를 검사   --report <파일>  결과를 파일로도 저장
import { execFile, execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs, promisify } from 'node:util';
import { WIKI_PAGES } from './official-pages.js';
import { changedPhotos, commonsFile, comparePhotoDates, electedRounds, wholeDay, renderPhotoReport } from './photo-dates.js';

const { values } = parseArgs({ options: { since: { type: 'string' }, catalog: { type: 'string' }, report: { type: 'string' } } });
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
const catalog = JSON.parse(await readFile(values.catalog ?? new URL('../data/catalog.json', import.meta.url), 'utf8'));
const only = values.since ? changedPhotos(JSON.parse(execFileSync('git', ['show', `${values.since}:data/catalog.json`],
  { cwd: new URL('..', import.meta.url), maxBuffer: 1 << 28, encoding: 'utf8' })), catalog) : null;

const serving = new Set(catalog.terms.filter(term => !term.endsOn).map(term => term.personId));
const urls = new Set(catalog.people.filter(p => p.photo && serving.has(p.id) && (!only || only.has(p.id))).map(p => p.photo.url));
const modified = new Map(), failed = [];
const agent = { 'User-Agent': 'PublicOfficeAtlas/1.0 (public personnel source monitoring)' };
function note(url, header) {
  const date = new Date(header ?? NaN);
  // 요청할 때마다 지금 시각을 돌려주는 서버가 있어, 오늘 날짜는 근거로 쓰지 않는다.
  const day = Number.isNaN(date.getTime()) ? null : new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(date);
  if (day && day < today && day > '2000') modified.set(url, day);
}
async function look(url) {
  for (const method of ['HEAD', 'GET']) {
    try {
      const response = await fetch(url, { method, signal: AbortSignal.timeout(10_000), headers: agent });
      await response.body?.cancel();
      if (response.ok) return note(url, response.headers.get('last-modified'));
    } catch { /* 다음 방법으로 */ }
  }
  // 일부 지방경찰청은 Node의 보안 연결을 받아 주지 않아 curl로 한 번 더 연다.
  try {
    const { stdout } = await promisify(execFile)('curl', ['-sfL', '-m', '15', '-A', agent['User-Agent'], '-D', '-', '-o', '/dev/null', '--', url]);
    return note(url, [...stdout.matchAll(/^last-modified: *(.+)$/gim)].at(-1)?.[1]);
  } catch { failed.push(url); }
}
// 위키미디어는 파일을 하나씩 열면 거절하므로 50개씩 한 번에 묻는다. 촬영일이 없으면 올린 날을 쓴다.
async function askCommons() {
  const files = Map.groupBy([...urls].filter(commonsFile), commonsFile), names = [...files.keys()];
  for (let i = 0; i < names.length; i += 50) {
    const batch = names.slice(i, i + 50);
    try {
      const response = await fetch('https://commons.wikimedia.org/w/api.php', { method: 'POST', headers: agent, signal: AbortSignal.timeout(20_000),
        body: new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', prop: 'imageinfo', iiprop: 'timestamp|extmetadata', iiextmetadatafilter: 'DateTimeOriginal', titles: batch.join('|') }) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const { query } = await response.json();
      const asked = new Map((query.normalized ?? []).map(({ from, to }) => [to, from]));
      for (const { title, imageinfo } of query.pages) for (const url of files.get(title) ?? files.get(asked.get(title)) ?? []) {
        if (!imageinfo) { failed.push(url); continue; }
        const shot = /\b(?:19|20)\d\d(?:-\d\d(?:-\d\d)?)?/.exec(imageinfo[0].extmetadata?.DateTimeOriginal?.value ?? '')?.[0];
        modified.set(url, wholeDay(shot) ?? imageinfo[0].timestamp.slice(0, 10));
      }
    } catch (error) { console.warn('위키미디어 조회 실패', error.message); failed.push(...batch.flatMap(name => files.get(name))); }
  }
}
// 같은 기관에 몰아서 요청하지 않도록 서버마다 세 개씩만 연다.
let elected = new Map();
async function askElections() {
  try {
    const response = await fetch(WIKI_PAGES[0].url, { headers: agent, signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    elected = electedRounds(await response.text());
  } catch (error) { console.warn('연임 명단을 읽지 못해 연임한 단체장도 확인 목록에 나올 수 있습니다.', error.message); }
}
await Promise.all([askCommons(), askElections(), ...[...Map.groupBy([...urls].filter(url => !commonsFile(url)), url => new URL(url).hostname).values()].flatMap(waiting =>
  [0, 1, 2].map(async () => { while (waiting.length) await look(waiting.shift()); }))]);

const text = renderPhotoReport(comparePhotoDates(catalog, modified, today, only, elected))
  + (failed.length ? `\n## 열지 못한 사진 파일: ${failed.length}개\n${failed.map(url => `- ${url}`).join('\n')}\n` : '');
if (values.report) await writeFile(values.report, text);
console.log(text);
