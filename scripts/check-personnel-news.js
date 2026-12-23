// 행정부·청와대·국정원·시도지사·북한·백악관·해외 지도자 인사 뉴스를
// Google 뉴스 RSS로 확인해, 최근 기사가 있으면 검토 이슈 본문을 만든다.
// 자동 반영은 하지 않는다. 공식 근거 확인 후 사람이 data/catalog.json을 고친다.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { checkPersonnelNews, identityReviewLines } from '../src/personnel-observations.js';

const { items: recent, errors, hours: HOURS } = await checkPersonnelNews();
// 열려 있는 검토 이슈의 본문과 댓글. 이미 알린 내용은 다시 알리지 않는다.
const known = process.argv.includes('--known')
  ? await readFile(process.argv[process.argv.indexOf('--known') + 1], 'utf8').catch(() => '') : '';
const items = recent.filter(item => !known.includes(`[${item.title}]`));
for (const { query, reason } of errors) console.error(`query error: ${query}: ${reason}`);
const catalog = JSON.parse(await readFile(new URL('../data/catalog.json', import.meta.url), 'utf8'));
const identities = identityReviewLines(catalog).filter(line => !known.includes(line));
// 자동 반영 단계가 남긴 결과: 확정하지 못한 단서와 검색 실패
const result = process.env.PERSONNEL_RESULT
  ? JSON.parse(await readFile(process.env.PERSONNEL_RESULT, 'utf8').catch(() => 'null')) : null;
const kinds = { successor: '후임', resignation: '이탈', death: '별세', suspension: '직무정지', acting: '대행' };
const clues = (result?.review ?? []).filter(x => !known.includes(`[${x.articles[0].title}]`)).map(({ type, title, holderName, name, reason, articles }) =>
  `- **${title}** ${kinds[type]}: ${name} (등록된 현직 ${holderName ?? '없음'}, ${reason}) [${articles[0].title}](${articles[0].link})`);
const reportDir = process.argv.includes('--report')
  ? process.argv[process.argv.indexOf('--report') + 1] : '.';
await mkdir(reportDir, { recursive: true });
const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
const summary = items.length
  ? `새로 알릴 인사 기사 ${items.length}건 (최근 ${HOURS}시간)`
  : `새로 알릴 인사 기사 없음 (최근 ${HOURS}시간)`;
await writeFile(join(reportDir, 'summary.md'), `## 인사 변동 확인\n\n${summary}\n\n동명이인 확인 필요 ${identities.length}명\n`
  + (result ? `\n자동 반영 ${result.applied.length}건, 읽은 기사 ${result.articles}건, 검색 실패 ${result.failures.length}/${result.requests}건, 확인할 단서 ${clues.length}건\n`
    + (result.failed ? '\n**이번 확인은 불완전합니다. 변동이 없다고 볼 수 없습니다.**\n' : '') : '\n자동 반영 결과를 읽지 못했습니다.\n'));
console.log(summary);
if (items.length || identities.length || clues.length) {
  const lines = items.map(item =>
    `- [${item.title}](${item.link}) (${item.date.toISOString().slice(0, 16).replace('T', ' ')} UTC)`);
  await writeFile(join(reportDir, 'issue-title.txt'), `[인사 검토] ${today} 공직 인사 변동 확인`);
  const identityText = identities.length ? `자동 반영된 인물과 이름이 같은 기존 인물이 있어 따로 등록했습니다. ` +
    `같은 사람이면 두 기록을 합치고, 확인을 마치면 identityReviewIds를 지우세요.\n\n${identities.join('\n')}\n\n` : '';
  await writeFile(join(reportDir, 'issue.md'),
    identityText + (clues.length ? `자동으로 확정하지 못한 단서입니다.\n\n${clues.join('\n')}\n\n` : '') + `최근 ${HOURS}시간 인사 관련 기사입니다. 지명/후보 발표와 실제 임명·취임·사임을 구분하고, ` +
    `공식 근거(실제 적용일)와 사진 출처 표시를 확인한 뒤 data/catalog.json에 반영하세요. ` +
    `확정 보도는 자동 반영되므로, 이 이슈에는 애매한 변동(사의 표명·정기인사 명단 등)만 남았을 수 있습니다.\n\n` +
    lines.join('\n') + '\n');
}
