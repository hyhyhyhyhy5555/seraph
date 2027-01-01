# 세라프 개발 문서

세라프는 전자기기 설명서를 수집하고, 사용자의 질문에 답할 때 관련 설명서와 페이지를 함께 보여줍니다.

## 1. 주요 기능

- **설명서 검색** — 카테고리 탐색, 제조사 필터, 키워드 검색을 제공합니다.
- **AI 채팅** — 제품을 모르더라도 분류를 선택해 질문할 수 있습니다. 첫 질문과 후속 질문은 선택한 분류와 하위 분류에서 검색합니다. 제품이나 판본을 지정하면 해당 설명서에서 찾은 근거와 페이지, PDF 또는 출처 링크를 표시합니다.
- **메뉴와 설정** — 메뉴에서 설명서와 임베딩 현황을 확인하고, 설정에서 화면 모드를 바꾸거나 서비스 소개를 다시 열 수 있습니다.
- **수집·색인** — 외부 소스의 카테고리와 설명서 후보를 수집합니다. 권한을 확인한 자료는 PDF 텍스트 추출, 문서 구조에 따른 청킹, 임베딩을 거칩니다.

## 2. 기술 스택

| 구분 | 기술 |
| --- | --- |
| 프론트엔드 | Expo SDK 58, React Native 0.88, Expo Router, TypeScript |
| 백엔드 | Express 5, TypeScript 6, Node.js 22.13.1(`.nvmrc`) |
| 데이터베이스 | PostgreSQL 17, pgvector, pg_trgm |
| AI | Gemini 및 선택적 Ollama 임베딩·답변 생성. 모델 설정과 폴백은 [RAG 문서](./rag-pipeline.md)에서 확인합니다. |
| 개발·CI | Docker Compose, GitHub Actions |

## 3. 프로젝트 구조

```text
app/
├── _layout.tsx           # 폰트, 테마, 루트 Stack
├── landing.tsx           # 서비스 소개
└── (tabs)/               # 검색, AI 채팅, 메뉴, 설정
src/
├── components/ui/       # 공통 UI
├── features/            # 검색, 채팅, 메뉴
├── lib/                 # API 클라이언트와 소개 화면 표시 기록
├── theme/               # 테마와 반응형 디자인 토큰
└── data/                # 정적 카탈로그
backend/src/
├── server.ts            # API 경로와 RAG 검색·답변
├── db.ts                # DB 연결
├── env.ts               # 환경 설정
├── embeddings.ts        # Gemini 임베딩
├── gemini.ts            # Gemini 답변 생성
└── importers/           # 수집·색인 명령
db/migrations/           # SQL 초기화 파일 001~011
.github/workflows/       # CI, 릴리스 산출물
docker-compose.yml       # 로컬 API·DB
```

## 4. 문서 목록

- [시스템 아키텍처](./architecture.md), [프론트엔드 구조](./frontend.md), [백엔드 API](./backend-api.md)
- [DB 스키마](./database.md), [RAG 파이프라인](./rag-pipeline.md), [데이터 수집](./data-ingestion.md), [매뉴얼 인벤토리](./data/manual-inventory.md)
- [개발·배포 환경](./deployment.md), [자체 운영 안내](../운영/README.md), [운영 점검표](../운영/12-작업기록과점검표.md)
- [TODO](./agent/todo.md), [작업 로그](./agent/agent-log.md), [개발 오케스트레이션 요구사항](./orchestration/requirements.md)

## 5. 빠른 시작

저장소 루트에서 Node.js 버전을 `.nvmrc`에 맞추고, [환경 설정 예시](../.env.example)를 참고해 로컬 `.env`를 준비합니다. `GEMINI_API_KEY` 없이도 키워드 검색을 확인할 수 있습니다. 모바일 실기기에서 API에 연결하려면 [LAN 검증 절차](../운영/02-컨테이너기준선.md)를 참고합니다.

```bash
npm ci
npm run db:start
```

DB가 준비되면 별도 터미널에서 API와 앱을 각각 실행합니다.

```bash
npm run backend:dev
```

```bash
npm run start
```
