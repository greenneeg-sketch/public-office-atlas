# '최신 정보 확인' 전 직위 스캔 설정

버튼을 누르면 Cloudflare Worker가 GitHub Actions 자동 반영 워크플로
(`assembly-observations.yml`, workflow_dispatch)를 즉시 실행해 전 직위를
심층 스캔하고, 완료되면 반영된 변동 목록을 보여준다.
정기 실행(3시간 주기)은 기존 범위로 계속 돈다.

## 사용자가 한 번만 해야 할 설정

Worker가 워크플로를 실행하려면 GitHub 토큰이 필요하다. 토큰은 채팅으로
보내지 말고 아래 순서로 직접 등록한다.

1. GitHub fine-grained 토큰 발급
   - https://github.com/settings/personal-access-tokens/new
   - Repository access: `greenneeg-sketch/public-office-atlas`만 선택
   - Permissions → Repository permissions → **Actions: Read and write**,
     **Contents: Read-only** (catalog 비교용)
   - 만료 기간은 원하는 만큼 (만료되면 버튼이 권한 거부로 표시됨)
2. Cloudflare Worker에 비밀값 등록 + 배포
   - https://dash.cloudflare.com → Workers & Pages →
     `public-office-atlas-update-check` → Settings → Variables and Secrets
   - Secret 이름 `GITHUB_TOKEN`, 값은 위 토큰
   - 또는 로컬에서: `cd workers/update-check && npx wrangler secret put GITHUB_TOKEN && npx wrangler deploy`
3. 사이트에서 '최신 정보 확인' → '전 직위 스캔 시작'으로 확인

토큰이 없으면 버튼은 "스캔 실행 설정이 아직 끝나지 않았습니다"로 표시되고,
GitHub Actions 페이지에서 직접 실행하는 링크를 보여준다. 그 경우에도
수동 실행(workflow_dispatch)이면 전 직위 심층 스캔으로 돈다.

## 스캔 범위

- 자동 반영: 국내 직책 579개(장관급 23 + 확장 556) + 국회의원 명부 +
  정당 지도부 18개 직책. 확정 보도(서로 다른 매체 2곳 이상 + 확정 표현 +
  직책 정확 일치)일 때만 반영하고, 사의 표명·후보 단계는 반영하지 않는다.
- 검토 이슈: 애매한 변동(사의 표명, 정기인사 명단, 경합 후임 등)과
  북한·해외 인사 소식.
- 자동 반영 불가: 북한 151개·해외 36개 직책(소스 한계), 대법관·헌법재판관처럼
  여러 명이 맡는 직책, 국회부의장·예결위원장, 권한대행 직책 자체.
