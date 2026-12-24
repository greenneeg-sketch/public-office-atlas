#!/usr/bin/env bash
# 공식 명단에서 바뀐 자리를 반영해 main에 푸시한다. 그사이 main이 바뀌었으면 최신 main에서 처음부터 다시 반영한다.
# GitHub Actions 전용: 다시 시도할 때 작업 폴더를 origin/main으로 되돌린다.
set -euo pipefail
if [ "${GITHUB_ACTIONS:-}" != "true" ]; then echo "GitHub Actions에서만 실행합니다." >&2; exit 1; fi
data=(data/catalog.json data/official-rosters.json)
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
for attempt in 1 2 3; do
  node scripts/apply-official-rosters.js "$1"
  if git diff --quiet -- "${data[@]}"; then echo "변경 없음"; exit 0; fi
  node --test scripts/data-integrity.test.js
  git add -- "${data[@]}"
  git commit -m "Auto-apply official roster change ($1)"
  if git push origin HEAD:main; then exit 0; fi
  echo "main이 먼저 바뀌어 최신 내용에서 다시 반영합니다. (${attempt}/3)"
  git fetch origin main
  git reset --hard FETCH_HEAD
done
echo "세 번 시도했지만 main에 반영하지 못했습니다." >&2
exit 1
