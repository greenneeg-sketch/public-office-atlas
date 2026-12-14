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
    if (!t.includes('재가') && NOT_YET.some(k => t.includes(k))) return false;
    return true;
  });
  const outlets = new Set(hits.map(a => outletOf(a.title)).filter(Boolean));
  if (hits.length < 2 || outlets.size < 2) return null;
  const latest = hits.reduce((a, b) => (a.date > b.date ? a : b));
  const approvalOn = new Date(latest.date.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
  // 임기 시작일: 제목의 "15일 0시부터/15일부터" 패턴, 없으면 재가 다음 날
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
  if (!startsOn) {
    const d = new Date(approvalOn + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + 1);
    startsOn = d.toISOString().slice(0, 10);
  }
  return { approvalOn, startsOn, articles: hits.slice(0, 3) };
}

export function applyAppointment(catalog, entry, confirmed, photo = null) {
  const dayBefore = new Date(confirmed.startsOn + 'T00:00:00Z');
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
  let person = catalog.people.find(p => p.name === entry.name &&
    catalog.terms.some(t => t.personId === p.id));
  if (!person) person = catalog.people.find(p => p.name === entry.name);
  if (!person) {
    person = { id: `auto-${entry.officeId}-holder`, name: entry.name, relatedSourceIds: [] };
    catalog.people.push(person);
  }
  person.relatedSourceIds = [...new Set([...(person.relatedSourceIds ?? []), sourceId])];
  if (photo && !person.photo) person.photo = photo;
  for (const t of catalog.terms) {
    if (t.officeId === entry.officeId && !t.endsOn && t.personId !== person.id) {
      t.endsOn = endsOn;
      t.lastVerifiedOn = confirmed.approvalOn;
      t.verificationSourceIds = [...new Set([...(t.verificationSourceIds ?? []), sourceId])];
    }
  }
  if (!catalog.terms.some(t => t.officeId === entry.officeId && t.personId === person.id && !t.endsOn)) {
    catalog.terms.push({
      officeId: entry.officeId, personId: person.id,
      appointmentAnnouncedOn: confirmed.approvalOn,
      startsOn: confirmed.startsOn, endsOn: null,
      lastVerifiedOn: confirmed.startsOn,
      sourceIds: [sourceId], verificationSourceIds: []
    });
  }
  const office = catalog.offices.find(o => o.id === entry.officeId);
  if (office) office.asOf = confirmed.startsOn;
  return person;
}
