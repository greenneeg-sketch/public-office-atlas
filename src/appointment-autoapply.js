// 지명 후보자의 임명 확정을 보도 제목으로 판정한다.
// 엄격 기준: 이름+직책+재가/임명 확정 표현, 서로 다른 매체 2곳 이상.
// 지명·청문·전망 단계 기사는 확정으로 치지 않는다.
import { appointeeIn, cleanTitle } from './headline-match.js';

const CONFIRM = ['재가', '임명장 수여', '임명했다', '임명을 확정', '취임했다', '취임식'];
const NOT_YET = ['지명', '후보', '청문', '전망', '가능성', '예정', '철회', '사퇴', '반대'];

export function outletOf(title) {
  const parts = title.split(' - ');
  return parts.length > 1 ? parts[parts.length - 1].trim() : '';
}

// 같은 계열 언론사는 기사를 그대로 옮겨 싣는 일이 많아 한 곳으로 센다. 연합뉴스의 오타 '김종청 경찰청장'이
// 연합뉴스TV에도 실려 두 곳으로 세어진 일이 있다(2026-11 모의시험).
const GROUPS = [[/^연합뉴스|^연합인포맥스|^네이트|^다음/, '연합뉴스'], [/^KBS/i, 'KBS'], [/^MBC/i, 'MBC'], [/^SBS|sbs\.co\.kr/i, 'SBS'],
  [/^조선일보|^chosun|^조선비즈|^TV조선|^스포츠조선/i, '조선'], [/^중앙일보|^JTBC|^중앙SUNDAY|^미주중앙일보/i, '중앙'],
  [/^동아일보|^채널A/i, '동아'], [/^매일경제|^MBN|^매경/i, '매경'], [/^한국경제/, '한경'], [/^뉴스1/, '뉴스1'], [/^뉴시스/, '뉴시스'], [/^경향신문|^주간경향/, '경향']];
const groupOf = outlet => GROUPS.find(([name]) => name.test(outlet))?.[1] ?? outlet.replace(/\s+/g, '');
export const independentOutlets = articles => new Set(articles.map(a => groupOf(outletOf(a.title))).filter(Boolean)).size;

// 이미 지명을 확인한 장관 후보자는 "이형일·강신철·홍지선 장관 임명안 재가"처럼 부처 없이 이름만 늘어놓은 제목도 확정으로 본다.
const inMinisterList = (title, { name, officeId }) => /-minister$/.test(officeId ?? '')
  && [...title.matchAll(/((?:[가-힣]{2,4}\s*[·ㆍ,\-]\s*)+[가-힣]{2,4})\s*(?:등\s*)?(?:신임\s*)?장관\s*(?:\d+명\s*)?임명안?\s*(?:을\s*)?재가/g)]
    .some(m => m[1].split(/\s*[·ㆍ,\-]\s*/).includes(name));

