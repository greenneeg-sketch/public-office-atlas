// 자동 교체 모의시험. 지난 기사를 실제 검색어로 모아, 명단을 그때로 되돌린 뒤 실제 판정 코드로 다시 돌린다. 등록 자료는 고치지 않는다.
//   node scripts/replay-appointments.js --from 2026-11-01 --to 2026-12-01 --cache <폴더>
// 사흘 치마다 검색 109건(약 40초)이 들고, 모은 기사는 폴더에 남겨 다시 쓴다. 판정 규칙을 고친 뒤 전과 견줄 때 쓴다.
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { officeTargets } from '../src/extended-autoapply.js';
import { realChanges, replay, score } from '../src/replay.js';
import { dropOldNews } from '../src/stale-news.js';
import { createSearch, incomplete, REGULAR_QUERIES } from './personnel-search.js';

const { values } = parseArgs({ options: { from: { type: 'string' }, to: { type: 'string' }, cache: { type: 'string' } } });
if (![values.from, values.to].every(d => /^\d{4}-\d{2}-\d{2}$/.test(d ?? '')) || !values.cache) throw new Error('--from, --to, --cache가 필요합니다.');
const shift = (date, days) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
await mkdir(values.cache, { recursive: true });

const pool = new Map();
for (let day = values.from; day <= values.to; day = shift(day, 3)) {
  const file = join(values.cache, `${day}.json`);
  if (!existsSync(file)) {
    const { searchAll, stats } = createSearch();
    const found = await searchAll(REGULAR_QUERIES, `after:${shift(day, -1)} before:${shift(day, 4)}`);
    if (incomplete(stats)) throw new Error(`${day}: 검색이 많이 실패했습니다. 잠시 뒤 다시 실행하면 이어서 모읍니다.`);
    await writeFile(file, JSON.stringify(found));
    console.error(`${day}: 기사 ${found.length}건`);
  }
  for (const a of JSON.parse(await readFile(file, 'utf8'))) if (!pool.has(a.title)) pool.set(a.title, { ...a, date: new Date(a.date) });
}

const catalog = JSON.parse(await readFile(new URL('../data/catalog.json', import.meta.url), 'utf8'));
const keywords = new Map(officeTargets(catalog).map(t => [t.officeId, t.keywords]));
const decided = new Map();
// 같은 변동을 시간마다 다시 묻지 않게 답을 기억한다.
const keep = async (changes, today) => {
  const kept = [];
  for (const change of changes) {
    const key = [change.officeId, change.name, change.type].join('|');
    if (!decided.has(key)) {
      const { search, stats } = createSearch();
      const passed = (await dropOldNews([change], c => keywords.get(c.officeId) ?? c.keywords ?? [], { search, stats, today })).length > 0;
      if (!passed && stats.failures.length) continue;
      decided.set(key, passed);
    }
    if (decided.get(key)) kept.push(change);
  }
  return kept;
};
const { log } = await replay(catalog, [...pool.values()], { from: values.from, to: values.to, keep });
const result = score(catalog, log, realChanges(catalog, values.from, values.to));
const line = r => `- ${r.date ?? r.on} ${r.title} ${r.name}`;
console.log([`기사 ${pool.size}건 · 실제 인사 ${result.hit.length + result.missed.length}건 · 맞힘 ${result.hit.length} · 놓침 ${result.missed.length} · 등록에 없는 교체 ${result.unknown.length}`,
  '', '## 이레 넘게 먼저 바꾼 것', ...result.hit.filter(h => h.days < -7).map(line), '', '## 놓친 것', ...result.missed.map(line),
  '', '## 등록에 없는 교체(잘못 바꿨는지 확인)', ...result.unknown.map(u => `${line(u)}\n  ${u.articles.slice(0, 2).join('\n  ')}`),
  '', '## 이탈과 대행', ...log.filter(l => l.type !== 'successor').map(l => `${line(l)} (${l.type})`)].join('\n'));
