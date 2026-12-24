#!/usr/bin/env bash
# 검토 이슈를 열거나 댓글을 달고, 확인할 것이 없어지면 닫는다.
#   publish-review.sh <보고서 폴더> <라벨> <라벨 설명>
# issue.md가 있으면 알리고, resolved.txt가 있으면 그 내용을 적고 닫는다. 둘 다 없으면 그대로 둔다.
set -euo pipefail
report="$1" label="$2" description="$3"
number="$(gh issue list --label "$label" --state open --limit 1 --json number --jq '.[0].number // empty')"
if [ -f "$report/issue.md" ]; then
  if [ -n "$number" ]; then gh issue comment "$number" --body-file "$report/issue.md"; exit 0; fi
  gh label create "$label" --description "$description" --color 1D76DB --force
  gh issue create --label "$label" --title "$(cat "$report/issue-title.txt")" --body-file "$report/issue.md"
elif [ -n "$number" ] && [ -f "$report/resolved.txt" ]; then
  gh issue close "$number" --comment "$(cat "$report/resolved.txt")"
fi
