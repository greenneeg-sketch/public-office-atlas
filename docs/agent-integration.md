# 에이전트 연동 가이드

영상편집 AI 에이전트 등 자동화 도구가 공직 인물 지도의 인물 조회를 사용하는 방법입니다.
응답 구조가 바뀌면 `meta.apiVersion`이 올라갑니다. 현재 버전은 `v1`입니다.

## 호출 방법

세 가지 경로가 같은 검색을 실행합니다. 로컬 편집기에 붙이는 에이전트는 1번이나 2번을 쓰면
서버와 네트워크 없이 저장소의 JSON 파일만으로 조회할 수 있습니다.

1. **로컬 모듈** — 저장소를 내려받은 뒤 Node.js 22 이상에서 파일 경로로 불러옵니다.
   자료는 저장소 안의 `data/*.json`을 직접 읽습니다.

   ```js
   import { loadPeopleApi } from './public-office-atlas/src/people-api.js';

   const atlas = await loadPeopleApi();
   const { data, meta } = atlas.search({ q: '박지원', date: '2026-11-14' });
   ```

2. **로컬 CLI** — JavaScript가 아닌 에이전트는 명령으로 호출하고 JSON을 받습니다.

   ```sh
   node scripts/people-search.js --q 국회의장 --date 2026-06-05
   ```

3. **로컬 HTTP API** — 저장소에서 `npm start`로 서버를 실행한 뒤 호출합니다.

   ```sh
   curl -G 'http://127.0.0.1:3000/api/v1/people' \
     --data-urlencode 'q=국회의장' \
     --data-urlencode 'date=2026-06-05'
   ```

같은 모듈을 GitHub Pages 주소(`https://greenneeg-sketch.github.io/public-office-atlas/src/people-api.js`)에서
불러오면 브라우저에서도 동작하지만, 그 경우 자료를 네트워크로 받아옵니다.

## 매개변수

| 매개변수 | 동작 |
| --- | --- |
| `q` | 이름, 원어 표기, 직책, 국가, 기관, 정당, 선거구, 위원회로 검색합니다. 정확히 일치하는 이름과 직책이 먼저 나옵니다. 최대 120자입니다. |
| `id` | 이전 검색에서 받은 인물 ID(`id`, `catalogId`, `assemblyMemberId` 중 하나)로 조회합니다. |
| `date` | 한국 날짜 `YYYY-MM-DD`. 생략하면 자료별 최신 확인 명단을 조회합니다. 등록된 최신 기준일보다 미래 날짜는 오류입니다. |
| `page`, `limit` | 기본 1페이지 20명, 페이지당 최대 100명입니다. |

잘못된 조회 조건은 HTTP 400과 함께 `{ "error": { "code": "invalid_query", "message": "..." } }`를 반환합니다.
JavaScript 모듈에서는 같은 조건에서 `RangeError`가 발생합니다.

## 응답 예시

`q=국회의장&date=2026-06-05` 조회 결과(일부 생략):

```json
{
  "data": [
    {
      "id": "m227",
      "name": "조정식",
      "catalogId": "cho-jeong-sik",
      "assemblyMemberId": "m227",
      "profileUrl": "https://www.assembly.go.kr/members/22nd/CHOJEONGSIK/",
      "membership": {
        "title": "국회의원", "country": "KR", "assembly": 22,
        "date": "2026-06-05", "party": "더불어민주당",
        "district": "경기 시흥시을", "committee": null,
        "term": { "startsOn": "2026-06-05", "endsOn": null, "endsBefore": "2026-06-06", "lastVerifiedOn": null },
        "sources": [{ "title": "국회도서관 · 조정식 국회의장 선출과 당적 이탈", "url": "https://…" }]
      },
      "roles": [
        {
          "id": "speaker", "kind": "office", "title": "국회의장",
          "organization": "국회 · 입법부", "country": "KR",
          "date": "2026-06-05", "verification": "verified",
          "term": { "startsOn": "2026-06-05", "endsOn": null, "endsBefore": null, "lastVerifiedOn": "2026-12-11" },
          "status": null,
          "sources": [{ "title": "국회도서관 · 제22대 국회 후반기 국회의장 선출", "url": "https://…" }]
        }
      ],
      "photo": {
        "imageUrl": "https://greenneeg-sketch.github.io/public-office-atlas/assets/cho-jeong-sik.jpg",
        "originalUrl": "https://upload.wikimedia.org/…",
        "credit": "대한민국 국회",
        "license": { "label": "공공누리 제1유형", "url": "https://www.kogl.or.kr/info/licenseType1.do" },
        "capturedOn": null,
        "sources": [{ "title": "위키미디어 공용 · 사진 원문과 이용 조건", "url": "https://…" }]
      },
      "relatedSources": []
    }
  ],
  "meta": {
    "apiVersion": "v1",
    "requestedDate": "2026-06-05",
    "officesAsOf": "2026-12-11", "officesDate": "2026-06-05",
    "assemblyAsOf": "2026-12-12", "assemblyDate": "2026-06-05",
    "assemblyCoverage": "archived",
    "assemblyVacancies": [],
    "page": 1, "limit": 20, "total": 1, "nextPage": null
  }
}
```

