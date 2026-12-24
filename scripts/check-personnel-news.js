// 행정부·청와대·국정원·시도지사·북한·백악관·해외 지도자 인사 뉴스를
// Google 뉴스 RSS로 확인해 실행 요약에 적고, 자동 반영 단계가 정하지 못한 단서만 검토 이슈로 만든다.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { checkPersonnelNews, identityReviewLines, settledReview } from '../src/personnel-observations.js';

const { items: recent, errors, hours: HOURS } = await checkPersonnelNews();
// 열려 있는 검토 이슈의 본문과 댓글. 이미 알린 내용은 다시 알리지 않는다.
const known = process.argv.includes('--known')
  ? await readFile(process.argv[process.argv.indexOf('--known') + 1], 'utf8').catch(() => '') : '';
const items = recent;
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
  ? `최근 인사 기사 ${items.length}건 (최근 ${HOURS}시간)`
  : `최근 인사 기사 없음 (최근 ${HOURS}시간)`;
await writeFile(join(reportDir, 'summary.md'), `## 인사 변동 확인\n\n${summary}\n\n${items.map(item => `- [${item.title}](${item.link})`).join('\n')}\n\n동명이인 확인 필요 ${identities.length}명\n`
  + (result ? `\n자동 반영 ${result.applied.length}건, 읽은 기사 ${result.articles}건, 검색 실패 ${result.failures.length}/${result.requests}건, 확인할 단서 ${clues.length}건\n`
    + (result.failed ? '\n**이번 확인은 불완전합니다. 변동이 없다고 볼 수 없습니다.**\n' : '') : '\n자동 반영 결과를 읽지 못했습니다.\n'));
console.log(summary);
// 기사 목록은 실행 요약에만 남긴다. 이슈에는 자동으로 정하지 못한 것만 올린다.
if (identities.length || clues.length) {
  await writeFile(join(reportDir, 'issue-title.txt'), `[인사 검토] ${today} 자동으로 정하지 못한 인사 단서`);
  await writeFile(join(reportDir, 'issue.md'),
    (identities.length ? `자동 반영된 인물과 이름이 같은 기존 인물이 있어 따로 등록했습니다. ` +
      `같은 사람이면 두 기록을 합치고, 확인을 마치면 identityReviewIds를 지우세요.\n\n${identities.join('\n')}\n\n` : '')
    + (clues.length ? `자동으로 확정하지 못한 단서입니다. 다른 매체의 보도가 더 나오면 자동으로 반영됩니다.\n\n${clues.join('\n')}\n` : ''));
} else if (settledReview(result, catalog)) {
  await writeFile(join(reportDir, 'resolved.txt'), '확정하지 못한 단서와 동명이인 확인 대상이 모두 없어져 닫습니다.\n');
}
