// 기관 공식 소개 페이지에 등록된 현직자 이름이 아직 있는지 본다.
// 이름이 사라진 것만으로는 고치지 않는다. 새 이름이 보도로도 확인되면 official-successor.js가 반영하고, 나머지는 검토 이슈로 보낸다.
import { createHash } from 'node:crypto';

// 보도자료·연설문처럼 날짜가 박힌 글과 역대 명단은 사람이 바뀌어도 이름이 남아 있어 쓰지 않는다.
const DATED = /artclView|NewsView|selectBbs|selectNtt|nttSn|NttId|docSeq|\/briefings\/|articleNo|seqnum|SearchDetail|BultnDetail|BoardGubun|view=view|his\.do|assemblyHistory|latestTrend|ListAction|listUpdt|bbsSeq|boardView|\/board\/|\/bbs\/|mvpnes|news|press/i;
// 회의록, 특정 의원 개인 페이지, 최신 소식이 도는 첫 화면도 같은 이유로 뺀다. 청와대 명단은 따로 대조한다.
const NOT_POST = /record\.assembly|president\.go\.kr\/information|\/blog\/|\/member\/|[?&](?:uid|search_code)=|council\.busan\.go\.kr\/kangmugil|\.kr\/?$|\/(?:index|main)\.\w+$/i;
export const GRACE_DAYS = 14; // 취임 직후에는 기관 페이지가 아직 전임자일 수 있다
export const WIKI_PAGES = [
  { url: 'https://ko.wikipedia.org/w/index.php?title=기초지방자치단체장&action=raw', covers: o => (o.aliases ?? []).includes('기초자치단체장') },
  { url: 'https://ko.wikipedia.org/w/index.php?title=광역지방자치단체장&action=raw', covers: o => ['시장', '도지사'].includes(o.title) },
  { url: 'https://ko.wikipedia.org/w/index.php?title=대한민국의 교육감&action=raw', covers: o => /교육감$/.test(o.title) }
];
// go.kr이 아닌 지역 도메인(gangwon.kr 등)은 누구나 쓸 수 있어 의회·교육청 주소를 하나씩 적는다. mil.kr은 군만 쓴다.
const REGIONAL = new Set(['council.gangwon.kr', 'council.chungbuk.kr', 'www.council.jeju.kr', 'www.council.ulsan.kr', 'www.jbstatecouncil.jeonbuk.kr', 'www.smc.seoul.kr', 'www.gbe.kr']);
// 역대 명단이나 첫 화면처럼 보이는 주소지만, 열어 보니 현직자 한 사람의 약력·인사말만 있는 곳
const PROFILE = /^https:\/\/www\.(?:mofe\.go\.kr\/mi\/(?:mh\/mhhis|vcmnstr\/his)\.do\?menuNo=\d+|scourt\.go\.kr\/supreme\/composition\/chief\/(?:message|profile)\/index\.html|rda\.go\.kr\/board\/board\.do\?mode=html&prgId=idu_drctgrtgQuery)$/;
export const isOfficialPage = url => PROFILE.test(url) || ((/^https?:\/\/[^/]+\.(?:go|or|mil)\.kr(?:\/|$)/.test(url) || REGIONAL.has(URL.parse(url)?.hostname))
  && !/korea\.kr|law\.go\.kr|data\.go\.kr/.test(url) && !DATED.test(url) && !NOT_POST.test(url));

// 의회 페이지는 메뉴에 의원 전체 명단이 있어, 의장이 바뀌어도 전임자 이름이 의원으로 남는다. '의장' 바로 뒤에 없으면 그 이름을 지우고 읽는다.
export function chairText(text, holders, office) {
  if (!/의회 의장$/.test(office?.title ?? '')) return text;
  return holders.reduce((rest, name) => {
    const spaced = [...name].join('\\s*');
    return new RegExp(`(?<!부\\s*)의\\s*장[\\s:·]*${spaced}`).test(rest) ? rest : rest.replace(new RegExp(spaced, 'g'), ' ');
  }, text);
}

