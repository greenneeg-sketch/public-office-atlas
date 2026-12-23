import { isDate } from '../src/catalog.js';

export const sources = {
  eyes: { name: '이글아이 공개 API', url: 'https://korean-eyes.com/api/v1/members' },
  modu: { name: '모두의정치 국회 명단', url: 'https://modupoly.com/members/' },
  official: {
    name: '대한민국 국회 현직 의원 명단',
    url: 'https://www.assembly.go.kr/portal/cnts/cntsCont/dataA.do?cntsDivCd=NAAS&menuNo=600137'
  }
};

function requireData(condition, message) {
  if (!condition) throw new Error(message);
}

function text(value) {
  return typeof value === 'string' ? value.normalize('NFC').trim().replace(/\s+/gu, ' ') : '';
}

export function districtKey(district) {
  // The law merged the two province names in July 2026. The seat text after the prefix still has to match.
  return district.replace(/^(전남|광주|전라남도|광주광역시|광주특별시) /u, '전남광주통합특별시 ');
}

function key(row) {
  return JSON.stringify([row.name, row.party, districtKey(row.district)]);
}

function roster(date, rows, count, source) {
  requireData(isDate(date), source + ' 기준일을 확인할 수 없습니다.');
  requireData(Array.isArray(rows) && Number.isInteger(count) && count >= 250 && count <= 300
    && rows.length === count, source + ' 의원 수가 명단과 일치하지 않습니다.');
  const members = rows.map(row => {
    const identity = { name: text(row.name), party: text(row.party), district: text(row.district) };
    requireData(identity.name && identity.party && identity.district, source + ' 의원의 필수 항목이 비어 있습니다.');
    return { ...identity, ...(row.url ? { url: row.url } : {}) };
  }).sort((a, b) => key(a).localeCompare(key(b), 'ko'));
  requireData(new Set(members.map(key)).size === members.length, source + ' 명단에 구별할 수 없는 중복 행이 있습니다.');
  return { date, members };
}

export function parseEyes(payload) {
  return roster(payload.generatedAt, payload.members?.map(row => {
    requireData(/^[mp]\d+$/.test(row.id), '이글아이 인물 링크 형식을 확인할 수 없습니다.');
    return { ...row, url: 'https://korean-eyes.com/member/' + row.id };
  }), payload.count, '이글아이');
}

