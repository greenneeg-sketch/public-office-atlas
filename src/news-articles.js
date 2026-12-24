// '공직 인물 뉴스'의 기사를 등록된 인사 자료로 만든다. 정해진 문장 틀에 확인된 사실만 넣고, 추정이나 평가는 쓰지 않는다.
import { cleanTitle, servingIn } from './headline-match.js';

export const SECTIONS = ['정부', '국회', '사법', '지방', '북한·해외'];
const KIND_SECTION = { legislature: '국회', party: '국회', 'party-group': '국회', 'committee-group': '국회', judiciary: '사법', 'constitutional-court': '사법',
  'local-government-group': '지방', 'local-government': '지방', 'local-council': '지방', 'education-office': '지방' };
const DAY = 86_400_000;
const before = (date, days) => new Date(Date.parse(date) - days * DAY).toISOString().slice(0, 10);
export const koreanDate = date => { const [, month, day] = date.split('-').map(Number); return day ? `${month}월 ${day}일` : `${month}월`; };
const startOf = term => term.startsOn ?? term.appointmentAnnouncedOn;
const ACTING = /\s*(?:직무|권한)대행$/;

const sectionOf = org => (org?.country && org.country !== 'KR' ? '북한·해외' : /법원/.test(org?.name ?? '') ? '사법' : KIND_SECTION[org?.kind] ?? '정부');

// '차관', '제1차관'처럼 기관 이름이 없으면 붙인다.
function fullTitle(office, org) {
  const title = office.title.replace(/\s*\(.*\)$/, '');
  const name = org?.country === 'KP' && /^(?:부?위원장|위원|총리|부총리)$/.test(title) ? `북한 ${org.name} ${title}` : null;
  return name ?? (org?.kind === 'ministry' && /^(?:제\d)?차관(?:보)?$/.test(title) ? `${org.name} ${title}` : title);
}
function weightOf(title) {
  if (/(?:직무|권한)대행$/.test(title)) return 1;
  if (/장관$|^국무총리$|^대통령$|^대법원장$|^헌법재판소장$|^국회의장$|^감사원장$|^국가정보원장$|^검찰총장$/.test(title)) return 3;
  return /차관$|참모총장$|합동참모의장$|청장$|위원장$|실장$|수석/.test(title) ? 2 : 1;
}

const listed = names => (names.length > 3 ? `${names.slice(0, 3).join('·')} 등` : names.join('·'));

export function articlesFrom(catalog, { today, days = 45 }) {
  const orgs = new Map(catalog.organizations.map(o => [o.id, o])), offices = new Map(catalog.offices.map(o => [o.id, o]));
  const people = new Map(catalog.people.map(p => [p.id, p])), sources = new Map(catalog.sources.map(s => [s.id, s]));
  const since = before(today, days);
  const byOffice = Map.groupBy(catalog.terms, t => t.officeId);

  const events = catalog.terms.flatMap(term => {
    const date = startOf(term), office = offices.get(term.officeId), person = people.get(term.personId);
    if (!date || date.length < 10 || date < since || date > today || !office || !person) return [];
    const org = orgs.get(office.organizationId), title = fullTitle(office, org), others = byOffice.get(term.officeId).filter(t => t !== term);
    // 여러 명이 함께 맡는 자리는 누구의 후임인지 알 수 없다.
    const shared = others.some(t => t.personId !== term.personId && (!t.endsOn || t.endsOn > date));
    const left = shared ? null : others.filter(t => t.personId !== term.personId && t.endsOn && t.endsOn <= date && t.endsOn >= before(date, 60))
      .sort((a, b) => b.endsOn.localeCompare(a.endsOn))[0];
    return [{ term, date, office, person, org, title, previous: left ? people.get(left.personId) : null, nominated: /내정/.test(term.label ?? '') }];
  });

  const evidence = list => [...new Map(list.flatMap(e => e.term.sourceIds ?? []).map(id => sources.get(id)).filter(s => s?.url).map(s => [s.url, s])).values()];
  // 묶음 기사는 조직도에서 앞에 있는 자리부터 적는다.
  const rank = new Map(catalog.offices.map((o, i) => [o.id, i]));
  events.sort((a, b) => rank.get(a.office.id) - rank.get(b.office.id));
  const groups = Map.groupBy(events, e => `${e.date} ${e.org?.id}`);
  const articles = [...groups.values()].flatMap(group => {
    const names = [...new Set(group.map(e => e.person.id))];
    if (names.length < 4) return group.map(single);
    const { date, org } = group[0], nominated = group.every(e => e.nominated);
    const members = names.map(id => { const own = group.filter(e => e.person.id === id); return { person: own[0].person, titles: own.map(e => e.title) }; });
    const place = org.country === 'KP' ? `북한 ${org.name}` : org.name;
    return [{ id: `${date}-${org.id}`, date, section: sectionOf(org), org: org.name, weight: 1, person: members[0].person, previous: null, members,
      headline: `${place} ${names.length}명 ${nominated ? '내정' : '인사'}, ${members[0].titles[0].replace(`${place} `, '')}에 ${members[0].person.name}`,
      body: [`${place}에서 ${koreanDate(date)}자로 ${nominated ? `${names.length}명이 내정됐다` : `${names.length}명의 자리가 바뀌었다`}. ${listed(members.map(m => m.person.name))}이 포함됐다.`],
      note: org.country === 'KP' ? '통일부 자료와 국내 보도를 바탕으로 했으며, 통일부가 추정한 내용이 들어 있을 수 있다.' : null, sources: evidence(group) }];
  });

  function single(e) {
    const { term, date, person, org, title, previous, nominated } = e, acting = ACTING.test(title);
    const body = [nominated ? `${person.name}이 ${title}에 내정됐다고 ${koreanDate(date)} 보도됐다. 정식 임명은 아직 확인되지 않았다.`.replace(/^(.+?)이 /, (m, n) => `${withParticle(n, '이', '가')} `)
      : term.startsOn ? `${withParticle(person.name, '이', '가')} ${koreanDate(date)}부터 ${withParticle(title, '을', '를')} 맡고 있다.`
        : `${person.name} ${title}의 임명이 ${koreanDate(date)} 발표됐다.`];
    if (previous) body.push(`전임은 ${previous.name}이다.`.replace(`${previous.name}이다`, withParticle(previous.name, '이다', '다')));
    return { id: `${date}-${term.officeId}-${person.id}`, date, section: sectionOf(org), org: org?.id === 'executive' && /비서관$|수석$/.test(title) ? '대통령비서실' : org?.name ?? '', weight: weightOf(title), person, title, previous, members: null, acting,
      headline: `${title}에 ${person.name}${nominated ? ' 내정' : ''}`, body, note: null, sources: evidence([e]) };
  }
  return articles.sort((a, b) => b.date.localeCompare(a.date) || b.weight - a.weight || a.headline.localeCompare(b.headline, 'ko'));
}

