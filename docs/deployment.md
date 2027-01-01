# 개발·배포 환경

## 1. GitHub Actions에서 만드는 산출물

| 워크플로 | 실행 조건 | 산출물 |
| --- | --- | --- |
| [CI](../.github/workflows/ci.yml) | PR, `main` 푸시, 수동 실행 | 의존성 감사, 타입 검사, 앱·백엔드 자동 테스트, 웹·백엔드·Docker 빌드. 웹과 백엔드 파일은 7일간 보관합니다. |
| [Release artifacts](../.github/workflows/release-artifacts.yml) | `v*` 태그 푸시, 수동 실행 | 웹 정적 파일, 백엔드 빌드·마이그레이션·패키지 파일, `docker load`용 이미지 압축 파일을 30일간 보관합니다. |

두 워크플로는 `.nvmrc`의 Node.js 22.13.1과 `npm ci`를 사용합니다. 타입 검사 후 `npm test`로 앱과 서버를 검사하며, 테스트에 실패하면 빌드 단계로 넘어가지 않습니다. CI의 웹 빌드에는 `https://api.example.invalid`가 들어갑니다. 릴리스는 저장소 변수 `EXPO_PUBLIC_API_URL`을 검사하고 값이 없거나 형식이 잘못되면 빌드를 중단합니다.

릴리스 주소는 공개 HTTPS 호스트와 선택적 포트로 지정합니다. IP 주소, 로컬·예시 도메인, 인증 정보, 경로, 쿼리, 해시와 끝 슬래시는 제외합니다. 맥북에서 배포용 빌드를 만들 때도 환경 변수를 설정하고 `npm run check:release-api`를 실행합니다. 주소 형식을 확인한 뒤 [외부망 접속과 HTTPS](../운영/05-네트워크와HTTPS.md#7-공개-검증)를 검증합니다.

- `seraph-web-*`는 `dist/web`을 담습니다.
- `seraph-backend-*`는 `dist/backend`, `db/migrations`, `package.json`, `package-lock.json`을 담습니다.
- 릴리스의 `seraph-backend-container-*`는 `dist/container/seraph-backend.tar.gz`를 담습니다.

## 2. 맥북의 Compose 검증

저장소 루트에서 로컬 API와 PostgreSQL을 준비합니다. 개발 자격증명과 포트 바인딩은 [컨테이너 기준선](../운영/02-컨테이너기준선.md)에서 먼저 확인합니다.

```bash
docker compose config --quiet
docker compose up --build
```

기본 API 주소는 `http://localhost:4000`입니다. `/live`는 API 생존 상태, `/health`는 DB 연결과 필요한 스키마를 확인합니다. 오래된 DB 볼륨을 사용할 때는 새 API를 기동하기 전에 적용 기록을 확인하고, 필요하면 기존 DB 이력을 등록한 뒤 보류된 SQL을 적용합니다. [기존 DB 이력 등록](../운영/04-DB와API배포.md#기존-db-이력-등록)

## 3. 그램 자체 운영

새 API를 기동하기 전에 같은 이미지의 마이그레이션 Job을 실행합니다. Job은 `MIGRATION_DATABASE_URL`로 지정한 DB에 접속하며, 새 DB와 이력 미등록 DB의 시작 절차는 운영 문서에 나와 있습니다. [마이그레이션 Job](../운영/04-DB와API배포.md#k3s-마이그레이션-job)

맥북에서 개발·검사와 서버 이미지·앱 빌드를 합니다. 그램의 Ubuntu VM에서는 K3s에 서버 이미지를 가져와 API·DB를 운영합니다. 양쪽 장비의 역할, 그램의 자원, 네트워크·보안·복구 조건은 [운영 안내](../운영/README.md)와 [작업 기록표](../운영/12-작업기록과점검표.md)에서 확인합니다. 스토어 배포는 [Android](../운영/09-Android출시.md)와 [iOS](../운영/10-iOS출시.md)의 자체 빌드 절차를 따릅니다.

## 4. 백엔드와 앱 설정

| 이름 | 값과 적용 범위 |
| --- | --- |
| `NODE_ENV` | 운영에서는 `production` |
| `PORT` | 기본값 `4000` |
| `DATABASE_URL` | 프로덕션에서 DB 연결 문자열 또는 `PGHOST`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`가 필요합니다. `PGPORT` 기본값은 `5432`입니다. |
| `CORS_ORIGINS` | 프로덕션에서 허용할 웹 origin을 쉼표로 구분해 한 개 이상 지정합니다. |
| `TRUST_PROXY` | 기본값 `false`. 최종 신뢰 프록시와 클라이언트 접근 경로를 확인한 뒤 설정합니다. |
| `API_AI_REQUESTS_PER_MINUTE` | API 프로세스당 검색·채팅 `POST` 합계입니다. 기본값은 `60`이며 양의 정수로 지정합니다. |
| `API_SUBMISSIONS_PER_MINUTE` | API 프로세스당 문의·설명서 요청·AI 답변 신고 `POST` 합계입니다. 기본값은 `20`이며 양의 정수로 지정합니다. |
| `GEMINI_API_KEY` | Gemini 임베딩과 답변 생성을 쓰는 백엔드 또는 작업에서 지정합니다. |
| `GEMINI_EMBEDDING_MODEL`, `GEMINI_EMBEDDING_DIMENSIONS` | 기본값 `gemini-embedding-001`, `1024`. 호환되는 스키마와 함께 변경합니다. |
| `GEMINI_GENERATION_MODEL`, `GEMINI_REQUEST_TIMEOUT_MS`, `GEMINI_MAX_OUTPUT_TOKENS` | 생성 기본값 `gemini-3.8-flash`, `30000`ms, `1200`토큰 |
| `EXPO_PUBLIC_API_URL` | 앱·웹 빌드가 참조하는 공개 API 주소. 로컬 기본값 `http://localhost:4000`. |

운영 비밀번호·연결 문자열·Gemini 키는 배포 환경에서 비밀값으로 주입합니다. `EXPO_PUBLIC_API_URL`에는 주소만 넣습니다. [환경 설정 예시](../.env.example)

## 5. 별도로 선택할 수 있는 배포 경로

- **AWS** — 이전 배포 검토 경로입니다. 선택하면 ECR와 GitHub OIDC, RDS·pgvector, 컨테이너 서비스, HTTPS 및 비밀값 주입을 별도로 구성합니다.
- **Expo EAS** — [`eas.json`](../eas.json)에 내부 테스트용 `preview`와 스토어용 `production` 프로필이 있습니다. EAS를 선택하면 프로젝트 ID, 앱 ID, 스토어 계정과 서명을 확인하고 CI 연결을 별도로 구성합니다.
