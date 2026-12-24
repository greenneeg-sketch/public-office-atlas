#!/usr/bin/env bash
# 차이가 새로 생기거나 내용이 바뀐 날에만 알리고, 모두 없어지면 이슈를 닫는다.
set -euo pipefail
report="$1"
label="${2:-secretariat-roster}"
title="${3:-[명단 차이] 청와대 비서관급 공식 명단 대조}"
description="${4:-청와대 비서관급 명단 차이}"
settled="${5:-공식 명단과 사이트 데이터의 차이가 모두 없어져 닫습니다.}"
if [ ! -f "$report/summary.md" ]; then echo '대조 결과가 없습니다.' >&2; exit 1; fi
number="$(gh issue list --label "$label" --state open --limit 1 --json number --jq '.[0].number // empty')"
# 이미 알린 페이지를 오늘 열지 못했고 새로 알릴 것도 없으면, 해결된 것으로 보지 않고 그대로 둔다.
if [ -n "$number" ] && [ -s "$report/unread.txt" ]; then
  known="$(gh issue view "$number" --json body --jq .body)"
  fresh=''
  if [ -f "$report/issue.md" ]; then fresh="$(grep '^- ' "$report/issue.md" | grep -vxF -- "$known" || true)"; fi
  if [ -z "$fresh" ] && grep -qF -f "$report/unread.txt" <<< "$known"; then echo '알린 페이지를 열지 못해 이슈를 그대로 둡니다.'; exit 0; fi
fi
if [ ! -f "$report/issue.md" ]; then
  if [ -n "$number" ]; then
    gh issue close "$number" --comment "$settled"
  fi
  exit 0
fi
if [ -z "$number" ]; then
  gh label create "$label" --description "$description" --color 5319E7 --force
  gh issue create --label "$label" --title "$title" --body-file "$report/issue.md"
  exit 0
fi
marker="$(grep -o "$label:[0-9a-f]*" "$report/issue.md")"
body="$(gh issue view "$number" --json body --jq .body)"
if [[ "$body" == *"$marker"* ]]; then echo '이미 알린 차이와 같습니다.'; exit 0; fi
gh issue edit "$number" --body-file "$report/issue.md"
gh issue comment "$number" --body-file "$report/issue.md"
