// 시장·군수·구청장은 대한민국시장군수구청장협의회가 공개한 회원 명단과 날마다 견준다.
// 명단에서 바뀐 시군구만, 다른 날에도 같은 이름일 때 고친다. 명단이 그대로면 먼저 반영된 새 인사를 되돌리지 않는다.
import { createHash } from 'node:crypto';
import { actingOfficeId, closeTerm } from './appointment-autoapply.js';
import { applyRoster } from './roster-autoapply.js';
import { decideShared } from './shared-seats.js';

export const LOCAL_LIST = 'https://www.namk.or.kr/state/member.php';
export const listPage = page => `${LOCAL_LIST}?gsp_p=${page}`;
const MASS = 12;
const shift = (date, days) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);

/** 명단 한 쪽 → { total, rows: [{ region, district, name }] }. 군수 등이 없는 곳은 '권한대행'이라고만 적혀 있고 name은 null이다. */
export function parseLocalHeads(html) {
  const total = Number(/전국\s*<span>\((\d+)\)<\/span>/.exec(html)?.[1] ?? 0);
  const rows = [...html.matchAll(/<li class="list-con">[\s\S]*?<div>((?:[^<]|<\/?span>)*)<\/div>\s*<p>([^<]*)<\/p>/g)].map(([, region, text]) => {
    const [district, ...rest] = text.trim().split(/\s+/);
    const name = rest.join('');
    return { region: region.replace(/<[^>]+>|\s/g, ''), district, name: /^(?:권한대행|직무대행|직무대리|공석)?$/.test(name) ? null : name };
  });
  return { total, rows };
}

/** 여러 쪽을 합친다. 일부만 읽혔으면 물러난 것으로 볼 수 있어 오류로 끝낸다. */
export function joinPages(pages) {
  const total = pages[0]?.total ?? 0;
  const rows = [...new Map(pages.flatMap(p => p.rows).map(row => [`${row.region} ${row.district}`, row])).values()];
  if (total < 200 || rows.length !== total) throw new Error(`시장·군수·구청장 명단을 다 읽지 못했습니다(${rows.length}/${total}곳).`);
  const odd = rows.filter(row => row.name && !/^[가-힣]{2,5}$/.test(row.name));
  if (odd.length) throw new Error(`시장·군수·구청장 이름을 읽지 못했습니다(${odd.slice(0, 3).map(row => `${row.district} ${row.name}`).join(', ')}).`);
  return rows;
}

export function localSeats(rows, catalog) {
  const orgs = new Map(catalog.organizations.map(o => [o.id, o]));
  const listed = new Map(rows.map(row => [`${row.region} ${row.district}`, row]));
  return catalog.offices.filter(o => (o.aliases ?? []).includes('기초자치단체장') && !o.structureUntil && !/대행$/.test(o.title)).flatMap(office => {
    const org = orgs.get(office.organizationId);
    const row = listed.get(`${orgs.get(org.parentId)?.name} ${org.name.split(' ').at(-1)}`);
    return row ? [{ key: office.id, officeId: office.id, title: office.title, district: org.name, people: row.name ? [{ name: row.name }] : [] }] : [];
  });
}

// 전국 지방선거로 새 임기가 시작되는 7월 1일 무렵에만 한꺼번에 바뀔 수 있다.
export const afterElection = today => (Number(today.slice(0, 4)) - 2026) % 4 === 0 && today.slice(5) >= '07-01' && today.slice(5) <= '10-31';

