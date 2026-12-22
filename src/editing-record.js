export function createEditingRecord(api, selection) {
  const { id, date, officeId, partyRole } = selection;
  const { data, meta } = api.search({ id, date });
  const [person] = data;
  if (!person) return null;

  const isRoleSelection = Boolean(officeId || partyRole);
  const role = isRoleSelection ? person.roles.find(item => officeId ? item.id === officeId
    : item.kind === 'party' && item.organization === partyRole.party && item.title === partyRole.title) : null;
  const membership = person.membership;
  if (isRoleSelection ? !role : !membership) return null;
  const reference = role ?? { kind: 'membership', ...membership };
  return {
    schemaVersion: 1,
    date: reference.date,
    demo: meta.demo,
    person: {
      id: person.id, name: person.name, profileUrl: person.profileUrl,
      ...(person.nativeName ? { nativeName: person.nativeName } : {})
    },
    reference,
    membership,
    photo: Object.hasOwn(selection, 'photo') ? selection.photo : person.photo,
    relatedSources: person.relatedSources
  };
}

export function editingMemo(record) {
  const { person, reference, membership, photo } = record;
  const title = reference.kind === 'membership'
    ? `제${reference.assembly}대 국회의원`
    : reference.title.startsWith(reference.organization) ? reference.title : [reference.organization, reference.title].join(' ');
  const lines = [person.name + ' | ' + title, '조회 기준일 ' + record.date];
  if (person.nativeName) lines.push('원어 이름 ' + person.nativeName);
  if (record.demo) lines.push('예시 데이터');

  if (reference.verification === 'election_only') {
    lines.push('선출 기록 · 재임 별도 확인');
  }
  const term = reference.term;
  if (term?.label) lines.push(term.label);
  if (term?.firstVerifiedOn) lines.push('등록 근거의 첫 확인일 ' + term.firstVerifiedOn);
  if (term?.startsOn && reference.verification !== 'election_only') {
    const end = term.endsBefore ? term.endsBefore + ' 전까지'
      : term.endsOn ? term.endsOn + (term.endsOnEstimated ? ' (추정)' : '') : (term.lastVerifiedOn ? term.lastVerifiedOn + '까지 확인' : null);
    lines.push('확인 기간 ' + [term.startsOn, end].filter(Boolean).join(' ~ '));
  }
  if (reference.status) {
    lines.push('직책 상태 ' + reference.status.label + ' · ' + reference.status.startsOn + '부터');
  }
  if (membership) {
    const affiliation = [membership.party, membership.district, membership.committee].filter(Boolean).join(' · ');
    lines.push('의원 정보 (' + membership.date + ') ' + affiliation);
    if (membership.termNote) lines.push(membership.termNote);
  }

  const sources = new Map([...reference.sources, ...(reference.status?.sources ?? []),
    ...(membership?.sources ?? [])].filter(source => source?.url).map(source => [source.url, source.title]));
  if (sources.size) {
    lines.push('', '인물·직책 근거', ...[...sources].map(([url, label]) => label + ' ' + url));
  }
  if (person.profileUrl) lines.push('공식 프로필 ' + person.profileUrl);
  if (photo) {
    lines.push('', '사진 ' + photo.credit, '촬영일 ' + (photo.capturedOn ?? '미확인'));
    if (photo.originalUrl) lines.push('원본 ' + photo.originalUrl);
    if (photo.license?.label) lines.push('이용 조건 ' + [photo.license.label, photo.license.url].filter(Boolean).join(' '));
    for (const source of photo.sources) lines.push(source.title + ' ' + source.url);
  }
  return lines.join('\n');
}

export function editingFilename(record) {
  const { id, name } = record.person;
  const safe = value => value.normalize('NFC').replace(/[^\p{L}\p{N}_-]+/gu, '-');
  return [safe(name), safe(id), record.date].join('_') + '.json';
}
