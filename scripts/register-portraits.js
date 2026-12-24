// 사진이 없는 국내 현직자의 사진을 찾아 등록한다.
// 국회의원이면 국회 공식 사진에 잇고, 아니면 기관 공식 페이지, 위키백과 차례로 찾는다. 확실하지 않으면 넣지 않고 다음 날 다시 본다.
//   node scripts/register-portraits.js [--report <폴더>] [--dry-run]
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { outletOf } from '../src/appointment-autoapply.js';
import { officeTargets } from '../src/extended-autoapply.js';
import { dateProblem, findPortrait, memoryProblem, namedAsMember, shapeProblem, uploadedOn, wikiPortrait } from '../src/official-portrait.js';
import { imageType, inspectPhoto } from './assembly-photo.js';
import { commonsPortrait } from './foreign-sources.js';
import { download } from './official-download.js';
import { pageHtml } from './official-pages.js';
import { createSearch } from './personnel-search.js';

const PATIENCE_DAYS = 14, WINDOW_DAYS = 60;
const agent = { 'User-Agent': 'PublicOfficeAtlas/1.0 (public personnel source monitoring)' };
const kst = date => new Date(date.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
const daysBetween = (from, to) => (Date.parse(to) - Date.parse(from)) / 86_400_000;
const digest = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 16);
const short = title => title.replace(/\s+/g, ' ');

/** 사진이 없는 국내 현직자. 북한과 해외 인물의 사진은 각 명단을 반영할 때 붙인다. */
export function withoutPhoto(catalog) {
  const people = new Map(catalog.people.map(p => [p.id, p])), orgs = new Map(catalog.organizations.map(o => [o.id, o]));
  const keywords = new Map(officeTargets(catalog).map(t => [t.officeId, t.keywords]));
  const waiting = new Map();
  for (const term of catalog.terms) {
    const person = people.get(term.personId), office = catalog.offices.find(o => o.id === term.officeId), org = orgs.get(office?.organizationId);
    if (term.endsOn || term.electionOnly || person.photo || person.assemblyMemberId || (office.country ?? org?.country ?? 'KR') !== 'KR') continue;
    const post = { officeId: office.id, organization: org?.name ?? '', title: office.title.includes(org?.name ?? '') ? office.title : `${org.name} ${office.title}`,
      keywords: keywords.get(office.id) ?? [], startsOn: term.startsOn ?? term.appointmentAnnouncedOn ?? term.firstVerifiedOn ?? null,
      automatic: (term.sourceIds ?? []).some(id => /^auto-|^shared-seat-|-roster-\d{4}-/.test(id)),
      previous: catalog.terms.filter(t => t.officeId === office.id && t.endsOn && t.personId !== person.id).map(t => people.get(t.personId).name).filter(name => name !== person.name),
      previousStart: catalog.terms.filter(t => t.officeId === office.id && t.endsOn && t.personId !== person.id).map(t => t.startsOn ?? t.appointmentAnnouncedOn).filter(Boolean).sort().at(-1) };
    if (!waiting.has(person.id)) waiting.set(person.id, { person, posts: [] });
    waiting.get(person.id).posts.push(post);
  }
  return [...waiting.values()];
}

async function open(url, fetcher, tries = 2) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetcher(url, { signal: AbortSignal.timeout(12_000), headers: agent });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return { bytes: Buffer.from(await response.arrayBuffer()), headers: response.headers, url: response.url || url };
    } catch (error) { if (attempt >= tries) throw error; }
  }
}

async function photoFrom(url, { fetcher, inspect, today, post, name, memory }) {
  const { bytes, headers } = await open(url, fetcher);
  if (!imageType(bytes) || bytes.length > 15_000_000) return { reason: '사진 파일이 아님' };
  // 요청할 때마다 지금 시각을 돌려주는 서버가 있어, 오늘 날짜는 근거로 쓰지 않고 내일 다시 본다.
  const sent = new Date(headers.get('last-modified') ?? NaN), modified = Number.isNaN(sent.getTime()) || kst(sent) >= today ? null : kst(sent);
  const late = post && (dateProblem([uploadedOn(url, today), modified], post.startsOn, post.previousStart) ?? memoryProblem(url, digest(bytes), name, memory[post.officeId], today));
  if (late) return { reason: late };
  const seen = await inspect(bytes);
  const shape = shapeProblem(seen);
  return shape ? { reason: shape } : { bytes: seen.photo, hash: digest(bytes) };
}