export function settleLocalHeads(catalog, seats, state, today) {
  const memory = { ...state.memory }, applied = [];
  for (const seat of seats) memory[seat.key] ??= seat.people.map(p => p.name);
  const { ready, held, pending } = decideShared(seats, state.memory, state.pending ?? {}, today);
  if (ready.length > MASS && !afterElection(today)) {
    return { memory, pending, applied, held: ready.map(seat => ({ ...seat, reason: `선거철이 아닌데 ${ready.length}곳이 한꺼번에 바뀜` })) };
  }
  const sourceId = `local-heads-${today}`;
  for (const seat of ready) {
    // 이름이 같은 다른 공직자와 섞지 않는다. 같은 시군구를 맡았던 사람만 같은 사람으로 본다.
    const offices = new Set([seat.officeId, actingOfficeId(catalog, seat.officeId)]);
    const belongs = person => catalog.terms.some(t => t.personId === person.id && t.officeId === seat.officeId);
    const result = applyRoster(catalog, [{ ...seat, sourceId, leavesOn: () => shift(seat.since, -1) }], state.memory, { today, belongs, flagNamesakes: true });
    if (result.skipped.length) { held.push({ ...seat, reason: '이름이 같은 사람이 여럿이라 누구인지 정할 수 없음' }); continue; }
    memory[seat.key] = seat.people.map(p => p.name);
    delete pending[seat.key];
    // 새 단체장이 들어오면 권한대행을 끝낸다.
    if (seat.people.length) for (const term of catalog.terms) {
      if (!term.endsOn && term.officeId !== seat.officeId && offices.has(term.officeId)) closeTerm(term, shift(seat.since, -1), sourceId);
    }
    applied.push(...result.applied.map(a => ({ ...a, text: `${seat.district} ${a.text}` })));
  }
  if (applied.length) catalog.sources.push({ id: sourceId, kind: 'official', title: `대한민국시장군수구청장협의회 · 회원 명단 (${today} 확인)`, url: LOCAL_LIST, datedOn: today });
  return { memory, pending, held, applied };
}

export function renderLocalHeads(catalog, seats, { pending, held, applied }, today) {
  const people = new Map(catalog.people.map(p => [p.id, p.name]));
  const link = `[협의회 명단](${LOCAL_LIST})`;
  const lines = held.map(seat => `- **${seat.district} ${seat.title}**: ${link}이 바뀌었지만 자동으로 고치지 않음: ${seat.reason}`);
  for (const seat of seats) {
    if (pending[seat.key]) continue;
    const open = catalog.terms.filter(t => t.officeId === seat.officeId && !t.endsOn);
    const ours = open.map(t => people.get(t.personId)).join(', '), official = seat.people.map(p => p.name).join(', ');
    // 보도로 먼저 바뀐 자리는 협의회가 명단을 고칠 때까지 60일을 기다린다.
    const recent = catalog.terms.some(t => t.officeId === seat.officeId && [t.firstVerifiedOn, t.endsOn].some(on => on > shift(today, -60)));
    if (ours !== official && !recent) lines.push(`- **${seat.district} ${seat.title}**: ${link}과 다름 (명단: ${official || '권한대행'}, 사이트: ${ours || '공석'})`);
  }
  const waiting = Object.entries(pending).filter(([key]) => !held.some(h => h.key === key))
    .map(([key, p]) => `- ${seats.find(s => s.key === key)?.title ?? key}: 바뀐 이름(${p.people.join(', ') || '권한대행'})을 ${p.since}에 처음 봄. 다른 날에도 같으면 반영`);
  const fingerprint = createHash('sha256').update([...lines].sort().join('\n')).digest('hex').slice(0, 16);
  return {
    summary: `## 시장·군수·구청장 명단\n\n${seats.length}곳 확인, 자동 반영 ${applied.length}건, 확인 필요 ${lines.length}건 (${today})\n`
      + [...applied.map(a => `\n- 반영: ${a.text}`), ...waiting.map(l => `\n${l}`), ...lines.map(l => `\n${l}`)].join('') + '\n',
    issue: lines.length ? `시장·군수·구청장 협의회 명단이 사이트와 다르지만 자동으로 정하지 못했습니다.\n\n${lines.join('\n')}\n\n차이가 없어지면 자동으로 닫힙니다.\n\n<!-- local-heads:${fingerprint} -->\n` : null
  };
}