export function withParticle(word, closed, open) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return `${word}${code >= 0 && code <= 11171 && code % 28 ? closed : open}`;
}

/** 머리기사: 가장 최근 국내 인사에서 열흘 안의 것 가운데 가장 무거운 자리 */
export function leadOf(articles) {
  const domestic = articles.filter(a => a.section !== '북한·해외');
  const pool = domestic.length ? domestic : articles;
  if (!pool.length) return null;
  const since = before(pool.reduce((max, a) => (a.date > max ? a.date : max), ''), 10);
  return pool.filter(a => a.date >= since).sort((a, b) => b.weight - a.weight || b.date.localeCompare(a.date))[0];
}

/** 비어 있거나 다른 사람이 대신 맡고 있는 자리 */
export function openSeats(catalog) {
  const people = new Map(catalog.people.map(p => [p.id, p])), orgs = new Map(catalog.organizations.map(o => [o.id, o]));
  const holder = id => { const term = catalog.terms.find(t => t.officeId === id && !t.endsOn); return term ? people.get(term.personId) : null; };
  const seats = new Map();
  for (const office of catalog.offices.filter(o => o.vacant)) seats.set(fullTitle(office, orgs.get(office.organizationId)), { acting: null, since: null });
  for (const office of catalog.offices.filter(o => ACTING.test(o.title))) {
    const acting = holder(office.id);
    if (acting) seats.set(office.title.replace(ACTING, ''), { acting });
  }
  return [...seats].map(([title, seat]) => ({ title, acting: seat.acting })).sort((a, b) => weightOf(b.title) - weightOf(a.title) || a.title.localeCompare(b.title, 'ko'));
}

const EVENT = /취임|임명|발탁|선출|당선|이임|퇴임|사임|사의|면직|보임/;
// 의혹이나 의견을 담은 기사는 인사 소식으로 싣지 않는다.
const SKIP = /논란|의혹|파문|비판|규탄|고발|고소|수사|기소|징계|무효|[12]심|탄핵|철회|요구|촉구|반발|하마평|\?|？|사설|칼럼|기고|시론|데스크|오피니언|시평|만평|기자수첩|인터뷰|포토|환영사|축사|부쳐|남긴|청구서|지지율|성과|주년|개월|100일/;

/** 앞서 실은 보도에 새로 찾은 기사를 더해 다시 고른다. 이레가 지났거나 그 사이 물러난 사람의 보도는 빠진다. */
export function refreshPress(previous, articles, targets, now) {
  const kept = previous.map(p => ({ title: `${p.title} - ${p.outlet}`, link: p.link, date: new Date(p.date) }));
  const recent = [...kept, ...articles.map(a => ({ ...a, date: new Date(a.date) }))].filter(a => now - a.date < 7 * DAY && a.date <= now);
  return pickPress(recent, targets);
}

/** 등록된 현직자의 인사 소식만 고른다. 옛 기사가 새 날짜로 나와도 지금 현직자가 아니면 빠진다. */
export function pickPress(articles, targets, limit = 14) {
  const picked = [];
  for (const article of [...articles].sort((a, b) => b.date - a.date)) {
    const title = cleanTitle(article.title), outlet = article.title.split(' - ').at(-1).trim();
    if (!EVENT.test(title) || SKIP.test(article.title)) continue;
    const target = targets.find(t => t.holderName && title.includes(t.holderName) && servingIn(title, t.keywords, t.holderName));
    if (!target || picked.some(p => p.title === title) || picked.filter(p => p.officeId === target.officeId).length) continue;
    picked.push({ title, outlet, link: article.link, date: article.date.toISOString(), officeId: target.officeId });
    if (picked.length === limit) break;
  }
  return picked;
}
