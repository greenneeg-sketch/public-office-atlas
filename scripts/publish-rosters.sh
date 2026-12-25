#!/usr/bin/env bash
# 공식 명단에서 바뀐 자리(recheck는 자동 반영한 인사를 다시 확인한 결과, photos는 새 인물 사진, pages는 기관 공식 페이지, courts는 이번 시간 차례인 법원)를 반영해 main에 푸시한다. 그사이 main이 바뀌었으면 최신 main에서 처음부터 다시 반영한다.
# GitHub Actions 전용: 다시 시도할 때 작업 폴더를 origin/main으로 되돌린다.
set -euo pipefail
if [ "${GITHUB_ACTIONS:-}" != "true" ]; then echo "GitHub Actions에서만 실행합니다." >&2; exit 1; fi
data=(data/catalog.json data/official-rosters.json data/appointment-reversals.json data/official-portraits.json data/assembly-members.json data/official-page-names.json)
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
for attempt in 1 2 3; do
  if [ "$1" = recheck ]; then node scripts/recheck-appointments.js --report "$2"; elif [ "$1" = pages ]; then node scripts/check-official-pages.js --report "$2" --apply; elif [ "$1" = courts ]; then node scripts/check-official-pages.js --report "$2" --apply --courts; elif [ "$1" = photos ]; then node scripts/register-portraits.js --report "$2"; else node scripts/apply-official-rosters.js "$@"; fi
  if git diff --quiet -- "${data[@]}"; then echo "변경 없음"; exit 0; fi
  node --test scripts/data-integrity.test.js
  git add -- "${data[@]}"
  if [ -d assets/officials ]; then git add -- assets/officials; fi
  git commit -m "Auto-apply official roster change ($1)"
  if git push origin HEAD:main; then exit 0; fi
  echo "main이 먼저 바뀌어 최신 내용에서 다시 반영합니다. (${attempt}/3)"
  git fetch origin main
  git reset --hard FETCH_HEAD
done
echo "세 번 시도했지만 main에 반영하지 못했습니다." >&2
exit 1
