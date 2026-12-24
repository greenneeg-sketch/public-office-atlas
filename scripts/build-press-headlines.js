// '공직 인물 뉴스'의 언론 보도 목록을 만든다. 제목·매체·원문 링크만 담고 본문과 사진은 가져오지 않는다.
//   node scripts/build-press-headlines.js [<apply-confirmed-appointments.js가 PRESS_ARTICLES로 넘긴 파일>]
import { readFile, writeFile } from 'node:fs/promises';
import { officeTargets } from '../src/extended-autoapply.js';
import { refreshPress } from '../src/news-articles.js';
import { createSearch, REGULAR_QUERIES } from './personnel-search.js';

const path = 'data/press-headlines.json';
const catalog = JSON.parse(await readFile('data/catalog.json', 'utf8'));
const { items: previous } = JSON.parse(await readFile(path, 'utf8'));
const articles = process.argv[2] ? JSON.parse(await readFile(process.argv[2], 'utf8')) : await createSearch({ days: 7 }).searchAll(REGULAR_QUERIES);
const items = refreshPress(previous, articles, officeTargets(catalog), new Date());
const changed = JSON.stringify(items) !== JSON.stringify(previous);
// 검색이 막혀 기사를 하나도 받지 못했으면 앞서 만든 목록을 지우지 않는다.
if (changed && articles.length) await writeFile(path, JSON.stringify({ items }, null, 1) + '\n');
console.log(`언론 보도 ${items.length}건 (모은 기사 ${articles.length}건, ${changed && articles.length ? '목록 갱신' : '변경 없음'})`);
