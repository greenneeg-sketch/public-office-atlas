// 기초자치단체장·교육감·법원장·시도의회 의장·정당 지도부에 더해,
// 나머지 국내 직책(차관·외청장·청와대 수석/비서관·시도지사·경찰/공소청 등)
// 변동의 자동 반영 판정. 북한·해외 직책은 소스 한계로 제외한다(검토 이슈만).
// 기존 장관급 자동 반영과 같은 엄격함: 확정 표현 + 서로 다른 매체 2곳 이상,
// 직책(지역 포함)이 정확히 일치할 때만 반영하고, 애매하면 반영하지 않는다
// (애매한 건은 인사 검토 이슈가 잡는다).
import { actingOfficeId, closeTerm, independentOutlets, leaveOffice, resolvePerson, OFFICE_KEYWORDS } from './appointment-autoapply.js';
import { actingIn, appointeeIn, staffIn, movedFromIn, cleanTitle, compact, departureIn, listedIn, tidy } from './headline-match.js';
import { HEADS, partyLeadersIn } from './party-headline.js';

const NOT_YET = ['사의', '검토', '전망', '예정', '촉구', '요구', '요청', '후보', '출마', '경선', '가능성', '논란', '반대', '철회',
  '제청', '차기', '유력', '거론', '하마평', '인선'];
// 임명안 재가나 취임이 함께 적힌 제목에서는 '내정 3주 만에'처럼 지난 단계를 가리킨다.
const EARLIER_STEP = ['지명', '내정', '청문'];
const settled = title => /임명안?\s*(?:을\s*)?재가|취임/.test(title) && !/(?:청문|요청|요구)안?서?\s*재가/.test(title);
const undecided = title => NOT_YET.some(w => title.includes(w)) || (!settled(title) && EARLIER_STEP.some(w => title.includes(w)));

