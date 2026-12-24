// 통일부 북한정보포털 권력기구도와 등록된 북한 현직자를 대조한다. catalog는 고치지 않는다.
import { createHash } from 'node:crypto';
import { isNominee, portalNumbers } from '../src/roster-autoapply.js';

const BASE = 'https://nkinfo.unikorea.go.kr/nkp/pge/ps/';
export const CHART_URLS = { party: `${BASE}dang.do?menuId=PO009`, state: `${BASE}jung.do?menuId=PO009`, outer: `${BASE}kwak.do?menuId=PO009` };
const MIN_PEOPLE = 200;
const PAGE_NAMES = { party: '당', state: '정', outer: '외곽기구' };
const squash = value => value.normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, '');
const plain = html => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ').replace(/&middot;/g, '·').replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ').trim();
const uncomment = html => html.replace(/<!--[\s\S]*?-->/g, '');
const TOKEN = /<h3\b[^>]*>([\s\S]*?)<\/h3>|<span class="top"[^>]*>([\s\S]*?)<\/span>|<(p|span) class="(head|position|name)[^"]*"[^>]*>([\s\S]*?)<\/\3>|go_detail\((?:'|&#39;)(\d+)(?:'|&#39;)\)/g;

// 자리 이름은 '묶음/역할'이다. 예: 정치국/위원, 내각/육해운성
export function parseChart(pages, minimum = MIN_PEOPLE) {
  const seats = new Map();
  let total = 0;
  const add = (page, key, title, name, no, post) => {
    if (!seats.has(key)) seats.set(key, { title, post, page, people: [] });
    // '-'라고 적힌 공석은 사람 없는 자리로 남긴다.
    if (!squash(name)) return;
    seats.get(key).people.push({ name: squash(name), no });
    total++;
  };
  for (const page of ['party', 'state']) {
    let section = '', role = '', no = null;
    const before = total;
    for (const m of uncomment(pages[page]).matchAll(TOKEN)) {
      if (m[1] !== undefined || m[2] !== undefined) { section = plain(m[1] ?? m[2]); role = ''; no = null; }
      else if (m[6]) no = m[6];
      else if (m[4] !== 'name') { role = plain(m[5]); no = null; }
      else {
        // 총비서와 국무위원장은 '총비서(김정은)'처럼 한 줄로 적혀 있다.
        const inline = plain(m[5]).match(/^(총비서|위원장)\s*\((.+)\)$/);
        if (!inline && /[()]/.test(m[5])) continue;
        const post = inline ? inline[1] : /^부총리/.test(role) ? '부총리' : role;
        add(page, `${squash(section)}/${squash(post)}`, plain(`${section} ${post}`), inline ? inline[2] : plain(m[5]), no, plain(post));
        no = null;
      }
    }
    if (total === before) throw new Error(`${PAGE_NAMES[page]} 기구도에서 아무도 읽지 못했습니다. 페이지 구조를 확인하세요.`);
  }
  const before = total;
  for (const [, box] of uncomment(pages.outer).matchAll(/<div class="boxes[^"]*">\s*<p[^>]*>([\s\S]*?)<\/p>/g)) {
    const m = box.match(/^([\s\S]*)<strong>\s*(위원장|회장)\s+([\s\S]*?)<\/strong>/);
    if (m) add('outer', `외곽기구/${squash(plain(m[1]) + m[2])}`, `외곽기구 ${plain(m[1])} ${m[2]}`, plain(m[3]), null, plain(`${m[1]} ${m[2]}`));
  }
  if (total === before) throw new Error('외곽기구 기구도에서 아무도 읽지 못했습니다. 페이지 구조를 확인하세요.');
  // 페이지 구조가 바뀌어 일부만 읽은 결과를 '변동'으로 알리지 않는다.
  if (total < minimum) throw new Error(`기구도에서 ${total}명만 읽었습니다. 페이지 구조를 확인하세요.`);
  seats.session = latestAssemblySession(pages.state);
  return seats;
}

