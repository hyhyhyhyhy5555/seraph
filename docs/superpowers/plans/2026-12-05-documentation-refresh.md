# 세라프 개발·운영 문서 수정 계획

2026-12-05 KST에 `main`의 `66ce6b3`을 기준으로 문서를 검토했다. `docs` 16개와 `운영` 14개를 모두 읽었다.

**목표**는 개발자가 코드와 맞는 API·데이터 문서를 읽고, 운영자가 배포 전에 필요한 조건과 검증 절차를 확인할 수 있게 하는 것이다.

**기준**은 Expo SDK 58·React Native 0.88, Express 5, PostgreSQL 17·pgvector, Gemini 클라이언트, Docker Compose다. 운영 계획은 맥북 빌드와 LG 그램의 Ubuntu VM·K3s 배포를 전제로 한다.

**범위**는 검토한 두 폴더의 Markdown 수정이다. 배포 리소스, 접근 제어, 마이그레이션 실행기, OCR, 로컬 AI 구현은 기존 TODO에 연결한다. 제품 동작은 현재 소스에서, 운영 진행 상태는 날짜와 실행 증적에서 확인한다. 승인된 ADR과 날짜별 작업 이력은 해당 시점의 기록으로 인용한다.

## 1. 운영 예시에서 실패가 드러나도록 수정

