// 기초자치단체장·교육감·법원장·시도의회 의장·정당 지도부 변동의 자동 반영 판정.
// 기존 장관급 자동 반영과 같은 엄격함: 확정 표현 + 서로 다른 매체 2곳 이상,
// 직책(지역 포함)이 정확히 일치할 때만 반영하고, 애매하면 반영하지 않는다
// (애매한 건은 인사 검토 이슈가 잡는다).
import { outletOf } from './appointment-autoapply.js';

const NOT_YET = ['사의', '검토', '전망', '예정', '촉구', '요구', '후보', '출마', '경선', '가능성', '논란', '반대', '철회'];
const NAME_STOP = new Set(['대통령', '시장', '군수', '구청장', '교육감', '법원장', '의장', '시의회', '도의회', '당대표', '원내대표', '후보', '신임', '후임', '전임', '현직', '차기', '권한대행', '직무대행', '부시장', '부군수', '부구청장', '선거', '보궐선거', '당선', '취임', '선출', '보임', '임명', '사임', '사퇴', '정기인사', '인사', '발표', '확정', '최종', '유력', '거론', '물망', '압축', '검토', '추진', '논란', '반대', '찬성', '여당', '야당', '국회', '정부', '대법원', '법원', '정당', '지도부', '최고위원', '사무총장', '정책위의장', '비상대책위원장', '위원장', '대표', '의원', '총리', '장관', '청장', '원장', '본부장', '실장', '국장', '과장', '팀장', '소장', '처장', '차장', '부장', '단장', '센터장', '지사', '도지사', '특별시장', '광역시장', '자치시장', '통합특별시장', '맡아', '맡는', '맡게', '지정', '수행', '대행', '체제', '전환', '돌입']);