// 기구도가 반영했다고 적은 가장 최근 최고인민회의 날짜. 상임위원회 회의는 빼고 읽는다.
export function latestAssemblySession(html) {
  return [...plain(uncomment(html)).matchAll(/최고인민회의 제\d+기 제\d+차 회의\(\D?(\d{2})\.(\d{1,2})\.(\d{1,2})/g)]
    .map(([, y, m, d]) => `20${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`).sort().at(-1) ?? null;
}

const SEATS = {
  'nk-party-general-secretary': '조선노동당/총비서', 'nk-party-central-military-chair': '당중앙군사위원회/위원장',
  'nk-party-central-military-deputy': '당중앙군사위원회/부위원장', 'nk-party-central-military-member': '당중앙군사위원회/위원',
  'nk-party-politburo-standing': '정치국/상무위원', 'nk-party-politburo-member': '정치국/위원', 'nk-party-politburo-candidate': '정치국/후보위원',
  'nk-party-secretary': '비서국/비서', 'nk-wpk-organization-director': '전문부서/조직지도부',
  'nk-party-inspection-chair': '당중앙검사위원회/위원장', 'nk-party-inspection-vice': '당중앙검사위원회/부위원장', 'nk-party-inspection-member': '당중앙검사위원회/위원',
  'nk-state-affairs-chair': '국무위원회/위원장', 'nk-sac-first-vice-chair': '국무위원회/제1부위원장', 'nk-sac-vice-chair': '국무위원회/부위원장', 'nk-sac-member': '국무위원회/위원',
  'nk-defense-minister': '국방성/', 'nk-state-intelligence-director': '국가정보국/',
  'nk-sports-guidance-chair': '국가체육지도위원회/위원장', 'nk-sports-guidance-vice': '국가체육지도위원회/부위원장',
  'nk-spa-vice-chair': '최고인민회의/부의장', 'nk-spa-standing-chair': '최고인민회의상임위원회/위원장',
  'nk-spa-standing-secretary': '최고인민회의상임위원회/서기장', 'nk-spa-standing-member': '최고인민회의상임위원회/위원',
  'nk-spa-budget-chair': '예산위원회/위원장', 'nk-spa-budget-vice': '예산위원회/부위원장', 'nk-spa-budget-member': '예산위원회/위원',
  'nk-spa-legislation-chair': '법제위원회/위원장', 'nk-spa-legislation-vice': '법제위원회/부위원장', 'nk-spa-legislation-member': '법제위원회/위원',
  'nk-spa-foreign-chair': '외교위원회/위원장', 'nk-spa-foreign-vice': '외교위원회/부위원장', 'nk-spa-foreign-member': '외교위원회/위원',
  'nk-supreme-court-president': '최고재판소/소장', 'nk-supreme-prosecutor-general': '최고검찰소/소장',
  'nk-cabinet-premier': '내각/총리', 'nk-cabinet-first-vice-premier': '내각/제1부총리', 'nk-cabinet-vice-premier': '내각/부총리',
  'nk-mass-20': '외곽기구/조선천도교회중앙지도위원회중앙위원회위원장'
};
const CABINET = { 내각사무국장: '내각사무국', 제2경제위원장겸선박공업상: '제2경제위원회선박공업성', 국가과학기술위원장: '국가과학기술위원회',
  국가과학원장: '국가과학원', 중앙은행총재: '중앙은행', 중앙통계국장: '중앙통계국' };
// 기구도가 다른 자리와 겹쳐 적는 자리. 의장은 상임위원장이, 상임위 부위원장은 부의장이 겸한다.
const REPEATED = new Set(['최고인민회의/의장', '최고인민회의상임위원회/부위원장']);

export function chartSeat({ id, title, chartKey }) {
  if (chartKey) return chartKey;
  if (SEATS[id]) return SEATS[id];
  const name = squash(title);
  if (id.startsWith('nk-party-dept-')) return `전문부서/${name.replace(/^당/, '').replace(/장$/, '')}`;
  if (id.startsWith('nk-province-party-')) return `도직할시특별시당위원회/${squash(title.split(' ')[0])}`;
  if (id.startsWith('nk-province-people-')) return `도직할시특별시인민위원회/${squash(title.split(' ')[0])}`;
  if (id.startsWith('nk-cabinet-ministry-')) return `내각/${CABINET[name] ?? name.replace(/상$/, '성')}`;
  if (id.startsWith('nk-mass-')) return `외곽기구/${name}`;
  return null;
}

// 등록된 직책과 이어지는 기구도 자리. 자동 반영에 쓴다.
export const chartSeats = (seats, catalog) => catalog.offices.filter(o => o.id.startsWith('nk-') && !o.structureUntil).flatMap(office => {
  const key = chartSeat(office);
  const seat = key && seats.get(key);
  return seat ? [{ officeId: office.id, key, page: seat.page, people: seat.people }] : [];
});

// 기구도의 모든 자리(다른 자리와 겹쳐 적은 것과, 사람 없이 처음 보는 자리는 뺀다)
export function chartList(seats, catalog) {
  const own = catalog.offices.filter(o => o.id.startsWith('nk-'));
  const by = retired => new Map(own.filter(o => Boolean(o.structureUntil) === retired).map(o => [chartSeat(o), o]));
  const active = by(false), retired = by(true);
  return [...seats].filter(([key, seat]) => !REPEATED.has(key) && (seat.people.length || active.has(key)))
    .map(([key, seat]) => ({ key, title: seat.title, post: seat.post, page: seat.page, people: seat.people, office: active.get(key), retired: retired.get(key) }));
}

// '내각 우주공업성' → 우주공업상. 처음 보는 묶음이나 끝말을 모르는 이름은 정하지 않는다.
const HEADS = [[/공업성$|성$/, m => m.replace(/성$/, '상')], [/위원회$/, m => m.replace(/회$/, '장')], [/국$/, m => `${m}장`], [/은행$/, m => `${m} 총재`], [/원$/, m => `${m}장`]];
export function newChartOffice({ key, title, post: words, page }, catalog) {
  const [section, post] = [key.split('/')[0], key.slice(key.indexOf('/') + 1)];
  const siblings = catalog.offices.filter(o => o.id.startsWith('nk-') && !o.structureUntil && chartSeat(o)?.split('/')[0] === section);
  if (!siblings.length || !post) return null;
  const name = section === '내각' ? HEADS.find(([end]) => end.test(post))?.[1](words)
    : section === '전문부서' ? (/부$/.test(post) ? `당 ${words}장` : null)
      : section === '도직할시특별시당위원회' ? `${words} 당위원회 책임비서` : section === '도직할시특별시인민위원회' ? `${words} 인민위원회 위원장`
        : section === '외곽기구' ? words : title;
  if (!name) return null;
  const parents = new Set(siblings.map(o => o.parentId ?? null));
  return { id: `nk-chart-${page}`, organizationId: siblings[0].organizationId, title: name, ...(parents.size === 1 && !parents.has(null) ? { parentId: [...parents][0] } : {}), chartKey: key };
}

export function compareChart(seats, catalog) {
  const people = new Map(catalog.people.map(p => [p.id, p]));
  const numbers = portalNumbers(catalog);
  const findings = [];
  const matched = new Set(REPEATED);
  const numberOf = new Map();
  const sorted = list => list.map(p => p.name).sort().join();
  for (const office of catalog.offices.filter(o => o.id.startsWith('nk-') && !o.structureUntil)) {
    const terms = catalog.terms.filter(t => t.officeId === office.id && !t.endsOn);
    const key = chartSeat(office);
    const seat = key ? seats.get(key) : null;
    if (seat) matched.add(key);
    // 정치국처럼 묶음만 나타내는 항목은 사람이 없고 기구도 자리와도 이어지지 않는다.
    if (!seat?.people.length && !terms.length) continue;
    const current = terms.map(term => {
      const person = people.get(term.personId);
      const no = numbers.get(person.id) ?? null;
      return { name: squash(person.name), no, term };
    });
    const official = seat?.people ?? [];
    const finding = type => ({ type, key, title: office.title, official, catalog: current.map(({ name, no }) => ({ name, no })) });
    if (!seat) { findings.push(finding('unlisted')); continue; }
    if (sorted(official) !== sorted(current)) { findings.push(finding('changed')); continue; }
    // 이름이 같아도 포털의 인물 번호가 다르면 다른 사람이다. 사진이 없으면 그 사람의 다른 자리에 적힌 번호와 견준다.
    const mixed = [];
    for (const c of current) {
      const chartNo = official.find(o => o.name === c.name).no;
      if (!chartNo) continue;
      c.no ??= numberOf.get(c.term.personId) ?? null;
      if (c.no && c.no !== chartNo) mixed.push(c.name);
      if (!numberOf.has(c.term.personId)) numberOf.set(c.term.personId, chartNo);
    }
    if (mixed.length) {
      const only = list => list.filter(p => mixed.includes(p.name));
      const found = finding('identity');
      findings.push({ ...found, official: only(found.official), catalog: only(found.catalog) });
    }
    if (seats.session && current.some(({ term }) => isNominee(term) && term.appointmentAnnouncedOn < seats.session)) {
      findings.push({ ...finding('confirm'), session: seats.session });
    }
  }
  for (const [key, seat] of seats) if (!matched.has(key) && seat.people.length) findings.push({ type: 'missing', key, title: seat.title, official: seat.people, catalog: [] });
  return findings;
}

const names = (list, numbers = false) => list.length ? list.map(p => numbers && p.no ? `${p.name}(${p.no})` : p.name).join(', ') : '없음';
const describe = {
  changed: f => {
    const only = (a, b) => a.filter(p => !b.some(q => q.name === p.name));
    return `- **${f.title}**: 기구도에만 ${names(only(f.official, f.catalog))} / 사이트에만 ${names(only(f.catalog, f.official))}`;
  },
  missing: f => `- **${f.title}**: 기구도 ${names(f.official)} / 사이트에 직책 없음`,
  unlisted: f => `- **${f.title}**: 기구도에 없음 / 사이트 ${names(f.catalog)}`,
  identity: f => `- **${f.title}**: 이름은 같지만 인물 번호가 다름. 기구도 ${names(f.official, true)} / 사이트 ${names(f.catalog, true)}`,
  confirm: f => `- **${f.title}**: ${names(f.catalog)}은(는) 내정으로 적혀 있음. ${f.session} 최고인민회의 결과가 기구도에 반영됐으니 확정 여부 확인`
};

export function renderReport(findings, total) {
  const lines = findings.map(f => describe[f.type](f)).sort();
  const fingerprint = createHash('sha256').update(lines.join('\n')).digest('hex').slice(0, 16);
  return {
    fingerprint,
    summary: `## 북한 권력기구도 대조\n\n기구도 ${total}자리, 확인할 차이 ${lines.length}건\n\n${lines.join('\n')}\n`,
    issue: lines.length ? `통일부 북한정보포털 권력기구도([당](${CHART_URLS.party}), [정](${CHART_URLS.state}), [외곽기구](${CHART_URLS.outer}))와 사이트 데이터를 대조한 결과입니다. ` +
      `기구도에서 바뀐 자리는 자동으로 반영했고, 아래는 자동으로 정할 수 없어 남은 차이입니다.\n\n` +
      `${lines.join('\n')}\n\n기구도는 실제 인사보다 늦게 바뀔 수 있습니다. 차이가 모두 없어지면 이 이슈는 자동으로 닫힙니다.\n\n` +
      `<!-- north-korea-chart:${fingerprint} -->\n` : null
  };
}
