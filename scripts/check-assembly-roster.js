import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import { parseEyes, parseModu, publishedRoster, reviewIssue, reviewObservation, sources } from './assembly-observations.js';

const { values } = parseArgs({ options: {
  archive: { type: 'string' }, report: { type: 'string' },
  eyes: { type: 'string' }, modu: { type: 'string' }, 'checked-at': { type: 'string' }
} });
if (!values.archive || !values.report) throw new Error('--archive 및 --report 경로가 필요합니다.');
if (Boolean(values.eyes) !== Boolean(values.modu)) throw new Error('재검증에는 --eyes와 --modu가 모두 필요합니다.');

const checkedAt = values['checked-at'] ? new Date(values['checked-at']) : new Date();
if (!Number.isFinite(checkedAt.getTime())) throw new Error('--checked-at 형식이 올바르지 않습니다.');
const catalog = JSON.parse(await readFile(new URL('../data/assembly-members.json', import.meta.url), 'utf8'));
const published = publishedRoster(catalog);
const observations = join(values.archive, 'observations');
const names = (await readdir(observations).catch(error => {
  if (error.code === 'ENOENT') return [];
  throw error;
})).filter(name => /^\d{4}-\d{2}-\d{2}_\d{8}T\d{9}Z_[a-f\d]{12}\.json$/.test(name)).sort();
const last = names.length ? JSON.parse(await readFile(join(observations, names.at(-1)), 'utf8')) : null;
const previous = last?.snapshot ?? published;

async function download(source) {
  const response = await fetch(source.url, {
    headers: { 'User-Agent': 'PublicOfficeAtlas/1.0 (public legislative roster monitoring)' },
    signal: AbortSignal.timeout(20_000)
  });
  if (!response.ok) throw new Error(`${source.name} HTTP ${response.status}`);
  return response.text();
}

const local = Boolean(values.eyes);
const results = await Promise.allSettled([
  (local ? readFile(values.eyes, 'utf8') : download(sources.eyes)).then(raw => parseEyes(JSON.parse(raw))),
  (local ? readFile(values.modu, 'utf8') : download(sources.modu)).then(parseModu)
]);
const errors = results.flatMap((result, index) => result.status === 'rejected'
  ? [Object.values(sources)[index].name + ' · ' + result.reason.message] : []);
const report = errors.length
  ? { schemaVersion: 1, status: 'source_error', checkedAt: checkedAt.toISOString(), sources, reasons: errors }
  : reviewObservation(results[0].value, results[1].value, previous, published, checkedAt);

let recorded = null;
if (report.status === 'matched' && (!last || report.snapshot.date !== previous.date || report.changes.length)) {
  const stamp = report.checkedAt.replace(/[-:.]/g, '');
  const digest = createHash('sha256').update(JSON.stringify(report.snapshot)).digest('hex').slice(0, 12);
  recorded = `observations/${report.snapshot.date}_${stamp}_${digest}.json`;
  await mkdir(observations, { recursive: true });
  await writeFile(join(values.archive, recorded), JSON.stringify(report, null, 2) + '\n');
}

function row(member) {
  return member ? [member.name, member.party, member.district].join(' · ') : '명단에 없음';
}

const lines = ['## 국회의원 명부 대조', '', '실행 시각 ' + report.checkedAt];
if (report.status === 'matched') {
  lines.push(`자료 기준일 ${report.snapshot.date} · ${report.snapshot.members.length}명`,
    `이전 대조일 ${report.comparedWith} · 공개 명부 기준일 ${report.publishedAsOf}`,
    `새로 관측한 차이 ${report.changes.length}건 · 공개 명부와의 차이 ${report.differencesFromPublished.length}건`, '');
  for (const [title, changes] of [['이번에 관측한 변동', report.changes],
    ['공개 명부 반영 검토', report.differencesFromPublished]]) {
    if (!changes.length) continue;
    lines.push(`### ${title}`, '');
    for (const change of changes.slice(0, 20)) {
      if (change.type === 'identity_review') lines.push(`- ${change.name} 동명이인 식별 필요`);
      else lines.push(`- ${row(change.before)} → ${row(change.after)}`);
    }
    if (changes.length > 20) lines.push('- 나머지 항목은 JSON에 기록했습니다.');
    lines.push('');
  }
  if (recorded) lines.push('', '관측 기록 ' + recorded);
} else {
  lines.push('', '검토 필요', ...report.reasons.map(reason => '- ' + reason));
}
lines.push('', ...Object.values(sources).map(source => `- [${source.name}](${source.url})`));
const issue = reviewIssue(report);
if (issue) lines.push('', '검토 이슈를 생성하거나 기존 이슈에 댓글을 남깁니다: ' + issue.title);
await mkdir(values.report, { recursive: true });
await writeFile(join(values.report, 'report.json'), JSON.stringify({ ...report, recorded }, null, 2) + '\n');
await writeFile(join(values.report, 'summary.md'), lines.join('\n') + '\n');
if (issue) {
  await writeFile(join(values.report, 'issue-title.txt'), issue.title + '\n');
  await writeFile(join(values.report, 'issue.md'), issue.body + '\n');
} else await writeFile(join(values.report, 'resolved.txt'), `두 명단과 공개 명부가 모두 일치해 닫습니다. (기준일 ${report.snapshot.date}, ${report.snapshot.members.length}명)\n`);
console.log(lines.join('\n'));
if (report.status !== 'matched') process.exitCode = 1;