async function fromPages(entry, pages, tools) {
  let reason = null;
  for (const post of entry.posts) for (const page of pages.filter(p => p.officeIds.includes(post.officeId) && !/wikipedia\.org/.test(p.url))) {
    try {
      const { bytes, headers, url } = await open(page.url, tools.fetcher);
      const found = findPortrait(pageHtml(bytes, headers.get('content-type') ?? ''), url,
        { name: entry.person.name, single: page.officeIds.length === 1, previous: post.previous });
      const photo = found.url ? await photoFrom(found.url, { ...tools, post, name: entry.person.name }) : found;
      if (photo.bytes) tools.memory[post.officeId] = { name: entry.person.name, hash: photo.hash };
      if (photo.bytes) return { bytes: photo.bytes, url: found.url, page: page.url, credit: post.organization, rights: '공식 누리집 게시 사진 · 이용 조건은 원본에서 확인', from: '기관 공식 페이지' };
      reason ??= photo.reason;
    } catch (error) { reason ??= `공식 페이지를 열지 못함(${error.cause?.code ?? error.message})`; }
  }
  return { reason: reason ?? '사진을 찾을 공식 페이지가 등록되지 않음' };
}

async function fromWikipedia(entry, tools) {
  const { name } = entry.person, keywords = entry.posts.flatMap(p => p.keywords);
  const titles = [name, ...['정치인', '공무원', '법조인', '법조', '군인', '경찰', '교수'].map(job => `${name} (${job})`)].join('|');
  const data = JSON.parse(await download(`https://ko.wikipedia.org/w/api.php?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', redirects: '1',
    titles, prop: 'revisions', rvprop: 'content', rvslots: 'main', rvsection: '0' })}`, { fetcher: tools.fetcher }));
  const files = new Set((data.query?.pages ?? []).map(p => wikiPortrait(p.revisions?.[0]?.slots.main.content ?? '', keywords)).filter(Boolean));
  const file = files.size === 1 ? [...files][0] : null;
  const image = file ? await tools.commons(file) : null;
  if (!image) return {};
  // 위키백과 문서가 이름과 직책으로 본인을 가리키므로 취임 전에 찍은 사진도 쓴다.
  const photo = await photoFrom(image.url, tools);
  return photo.bytes ? { bytes: photo.bytes, ...image, from: '위키백과' } : {};
}

/** 주소에 날짜가 없는 공식 사진을, 지금 그 자리에 있는 사람의 사진으로 기억해 둔다. 못 읽은 곳은 지난 기억을 남긴다. */
export async function rememberPortraits(catalog, pages, memory, { today, fetcher = fetch, limit = 3 * 60_000, now = Date.now }) {
  const startedAt = now();
  const waiting = new Set(withoutPhoto(catalog).flatMap(e => e.posts.map(p => p.officeId))), people = new Map(catalog.people.map(p => [p.id, p]));
  const names = id => catalog.terms.filter(t => t.officeId === id && !t.endsOn).map(t => people.get(t.personId).name);
  // 법원과 공소청 사진은 주소에 날짜가 있어 기억할 것이 없다. 페이지가 100개쯤이라 읽으면 11분이 걸렸다(2026-12-24).
  const jobs = pages.filter(p => !/wikipedia\.org|scourt\.go\.kr|spo\.go\.kr|nanet\.go\.kr/.test(p.url))
    .map(page => ({ page, ids: page.officeIds.filter(id => !waiting.has(id) && names(id).length === 1) })).filter(job => job.ids.length);
  const hosts = Map.groupBy(jobs, job => new URL(job.page.url).hostname.split('.').slice(-3).join('.'));
  await Promise.all([...hosts.values()].flatMap(list => [0, 1].map(async () => {
    while (list.length && now() - startedAt < limit) {
      const { page, ids } = list.shift();
      try {
        const { bytes, headers, url } = await open(page.url, fetcher, 1), html = pageHtml(bytes, headers.get('content-type') ?? '');
        for (const id of ids) {
          const [name] = names(id), found = findPortrait(html, url, { name, single: page.officeIds.length === 1 });
          if (found.url && !uploadedOn(found.url, today)) memory[id] = { name, hash: digest((await open(found.url, fetcher, 1)).bytes) };
        }
      } catch { /* 지난 기억을 남긴다 */ }
    }
  })));
}

