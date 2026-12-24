// 사진 파일이 취임일보다 먼저 만들어졌는지 본다. 기관 누리집이 전임자 사진을 그대로 두는 일이 있기 때문이다.
// 날짜가 앞서도 본인 사진일 수 있으므로 막거나 고치지 않고, 사람이 볼 목록만 만든다.
const lastDay = (year, month) => new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);

/** 사진 주소에 적힌 날짜. 달까지만 있으면 그달 말일로 보아 괜한 의심을 줄인다. */
export function dateInUrl(url, today) {
  const path = decodeURI(new URL(url).pathname);
  const found = [];
  for (const pattern of [/(?<!\d)(20[0-2]\d)(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])/g, /(?<!\d)(20[0-2]\d)([/._-]?)(0[1-9]|1[0-2])[/._-](0[1-9]|[12]\d|3[01])(?!\d)/g])
    for (const match of path.matchAll(pattern)) found.push([match[1], ...match.slice(-2)].join('-'));
  if (!found.length) for (const [, y, m] of path.matchAll(/\/(20[0-2]\d)\/?(0[1-9]|1[0-2])(?=\/)/g)) found.push(lastDay(+y, +m));
  return found.filter(date => date <= today && !Number.isNaN(Date.parse(date))).sort()[0] ?? null;
}

// '2025'나 '2025-03'처럼 덜 적힌 날짜는 그 기간의 마지막 날로 본다.
export const wholeDay = date => !date ? null : date.length === 4 ? `${date}-12-31` : date.length === 7 ? lastDay(+date.slice(0, 4), +date.slice(5)) : date.slice(0, 10);
const startOf = term => term.startsOn ?? term.appointmentAnnouncedOn ?? null;
// 지방선거로 뽑힌 임기: 민선 8기는 2022년 7월, 9기는 2026년 7월에 시작했다. 경력과 위키백과에서 지금까지 이어진 첫 임기를 찾는다.
const electedStart = round => `${1994 + (round - 1) * 4 + (round === 1 ? 1 : 0)}-07-01`;
function firstElected(person, title, startsOn, elected) {
  if (startsOn !== electedStart(9)) return startsOn;
  const rounds = new Set(elected.get(`${title} ${person.name}`));
  for (const { title: post } of person.bio?.career ?? []) {
    const [, listed, place] = /^민선 ([\d·]+)기 (.+)$/.exec(post) ?? [];
    if (listed && title.endsWith(place.trim())) for (const round of listed.split('·')) rounds.add(+round);
  }
  let first = 9;
  while (rounds.has(first - 1)) first--;
  return electedStart(first);
}
/** 위키백과 기초지방자치단체장 명단 → '직책 이름'마다 맡았던 민선 기수 */
export function electedRounds(wikitext) {
  const row = /^\| *\[\[([^\]|]+)[^\]]*\]\].*\|\| *\[\[(?:[^\]|]+\|)?([^\]|]+)\]\] *\|\|.*?민선 ([\d·]+)기/;
  return new Map(wikitext.split('\n').map(line => row.exec(line)).filter(Boolean)
    .map(([, office, name, rounds]) => [`${office} ${name}`, rounds.split('·').map(Number)]));
}
/** 위키미디어 공용의 파일 이름. 촬영일을 물어볼 때 쓴다. */
export function commonsFile(url) {
  const [, name] = /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/(?:thumb\/)?\w\/\w\w\/([^/?]+)/.exec(url) ?? [];
  return name ? `File:${decodeURIComponent(name).replaceAll('_', ' ')}` : null;
}
const daysBetween = (from, to) => (Date.parse(to) - Date.parse(from)) / 86_400_000;
const settling = 31;   // 새 사람의 사진은 취임을 앞두고 미리 올라오기도 한다
// 기관이 스스로 올린 사진인지. 언론·위키미디어 사진은 설명에 이름이 있어 취임 전 사진이어도 대개 본인이다.
const ownSite = url => /\.(?:go|or)\.kr$|\.gov$/.test(new URL(url).hostname);

/** modified: 사진 주소 → 파일이 올라온 날(YYYY-MM-DD). only: 볼 사람의 id 묶음(없으면 모두). elected: electedRounds의 결과 */
export function comparePhotoDates(catalog, modified, today, only = null, elected = new Map()) {
  const offices = new Map(catalog.offices.map(o => [o.id, o])), organizations = new Map(catalog.organizations.map(o => [o.id, o.name]));
  const sources = new Map(catalog.sources.map(s => [s.id, s.url]));
  const result = { suspect: [], earlier: [], unknown: [], noStart: [], fine: 0 };
  for (const person of catalog.people) {
    if (!person.photo || (only && !only.has(person.id))) continue;
    const terms = catalog.terms.filter(term => term.personId === person.id);
    const current = terms.filter(term => !term.endsOn);
    if (!current.length) continue;
    // 겸직이면 먼저 맡은 자리를, 연임이면 첫 취임일을 기준으로 한다.
    const starts = current.map(term => ({ term, startsOn: startOf(term)
      && terms.filter(t => t.officeId === term.officeId).map(startOf).filter(Boolean).sort()[0] }));
    const { term, startsOn: began } = starts.filter(s => s.startsOn).sort((a, b) => a.startsOn.localeCompare(b.startsOn))[0] ?? starts[0];
    const { url, capturedOn } = person.photo, office = offices.get(term.officeId), organization = organizations.get(office?.organizationId) ?? '';
    const title = office?.title ?? '', startsOn = began && firstElected(person, title, began, elected);
    const takenOn = [wholeDay(capturedOn), dateInUrl(url, today), modified.get(url)].filter(Boolean).sort()[0] ?? null;
    const row = { id: person.id, name: person.name, office: title.includes(organization) ? title : `${organization} ${title}`,
      startsOn, takenOn, url, page: sources.get(person.photo.sourceId) ?? null };
    if (!startsOn) result.noStart.push(row);
    else if (!takenOn) result.unknown.push(row);
    else if (takenOn >= startsOn) result.fine++;
    else result[ownSite(url) && daysBetween(takenOn, startsOn) > settling ? 'suspect' : 'earlier'].push(row);
  }
  for (const rows of [result.suspect, result.earlier, result.noStart]) rows.sort((a, b) => (a.takenOn ?? '9').localeCompare(b.takenOn ?? '9'));
  return result;
}

/** 견줄 자료(before)에 없던 사진을 가진 사람들 */
export function changedPhotos(before, after) {
  const known = new Map(before.people.map(person => [person.id, person.photo?.url]));
  return new Set(after.people.filter(({ id, photo }) => photo && known.get(id) !== photo.url).map(({ id }) => id));
}

export function renderPhotoReport({ suspect, earlier, unknown, noStart, fine }) {
  const line = row => `- ${row.name} (${row.office}): 사진 ${row.takenOn ?? '날짜 미확인'} / 취임 ${row.startsOn ?? '미확인'}\n  사진 ${row.url}${row.page ? `\n  출처 ${row.page}` : ''}`;
  const part = (title, rows) => `\n## ${title}: ${rows.length}명\n${rows.map(line).join('\n')}${rows.length ? '\n' : ''}`;
  return `# 인물 사진 날짜 검사\n\n취임 뒤 사진 ${fine}명\n`
    + part('먼저 확인: 기관 누리집 사진인데 취임 한 달 이상 전 파일', suspect) + part('참고: 취임 전 언론·위키미디어 사진과 취임 직전 기관 사진', earlier)
    + part('사진 날짜 미확인', unknown) + part('취임일을 몰라 비교하지 못함 (오래된 사진부터)', noStart);
}
