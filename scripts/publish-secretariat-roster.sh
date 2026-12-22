#!/usr/bin/env bash
# 차이가 새로 생기거나 내용이 바뀐 날에만 알리고, 모두 없어지면 이슈를 닫는다.
set -euo pipefail
report="$1"
label=secretariat-roster
if [ ! -f "$report/summary.md" ]; then echo '대조 결과가 없습니다.' >&2; exit 1; fi
number="$(gh issue list --label "$label" --state open --limit 1 --json number --jq '.[0].number // empty')"
if [ ! -f "$report/issue.md" ]; then
  if [ -n "$number" ]; then
    gh issue close "$number" --comment '공식 명단과 사이트 데이터의 차이가 모두 없어져 닫습니다.'
  fi
  exit 0
fi
if [ -z "$number" ]; then
  gh label create "$label" --description '청와대 비서관급 명단 차이' --color 5319E7 --force
  gh issue create --label "$label" --title '[명단 차이] 청와대 비서관급 공식 명단 대조' --body-file "$report/issue.md"
  exit 0
fi
marker="$(grep -o 'secretariat-roster:[0-9a-f]*' "$report/issue.md")"
body="$(gh issue view "$number" --json body --jq .body)"
if [[ "$body" == *"$marker"* ]]; then echo '이미 알린 차이와 같습니다.'; exit 0; fi
gh issue edit "$number" --body-file "$report/issue.md"
gh issue comment "$number" --body-file "$report/issue.md"
