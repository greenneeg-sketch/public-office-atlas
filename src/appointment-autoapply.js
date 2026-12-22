// 지명 후보자의 임명 확정을 보도 제목으로 판정한다.
// 엄격 기준: 이름+직책+재가/임명 확정 표현, 서로 다른 매체 2곳 이상.
// 지명·청문·전망 단계 기사는 확정으로 치지 않는다.
const CONFIRM = ['재가', '임명장 수여', '임명했다', '임명을 확정', '취임했다', '취임식'];
const NOT_YET = ['지명', '후보', '청문', '전망', '가능성', '예정', '철회', '사퇴', '반대'];

export function outletOf(title) {
  const parts = title.split(' - ');
  return parts.length > 1 ? parts[parts.length - 1].trim() : '';
}

export function confirmFromArticles(articles, entry) {
  const hits = articles.filter(a => {
    const t = a.title;
    if (!t.includes(entry.name)) return false;
    if (!entry.keywords.some(k => t.includes(k))) return false;
    if (!CONFIRM.some(k => t.includes(k))) return false;
    if (/(?:인사청문\s*(?:요청|요구)|인청\s*(?:요청|요구))안?서?\s*(?:를?\s*재가|승인)/.test(t)) return false;
    if (!t.includes('재가') && NOT_YET.some(k => t.includes(k))) return false;
    return true;
  });
  const outlets = new Set(hits.map(a => outletOf(a.title)).filter(Boolean));
  if (hits.length < 2 || outlets.size < 2) return null;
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
  term.endsOn = endsOn;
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
  const person = resolvePerson(catalog, [entry.officeId], entry.name, observedOn);
  person.relatedSourceIds = [...new Set([...(person.relatedSourceIds ?? []), sourceId])];
  if (photo && !person.photo) person.photo = photo;
  for (const t of catalog.terms) {
    if (t.officeId === entry.officeId && !t.endsOn && t.personId !== person.id) {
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
  if (office) office.asOf = confirmed.startsOn ? endsOn : observedOn;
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
const NAME_STOP = new Set(['대통령', '장관', '후보', '청문', '국회', '정부', '여당', '야당', '신임', '후임', '전임', '현직', '차기', '내정', '지명', '임명', '재가', '취임', '사퇴', '교체', '인선', '발표', '확정', '검토', '추진', '논란', '반대', '찬성', '임명안', '후보자', '전격', '청문회', '보고서', '재가안', '인사안', '인선안', '지명안', '장관급', '차관급', '후속', '추가', '일괄', '소폭', '대폭', '개각', '쇄신', '발탁', '기용', '선임', '위촉', '추천', '제청', '동의', '승인', '통과', '채택', '송부', '요청', '협의', '조율', '마무리', '임박', '초읽기', '수순', '절차', '일정', '계획', '방침', '결정', '최종', '사실상', '유력', '거론', '하마평', '물망', '선두', '압축', '좁혀', '고심', '숙고', '장고', '파격', '깜짝', '예상', '관측', '분석', '평가', '반응', '여론', '지지', '비판', '우려', '기대', '주목', '관심', '초점', '쟁점', '변수', '복병', '암초', '난관', '벽', '문턱', '고비', '시험대', '검증', '자질', '도덕성', '전문성', '경험', '이력', '프로필', '인물', '얼굴', '새얼굴', '신선', '안정', '변화', '혁신', '개혁', '쇄신안']);

export function discoverFromArticles(articles, catalog, watchlist) {
  const found = [];
  const currentHolder = officeId => {
    const t = catalog.terms.find(t => t.officeId === officeId && !t.endsOn);
    return t ? catalog.people.find(p => p.id === t.personId)?.name : null;
  };
  for (const a of articles) {
    const t = a.title.replace(/\s+-\s+[^-]+$/, '');
    if (!/(지명|내정|임명|재가|인선)/.test(t)) continue;
    if (/(철회|사퇴|반대|논란|검토|전망|가능성)/.test(t) && !t.includes('재가')) continue;
    for (const [officeId, keywords] of Object.entries(OFFICE_KEYWORDS)) {
      const kw = keywords.find(k => t.includes(k));
      if (!kw) continue;
      // 패턴 1: "직책에 이름 지명/임명"  패턴 2: "이름, 직책 지명/임명"
      const esc = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const candidates = [
        t.match(new RegExp(`${esc}(?:에|으로|로)?\\s*([가-힣]{2,4})(?:을|를)?\\s*(?:지명|내정|임명|재가)`))?.[1],
        t.match(new RegExp(`([가-힣]{2,4})(?:을|를|,)?\\s*(?:신임\\s*)?${esc}(?:에|으로|로)?\\s*(?:후보자\\s*)?(?:지명|내정|임명|재가)`))?.[1]
      ].filter(n => n && !NAME_STOP.has(n));
      if (!candidates.length) continue;
      const name = candidates[0];
      if (NAME_STOP.has(name) || /(안|자|회|급|설|론|측|감)$/.test(name) || name === currentHolder(officeId)) continue;
      if (watchlist.some(w => w.name === name && w.officeId === officeId)) continue;
      const prev = found.find(w => w.name === name && w.officeId === officeId);
      if (prev) prev._count++;
      else found.push({ name, officeId, keywords, _count: 1 });
    }
  }
  return found.filter(w => w._count >= 2).map(({ _count, ...w }) => w);
}
