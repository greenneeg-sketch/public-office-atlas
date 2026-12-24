// 중앙행정기관의 신설·폐지 보도를 사이트의 기관 목록과 대조한다. catalog는 고치지 않는다.
//   node scripts/check-agency-news.js --report <폴더>
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { detectAgencyChanges, renderAgencies } from '../src/agency-news.js';
import { createSearch, incomplete } from './personnel-search.js';

const { values } = parseArgs({ options: { report: { type: 'string' } } });
if (!values.report) throw new Error('--report 경로가 필요합니다.');
const QUERIES = ['정부조직법 본회의 통과', '정부조직법 시행 출범', '중앙행정기관 공식 출범', '부처 공식 출범', '청 공식 출범', '처 공식 출범', '정부 부처 폐지 확정', '초대 청장 취임', '초대 장관 출범'];
const catalog = JSON.parse(await readFile(new URL('../data/catalog.json', import.meta.url), 'utf8'));
// 이슈를 놓치지 않도록 한 달 치를 본다.
const { searchAll, stats } = createSearch({ days: 30 });
const articles = await searchAll(QUERIES);
// 검색이 불완전하면 열린 이슈를 닫을 수 있어 결과를 쓰지 않는다.
if (incomplete(stats)) throw new Error(`검색 ${stats.requests}건 중 ${stats.failures.length}건 실패`);
const report = renderAgencies(detectAgencyChanges(articles, catalog));
await mkdir(values.report, { recursive: true });
await writeFile(join(values.report, 'summary.md'), report.summary);
if (report.issue) await writeFile(join(values.report, 'issue.md'), report.issue);
console.log(`기사 ${articles.length}건\n${report.summary}`);