export async function registerPortraits(catalog, { pages, members, today, search, memory = {}, fetcher = fetch, inspect = inspectPhoto, commons = commonsPortrait }) {
  const done = [], missed = [], files = new Map();
  const tools = { fetcher, inspect, commons, today, memory };
  for (const entry of withoutPhoto(catalog)) {
    const { person, posts } = entry, sourceId = `${person.id}-photo`, label = `${short(posts[0].title)} ${person.name}`;
    const namesakes = members.filter(m => m.name === person.name);
    if (namesakes.length === 1) {
      // 의원이라는 말은 임명 기사보다 지명 무렵 기사에 많아, 취임 두 달 전부터 찾는다.
      const day = (date, days) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
      const articles = [];
      for (const { keywords, startsOn } of posts) for (const keyword of startsOn ? keywords.filter(k => !/^(\S+) \1/.test(k)).slice(0, 2) : []) {
        articles.push(...await search(`${person.name} 의원 ${keyword} 지명`, `after:${day(startsOn, -60)} before:${day(startsOn, 15)}`));
      }
      if (namedAsMember(articles, person.name, posts.flatMap(p => p.keywords), outletOf)) {
        person.assemblyMemberId = namesakes[0].id;
        done.push({ label, from: '국회 공식 사진' });
        continue;
      }
    }
    let found = await fromPages(entry, pages, tools);
    if (!found.bytes) found = { reason: found.reason, ...await fromWikipedia(entry, tools).catch(() => ({})) };
    if (!found.bytes) { missed.push({ label, reason: found.reason, posts }); continue; }
    // 기관이 같은 주소에 새 사람의 사진을 덮어썼으면, 그 주소를 쓰던 전임자에게 새 사람 얼굴이 나온다.
    for (const other of catalog.people) if (other !== person && !other.photo?.asset && other.photo?.url === found.url) delete other.photo;
    const asset = `assets/officials/${person.id}.jpg`;
    files.set(asset, found.bytes);
    person.photo = { url: found.url, asset: `./${asset}`, sourceId, credit: found.credit, rights: found.rights, ...(found.licenseUrl ? { licenseUrl: found.licenseUrl } : {}) };
    catalog.sources = [...catalog.sources.filter(s => s.id !== sourceId), { id: sourceId, title: `${label} · ${found.from} 사진 원문`, url: found.page, datedOn: today }];
    done.push({ label, from: found.from });
  }
  return { done, missed, files };
}

export function renderPortraits({ done, missed }, today) {
  // 오래전부터 사진이 없던 사람이 아니라, 자동으로 들어온 새 인물만 사람에게 알린다.
  const needed = missed.filter(({ posts }) => posts.some(p => p.automatic && p.startsOn && daysBetween(p.startsOn, today) > PATIENCE_DAYS && daysBetween(p.startsOn, today) <= WINDOW_DAYS))
    .map(({ label, reason }) => `- **${label}**: ${reason}`).sort();
  const fingerprint = createHash('sha256').update(needed.join('\n')).digest('hex').slice(0, 16);
  return {
    summary: `## 새 인물 사진\n\n등록 ${done.length}명, 아직 없음 ${missed.length}명, 사람이 찾아야 함 ${needed.length}명\n`
      + [...done.map(d => `\n- 등록: ${d.label} (${d.from})`), ...missed.map(m => `\n- 대기: ${m.label} (${m.reason})`)].join('') + '\n',
    issue: needed.length ? `임명된 지 2주가 지났지만 본인 사진을 자동으로 확인하지 못한 새 인물입니다.\n\n${needed.join('\n')}\n\n`
      + `사진을 등록하면 자동으로 닫힙니다.\n\n<!-- missing-portraits:${fingerprint} -->\n` : null
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { report: { type: 'string' }, 'dry-run': { type: 'boolean' } } });
  const read = async name => JSON.parse(await readFile(`data/${name}.json`, 'utf8'));
  const today = kst(new Date()), catalog = await read('catalog'), { search } = createSearch({ days: 30 });
  const memory = await read('official-portraits'), before = JSON.stringify(memory);
  const result = await registerPortraits(catalog, { memory, pages: await read('official-pages'), members: (await read('assembly-members')).members, today, search });
  await rememberPortraits(catalog, await read('official-pages'), memory, { today });
  if (JSON.stringify(memory) !== before && !values['dry-run']) {
    await writeFile('data/official-portraits.json', `{\n${Object.keys(memory).sort().map(id => ` ${JSON.stringify(id)}: ${JSON.stringify(memory[id])}`).join(',\n')}\n}\n`);
  }
  if (result.done.length && !values['dry-run']) {
    if (result.files.size) await mkdir('assets/officials', { recursive: true });
    for (const [path, bytes] of result.files) await writeFile(path, bytes);
    await writeFile('data/catalog.json', JSON.stringify(catalog, null, 1) + '\n');
  }
  const { summary, issue } = renderPortraits(result, today);
  console.log(summary);
  if (values.report) {
    await mkdir(values.report, { recursive: true });
    await writeFile(join(values.report, 'summary.md'), summary);
    if (issue) await writeFile(join(values.report, 'issue.md'), issue);
  }
}
