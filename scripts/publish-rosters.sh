#!/usr/bin/env bash
# 공식 명단에서 바뀐 자리(recheck는 자동 반영한 인사를 다시 확인한 결과, photos는 새 인물 사진, pages는 기관 공식 페이지, courts는 이번 시간 차례인 법원)를 반영해 main에 푸시한다. 그사이 main이 바뀌었으면 최신 main에서 처음부터 다시 반영한다.
# GitHub Actions 전용: 다시 시도할 때 작업 폴더를 origin/main으로 되돌린다.
set -euo pipefail
if [ "${GITHUB_ACTIONS:-}" != "true" ]; then echo "GitHub Actions에서만 실행합니다." >&2; exit 1; fi
data=(data/catalog.json data/official-rosters.json data/appointment-reversals.json data/official-portraits.json data/assembly-members.json data/official-page-names.json)
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
# 현직자의 확인일만 바뀌었는지 본다. 사람이나 직책이 바뀐 적이 없으면 최신 main 위에 그대로 얹어도 된다.
dates_only() { ! git diff HEAD~1 HEAD -- . ':(exclude)data/official-page-names.json' | grep -E '^[+-]' | grep -vE '^(\+\+\+|---) ' | grep -vqE '^[+-] *"lastVerifiedOn": "[0-9-]+",?$'; }
for attempt in 1 2 3 4 5 6; do
  if [ "$1" = recheck ]; then node scripts/recheck-appointments.js --report "$2"; elif [ "$1" = pages ]; then node scripts/check-official-pages.js --report "$2" --apply; elif [ "$1" = courts ]; then node scripts/check-official-pages.js --report "$2" --apply --courts; elif [ "$1" = photos ]; then node scripts/register-portraits.js --report "$2"; else node scripts/apply-official-rosters.js "$@"; fi
  if git diff --quiet -- "${data[@]}"; then echo "변경 없음"; exit 0; fi
  node --test scripts/data-integrity.test.js
  git add -- "${data[@]}"
  if [ -d assets/officials ]; then git add -- assets/officials; fi
  git commit -m "Auto-apply official roster change ($1)"
  # 확인일만 올리는 작업은 조금 기다렸다 올려, 실제 인사 변동을 저장하는 작업에 길을 내준다.
  if dates_only; then sleep "${DATES_WAIT:-$((RANDOM % 40 + 20))}"; fi
  if git push origin HEAD:main; then exit 0; fi
  # 여러 명단이 같은 때에 확인일을 올리면 서로 밀린다. 겹치는 줄이 없으면 다시 읽지 않고 얹는다.
  if dates_only; then
    for again in 1 2 3 4 5; do
      git fetch origin main
      if ! git rebase FETCH_HEAD; then git rebase --abort; break; fi
      node --test scripts/data-integrity.test.js
      if git push origin HEAD:main; then exit 0; fi
      sleep $((RANDOM % 5 + 1))
    done
  fi
  echo "main이 먼저 바뀌어 최신 내용에서 다시 반영합니다. (${attempt}/6)"
  git fetch origin main
  git reset --hard FETCH_HEAD
done
echo "여섯 번 시도했지만 main에 반영하지 못했습니다." >&2
exit 1
