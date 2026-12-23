#!/usr/bin/env bash
# 확정 인사를 반영해 main에 푸시한다. 그사이 main이 바뀌었으면 최신 main 위로
# 옮겨 다시 푸시하고, 같은 데이터를 고쳐 충돌하면 최신 main에서 다시 반영한다.
# GitHub Actions 전용: 충돌하면 작업 폴더를 origin/main으로 되돌린다.
set -euo pipefail

if [ "${GITHUB_ACTIONS:-}" != "true" ]; then
  echo "GitHub Actions에서만 실행합니다." >&2
  exit 1
fi

data=(data/catalog.json data/appointment-watchlist.json data/assembly-members.json assets/assembly/official)
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"

for attempt in 1 2 3; do
  node scripts/apply-confirmed-appointments.js
  node scripts/apply-assembly-roster.js || true
  if git diff --quiet -- "${data[@]}"; then echo "변경 없음"; exit 0; fi
  # 코드 시험은 데이터와 상관없다. 여기서는 바뀐 데이터가 온전한지만 본다.
  node --test scripts/data-integrity.test.js scripts/assembly-portraits.test.js
  git add -- "${data[@]}"
  git commit -m "Auto-apply confirmed appointment"
  if git push origin HEAD:main; then exit 0; fi

  echo "main이 먼저 바뀌어 최신 내용 위에서 다시 시도합니다. (${attempt}/3)"
  git fetch origin main
  if git rebase FETCH_HEAD; then
    if [ "$(git rev-parse HEAD)" = "$(git rev-parse FETCH_HEAD)" ]; then
      echo "다른 실행이 같은 변경을 이미 반영했습니다."
      exit 0
    fi
    node --test scripts/data-integrity.test.js scripts/assembly-portraits.test.js
    if git push origin HEAD:main; then exit 0; fi
    git fetch origin main
  else
    git rebase --abort
  fi
  git reset --hard FETCH_HEAD
done
echo "세 번 시도했지만 main에 반영하지 못했습니다." >&2
exit 1
