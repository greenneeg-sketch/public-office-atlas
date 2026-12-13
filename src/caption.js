// 방송 자막 표기 생성: people-api 검색 결과 1건 → 자막용 이름/직책 줄.
// 동명이인은 이름만으로 확정하지 않는다. 후보가 여럿이면 ambiguous로 표시한다.
export function captionFor(person) {
  if (!person) return null;
  const role = person.roles?.[0];
  const membership = person.membership;
  let title = role?.title ?? membership?.title ?? '';
  let affiliation = role?.organization ?? '';
  if (!role && membership) {
    affiliation = [membership.party, membership.district].filter(Boolean).join(' · ');
  }
  return {
    id: person.id,
    name: person.name,
    title,
    affiliation,
    // 자막 한 줄: "조정식 국회의장" / 두 줄 표기용 분리 필드도 함께 제공
    line: [person.name, title].filter(Boolean).join(' '),
    photo: person.photo ?? null,
    sources: [...(role?.sources ?? []), ...(membership?.sources ?? [])]
  };
}

export function captionFromSearch(result) {
  const data = result?.data ?? [];
  if (!data.length) return { status: 'not_found', candidates: [] };
  if (data.length > 1) {
    return { status: 'ambiguous', candidates: data.map(captionFor) };
  }
  return { status: 'ok', caption: captionFor(data[0]) };
}
