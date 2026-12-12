# Seraph Database

## Core Tables

- `categories`: 최대 3단계 카테고리 트리입니다. 예: `가전 > 세탁기`.
- `manufacturers`: 제조사 정보입니다. 제조사는 카테고리가 아니라 독립 테이블로 둡니다.
- `manuals`: 설명서 메타데이터입니다. 제목, 모델명, 제조사, 원문 링크, PDF 링크, 권리 상태를 저장합니다.
- `manual_revisions`: 언어, 소프트웨어 버전, 파일 해시, 파싱/임베딩 상태를 가진 설명서 판본입니다.
- `manual_applicability`: 판본이 적용되는 제품·모델·소프트웨어 버전입니다.
- `manual_pages`: PDF에서 추출한 페이지별 텍스트입니다.
- `manual_sections`: 목차에서 복원한 장·절 계층입니다.
- `manual_chunks`: RAG 검색용 의미 청크와 Gemini 벡터 `embedding vector(1024)`를 저장합니다.
- `local_manual_embeddings`: `010`에서 추가한 로컬 벡터 테이블입니다. 모델 키·청크 ID로 구분하며 현재 본문과 대조할 해시를 함께 저장합니다. [기존 DB 적용 절차](../운영/04-DB와API배포.md#기존-db에-로컬-임베딩-테이블-추가)
- `chat_sessions`, `chat_messages`: 설명서 채팅 기록입니다.
- `contact_requests`: 문의하기 요청입니다.
- `manual_requests`: 사용자가 찾지 못한 설명서 요청입니다.
- `source_sites`: Manuall 같은 외부 데이터 출처와 권리/수집 정책입니다. 권한 문서나 라이선스 URL도 여기에 남깁니다.
- `source_rights_events`: 외부 출처 권한 상태 변경 이력입니다. 이전/새 권한 상태, 근거 URL, 검토자, 사유를 저장합니다.
- `source_categories`: 외부 사이트에서 발견한 카테고리 후보입니다. `category_kind`로 대분류, 제품군, 제조사형 노드를 구분합니다.
- `category_source_mappings`: 외부 카테고리와 세라프 내부 카테고리의 매핑입니다.
- `manual_import_candidates`: 외부 사이트에서 발견한 설명서 후보 메타데이터입니다.
- `import_jobs`: 카테고리 발견, 설명서 후보 발견, PDF 텍스트 수집 같은 작업 이력입니다.

## Why Manufacturer Is Separate

제조사는 하나의 제품군에만 속하지 않습니다. 예를 들어 삼성은 세탁기, 스마트폰, TV에 모두 등장합니다. 그래서 제조사를 세부분류 카테고리로 고정하지 않고 `manufacturers` 테이블로 분리하고, `manuals.manufacturer_id`로 연결합니다.

## RAG Flow

1. 제품 수준 설명서를 `manuals`에 등록합니다.
2. PDF 판본을 `manual_revisions`에 등록하고 파일 해시로 중복을 확인합니다.
3. 페이지 원문과 목차 구조를 `manual_pages`, `manual_sections`에 저장합니다.
4. 의미 단위 본문과 문맥이 붙은 임베딩 입력을 `manual_chunks`에 저장합니다.
5. embedding worker가 1024차원 벡터를 생성합니다.
6. pgvector 코사인 거리와 키워드 검색을 결합해 근거 청크를 찾습니다. 로컬 검색은 선택한 모델 키와 본문 해시가 일치하는 로컬 벡터를 사용합니다.

기존 배열 임베딩은 `embedding_legacy`에 보존합니다. Gemini 벡터에는 HNSW 인덱스가 정의돼 있습니다.

## External Source Policy

Manuall 같은 제3자 사이트는 기본적으로 `metadata_only`로 취급합니다. 카테고리 후보, 설명서 제목, 원문 URL, PDF URL 같은 메타데이터를 후보로 관리할 수는 있지만, PDF 파일 다운로드, 텍스트 추출, RAG 청크 저장은 `rights_status`가 `allowed` 또는 `licensed`로 확인된 뒤에만 진행합니다.

권리 상태 기준:

- `needs_permission`: 기본값. 아직 수집/저장 권한이 확인되지 않았습니다.
- `allowed`: 공식적으로 허용된 공개/공식 소스입니다.
- `licensed`: 제휴나 계약으로 허가된 소스입니다.
- `blocked`: 수집하면 안 되는 소스입니다.

현재 `Manuall KR`은 `metadata_only` 및 `needs_permission`으로 시드됩니다.

직접 접근이 Cloudflare challenge 또는 403으로 막히면 해당 수집은 실패가 아니라 `blocked` 작업으로 기록합니다. 이 상태에서는 우회 수집 대신 권한 있는 데이터 제공 방식, 제휴, 공식 API, 또는 사용자가 직접 제공한 파일 업로드 흐름으로 넘어가야 합니다.

## Import Modes

- `metadata_only`: 제목, 제조사, 모델명, 원문 URL, PDF URL 같은 후보 메타데이터만 저장합니다.
- `full_text`: PDF 저장, 페이지 텍스트 추출, RAG 청크 생성을 진행할 수 있는 상태입니다. 출처 권한이 `allowed` 또는 `licensed`로 확인된 뒤에만 사용합니다.

허가 전 후보도 `manual_import_candidates`에 먼저 넣고, `import:manual-candidates:promote`로 `manuals` 메타데이터까지 승격할 수 있습니다. 이때 `manuals.ingestion_status = pending`이고 본문 테이블은 비워둡니다.

본문 적재 시 권장 흐름:

1. `manual_import_candidates`에 원문/PDF 후보를 저장합니다.
2. 확인된 카테고리 매핑만 사용해 `import:manual-candidates:promote`로 `manuals` 메타데이터를 만듭니다.
3. 출처별 권한 문서 또는 제휴 상태를 `source_sites`에 기록합니다.
4. 권한이 확인된 텍스트 export는 `import:manual-text`로 본문을 적재합니다.
5. 권한이 확인된 로컬 PDF 파일은 `import:manual-pdf`로 텍스트 추출 후 본문을 적재합니다.
6. 본문을 적재하면 판본은 `parsed`가 됩니다. 기존 Gemini 적재는 임베딩이 완료된 판본을 `ready`로 갱신합니다. 로컬 적재는 벡터 테이블에 진행 상태를 반영하며, `parsed` 상태인 판본의 벡터도 검색할 수 있습니다.

권한 상태 변경은 직접 SQL로 덮어쓰기보다 `PATCH /api/source-sites/:id/rights`를 사용합니다. 그래야 `source_rights_events`에 변경 근거가 남습니다.

`manuals.pdf_url`은 사용자가 볼 원본 PDF 링크이고, `manuals.storage_path`는 우리가 권한 있게 확보한 로컬/스토리지 파일 경로입니다. 원격 URL을 곧바로 긁어서 저장하는 흐름은 두지 않습니다.