const kstDate = date => new Date(date.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
const shiftDay = (iso, days) => {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

// 자동 반영 대상 직책: 기초자치단체장, 법원장(대법원장 제외), 시도교육감,
// 시도의회 의장, 그리고 나머지 국내(KR) 직책 전부.
// 제외: 북한·해외 직책(소스 한계), 권한대행/직무대행 직책(대행 판정이 따로 처리),
// 여러 명이 동시에 맡는 직책(대법관·헌법재판관 등 — 후임 반영 시 전원 종료 위험),
// 정당 당대표(지도부 판정이 따로 처리).
const GENERIC_TITLES = new Set(['대통령', '위원장', '위원', '대표', '의장', '부의장', '장관', '차관', '청장', '원장', '실장', '본부장', '지사', '시장', '군수', '구청장', '교육감', '법원장', '대법관', '재판관']);
const MINISTRY_SHORT = { '재정경제부': '재경부', '과학기술정보통신부': '과기정통부', '행정안전부': '행안부', '국가보훈부': '보훈부',
  '문화체육관광부': '문체부', '농림축산식품부': '농식품부', '산업통상부': '산업부', '보건복지부': '복지부',
  '기후에너지환경부': '기후부', '고용노동부': '노동부', '성평등가족부': '성평등부', '국토교통부': '국토부',
  '해양수산부': '해수부', '중소벤처기업부': '중기부' };
const TITLE_SHORT = { '육군참모총장': ['육군총장'], '해군참모총장': ['해군총장'], '공군참모총장': ['공군총장'],
  '방위사업청장': ['방사청장'], '해양경찰청장': ['해경청장'], '대통령비서실장': ['비서실장'],
  '국가안보실장': ['안보실장'], '국가안보실 제1차장': ['국가안보실 1차장', '안보실 1차장'], '국가안보실 제2차장': ['국가안보실 2차장', '안보실 2차장'],
  '국가안보실 제3차장': ['국가안보실 3차장', '안보실 3차장'],
  '경제성장수석비서관': ['경제수석'],
  '산업통상자원중소벤처기업위원장': ['산자중기위원장'], '농림축산식품해양수산위원장': ['농해수위원장'], '기후에너지환경노동위원장': ['기후노동위원장'],
  '성평등가족비서관': ['성평등비서관'], '보건복지비서관': ['복지비서관'] };
const REGION_SHORT = { '서울특별시': '서울', '부산광역시': '부산', '대구광역시': '대구', '인천광역시': '인천', '광주광역시': '광주',
  '대전광역시': '대전', '울산광역시': '울산', '세종특별자치시': '세종', '경기도': '경기', '강원특별자치도': '강원', '충청북도': '충북',
  '충청남도': '충남', '전북특별자치도': '전북', '전라남도': '전남', '경상북도': '경북', '경상남도': '경남', '제주특별자치도': '제주' };
// 정당·지방의회·회사에도 있는 이름이라, 청와대 이야기임이 제목에 드러날 때만 쓰는 직책
const PRESIDENTIAL = /청와대|대통령|靑|李/;
// 원안위원장·인사혁신처장처럼 한 기관에만 있는 이름은 청와대 이야기가 아니어도 된다.
const AGENCY_HEAD = /(?:위원장|처장|감사원장|국무조정실장|금융감독원장|한국은행 총재)$/;
// 청문회를 거치는 자리는 지명 기사도 '임명'이라고 쓰는 일이 있어 재가나 취임이 적힌 제목만 쓴다.
const HEARING = /^(?:(?:공정거래|금융|방송미디어통신|국가인권|중앙선거관리)위원장|감사원장|고위공직자범죄수사처장|중대범죄수사청장|국세청장|검찰총장|경찰청장|대법원장|헌법재판소장|한국은행 총재)$/;
// 아래 자리는 나열 제목("국세청장 ○○○·검찰총장 ○○○")이 지명 단계인지 선거 이야기인지 알 수 없다.
const NOT_LISTED = /^(?:국세청장|검찰총장|경찰청장|대법원장|헌법재판소장|한국은행 총재)$|(?:시장|지사)$/;

export function officeTargets(catalog) {
  const orgs = new Map((catalog.organizations ?? []).map(o => [o.id, o]));
  const openTerms = new Map();
  for (const t of catalog.terms) if (!t.endsOn) openTerms.set(t.officeId, (openTerms.get(t.officeId) ?? 0) + 1);
  // 키워드 후보를 먼저 모아, 두 직책 이상이 공유하는 표기는 혼동 위험이라 버린다
  // (예: '제1차관', '재정경제부 차관'은 1·2차관이 함께 쓴다).
  const candidates = new Map();
  const addCandidate = (office, keyword) => {
    if (!keyword || keyword.length < 3) return;
    if (!candidates.has(keyword)) candidates.set(keyword, new Set());
    candidates.get(keyword).add(office.id);
  };
  for (const office of catalog.offices.filter(o => !o.structureUntil)) {
    const org = orgs.get(office.organizationId);
    for (const a of office.aliases ?? []) addCandidate(office, a);
    if (org) addCandidate(office, `${org.name} ${office.title}`);
    // 같은 이름의 지역이 둘인 경우(강원·경남 고성군) 시도명을 붙인 표기를 만든다
    for (const a of org?.aliases ?? []) {
      addCandidate(office, `${a} ${office.title}`);
      if (/(군|시|구)$/.test(a) && /(군수|시장|구청장)$/.test(office.title)) {
        addCandidate(office, a.replace(/(군|시|구)$/, office.title.slice(-2)));
        const short = { '강원특별자치도': '강원', '경상남도': '경남', '경상북도': '경북',
          '전라남도': '전남', '전북특별자치도': '전북', '충청남도': '충남', '충청북도': '충북',
          '경기도': '경기', '제주특별자치도': '제주' };
        const [province, ...rest] = a.split(' ');
        if (short[province] && rest.length) {
          addCandidate(office, `${short[province]} ${rest.join(' ').replace(/(군|시|구)$/, office.title.slice(-2))}`);
        }
      }
    }
    // 보도에서 흔히 쓰는 '서울시장', '경기지사', '충북도지사'
    const region = REGION_SHORT[org?.name];
    if (region && office.title === '시장') addCandidate(office, `${region}시장`);
    if (region && office.title === '도지사') {
      for (const name of [`${region}지사`, `${region}도지사`, `${org.name}지사`]) addCandidate(office, name);
    }
    if (!GENERIC_TITLES.has(office.title)) addCandidate(office, office.title);
    for (const short of TITLE_SHORT[office.title] ?? []) addCandidate(office, short);
    if (office.organizationId === 'executive' && /수석비서관$/.test(office.title)) addCandidate(office, office.title.replace(/비서관$/, ''));
    if (office.id in OFFICE_KEYWORDS && /장관$/.test(office.title) && /부$/.test(org?.name ?? '')) {
      for (const ministry of [org.name, MINISTRY_SHORT[org.name]].filter(Boolean)) {
        addCandidate(office, `${ministry} 장관`);
        addCandidate(office, `${ministry.slice(0, -1)}장관`);
      }
    }
    const vice = office.title.match(/^(?:제([12]))?차관$/);
    if (vice && org) {
      for (const ministry of [org.name, MINISTRY_SHORT[org.name]].filter(Boolean)) {
        const rank = vice[1] ? `${vice[1]}차관` : '차관';
        addCandidate(office, `${ministry} ${rank}`);
        addCandidate(office, ministry.replace(/[부처]$/, '') + rank);
      }
    }
  }
  const ownKeywords = new Map();
  for (const [keyword, ids] of candidates) {
    if (ids.size !== 1 || !(keyword.length >= 4 || /[가-힣]{3}/.test(keyword))) continue;
    const [id] = ids;
    if (!ownKeywords.has(id)) ownKeywords.set(id, []);
    ownKeywords.get(id).push(keyword);
  }
  const uniqueKeywords = office => ownKeywords.get(office.id) ?? [];

  // '중구'·'강서구'처럼 여러 시도에 있는 이름은 제목에 시도가 적혀 있어야 구분된다.
  const sameName = new Map();
  for (const org of orgs.values()) {
    if (org.kind !== 'local-government') continue;
    for (const alias of org.aliases ?? []) if (!alias.includes(' ')) sameName.set(alias, (sameName.get(alias) ?? 0) + 1);
  }

  const targets = [];
  for (const office of catalog.offices.filter(o => !o.structureUntil)) {
    const aliases = office.aliases ?? [];
    const org = orgs.get(office.organizationId);
    const country = office.country ?? org?.country ?? 'KR';
    const isLocalHead = aliases.includes('기초자치단체장');
    const isCourtChief = /법원장$/.test(office.title) && office.title !== '대법원장';
    const isSuperintendent = /교육감$/.test(office.title);
    const isCouncilChair = /의회 의장$/.test(office.title);
    const special = isLocalHead || isCourtChief || isSuperintendent || isCouncilChair;
    if (!special) {
      if (country !== 'KR') continue;
      if (/(권한대행|직무대행)$/.test(office.title)) continue;
      if ((openTerms.get(office.id) ?? 0) > 1) continue;
      if (org?.kind === 'party') continue;
    }
    const term = catalog.terms.find(t => t.officeId === office.id && !t.endsOn);
    const holder = term ? catalog.people.find(p => p.id === term.personId) : null;
    // 제목에서 쓸 수 있는 직책 표기: 이 직책만 가리키는 표기만
    // ('군수'·'제1차관' 같은 일반 명칭은 지역·부처 혼동 위험이라 제외)
    const isMinister = office.id in OFFICE_KEYWORDS;
    // 비서실장은 청문회 없이 바로 임명되므로 임명 보도로 확정한다.
    const hasHearing = isMinister && office.id !== 'presidential-chief-of-staff';
    let keywords = isMinister ? [...new Set([...OFFICE_KEYWORDS[office.id], ...uniqueKeywords(office)])] : uniqueKeywords(office);
    if (special) {
      keywords = keywords.filter(k =>
        k === office.title || (k.length > 3 && /(시장|군수|구청장|법원장|지법장|교육감|의회 의장)$/.test(k)));
    }
    if (!keywords.length) continue;
    const actingId = actingOfficeId(catalog, office.id);
    targets.push({
      officeId: office.id, title: office.title, keywords: [...new Set(keywords)],
      region: isLocalHead && (org?.aliases ?? []).some(a => sameName.get(a) > 1)
        ? REGION_SHORT[orgs.get(org.parentId)?.name] ?? null : null,
      committee: /위원장$/.test(office.title) && /^국회|상임위원회/.test(org?.name ?? ''),
      holderName: holder?.name ?? null, vacant: Boolean(office.vacant) || !term,
      suspended: Boolean(term?.status), needsApproval: hasHearing || HEARING.test(office.title),
      needsContext: office.organizationId === 'executive' && !hasHearing
        && !(AGENCY_HEAD.test(office.title) && !/^(?:presidential|national-security)-/.test(office.id)),
      formerNames: catalog.terms.filter(t => t.officeId === office.id && t.endsOn)
        .map(t => catalog.people.find(p => p.id === t.personId)?.name),
      actingNames: catalog.terms.filter(t => !t.endsOn && t.officeId === actingId)
        .map(t => catalog.people.find(p => p.id === t.personId)?.name),
      kind: hasHearing ? 'minister' : isLocalHead ? 'local-head' : isCourtChief ? 'court-chief'
        : isCouncilChair ? 'council-chair' : isSuperintendent ? 'superintendent' : 'general'
    });
  }
  return targets;
}

// 직책마다 모든 기사를 훑으면 느리므로, 제목에 적힌 직책 이름으로 기사를 먼저 나눈다.
function articlesByOffice(articles, targets) {
  const owners = new Map();
  for (const target of targets) for (const keyword of target.keywords) {
    const key = compact(keyword);
    if (!owners.has(key)) owners.set(key, []);
    owners.get(key).push(target.officeId);
  }
  const lengths = [...new Set([...owners.keys()].map(key => key.length))];
  const byOffice = new Map();
  for (const article of articles) {
    const title = compact(tidy(cleanTitle(article.title)));
    const offices = new Set();
    for (let i = 0; i < title.length; i++) for (const length of lengths) {
      for (const officeId of owners.get(title.slice(i, i + length)) ?? []) offices.add(officeId);
    }
    for (const officeId of offices) {
      if (!byOffice.has(officeId)) byOffice.set(officeId, []);
      byOffice.get(officeId).push(article);
    }
  }
  return targets.filter(target => byOffice.has(target.officeId)).map(target => [target, byOffice.get(target.officeId)]);
}

function twoOutlets(hits) {
  return independentOutlets(hits) >= 2;
}

const oneLetterApart = (a, b) => Boolean(b) && a !== b && a.length === b.length && [...a].filter((c, i) => c !== b[i]).length === 1;
const earliest = hits => hits.reduce((a, b) => (a.date < b.date ? a : b));
const REGIONS = Object.values(REGION_SHORT);
const elsewhere = (target, title) => Boolean(target.region) && !title.includes(target.region)
  && (!target.holderName || !title.includes(target.holderName) || REGIONS.some(r => title.includes(r)));
// 시·도의회에도 운영위원장과 교육위원장이 있다. 서울시의회 운영위원장을 국회운영위원장으로 읽은 일이 있다(2026-07 모의시험).
const LOCAL_COUNCIL = /(?:시|도|군|구)의회|지방의회/;
const NATIONAL = /국회|산업통상자원중소|산자위|산자중기|농해수|외교통일|외통위|법제사법|법사|국토교통위|정보위|국방위|과방위|예결/;
const wrongCouncil = ({ committee }, title) => Boolean(committee) && (LOCAL_COUNCIL.test(title) || !NATIONAL.test(title));
const about = (target, title) => !elsewhere(target, title) && !wrongCouncil(target, title) && (!target.needsContext || PRESIDENTIAL.test(title)
  || target.keywords.some(k => /청와대|대통령|국가안보|국무|선거관리/.test(k) && title.includes(k)));

// 제목마다 읽어 낸 이름을 모아, 매체 두 곳 이상이 한 이름만 말하면 확정한다.
// 매체가 한 곳뿐이거나 이름이 엇갈리면 review에 남겨 사람이 확인하게 한다.
function namesFor(target, articles, read) {
  const byName = new Map();
  for (const article of articles) {
    const title = cleanTitle(article.title);
    if (!about(target, title)) continue;
    const name = read(title);
    if (!name) continue;
    if (!byName.has(name)) byName.set(name, []);
    byName.get(name).push(article);
  }
  return byName;
}
function settle(byName, target, type, review) {
  const confirmed = [...byName.entries()].filter(([name, hits]) => name.length > 2 && twoOutlets(hits));
  if (confirmed.length === 1) return confirmed[0];
  for (const [name, hits] of byName) review?.push({ type, title: target.title, holderName: target.holderName, name,
    reason: confirmed.length > 1 ? '이름이 엇갈림' : twoOutlets(hits) ? '두 글자 이름' : '매체 한 곳', articles: hits.slice(0, 3) });
  return null;
}

// 현직 이탈(면직·사임·별세·직무정지) 확정 판정. '사의 표명' 단계는 반영하지 않는다.
export function detectVacancies(articles, targets, review) {
  const found = [];
  for (const [target, related] of articlesByOffice(articles, targets)) {
    if (!target.holderName || target.vacant) continue;
    const byType = new Map();
    for (const article of related) {
      const title = cleanTitle(article.title);
      if (!title.includes(target.holderName) || !about(target, title)) continue;
      const type = departureIn(title, target.keywords, target.holderName);
      if (!type || (type === 'suspension' && target.suspended)) continue;
      if (!byType.has(type)) byType.set(type, []);
      byType.get(type).push(article);
    }
    const confirmed = ['death', 'resignation', 'suspension'].find(type => byType.has(type) && twoOutlets(byType.get(type)));
    if (!confirmed) {
      for (const [type, hits] of byType) review?.push({ type, title: target.title, holderName: target.holderName,
        name: target.holderName, reason: '매체 한 곳', articles: hits.slice(0, 3) });
      continue;
    }
    const hits = byType.get(confirmed);
    found.push({ type: confirmed, officeId: target.officeId, title: target.title, name: target.holderName,
      effectiveOn: kstDate(earliest(hits).date), articles: hits.slice(0, 3) });
  }
  return found;
}

// "강금실 국정원장에 홍익표 통일장관 임명안 재가"의 국정원장은 이미 현직자의 자리다. 뒤에 나온 이름을 그 자리의 후임으로 읽지 않게 직책을 지운다.
const withoutHolder = (title, { holderName, keywords }) => !holderName ? title : keywords.reduce((text, keyword) =>
  text.replace(new RegExp(`(?<![가-힣])${holderName}\\s*${keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*')}(?:에|으로|로)?(?![가-힣])`, 'g'), `${holderName},`), title);

// 후임 확정 판정. 장관급은 지명 기사도 '임명'이라고 쓰는 일이 있어 재가·취임이 적힌 제목만 쓴다.
export function detectSuccessors(articles, targets, review) {
  const found = [];
  for (const [target, related] of articlesByOffice(articles, targets)) {
    const byName = namesFor(target, related, full => {
      // 청와대 참모는 청문회가 없어, 장관 지명과 한 제목에 실려도 참모를 적은 토막만 따로 읽는다.
      const staff = target.needsContext && /수석비서관$|비서관$/.test(target.title) ? staffIn(full, target.keywords) : null;
      if (staff) return staff === target.holderName ? null : staff;
      if (undecided(full) || (target.needsApproval && !settled(full))) return null;
      const title = withoutHolder(full, target);
      const name = appointeeIn(title, target.keywords)
        ?? (['general', 'court-chief'].includes(target.kind) && !target.needsApproval && !NOT_LISTED.test(target.title) ? listedIn(title, target.keywords) : null);
      return name === target.holderName ? null : name;
    });
    const result = settle(byName, target, 'successor', review);
    if (!result) continue;
    const [name, hits] = result;
    // 현직자와 한 글자만 다르면 기사의 오타일 수 있어 바꾸지 않고 알린다.
    if (oneLetterApart(name, target.holderName)) {
      review?.push({ type: 'successor', title: target.title, holderName: target.holderName, name,
        reason: '현직자 이름과 한 글자만 다름', articles: hits.slice(0, 3) });
      continue;
    }
    // 예전 기사가 새 날짜로 다시 올라오는 일이 있어, 물러난 사람을 되돌리지 않는다.
    if (target.formerNames?.includes(name)) {
      review?.push({ type: 'successor', title: target.title, holderName: target.holderName, name,
        reason: '전에 이 직책을 맡았던 사람', articles: hits.slice(0, 3) });
      continue;
    }
    const party = ['더불어민주당', '국민의힘', '조국혁신당', '진보당', '개혁신당', '기본소득당', '사회민주당', '무소속']
      .find(p => hits.some(a => a.title.includes(p)));
    found.push({ type: 'successor', officeId: target.officeId, title: target.title, name,
      previousOfficeId: previousOffice(name, target.officeId, articles, targets),
      startsOn: kstDate(earliest(hits).date), party: party ?? null, articles: hits.slice(0, 3) });
  }
  return found;
}

// 새 직책에 임명된 사람이 맡고 있던 직책을 찾는다. 이름만 같은 다른 사람과 섞이지 않게, 제목에
// 이름과 전 직책이 붙어 있고 새 직책도 함께 적힌 보도가 매체 두 곳 이상일 때만 인정한다.
export function previousOffice(name, newOfficeId, articles, targets) {
  const next = targets.find(target => target.officeId === newOfficeId);
  const found = targets.filter(target => target.officeId !== newOfficeId && target.holderName === name && next
    && twoOutlets(articles.filter(article => movedFromIn(cleanTitle(article.title), name, target.keywords, next.keywords))));
  return found.length === 1 ? found[0].officeId : null;
}

// 권한대행·직무대행 판정. 등록된 현직자가 있으면 예전 기사이거나 이탈을 놓친 것이므로 사람이 확인한다.
export function detectActing(articles, targets, review) {
  const found = [];
  for (const [target, related] of articlesByOffice(articles, targets)) {
    const byName = namesFor(target, related, title => {
      if (NOT_YET.some(w => title.includes(w))) return null;
      const name = actingIn(title, target.keywords);
      return name === target.holderName || target.actingNames?.includes(name) ? null : name;
    });
    const result = settle(byName, target, 'acting', review);
    if (!result) continue;
    const [name, hits] = result;
    if (target.holderName && !target.suspended && !target.vacant) {
      review?.push({ type: 'acting', title: target.title, holderName: target.holderName, name,
        reason: '현직자가 등록돼 있는데 대행 보도가 있음', articles: hits.slice(0, 3) });
      continue;
    }
    found.push({ type: 'acting', officeId: target.officeId, title: target.title, name,
      actingWord: hits.some(a => a.title.includes('직무대행')) ? '직무대행' : '권한대행',
      startsOn: kstDate(earliest(hits).date), articles: hits.slice(0, 3) });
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
  // 보도일 전날을 재임 종료일(포함)로 추정한다
  closeTerm(term, shiftDay(change.effectiveOn, -1), sourceId);
  const office = catalog.offices.find(o => o.id === change.officeId);
  if (office) { office.vacant = true; office.asOf = change.effectiveOn; }
  return true;
}

export function applySuccessor(catalog, change) {
  const sourceId = addSource(catalog, change, '취임 확정');
  const actingId = actingOfficeId(catalog, change.officeId);
  const person = resolvePerson(catalog, [change.officeId, actingId, change.previousOfficeId].filter(Boolean), change.name, change.startsOn);
  person.relatedSourceIds = [...new Set([...(person.relatedSourceIds ?? []), sourceId])];
  const endsOn = shiftDay(change.startsOn, -1);
  if (change.previousOfficeId) leaveOffice(catalog, change.previousOfficeId, person.id, endsOn, sourceId, change.startsOn);
  for (const t of catalog.terms) {
    if (!t.endsOn && (t.officeId === actingId || (t.officeId === change.officeId && t.personId !== person.id))) {
      closeTerm(t, endsOn, sourceId);
    }
  }
  if (!catalog.terms.some(t => t.officeId === change.officeId && t.personId === person.id && !t.endsOn)) {
    catalog.terms.push({
      officeId: change.officeId, personId: person.id,
      appointmentAnnouncedOn: change.startsOn,
      firstVerifiedOn: change.startsOn, endsOn: null,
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
  const actingId = actingOfficeId(catalog, change.officeId);
  const base = catalog.offices.find(o => o.id === change.officeId);
  if (!catalog.offices.some(o => o.id === actingId)) {
    catalog.offices.push({
      id: actingId, organizationId: base?.organizationId, title: `${change.title} ${change.actingWord ?? '권한대행'}`,
      country: 'KR', parentId: change.officeId, asOf: change.startsOn
    });
  }
  // 대행은 같은 기관의 차관·부기관장이 맡으므로, 같은 기관에 등록된 같은 이름은 같은 사람으로 본다.
  const colleagues = catalog.offices.filter(o => base?.organizationId && o.organizationId === base.organizationId).map(o => o.id);
  const person = resolvePerson(catalog, [actingId, ...colleagues], change.name, change.startsOn);
  person.relatedSourceIds = [...new Set([...(person.relatedSourceIds ?? []), sourceId])];
  // 대행이 바뀌면 앞사람의 대행을 끝낸다.
  for (const t of catalog.terms) if (t.officeId === actingId && t.personId !== person.id && !t.endsOn) closeTerm(t, shiftDay(change.startsOn, -1), sourceId);
  if (!catalog.terms.some(t => t.officeId === actingId && t.personId === person.id && !t.endsOn)) {
    catalog.terms.push({
      officeId: actingId, personId: person.id,
      firstVerifiedOn: change.startsOn, endsOn: null, lastVerifiedOn: change.startsOn,
      sourceIds: [sourceId], verificationSourceIds: []
    });
  }
  return person;
}

// 정당 지도부: assembly-members.json leadership.parties에 있는 자리만 교체한다.
// 원내대표는 그 당 현직 의원만 맡으므로, 명부에 없는 이름이면 지방의회 이야기로 보고 버린다.
export function detectPartyLeadership(articles, assembly, review) {
  const byRole = new Map();
  for (const article of articles) for (const { party, role, name } of partyLeadersIn(cleanTitle(article.title))) {
    const key = `${party}|${HEADS.includes(role) ? 'head' : role}`;
    if (!byRole.has(key)) byRole.set(key, new Map());
    const names = byRole.get(key);
    if (!names.has(name)) names.set(name, []);
    names.get(name).push({ article, role });
  }
  const found = [];
  for (const [party, roles] of Object.entries(assembly.leadership?.parties ?? {})) for (const role of roles) {
    const names = byRole.get(`${party}|${HEADS.includes(role.title) ? 'head' : role.title}`) ?? new Map();
    const isMember = name => (assembly.members ?? []).some(m => m.name === name && m.party === party);
    const confirmed = [...names].filter(([name, hits]) => twoOutlets(hits.map(h => h.article))
      && (isMember(name) || (role.title !== '원내대표' && name.length > 2)));
    // 이름이 엇갈리면 어느 쪽도 반영하지 않는다. 현직자의 이름도 함께 센다.
    if (confirmed.length !== 1 || confirmed[0][0] === role.name) continue;
    const [name, hits] = confirmed[0];
    const list = hits.map(h => h.article);
    if (role.previous?.name === name) {
      review?.push({ type: 'party-leadership', title: `${party} ${role.title}`, holderName: role.name, name, reason: '전에 이 자리를 맡았던 사람', articles: list.slice(0, 3) });
      continue;
    }
    const heads = hits.filter(h => h.role === '비상대책위원장').length;
    const newTitle = !HEADS.includes(role.title) ? role.title : heads * 2 > hits.length ? '비상대책위원장' : '당대표';
    found.push({ type: 'party-leadership', party, title: role.title, newTitle, name, previousName: role.name,
      startsOn: kstDate(earliest(list).date), articles: list.slice(0, 3) });
  }
  return found;
}

export function applyPartyLeadership(assembly, change) {
  const roles = assembly.leadership.parties[change.party];
  const role = roles.find(r => r.title === change.title);
  if (!role || role.name === change.name) return false;
  // 같은 날 여러 자리가 바뀌어도 출처가 섞이지 않게 정당과 자리의 순서를 붙인다.
  const sourceId = `auto-party-${change.startsOn}-${Object.keys(assembly.leadership.parties).indexOf(change.party)}-${roles.indexOf(role)}`;
  role.previous = { title: role.title, name: role.name, memberId: role.memberId, sourceId: role.sourceId };
  delete role.recheck;
  assembly.leadership.sources[sourceId] = {
    datedOn: change.startsOn,
    title: `${change.party} ${change.newTitle ?? change.title} ${change.name} 선출 보도 (자동 반영)`,
    url: change.articles[0].link
  };
  const members = (assembly.members ?? []).filter(m => m.name === change.name && m.party === change.party);
  role.title = change.newTitle ?? change.title;
  role.name = change.name;
  role.memberId = members.length === 1 ? members[0].id : null;
  role.sourceId = sourceId;
  assembly.leadership.asOf = change.startsOn;
  return true;
}

/** 제목이 이 직책의 새 사람(지명 포함), 대행, 이탈을 말하는지. 이미 등록된 사람의 이야기는 아니라고 본다. */
export function readsChange(target, title) {
  if (!about(target, title)) return false;
  if (target.holderName && !target.vacant) {
    const left = departureIn(title, target.keywords, target.holderName);
    if (left && !(left === 'suspension' && target.suspended)) return true;
  }
  const text = withoutHolder(title, target);
  const next = appointeeIn(text, target.keywords, ['지명', '내정', '당선', '취임', '보임', '선출', '임명', '재가']) ?? listedIn(text, target.keywords);
  if (next && next !== target.holderName) return true;
  const acting = actingIn(title, target.keywords);
  return Boolean(acting) && acting !== target.holderName && !target.actingNames?.includes(acting);
}
export const aboutOffice = about;
