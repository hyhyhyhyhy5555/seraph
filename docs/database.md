# 데이터베이스 스키마

이 문서는 시스템의 데이터베이스 스키마, 테이블 구조, 인덱스 전략, 검색 및 상태 값(Enum)에 대한 상세 정보를 제공합니다.

## ER 다이어그램

```mermaid
erDiagram
    categories ||--o{ manuals : "1:N"
    manufacturers o|--o{ manuals : "1:N (SET NULL)"
    manuals ||--o{ manual_revisions : "1:N (CASCADE)"
    manuals ||--o{ manual_pages : "1:N (CASCADE)"
    manuals ||--o{ manual_chunks : "1:N (CASCADE)"
    manual_revisions ||--o{ manual_applicability : "1:N (CASCADE)"
    manual_revisions ||--o{ manual_pages : "1:N (CASCADE)"
    manual_revisions ||--o{ manual_sections : "1:N (CASCADE)"
    manual_sections o|--o{ manual_sections : "자기참조 (CASCADE)"
    manual_revisions ||--o{ manual_chunks : "1:N (CASCADE)"
    manual_sections o|--o{ manual_chunks : "1:N (SET NULL)"
    chat_sessions ||--o{ chat_messages : "1:N (CASCADE)"
    chat_messages ||--o| chat_answer_reports : "1:0..1 (CASCADE)"
    source_sites ||--o{ source_categories : "1:N (CASCADE)"
    source_categories o|--o{ source_categories : "자기참조 (CASCADE)"
    source_sites o|--o{ import_jobs : "1:N (SET NULL)"
    source_sites ||--o{ manual_import_candidates : "1:N (CASCADE)"
    source_categories o|--o{ manual_import_candidates : "1:N (SET NULL)"
    manuals o|--o{ manual_import_candidates : "1:N (SET NULL)"
    source_sites ||--o{ source_rights_events : "1:N (CASCADE)"
    categories ||--o{ category_source_mappings : "1:N (CASCADE)"
    source_categories ||--o{ category_source_mappings : "1:N (CASCADE)"
```

## 애플리케이션 테이블

### 핵심 및 설명서 데이터
1. **categories**: 내부 카테고리 트리 
   - `uuid` PK, `parent_id` 자기참조, `depth` 1~3, `slug`, `slug_path` UNIQUE, `sort_order`
2. **manufacturers**: 제조사 
   - `uuid` PK, `name` UNIQUE, `slug` UNIQUE, `country_code`, `website_url`
3. **manuals**: 설명서 마스터 
   - `uuid` PK, `category_id` FK, `manufacturer_id` FK, `title`, `model_name`, `normalized_model`, `language_code`, `source_url`, `pdf_url`, `storage_path`, `source_type` CHECK, `ingestion_status` CHECK, `rights_status` CHECK, `summary`, `search_vector` tsvector GENERATED
4. **manual_revisions**: 설명서 판본 
   - `uuid` PK, `manual_id` FK CASCADE, `revision_key`, `version_label`, `software_version`, `file_sha256` CHECK regex, `file_size_bytes`, `page_count`, `ingestion_status` CHECK, `embedding_status` CHECK, UNIQUE(`manual_id`, `revision_key`, `language_code`)
5. **manual_applicability**: 적용 제품/모델 
   - `uuid` PK, `revision_id` FK CASCADE, `product_name`, `model_name`, `software_version`
6. **manual_pages**: 페이지별 원문 
   - `uuid` PK, `manual_id` FK CASCADE, `revision_id` FK CASCADE, `page_number` CHECK >0, `text_content`, `printed_page_label`, `is_embeddable`, `layout_metadata` jsonb
7. **manual_sections**: 목차/장절 구조 
   - `uuid` PK, `revision_id` FK CASCADE, `parent_id` 자기참조, `section_key`, `level` 1~6, `ordinal`, `title`, `page_start`, `page_end`
