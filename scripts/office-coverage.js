import { officeholdersOn } from '../src/catalog.js';
import { OFFICE_KEYWORDS } from '../src/appointment-autoapply.js';
import { officeTargets } from '../src/extended-autoapply.js';
import { chartSeat } from './north-korea-chart.js';
import { needsReview } from './office-news.js';

// Only maintained rosters, rather than dated appointment announcements or biographies.
const liveRosters = new Set([
  'us-cabinet-roster', 'supreme-current', 'constitutional-current',
  'north-korea-org-chart-2026', 'north-korea-government-chart-2026',
  'president-secretariat-roster', 'president-secretariat-roster-2026-12-22'
]);
const changeWords = /임명|재가|취임|선출|당선|사임|사퇴|해임|파면|별세|직무정지|권한대행|인사이동|\b(?:appointed|appointment|resigns?|resigned|elected|dismissed|sworn in|acting)\b/i;
const squash = value => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const quote = value => `"${value.replaceAll('"', ' ')}"`;

export function coverageTargets(catalog, now) {
  const orgs = new Map(catalog.organizations.map(org => [org.id, org]));
  const visible = new Map(officeholdersOn(catalog, catalog.asOf, true, now)
    .map(office => [office.id, office]));
  const auto = new Map(officeTargets(catalog).map(target => [target.officeId, target]));
  const suspended = new Set(catalog.terms.filter(t => !t.endsOn && t.status).map(t => t.officeId));
  // 다른 자리의 현직자 이름이 나오면 그 사람의 소식이다. 대통령은 모든 인사 기사에 나오므로 뺀다.
  const serving = new Set(catalog.offices.filter(o => o.title !== '대통령').flatMap(o => (visible.get(o.id)?.holders ?? []).map(h => h.name)).filter(name => name.length > 2));
  const candidates = catalog.offices.filter(o => !o.structureUntil).map(office => {
    const org = orgs.get(office.organizationId);
    const holders = visible.get(office.id)?.holders ?? [];
    const combined = office.title.includes(org.name) ? office.title : `${org.name} ${office.title}`;
    const phrases = [combined, ...(OFFICE_KEYWORDS[office.id] ?? []), ...(office.aliases ?? []), office.title];
    const rosters = [...new Map(holders.flatMap(holder => [...holder.term.sources, ...holder.term.verificationSources])
      .filter(source => liveRosters.has(source.id)).map(source => [source.url, source])).values()];
    return { id: office.id, title: office.title, organization: org.name, country: office.country ?? org.country ?? 'KR',
      holders, phrases, rosters, auto: auto.get(office.id) ?? null, suspended: suspended.has(office.id), serving,
      chartKey: office.id.startsWith('nk-') ? chartSeat(office) : null };
  });
  const owners = new Map();
  for (const target of candidates) {
    for (const key of new Set(target.phrases.map(squash))) owners.set(key, (owners.get(key) ?? 0) + 1);
  }
  return candidates.map(target => {
    const distinct = target.phrases.filter(phrase => squash(phrase).length >= 3 && owners.get(squash(phrase)) === 1);
    const phrases = [...new Map(distinct.map(phrase => [squash(phrase), phrase])).values()];
    return { ...target, terms: phrases.length ? phrases : [target.phrases[0]] };
  });
}

export function searchQuery(targets) {
  const phrases = targets.flatMap(target => [target.terms[0], target.terms[1]].filter(Boolean));
  return `(${[...new Set(phrases)].map(quote).join(' OR ')}) when:14d`;
}

export function readFeed(xml, now) {
  if (!/<rss[\s>]/i.test(xml) || !/<channel[\s>]/i.test(xml) || !/<\/rss>/i.test(xml)) {
    throw new Error('RSS 응답 형식 오류');
  }
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].flatMap(match => {
    const value = key => match[1].match(new RegExp(`<${key}>([\\s\\S]*?)</${key}>`, 'i'))?.[1]
      .trim().replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, '$1').replace(/&amp;/g, '&') ?? '';
    const date = Date.parse(value('pubDate'));
    const title = value('title');
    const link = value('link');
    return title && /^https:\/\/news\.google\.com\//i.test(link) && date <= now && date >= now - 14 * 86400_000
      ? [{ title, link, date }] : [];
  });
}

function pageWords(page) {
  return page.replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ').normalize('NFKC');
}

// 북한 직책은 통일부 기구도의 같은 자리에 적힌 이름과 견준다. 이름만 찾으면 다른 자리의 같은 이름과 섞인다.
const plainName = name => name.normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, '');
export function chartNames(target, seats) {
  const listed = new Set((seats?.get(target.chartKey)?.people ?? []).map(person => person.name));
  return target.holders.filter(holder => listed.has(plainName(holder.name))).map(holder => holder.name);
}

// 사이트가 잠시 열리지 않으면 날마다 도는 정식 대조가 마지막으로 읽은 명단(data/official-rosters.json)과 견준다.
export const lastSeen = (target, rosters) => (rosters?.['north-korea']?.[target.chartKey] ?? rosters?.shared?.[target.id] ?? rosters?.local?.[target.id] ?? [])
  .map(entry => entry.split(':')[0]);

export function reportRow(target, feed, pages, chart = null, rosters = null) {
  const news = (feed.articles ?? []).filter(article => {
    const headline = article.title.replace(/\s+-\s+[^-]+$/, '');
    const text = squash(headline);
    return changeWords.test(headline) && target.terms.some(term => text.includes(squash(term))) && needsReview(target, headline);
  }).sort((a, b) => b.date - a.date).slice(0, 3);
  const rosterNames = new Map();
  const unavailable = [];
  for (const roster of target.rosters) {
    const page = pages.get(roster.url);
    if (!page?.text) { unavailable.push(roster.url); continue; }
    const body = pageWords(page.text).toLowerCase();
    const names = target.holders.filter(holder => [holder.name, holder.nativeName].filter(Boolean).some(name => {
      const escaped = name.normalize('NFKC').trim().toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(?:^|[^\\p{L}])${escaped}(?=$|[^\\p{L}])`, 'u').test(body);
    }));
    if (names.length) rosterNames.set(roster.url, names.map(holder => holder.name));
  }
  const seat = target.chartKey ? chartNames(target, chart?.seats) : [];
  if (seat.length) rosterNames.set(chart.url, seat);
  const closed = target.chartKey ? !chart : unavailable.length > 0;
  if (closed) {
    const seen = new Set(lastSeen(target, rosters));
    const names = target.holders.map(holder => holder.name).filter(name => seen.has(plainName(name)));
    if (names.length) rosterNames.set('(마지막 정식 대조 기록)', names);
  }
  const known = new Set([...rosterNames.values()].flat());
  const official = target.holders.length > 0 && target.holders.every(holder => known.has(holder.name));
  const status = news.length ? 'review' : feed.error ? 'search_error'
    : official ? 'official_names' : target.rosters.length ? 'official_review' : 'no_signal';
  const originalSources = target.holders.flatMap(holder => [...holder.term.sources, ...holder.term.verificationSources]);
  return { ...target, status, news, official, feedError: feed.error ?? '',
    rosterNames: [...rosterNames], unavailable, sourceLinks: [...new Set(originalSources.map(source => source.url))].slice(0, 4) };
}