const kstDate = date => new Date(date.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
const shiftDay = (iso, days) => {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const cleanTitle = title => title.replace(/\s+-\s+[^-]+$/, '').trim();
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// 자동 반영 대상 직책: 기초자치단체장, 법원장(대법원장 제외), 시도교육감, 시도의회 의장.
export function officeTargets(catalog) {
  const targets = [];
  for (const office of catalog.offices) {
    const aliases = office.aliases ?? [];
    const isLocalHead = aliases.includes('기초자치단체장');
    const isCourtChief = /법원장$/.test(office.title) && office.title !== '대법원장';
    const isSuperintendent = /교육감$/.test(office.title);
    const isCouncilChair = /의회 의장$/.test(office.title);
    if (!isLocalHead && !isCourtChief && !isSuperintendent && !isCouncilChair) continue;
    const term = catalog.terms.find(t => t.officeId === office.id && !t.endsOn);
    const holder = term ? catalog.people.find(p => p.id === term.personId) : null;
    // 제목에서 쓸 수 있는 직책 표기: 정식 명칭 + 지역이 붙은 별칭만
    // ('군수'·'지방법원장' 같은 일반 명칭은 지역 혼동 위험이라 제외)
    const keywords = [office.title, ...aliases.filter(a =>
      a.length > 3 && /(시장|군수|구청장|법원장|지법장|교육감|의회 의장)$/.test(a))];
    targets.push({
      officeId: office.id, title: office.title, keywords: [...new Set(keywords)],
      holderName: holder?.name ?? null, vacant: Boolean(office.vacant) || !term,
      kind: isLocalHead ? 'local-head' : isCourtChief ? 'court-chief' : isCouncilChair ? 'council-chair' : 'superintendent'
    });
  }
  return targets;
}

function twoOutlets(hits) {
  const outlets = new Set(hits.map(a => outletOf(a.title)).filter(Boolean));
  return hits.length >= 2 && outlets.size >= 2;
}

// 사임·별세·직무정지 등 현직 이탈 확정 판정.
// '사의 표명' 단계는 반영하지 않는다.
const VACANCY = [
  { type: 'suspension', words: ['직무정지', '직무 정지'] },
  { type: 'death', words: ['별세', '사망', '숨져', '숨진', '타계'] },
  { type: 'resignation', words: ['사임했다', '사퇴했다', '사임서 수리', '직을 사임', '직을 사퇴', '당선무효', '직 상실', '직을 잃'] }
];

export function detectVacancies(articles, targets) {
  const found = [];
  for (const target of targets) {
    if (!target.holderName || target.vacant) continue;
    for (const { type, words } of VACANCY) {
      const hits = articles.filter(a => {
        const t = cleanTitle(a.title);
        return t.includes(target.holderName)
          && target.keywords.some(k => t.includes(k))
          && words.some(w => t.includes(w))
          && !NOT_YET.some(w => t.includes(w));
      });
      if (!twoOutlets(hits)) continue;
      const latest = hits.reduce((a, b) => (a.date > b.date ? a : b));
      found.push({
        type, officeId: target.officeId, title: target.title, name: target.holderName,
        effectiveOn: kstDate(latest.date), articles: hits.slice(0, 3)
      });
      break;
    }
  }
  return found;
}

// 후임 확정 판정: "수원시장에 홍길동 당선/취임", "홍길동, 서울중앙지방법원장 보임" 등.
// 이름 추출 패턴이 정확히 맞고 같은 이름이 매체 2곳 이상에서 확인될 때만.
const SUCCESSOR_VERBS = ['당선', '취임', '보임', '선출', '임명'];

export function detectSuccessors(articles, targets) {
  const found = [];
  for (const target of targets) {
    const byName = new Map();
    for (const a of articles) {
      const t = cleanTitle(a.title);
      if (NOT_YET.some(w => t.includes(w))) continue;
      if (!SUCCESSOR_VERBS.some(v => t.includes(v))) continue;
      for (const kw of target.keywords) {
        const e = esc(kw);
        const candidates = [
          t.match(new RegExp(`${e}(?:에|으로|로)?\\s*([가-힣]{2,4})(?:이|가)?\\s*(?:당선|취임|보임|선출|임명)`))?.[1],
          t.match(new RegExp(`([가-힣]{2,4})(?:이|가|,)?\\s*(?:신임\\s*)?${e}(?:에|으로|로)?\\s*(?:당선|취임|보임|선출|임명)`))?.[1],
          t.match(new RegExp(`${e}\\s*보궐선거[^가-힣]*([가-힣]{2,4})\\s*(?:당선|취임)`))?.[1]
        ].filter(n => n && !NAME_STOP.has(n) && !/(안|자|회|급|설|론|측)$/.test(n));
        if (!candidates.length) continue;
        const name = candidates[0];
        if (name === target.holderName) continue;
        if (!byName.has(name)) byName.set(name, []);
        byName.get(name).push(a);
        break;
      }
    }
    // 이름이 둘 이상 경합하면 애매하므로 반영하지 않는다
    const confirmed = [...byName.entries()].filter(([, hits]) => twoOutlets(hits));
    if (confirmed.length !== 1) continue;
    const [name, hits] = confirmed[0];
    const latest = hits.reduce((a, b) => (a.date > b.date ? a : b));
    const party = ['더불어민주당', '국민의힘', '조국혁신당', '진보당', '개혁신당', '기본소득당', '사회민주당', '무소속']
      .find(p => hits.some(a => a.title.includes(p)));
    found.push({
      type: 'successor', officeId: target.officeId, title: target.title, name,
      startsOn: kstDate(latest.date), party: party ?? null, articles: hits.slice(0, 3)
    });
  }
  return found;
}

// 권한대행 지정 판정: "수원시장 권한대행에 홍길동", "홍길동, 수원시장 권한대행 맡아"
export function detectActing(articles, targets) {
  const found = [];
  for (const target of targets) {
    const byName = new Map();
    for (const a of articles) {
      const t = cleanTitle(a.title);
      if (!t.includes('권한대행') && !t.includes('직무대행')) continue;
      if (NOT_YET.some(w => t.includes(w))) continue;
      for (const kw of target.keywords) {
        const e = esc(kw);
        const candidates = [
          t.match(new RegExp(`${e}\\s*(?:권한대행|직무대행)(?:에|으로|로)?\\s*([가-힣]{2,4})`))?.[1],
          t.match(new RegExp(`([가-힣]{2,4})(?:이|가|,)?\\s*${e}\\s*(?:권한대행|직무대행)`))?.[1]
        ].filter(n => n && !NAME_STOP.has(n) && !/(부시장|부군수|부구청장|시장|군수|구청장)$/.test(n));
        if (!candidates.length) continue;
        const name = candidates[0];
        if (name === target.holderName) continue;
        if (!byName.has(name)) byName.set(name, []);
        byName.get(name).push(a);
        break;
      }
    }
    const confirmed = [...byName.entries()].filter(([, hits]) => twoOutlets(hits));
    if (confirmed.length !== 1) continue;
    const [name, hits] = confirmed[0];
    const latest = hits.reduce((a, b) => (a.date > b.date ? a : b));
    found.push({
      type: 'acting', officeId: target.officeId, title: target.title, name,
      startsOn: kstDate(latest.date), articles: hits.slice(0, 3)
    });
  }
  return found;
}

function addSource(catalog, change, label) {
  const sourceId = `auto-${change.officeId}-${change.effectiveOn ?? change.startsOn}`;
  if (!catalog.sources.some(s => s.id === sourceId)) {
    catalog.sources.push({
      id: sourceId,
      title: `${change.title} ${change.name} ${label} 보도 (자동 반영)`,
      url: change.articles[0].link,
      datedOn: change.effectiveOn ?? change.startsOn
    });
  }
  return sourceId;
}

// 동명이인 방지: 같은 이름이 여럿이면 해당 직책을 맡았던 사람만 재사용하고,
// 아니면 새 인물로 만든다. 이름이 유일하면 그 사람을 재사용한다.
function resolvePerson(catalog, officeId, name, startsOn) {
  const sameName = catalog.people.filter(p => p.name === name);
  const pastHolder = sameName.find(p =>
    catalog.terms.some(t => t.officeId === officeId && t.personId === p.id));
  if (pastHolder) return pastHolder;
  if (sameName.length === 1) return sameName[0];
  const person = {
    id: `auto-${officeId}-${startsOn.replaceAll('-', '')}-holder`,
    name, relatedSourceIds: []
  };
  if (!catalog.people.some(p => p.id === person.id)) catalog.people.push(person);
  return catalog.people.find(p => p.id === person.id);
}

export function applyVacancy(catalog, change) {
  const sourceId = addSource(catalog, change,
    change.type === 'death' ? '별세' : change.type === 'suspension' ? '직무정지' : '사임');
  const term = catalog.terms.find(t => t.officeId === change.officeId && !t.endsOn);
  if (!term) return false;
  if (change.type === 'suspension') {
    term.status = { label: '직무정지', startsOn: change.effectiveOn, sourceIds: [sourceId] };
    term.lastVerifiedOn = change.effectiveOn;
    return true;
  }
  // 재임 종료일(포함)은 이탈 효력일 전날
  term.endsOn = shiftDay(change.effectiveOn, -1);
  term.lastVerifiedOn = change.effectiveOn;
  term.verificationSourceIds = [...new Set([...(term.verificationSourceIds ?? []), sourceId])];
  const office = catalog.offices.find(o => o.id === change.officeId);
  if (office) { office.vacant = true; office.asOf = change.effectiveOn; }
  return true;
}

export function applySuccessor(catalog, change) {
  const sourceId = addSource(catalog, change, '취임 확정');
  const person = resolvePerson(catalog, change.officeId, change.name, change.startsOn);
  person.relatedSourceIds = [...new Set([...(person.relatedSourceIds ?? []), sourceId])];
  const endsOn = shiftDay(change.startsOn, -1);
  for (const t of catalog.terms) {
    const isActing = t.officeId === `${change.officeId}-acting`;
    if ((t.officeId === change.officeId || isActing) && !t.endsOn && t.personId !== person.id) {
      t.endsOn = endsOn;
      t.lastVerifiedOn = change.startsOn;
      t.verificationSourceIds = [...new Set([...(t.verificationSourceIds ?? []), sourceId])];
    }
  }
  if (!catalog.terms.some(t => t.officeId === change.officeId && t.personId === person.id && !t.endsOn)) {
    catalog.terms.push({
      officeId: change.officeId, personId: person.id,
      appointmentAnnouncedOn: change.startsOn,
      startsOn: change.startsOn, endsOn: null,
      lastVerifiedOn: change.startsOn,
      ...(change.party ? { label: change.party } : {}),
      sourceIds: [sourceId], verificationSourceIds: []
    });
  }
  const office = catalog.offices.find(o => o.id === change.officeId);
  if (office) { delete office.vacant; office.asOf = change.startsOn; }
  return person;
}

export function applyActing(catalog, change) {
  const sourceId = addSource(catalog, change, '권한대행');
  const actingId = `${change.officeId}-acting`;
  const base = catalog.offices.find(o => o.id === change.officeId);
  if (!catalog.offices.some(o => o.id === actingId)) {
    catalog.offices.push({
      id: actingId, organizationId: base?.organizationId, title: `${change.title} 권한대행`,
      country: 'KR', parentId: null, asOf: change.startsOn
    });
  }
  const person = resolvePerson(catalog, actingId, change.name, change.startsOn);
  person.relatedSourceIds = [...new Set([...(person.relatedSourceIds ?? []), sourceId])];
  if (!catalog.terms.some(t => t.officeId === actingId && t.personId === person.id && !t.endsOn)) {
    catalog.terms.push({
      officeId: actingId, personId: person.id,
      startsOn: change.startsOn, endsOn: null, lastVerifiedOn: change.startsOn,
      sourceIds: [sourceId], verificationSourceIds: []
    });
  }
  return person;
}

// 정당 지도부: assembly-members.json leadership.parties의 기존 직책만 교체한다.
// "더불어민주당 당대표에 홍길동 선출"처럼 정당+직책+이름이 정확히 맞을 때만.
export function detectPartyLeadership(articles, assembly) {
  const found = [];
  const parties = assembly.leadership?.parties ?? {};
  for (const [party, roles] of Object.entries(parties)) {
    for (const role of roles) {
      const byName = new Map();
      for (const a of articles) {
        const t = cleanTitle(a.title);
        if (!t.includes(party) || !t.includes(role.title)) continue;
        if (!/(선출|당선|취임)/.test(t)) continue;
        if (NOT_YET.some(w => t.includes(w))) continue;
        const e = esc(role.title);
        const candidates = [
          t.match(new RegExp(`${e}(?:에|으로|로)?\\s*([가-힣]{2,4})(?:이|가)?\\s*(?:선출|당선|취임)`))?.[1],
          t.match(new RegExp(`([가-힣]{2,4})(?:이|가|,)?\\s*(?:신임\\s*)?(?:${esc(party)}\\s*)?${e}(?:에|으로|로)?\\s*(?:선출|당선|취임)`))?.[1]
        ].filter(n => n && !NAME_STOP.has(n) && n !== role.name);
        if (!candidates.length) continue;
        const name = candidates[0];
        if (!byName.has(name)) byName.set(name, []);
        byName.get(name).push(a);
      }
      const confirmed = [...byName.entries()].filter(([, hits]) => twoOutlets(hits));
      if (confirmed.length !== 1) continue;
      const [name, hits] = confirmed[0];
      const latest = hits.reduce((a, b) => (a.date > b.date ? a : b));
      found.push({
        type: 'party-leadership', party, title: role.title, name,
        previousName: role.name, startsOn: kstDate(latest.date), articles: hits.slice(0, 3)
      });
    }
  }
  return found;
}

export function applyPartyLeadership(assembly, change) {
  const roles = assembly.leadership.parties[change.party];
  const role = roles.find(r => r.title === change.title);
  if (!role || role.name === change.name) return false;
  const sourceId = `auto-party-${change.startsOn}`;
  assembly.leadership.sources[sourceId] = {
    title: `${change.party} ${change.title} ${change.name} 선출 보도 (자동 반영)`,
    url: change.articles[0].link
  };
  const members = (assembly.members ?? []).filter(m => m.name === change.name && m.party === change.party);
  role.name = change.name;
  role.memberId = members.length === 1 ? members[0].id : null;
  role.sourceId = sourceId;
  assembly.leadership.asOf = change.startsOn;
  return true;
}
