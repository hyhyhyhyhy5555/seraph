# 09. Android 자체 빌드와 Google Play 출시

## 목표와 전제

서명된 Android App Bundle(AAB)을 자체 장비에서 만들고 Google Play 테스트를 거쳐 공개한다. 사용자 확정에 따라 아래 명령은 보유 MacBook 터미널 기준이다. 그램에는 Android SDK·빌드 VM을 설치하지 않는다. 최초는 수동으로 성공시키고 이후 Gitea runner로 옮긴다. EAS cloud build는 필수 경로로 사용하지 않는다.

사용자가 Play Console 가입 완료와 기존 세라프 앱이 없음을 확인했다. 계정 유형·생성일·실제 테스트 기기·영구 패키지명은 확인 대기다. 2026-12-05에 확인한 일반 Android 앱 기준으로 신규 앱과 업데이트는 Android 16(API 36) 이상을 대상으로 해야 한다. 제출 시점의 Play Console과 [Google Play 대상 API 요건](https://support.google.com/googleplay/android-developer/answer/11926878?hl=ko)을 다시 확인한다.

## 1. 앱 식별자와 버전 확정

현재 `app.json`에는 Android package가 없다. 실제로 사용할 역도메인 형태 ID를 정한 뒤 추가한다. 아래는 형태 예시이며 실제 값이 아니다.

```json
{
  "expo": {
    "version": "<PUBLIC_VERSION>",
    "android": {
      "package": "<ANDROID_PACKAGE>",
      "versionCode": 1
    }
  }
}
```

기존 name·slug·plugins·다른 설정을 지우지 않고 필요한 필드를 병합한다. package는 최초 공개 후 다른 앱으로 취급되는 중요한 값이다. 임시 개인 도메인 예시를 그대로 확정하지 않는다.

- version: 사용자에게 보이는 버전.
- versionCode: 업로드마다 증가하는 내부 정수.
- 현재 eas.json의 remote version 정책은 로컬 Gradle 빌드의 버전을 자동 증가시키지 않는다.
- 개발/테스트용 앱을 나란히 설치하려면 별도 package suffix와 app config를 설계한다.

## 2. MacBook Android 빌드 환경

1. Node·npm을 저장소와 맞춘다.
2. Expo가 생성한 Gradle/Android Gradle Plugin과 호환되는 JDK를 설치한다.
3. Android SDK command-line tools, platform-tools, 요구 platform/build-tools를 설치한다.
4. ANDROID_HOME, PATH를 빌드 사용자 환경에 설정한다.
5. SDK license를 확인·승인한다.
6. 도구 버전·다운로드 출처를 기록한다.

```bash
node --version
npm --version
java -version
adb version
npm ci
npm run check
```

JDK·SDK 버전은 무조건 최신으로 설치하지 않는다. 생성한 Android 프로젝트 요구를 기준으로 고정한다. MacBook에서 Android 앱 빌드에 에뮬레이터는 필수가 아니다. 실제 Android폰으로 테스트할 수 있다.

### 2026-12-05 맥북 사전 점검

- 커밋 `858ab42`를 기준으로 Android 색상 수정이 포함된 격리 사본을 빌드했다. JDK 17과 Gradle 9.4.1에서 Release APK·AAB를 만들었다. 임시 패키지는 `com.example.seraph.preflight`, 앱 버전은 `0.1.0`, 버전 코드는 `1`이다. 매니페스트에서 최소 API 24와 대상 API 36을 확인했다.
- bundletool로 AAB를 검증하고 APK·AAB 서명 검사를 통과했다. AAB의 `PAGE_ALIGNMENT_16K`와 APK의 16KB ZIP 정렬을 확인했다. 두 64비트 ABI의 네이티브 라이브러리는 각각 24개이며, ELF 로드 세그먼트 정렬 실패는 0건이었다. [Android 16KB 검사](https://developer.android.com/guide/practices/page-sizes)
- Android 16의 4KB 에뮬레이터에는 Release APK를, 16KB 에뮬레이터에는 AAB에서 생성한 ARM64 분할 APK를 설치해 Metro 없이 실행했다. 밝은 모드에서 두 기기의 제목과 시작 버튼을 확인했고, 16KB 기기에서는 어두운 모드에서도 표시를 확인했다.
- Android의 일부 시스템 색상 속성 때문에 첫 화면의 글자와 버튼이 보이지 않던 문제를 Expo prebuild 색상 리소스로 수정했다. 이 방식에서는 설정에서 테마를 바꾼 뒤 기존 배경과 글자 일부가 이전 색으로 남았다.
- 검증용 빌드는 Android 디버그 인증서로 서명했다. 영구 패키지명과 업로드 키로 다시 빌드한 뒤 Play 내부 테스트에서 실기기와 운영 HTTPS API 연결을 검증한다.

### 2026-12-06 Android 테마 전환 검증

- Android 화면과 공통 UI가 현재 테마의 색상 값을 직접 받아 갱신하도록 변경했다. Expo prebuild의 Android 색상 리소스 플러그인을 제거했다. [공통 팔레트](../src/theme/palette.json) · [테마 적용 코드](../src/theme/ThemeProvider.tsx)
- Android 16 16KB 에뮬레이터에서 테스트 서명 Release APK를 실행했다. 설정에서 라이트 → 다크 → 라이트로 전환하며 배경, 제목, 옵션 카드, 탭 바의 색상을 확인했다. 두 전환 동안 프로세스와 Activity가 유지됐다.
- 같은 앱에서 검색, AI 채팅, 메뉴, 랜딩의 제목과 배경을 두 모드로 확인했다. 전환 전에 입력한 검색어가 유지됐으며, 시스템 모드를 따를 때와 두 모드에서 앱을 처음 띄울 때도 올바른 색상이 적용됐다.

### 2026-12-12 Android 채팅 아이콘 검증

- 커밋 `f1285e9`의 격리 사본에서 Expo prebuild와 Gradle `:app:assembleRelease`로 `arm64-v8a` APK를 생성했다. 임시 패키지와 Android 테스트 서명을 사용했고 대상 API 36, APK 서명, 16KB ZIP 정렬을 확인했다.
- 번들만 교체한 이전 검증 APK에서는 번들이 요청하는 Ionicons 리소스 이름과 APK에 저장된 이름이 달라 일부 아이콘이 비었다. 새 Gradle APK의 번들과 리소스 테이블에서 이름이 일치했고, Android 16KB 에뮬레이터에서 채팅 제품 검색과 하단 탭 네 개의 아이콘이 표시됐다.
- 카탈로그 검색 아이콘과 키보드 위 질문 전송 아이콘을 확인했다. 로컬 검증 API에서 모델 별칭으로 검색하고 해당 설명서 ID와 별칭이 질문 요청으로 전달되는 것을 확인했다.

### 2026-12-21 모델별 후속 질문 검증

- 최신 Hermes 번들을 적용한 테스트 서명 APK를 API 36·16KB·320dp 에뮬레이터에 설치했다. 제품 미지정 채팅의 Pico 2 W 메모리 답변(520 kB·4 MB), 같은 판본 선택, WL_GPIO0 후속 질문과 Pico 2 명시 후 GP25 전환을 확인했다. 다음 질문의 GP25 근거와 범위 유지, 이전 대화 역스크롤, 새 대화 초기화까지 통과했다.
- 격리 API의 답변 저장도 확인했다. 임시 에뮬레이터와 ADB 검증 포트를 정리했고 충돌 로그는 0바이트였다. [맥북 로컬 검증 로그](../.local/alias-continuation-android.KOxf3Z46/alias-test.log)와 같은 폴더의 화면 캡처를 보관했다. Play 업로드 서명과 실제 물리 기기 검증은 출시 단계에서 수행한다.

### 2026-12-21 공용 판본의 비교 출처 검증

- 이전 APK의 앱 소스가 커밋 `5917805`와 일치하는 것을 확인했다. API 36·16KB·320dp 에뮬레이터에서 Pico 2와 Pico 2 W의 비교 답변에 GP25·WL_GPIO0가 함께 표시되고, `743d086` 판본의 한 출처 카드에서 서로 다른 두 근거를 각각 펼치고 접을 수 있었다.
- 기존 API에서는 같은 판본 선택 후 모델을 지정하지 않고 LED 핀을 재질문하면 GP25만 표시됐다. 수정한 격리 API로 연결해 다시 시험하자 두 모델의 근거를 함께 표시했다. 명시적으로 W를 질문하면 WL_GPIO0만 답하고 W 범위로 전환했으며 기존 비교 대화와 초기화도 확인했다. [최종 검증 로그](../.local/shared-comparison-android.IwbTiyz3/final-comparison-test.log)와 화면 증적을 보관했고 임시 에뮬레이터와 검증용 ADB 포트를 정리했다.

### 2026-12-21 설명서 요청 보완에서 AI 채팅까지

- 최신 프론트엔드 번들을 적용한 테스트 APK를 API 36·16KB·320dp 에뮬레이터에서 시험했다. 채팅의 제품 검색에서 결과가 없는 `QA 센서 요청 Android`를 요청 양식으로 전달하고 제품명만 접수했다. 같은 접수 내역에서 제조사 `OpenEnergyMonitor`와 모델 `emonTH3`를 저장하고 새로고침 후 두 입력값을 확인했다.
- 격리 DB의 운영자 CLI로 해당 요청만 등록 완료 처리했고, 같은 접수 내역의 **AI에게 질문하기**가 `emonTH3 · 문서 Git 83aaea1` 범위로 이동하는 것을 확인했다. 실제 55초 보고 주기와 60초 피드 답변도 확인했다. [접수·보완 로그](../.local/request-journey-android.QC1LILb5/request-submit.log) · [등록 완료 이후 로그](../.local/request-journey-android.QC1LILb5/request-added.log). 임시 기기·ADB 포트를 정리했으며 충돌 로그는 0바이트였다.

### 2026-12-21 제품 분류별 질문 가능 수 검증

- 최신 앱 번들을 Android API 36·16KB 에뮬레이터에서 실행했다. 실제 개발 DB 복제본의 운영 설정 API와 320dp 화면의 30개 등록 분류를 대조해 질문 가능 분류 15개가 0개인 등록 분류 15개보다 먼저 표시되고, 컴퓨터/주변기기 27개와 디지털/모바일 7개가 하위 분류까지 합산되는 것을 확인했다.
- 전체 보기에서 질문 가능 0개인 에어컨을 선택해 빈 결과와 설명서 요청 버튼을 확인했다. 320dp의 가로 범위와 400dp 화면의 열 배치도 확인했다. 임시 에뮬레이터를 정리했고 요청은 접수하지 않았다. [맥북 로컬 결과](../.local/category-coverage-android.cBo2ot18/result.json)

### 2026-12-21 등록 설명서가 없는 분류의 요청 검증

- 격리 운영 설정 API에서 냉장고의 등록 설명서 수와 질문 가능 수가 모두 0개인 말단 분류임을 확인했다. 최신 앱 번들을 Android API 36·16KB·320dp 에뮬레이터에서 실행해 질문 가능 분류 우선 표시, 전체 보기의 분류 순서와 접근성 버튼 이름 `냉장고, 질문 가능 0개`를 확인했다.
- 냉장고를 선택해 빈 제품 결과의 설명서 요청 버튼을 눌렀으며 요청 화면에 제품명 `냉장고`가 자동 입력됐다. 요청은 접수하지 않았다. 임시 에뮬레이터와 전용 ADB 포트를 정리했고 충돌 로그는 비어 있었다. [결과](../.local/empty-category-android.ElrYcsff/result.json) · [빈 결과](../.local/empty-category-android.ElrYcsff/04-zero-empty-results.png) · [요청 화면](../.local/empty-category-android.ElrYcsff/05-request-prefilled.png)

### 2026-12-21 AI 답변 신고 검증

- 격리 운영 설정 API와 Android API 36·16KB·320dp 화면에서 저장된 AI 답변의 신고 사유 선택·추가 설명·취소·제출·접수 표시, 두 번째 질문 뒤 이전 접수 표시가 보존되는 동작을 확인했다. 격리 DB에서 앱이 제출한 위험한 안내 신고 한 건이 실제 어시스턴트 메시지에 연결됐음을 대조했다. [실행 결과](../.local/answer-report-android.ioMvYPji/result.json) · [접수 화면](../.local/answer-report-android.ioMvYPji/04-receipt.png)
- 좁은 화면에서 `기타` 글자 일부가 잘리는 현상을 확인해 신고 사유의 최소 글자 폭과 라디오 접근성 상태를 보완했다. 수정 APK에서 4개 사유 표시 및 선택 상태를 실제 화면과 UI 계층으로 재확인했다. [수정 화면](../.local/answer-report-android.ioMvYPji/11-fixed-text-selected.png)

### 2026-12-31 AI 답변 신고 재시도

- Android API 36·16KB·320dp에서 신고 사유 4개의 라디오 버튼 이름, 선택 가능 상태와 단일 선택을 확인했다. 라이트→다크→라이트로 전환한 뒤에도 선택한 기타 사유가 유지됐다.
- API 중단 시 선택 사유와 추가 설명, 재시도 버튼을 확인했다. 복구 후 접수됐다. 분당 한도 1건에서 두 답변을 약 7초 간격으로 신고하자 두 번째 신고에 약 53초 대기 안내가 표시됐다. [한도 화면](../.local/android-report-qa.Vy1XAbPx/11-rate.png) · [연결 오류 복구](../.local/android-report-qa.Vy1XAbPx/07-receipt.png)
- 대기 후 재시도해 접수했다. 화면이 이동해 첫 화면 캡처에는 접수 문구가 없었고 스크롤한 뒤 확인했다. 임시 에뮬레이터와 ADB를 종료했다. [접수 표시](../.local/android-report-qa.Vy1XAbPx/13-after-retry.png)

### 2027-01-02 새 아이콘과 테스트 번들

- 소스 `203a042`를 기준으로 격리 사본에서 임시 패키지 `com.example.seraph.preflight`, 버전 0.1.0, 코드 1, 대상 API 36으로 테스트 서명 APK와 AAB를 빌드했다. 기본·원형·적응형 런처 리소스, APK·AAB 서명, bundletool 검증, 두 파일의 JavaScript 번들 일치를 확인했다.
- APK 16KB ZIP 정렬과 AAB `PAGE_ALIGNMENT_16K`를 확인했다. 두 파일 모두 arm64-v8a와 x86_64에 각각 24개 라이브러리가 있고 ELF 로드 세그먼트의 정렬 오류는 0건이다. Android 16의 16KB 에뮬레이터에 APK를 설치해 320dp 메뉴에서 AI 검색이 첫 항목으로 표시됐다.
- 기본 Release APK에서 로컬 HTTP 검색이 실패했다. API 36의 [평문 통신 기본 정책](https://developer.android.com/guide/topics/manifest/application-element#usesCleartextTraffic)에 맞춰 별도 테스트 사본에서만 HTTP를 허용했다. 실제 제출에는 영구 패키지·업로드 키·공개 HTTPS API로 재빌드하고 설치 검증이 필요하다.

## 3. Expo prebuild 정책

현재 저장소에는 Android 네이티브 프로젝트가 없다. prebuild로 생성한다.

```bash
npx expo prebuild --platform android
```

작업 전 `git status`를 확인하고 생성·변경 파일을 리뷰한다. native 폴더를 버전 관리할지, 매번 재생성할지 결정한다. 생성된 Gradle 파일에 수동 서명 설정을 추가했다면 다음 prebuild에서 보존되는지 확인한다. 장기적으로 config plugin 또는 명시적 native 관리로 재현한다.

생성된 `android/app/build.gradle`의 `targetSdkVersion`과 이 값이 참조하는 루트 Gradle 설정을 확인한다. 빌드 후 Play Console에 표시되는 AAB 대상 API와 대조하고 운영 기록에 남긴다.

`prebuild --clean`은 네이티브 폴더의 수동 수정을 제거할 수 있다. 해결 방법으로 무작정 실행하지 않는다.

## 4. upload key 생성·보관

Google Play App Signing을 사용하면 upload key와 사용자가 설치하는 앱의 signing key 역할이 구분된다. 최초 앱 등록 시 Play Console의 실제 설정을 확인한다.

맥북 터미널에서 `SERAPH_UPLOAD_KEYSTORE`와 `SERAPH_UPLOAD_ALIAS`에 저장소 밖의 보호된 키 저장 경로와 업로드 키 별칭을 지정한다. 키를 생성할 때 비밀번호는 대화형 입력으로 처리한다.

```bash
keytool -genkeypair -v \
  -storetype PKCS12 \
  -keystore "${SERAPH_UPLOAD_KEYSTORE:?Set the keystore path}" \
  -alias "${SERAPH_UPLOAD_ALIAS:?Set the upload alias}" \
  -keyalg RSA -keysize 2048 -validity 10000
```

보관할 것:

- keystore 파일과 upload alias
- store password·key password: 비밀 저장소에 별도 보관
- 인증서 fingerprint·만료일
- 생성 시각·담당자·복구 사본 위치

Gradle에는 환경변수 또는 저장소 밖 사용자 Gradle properties로 주입한다. 파일 경로와 properties 이름을 문서화하되 실제 암호를 기록하지 않는다. `android/app/build.gradle` signingConfigs.release와 buildTypes.release가 upload key를 참조하게 구성한다. debug key로 서명된 AAB를 출시용으로 취급하지 않는다.

## 5. API 주소를 넣어 서명 빌드

공개 앱의 API는 [공개 전 검증](05-네트워크와HTTPS.md#7-공개-검증)을 마치고 LTE에서 신뢰된 HTTPS로 접근할 수 있어야 한다. 초기 설치 시험은 접근을 제한한 staging HTTPS 주소로 실시한다. `EXPO_PUBLIC_API_URL`은 번들에 포함되므로 공개 URL만 넣는다. 배포 대상 URL을 바꾸려면 다시 빌드한다.

MacBook 터미널, 저장소 루트:

```bash
export EXPO_PUBLIC_API_URL='https://<API_HOST>'
npm run check:release-api
npm ci
npm run check
cd android
./gradlew :app:bundleRelease
```

결과 기본 경로는 `android/app/build/outputs/bundle/release/app-release.aab`다. flavor를 추가하면 달라질 수 있다. 빌드 로그·파일 hash·source commit·versionCode·API 주소·JDK/SDK 버전을 기록한다.

저장소 루트에서 서명된 AAB의 Hermes 번들을 꺼내 빌드 시 지정한 주소와 대조한다.

```bash
(
  set -eu
  bundle=$(mktemp)
  trap 'rm -f "$bundle"' EXIT
  unzip -p android/app/build/outputs/bundle/release/app-release.aab base/assets/index.android.bundle > "$bundle"
  npm run check:release-api -- --bundle "$bundle"
)
```

개발용 debug나 `npx expo run:android --variant release` 성공만으로 Play 서명·AAB 준비 완료를 선언하지 않는다. 실제 signing config와 artifact를 확인한다.

## 6. 실기기 테스트

맥북의 `android/`에서 로컬 설치용 APK를 별도로 만들거나 AAB를 Play 내부 테스트로 전달한다. AAB 파일은 일반 APK처럼 바로 설치할 수 없다.

```bash
./gradlew :app:assembleRelease
```

release APK는 `android/app/build/outputs/apk/release/`를 확인한다. 테스트용 Android폰을 맥북에 연결하고 맥북 adb로 설치한다. 그램에는 테스트·빌드 환경을 추가하지 않는다.

검증 시나리오:

1. Metro·Expo 개발 서버를 종료한다.
2. 새 설치 후 검색·분류·설명서·질문·출처 링크 확인.
3. 와이파이와 LTE 양쪽에서 확인.
4. API 중단 시 무한 로딩·앱 종료 없이 오류 표시와 재시도 확인.
5. 없는 질문·긴 입력·빈 입력·키보드·뒤로가기 확인.
6. 이전 버전 위에 업데이트 설치해 데이터·설정 유지 확인.
7. 서버는 구버전 앱 요청도 처리하는지 확인.
8. 실제 앱에 localhost·example.invalid·관리 키가 남지 않았는지 확인.

## 7. Play Console 준비

| 항목 | 준비할 정보와 파일 |
| --- | --- |
| 계정 | 개인·조직 유형, 계정 개설일, 신원·연락처 인증, 공개 지원 이메일과 계정 조건에 따른 전화번호. 신규 개인 계정의 실물 기기 인증과 조직 계정의 D-U-N-S 번호 등은 Play Console에서 확인한다. [계정 정보](https://support.google.com/googleplay/android-developer/answer/13628312?hl=ko) · [한국 출시 요건](https://support.google.com/googleplay/android-developer/answer/6223646?hl=en) |
| 앱과 빌드 | 영구 패키지명, 표시 버전과 고유 `versionCode`, Play App Signing, 업로드 키로 서명한 AAB, 대상 API 36 이상과 네이티브 라이브러리 16KB 페이지 크기 호환 검증. [앱 설정](https://support.google.com/googleplay/android-developer/answer/9859152?hl=ko) · [대상 API](https://support.google.com/googleplay/android-developer/answer/11926878?hl=ko) · [16KB 지원](https://developer.android.com/guide/practices/page-sizes) |
| 스토어 페이지 | 기본 언어, 앱 이름, 짧은·자세한 설명, 카테고리, 무료·유료, 배포 국가. [512×512 아이콘](../assets/brand/play.png), [1024×500 홍보 이미지](../assets/brand/play-feature.png), 실제 화면 스크린샷 2장 이상. [등록 이미지 규격](https://support.google.com/googleplay/android-developer/answer/9866151?hl=ko) |
| 개인정보·심사 | 앱 내부와 Console에서 접근 가능한 공개 웹 개인정보처리방침, Data safety, 지원 이메일, 콘텐츠 등급, 대상 연령, 광고 여부, 앱 접근 안내. 계정 생성이 있는 경우 앱과 웹의 삭제 요청 경로, 접근 제한이 있는 경우 심사용 접근 정보. [사용자 데이터 정책](https://support.google.com/googleplay/android-developer/answer/10144311?hl=ko) · [심사 준비](https://support.google.com/googleplay/android-developer/answer/9859455?hl=ko) |
| AI 답변 | 생성형 AI를 제공하는 빌드는 금지 콘텐츠 생성 방지와 앱 내 답변 신고 기능을 준비한다. 앱 내 신고와 접수·검토 명령을 구현했다. 운영자는 신고 내용 및 인용 근거를 검토하고 필요한 검색·생성 정책 보완과 재평가를 진행한다. [신고 API·검토 명령](../docs/backend-api.md#post-apichatanswer-reports) · [Google Play AI 생성 콘텐츠 정책](https://support.google.com/googleplay/android-developer/answer/13985936?hl=ko) |

순서:

1. 개발자 계정 등록·본인/조직 확인·연락처 검증.
2. 앱 생성, 기본 언어·앱 이름·무료/유료·배포 국가 결정.
3. package와 서명 정책 확인.
4. [웹 호스트](05-네트워크와HTTPS.md#3-도메인-계획)에 개인정보처리방침과 지원 페이지를 게시하고 스토어에 입력할 URL이 외부 HTTPS에서 열리는지 확인한다.
5. 아이콘·스크린샷·짧은/전체 설명·카테고리 입력.
6. 콘텐츠 등급·광고 여부·대상 연령·앱 접근 안내 작성.
7. Data safety는 실제 수집·전송·보관 동작 기준으로 작성.
8. 로그인 기능이 있으면 심사용 접근 수단 준비.
9. AAB를 internal testing에 업로드해 배포본 설치 확인.

[스토어 개인정보 신고 점검](08-보안모니터링백업.md#스토어-개인정보-신고-점검)에서 실제 수집 항목과 미확정 정보를 확인한다.

채팅과 문의의 서버 저장, Gemini 사용에 동의한 질문에서 질문과 허용된 설명서 근거가 외부로 전송되는 흐름을 확인해 Data safety와 개인정보처리방침에 반영한다. [AI 데이터 흐름](06-로컬AI와데이터.md)

최근 질문한 설명서 목록의 설명서·판본 식별자와 표시 이름, 선택한 모델 별칭은 기기 저장소에서 관리하며 앱의 **기록 지우기**로 삭제할 수 있다. [최근 설명서 동작](../docs/frontend.md#5-api와-정적-카탈로그)

### Android 휴대폰 화면 초안

2027-01-02에 Android 16 에뮬레이터와 공개 API 복제본으로 [심사 경로](#한국어-스토어-소개-초안)를 점검했다. `.local/store-review.sJWxq49r/android/`에 1080×1920, 투명 채널 없는 24비트 PNG 5장을 보관했다. 아래 순서로 화면을 배치하고 설명을 등록한다. [Google Play 등록 이미지 규격](https://support.google.com/googleplay/android-developer/answer/9866151?hl=ko)

| 파일 | 대체 텍스트 |
| --- | --- |
| `01-home.png` | 제품명 검색창과 제품 종류를 선택할 수 있는 세라프 홈 |
| `02-result360.png` | Pico 2 W 검색 결과에서 사용 안내를 찾은 화면 |
| `03-detail360.png` | Pico 2 W 모델과 한국어 판본을 확인하고 AI 질문을 시작하는 화면 |
| `04-answer360.png` | 내장 LED가 무선 칩의 WL_GPIO0에 연결된다는 채팅 답변 |
| `05-evidence.png` | 참고한 판본과 내장 LED 설명의 근거 발췌를 펼친 화면 |

운영 HTTPS와 최종 앱 빌드에서 제품·판본·출처 표시를 다시 확인한 후 제출용 화면을 확정한다.

### 한국어 스토어 소개 초안

앱 이름은 세라프다. Google Play와 App Store에서 같은 상세 설명을 사용한다. [Play Console 등록 정보](https://support.google.com/googleplay/android-developer/answer/9859152?hl=ko) · [App Store 앱 정보](https://developer.apple.com/help/app-store-connect/reference/app-information/app-information/) · [버전별 등록 정보](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information/)

**Google Play 짧은 설명**

제품명이나 모델명으로 사용설명서를 찾고, 채팅에서 사용법을 물어보세요. 답변에 포함된 출처도 확인할 수 있어요.

**App Store 부제**

사용설명서를 찾아 채팅으로 질문하세요

**App Store 검색 키워드**

사용설명서,제품매뉴얼,모델검색,가전제품,사용방법,기기설정,도움말

**공통 상세 설명**

제품의 모델명을 알고 있다면 홈에서 검색해 보세요. 모델명이 기억나지 않으면 제품 종류를 고르고 등록된 설명서를 살펴볼 수 있어요.

AI 검색에서 제품을 선택한 뒤 궁금한 점을 물어보세요. 예를 들어 “토스터에 빵이 걸렸을 때 어떻게 꺼내나요?”라고 질문할 수 있어요. 답변에 사용한 설명서의 판본과 근거를 확인하고, 제공되는 원문 링크에서 해당 쪽을 열어 볼 수 있어요.

사용법을 더 알고 싶으면 같은 대화에서 이어서 질문하세요. 설명서에서 관련 근거를 찾지 못하면 답변을 보류하고 제품이나 증상을 더 구체적으로 알려 달라고 안내해요.

자주 쓰는 설명서와 판본은 기기에 저장해 다시 열 수 있어요. 필요한 설명서가 없다면 제품 정보와 함께 등록을 요청하고, 접수한 기기에서 진행 상태를 확인할 수 있어요.

**심사 담당자용 확인 경로**

1. 홈에서 `Pico 2 W`를 검색하고 해당 모델의 설명서를 연다.
2. **이 설명서로 AI 질문**을 선택하고 “내장 LED 제어 핀은?”이라고 묻는다.
3. 답변의 `WL_GPIO0`와 참고한 설명서에서 Pico 2 W가 적용되는 구간을 확인한다. **근거 발췌 보기**를 누른 뒤 **설명서 상세 보기**로 같은 판본을 연다.
4. **채팅으로 돌아가기**를 선택하고 **대화 삭제**로 테스트 대화를 지운다.

운영 API에서 해당 판본이 제공되는지 확인하고 심사 전 공개 주소와 실제 지원 정보를 입력한다.

## 8. 테스트 요구와 공개

2026-12-05에 확인한 공식 안내에 따르면 2023-11-13 이후 생성한 개인 개발자 계정은 비공개 테스트에서 테스터 12명 이상이 참여 등록 상태를 14일 연속 유지한 뒤 프로덕션 액세스를 신청한다. 내부 테스트는 별도 트랙이다. 제출 전 [Google Play 비공개 테스트 요건](https://support.google.com/googleplay/android-developer/answer/14151465?hl=ko)과 실제 계정의 Play Console 안내를 다시 확인한다.

- 테스터 모집·참여 안내·피드백 수집 계획 수립.
- 실제 사용 시나리오와 발견한 문제·수정 기록 보관.
- 조건 충족 후 production access 질문에 실제 결과로 답변.
- 심사·승인 후 공개 범위와 rollout 방식 선택.
- 첫 공개 후 스토어 설치본에서 다시 API 테스트.

심사 시간과 승인 여부는 일정에 확정값으로 넣지 않는다.

## 9. CI 이전

수동 빌드 성공 환경을 전용 runner에 복제한다. 서명키는 작업 시에만 주입하고 로그·artifact에서 제외한다. 공개 PR이 keystore·업로드 키에 접근하지 못하게 한다. Play 자동 업로드를 추가하면 계정에 필요한 최소 권한만 부여한다.

## 문제 해결

| 증상 | 확인 |
| --- | --- |
| Gradle JDK 오류 | JAVA_HOME·AGP/Gradle/JDK 호환성 |
| SDK missing | ANDROID_HOME·platform/build-tools·license |
| 서명 불일치 | package·upload key·Play App Signing 설정 |
| versionCode 중복 | 로컬 버전·생성 native 값·업로드 이력 |
| 설치 후 API 실패 | 빌드 시 URL·TLS·LTE·서버·HTTP 차단 |
| debug는 되는데 release 실패 | bundle·환경변수·난독화·native 설정 |

## 완료 조건

- [ ] package·versionCode 정책 확정
- [ ] 서명키·복구 사본 확보
- [ ] 자체 장비의 signed AAB 생성
- [ ] 제출용 AAB의 대상 API와 Play 요건 대조
- [ ] Metro 없이 실기기 동작
- [ ] Play 테스트·계정별 요구 충족
- [ ] 스토어 정보와 실제 데이터 수집 일치
- [ ] 공개 설치본·다음 업데이트 검증

참고: [Expo 로컬 릴리스 빌드](https://docs.expo.dev/guides/local-app-production/), [Google Play 개인 계정 테스트 요구](https://support.google.com/googleplay/android-developer/answer/14151465?hl=ko).