function decodeHtml(value) {
  return value.replace(/<[^>]+>/g, '').replace(/&(?:#(\d+)|#x([0-9a-f]+)|(amp|quot|apos|nbsp|lt|gt));/gi,
    (_, decimal, hex, named) => {
      if (decimal || hex) return String.fromCodePoint(decimal ? Number(decimal) : parseInt(hex, 16));
      return { amp: '&', quot: '"', apos: "'", nbsp: ' ', lt: '<', gt: '>' }[named.toLowerCase()];
    });
}

export function parseModu(html) {
  const date = html.match(/이 명단은 대한민국 국회 현직 의원 자료를\s*(?:<!--.*?-->\s*)*(\d{4}\.\d{2}\.\d{2})/)?.[1]
    .replaceAll('.', '-');
  const count = Number(html.match(/class="directory-count"[^>]*>(\d+)/)?.[1]);
  const entries = [...html.matchAll(/<a class="geo-entry" href="(\/members\/[mp]\d+\/)"><strong>([^<]+)<\/strong><span>([\s\S]*?)<svg/g)];
  const rows = entries.map(([, href, label, metadata]) => {
    const [party, district] = decodeHtml(metadata).split(' · ');
    requireData(label.endsWith(' 국회의원'), '모두의정치 의원 카드의 제목 형식이 바뀌었습니다.');
    return { name: decodeHtml(label).slice(0, -' 국회의원'.length), party, district, url: 'https://modupoly.com' + href };
  });
  return roster(date, rows, count, '모두의정치');
}

export function publishedRoster(catalog) {
  const rows = catalog.members.map(member => ({ ...member, url: member.profileUrl }));
  return roster(catalog.asOf, rows, catalog.members.length, '사이트 공개 명단');
}

function byName(members) {
  const grouped = new Map();
  for (const member of members) {
    if (!grouped.has(member.name)) grouped.set(member.name, []);
    grouped.get(member.name).push(member);
  }
  return grouped;
}

export function compareRosters(before, after) {
  const earlier = byName(before.members);
  const later = byName(after.members);
  const changes = [];
  for (const name of new Set([...earlier.keys(), ...later.keys()])) {
    const old = earlier.get(name) ?? [];
    const next = later.get(name) ?? [];
    const oldKeys = new Set(old.map(key));
    const nextKeys = new Set(next.map(key));
    const removed = old.filter(row => !nextKeys.has(key(row)));
    const added = next.filter(row => !oldKeys.has(key(row)));
    if (!removed.length && !added.length) continue;

    if (old.length > 1 || next.length > 1) {
      changes.push({ type: 'identity_review', name, before: old, after: next });
    } else if (!removed.length || !added.length) {
      changes.push({ type: removed.length ? 'left_roster' : 'joined_roster', name, before: removed[0] ?? null, after: added[0] ?? null });
    } else {
      const [previous] = removed, [current] = added;
      const fields = [];
      if (previous.party !== current.party) fields.push('party');
      if (districtKey(previous.district) !== districtKey(current.district)) fields.push('district');
      changes.push({ type: 'updated', name, fields, before: previous, after: current });
    }
  }
  return changes;
}

export function reviewObservation(eyes, modu, previous, published, checkedAt) {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(checkedAt);
  const discrepancy = compareRosters(eyes, modu);
  const report = {
    schemaVersion: 1,
    checkedAt: checkedAt.toISOString(),
    koreaDate: today,
    sources,
    sourceDates: { eyes: eyes.date, modu: modu.date },
    sourceCounts: { eyes: eyes.members.length, modu: modu.members.length },
    districtNameReference: 'https://www.law.go.kr/lsInfoP.do?efYd=20260701&joNo=029500&lsiSeq=284111'
  };
  const oldest = new Date(today);
  oldest.setUTCDate(oldest.getUTCDate() - 2);
  const reasons = [];
  // One source often lags the other by a day. Identical rosters are still a
  // valid cross-check then; only a real discrepancy, or a lag over two days
  // (a stuck source), needs human review. Otherwise every lag day fails the
  // workflow and sends a false-alarm mail even though nothing changed.
  const dateGapDays = Math.abs((new Date(eyes.date) - new Date(modu.date)) / 86_400_000);
  if (dateGapDays > 2) reasons.push('두 명단의 자료 기준일이 2일 넘게 차이 납니다.');
  if (discrepancy.length) reasons.push('두 명단의 의원·정당·선거구가 일치하지 않습니다.');
  const newestDate = eyes.date > modu.date ? eyes.date : modu.date;
  if (newestDate > today || newestDate < oldest.toISOString().slice(0, 10)) {
    reasons.push('자료 기준일이 한국 날짜 기준 최근 3일 범위를 벗어납니다.');
  }
  const latestKnown = previous.date > published.date ? previous.date : published.date;
  if (newestDate < latestKnown) reasons.push('기존 관측 또는 공개 명부보다 앞선 자료입니다.');
  if (reasons.length) return { ...report, status: 'review_required', reasons, sourceDifferences: discrepancy };

  const moduRows = new Map(modu.members.map(row => [key(row), row]));
  const snapshot = {
    // Both sources confirm this roster; claim only the older date.
    date: eyes.date < modu.date ? eyes.date : modu.date,
    members: eyes.members.map(({ url, ...row }) => {
      const comparison = moduRows.get(key(row));
      return {
        ...row, url, crossCheckUrl: comparison.url,
        ...(row.district !== comparison.district ? { crossCheckDistrict: comparison.district } : {})
      };
    })
  };
  return {
    ...report, status: 'matched', comparedWith: previous.date, publishedAsOf: published.date,
    changes: compareRosters(previous, snapshot),
    differencesFromPublished: compareRosters(published, snapshot),
    snapshot
  };
}

function changeLine(change) {
  if (change.type === 'identity_review') return `- ${change.name} 동명이인 식별 필요`;
  const row = member => member ? [member.name, member.party, member.district].join(' · ') : '명단에 없음';
  const link = change.after?.url ?? change.before?.url;
  return `- ${row(change.before)} → ${row(change.after)}${link ? ` ([프로필](${link}))` : ''}`;
}

// Returns null when nothing needs a human review; otherwise the GitHub issue
// title/body the workflow posts (creating or commenting on the open issue).
export function reviewIssue(report) {
  const differences = report.status === 'matched' ? report.differencesFromPublished : [];
  if (report.status === 'matched' && !differences.length) return null;
  const lines = [
    '자동 명단 대조에서 검토가 필요한 변동이 발견됐습니다.',
    '',
    `- 실행 시각: ${report.checkedAt}`,
    `- 자료 기준일: 이글아이 ${report.sourceDates?.eyes ?? '확인 불가'} · 모두의정치 ${report.sourceDates?.modu ?? '확인 불가'}`
  ];
  if (report.status === 'matched') {
    lines.push(`- 공개 명부 기준일: ${report.publishedAsOf}`,
      `- 공개 명부와의 차이: ${differences.length}건`, '', '### 변경 후보', '',
      ...differences.slice(0, 50).map(changeLine));
    if (differences.length > 50) lines.push('- 나머지 항목은 보고서 아티팩트의 JSON에 기록했습니다.');
  } else {
    lines.push('', '### 검토 사유', '', ...report.reasons.map(reason => '- ' + reason));
    if (report.sourceDifferences?.length) {
      lines.push('', '### 두 명단의 차이', '', ...report.sourceDifferences.slice(0, 50).map(changeLine));
    }
  }
  lines.push('', '### 검토 체크리스트', '',
    '- [ ] 실제 변동일 확인 (관측일·발표일·처리일 구분)',
    '- [ ] 공식 근거 확보 (국회 프로필·회의록·선관위·보도)',
    '- [ ] 공개 데이터 반영 (기존 인물 ID·과거 기록 보존)',
    '- [ ] 경계 날짜 테스트와 공개 사이트 확인',
    '- [ ] `docs/change-reviews.md`에 검토 기록 추가',
    '',
    '반영이 끝나면 이 이슈를 닫아 주세요. 같은 변동이 다시 관측되면 새 이슈 대신 이 이슈에 댓글이 달립니다.');
  return {
    title: `[명단 검토] ${report.koreaDate ?? report.checkedAt.slice(0, 10)} 국회의원 명부 변동 검토`,
    body: lines.join('\n')
  };
}
