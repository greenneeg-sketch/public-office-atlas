// 공식 명단에서 새로 생기거나 사라진 직책을 정한다. 이틀 이어서 같을 때만 고치고, 지난 기록은 지우지 않는다.
import { closeTerm } from './appointment-autoapply.js';

const dayBefore = iso => new Date(Date.parse(iso) - 86_400_000).toISOString().slice(0, 10);
const nameOf = entry => entry.replace(/:[^:]*$/, '');
const squash = value => value.replace(/[^\p{L}\p{N}]/gu, '');
const pairs = title => { const t = squash(title).replace(/비서관$/, ''); return Array.from({ length: Math.max(0, t.length - 1) }, (_, i) => t.slice(i, i + 2)); };
function alike(a, b) {
  const x = pairs(a), y = pairs(b);
  return x.length > 0 && 2 * x.filter(p => y.includes(p)).length / (x.length + y.length) >= 0.5;
}

// listed: 오늘 명단의 모든 자리 [{ key, title, people, office(등록된 직책), retired(전에 사라진 직책) }], memory: 지난번 snapshot
// officeFor(key): 지난번 자리의 직책, create(seat): 새 직책의 칸을 채운다. 자리를 정할 수 없으면 null
export function settleStructure(catalog, listed, memory, pending, { today, sourceId, create, officeFor = key => catalog.offices.find(o => !o.structureUntil && squash(o.title) === key), fields = () => ({}) }) {
  const result = { applied: [], held: [], pending: {}, memory: { ...memory } };
  if (!memory) return { ...result, memory };
  const keys = new Set(listed.map(s => s.key)), matched = new Map(listed.filter(s => s.office).map(s => [s.office.id, s]));
  const changes = [
    ...listed.filter(s => !s.office).map(seat => ({ type: 'new', key: seat.key, title: seat.title, seat })),
    ...Object.keys(memory).filter(key => !keys.has(key)).flatMap(key => {
      const office = officeFor(key);
      return office ? [{ type: matched.has(office.id) ? 'title' : 'gone', key, title: office.title, office }] : [];
    })
  ];
  for (const c of changes) {
    const old = pending?.[c.key];
    c.since = old?.type === c.type ? old.since : today;
    result.pending[c.key] = { type: c.type, since: c.since };
  }
  const hold = (list, reason) => { for (const c of list) result.held.push({ key: c.key, title: c.title, type: c.type, reason }); };
  const total = Object.keys(memory).length;
  if (changes.length > Math.max(6, total / 4)) { hold(changes, `${total}자리 가운데 ${changes.length}자리가 한꺼번에 생기거나 사라짐`); return result; }
  // 기구도의 한 묶음이 통째로 사라지면 페이지 모양이 바뀐 것일 수 있다.
  const section = key => (key.includes('/') ? key.split('/')[0] : null);
  const lost = key => section(key) && ![...keys].some(k => section(k) === section(key)) && Object.keys(memory).filter(k => section(k) === section(key)).length > 2;
  const ready = changes.filter(c => c.since < today && !(c.type === 'gone' && lost(c.key)));
  hold(changes.filter(c => c.type === 'gone' && lost(c.key)), '묶음이 통째로 사라짐');
  const settle = c => delete result.pending[c.key];
  const touch = (office, seat, id) => { office.asOf = today; office.structureSourceIds = [...new Set([...(office.structureSourceIds ?? []), id])]; Object.assign(office, fields(seat)); };
  const rename = (office, title, seat) => {
    // 명단에서 확인한 사람의 확인일도 함께 옮겨야 화면에 공석으로 나오지 않는다.
    for (const term of catalog.terms) if (term.officeId === office.id && !term.endsOn) {
      const { name } = catalog.people.find(p => p.id === term.personId);
      if (seat.people.some(p => squash(p.name) === squash(name))) term.lastVerifiedOn = today;
    }
    office.aliases = [...new Set([...(office.aliases ?? []), office.title])].filter(a => a !== title);
    office.title = title;
  };

  const fresh = ready.filter(c => c.type === 'new');
  for (const c of ready.filter(x => x.type === 'title')) {
    const seat = matched.get(c.office.id), before = c.office.title;
    rename(c.office, seat.title, seat);
    touch(c.office, seat, sourceId(seat));
    delete result.memory[c.key];
    result.applied.push({ officeId: c.office.id, text: `직책 이름: ${before} → ${seat.title}` });
    settle(c);
  }
  for (const c of ready.filter(x => x.type === 'gone')) {
    const { office } = c, people = (memory[c.key] ?? []).map(nameOf).sort().join();
    // 같은 사람이 맡은 비슷한 이름이 함께 생겼으면 이름만 바뀐 것이다.
    const twin = people && fresh.find(n => !n.done && !n.seat.retired && section(n.key) === section(c.key) && alike(n.title, c.title)
      && n.seat.people.map(p => p.name).sort().join() === people);
    const made = twin && create(twin.seat);
    if (made) {
      const before = office.title;
      rename(office, made.title, twin.seat);
      touch(office, twin.seat, sourceId(twin.seat));
      result.memory[twin.key] = memory[c.key];
      delete result.memory[c.key];
      result.applied.push({ officeId: office.id, text: `직책 이름: ${before} → ${made.title}` });
      twin.done = true; settle(twin); settle(c);
      continue;
    }
    const until = dayBefore(c.since), id = sourceId(c);
    for (const term of catalog.terms) if (term.officeId === office.id && !term.endsOn) closeTerm(term, until, id);
    office.structureUntil = until;
    office.asOf = today;
    office.structureSourceIds = [...new Set([...(office.structureSourceIds ?? []), id])];
    delete office.vacant;
    // 상급 직책이 사라져도 아래 직책은 조직도에 남아야 한다.
    for (const child of catalog.offices) if (child.parentId === office.id && !child.structureUntil) child.parentId = office.parentId ?? null;
    delete result.memory[c.key];
    result.applied.push({ officeId: office.id, text: `명단에서 사라진 직책: ${office.title}` });
    settle(c);
  }
  for (const c of fresh.filter(x => !x.done)) {
    const { seat } = c, id = sourceId(seat);
    let office = seat.retired;
    if (office) {
      for (const term of catalog.terms) {
        const person = catalog.people.find(p => p.id === term.personId);
        if (term.officeId !== office.id || term.endsOn !== office.structureUntil || !term.endsOnEstimated || !seat.people.some(p => squash(p.name) === squash(person.name))) continue;
        term.endsOn = null;
        delete term.endsOnEstimated;
        term.lastVerifiedOn = today;
      }
      delete office.structureUntil;
      touch(office, seat, id);
    } else {
      const made = create(seat);
      if (!made) { hold([c], '어느 묶음의 어떤 직책인지 정할 수 없음'); continue; }
      const serial = `${made.id}-${today.replaceAll('-', '')}`;
      let n = 1;
      while (catalog.offices.some(o => o.id === `${serial}-${n}`)) n++;
      office = { ...made, id: `${serial}-${n}`, asOf: today, structureFrom: c.since, structureSourceIds: [id] };
      catalog.offices.push(office);
    }
    if (!seat.people.length) office.vacant = true;
    // 빈 자리로 기억해 두면 applyRoster가 사람을 채운다.
    result.memory[c.key] = [];
    result.applied.push({ officeId: office.id, text: `${seat.retired ? '다시 나타난' : '새'} 직책: ${office.title}` });
    settle(c);
  }
  return result;
}

// 오늘 처음 본 새 직책·사라진 직책은 이튿날 자동으로 정하므로 아직 알리지 않는다.
export const settling = (findings, pending, today) => findings.filter(f => !['missing', 'unlisted'].includes(f.type) || pending?.[f.key]?.since !== today);
