# 세라프 백엔드 API

Express API는 기본 포트 4000에서 실행됩니다. 요청 본문은 JSON이며 크기 한도는 1MB입니다. UUID를 받는 쿼리·경로·본문에는 앞선 조회에서 받은 실제 ID를 사용합니다. 아래 예제의 ID는 형식을 보여 주는 값입니다.

성공 응답은 상태 확인 경로를 제외하면 `{"data": ...}` 형식입니다. Zod 검증 실패는 `400`과 `{"error":"Invalid request","issues":[...]}`를 반환합니다. 처리되지 않은 서버 오류는 `500`과 `{"error":"Internal server error"}`를 반환합니다. 경로·쿼리의 UUID는 일부 핸들러에서 PostgreSQL이 검증합니다.

로컬 진단용 경로는 `NODE_ENV=development`에서 API 프로세스에 직접 연결할 때 사용할 수 있습니다. 연결의 소켓 주소가 `127.0.0.1`, `::1` 또는 `::ffff:127.0.0.1`이고, 요청에 `Forwarded`, `X-Forwarded-For`, `X-Real-IP` 헤더가 없어야 합니다. 해당 경로는 조건을 충족하지 않으면 `404`와 `{"error":"Not found"}`를 반환합니다. 외부 공개 조건은 [공개 전 보안 절차](../운영/08-보안모니터링백업.md)를 따릅니다.

## 요청 한도

API 프로세스마다 1분 동안 AI 검색과 채팅을 합해 기본 60건, 문의 접수·삭제, 설명서 요청·AI 답변 신고 접수·대화 삭제를 합해 기본 20건을 받습니다. 설명서 요청 상태 조회·제품 정보 수정·삭제는 함께 별도의 기본 20건 한도를 사용합니다. 이 한도는 호출자 전체에 적용됩니다. 본문 파싱 전 적용되므로 잘못된 입력도 포함합니다. 일반 카탈로그 조회와 브라우저 사전 요청은 해당 한도에 포함되지 않습니다.

