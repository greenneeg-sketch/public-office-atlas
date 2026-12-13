#!/usr/bin/env node
// 로컬 편집기 에이전트용 인물 조회 CLI. 서버·네트워크 없이 저장소의 JSON만 읽는다.
// 사용법: node scripts/people-search.js --q 박지원 --date 2026-11-14 [--id m227] [--page 1] [--limit 20]
import { loadPeopleApi } from '../src/people-api.js';

const args = process.argv.slice(2);
const query = {};
for (let i = 0; i < args.length; i += 2) {
  const flag = args[i];
  if (!flag.startsWith('--') || args[i + 1] == null) {
    console.error('사용법: node scripts/people-search.js --q 검색어 [--date YYYY-MM-DD] [--id 인물ID] [--page 1] [--limit 20]');
    process.exit(2);
  }
  query[flag.slice(2)] = args[i + 1];
}

try {
  const atlas = await loadPeopleApi();
  console.log(JSON.stringify(atlas.search(query), null, 2));
} catch (error) {
  console.error(JSON.stringify({ error: { code: 'invalid_query', message: error.message } }));
  process.exit(1);
}