대상은 [운영 02](../../../운영/02-컨테이너기준선.md#2-현재-compose의-제약-이해), [운영 03](../../../운영/03-쿠버네티스구축.md#3-kubectl-관리-설정), [운영 04](../../../운영/04-DB와API배포.md#4-최초-스키마와-이후-마이그레이션), [운영 08](../../../운영/08-보안모니터링백업.md#7-postgresql-백업-예시)이다.

- [x] `04`의 빈 staging DB용 SQL 루프가 파일 적용에 실패하면 파일명과 실패 종료 코드를 남기고 즉시 멈추도록 고친다. SQL별 트랜잭션 가능 여부와 부분 적용 후 복구 경로를 쓴다. 개발 스키마 초기화와 샘플 seed, 운영용 이력·checksum·잠금은 각각 구분하고 `DATA-02`와 `OPS-06`에 연결한다.
- [x] `02`와 `04`의 검증 순서에 최종 TCP 접속, `/live`, `/health`, 스키마·확장·조회 확인을 넣는다. `/health`는 DB에 `select 1`을 실행하므로 마이그레이션 적용 확인은 별도다. `02`에는 개발 포트, 실제 Compose 바인딩, `config --quiet` 검증과 비밀값을 가린 조회 방법을 적는다. [상태 확인 코드](../../../backend/src/server.ts#L622) · [Compose 병합 문서](https://docs.docker.com/reference/compose-file/merge/)
- [x] `04`의 API Pod 예시는 이미지에서 확인한 숫자 UID/GID를 전제로 작성하고 `runAsNonRoot`를 유지한다. 현재 이미지의 `USER node`가 이름으로 보고되면 kubelet이 비루트 사용자를 확인하지 못할 수 있다. 같은 문서에 ConfigMap·DB 관리자 이름·앱 계정·migration Job의 준비 상태와 참조 관계를 표시한다. [Dockerfile](../../../Dockerfile#L24) · [kubelet 검사 코드](https://github.com/kubernetes/kubernetes/blob/master/pkg/kubelet/kuberuntime/security_context_others.go)
- [x] `03`은 기존 kubeconfig를 덮어쓰지 않는 VM 전용 관리 경로를 안내한다. `03`·`04`·`08`을 연결해 K3s Secret 저장 시 암호화의 설치 설정, 상태 확인, 백업·복원 절차를 찾을 수 있게 한다. [K3s 암호화 문서](https://docs.k3s.io/security/secrets-encryption)
- [x] `08`의 DB 백업 예시는 임시 경로에 쓰고 성공 종료와 archive 검사를 통과한 파일을 정상 백업으로 등록한다. 별도 DB 복원의 결과와 소요 시간을 기록하는 절차를 이어 붙인다.
- [x] **완료 기준**. `03`·`04`·`07`의 셸 예시에서 명령과 자리표시자가 섞인 부분을 인용한 변수로 바꾼다. 테스트 값을 넣어 `bash -n`으로 검사한다. 임시 입력에서 SQL·백업 실패를 각각 흉내 내 실패 종료와 다음 단계 중단을 확인한다. 실제 Pod 기동과 복원은 staging에서 검증한 날과 결과를 `12`에 기록한다.

## 2. API와 데이터 계약을 소스와 일치시키기

대상은 [API](../../backend-api.md), [스키마](../../database.md), [데이터 수집](../../data-ingestion.md)이다. 이후 문서가 여기에서 경로와 필드 정의를 참조한다.

- [x] Express의 경로 20개를 레퍼런스에 옮긴다. 빠진 `GET /api/library-stats`와 집계 범위를 추가하고 `/health`의 `db: "up"` 및 `503` 응답을 바로잡는다. 설명서 목록·상세의 중첩 필드와 수집 이력·사용자 요청·채팅까지 실제 SQL 별칭, 상태 코드, `data` 구조, 기본값과 제한을 대조한다. [라이브러리 통계 코드](../../../backend/src/server.ts#L648)
- [x] 권리 변경 예시의 `importPolicy: "auto"`를 허용 값으로 바꾸고 증빙 조건을 적는다. RAG 요청의 예시 ID를 UUID 형식으로 바꾸고, 실제 요청 시에는 조회한 ID를 사용하도록 설명한다. RAG 검색의 `data.query`·`data.evidence`와 채팅의 `201`·`data.messages`를 반영한다. 공개 가능 여부는 `운영/08`에서 추적한다. [권리 변경 검증](../../../backend/src/server.ts#L851) · [RAG·채팅 응답](../../../backend/src/server.ts#L1493)
- [x] `database.md`의 ERD에 판본과 applicability, 페이지·청크의 FK를 반영한다. 실제로 없는 `promoted` 부분 인덱스 예를 지우고, 권리 상태를 테이블별 제약조건에 맞춘다. `match_manual_chunks()`와 서버의 인라인 검색 SQL을 각각 설명한다. [마이그레이션](../../../db/migrations/009_manual_revisions_and_vector_search.sql)
- [x] `data-ingestion.md`에 JSON/JSONL 매니페스트와 PDF 경로, Poppler 준비, 사용자 제공·제3자 데이터의 권한 조건, 후보 승격의 기본 필터를 적는다. `import:manuall:categories:dry`와 `npm run embed:manual-chunks -- --dry-run` 예시를 사용한다. 임베딩 dry-run에서도 `import_jobs` 기록이 생긴다는 점을 밝히고 검증에는 격리 개발 DB를 지정한다. 파싱 실패와 향후 OCR 분기는 `DATA-03`에 연결한다. [패키지 명령](../../../package.json#L26) · [임베딩 배치](../../../backend/src/importers/embedManualChunks.ts#L243)
- [x] **완료 기준**. 경로 목록이 양쪽에서 20개로 일치하고, 예시 JSON을 파싱할 수 있다. 요청 예시가 실제 Zod 조건을 충족하고 응답 예시는 핸들러가 반환하는 필드와 상태 코드에 맞는다. DB를 사용할 수 있으면 격리 개발 환경에서 대표 조회와 샘플 명령을 확인한다.

## 3. 앱·RAG 현황과 운영 목표를 맞추기

대상은 [개발 문서 목차](../../README.md), [아키텍처](../../architecture.md), [프론트엔드](../../frontend.md), [RAG](../../rag-pipeline.md), [배포](../../deployment.md), [운영 00](../../../운영/00-현재상태와결정사항.md), [운영 02](../../../운영/02-컨테이너기준선.md), [운영 06](../../../운영/06-로컬AI와데이터.md)이다.

- [x] Expo·RN 버전, 실제 디렉터리 구조, 랜딩·4탭·테마·반응형 레이아웃, 기기 선택과 설명서 카드에서 채팅으로 이동하는 흐름을 반영한다. 실DB API 호출과 화면에서 쓰지 않는 정적 카탈로그를 구분하고 공통 UI 예시의 필수 props를 대조한다. [패키지](../../../package.json#L45) · [탭 레이아웃](<../../../app/(tabs)/_layout.tsx>) · [API 클라이언트](../../../src/lib/api.ts)
- [x] 현재 Gemini 모델 기본값을 `env.ts`에서 확인해 적는다. 1024차원, 문서·질문 임베딩 태스크, 키워드 가중치와 RRF, 검색 실패 시 키워드 폴백, 생성 실패 시 원문 폴백, 근거가 비었을 때의 처리 흐름을 설명한다. 저장한 과거 대화의 재사용 여부와 현재 검색 단계의 거리 임계값 유무도 바로잡는다. HNSW 인덱스 정의와 실제 쿼리 실행 계획은 별도 증거를 사용한다. [환경 설정](../../../backend/src/env.ts#L59) · [검색·답변 코드](../../../backend/src/server.ts#L446)
- [x] `운영/06`은 현행 Gemini 경로, 향후 로컬 임베딩, 향후 로컬 생성 순으로 정리한다. 로컬 전용 통과 기준에 임베딩과 답변 생성 양쪽의 외부 호출 여부를 넣고 `OPS-09`, `OPS-10`, `TEST-06`에 연결한다. Gemini 생성에 전송하는 질문과 근거 발췌문을 스토어의 개인정보 항목을 작성할 때 참고하도록 연결한다. [답변 생성 코드](../../../backend/src/server.ts#L555)
- [x] `deployment.md`는 현재 GitHub Actions 산출물, 맥북 Compose 검증, 선택된 그램 운영 절차 순으로 안내한다. AWS·EAS는 조건부 선택지로 표시한다. release 웹 API URL과 CI의 placeholder, `GEMINI_*`, `CORS_ORIGINS`, 신뢰 경로를 검증한 뒤 결정하는 `TRUST_PROXY`를 각 환경에 맞게 설명한다. `운영/00`의 예전 작업 트리 상태는 작성 당시 기록에서 제외하고 현재 사실만 남긴다. [CI](../../../.github/workflows/ci.yml) · [릴리스 산출물](../../../.github/workflows/release-artifacts.yml)
- [x] **완료 기준**. 모델·버전·라우트·메서드·실행 명령을 코드와 대조한다. 아키텍처 그림과 본문에서 키 없음, 검색 장애, 생성 장애, 검색 근거 없음의 네 경로를 각각 따라갈 수 있다.

## 4. VM에서 외부 공개·스토어까지 순서 정리

대상은 [운영 안내](../../../운영/README.md), [운영 01](../../../운영/01-윈도우와가상머신.md), [운영 05](../../../운영/05-네트워크와HTTPS.md), [운영 07](../../../운영/07-자체Git과CI-CD.md), [운영 08](../../../운영/08-보안모니터링백업.md), [Android 출시](../../../운영/09-Android출시.md), [iOS 출시](../../../운영/10-iOS출시.md), [운영 11](../../../운영/11-출시리허설과장애대응.md)이다.

- [x] 읽는 순서와 실행 조건을 연결한다. 개발 DB·Compose 기준선 → 그램 저장 공간·VM → K3s staging → DB 마이그레이션·API → 접근 제어·복원 확인 → 서비스 공개 → 실기기·스토어 순으로 따라갈 수 있게 한다. 맥북에서 VM으로 SSH 연결하는 검증과 Windows 콘솔 복구를 구분한다.
- [x] `05`에서 LAN 검증, ACME 발급 준비, 실제 외부 서비스 공개를 구분한다. HTTP-01을 선택할 때는 검증 경로와 API 공개 범위를 분리하고, DNS-01이 필요할 수 있는 조건을 적는다. `/` Prefix 예시에 관리 경로 차단과 세션 권한 검증의 선행 조건을 연결한다. 공개 웹 호스트의 지원·개인정보 페이지도 실제 제공 경로가 필요하다고 표시한다. [인증서 발급 문서](https://cert-manager.io/docs/configuration/acme/http01/) · [API별 공개 정책](../../../운영/08-보안모니터링백업.md#1-api별-공개-정책)
- [x] `07`은 단일 VM에서 이미지 파일을 전달하는 초기 단계와, 자원 실측 후 자체 Registry·CI를 붙이는 단계를 구분한다. 별도 tooling VM은 자원 증설 또는 실측 후의 선택지로 둔다. `11`의 롤백은 이전 이미지와 현재 스키마 호환을 먼저 확인하고, 전체 복구는 Registry가 없어도 사용할 수 있는 오프라인 사본에서 시작하도록 연결한다.
- [x] `09`는 일반 Android 신규 앱·업데이트의 API 36 기준과 해당 개인 계정의 비공개 테스트 등록 유지 요건을 공식 링크와 확인일로 안내한다. `10`은 Xcode·SDK 요구와 앱 배포 대상 OS의 차이를 적고 Apple 링크를 현재 주소로 바꾼다. 두 문서에 생성된 네이티브 프로젝트에서 실제 타깃을 확인하는 지점과 서명·API 주소·테스트 설치본 검증을 명시한다. [Play 대상 API](https://support.google.com/googleplay/android-developer/answer/11926878?hl=ko) · [Play 테스트 요구](https://support.google.com/googleplay/android-developer/answer/14151465?hl=ko) · [Apple 제출 요건](https://developer.apple.com/support/upcoming-requirements/)
- [x] **완료 기준**. Windows·맥북·Ubuntu 중 실행 위치와 staging·prod 대상이 각 명령에 붙는다. 도움말의 제출 조건과 실제 생성 빌드의 값을 따로 기록한다. 공개 체크리스트가 `OPS-12`, `TEST-03`의 증적과 연결된다.

## 5. 상태·수량·결정 기록을 연결하고 최종 확인

대상은 [TODO](../../agent/todo.md), [매뉴얼 인벤토리](../../data/manual-inventory.md), [오케스트레이션 요구사항](../../orchestration/requirements.md), [운영 점검표](../../../운영/12-작업기록과점검표.md)와 양쪽 목차다.

- [x] `manual-inventory.md`에 개발 DB의 조회 기준일을 표시한다. 등록 185개에는 샘플과 적재 대기 항목도 포함된다. 검색 준비 184개와 임베딩 청크 10,253개를 각각 정의한다. 전체 48개 관리 대상 제품군과 API의 매뉴얼 보유 카테고리 집계도 구분한다. 상세 목록 47개와 Apple 매니페스트 142개에는 공통 항목이 4개 있다. 표시 수치는 새 DB 조회 결과가 생기면 갱신한다. [인벤토리 집계](../../data/manual-inventory.md#전체-현황) · [적재 기록](../../agent/agent-log.md#2026-11-23-004204-kst)
- [x] `TODO`와 `운영/12`에 기존 Compose·빌드 증적과 여전히 필요한 컨테이너 재생성·LAN 실기기·빈 DB 검증을 함께 표시한다. 맥북 환경은 확인일과 확인한 값만 기록한다. 계정, 실제 배포 주소, 그램의 현재 자원, 서명과 출시 상태는 증적을 받는 시점에 갱신한다. `DATA-02`와 `OPS-02`가 공유할 결과와 별도로 통과할 조건을 연결한다.
- [x] `docs/README.md`에 운영, TODO, 인벤토리, 오케스트레이션을 연결한다. `orchestration/requirements.md`의 수시로 바뀌는 스택 현황은 아키텍처 문서를 가리키도록 정리한다. [에이전트 로그](../../agent/agent-log.md), [용어집](../../orchestration/glossary.md), [ADR 0001](../../orchestration/adr/0001-development-orchestrator-scope.md), [ADR 0002](../../orchestration/adr/0002-codex-first-entry-and-data-boundary.md), [ADR 0003](../../orchestration/adr/0003-approval-record-and-repair-boundary.md)은 원문과 승인 시점을 근거로 인용한다.
- [x] **완료 기준**. `git diff --check`, 상대 링크와 앵커, Mermaid·코드 블록, 예시 JSON·YAML, TODO ID와 표 형식을 점검한다. 코드 기준, 기록으로 확인한 실행 결과, 실제 장비에서 검증할 항목을 독자가 구분할 수 있는지 최종 검토한다.

## 수정 결과

2026-12-05 KST에 문서 편집과 정적 검증을 완료했다.

- API 경로 20개를 서버와 대조하고 요청 본문 예제 7개를 실제 Zod 스키마로 검사했다.
- Bash 52개, JSON 14개, YAML 4개, 내부 링크와 앵커 191개를 점검했다. Mermaid 블록 4개는 구조를 확인했다.
- 가짜 명령으로 SQL 적용, 백업 생성, archive 검사, K3s 다운로드와 rollout 실패를 재현했다. 각 예제가 원래 실패 종료 코드를 돌려주고 후속 작업을 중단하는지 확인했다.
- `npm run check`, `npm run build`, `docker compose config --quiet`, `git diff --check`를 통과했다.
- 실제 DB 초기화·K3s 기동·백업 복원·실기기 검증은 [TODO](../../agent/todo.md)와 [운영 점검표](../../../운영/12-작업기록과점검표.md)에 남겼다.