8. **manual_chunks**: RAG 청크 
   - `uuid` PK, `manual_id` FK CASCADE, `revision_id` FK CASCADE, `section_id` FK SET NULL, `page_start`, `page_end`, `chunk_index`, `content`, `embedding_content`, `content_type` CHECK, `content_hash`, `embedding` vector(1024), `embedding_model`, `search_vector` tsvector GENERATED

### 채팅 및 요청
9. **chat_sessions**: 채팅 세션 
   - `uuid` PK, `title`, `client_id`, `owner_token_hash` (NULL을 허용하는 `bytea`)
   - 공개 질문 API에서 만든 세션에는 소유 토큰의 32바이트 SHA-256 해시를 저장합니다. `011` 적용 전 세션과 메시지는 보존되며, 소유 토큰 해시가 없는 세션은 공개 질문 API에서 이어갈 수 없습니다. [마이그레이션 011](../db/migrations/011_chat_session_owner_token.sql)
10. **chat_messages**: 채팅 메시지 
   - `uuid` PK, `session_id` FK CASCADE, `role` CHECK, `content`, `citations` jsonb
11. **contact_requests**: 문의 
   - `uuid` PK, `email`, `subject`, `message`, `status` CHECK
   - `024`에서 `owner_token_hash`를 추가했습니다. 신규 문의는 32바이트 SHA-256 해시를 저장합니다. 이전 문의의 해시는 `NULL`이며 운영자 확인이 필요합니다. [문의 삭제 API](backend-api.md#delete-apicontact-requestsid)
12. **manual_requests**: 설명서 요청 
   - `uuid` PK, `product_name`, `manufacturer_name`, `model_name`, `status` CHECK
   - `016`에서 요청별 소유 토큰의 SHA-256 해시와 연결할 `manual_id`를 추가했습니다. 조회 토큰으로 소유권을 확인하고 `open`·`searching`인 요청의 제조사·모델을 보완할 수 있습니다. 수정 쿼리는 해시와 상태를 함께 대조하여 운영자의 등록 처리 이후 변경되지 않도록 합니다. [접수 내역 수정 API](backend-api.md#patch-apimanual-requestsid)

13. **chat_answer_reports**: AI 답변 신고
   - `id` UUID PK, `message_id` FK CASCADE UNIQUE, `reason` CHECK, `detail`(선택, 최대 500자), `created_at`, `reviewed_at`(선택)
   - `023`에서 추가했습니다. 답변 ID로 연결하고 접수 사유·추가 설명을 보관합니다. 채팅 메시지 삭제 시 함께 삭제되며 미검토 목록은 `reviewed_at IS NULL` 부분 인덱스로 조회합니다. API는 답변 역할과 해당 세션의 소유권을 대조합니다. [답변 신고 API](backend-api.md#post-apichatanswer-reports)

### 외부 소스 및 수집 데이터
14. **source_sites**: 외부 소스
   - `uuid` PK, `name` UNIQUE, `base_url` UNIQUE, `import_policy` CHECK, `rights_status` CHECK, `license_url`, `permission_document_url`
15. **source_categories**: 소스 카테고리
   - `uuid` PK, `source_site_id` FK CASCADE, `parent_id` 자기참조, `source_slug_path`, `name`, `depth` 1~4, `category_kind` CHECK
16. **category_source_mappings**: 카테고리 매핑
   - `uuid` PK, `category_id` FK CASCADE, `source_category_id` FK CASCADE, `confidence` numeric(4,3), `mapping_status` CHECK
17. **import_jobs**: 수집 작업
   - `uuid` PK, `source_site_id` FK, `job_type` CHECK, `status` CHECK, `requested_mode` CHECK, `found`/`imported`/`skipped` count
18. **manual_import_candidates**: 설명서 후보
   - `uuid` PK, `source_site_id` FK CASCADE, `source_category_id` FK, `manual_id` FK, `candidate_status` CHECK, `rights_status` CHECK, `import_mode` CHECK
19. **source_rights_events**: 권한 변경 이력
   - `uuid` PK, `source_site_id` FK CASCADE, `previous/new import_policy`, `previous/new rights_status`, `license_url`, `reason`

## 마이그레이션 이력

`public.schema_migrations`는 마이그레이션 실행기가 관리합니다. 버전마다 `version`, `filename`, `checksum`, `applied_at`, `adopted`를 기록합니다. `checksum`은 SQL 파일의 SHA-256입니다. 기존 DB에서 이력에 올린 버전은 `adopted`가 `true`로 저장되며, `applied_at`은 등록 시각입니다. [마이그레이션 절차](../운영/04-DB와API배포.md#4-최초-스키마와-이후-마이그레이션)

## 주요 인덱스
- **HNSW**: `manual_chunks.embedding` (`vector_cosine_ops`, `WHERE embedding IS NOT NULL`)
- **GIN**
  - `search_vector` (`manuals`, `manual_chunks`)
  - `content gin_trgm_ops` (`manual_chunks`)
  - `to_tsvector('simple', coalesce(title, ''))` (`manual_import_candidates`)
- **부분 고유 인덱스**
  - `manual_revisions(file_sha256) WHERE file_sha256 IS NOT NULL`
  - `manuals(source_url) WHERE source_url IS NOT NULL`

## 벡터 검색 및 pgvector 설정
- **Vector 타입**: `vector(1024)` 사용
- **인덱스**: HNSW 인덱스 (`vector_cosine_ops` 옵션)
- **SQL 검색 함수** — `match_manual_chunks()`는 임베딩 상태가 `ready`인 판본의 청크를 코사인 거리순으로 조회하고 `1 - (embedding <=> query_embedding)`을 유사도로 반환합니다.
- **API 검색** — [RAG API](rag-pipeline.md)는 서버에 정의된 SQL로 판본의 적재 상태가 `parsed` 또는 `ready`인 청크를 조회합니다. 하이브리드 경로는 벡터 거리순 목록과 키워드 목록의 순위를 합칩니다. 실제 인덱스 사용 여부는 쿼리 실행 계획에서 확인합니다.

## 전문 검색 (Full-text Search) 설정
- **manuals.search_vector**: `simple` 딕셔너리 사용, `title(A)` + `model_name(A)` + `normalized_model(A)` + `summary(B)`
- **manual_chunks.search_vector**: `simple` 딕셔너리 사용, `content`
- **pg_trgm**: `manual_chunks.content`에 `gin_trgm_ops` 인덱스 적용

## Enum 값 (TEXT CHECK 제약조건)
테이블 내 TEXT 필드에 CHECK 제약조건으로 관리되는 Enum 값 목록입니다.

- **Source Type**: `official`, `partner`, `user_upload`, `sample`
- **Ingestion Status**: `pending`, `processing`, `parsed`, `embedding`, `ready`, `failed`
- **Rights Status (`manuals`, `manual_revisions`)** — `unknown`, `allowed`, `licensed`, `user_provided`, `blocked`
- **Rights Status (`source_sites`, `manual_import_candidates`, `source_rights_events`)** — `needs_permission`, `allowed`, `licensed`, `blocked`
- **Import Policy**: `metadata_only`, `licensed_full_text`, `official_full_text`, `blocked`
- **Import Mode (`manual_import_candidates.import_mode`, `import_jobs.requested_mode`)** — `metadata_only`, `full_text`
- **Category Kind**: `department`, `product_type`, `manufacturer`, `model_collection`, `category`
- **Mapping Status**: `suggested`, `confirmed`, `rejected`
- **Job Type**: `discover_categories`, `discover_manuals`, `ingest_pdf_text`, `sync_metadata`, `embed_manual_chunks`
- **Job Status** — `queued`, `running`, `succeeded`, `failed`, `blocked`
- **Candidate Status**: `discovered`, `mapped`, `imported`, `skipped`, `blocked`
- **Content Type**: `overview`, `procedure`, `warning`, `note`, `troubleshooting`, `reference`, `visual`
- **Chat Role**: `user`, `assistant`, `system`