한도를 넘기면 `429`와 `{"error":"Too many requests"}`를 반환합니다. `Retry-After` 헤더에는 다시 시도하기까지 남은 초가 들어가며, 허용된 웹 origin에서 이 헤더를 읽을 수 있습니다. `Cache-Control`은 `no-store`입니다. [배포 설정](deployment.md#4-백엔드와-앱-설정) · [HTTP 429](https://www.rfc-editor.org/rfc/rfc6585.html#section-4)

## 시스템

### `GET /live`

서버 프로세스가 요청을 처리하면 `200`과 `{"ok":true,"service":"seraph-backend"}`를 반환합니다.

### `GET /health`

DB에 연결해 채팅 세션의 소유권 열(`011`), 설명서 요청의 소유권·설명서 연결 열(`016`), AI 답변 신고 테이블(`023`), 문의 소유권 열(`024`)을 확인합니다. 로컬 임베딩을 설정한 경우 마이그레이션 `010`이 만드는 테이블과 필드도 조회합니다. 준비가 완료되면 `200`을 반환합니다.

```json
{"ok":true,"service":"seraph-backend","db":"up","latencyMs":15}
```

준비 상태 전용 연결은 최대 1개입니다. 연결 확보에 1초, 스키마 조회에 1.5초를 허용합니다. DB 연결이나 조회에 실패하거나 시간이 초과되면 `503`을 반환합니다. `ok`는 `false`, `db`는 `"down"`, `message`는 `"Database unavailable"`입니다. 위 로컬 진단 조건을 충족하는 요청에는 DB 오류 메시지가 포함될 수 있습니다.

### `GET /api/library-stats`

`200`으로 전체 매뉴얼·청크와 임베딩을 보유한 청크, 매뉴얼을 직접 보유한 카테고리 수를 반환합니다. 매뉴얼 수에는 샘플과 적재 대기 항목도 포함됩니다. 카테고리 수는 관리 대상 제품군 전체와 집계 범위가 다릅니다.

`aiReadyCount`는 현재 실행 환경에서 질문할 수 있는 설명서 수입니다. `GET /api/manuals?aiReady=true`와 같은 권리·처리 상태·청크 요건을 적용하며, 판본이 여러 개여도 설명서마다 한 번만 계산합니다.

로컬 임베딩을 설정하면 `embeddedChunkCount`는 현재 모델 키와 최신 청크 해시가 일치하는 벡터를 집계합니다. 기본 설정에서는 Gemini 저장 열에 벡터가 있는 청크 수를 반환합니다.

```json
{"data":{"manualCount":2,"aiReadyCount":1,"chunkCount":8,"embeddedChunkCount":6,"categoryCount":1}}
```

## 카테고리·제조사

### `GET /api/categories`

`200`의 `data`는 내부 카테고리 트리입니다. 각 노드는 `id`, `parentId`, `depth`, `slug`, `slugPath`, `name`, `description`, `sortOrder`, `manualCount`, `aiReadyCount`, `selectionOnlyCount`, `children`을 가집니다. `manualCount`는 해당 노드에 직접 연결된 설명서 수입니다. `aiReadyCount`는 그중 현재 실행 환경에서 질문 가능한 설명서 수이며 `GET /api/manuals?aiReady=true`와 같은 권리·판본·청크 조건을 적용합니다. `selectionOnlyCount`는 질문 가능한 설명서 중 검색 가능한 모든 판본이 제품 또는 판본 선택을 요구하는 설명서 수입니다. 하위 분류까지 집계하려면 자식 노드들의 직접 수를 더합니다. 채팅은 전체 질문 가능 수가 0보다 크고 선택 필수 수와 같을 때 제품 선택을 안내합니다.

### `GET /api/manufacturers`

`200`의 `data`는 이름순 목록입니다. 각 항목은 `id`, `name`, `slug`, `countryCode`, `websiteUrl`, `manualCount`를 가집니다.

## 설명서

### `GET /api/manuals`

선택 쿼리에는 `q`(전문 검색과 제목·모델명·요약·제조사·카테고리 이름 부분 일치), `categoryId`(선택 카테고리와 하위 카테고리), `manufacturerId`, `limit`, `offset`, `aiReady`가 있습니다. `limit`은 기본 30, 최대 100입니다. `offset`은 건너뛸 결과 수이며 0 이상의 안전한 정수가 아니면 0을 사용합니다.

`q`가 모델명이나 이용 가능한 판본의 등록 별칭과 정확히 일치하면 먼저 표시합니다. 비교할 때 대소문자, 전각 문자, 연속 공백과 일반·줄바꿈 방지 하이픈을 정규화합니다. `500`과 `500+`는 서로 다른 모델로 비교합니다. 기본 정렬은 최근 갱신순, 제목순, ID순입니다. `matchedModelName`은 대표 모델명과 다른 등록 별칭에 일치했을 때 카탈로그에 저장된 별칭을 반환합니다.

`requiresExplicitSelection`은 질문 가능한 판본이 모두 직접 선택을 요구하는 경우 `true`입니다. 등록 별칭이 일치하면 해당 모델에 적용되는 판본으로만 계산합니다. 일반 검색이 가능한 판본이 하나라도 있거나 질문 가능 상태가 아니면 `false`입니다.

`aiStatus`는 `ready`, `pending`, `unavailable` 중 하나입니다. 등록 별칭이 일치하면 그 별칭의 적용 판본만 확인합니다. `aiReady=true`는 설명서와 판본의 검색 권한을 모두 충족하고, `parsed` 또는 `ready` 상태의 판본에 검색할 청크가 있는 설명서만 반환합니다. `GET /api/manuals?q=ABX00087&aiReady=true&limit=7&offset=6`처럼 지정할 수 있습니다.

```json
{
  "data": [{
    "id": "a1234567-b234-4567-8abc-123456789001",
    "title": "샘플 세탁기 설명서",
    "modelName": "SW-2000",
    "matchedModelName": null,
    "languageCode": "ko",
    "sourceUrl": null,
    "pdfUrl": null,
    "sourceType": "user_upload",
    "ingestionStatus": "ready",
    "aiStatus": "unavailable",
    "rightsStatus": "user_provided",
    "summary": "샘플 세탁기의 관리 절차",
    "category": {
      "id": "a1234567-b234-4567-8abc-123456789002",
      "name": "세탁기",
      "slugPath": "appliances/washer"
    },
    "manufacturer": null
  }]
}
```

제조사가 연결된 항목의 `manufacturer`에는 `id`, `name`, `slug`가 들어갑니다. 목록의 `sourceUrl`과 `pdfUrl`은 판본이 없는 `allowed` 또는 `licensed` 설명서의 유효한 HTTP·HTTPS 주소만 반환합니다. 사용자 정보가 들어간 URL이나 조건을 충족하지 않는 주소의 값은 `null`입니다. 판본별 링크는 제품 상세 응답에서 확인할 수 있습니다.

### `GET /api/manuals/manufacturer-facets`

필수 쿼리 `categoryId`에 카테고리 UUID 하나를 지정합니다. `data.total`은 선택한 카테고리와 모든 하위 카테고리의 설명서 수이며 제조사 미등록 항목도 포함합니다. `data.manufacturers`는 등록 제조사별 `id`, `name`, `count`를 설명서 수 내림차순, 이름순, ID순으로 반환합니다. 특정 제조사의 설명서는 목록 API에 같은 `categoryId`와 `manufacturerId`를 지정해서 조회합니다. 비어 있거나 없는 카테고리는 `total: 0`과 빈 배열을 반환하며, `categoryId`가 누락되거나 형식이 잘못되면 `400`을 반환합니다.

### `GET /api/manuals/:id/overview`

제품 상세 화면의 조회 경로입니다. `data`에는 `id`, `title`, `modelName`, `summary`, `category`, `manufacturer`, `sourceUrl`, `pdfUrl`, `modelOptions`, `revisions`, `aiStatus`가 들어갑니다. `category`와 `manufacturer`는 목록과 같은 형식입니다. `revisions`는 생성일 내림차순이며 판본마다 `id`, `versionLabel`, `softwareVersion`, `languageCode`, `pageCount`, `sourceUrl`, `pdfUrl`, `aiStatus`를 담습니다. `softwareVersion`을 확인할 수 없으면 `null`입니다.

목록에서 `matchedModelName`으로 찾은 모델은 상세 조회에 `?modelAlias=...`를 추가할 수 있습니다. 앞뒤 공백을 제외한 1~160자의 문자열을 대소문자 구분 없이 정확히 대조합니다. 응답의 `matchedModelName`은 등록된 별칭 표기이며, `revisions`와 `aiStatus`는 그 모델에 적용되고 검색이 허용된 판본으로 계산합니다. 형식 오류는 `400`, 조회 가능한 적용 판본이 없으면 `404`를 반환합니다. 쿼리를 생략하면 설명서 전체를 조회합니다.

`modelOptions`는 설명서 전체에서 질문 가능한 판본의 대표 모델명 배열입니다. 판본의 매니페스트 순서를 따르고 같은 이름은 한 번만 반환합니다. `modelAlias`를 지정한 상세 응답에서도 다른 모델로 전환할 수 있도록 전체 선택지를 반환합니다. 대표 모델을 등록하지 않았거나 질문 가능한 선택지가 없으면 빈 배열입니다.

원문 링크는 공개 가능한 `allowed` 또는 `licensed` 자료의 HTTP·HTTPS 주소를 제공합니다. 판본이 있으면 판본별 링크를 사용합니다. 설명서에 판본이 아직 없으면 설명서 자체의 링크를 사용합니다. 제공 가능한 링크는 없을 수 있으며, 이 경우 값은 `null`입니다. 판본의 `attribution`에는 제작자 `creator`, 라이선스명 `licenseName`, HTTPS 링크 `licenseUrl`, 선택 고지 `notice`가 들어갑니다. 공개할 출처 표기가 없으면 `null`입니다.

판본의 `aiStatus`는 설명서와 판본 모두 검색이 허용되고 `parsed` 또는 `ready` 상태에서 청크가 있으면 `ready`, 이용이 허용된 자료를 처리 중이면 `pending`, 그 외에는 `unavailable`입니다. 설명서 전체에는 질문 가능한 판본이 하나라도 있으면 `ready`를 반환합니다. 로컬 개발의 `NODE_ENV=development`에서는 `user_provided` 설명서도 질문할 수 있습니다. 설명서나 판본을 지정한 RAG 검색은 같은 이용 범위를 적용합니다. 잘못된 UUID는 `400`, 미등록 UUID는 `404`입니다.

질문 가능한 판본의 적용 모델에 대표 모델명이 있고 다른 표기가 제조사명과 대표 모델명을 합친 이름뿐이면 `singleModel: true`를 반환합니다. 다른 모델이 등록돼 있거나 단일 모델임을 확인할 수 없으면 필드를 생략합니다. 앱은 이 값을 사용해 채팅과 일반 상세 화면에서 같은 판본을 한 번만 저장합니다.

공개 질문이 가능한 판본에는 선택 필드 `questionTopics`가 있습니다. 직접 인용이 허용된 개요·참고·절차 구간에서 2~52자의 제목을 문서 순서로 최대 네 개 반환합니다. 중복, 제어 문자가 포함된 제목, 비교·차이 제목은 제외합니다. 해당 주제가 없거나 개발 전용 자료이면 필드를 생략합니다.

### `GET /api/manuals/:id`

로컬 진단용 경로입니다. `200`의 `data`에는 원본 설명서 메타데이터, `normalizedModel`, `storagePath`, `createdAt`, `updatedAt`이 들어갑니다. 연결된 제조사에는 `websiteUrl`이 추가됩니다. 아래 배열도 같은 객체에 포함됩니다.

| 배열 | 반환 필드 |
| --- | --- |
| `revisions` | `id`, `revisionKey`, `versionLabel`, `softwareVersion`, `languageCode`, `sourceUrl`, `pdfUrl`, `storagePath`, `sourceType`, `rightsStatus`, `fileSha256`, `fileSizeBytes`, `pageCount`, `parserVersion`, `chunkerVersion`, `ingestionStatus`, `embeddingStatus`, `metadata`, `createdAt`, `updatedAt` |
| `pages` | `revisionId`, `pageNumber`, `printedPageLabel`, `textContent`, `isEmbeddable`, `layoutMetadata` |
| `chunks` | `id`, `revisionId`, `sectionId`, `pageStart`, `pageEnd`, `chunkIndex`, `content`, `contentType`, `tokenCount`, `embeddingModel`, `embeddingDimensions`, `metadata` |

`fileSizeBytes`는 PostgreSQL `bigint` 값을 문자열로 직렬화하거나 `null`을 반환합니다. `chunks`는 `chunkIndex` 순으로 최대 20개입니다. 설명서가 없으면 `404`와 `{"error":"Manual not found"}`를 반환합니다.

## 외부 소스·권리

이 절의 네 경로는 로컬 진단용입니다. 출처 점검과 권리 변경은 호스트의 개발 API에 직접 연결해 실행합니다.

### `GET /api/source-sites`

`200`의 `data`는 이름순 소스 목록입니다. 각 항목은 `id`, `name`, `baseUrl`, `robotsTxtUrl`, `termsUrl`, `contactUrl`, `ownerName`, `importPolicy`, `rightsStatus`, `licenseUrl`, `permissionDocumentUrl`, `permissionCheckedAt`, `permissionCheckedBy`, `notes`, `categoryCount`, `candidateCount`, `latestJob`을 가집니다.

`latestJob`은 `id`, `jobType`, `status`, `requestedMode`, `scopeUrl`, `foundCount`, `importedCount`, `skippedCount`, `errorMessage`, `startedAt`, `finishedAt`을 가진 객체입니다. 수집 작업이 없으면 `null`입니다.

### `GET /api/source-sites/:id/categories`

`200`의 `data`는 지정한 소스의 카테고리 트리입니다. 각 노드는 `id`, `parentId`, `sourceSiteId`, `sourceUrl`, `sourceSlugPath`, `name`, `depth`, `categoryKind`, `discoveredAt`, `mappings`, `children`을 가집니다. `mappings`의 항목에는 `id`, `status`, `confidence`, `categoryId`, `categoryName`, `categorySlugPath`가 들어갑니다.

### `GET /api/source-sites/:id/rights-events`

선택 쿼리 `limit`은 기본 50, 최대 200입니다. 양의 정수가 아니면 기본값을 사용합니다. `200`의 `data`는 최근 생성순의 이력 목록입니다. 각 이력은 `id`, `previousImportPolicy`, `newImportPolicy`, `previousRightsStatus`, `newRightsStatus`, `licenseUrl`, `permissionDocumentUrl`, `reviewedBy`, `reason`, `metadata`, `createdAt`을 가집니다.

### `PATCH /api/source-sites/:id/rights`

`rightsStatus`와 `reason`은 필수입니다. `reason`은 1~2,000자입니다. 선택 항목인 `permissionCheckedBy`는 1~120자, `notes`는 최대 4,000자, `metadata`는 객체이며 기본값은 `{}`입니다. `allowed` 또는 `licensed`를 지정할 때는 증빙 URL인 `licenseUrl`이나 `permissionDocumentUrl` 중 하나 이상이 필요합니다.

| `rightsStatus` | `importPolicy` 생략 시 적용하는 값 |
| --- | --- |
| `needs_permission` | `metadata_only` |
| `allowed` | `official_full_text` |
| `licensed` | `licensed_full_text` |
| `blocked` | `blocked` |

`importPolicy`를 지정할 때는 위 표의 정책 값 중 하나를 사용합니다. 현재 구현은 생략한 증빙 URL과 메모를 `null`로 저장하므로 보존할 값은 요청에 포함합니다.

```json
{
  "rightsStatus": "allowed",
  "importPolicy": "official_full_text",
  "permissionDocumentUrl": "https://example.com/permissions/washer",
  "permissionCheckedBy": "reviewer",
  "reason": "본문 사용 허가를 확인했습니다."
}
```

`200`의 `data`에는 `sourceSite`와 `event`가 들어갑니다. `sourceSite`는 갱신된 `id`, `name`, `baseUrl`, `importPolicy`, `rightsStatus`, `licenseUrl`, `permissionDocumentUrl`, `permissionCheckedAt`, `permissionCheckedBy`, `notes`를 반환합니다. `event`에는 권리 이력 조회의 항목과 같은 필드가 들어갑니다. 소스가 없으면 `404`와 `{"error":"Source site not found"}`를 반환합니다.

## 수집 작업·설명서 후보

이 절의 두 경로는 로컬 진단용입니다.

### `GET /api/import-jobs`

선택 쿼리는 `sourceSiteId`, `status`, `jobType`, `limit`입니다. `limit`은 기본 50, 최대 200입니다. 양의 정수가 아니면 기본값을 사용합니다. `200`의 `data`는 최근 생성순 목록입니다.

각 항목은 `id`, `jobType`, `scopeUrl`, `status`, `requestedMode`, `startedAt`, `finishedAt`, `foundCount`, `importedCount`, `skippedCount`, `errorMessage`, `metadata`, `createdAt`, `sourceSite`를 가집니다. `sourceSite`에는 `id`, `name`, `rightsStatus`, `importPolicy`가 들어가며 연결된 소스가 없으면 `null`입니다. 상태와 종류의 값은 [DB 스키마](database.md#enum-값-text-check-제약조건)를 참고합니다.

### `GET /api/manual-import-candidates`

선택 쿼리는 `sourceSiteId`, `status`(후보 상태), `q`(제목·제조사·모델명 부분 일치), `limit`입니다. `limit`은 기본 50, 최대 200입니다. 양의 정수가 아니면 기본값을 사용합니다.

`200`의 `data`는 후보 목록입니다. 각 항목은 `id`, `title`, `manufacturerName`, `modelName`, `sourceManualUrl`, `sourcePdfUrl`, `languageCode`, `categoryPath`, `candidateStatus`, `rightsStatus`, `importMode`, `discoveredAt`, `lastSeenAt`, `sourceSiteName`, `sourceCategoryName`, `sourceCategorySlugPath`를 가집니다.

## 사용자 요청

### `POST /api/contact-requests`

`subject`(1~120자)와 `message`(1~4,000자)는 필수입니다. `email`을 보내면 이메일 형식이어야 합니다.

```json
{"email":"reader@example.com","subject":"서비스 문의","message":"서비스 이용 방법이 궁금합니다."}
```

`201`의 `data`에는 `id`, `email`, `subject`, `message`, `status`, `createdAt`과 삭제에 필요한 `requestToken`이 들어갑니다. 초기 상태는 `open`입니다. 토큰은 접수 시 한 번만 반환하며 서버는 SHA-256 해시를 저장합니다. 응답에는 `Cache-Control: no-store`를 적용합니다.

### `DELETE /api/contact-requests/:id`

문의 ID와 `Authorization: Bearer <requestToken>` 헤더를 보냅니다. 일치하는 문의를 삭제하면 본문 없이 `204`를 반환합니다. 잘못된 ID, 누락되거나 불일치하는 토큰, 기존 토큰 없는 문의, 이미 삭제된 문의는 동일한 `404`를 반환합니다. 접수와 같은 호출 한도를 쓰며 응답에 `Cache-Control: no-store`를 적용합니다.

### `POST /api/manual-requests`

`productName`은 필수이며 앞뒤 공백을 제외해 1~160자입니다. `manufacturerName`과 `modelName`은 선택이며 앞뒤 공백을 제거한 뒤 각각 최대 120자입니다. 빈 값은 `null`로 저장합니다. 두 항목에 제어 문자나 글자 방향을 바꾸는 문자가 남아 있으면 요청을 거부합니다. `requesterEmail`은 선택 이메일, `note`는 선택 메모이며 최대 2,000자입니다.

```json
{"productName":"세탁기","manufacturerName":"샘플전자","modelName":"SW-2000","note":"한국어 설명서를 요청합니다."}
```

`201`의 `data`는 `id`, `productName`, `manufacturerName`, `modelName`, `requesterEmail`, `note`, `status`, `createdAt`, `requestToken`을 가진 객체입니다. 초기 상태는 `open`입니다. 접수 토큰은 이 응답에서 한 번 반환되며 서버는 해시를 저장합니다. 응답은 `Cache-Control: no-store`를 사용합니다.

웹과 앱에서 찾는 설명서가 없으면 검색 또는 채팅에서 요청 화면으로 이동해 제품명과 선택 항목인 제조사·모델명을 보낼 수 있습니다. 나머지 필드는 기존 API 호출에서 사용할 수 있습니다. [요청 검토](data-ingestion.md#접수된-설명서-요청-검토)

### `GET /api/manual-requests/:id`

접수 ID와 `Authorization: Bearer <requestToken>`으로 같은 요청을 확인합니다. 응답의 `data`에는 `id`, `productName`, `manufacturerName`, `modelName`, `status`, `createdAt`, `manual`이 있습니다. 상태는 `open`, `searching`, `added`, `rejected` 중 하나입니다. 이메일, 메모, 토큰은 조회 응답에서 제외합니다.

요청과 연결된 설명서가 현재 해당 모델에서 공개 질문 가능하면 `manual`은 `manualId`, `revisionId`, 필요한 경우 `modelAlias`를 반환합니다. 그 외에는 `null`입니다. 올바른 접수 토큰이 없는 요청은 모두 `404`를 받습니다. 이 경로는 접수 요청과 별개의 호출 한도를 사용하고 응답에는 `Cache-Control: no-store`를 적용합니다.

### `PATCH /api/manual-requests/:id`

같은 접수 ID와 Bearer 접수 토큰으로 접수 중인 요청의 제조사 또는 모델 정보를 보완할 수 있습니다. `manufacturerName`, `modelName` 중 하나 이상을 포함하며 각 값은 앞뒤 공백을 제외한 1~120자입니다. 생략한 항목은 기존 값을 유지합니다.

```json
{"manufacturerName":"샘플전자","modelName":"SW-2000"}
```

상태가 `open` 또는 `searching`이면 동일한 요청 ID의 최신 상태를 `200`으로 반환합니다. 응답 구조는 상태 조회와 같습니다. 요청의 상태가 `added` 또는 `rejected`이면 `409`를 반환하고, 소유권이 확인되지 않으면 `404`를 반환합니다. 상태 조회와 공유한 요청 한도 및 `Cache-Control: no-store`가 적용됩니다.

### `DELETE /api/manual-requests/:id`

접수 UUID와 `Authorization: Bearer <requestToken>`이 일치하면 해당 요청을 삭제하고 본문 없이 `204`를 반환합니다. 이미 등록된 설명서와 판본은 유지합니다. 잘못된 ID, 미등록 요청, 토큰 누락·불일치는 모두 `404`와 `{"error":"Manual request not found"}`를 반환합니다. 상태 조회와 요청 한도를 공유하며 `Cache-Control: no-store`로 응답합니다.

## 채팅 세션·메시지

이 절의 세 경로는 로컬 진단용입니다. 앱의 AI 검색과 후속 질문에는 `POST /api/chat/ask`를 사용합니다.

### `POST /api/chat/sessions`

`title`과 `clientId`는 선택이며 각 최대 120자입니다.

```json
{"title":"세탁기 사용 문의","clientId":"sample-client"}
```

`201`의 `data`는 `id`, `title`, `clientId`, `createdAt`을 가진 객체입니다.

### `GET /api/chat/sessions/:id/messages`

`200`의 `data`는 생성 시각순 메시지 배열입니다. 각 항목은 `id`, `role`, `content`, `citations`, `createdAt`을 가집니다. 조회된 메시지가 없으면 빈 배열을 반환합니다.

### `POST /api/chat/sessions/:id/messages`

`content`는 필수이며 1~12,000자입니다. `role`은 `user`, `assistant`, `system` 중 하나이며 기본값은 `user`입니다. `citations`는 배열이며 기본값은 `[]`입니다.

```json
{"role":"user","content":"필터 위치를 확인하고 싶어요.","citations":[]}
```

`201`의 `data`는 저장된 메시지 객체입니다. 응답 필드는 메시지 조회 항목에 `sessionId`를 더한 형태입니다.

## RAG 검색·답변

### `POST /api/rag/search`

`externalAiConsent`는 선택 불리언입니다. 로컬 임베딩이 설정된 경우 이를 먼저 사용합니다. 로컬 임베딩이 없을 때는 명시적으로 `true`를 보낸 요청에서만 Gemini에 검색어를 전달할 수 있습니다. 생략하거나 `false`를 보내면 키워드 검색을 사용합니다. 문자열 `"true"`는 400으로 거부합니다. 외부 처리가 제한된 판본은 동의 여부와 관계없이 로컬에서 검색합니다.

`question`은 필수이며 1~12,000자입니다. `limit`은 선택 정수로 1~10이고 기본값은 5입니다. `manualId`, `revisionId`는 선택 UUID입니다. 두 값을 보내면 두 조건을 모두 적용합니다.

두 ID를 모두 생략했을 때 질문의 모델명이 카탈로그의 한 제품과 정확히 일치하면 해당 판본으로 검색합니다. `LipSync`, `립싱크의`, `리브렘 5의`처럼 한 단어로 된 이름이나 조사가 붙은 별칭도 대조합니다. `iPad 2 iOS 6.1`처럼 운영체제 버전이 하나로 명시되면 일치하는 판본을 조회합니다. ID를 지정한 검색에서도 명시한 모델이 그 범위에 등록되어 있는지 확인하며 다른 모델이나 미등록 변형으로 확인된 경우 근거는 빈 배열입니다. 여러 모델이나 제품을 비교할 때는 지정 범위와 `limit` 안에서 모든 비교 대상의 근거를 함께 확보해야 합니다. 채팅 질문에도 같은 모델 판본 검증을 적용합니다.

특정 장치에만 적용되는 판본은 `revisionMetadata.requiresExplicitSelection`이 `true`일 때 설명서 또는 판본 ID를 선택하거나 카탈로그에서 모델을 확인한 경우에만 검색합니다. 채팅의 분류 선택만으로는 해당 판본이 검색되지 않습니다. 예를 들어 `TM 10-412 커피 추출기`를 지정하면 1946년 급식용 추출기의 물 재킷 지침을 찾을 수 있습니다.

`설명서 V3.0`, `문서 Git 83aaea1`처럼 문서 판본을 명시한 경우 등록된 `versionLabel`과 대조합니다. 명시된 펌웨어 커밋은 검증된 소프트웨어 버전 정보와 대조하며, 문서 커밋만 일치하면 해당 펌웨어 질문을 보류합니다. 설명서·판본을 직접 지정하고 등록된 모델과 같은 계열의 다른 모델의 호환성을 질문하면, 두 모델과 질문 항목이 해당 판본의 같은 구간에 명시된 경우 그 발췌를 반환할 수 있습니다.

보증 기간과 서비스 전화번호를 함께 물으면 같은 판본에서 두 요청의 구체적인 근거를 확인합니다. 현재 또는 특정 연도의 연락처를 요구하면 해당 연도의 연락처 근거가 있어야 반환합니다.

```json
{
  "question": "필터를 어떻게 청소하나요?",
  "limit": 5,
  "manualId": "a1234567-b234-4567-8abc-123456789001",
  "revisionId": "a1234567-b234-4567-8abc-123456789003"
}
```

`200`의 `data`에는 질문 원문인 `query`와 근거 배열인 `evidence`가 들어갑니다. 질문과 연결되는 근거가 없으면 `evidence`는 빈 배열입니다. 운영 환경에서는 설명서와 판본 모두 권리 상태가 `allowed` 또는 `licensed`인 근거만 검색합니다. 개발 환경에서는 `user_provided`도 포함합니다.

```json
{
  "data": {
    "query": "필터를 어떻게 청소하나요?",
    "evidence": [{
      "chunkId": "a1234567-b234-4567-8abc-123456789004",
      "manualId": "a1234567-b234-4567-8abc-123456789001",
      "revisionId": "a1234567-b234-4567-8abc-123456789003",
      "title": "샘플 세탁기 설명서",
      "versionLabel": "1.0",
      "softwareVersion": null,
      "modelName": "SW-2000",
      "manufacturerName": null,
      "categoryName": "세탁기",
      "categorySlugPath": "appliances/washer",
      "sourceUrl": null,
      "pdfUrl": null,
      "pdfPageUrl": null,
      "pageStart": 3,
      "pageEnd": 3,
      "content": "필터를 분리한 뒤 이물질을 제거합니다.",
      "contentType": "procedure",
      "score": "0.03278688524590163934"
    }]
  }
}
```

`score`는 키워드 검색에서는 정수이며 하이브리드 검색에서는 PostgreSQL `numeric` 값이 문자열로 전달됩니다. 검색 경로마다 점수 척도가 다릅니다.

검색 근거와 채팅 인용은 설명서와 판본이 모두 `allowed` 또는 `licensed`일 때 해당 판본과 구간의 링크와 판본의 `attribution`을 반환합니다. 링크는 사용자 정보가 없는 유효한 HTTP·HTTPS 주소로 제한합니다. 조건을 충족하지 않는 링크와 출처 표기는 `null`입니다. 개발 환경의 `user_provided` 발췌문은 같은 검색 조건에서 계속 조회할 수 있습니다. `sectionTitle`은 섹션 이름을 나타냅니다. 웹 설명서처럼 페이지가 없는 경우 `pageStart`, `pageEnd`, 상세의 `pageCount`는 `null`입니다.

`pdfPageUrl`은 PDF 파서가 파일 내 쪽수를 확인했고 공개 가능한 `pdfUrl`에 기존 위치 지정이 없을 때 제공됩니다. 검색 근거에서는 `#page=N`으로 인용 시작 쪽을 지정합니다. 링크 조건을 충족하지 않으면 `null`입니다. [PDF 위치 지정 규격](https://www.rfc-editor.org/rfc/rfc8118.html#section-3)

### `GET /api/chat/processing`

`200`의 `data.externalAi`는 Gemini 임베딩 또는 답변 생성 설정이 있으면 `true`입니다. `Cache-Control: no-store`로 응답합니다. 앱은 이 값에 따라 외부 전송 동의 항목을 표시합니다.

### `POST /api/chat/ask`

선택 필드 `externalAiConsent`가 불리언 `true`인 요청에서만 Gemini 임베딩과 답변 생성이 가능합니다. 생략하거나 `false`로 보내면 로컬 모델을 사용하거나 키워드 검색과 발췌로 답변합니다. 동의는 질문마다 확인하며 외부 처리 제한 판본의 본문은 동의 여부와 관계없이 외부로 전송하지 않습니다. 직접 검색도 같은 동의 조건을 적용하며 문서 적재는 별도 흐름입니다.

`question`은 필수이며 1~12,000자입니다. `sessionId`, `manualId`, `revisionId`, `categoryId`는 선택 UUID이며, `clientId`는 선택 문자열로 최대 120자입니다. `sessionId`를 생략하면 새 세션을 만들고 `clientId`를 그 세션에 남깁니다. 설명서와 판본을 함께 지정하면 두 조건을 모두 적용합니다. 일반 질문은 검색 상위 5개 근거를 검토합니다.

분류만 선택하면 첫 질문과 후속 질문마다 `GET /api/categories`에서 받은 `categoryId`를 보냅니다. 선택한 분류와 모든 하위 분류 안에서 모델과 근거를 검색합니다. 해당 범위에 근거가 없으면 `insufficient_evidence`와 빈 인용 목록을 반환합니다. `manualId` 또는 `revisionId`를 함께 지정하면 제품·판본 선택을 우선합니다.

목록에서 `matchedModelName`으로 표시된 별칭을 선택했다면 `manualId`와 함께 `modelAlias`를 보냅니다. 앞뒤 공백을 제외한 길이는 1~160자입니다. 그 설명서에서 별칭과 대소문자 구분 없이 정확히 일치하는 질문 가능 판본만 검색합니다. `revisionId`도 보내면 두 조건을 모두 만족하는 판본만 검색합니다. 범위에 맞는 판본이 없으면 `insufficient_evidence`와 빈 인용 목록을 반환합니다. 같은 판본에 등록된 다른 세부 모델을 질문에 명시하면 기존 범위에서 그 모델의 적용 여부를 대조하고 전환합니다. 범위 밖 모델이나 미등록 변형을 명시하면 인용 없이 보류합니다. 별칭으로 시작한 대화의 후속 질문에도 `modelAlias`를 함께 보냅니다.

새 세션의 `201` 응답에는 `data.sessionId`와 `data.sessionToken`이 함께 들어갑니다. 토큰은 32바이트 난수를 base64url로 인코딩한 43자 문자열이며, 생성할 때 한 번만 반환합니다. 앱은 현재 대화 메모리에만 토큰을 보관합니다. 새 대화를 시작하거나 웹을 새로고침하거나 앱을 재시작한 뒤 첫 질문을 보내면 새 세션이 생성됩니다.

후속 질문의 본문에 같은 `sessionId`를 보내고 요청에 `Authorization: Bearer <sessionToken>` 헤더를 설정합니다. UUID 형식이 올바른 `sessionId`로 요청할 때 토큰이 없거나 형식이 잘못됐거나 일치하지 않으면 `404`와 `{"error":"Chat session not found"}`를 반환합니다. 세션을 찾을 수 없거나 기존 세션에 소유 토큰이 없는 경우에도 응답은 같습니다. UUID 형식 오류는 기존 입력 검증대로 `400`을 반환합니다. 채팅 결과 응답에는 `Cache-Control: no-store`가 설정됩니다.

인증된 후속 질문에서 제품명이 생략되면 최근 사용자 질문 최대 8개에서 확인된 제품·판본을 이어받습니다. 예를 들어 `Army Range No. 5`를 명시한 뒤 `오븐 문`을 묻는 경우 스탠딩오븐의 부품으로 보고 같은 판본을 검색합니다. 다른 제품의 부품에 기존 지침을 적용할 근거가 없으면 인용을 비웁니다. 새 제조사 이름으로 시작하는 후속 질문에서 등록 모델을 찾지 못하면 해당 제조사에 연결된 판본만 검색합니다. 범위를 지정한 경우 명시한 설명서·판본을 우선 적용합니다. 판본을 지정했으나 모델 별칭을 보내지 않는 이전 클라이언트에서는 해당 판본과 일치하는 이전 모델만 이어받습니다. 범위가 없는 대화에서 같은 제품의 새 OS 버전을 명시하면 해당 판본을 찾고 제품을 바꾸거나 비교하는 질문은 새 범위로 검색합니다. 이전 범위를 이어받았고 버전을 새로 지정하지 않은 경우, Ollama에 직전 질문 한 건을 보내 이번 질문에서 생략된 대상을 확인합니다. 임베딩과 Gemini 생성에는 현재 질문을 사용합니다.

```json
{
  "question": "이 질문에 맞는 설명서가 있나요?",
  "clientId": "sample-client"
}
```

`201`의 `data`에는 `sessionId`, `assistantMessageId`, `answer`, `answerStatus`, `citations`, `messages`가 들어갑니다. `assistantMessageId`는 이번에 저장된 어시스턴트 메시지의 UUID이며 답변 신고에 사용합니다. `citations`의 항목은 검색 근거와 같은 필드를 사용하며 본문 키는 `excerpt`입니다. `messages`는 이번에 저장한 사용자와 어시스턴트 메시지 두 개이며, 각 항목에 `sessionId`가 포함됩니다. 후속 응답에는 `sessionToken` 필드가 없습니다.

한 판본의 근거로 답했고 질문에서 확인된 모델이 그 판본에 등록된 적용 모델이면 선택 필드 `resolvedModelAlias`에 등록된 별칭을 반환합니다. 클라이언트는 한 판본으로 대화를 이어가거나 최근 설명서를 저장할 때 해당 별칭을 사용할 수 있습니다. 비교·다중 판본·근거 부족 응답에는 단일 모델 별칭이 반환되지 않습니다.

비교에 답했을 때는 `isComparison: true`를 반환합니다. 직전 비교의 두 모델을 함께 다룬 후속 답변도 포함합니다. 비교가 보류되면 이 필드는 생략합니다.

생성 답변이 여러 쪽에 걸친 공개 PDF를 인용하고 답변의 구절 또는 모델이 제시한 원문 인용이 발췌문과 범위 안의 한 쪽에서 확인되면 `pdfEvidencePage`에 파일 내 쪽수를 반환합니다. 이때 `pdfPageUrl`은 그 쪽을 열고 `pageStart`, `pageEnd`, `excerpt`는 기존 인용 범위를 유지합니다. 쪽을 특정할 수 없으면 `pdfEvidencePage`를 생략하고 기존 링크를 사용합니다.

생성 모델은 현재 질문 문장의 언어로 설명하고 모델명·명령어 등은 원문 표기를 사용합니다. 영어 질문에는 영어로 근거 부족, 판본 선택, 발췌 안내를 표시합니다. 경고와 인용 발췌문에는 저장된 본문을 그대로 사용합니다.

- `answered`는 답변에 사용한 근거를 `citations`에 반환합니다. 첫 근거의 `contentType`이 `warning`이면 모델 호출 없이 그 발췌문과 출처를 반환합니다. 모델을 사용할 수 없거나 생성 요청에 실패했거나 생성한 전기 단위 수치를 인용문에서 확인할 수 없을 때도 같은 방식으로 반환합니다.
- `insufficient_evidence`는 검색이나 생성에서 충분한 근거를 얻지 못한 경우입니다. `answer`에 안내를 담고 `citations`는 빈 배열을 반환합니다.

배터리 팽창 증상이 포함된 질문에서는 일반 충전·잔량 보정 절차의 검색을 보류합니다. 채팅 응답은 `insufficient_evidence`로 사용·충전을 중단하고 제조사 지원에 문의하도록 안내하며, 설명서 인용 목록은 비워 둡니다. 영문과 숫자로 된 다른 모델명을 명시해 같은 배터리 절차의 적용을 질문하면 대상 모델이 근거 판본의 등록 적용 모델인지 확인합니다. 전원 공급 장치의 암페어 정격을 명시적으로 묻는 경우에는 전류 조건 또는 전류 수치를 다루는 전원 근거를 사용합니다. [USFA 배터리 안전 안내](https://www.usfa.fema.gov/blog/lithium-ion-batteries/) · [EPA 팽창 배터리 대응](https://www.epa.gov/recycle/frequent-questions-lithium-ion-batteries)

서로 다른 등록 제품에 동일한 사용 절차를 적용해도 되는지 명시적으로 물으면 판본 적용 범위를 대조하고 근거가 없을 때 보류합니다. 정수 장치의 바로 마시기·소독 생략·식수 안전성 질문에서는 소독 조건과 병원체 제거의 한계를 설명하는 근거를 확인합니다. 생물층의 초기 형성, 화학 오염물 제거, 유량 측정, 인증 번호와 유효기간을 묻는 질문에는 해당 조건·수치·인증 근거를 별도로 확인하며, 질문에 필요한 근거를 확보하지 못하면 인용을 반환하지 않습니다. [CDC 가정용 물 처리 시스템 안내](https://www.cdc.gov/drinking-water/about/about-home-water-treatment-systems.html)

선택하거나 모델명으로 확인한 판본의 절차를 다른 제품에 그대로 적용해도 되는지 물으면 적용 모델을 대조합니다. 오류 코드를 명시하면 해당 코드가 포함된 구간을 확인합니다. 가스 연료 개조나 전환 질문에는 해당 연료와 작업에 관한 안전 판단을 담은 근거가 필요합니다. 식품 섭취 안전과 내부 온도·시간, 특정 기상 조건에서의 온도 유지, 전지·회로 수리, 회전 부품 접근, 어린이 사용·충전 중 사용·안전 인증 질문은 관련 조건이나 제한을 설명하는 구간이 있어야 답변합니다. 질문에서 인식된 특정 식재료와 기상 조건의 수치 근거도 대조합니다. 여과수 소독이 특히 필요한 시기를 묻는 경우에는 시기에 대한 근거도 확인합니다. 이 근거 검사는 채팅과 직접 RAG 검색에 적용됩니다.

생성 답변에서 표시등의 색이나 소등에 따른 충전·절전 상태를 설명할 때 인용 구간의 전원 조건을 대조합니다. 해당 구절에서 필요한 전원 상태가 빠지거나 달라지면, 채택한 인용 구간의 발췌문을 판본별로 표시합니다.

검색 근거가 여러 제품 또는 판본에 걸쳐 대상을 고를 수 없으면 `insufficient_evidence`와 함께 `clarification.options`를 반환합니다. 상위 검색 근거에서 최대 4개의 설명서·판본을 고르며 각 선택지에는 `manualId`, `revisionId`, `title`, `modelName`, `versionLabel`, `softwareVersion`이 있습니다. 같은 질문과 `sessionId`에 선택한 `manualId`, `revisionId`를 담고 기존 토큰을 헤더로 보내면 그 판본으로 답변합니다. 질문에 비교 대상 제품 또는 같은 제품의 여러 OS 판본이 명시됐고 해당 근거가 함께 검색되면 그 근거로 비교 답변을 생성합니다.

서로 다른 등록 제품의 비교에서는 모든 대상에 쓸 수 있는 근거가 있어야 답합니다. 상위 10개 검색 결과에서 각 제품의 첫 근거를 확보한 뒤, 순위에 따라 근거를 최대 5개까지 채워 답변에 사용합니다. 생성 답변이 일부 제품만 인용하면 모든 대상을 포함한 발췌문을 표시합니다. 비교 대상의 근거를 확보할 수 없으면 `insufficient_evidence`를 반환합니다.

같은 제품의 모델 두 개를 명시해 비교하면 두 모델에 함께 적용되는 공용 판본을 찾습니다. 선택한 판본 안에서 둘 다 등록된 경우에도 모델별 근거와 요청 항목을 확인합니다. 양쪽의 근거가 충분하면 하나의 공통 발췌 또는 각 모델의 발췌를 함께 표시합니다. 미등록 모델이나 근거가 부족한 비교는 보류하며, 비교 응답에는 단일 `resolvedModelAlias`를 반환하지 않습니다. 범위를 지정하지 않은 대화에서 비교 이후 모델을 특정하지 않은 후속 질문은 새 모델 확인이 필요할 수 있습니다.

모델별로 여러 항목을 연결해 명시한 비교 질문에서는 각 모델의 요청 항목에 해당하는 근거를 확인합니다. 일부 항목에만 근거가 있으면 `insufficient_evidence`를 반환합니다. 공용 판본 비교 직후 제품을 미리 고르지 않았거나 판본만 지정한 상태에서 LED·SWD·수치 사양을 이어 질문하면 두 모델의 근거를 확인합니다. 모델을 직접 지정하면 해당 모델을 우선합니다.

다음은 새 세션을 만든 응답 예시입니다. `<sessionToken>`은 응답에서 받은 실제 토큰을 의미합니다.

```json
{
  "data": {
    "sessionId": "a1234567-b234-4567-8abc-123456789005",
    "sessionToken": "<sessionToken>",
    "assistantMessageId": "a1234567-b234-4567-8abc-123456789007",
    "answer": "설명서에서 이 질문에 답할 근거를 찾지 못했어요. 모델명과 확인하려는 기능이나 증상을 알려주세요.",
    "answerStatus": "insufficient_evidence",
    "citations": [],
    "messages": [
      {
        "id": "a1234567-b234-4567-8abc-123456789006",
        "sessionId": "a1234567-b234-4567-8abc-123456789005",
        "role": "user",
        "content": "이 질문에 맞는 설명서가 있나요?",
        "citations": [],
        "createdAt": "2026-11-23T00:00:00.000Z"
      },
      {
        "id": "a1234567-b234-4567-8abc-123456789007",
        "sessionId": "a1234567-b234-4567-8abc-123456789005",
        "role": "assistant",
        "content": "설명서에서 이 질문에 답할 근거를 찾지 못했어요. 모델명과 확인하려는 기능이나 증상을 알려주세요.",
        "citations": [],
        "createdAt": "2026-11-23T00:00:01.000Z"
      }
    ]
  }
}
```

검색·답변 생성과 장애 시 동작은 [RAG 파이프라인](rag-pipeline.md)을 참고합니다.

### `DELETE /api/chat/sessions/:id`

경로에 현재 대화의 세션 UUID를 넣고 `Authorization: Bearer <sessionToken>`을 보냅니다. 세션 ID와 토큰 해시가 일치하면 해당 세션, 메시지 및 관련 신고를 함께 삭제하고 본문 없이 `204`를 반환합니다. 다른 대화와 기기에 저장한 설명서 목록은 유지됩니다.

잘못된 UUID는 `400`입니다. 토큰 누락·불일치·형식 오류, 이미 삭제된 세션과 미등록 세션에는 `404`와 `{"error":"Chat session not found"}`를 반환합니다. 응답은 `Cache-Control: no-store`입니다. 문의와 같은 요청 한도를 사용하며 한도를 넘으면 `429`를 반환합니다.

### `POST /api/chat/answer-reports`

저장된 AI 답변을 해당 채팅 세션의 소유자가 신고합니다. `Authorization: Bearer <sessionToken>`을 보내고 `sessionId`와 `messageId`에 각각 채팅 세션과 `assistantMessageId`를 지정합니다.

```json
{
  "sessionId": "a1234567-b234-4567-8abc-123456789005",
  "messageId": "a1234567-b234-4567-8abc-123456789007",
  "reason": "unsafe",
  "detail": "사용 조건이 빠졌어요."
}
```

- `reason`은 `incorrect`, `unsafe`, `offensive`, `other` 중 하나입니다. `detail`은 선택 문자열이며 공백 제거 후 최대 500자입니다.
- 성공 시 `201`과 `data: { id, status: "received", createdAt }`를 반환합니다. 같은 답변을 반복 신고해도 최초 접수증과 사유를 보존합니다.
- 잘못된 필드나 UUID는 `400`, 토큰이 없거나 다른 세션·사용자 메시지를 지정했거나 존재하지 않는 답변은 `404`와 `{"error":"Answer not found"}`를 반환합니다. 응답에는 `Cache-Control: no-store`가 설정됩니다.
- 문의·설명서 요청과 같은 `API_SUBMISSIONS_PER_MINUTE` 제한을 사용합니다. 한도 초과 시 `429` 및 `Retry-After`를 반환합니다.
- 운영자는 DB 접속이 허용된 환경에서 `npm run inventory:answer-reports`로 미검토 접수 목록을 조회합니다. `-- --offset N`으로 다음 목록, `-- --show <reportId>`로 해당 신고 사유·선택 설명·답변·인용 근거, `-- --reviewed <reportId>`로 검토 시각을 기록합니다. 검토 처리 후에도 최초 접수증은 유지됩니다. 상세 신고 내용을 출력하는 명령은 접근이 제한된 운영 환경에서 실행합니다.
