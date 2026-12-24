// 해외 직책(북한 제외)의 현직자를 영문 위키백과 직책 문서와 위키데이터 인물 기록으로 확인한다.
// 두 곳이 같은 사람을 가리키고 그 상태가 다음 날에도 이어질 때만 바꾼다. 장난 편집은 대개 하루 안에 되돌려진다.
import { createHash } from 'node:crypto';

const STUCK_DAYS = 3;
const FRESH_DAYS = 120;
const ACTING = '직무대행';
const days = (from, to) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

// 직책 문서 정보상자의 incumbent 항목. 항목이 없거나 비었으면 읽지 못한 것(null)으로 본다.
export function incumbentOf(wikitext) {
  const text = wikitext.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref\b[^>]*\/>|<ref\b[\s\S]*?<\/ref>/g, '');
  const value = text.match(/\|\s*incumbent\s*=([^\n]*(?:\n(?!\s*(?:\||\}\}))[^\n]*)*)/)?.[1].trim();
  if (!value) return null;
  const article = value.match(/\[\[(?!File:|Image:)([^\]|#]+)/)?.[1].trim() ?? null;
  if (!article && !/vacant/i.test(value)) return null;
  return { article, acting: Boolean(article) && /\bacting\b/i.test(value) };
}

// 위키데이터 인물 문서의 '직위(P39)' 기록에서 이 직책의 재임 여부와 취임일을 읽는다.
export function termRecord(entity, positions) {
  const claims = (entity?.claims?.P39 ?? []).filter(c => c.rank !== 'deprecated' && positions.includes(c.mainsnak.datavalue?.value?.id));
  const open = claims.filter(c => !c.qualifiers?.P582);
  const starts = open.flatMap(c => c.qualifiers?.P580 ?? []).map(q => q.datavalue?.value).filter(v => v?.precision === 11).map(v => v.time.slice(1, 11));
  return { open: open.length > 0, ended: claims.length > 0 && !open.length, startsOn: starts.sort().at(-1) ?? null };
}

const parse = text => { const i = text.lastIndexOf(':Q'); return { name: text.slice(0, i), no: text.slice(i + 1) }; };

// rows: [{ officeId, unread, person: { name, no } | null, acting, record, previousRecord }]
// remembered: 직책마다 지난번에 확정한 사람, pending: 아직 확정하지 못한 변화
export function decide(rows, remembered, pending, today) {
  const seats = [], next = {};
  for (const row of rows) {
    const { officeId } = row;
    const kept = { officeId, key: officeId, people: (remembered[officeId] ?? []).map(parse) };
    const want = row.unread ? 'unread' : !row.person ? 'vacant' : row.person.no + (row.acting ? ' acting' : '');
    const same = !row.unread && (row.person ? kept.people.some(p => p.no === row.person.no) : !kept.people.length);
    if (same) { seats.push(kept); continue; }
    const before = pending[officeId];
    const since = before?.want === want ? before.since : today;
    const agreed = !row.unread && (row.person && !row.acting ? row.record.open : row.record?.open || row.previousRecord?.ended || !kept.people.length);
    if (agreed && since < today) {
      const startsOn = row.record?.startsOn;
      seats.push({ officeId, key: officeId, people: row.person ? [row.person] : [],
        ...(startsOn && startsOn <= today && days(startsOn, today) <= FRESH_DAYS ? { startsOn } : {}), ...(row.acting ? { label: ACTING } : {}) });
      continue;
    }
    next[officeId] = { want, ...(row.person ? { name: row.person.name } : {}), since };
    seats.push(kept);
  }
  return { seats, pending: next };
}

// 대행이던 사람이 정식으로 취임하면 대행 표시를 지운다.
export function settleActing(catalog, rows, today) {
  const settled = [];
  for (const row of rows) {
    if (row.unread || row.acting || !row.person || !row.record.open) continue;
    const term = catalog.terms.find(t => t.officeId === row.officeId && !t.endsOn && t.label === ACTING
      && catalog.people.find(p => p.id === t.personId)?.wikidataId === row.person.no);
    if (!term) continue;
    delete term.label;
    term.lastVerifiedOn = today;
    settled.push({ officeId: row.officeId, text: `${row.person.name} 직무대행에서 정식 취임` });
  }
  return settled;
}

export function renderForeignReport(remembered, pending, catalog, today) {
  const orgs = new Map(catalog.organizations.map(o => [o.id, o.name]));
  const lines = Object.entries(pending).map(([id, p]) => {
    const office = catalog.offices.find(o => o.id === id);
    const now = (remembered[id] ?? []).map(text => parse(text).name).join(', ') || '없음';
    const seen = p.want === 'unread' ? '직책 문서에서 현직자를 읽지 못함' : p.want === 'vacant' ? '공석으로 적힘' : `${p.name}${p.want.endsWith('acting') ? '(대행)' : ''}`;
    return { stuck: days(p.since, today) >= STUCK_DAYS, text: `- **${orgs.get(office.organizationId) ?? ''} ${office.title}**: 위키백과 ${seen} / 사이트 ${now} (${p.since}부터)` };
  });
  const stuck = lines.filter(l => l.stuck).map(l => l.text).sort();
  const hash = createHash('sha256').update(stuck.join('\n')).digest('hex').slice(0, 16);
  return {
    summary: `## 해외 인사 대조\n\n직책 ${Object.keys(remembered).length}개, 확인 중인 변화 ${lines.length}건\n\n${lines.map(l => l.text).join('\n')}\n`,
    issue: stuck.length ? `위키백과의 현직자가 사이트와 다른데, 위키데이터 기록과 맞지 않아 ${STUCK_DAYS}일 넘게 자동으로 정하지 못했습니다.\n\n${stuck.join('\n')}\n\n`
      + `두 곳이 맞으면 자동으로 반영하고 이 이슈를 닫습니다.\n\n<!-- foreign-holders:${hash} -->\n` : null
  };
}
