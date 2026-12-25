// 직위마다 사람이 바뀌었을 때 자동으로 고칠 방법이 있는지 센다. '최신 정보 확인' 창과 결과표에 쓴다.
import { officeTargets } from '../src/extended-autoapply.js';
import { SHARED_SEATS } from '../src/shared-seats.js';
import { chartSeat } from './north-korea-chart.js';

const ACTING = /(?:권한|직무)대행$/;
export function automationMethods(catalog, { rosters, foreign, pages, seen }) {
  const news = new Set(officeTargets(catalog).map(t => t.officeId));
  const abroad = new Set(foreign.map(o => o.officeId));
  const chart = new Set(Object.keys(rosters['north-korea'])), staff = new Set(Object.keys(rosters.secretariat));
  const paged = new Set(pages.filter(p => p.officeIds.length === 1 && seen[p.url]).map(p => p.officeIds[0]));
  const orgs = new Map(catalog.organizations.map(o => [o.id, o]));
  const open = Map.groupBy(catalog.terms.filter(t => !t.endsOn), t => t.officeId);
  const result = { total: 0, official: 0, news: 0, manual: [] };
  for (const office of catalog.offices.filter(o => !o.structureUntil)) {
    const org = orgs.get(office.organizationId);
    result.total++;
    if (office.id.startsWith('nk-') ? chart.has(chartSeat(office)) : staff.has(office.title) && org?.id === 'executive' || abroad.has(office.id) || paged.has(office.id) || SHARED_SEATS.some(s => s.officeId === office.id) || rosters.local?.[office.id]) result.official++;
    // 대행과 정당 대표는 뉴스의 대행·지도부 판정이 따로 맡는다.
    else if (news.has(office.id) || ACTING.test(office.title) || (org?.kind === 'party' && org.country !== 'KP' && office.title === '당대표')) result.news++;
    else {
      const holders = open.get(office.id)?.length ?? 0;
      result.manual.push({ title: office.title.includes(org.name) ? office.title : `${org.name} ${office.title}`.replace(/^국회 · 입법부 |^사법부 /, ''),
        reason: holders > 1 ? `여러 명(${holders}명)이 함께 올라 있어 누구 자리가 바뀌었는지 알 수 없음` : '기구 이름만 올라 있고 맡은 사람이 등록되지 않음' });
    }
  }
  return result;
}
