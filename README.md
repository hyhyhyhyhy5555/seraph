# 세라프

대한민국 전자기기 설명서를 검색하고, 이후 RAG 기반 채팅으로 질문에 답하는 Expo 앱입니다.

## 실행

```bash
npm install
npm run start
```

## 현재 포함 범위

- 검색 탭: 대분류, 소분류, 세부분류/제조사 탐색 및 샘플 설명서 검색
- 채팅 탭: 설명서 근거와 페이지를 반환하는 RAG 채팅 UI
- 메뉴 탭: 설정, 문의하기, 약관 항목
- 백엔드: Express API 서버, PostgreSQL/pgvector 스키마, 구조형 PDF 수집, 하이브리드 RAG 검색

## 백엔드 실행

```bash
npm run db:start
npm run backend:dev
```

PostgreSQL 기본 접속 정보는 database/user/password 모두 `seraph`입니다.

RAG 질문 테스트:

```bash
curl -sS -X POST http://localhost:4000/api/chat/ask \
  -H 'Content-Type: application/json' \
  -d '{"question":"삼성 세탁기 4C 오류는 어떻게 해결해?"}'
```

## Manuall 데이터 수집 방침

Manuall 전체 PDF/텍스트를 우리 DB에 바로 복제하지 않습니다. 현재는 외부 소스 관리 테이블을 두고 `Manuall KR`을 `metadata_only`, `needs_permission` 상태로 등록합니다.

허가 전 가능:

- 출처 사이트 등록
- 카테고리 후보 저장
- 내부 카테고리와 외부 카테고리 매핑
- 설명서 후보 URL 및 PDF 링크 메타데이터 관리
- 후보를 `manuals.ingestion_status = pending` 설명서로 등록
- 수집 작업 이력 및 차단 사유 기록

허가 후 가능:

- PDF 파일 저장
- PDF 텍스트 추출
- RAG 청크/임베딩 생성

현재 Manuall은 `metadata_only`, `needs_permission`으로 관리합니다. 서버 측 직접 접근은 Cloudflare/403으로 막힐 수 있으며, 이 경우 `import_jobs.status = blocked`로 기록합니다.

수집 후보는 `npm run import:manual-candidates`로 넣고, `npm run import:manual-candidates:promote`로 검색 가능한 설명서 메타데이터까지 올립니다. 이 단계에서는 `manual_pages`, `manual_chunks`를 만들지 않으므로 RAG 본문 검색에는 포함되지 않습니다.
권한을 받은 텍스트 export나 사용자 제공 텍스트는 `npm run import:manual-text`로 `manuals`, `manual_pages`, `manual_chunks`에 적재할 수 있습니다.
권한 있게 확보한 로컬 PDF 파일은 `npm run import:manual-pdf`로 텍스트를 추출해 같은 RAG 테이블에 적재할 수 있습니다.
제3자 출처의 권한 상태 변경은 `PATCH /api/source-sites/:id/rights`로 처리하고, 변경 이력은 `source_rights_events`에 남깁니다.

PDF importer는 목차에서 장/절 구조를 복원하고, 경고·참고·절차·문제해결 단위로 청크를 생성합니다. 설명서 본문 적재 후 임베딩과 근거 기반 답변을 사용하려면 `.env`에 `GEMINI_API_KEY`를 설정하고 다음을 실행합니다.

```bash
npm run embed:manual-chunks -- --dry-run
npm run embed:manual-chunks
```

기본 임베딩 설정은 `text-embedding-3-large`, 1024차원입니다. 키가 없거나 임베딩 호출에 실패하면 API 검색은 PostgreSQL 키워드 검색으로 안전하게 폴백합니다.

## CI 및 배포 준비

- GitHub Actions는 PR과 `main` 푸시에서 앱·백엔드 타입 검사와 `npm test`를 실행한 뒤 웹·백엔드·Docker 이미지를 빌드합니다.
- 태그(`v*`) 또는 수동 실행으로 웹 정적 파일, 백엔드 실행 파일, Docker 이미지 아카이브를 배포 산출물로 만들 수 있습니다.
- 로컬 배포 형태는 `docker compose up --build`로 백엔드와 PostgreSQL을 함께 실행할 수 있습니다.
- 실제 클라우드, EAS, 앱스토어 배포에 필요한 후속 설정은 [`docs/deployment.md`](docs/deployment.md)를 확인합니다.
