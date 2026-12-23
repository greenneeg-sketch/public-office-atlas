// 이글아이·모두의정치 명단이 서로 일치하고 공개 명단과 다르면 자동 반영한다.
// 동명이인 식별이 필요한 변동은 자동 반영하지 않고 검토 이슈에 맡긴다.
import { readFile, writeFile } from 'node:fs/promises';
import { parseEyes, parseModu, publishedRoster, reviewObservation, sources } from './assembly-observations.js';
import { registerOfficialPhotos } from './assembly-photo.js';

const dryRun = process.argv.includes('--dry-run');
const catalog = JSON.parse(await readFile('data/assembly-members.json', 'utf8'));
async function save() {
  if (!dryRun) await writeFile('data/assembly-members.json', JSON.stringify(catalog, null, 1) + '\n');
}
// 명단 대조가 막혀도, 아직 공식 사진이 없는 의원의 사진은 매번 다시 찾는다.
if ((await registerOfficialPhotos(catalog, { dryRun })).length) await save();

async function download(source) {
  const res = await fetch(source.url, {
    headers: { 'User-Agent': 'PublicOfficeAtlas/1.0 (public legislative roster monitoring)' },
    signal: AbortSignal.timeout(20_000)
  });
  if (!res.ok) throw new Error(`${source.name} HTTP ${res.status}`);
  return res.text();
}
const [eyesRaw, moduRaw] = await Promise.all([download(sources.eyes), download(sources.modu)]);
const published = publishedRoster(catalog);
const report = reviewObservation(parseEyes(JSON.parse(eyesRaw)), parseModu(moduRaw), published, published, new Date());
if (report.status !== 'matched') {
  console.log('명단 대조 검토 필요:', report.reasons?.join(' '));
  process.exit(0);
}

// 기준일을 올릴 때, 현직 명단과 정당·지역구가 같은 열린 이력 기록의
// lastVerifiedOn도 함께 연장한다. 안 그러면 최신 조회에서 이력 출처가 빠진다.
function extendVerified(catalog, date) {
  const current = new Map(catalog.members.map(m => [m.id, m]));
  for (const record of catalog.history?.memberships ?? []) {
    const member = current.get(record.memberId);
    if (!record.endsBefore && member && member.party === record.party
      && member.district === record.district && record.lastVerifiedOn < date) {
      record.lastVerifiedOn = date;
    }
  }
}

const diffs = report.differencesFromPublished;
if (!diffs.length) {
  if (report.snapshot.date > catalog.asOf) {
    catalog.asOf = report.snapshot.date;
    extendVerified(catalog, catalog.asOf);
    await save();
    console.log(`명단 동일, 기준일만 ${report.snapshot.date}로 갱신`);
  } else console.log('명단 변동 없음');
  process.exit(0);
}
if (diffs.some(d => d.type === 'identity_review')) {
  console.log('동명이인 식별 필요 변동이 있어 자동 반영하지 않음');
  process.exit(0);
}
for (const d of diffs) {
  if (d.type === 'updated') {
    const m = catalog.members.find(m => m.name === d.name);
    if (m) { m.party = d.after.party; m.district = d.after.district; }
    console.log(`갱신: ${d.name} ${d.before.party}/${d.before.district} → ${d.after.party}/${d.after.district}`);
  } else if (d.type === 'left_roster') {
    catalog.members = catalog.members.filter(m => !(m.name === d.name && m.district === d.before.district));
    console.log(`제외: ${d.name} (${d.before.district})`);
  } else if (d.type === 'joined_roster') {
    const id = d.after.url?.match(/\/member\/([mp]\d+)$/)?.[1] ?? `auto-${catalog.members.length + 1}`;
    catalog.members.push({
      id, name: d.after.name, party: d.after.party, district: d.after.district,
      committee: '', profileUrl: d.after.crossCheckUrl ?? d.after.url,
      photoUrl: `https://korean-eyes.com/api/member-photo/${id}`
    });
    console.log(`추가: ${d.name} (${d.after.district})`);
  }
}
catalog.asOf = report.snapshot.date;
extendVerified(catalog, catalog.asOf);
await registerOfficialPhotos(catalog, { dryRun });
await save();
console.log(`의원 명단 자동 반영 ${diffs.length}건, 기준일 ${catalog.asOf}, 현재 ${catalog.members.length}명`);