## 필드 해석 규칙

에이전트가 자막·내레이션·편집 메모를 만들 때 지켜야 할 규칙입니다.

- **인물 식별**: 이름만으로 합치지 마세요. 동명이인은 `id`와 선거구로 구별하고, 한 번 받은 ID는 이후 조회에 그대로 사용하세요. ID는 자료가 갱신돼도 유지됩니다.
- **기준일**: `membership.date`와 `roles[].date`가 각 기록에 적용된 조회 날짜입니다. `date`를 생략하면 직책 자료와 의원 자료의 기준일이 서로 다를 수 있으니 `meta.officesDate`와 `meta.assemblyDate`를 확인하세요.
- **명부 범위**: `meta.assemblyCoverage`가 `current`(최신 전체 명부)나 `archived`(과거 전체 명부)일 때만 "그 날짜의 전체 의원"으로 취급하세요. `partial`은 확인된 일부 이력만 있는 구간(제22대 개원일 2024-05-30 이전 등)이라, 결과가 없다고 해서 그 날짜에 의원이 아니었다고 단정하면 안 됩니다. 2024-05-30부터 최신 기준일까지는 전체 명부(`archived` 또는 `current`)를 제공합니다.
- **임기 경계**: `term.endsOn`은 재임 마지막 날(포함), `term.endsBefore`는 그 날짜부터 제외되는 경계입니다. `endsOn`이 `null`이고 `lastVerifiedOn`만 있으면 종료일이 미확정이라 그 날짜까지만 재임이 확인된 것입니다. `firstVerifiedOn`은 시작일이 미확정인 경우 처음 확인된 날짜입니다.
- **추정 종료일**: `term.endsOnEstimated`가 `true`면 `endsOn`은 후임 임명 보도일을 기준으로 어림한 값입니다. 실제 이임일로 단정하지 마세요.
- **검증 수준**: `roles[].verification`이 `election_only`면 선출까지만 확인된 기록입니다. 재임 중이라고 단정하지 마세요. `status`가 있으면 직무정지·권한대행 같은 상태 표시입니다.
- **공석**: 선거구 공석은 사람이 아니므로 `data`가 아니라 `meta.assemblyVacancies`에 기간·사유·출처와 함께 나옵니다. 후임이 정해지지 않은 공석은 `endsBefore`가 `null`이고 `lastVerifiedOn`까지 공석이 확인된 것입니다.
- **사진**: `photo.imageUrl`은 표시용, `photo.originalUrl`은 원본입니다. 사용 전에 `photo.license`의 이용 조건과 `photo.credit` 표기를 확인하세요. 의원 사진의 `photo.sprite.crop`에는 보존된 이미지에서 해당 얼굴만 자르는 픽셀 좌표가 있습니다. `photo.capturedOn`이 영상 촬영 시점과 다르면 "인물 참고 사진"으로 구분해 표기하세요. 사진이 없으면 `photo`는 `null`입니다.
- **출처**: 자막이나 메모에 직책을 쓸 때는 `roles[].sources`와 `membership.sources`의 근거를 함께 남기세요.

## 자주 쓰는 조회 패턴

- 영상 촬영일의 직책 확인: `q=<이름>&date=<촬영일>`로 조회하고 `roles`와 `membership`를 확인합니다.
- 직책의 당시 인물 확인: `q=<직책>&date=<날짜>`로 조회합니다. 결과가 비어 있으면 공석 구간일 수 있으니 `meta.assemblyVacancies`와 전후 날짜를 함께 확인하세요.
- 전체 명단 순회: `q` 없이 `page`를 올려가며 `meta.nextPage`가 `null`이 될 때까지 조회합니다.
