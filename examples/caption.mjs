#!/usr/bin/env node
// 로컬 편집기 에이전트 예제: 인물 조회 → 방송 자막 표기 생성.
// 서버·네트워크 없이 저장소의 JSON만 읽는다.
// 사용법: node examples/caption.mjs --q 국회의장 [--date 2026-06-05] [--id m227]
import { loadPeopleApi } from '../src/people-api.js';
import { captionFromSearch } from '../src/caption.js';

const args = process.argv.slice(2);
const query = {};
for (let i = 0; i < args.length; i += 2) {
  if (!args[i].startsWith('--') || args[i + 1] == null) {
    console.error('사용법: node examples/caption.mjs --q 검색어 [--date YYYY-MM-DD] [--id 인물ID]');
    process.exit(2);
  }
  query[args[i].slice(2)] = args[i + 1];
}

const atlas = await loadPeopleApi();
const result = captionFromSearch(atlas.search(query));
console.log(JSON.stringify(result, null, 2));
if (result.status === 'ambiguous') {
  console.error('동명이인 후보가 여럿입니다. --id로 확정하세요: ' +
    result.candidates.map(c => `${c.id}(${c.line} · ${c.affiliation})`).join(', '));
  process.exit(3);
}
