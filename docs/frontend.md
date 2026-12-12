# 프론트엔드 구조

Expo SDK 58과 React Native 0.88을 사용합니다. 모바일과 웹의 화면 경로는 Expo Router에서 관리합니다.

## 1. 앱 라우팅 구조

- `app/_layout.tsx`는 Pretendard를 불러와 `ThemeProvider`와 헤더가 숨겨진 Stack을 렌더링합니다. 화면 모드에 따라 상태 표시줄 색을 바꿉니다.
- 기본 홈 경로(`/`)에서 앱의 첫 실행 또는 웹의 첫 방문·30일 이상 비활성 상태를 확인해 `app/landing.tsx`로 이동합니다. 설명서 상세·채팅처럼 화면을 지정한 링크는 처음 열 때도 해당 화면으로 이동합니다. [Expo Router 경로 API](https://docs.expo.dev/versions/v58.0.0/sdk/router/#usepathname)
- `app/(tabs)/_layout.tsx`는 검색(`index`), AI 채팅(`chat`), 메뉴(`menu`), 설정(`settings`)의 탭 네 개를 관리합니다. 너비 1024 이상인 웹에서는 접을 수 있는 왼쪽 메뉴를, 그 외에는 하단 탭을 사용합니다.

## 2. 테마와 반응형 레이아웃

- `colors.ts`의 기본 팔레트는 라이트 모드에서 배경 `#FFFFFF`, 주요 강조색 `#222222`를, 다크 모드에서 배경 `#0F0F0F`, 주요 강조색 `#FFFFFF`를 사용합니다. iOS는 동적 색상, Android는 지원하는 항목의 플랫폼 색상, 웹은 CSS 변수를 사용합니다.
- `ThemeProvider.tsx`는 시스템·라이트·다크 설정을 기기 저장소에 보관합니다.
- `tokens.ts`는 간격, 모서리, 타이포그래피, 터치 영역(44), 콘텐츠 최대 너비(1080)를 정의합니다.
- `responsive.ts`는 compact(480 미만), foldable(480~719), tablet(720~1023), desktop(1024 이상) 구간별로 여백과 글자 크기 배율을 정합니다.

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
- **Props**: 필수 `children`, 선택 `scroll` (boolean)
- **사용 예시**:
  ```tsx
  <Screen scroll>
    <Text>화면 내용</Text>
  </Screen>
  ```

### 3.9. ScreenHeader
- **역할**: 화면 상단 헤더
- **Props**: 필수 `eyebrow`, `title`, `description`, `icon`, 선택 `action`
- **사용 예시**:
  ```tsx
  <ScreenHeader eyebrow="PREFERENCES" title="설정" description="화면 모드를 설정합니다." icon="settings-outline" />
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
| 검색 | 카테고리 트리와 라이브러리 통계를 조회합니다. 분류를 탐색할 때는 설명서 목록에서 제조사 필터를 구성합니다. 검색어를 입력하면 전체 카탈로그에서 찾으며, 결과가 없으면 설명서 요청으로 이어집니다. |
| 설명서 상세 | `/manual?id=<설명서 UUID>`로 엽니다. 질문할 수 있는 판본은 **이 판본으로 AI 질문**을 눌러 채팅으로 보낼 수 있습니다. |
| AI 채팅 | `DeviceIntake`에서 분류를 살펴보거나 모델명·제조사로 검색할 수 있습니다. 질문 가능한 제품을 여섯 개씩 표시하며, 분류나 검색어가 바뀌면 첫 페이지부터 조회합니다. 제품을 건너뛰고 바로 질문할 수 있습니다. 제품이나 판본을 지정하면 상세 API에서 질문 가능 상태를 확인합니다. 검색된 모델 별칭을 선택하면 그 모델이 적용되는 판본 안에서 답을 찾습니다. |
| 메뉴 | `AppSummaryCard`와 `MenuList`로 서비스와 라이브러리 현황을 보여줍니다. 설명서·제품군·청크 수는 API 응답을 사용합니다. 모델 이름과 연결 표시는 화면에 정의된 값이며 API 상태 검사는 별도로 합니다. |
| 설정 | 기기 설정에 맞추거나 라이트·다크 모드를 지정하고, 서비스 소개를 다시 열 수 있습니다. |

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
| `submitManualRequest()` | `POST /api/manual-requests` |

검색과 메뉴의 데이터는 백엔드에서 가져옵니다. `src/data/manualCatalog.ts`의 정적 데이터와 검색 유틸리티는 별도로 남아 있습니다. 요청·응답 형식은 [백엔드 API](./backend-api.md)를 참고합니다.

웹에서는 `/chat?manualId=<설명서 UUID>&revisionId=<판본 UUID>`, 설치된 앱에서는 `seraph://chat?manualId=<설명서 UUID>&revisionId=<판본 UUID>`로 채팅을 엽니다. `revisionId`를 생략하면 해당 설명서를 대상으로 질문합니다. 제품명과 판본을 표시할 때는 상세 API 응답을 사용합니다.

채팅은 세션 ID와 소유 토큰을 현재 화면의 대화 메모리에 보관합니다. 판본 선택과 후속 질문은 토큰을 `Authorization` 헤더로 전달합니다. 사용자가 새 대화를 시작하거나 설명서 링크를 바꾸면 세션을 초기화합니다. 세션을 이어갈 수 없으면 **새 대화**를 안내합니다.

채팅에서 요청 한도에 도달하면 대기 안내와 **다시 시도** 버튼을 표시합니다. 다시 시도할 때 기존 대화, 질문과 선택한 판본을 유지합니다. 검색 API가 일치하는 설명서를 찾지 못하면 **설명서 요청하기**에서 검색어를 제품명으로 채웁니다. 접수 화면은 제조사·모델명을 선택 입력으로 받고 한도 초과나 연결 오류 후에도 입력을 유지합니다.