export function confirmFromArticles(articles, entry) {
  const hits = articles.filter(a => {
    const t = a.title;
    if (!t.includes(entry.name)) return false;
    if (!entry.keywords.some(k => t.includes(k)) && !inMinisterList(t, entry)) return false;
    if (!CONFIRM.some(k => t.includes(k))) return false;
    if (/취소|번복|오보/.test(t)) return false;
    // '청문요청안 재가'는 청문회를 열어 달라는 단계다. 임명안 재가와 함께 적힌 제목만 확정으로 본다.
    if (/(?:청문|요청|요구)\s*안?서?\s*(?:를|을)?\s*(?:재가|승인)/.test(t) && !/임명안?\s*(?:을\s*)?재가/.test(t)) return false;
    if (!t.includes('재가') && NOT_YET.some(k => t.includes(k))) return false;
    return true;
  });
  if (hits.length < 2 || independentOutlets(hits) < 2) return null;
  const earliest = hits.reduce((a, b) => (a.date < b.date ? a : b));
  const approvalOn = new Date(earliest.date.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
  // 명시된 효력일만 임기 시작일로 기록한다.
  let startsOn = null;
  for (const a of hits) {
    const m = a.title.match(/(\d{1,2})일\s*(?:0시|부터|취임)/);
    if (m) {
      const base = new Date(approvalOn + 'T00:00:00Z');
      base.setUTCDate(Number(m[1]));
      if (base.toISOString().slice(0, 10) < approvalOn) base.setUTCMonth(base.getUTCMonth() + 1);
      startsOn = base.toISOString().slice(0, 10);
      break;
    }
  }
  return { approvalOn, startsOn, articles: hits.slice(0, 3) };
}

// 이름이 같아도 같은 직책(또는 그 권한대행)을 맡았던 기록이 없으면 새 인물로 만든다.
// 이름이 같은 기존 인물은 identityReviewIds에 남겨 사람이 같은 인물인지 확인한다.
export function resolvePerson(catalog, officeIds, name, observedOn) {
  const sameName = catalog.people.filter(p => p.name === name);
  const pastHolder = sameName.find(p =>
    catalog.terms.some(t => officeIds.includes(t.officeId) && t.personId === p.id));
  if (pastHolder) return pastHolder;
  const base = `auto-${officeIds[0]}-${observedOn.replaceAll('-', '')}-holder`;
  let id = base;
  for (let n = 2; catalog.people.some(p => p.id === id); n++) id = `${base}-${n}`;
  const person = {
    id, name, relatedSourceIds: [],
    ...(sameName.length ? { identityReviewIds: sameName.map(p => p.id) } : {})
  };
  catalog.people.push(person);
  return person;
}

// 보도일로 어림한 종료일은 추정으로 표시하고, 실제로 확인한 마지막 날은 바꾸지 않는다.
export function closeTerm(term, endsOn, sourceId, verifiedOn = null) {
  // 취임한 날 바뀌어도 종료일이 시작일보다 앞서지 않게 한다.
  const start = term.startsOn ?? term.firstVerifiedOn;
  term.endsOn = start && start > endsOn ? start : endsOn;
  if (verifiedOn) term.lastVerifiedOn = verifiedOn;
  else term.endsOnEstimated = true;
  term.verificationSourceIds = [...new Set([...(term.verificationSourceIds ?? []), sourceId])];
}

// 이름만 같은 다른 사람의 사진을 막기 위해, 파일 설명에 직책도 적혀 있어야 쓴다.
export function photoIdentifies(page, entry) {
  const meta = page.imageinfo?.[0]?.extmetadata ?? {};
  const text = [page.title, meta.ImageDescription?.value, meta.Categories?.value]
    .filter(Boolean).join(' ').replace(/<[^>]*>/g, '');
  return text.includes(entry.name) && entry.keywords.some(k => text.includes(k));
}

export function actingOfficeId(catalog, officeId) {
  const base = catalog.offices.find(o => o.id === officeId);
  return catalog.offices.find(o => base && o.organizationId === base.organizationId
    && [`${base.title} 권한대행`, `${base.title} 직무대행`].includes(o.title))?.id ?? `${officeId}-acting`;
}

// 다른 직책으로 옮긴 사람의 전 직책을 비운다.
export function leaveOffice(catalog, officeId, personId, endsOn, sourceId, asOf) {
  const term = catalog.terms.find(t => t.officeId === officeId && t.personId === personId && !t.endsOn);
  if (!term) return;
  closeTerm(term, endsOn, sourceId);
  const office = catalog.offices.find(o => o.id === officeId);
  if (office) { office.vacant = true; office.asOf = asOf; }
}

export function applyAppointment(catalog, entry, confirmed, photo = null) {
  const observedOn = confirmed.startsOn ?? confirmed.approvalOn;
  const dayBefore = new Date(observedOn + 'T00:00:00Z');
  dayBefore.setUTCDate(dayBefore.getUTCDate() - 1);
  const endsOn = dayBefore.toISOString().slice(0, 10);
  const sourceId = `auto-${entry.officeId}-${confirmed.approvalOn}`;
  if (!catalog.sources.some(s => s.id === sourceId)) {
    catalog.sources.push({
      id: sourceId,
      title: `${entry.name} 임명 확정 보도 (자동 반영)`,
      url: confirmed.articles[0].link,
      datedOn: confirmed.approvalOn
    });
  }
  const actingId = actingOfficeId(catalog, entry.officeId);
  const person = resolvePerson(catalog, [entry.officeId, actingId, entry.previousOfficeId].filter(Boolean), entry.name, observedOn);
  if (entry.previousOfficeId) leaveOffice(catalog, entry.previousOfficeId, person.id, endsOn, sourceId, observedOn);
  person.relatedSourceIds = [...new Set([...(person.relatedSourceIds ?? []), sourceId])];
  if (photo && !person.photo) person.photo = photo;
  for (const t of catalog.terms) {
    if (!t.endsOn && (t.officeId === actingId || (t.officeId === entry.officeId && t.personId !== person.id))) {
      closeTerm(t, endsOn, sourceId, confirmed.startsOn ? confirmed.approvalOn : null);
    }
  }
  if (!catalog.terms.some(t => t.officeId === entry.officeId && t.personId === person.id && !t.endsOn)) {
    catalog.terms.push({
      officeId: entry.officeId, personId: person.id,
      appointmentAnnouncedOn: confirmed.approvalOn,
      ...(confirmed.startsOn ? { startsOn: confirmed.startsOn } : { firstVerifiedOn: observedOn }),
      endsOn: null, lastVerifiedOn: observedOn,
      sourceIds: [sourceId], verificationSourceIds: []
    });
  }
  const office = catalog.offices.find(o => o.id === entry.officeId);
  if (office) { delete office.vacant; office.asOf = confirmed.startsOn ? endsOn : observedOn; }
  return person;
}

// 모르는 인사도 스스로 발견한다: 주요 직책 키워드 사전으로
// "○○부 장관에 홍길동 지명/임명" 류 제목에서 후보자를 추출해 watchlist에 넣는다.
export const OFFICE_KEYWORDS = {
  'prime-minister': ['국무총리'],
  'finance-minister': ['재정경제부 장관', '재경부 장관', '경제부총리'],
  'science-minister': ['과학기술정보통신부 장관', '과기정통부 장관', '과학기술부총리'],
  'education-minister': ['교육부 장관'],
  'foreign-affairs-minister': ['외교부 장관', '외교장관'],
  'unification-minister': ['통일부 장관', '통일장관'],
  'justice-minister': ['법무부 장관', '법무장관'],
  'defense-minister': ['국방부 장관', '국방장관'],
  'interior-minister': ['행정안전부 장관', '행안부 장관'],
  'veterans-minister': ['국가보훈부 장관', '보훈부 장관'],
  'culture-minister': ['문화체육관광부 장관', '문체부 장관'],
  'agriculture-minister': ['농림축산식품부 장관', '농식품부 장관'],
  'industry-minister': ['산업통상부 장관', '산업부 장관'],
  'health-minister': ['보건복지부 장관', '복지부 장관'],
  'climate-minister': ['기후에너지환경부 장관', '기후부 장관'],
  'labor-minister': ['고용노동부 장관', '노동부 장관'],
  'gender-minister': ['성평등가족부 장관', '성평등부 장관'],
  'land-minister': ['국토교통부 장관', '국토부 장관'],
  'oceans-minister': ['해양수산부 장관', '해수부 장관'],
  'smes-minister': ['중소벤처기업부 장관', '중기부 장관'],
  'nis-director': ['국가정보원장', '국정원장'],
  'jcs-chair': ['합동참모의장', '합참의장'],
  'presidential-chief-of-staff': ['대통령비서실장', '청와대 비서실장']
};
export function discoverFromArticles(articles, catalog, watchlist) {
  const found = [];
  const currentHolder = officeId => {
    const t = catalog.terms.find(t => t.officeId === officeId && !t.endsOn);
    return t ? catalog.people.find(p => p.id === t.personId)?.name : null;
  };
  for (const a of articles) {
    const t = cleanTitle(a.title);
    if (!/(지명|내정|임명|재가|인선)/.test(t)) continue;
    if (/(철회|사퇴|반대|논란|검토|전망|가능성)/.test(t) && !t.includes('재가')) continue;
    for (const [officeId, keywords] of Object.entries(OFFICE_KEYWORDS)) {
      const name = appointeeIn(t, keywords, ['지명', '내정', '임명', '재가']);
      if (!name || name === currentHolder(officeId)) continue;
      if (watchlist.some(w => w.name === name && w.officeId === officeId)) continue;
      const prev = found.find(w => w.name === name && w.officeId === officeId);
      if (prev) prev._count++;
      else found.push({ name, officeId, keywords, _count: 1 });
    }
  }
  return found.filter(w => w._count >= 2).map(({ _count, ...w }) => w);
}
