# 프론트엔드 구조

Expo SDK 58과 React Native 0.88을 사용합니다. 모바일과 웹의 화면 경로는 Expo Router에서 관리합니다.

## 1. 앱 라우팅 구조

- `app/_layout.tsx`는 Pretendard를 불러와 `ThemeProvider`와 헤더가 숨겨진 Stack을 렌더링합니다. 화면 모드에 따라 상태 표시줄 색을 바꿉니다.
- 기본 홈 경로(`/`)에서 앱의 첫 실행 또는 웹의 첫 방문·30일 이상 비활성 상태를 확인해 `app/landing.tsx`로 이동합니다. 설명서 상세·채팅처럼 화면을 지정한 링크는 처음 열 때도 해당 화면으로 이동합니다. [Expo Router 경로 API](https://docs.expo.dev/versions/v58.0.0/sdk/router/#usepathname)
- `app/(tabs)/_layout.tsx`는 홈(`index`), AI 채팅(`chat`), 메뉴(`menu`), 설정(`settings`)을 관리합니다. 홈에서는 오른쪽 위 메뉴 버튼을 사용합니다. 다른 탭은 웹 너비가 1024 이상이고 가용 높이가 300 이상이면 접을 수 있는 왼쪽 메뉴를, 그 외에는 하단 탭을 표시합니다.
- 검색 결과와 전체 분류 탐색은 `app/search.tsx`에서 처리합니다. `/search?product=세탁기`로 제품을 고르거나 `/search?q=FX4VC`로 모델을 바로 검색할 수 있습니다.

## 2. 테마와 반응형 레이아웃

- `src/theme/palette.json`에서 라이트 배경은 `#FFFFFF`, 다크 배경은 `#191816`으로 정의합니다. 두 모드 모두 노란색(`#FFE34C`) 위에는 짙은 글자색(`#191713`)을 사용합니다. AI 기능은 라이트 모드에서 `#8945CF`, 다크 모드에서 `#CCABFF`로 강조합니다.
- `ThemeProvider.tsx`는 시스템·라이트·다크 설정을 기기 저장소에 보관합니다.
- `tokens.ts`는 간격, 모서리, 타이포그래피, 터치 영역(44), 콘텐츠 최대 너비(1080)를 정의합니다.
- `responsive.ts`는 compact(480 미만), foldable(480~719), tablet(720~1023), desktop(1024 이상) 구간별로 여백과 글자 크기 배율을 정합니다.
- `app.json`에서 화면 방향 고정을 풀고 iPad를 지원합니다. 이 설정은 새 네이티브 빌드부터 적용됩니다. [Expo 화면 방향 설정](https://docs.expo.dev/versions/latest/config/app/#orientation)과 [iPad 설정](https://docs.expo.dev/versions/latest/config/app/#supportstablet)을 참고하세요.
- 홈과 첫 방문 안내는 안전 영역을 제외한 너비가 900을 넘거나, 너비가 568 이상이면서 높이 이상일 때 좌우로 나눕니다. 나머지는 위아래로 배치합니다. 그리드의 그림 크기는 세 줄에 남는 높이에 맞춰 조절하고 공간이 더 부족하면 스크롤할 수 있습니다.
- 메뉴와 채팅의 제품 선택 목록은 너비 640부터, 검색 결과는 여러 건일 때 720부터 두 열로 표시합니다. 채팅의 실제 높이가 420 미만이면 제목과 제품 선택도 대화와 함께 스크롤하고 질문 입력란은 유지합니다.

[HTML 시안 모음](../ui_html/index.html)에서 10개 방향을 비교할 수 있습니다. 앱에 적용한 디자인은 [03 구름 안내소](../ui_html/03.html)입니다.

## 3. 공통 UI 컴포넌트 (UI Components)
`src/components/ui/`에 위치한 앱 전역에서 재사용되는 컴포넌트입니다.

### 3.1. Text
- **역할**: 앱 전역 타이포그래피 적용
- **Props**: `variant` ('display' | 'title' | 'heading' | 'body' | 'bodyStrong' | 'label' | 'caption')
- **사용 예시**:
  ```tsx
  <Text variant="title">화면 제목</Text>
  <Text variant="body">일반 텍스트 본문입니다.</Text>
  ```

### 3.2. Button
- **역할**: 공통 동작 버튼
- **Props**: 필수 `label`, 선택 `variant` ('primary' | 'secondary' | 'ghost' | 'link'), `size` ('sm' | 'md' | 'lg'), `loading` (boolean)
- **사용 예시**:
  ```tsx
  <Button label="제출하기" variant="primary" size="lg" onPress={onSubmit} loading={isLoading} />
  ```

### 3.3. IconButton
- **역할**: 아이콘 터치 전용 버튼 (접근성 라벨 필수)
- **Props**: `icon`, `variant` ('plain' | 'soft' | 'primary'), `accessibilityLabel`
- **사용 예시**:
  ```tsx
  <IconButton icon="close" variant="plain" accessibilityLabel="닫기" onPress={onClose} />
  ```

### 3.4. Card
- **역할**: 컨테이너 목적의 카드 뷰
- **Props**: `variant` ('outlined' | 'elevated' | 'tinted')
- **사용 예시**:
  ```tsx
  <Card variant="elevated">
    <Text>카드 내용</Text>
  </Card>
  ```

### 3.5. Chip
- **역할**: 필터 또는 브레드크럼(경로)용 칩
- **Props**: `label`, `active` (boolean)
- **사용 예시**:
  ```tsx
  <Chip label="삼성전자" active={true} onPress={onSelect} />
  ```

### 3.6. Badge
- **역할**: 상태 태그 및 뱃지
- **Props**: `label`, `tone` ('accent' | 'neutral' | 'success' | 'warning')
- **사용 예시**:
  ```tsx
  <Badge label="업데이트 완료" tone="success" />
  ```

### 3.7. TextField
- **역할**: 텍스트 입력 폼
- **Props**: focus/error/disabled 상태 지원, `multiline`, `endAdornment`
- **사용 예시**:
  ```tsx
  <TextField placeholder="질문을 입력하세요" multiline />
  ```

### 3.8. Screen
- **역할**: `SafeAreaView` 기반 화면 컨테이너. 콘텐츠 최대 너비는 1080입니다.
- `scroll`을 지정하면 스크롤할 수 있습니다. 탭 화면에서는 `hasBottomTab`으로 탭과 화면의 하단 안전 여백이 겹치지 않게 합니다.
- **사용 예시**:
  ```tsx
  <Screen scroll>
    <Text>화면 내용</Text>
  </Screen>
  ```

### 3.9. ScreenHeader
- **역할**: 화면 상단 헤더
- 필수 속성은 `title`, `description`이며 오른쪽 위에 표시할 `action`을 추가할 수 있습니다.
- **사용 예시**:
  ```tsx
  <ScreenHeader title="설정" description="화면 모드를 설정합니다." />
  ```

### 3.10. SectionHeader
- **역할**: 섹션 구분용 헤더
- **Props**: `title`, `count` (Badge로 표시됨), `action`
- **사용 예시**:
  ```tsx
  <SectionHeader title="검색 결과" count={12} />
  ```

### 3.11. EmptyState
- **역할**: 데이터가 없을 때 제목과 안내를 표시하는 공통 뷰
- **Props**: `icon`, `title`, `description`
- **사용 예시**:
  ```tsx
  <EmptyState icon="search-outline" title="결과 없음" description="다른 검색어를 입력해보세요." />
  ```

### 3.12. Icon
- **역할**: `Ionicons` 래퍼 (디자인 토큰 컬러/크기 매핑)
- **Props**: `name`, `size`, `color`
- **사용 예시**:
  ```tsx
  <Icon name="home" size={24} color="primary" />
  ```

---

## 4. 화면별 동작

| 화면 | 동작 |
| --- | --- |
| 홈 | 검색창에서 추천 결과를 고르거나 그림이 있는 제품 바로가기 9개를 이용합니다. 좌우 배치에서 높이가 362 미만이면 AI 질문 버튼이 검색창 아래로 이동합니다. |
| 검색 결과 | 검색어와 선택한 제품 분류·제조사를 함께 적용합니다. 모델명을 먼저 입력해도 **제품 분류**에서 결과를 좁힐 수 있으며, 검색어만 지우면 분류와 제조사가 남습니다. 제조사별 전체 설명서 수는 검색어 없이 제품군을 탐색할 때 표시합니다. 조건이 바뀌면 첫 페이지부터 조회하고, 상세 화면이나 설명서 요청에서 돌아올 때는 조건과 조회한 결과를 유지합니다. 카드는 질문 가능한 설명서의 **AI 질문** 버튼과 준비 중·이용 불가 상태를 표시합니다. |
| 설명서 상세 | `/manual?id=<설명서 UUID>`로 엽니다. 공용 설명서에 대표 모델이 등록되면 **적용 모델 선택**에서 모델을 고를 수 있습니다. 선택한 모델에 적용되는 판본을 보여 주고, **이 설명서로 AI 질문**과 **이 판본으로 AI 질문**이 같은 모델을 채팅에 전달합니다. **전체 모델**을 고르면 전체 판본을 다시 보여 줍니다. |
| AI 채팅 | `DeviceIntake`에서 분류를 살펴보거나 모델명·제조사로 검색할 수 있습니다. 분류의 질문 가능 설명서 수를 하위 분류까지 합산해 표시하고 버튼의 접근성 이름에도 넣습니다. 질문 가능한 분류, 등록 설명서가 있는 나머지 분류, 등록 설명서가 없는 말단 분류 순으로 표시합니다. **전체 보기**에서 등록 설명서가 없는 말단 분류도 선택해 설명서를 요청할 수 있습니다. **잘 모르겠어요**로 제품 분류만 풀고 현재 검색어를 유지할 수 있습니다. 질문 가능한 제품을 여섯 개씩 표시하며, 분류나 검색어가 바뀌면 첫 페이지부터 조회합니다. 제품을 건너뛰고 바로 질문할 수 있습니다. 제품이나 판본을 지정하면 상세 API에서 질문 가능 상태를 확인합니다. 검색된 모델 별칭을 선택하면 그 모델이 적용되는 판본 안에서 답을 찾습니다. **최근 질문한 설명서**로 이전에 인용한 판본을 다시 선택할 수 있습니다. |
| 설명서 요청 내역 | 접수한 기기 또는 브라우저에서 요청을 골라 현재 상태를 불러옵니다. 접수 중에는 제조사와 모델 정보를 추가하거나 수정해 저장할 수 있으며, 등록된 판본을 이용할 수 있으면 **AI에게 질문하기**로 해당 모델의 채팅을 엽니다. |
| 메뉴 | 제품별 설명서, AI 질문, 설명서 요청과 요청 내역, 설정으로 이동합니다. `AppSummaryCard`에서 API로 조회한 설명서 현황을 확인할 수 있습니다. |
| 설정 | 기기 설정에 맞추거나 라이트·다크 모드를 지정하고, 서비스 소개를 다시 열 수 있습니다. |

검색 결과에서 **설명서 더 보기**는 현재 조건으로 20건씩 이어서 조회합니다. 추가 조회가 실패하면 표시된 결과를 유지합니다. 검색 결과 중 찾는 제품이 없으면 현재 검색어를 채운 설명서 요청 화면을 열 수 있습니다.

### 등록 설명서가 없는 분류의 요청 흐름

AI 채팅의 **전체 보기**에서 등록 설명서가 없는 냉장고 같은 말단 분류를 선택하면 빈 제품 결과와 **설명서 요청하기**가 표시됩니다. 검색어가 없으면 분류명이 제품명에 자동 입력됩니다.

2026-12-21 격리 운영 설정 API에서 냉장고의 등록 수와 질문 가능 수가 모두 0개임을 확인하고 [Android 320dp](../.local/empty-category-android.ElrYcsff/result.json)와 [iPhone SE 3세대 375pt](../.local/ios-release/empty-category-ax.2EbqSQWL/result.json)에서 실제 버튼·빈 결과·제품명 자동 입력을 검증했습니다. 두 기기의 접근성 이름은 `냉장고, 질문 가능 0개`였고 요청은 접수하지 않았습니다. 실제 VoiceOver 음성 출력은 검증 대기 상태입니다. 웹 정적 내보내기는 성공했으며, Chrome 프로필 선택에서는 **내 Chrome**만 연결돼 기존 현일 프로필의 웹 화면은 검증하지 못했습니다.

---

## 5. API와 정적 카탈로그

`src/lib/api.ts`는 `EXPO_PUBLIC_API_URL`을 사용합니다. 값이 없으면 `http://localhost:4000`에 요청합니다.

| 함수 | 경로 |
| --- | --- |
| `getCategories()` | `GET /api/categories` |
| `searchDbManuals()` | `GET /api/manuals` |
| `getManualOverview()` | `GET /api/manuals/:id/overview` |
| `getLibraryStats()` | `GET /api/library-stats` |
| `askManualQuestion()` | `POST /api/chat/ask` |
| `reportChatAnswer()` | `POST /api/chat/answer-reports` |
| `submitManualRequest()` | `POST /api/manual-requests` |
| `getManualRequestStatus()` | `GET /api/manual-requests/:id` |
| `updateManualRequestDetails()` | `PATCH /api/manual-requests/:id` |

검색과 메뉴의 데이터는 백엔드에서 가져옵니다. `src/data/manualCatalog.ts`의 정적 데이터와 검색 유틸리티는 별도로 남아 있습니다. 요청·응답 형식은 [백엔드 API](./backend-api.md)를 참고합니다.

웹에서는 `/chat?manualId=<설명서 UUID>&revisionId=<판본 UUID>`, 설치된 앱에서는 `seraph://chat?manualId=<설명서 UUID>&revisionId=<판본 UUID>`로 채팅을 엽니다. `revisionId`를 생략하면 해당 설명서를 대상으로 질문합니다. 등록 별칭으로 제품을 선택하면 검색 결과나 홈 추천에서 `modelAlias`를 상세 화면까지 전달합니다. 상세 화면은 확인된 모델명과 적용 판본을 표시하고, 해당 모델 또는 판본을 골라 채팅할 때도 같은 별칭을 전달합니다.

질문 가능한 판본이 두 개 이상인 설명서는 첫 질문 전 **판본 선택**에서 버전, 운영체제, 언어, 쪽수를 보고 고를 수 있습니다. 판본을 바꾸거나 **전체 판본**으로 돌아갈 때 작성 중인 질문은 남습니다. **새 대화**를 시작하면 직접 고른 판본으로 새 세션을 엽니다. 특정 판본의 상세 링크로 들어온 채팅은 그 판본으로 연결됩니다.

채팅은 세션 ID와 소유 토큰을 현재 화면의 대화 메모리에 보관합니다. 판본 선택과 후속 질문은 토큰을 `Authorization` 헤더로 전달합니다. 사용자가 새 대화를 시작하거나 설명서 링크를 바꾸면 세션을 초기화합니다. 세션을 이어갈 수 없으면 **새 대화**를 안내합니다.

서버에서 저장 ID를 받은 AI 답변에는 **답변 신고**가 표시됩니다. 사유 선택, 선택적 추가 설명(500자 이내), 제출 또는 취소를 제공하며 접수 후 해당 답변에 접수 표시가 남습니다. 연결 오류 또는 요청 한도 초과 후에는 입력을 유지해 재시도할 수 있습니다. 신고에는 현재 소유 토큰과 답변 ID를 사용하며 대화를 초기화하면 진행 중인 요청을 취소합니다.

한 설명서의 한 판본을 인용한 답변이 성공하면 `src/lib/recentManuals.ts`가 해당 설명서·판본 ID, 확인된 모델 별칭(선택된 경우), 표시 이름을 현재 기기에 최대 5개까지 저장합니다. 선택한 설명서에 질문 가능 판본이 여러 개 있으면 표시 이름에 언어와 쪽수 등 판본 선택 정보를 포함합니다. API 주소별로 분리하고 같은 범위를 다시 질문하면 가장 위로 이동합니다. 새로고침하거나 앱을 다시 실행해도 목록이 남습니다. 새 질문 시작 화면에서 **최근 질문한 설명서**를 고르면 기존 상세 API로 권리와 판본을 다시 확인한 뒤 새 대화를 엽니다. **기록 지우기**는 기기의 최근 설명서 목록을 지웁니다. 이 로컬 목록에는 질문·답변 본문과 세션 ID·토큰을 저장하지 않습니다.

제품이나 판본을 먼저 선택하지 않고 질문해 한 판본의 근거를 얻으면 답변 바로 아래의 **이 설명서로 계속 질문**을 사용할 수 있습니다. 최신 답변의 판본 ID와 서버가 확인한 `resolvedModelAlias`를 상세 API에서 다시 확인한 뒤 현재 대화의 질문 범위로 고정합니다. 대화와 작성 중인 질문, 세션 인증은 그대로 이어갑니다. 판본을 확인할 수 없으면 새 질문을 입력하거나 판본 확인을 재시도할 수 있습니다. 명시한 등록 세부 모델로 전환하면 질문 대상 이름과 최근 설명서 목록도 갱신합니다.

답변의 **참고한 설명서**에는 한 판본의 근거를 카드 하나에 모읍니다. 카드에는 설명서 이름, 모델, 판본과 이용 조건을 표시합니다. 각 근거에서 쪽 또는 섹션을 확인하고 발췌를 펼치거나 원문을 열 수 있습니다. 여러 근거가 있을 때 스크린 리더는 각 버튼에 설명서, 판본과 위치를 함께 읽습니다.

채팅에서 요청 한도에 도달하면 대기 안내와 **다시 시도** 버튼을 표시합니다. 다시 시도할 때 기존 대화, 질문과 선택한 판본을 유지합니다. 검색 또는 채팅의 제품 탐색에서 **설명서 요청하기**를 열면 명시된 제품 검색어를 제품명으로 채웁니다. 채팅 답변의 제시된 후보 중 찾는 제품이 없을 때도 빈 요청 양식으로 연결합니다. 접수 화면은 제조사·모델명을 선택 입력으로 받고 한도 초과나 연결 오류 후에도 입력을 유지합니다. 접수 내역에서 정보 보완에 실패하면 입력을 유지해 재시도할 수 있고, 운영자가 요청 상태를 변경한 경우 최신 상태를 다시 확인합니다. 검색에서 연 요청을 취소하거나 접수 후 돌아오면 기존 검색어와 선택한 제품 분류가 남습니다.