export function pageHtml(bytes, contentType = '') {
  const head = new TextDecoder('latin1').decode(bytes.slice(0, 3000));
  const charset = (/charset=["']?([\w-]+)/i.exec(contentType) ?? /charset=["']?([\w-]+)/i.exec(head))?.[1] ?? 'utf-8';
  try { return new TextDecoder(charset).decode(bytes); } catch { return new TextDecoder().decode(bytes); }
}
export function pageText(bytes, contentType = '') {
  const html = pageHtml(bytes, contentType);
  // 인사말을 그림으로 올린 기관은 이름이 그림 설명에만 있다.
  const captions = [...html.matchAll(/<img\b[^>]*?\balt="([^"]*)"/gi)].map(match => match[1]).join(' ');
  return `${html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')} ${captions}`
    .replace(/&nbsp;|&#160;/gi, ' ').replace(/\s+/g, ' ').normalize('NFC').trim();
}
export const names = (text, name) => text.replace(/\s/g, '').includes(name);

// firstVerifiedOn은 사이트가 처음 확인한 날이라, 자동 반영된 임명이 아니면 취임일로 보지 않는다.
const startedOn = t => t.startsOn ?? t.appointmentAnnouncedOn
  ?? ((t.sourceIds ?? []).some(id => id.startsWith('auto-')) ? t.firstVerifiedOn : null) ?? '';
export function currentHolders(catalog) {
  const people = new Map(catalog.people.map(p => [p.id, p.name]));
  const orgs = new Map(catalog.organizations.map(o => [o.id, o]));
  const holders = new Map();
  for (const office of catalog.offices) {
    const org = orgs.get(office.organizationId);
    const named = catalog.terms.filter(t => t.officeId === office.id && !t.endsOn).map(t => people.get(t.personId));
    const started = catalog.terms.filter(t => t.officeId === office.id && !t.endsOn).map(startedOn).sort().at(-1) ?? '';
    holders.set(office.id, { title: office.title, organization: org?.name ?? '', names: named, started });
  }
  return holders;
}

// pages: [{ url, officeIds }], texts: url → 글(읽지 못했으면 없음)
// 해외에서 접속하면 안내문이나 차단 화면을 주는 기관이 있다. 현직자 이름도 직책 이름도 없으면 소개 페이지가 아니므로 읽지 못한 것으로 친다.
export function isPostPage(text, officeIds, holders) {
  return officeIds.some(id => {
    const holder = holders.get(id);
    return !holder || names(text, holder.title.replace(/\s/g, '').slice(-2)) || holder.names.some(name => names(text, name));
  });
}
export function comparePages(pages, texts, catalog, today) {
  const recent = new Date(Date.parse(today) - GRACE_DAYS * 86_400_000).toISOString().slice(0, 10);
  const holders = currentHolders(catalog);
  const result = { checked: new Set(), missing: [], unread: [] };
  for (const { url, officeIds } of pages) {
    const text = texts.get(url);
    if (!text || text.length < 150) { result.unread.push(url); continue; }
    for (const officeId of officeIds) {
      const holder = holders.get(officeId);
      if (!holder?.names.length || holder.started > recent) continue; // 공석은 뉴스 확인이 맡는다
      result.checked.add(officeId);
      for (const name of holder.names) {
        if (!names(text, name)) result.missing.push({ officeId, title: holder.title, organization: holder.organization, name, url });
      }
    }
  }
  // 한 직책에 페이지가 여러 개면 하나라도 이름이 있으면 바뀌지 않은 것으로 본다.
  const seen = new Set(pages.flatMap(({ url, officeIds }) => {
    const text = texts.get(url);
    return text ? officeIds.flatMap(id => (holders.get(id)?.names ?? []).filter(name => names(text, name)).map(name => `${id} ${name}`)) : [];
  }));
  // 이름이 실제로 적혀 있던 현직자(확인일을 올릴 때 쓴다)
  result.confirmed = [...holders].map(([officeId, { names: held }]) => ({ officeId, people: held.filter(name => seen.has(`${officeId} ${name}`)).map(name => ({ name })) })).filter(seat => seat.people.length);
  result.missing = result.missing.filter(m => !seen.has(`${m.officeId} ${m.name}`));
  return result;
}

const link = url => (/[^\x00-\x7F]| /.test(url) ? encodeURI(url) : url);
export function renderReport({ checked, missing, unread }, pageCount) {
  const lines = missing.map(m => `- **${m.title.includes(m.organization) ? m.title : `${m.organization} ${m.title}`}**: `
    + `사이트에 등록된 ${m.name} 이름이 [확인 페이지](${link(m.url)})에 없음`
    + (m.reason ? ` (자동 반영 보류: ${m.reason})` : '')).sort();
  // 보류 이유는 날마다 달라질 수 있어, 이유만 바뀐 것은 새 차이로 치지 않는다.
  const fingerprint = createHash('sha256').update(lines.map(line => line.split(' (자동 반영 보류:')[0]).join('\n')).digest('hex').slice(0, 16);
  return {
    fingerprint, unread: unread.map(link).join('\n'),
    summary: `## 기관 공식 페이지 대조\n\n직책 ${checked.size}개 확인, 이름이 없는 곳 ${lines.length}건, 열지 못한 페이지 ${unread.length}/${pageCount}개\n`
      + (lines.length ? `\n${lines.join('\n')}\n` : '') + (unread.length ? `\n열지 못한 페이지\n${unread.map(url => `- ${link(url)}`).join('\n')}\n` : ''),
    issue: lines.length ? `기관 소개 페이지 등에서 사이트에 등록된 현직자 이름이 보이지 않습니다. 인사이동일 수도, 페이지가 개편된 것일 수도 있습니다. `
      + `새 사람이 공식 페이지와 보도에서 함께 확인되지 않아 자동으로 고치지 않았습니다. 확인한 뒤 data/catalog.json에 반영하세요.\n\n${lines.join('\n')}\n\n`
      + `차이가 모두 없어지면 이 이슈는 자동으로 닫힙니다.\n\n<!-- official-pages:${fingerprint} -->\n` : null
  };
}

// 날마다 7곳씩 시작 위치를 옮긴다.
// 법원 39곳은 서버 하나를 함께 쓰고, GitHub에서는 4~7곳을 열어 준 뒤 1분 안팎 접속을 끊는다(2026-12-25 진단).
// 배정된 컴퓨터에 따라 아예 연결되지 않는 때도 있다. 매시간 13곳씩 차례로 읽어 하루에 모든 법원을 여덟 번 시도한다.
export const COURT_TURN = 13;
export const isCourt = url => /^(?!www\.).+\.scourt\.go\.kr$/.test(new URL(url).hostname); // 대법원 누리집(www)은 서버가 다르다
export function courtTurn(pages, now) {
  const courts = pages.filter(p => isCourt(p.url));
  const turns = Math.ceil(courts.length / COURT_TURN);
  const hour = Math.floor(now / 3600_000);
  const turn = courts.slice(hour % turns * COURT_TURN, (hour % turns + 1) * COURT_TURN);
  const start = turn.length ? Math.floor(hour / turns) % turn.length : 0;
  return [...turn.slice(start), ...turn.slice(0, start)];
}
// 끊기면 풀릴 때까지 20초씩 쉬며 다섯 번까지 읽는다. 쉬는 시간은 모두 5분까지.
// 연달아 두 곳이 연결되지 않으면 서버를 더 두드리지 않고 다음 시간에 맡긴다.
export async function readCourts(urls, load, wait) {
  const texts = new Map(), failures = new Map();
  let unreachable = 0, rests = 15;
  for (const url of urls) {
    if (unreachable === 2) { failures.set(url, '이번에는 연결되지 않아 읽지 않음'); continue; }
    for (let attempt = 1; attempt <= 5; attempt++) {
      try { texts.set(url, await load(url)); failures.delete(url); unreachable = 0; break; }
      catch (error) {
        const reason = error.cause?.code ?? (error.message || error.name);
        failures.set(url, reason);
        if (reason === 'UND_ERR_CONNECT_TIMEOUT') { unreachable++; break; }
        unreachable = 0;
        if (attempt === 5 || !rests) break;
        rests--;
        await wait(20_000);
      }
    }
  }
  return { texts, failures };
}
// 한꺼번에 많이 접속하면 정부 사이트들이 절반쯤 연결을 끊는다. GitHub에서 재 보니 동시에 16곳이면 207곳 중 199곳이 열렸고, 48곳이면 113곳만 열렸다(2026-12-26).
// 배정된 컴퓨터에 따라 거의 모두 막히는 때도 있다. 그때는 바로 실패로 끝내 다른 컴퓨터에서 다시 돌게 한다. 한 기관만 막혔으면 그 기관의 나머지를 건너뛴다.
export const AT_ONCE = 16;
export async function readSites(urls, read, { today, least = 24, giveUp = 4, atOnce = AT_ONCE } = {}) {
  const texts = new Map(), skipped = [];
  const groups = Map.groupBy(urls, url => { const host = new URL(url).hostname; return host === 'www.scourt.go.kr' ? host : host.split('.').slice(-3).join('.'); });
  // 법원 39곳은 서버 하나를 함께 쓴다. 날마다 시작하는 곳을 바꾼다.
  if (groups.has('scourt.go.kr')) groups.set('scourt.go.kr', rotate(groups.get('scourt.go.kr'), today));
  const sites = [...groups.values()].map(list => ({ waiting: [...list], busy: 0, missed: 0 }));
  let done = 0, blocked = null, wake = [];
  await Promise.all(Array.from({ length: atOnce }, async () => {
    while (!blocked && sites.some(site => site.waiting.length)) {
      const site = sites.find(s => s.waiting.length && s.busy < 2);
      if (!site) { await new Promise(resolve => wake.push(resolve)); continue; }
      const url = site.waiting.shift();
      site.busy++;
      const text = await read(url);
      site.busy--;
      done++;
      if (text) { texts.set(url, text); site.missed = 0; } else site.missed++;
      if (site.missed >= giveUp) skipped.push(...site.waiting.splice(0));
      if (done >= least && texts.size < done / 4) blocked = `기관 사이트에 연결되지 않는 컴퓨터입니다(${done}곳 중 ${done - texts.size}곳을 열지 못함). 다른 컴퓨터에서 다시 돌립니다.`;
      for (const resolve of wake.splice(0)) resolve();
    }
    for (const resolve of wake.splice(0)) resolve();
  }));
  if (blocked) throw new Error(blocked);
  return { texts, skipped };
}
export function rotate(urls, today) {
  const start = urls.length ? (Date.parse(today) / 86_400_000 * 7) % urls.length : 0;
  return [...urls.slice(start), ...urls.slice(0, start)];
}
