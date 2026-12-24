#!/usr/bin/env bash
# 언론 보도 목록이 바뀌었으면 main에 푸시한다. 그사이 main이 바뀌었으면 최신 main에서 다시 만든다.
# GitHub Actions 전용: 작업 폴더를 origin/main으로 되돌린다.
#   scripts/publish-press-headlines.sh <모은 기사 파일>
set -euo pipefail

if [ "${GITHUB_ACTIONS:-}" != "true" ]; then
  echo "GitHub Actions에서만 실행합니다." >&2
  exit 1
fi

git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
for attempt in 1 2 3; do
  git fetch origin main
  git reset --hard FETCH_HEAD
  node scripts/build-press-headlines.js "$1"
  if git diff --quiet -- data/press-headlines.json; then exit 0; fi
  git add -- data/press-headlines.json
  git commit -m "Update press headlines"
  if git push origin HEAD:main; then exit 0; fi
  echo "main이 먼저 바뀌어 다시 시도합니다. (${attempt}/3)"
done
echo "세 번 시도했지만 main에 반영하지 못했습니다." >&2
exit 1
