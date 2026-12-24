// 중앙행정기관(부·처·청)이 생기거나 없어졌다는 확정 보도를 찾는다. 지도에 건물이 필요하므로 데이터는 고치지 않고 알리기만 한다.
import { createHash } from 'node:crypto';
import { outletOf } from './appointment-autoapply.js';
import { cleanTitle } from './headline-match.js';

const ACT = /(신설|출범|승격|개청|폐지|해체)/;
const GONE = /폐지|해체/;
// 검토·추진 단계, 돌아보는 기사, 지방·대학·부서 이야기
const NOT_NOW = /추진|검토|촉구|발의|구상|논란|공약|계획|예고|예정|앞으로|앞두|주년|\d+\s?년[…,\s"“]|개월|달\s|하마평|전망|가능성|요구|반대|제안|주장|대학교|지방|시의회|도의회|\?|필요|에 따른|출범식 개최|환영|비판|우려|논의|미룰|수렴|토론|채비/;
// 신설·폐지는 확정됐다는 말이 함께 있어야 한다. 출범·승격·개청은 그 자체로 확정이다.
const DECIDED = /확정|통과|의결|공포|시행|출범|승격|개청/;
const REGION = /^(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주|수원|창원|청주|춘천|전주|의정부)/;
// 끝 글자만 같은 낱말
const NOT_AGENCY = /^(?:정부|부처|전담부처|범부처|지도부|본부|전담부|간부|내부|외부|일부|오늘부|신청|요청|시청|도청|구청|군청|교육청|[가-힣]*(?:정부|지도부|본부|지청|교육청|경찰청))$/;
const NAME = '[가-힣]{1,12}(?:부|처|청)';

export function agencyChangesIn(title) {
  if (!ACT.test(title) || !DECIDED.test(title) || NOT_NOW.test(title)) return [];
  const found = [];
  // '공소청·중수청 10월 2일 출범'처럼 나란히 적힌 이름은 뒤의 말을 함께 받는다.
  const pattern = new RegExp(`(?<![가-힣])(${NAME}(?:\\s*[·,]\\s*${NAME})*)(?:가|이|을|를|은|는)?\\s*(?:(?:공식|정식|오늘|\\d+월|\\d+일|\\(\\d+일\\)|확정)\\s*){0,3}(?:신설|출범|승격|개청|폐지|해체)`, 'g');
  for (const match of title.matchAll(pattern)) for (const name of match[1].split(/\s*[·,]\s*/)) {
    if (NOT_AGENCY.test(name) || REGION.test(name) || found.some(f => f.name === name)) continue;
    // '통계청, 국가데이터처 승격'의 앞 기관은 주어라 새 기관이 아니다.
    if (/승격/.test(match[0]) && !match[0].replace(/\s/g, '').includes(`${name}승격`)) continue;
    found.push({ name, kind: GONE.test(match[0]) ? 'gone' : 'new' });
  }
  return found;
}

const plain = value => value.replace(/\s/g, '');
// 줄인 이름: 성평등부 → 성평등가족부, 중수청 → 중대범죄수사청(약칭은 별칭에 있을 때)
function shortened(short, full) {
  if (short.at(-1) !== full.at(-1)) return false;
  let at = 0;
  for (const letter of short) { at = full.indexOf(letter, at) + 1; if (!at) return false; }
  return short[0] === full[0];
}

export function detectAgencyChanges(articles, catalog) {
  const byName = new Map();
  for (const article of articles) for (const { name, kind } of agencyChangesIn(cleanTitle(article.title))) {
    const key = `${kind} ${name}`;
    if (!byName.has(key)) byName.set(key, { name, kind, articles: [] });
    byName.get(key).articles.push(article);
  }
  const current = catalog.organizations.filter(o => !o.structureUntil);
  const names = o => [o.name, ...(o.aliases ?? [])].map(plain);
  const found = [...byName.values()].flatMap(({ name, kind, articles: hits }) => {
    if (new Set(hits.map(a => outletOf(a.title)).filter(Boolean)).size < 2) return [];
    const org = current.find(o => names(o).includes(name)) ?? (kind === 'new' ? current.find(o => /[부처청]$/.test(o.name) && !/지방|교육청/.test(o.name) && names(o).some(n => shortened(name, n))) : null);
    const heads = catalog.offices.filter(o => !o.structureUntil && (org ? o.organizationId === org.id : [o.title, ...(o.aliases ?? [])].map(plain).includes(`${name}장`)));
    // 통계청장처럼 새 직책의 별칭으로만 남은 옛 이름은 이미 고친 것이다.
    const settled = kind === 'new' ? org || heads.length : !org && !heads.some(o => plain(o.title) === `${name}장`);
    return settled ? [] : [{ name, kind, offices: heads.map(o => o.title), articles: hits.slice(0, 3) }];
  });
  return found.filter(f => !found.some(o => o !== f && o.kind === f.kind && o.name.length > f.name.length && shortened(f.name, o.name))).sort((a, b) => `${a.kind}${a.name}`.localeCompare(`${b.kind}${b.name}`, 'ko'));
}

export function renderAgencies(found) {
  const lines = found.map(f => `- **${f.name}**: ${f.kind === 'new' ? '새로 생겼다는 보도가 있으나 사이트에 없음' : `없어졌다는 보도가 있으나 사이트에 남아 있음 (${f.offices.join(', ') || '직책 없음'})`} `
    + f.articles.slice(0, 2).map(a => `[${a.title}](${a.link})`).join(', '));
  const fingerprint = createHash('sha256').update(found.map(f => `${f.kind} ${f.name}`).join('\n')).digest('hex').slice(0, 16);
  return {
    summary: `## 부처 신설·폐지 확인\n\n확인할 기관 ${found.length}곳\n${lines.length ? `\n${lines.join('\n')}\n` : ''}`,
    issue: found.length ? `중앙행정기관이 생기거나 없어졌다는 보도가 매체 두 곳 이상에서 확인됐습니다. 건물과 조직도가 함께 바뀌어야 하므로 자동으로 고치지 않았습니다.\n\n${lines.join('\n')}\n\n`
      + `사이트에 반영하면 이 이슈는 자동으로 닫힙니다.\n\n<!-- agency-changes:${fingerprint} -->\n` : null
  };
}
