// 청와대가 공개한 비서관급 명단과 catalog의 현직자를 대조한다. catalog는 고치지 않는다.
import { createHash } from 'node:crypto';
import { officeholdersOn } from '../src/catalog.js';

export const ROSTER_URL = 'https://www.president.go.kr/information-disclosure/proactive';
const MIN_ROWS = 30;
const squash = value => value.normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, '');
const plain = html => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ').replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ').trim();

export function parseRoster(html) {
  const tables = [...html.matchAll(/<table\b[\s\S]*?<\/table>/gi)].map(match => match[0])
    .filter(table => /비서관급\s*인사/.test(plain(table.match(/<caption[\s\S]*?<\/caption>/i)?.[0] ?? '')));
  const rows = tables.flatMap(table => [...table.matchAll(/<tr\b[\s\S]*?<\/tr>/gi)].flatMap(([row]) => {
    const cells = [...row.matchAll(/<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map(cell => plain(cell[2]));
    if (cells.length !== 2 || cells[1] === '성명' || !cells[0]) return [];
    return [{ title: cells[0], name: /^(공석|-)?$/.test(cells[1]) ? null : cells[1] }];
  }));
  // 페이지 구조가 바뀌어 일부만 읽은 결과를 '변동'으로 알리지 않는다.
  if (rows.length < MIN_ROWS) throw new Error(`비서관급 명단을 ${rows.length}명만 읽었습니다. 페이지 구조를 확인하세요.`);
  return rows;
}

const findOffice = (offices, key) => offices.find(o => squash(o.title) === key)
  ?? offices.find(o => (o.aliases ?? []).some(alias => squash(alias) === key));

const executive = (catalog, retired = false) => catalog.offices.filter(o => o.organizationId === 'executive' && Boolean(o.structureUntil) === retired);

// 명단의 모든 자리. 등록되지 않은 자리도 순서대로 담는다.
export function rosterList(rows, catalog) {
  const seats = new Map();
  for (const { title, name } of rows) {
    const key = squash(title);
    if (!seats.has(key)) seats.set(key, { key, title, people: [], office: findOffice(executive(catalog), key), retired: findOffice(executive(catalog, true), key) });
    if (name) seats.get(key).people.push({ name, no: null });
  }
  return [...seats.values()];
}

// 명단은 상급자별로 묶여 있다. 앞뒤 자리의 상급자가 같으면 그 아래에, 아니면 비서실장 아래에 둔다.
export function newSecretary(seat, listed, catalog) {
  const at = listed.indexOf(seat);
  const [before, after] = [listed.slice(0, at).findLast(s => s.office), listed.slice(at + 1).find(s => s.office)].map(s => s?.office.parentId);
  const chief = catalog.offices.find(o => o.title === '대통령비서실장');
  const parentId = /수석비서관$|보좌관$/.test(seat.title) ? chief?.parentId ?? null : before && before === after ? before : chief?.id ?? null;
  return { id: 'secretary-roster', organizationId: 'executive', title: seat.title, parentId };
}

// 공개 명단의 자리를 등록된 직책과 잇는다. 자동 반영에 쓴다.
export function rosterSeats(rows, catalog) {
  const offices = executive(catalog);
  const seats = new Map();
  for (const { title, name } of rows) {
    const key = squash(title);
    const office = findOffice(offices, key);
    if (!office) continue;
    if (!seats.has(key)) seats.set(key, { officeId: office.id, key, people: [] });
    if (name) seats.get(key).people.push({ name, no: null });
  }
  return [...seats.values()];
}

export function compareRoster(rows, catalog, now = Date.now()) {
  const offices = officeholdersOn(catalog, catalog.asOf, true, now).filter(o => o.organizationId === 'executive');
  const listed = new Map();
  for (const { title, name } of rows) {
    const key = squash(title);
    if (!listed.has(key)) listed.set(key, { title, names: [] });
    if (name) listed.get(key).names.push(name);
  }
  const findings = [];
  const matched = new Set();
  for (const [key, { title, names }] of listed) {
    const office = findOffice(offices, key);
    if (!office) { findings.push({ type: 'missing', key, title, official: names, catalog: [] }); continue; }
    matched.add(office.id);
    const current = office.holders.map(holder => holder.name);
    if (names.map(squash).sort().join() !== current.map(squash).sort().join()) {
      findings.push({ type: 'changed', title, official: names, catalog: current });
    }
  }
  for (const office of offices) {
    if (matched.has(office.id)) continue;
    // 명단에 없다고 사이트에 이미 표시한 사람은 다시 알리지 않는다.
    const cited = office.holders.filter(holder => !holder.term.label?.includes('공식 명단에 직책 없음') &&
      [...holder.term.sources, ...holder.term.verificationSources].some(source => source.url === ROSTER_URL));
    if (cited.length) findings.push({ type: 'unlisted', key: squash(office.title), title: office.title, official: [], catalog: cited.map(h => h.name) });
  }
  return findings;
}

const names = list => list.length ? list.join(', ') : '공석';
const describe = {
  changed: f => `- **${f.title}**: 공식 명단 ${names(f.official)} / 사이트 ${names(f.catalog)}`,
  missing: f => `- **${f.title}**: 공식 명단 ${names(f.official)} / 사이트에 직책 없음`,
  unlisted: f => `- **${f.title}**: 공식 명단에 직책 없음 / 사이트 ${names(f.catalog)}`
};

export function renderReport(findings, total) {
  const lines = findings.map(f => describe[f.type](f)).sort();
  const fingerprint = createHash('sha256').update(lines.join('\n')).digest('hex').slice(0, 16);
  return {
    fingerprint,
    summary: `## 청와대 비서관급 명단 대조\n\n공식 명단 ${total}건, 확인할 차이 ${lines.length}건\n\n${lines.join('\n')}\n`,
    issue: lines.length ? `[청와대 공개 명단](${ROSTER_URL}) ${total}건과 사이트 데이터를 대조한 결과입니다. ` +
      `명단에서 바뀐 자리는 자동으로 반영했고, 아래는 자동으로 정할 수 없어 남은 차이입니다.\n\n` +
      `${lines.join('\n')}\n\n명단에 없는 직책은 공개 대상이 아닐 수도 있으므로 폐지로 단정하지 마세요. ` +
      `차이가 모두 없어지면 이 이슈는 자동으로 닫힙니다.\n\n<!-- secretariat-roster:${fingerprint} -->\n` : null
  };
}
