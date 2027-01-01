# 10. iOS 자체 빌드와 App Store 출시

## 가장 먼저 확인할 제약

iOS 서명·Archive에는 지원되는 macOS와 Xcode 환경이 필요하다. Windows의 Linux VM이 이를 대체하지 않는다. 사용자가 MacBook을 보유하며 여기서 소스코드를 작성한다고 확인했다. 추가 Mac 구매를 전제로 하지 않는다. 보유 MacBook의 기종·macOS·Xcode 지원 상태를 확인한 뒤 빌드 환경을 준비한다. Windows 위에 임의 macOS VM을 설치하는 방식을 기본 경로로 삼지 않는다.

목표는 EAS cloud build 없이 Mac에서 빌드하고 App Store Connect/TestFlight로 배포하는 것이다. App Store Connect·Apple 인증 서비스는 스토어 출시를 위한 외부 의존성이다.

## 1. 보유 MacBook의 빌드 환경 확인

- Mac 모델·CPU·RAM·SSD 여유 공간
- macOS 버전과 설치 가능한 Xcode 버전
- Expo/React Native·제출 SDK 요구와 Xcode 호환성
- Apple Developer Program 계정·Team ID·계정 권한
- 실제 iPhone 모델·OS·USB 연결 가능 여부
- Git/Registry/API의 LAN DNS·HTTPS 신뢰 여부

보유 MacBook이 현재 제출에 필요한 Xcode를 지원하는지 먼저 확인한다. 모델을 확인하기 전 업그레이드나 신규 구매를 결정하지 않는다. 개발은 맥북, 상시 API·DB 운영은 Windows VM으로 역할을 나눈다.

2026-12-05에 확인한 App Store Connect 기준으로 iOS 앱은 Xcode 26 이상과 iOS 26 이상 SDK로 빌드해야 한다. 최소 배포 대상 OS는 iOS 13 이상이며 Expo·React Native 요구에 따라 더 높을 수 있다. 제출 시점의 [Apple 제출 요건](https://developer.apple.com/support/upcoming-requirements/)을 다시 확인한다.

### 2026-12-05 맥북 사전 점검

- macOS 27.2.1, Xcode 27.2, iOS SDK 27.2, Node 24.12.0, CocoaPods 1.16.2를 확인했다.
- 소스 커밋 `6f6e9c0`의 격리 사본에서 임시 Bundle ID와 빌드 번호 1로 iOS prebuild, Pods 설치, 타입 검사를 완료했다. 생성한 앱 타깃은 iPhone 전용이며 최소 iOS는 16.4다.
- Xcode 시뮬레이터용 Release 빌드에 성공했다. iPhone 18 Pro의 iOS 27.2 시뮬레이터에 설치해 Metro 없이 첫 화면을 띄웠다. 생성 번들에 `PrivacyInfo.xcprivacy`가 포함되었음을 확인했다.
- 실제 팀과 번들 ID를 확정한 뒤 서명된 기기용 Archive를 별도로 검증한다. 테스트용 임시 식별자와 루프백 API 주소는 이 사전 점검에만 사용한다.

### 2026-12-20 iOS 시뮬레이터 재검증

- 기존 네이티브 빌드로 최신 JavaScript 번들을 실행하는 로컬 검증에서 앱 복사본의 `Frameworks/`가 누락되어 실행이 실패했다. macOS 충돌 보고서에 `DYLD`, `Library missing`, `@rpath/ExpoFileSystem.framework/ExpoFileSystem`이 기록됐다.
- 네이티브 프레임워크가 포함된 원본과 서명된 보관용 ZIP을 유지하고, 설치할 때마다 새 복사본을 만든다. 번들 생성과 서명 뒤 보관용 앱과 설치할 복사본을 `codesign --verify --deep --strict`로 검사하고, 설치 후 앱 컨테이너에도 같은 검사를 수행한다. Maestro 결과 디렉터리와 설치 파일은 별도 경로에 둔다.
- iPhone 17의 iOS 27.2 시뮬레이터에서 검증을 통과한 복사본으로 `simctl launch`가 프로세스 ID를 반환했다. Maestro에서 Pico 2 W 검색·상세·판본 선택, 키보드가 열린 상태에서의 메시지 전송, 답변과 근거 발췌 펼침을 확인했다. 결과 디렉터리를 분리한 실행에서는 시뮬레이터 정리 후 보관용 앱과 설치 복사본의 서명도 유효했다.
- 이 시험은 기존 네이티브 빌드에 현재 JavaScript 번들을 적용한 결과다. 현재 소스 전체의 Xcode Archive와 실기기 배포 서명은 별도 검증이 필요하다.

### 2026-12-20 같은 판본 이어 질문하기 시뮬레이터 검증

- 기존 네이티브 Release 빌드의 프레임워크를 보존한 채 최신 JavaScript 번들을 적용했고 테스트 서명을 확인했다. 격리 iPhone 17·iOS 27.2에서 앱 설치·기동, 제품을 지정하지 않은 한국어 질문 전송, Pico 2 `743d086` 판본의 근거 카드 표시까지 확인했다. 격리 DB에는 SRAM 520 kB·플래시 4 MB 답변이 저장됐다.
- 키보드가 열린 상태의 긴 출처 카드로 답변 수치가 화면 밖에 있었고 Maestro의 가시성 검사에서 timeout이 발생했다. 같은 판본 선택 버튼과 후속 질문·대화 초기화 시나리오는 재개 후 검증한다. 사용자의 일시 중지 요청에 따라 격리 시뮬레이터를 삭제했다. [맥북 로컬 시뮬레이터 증적](../.local/ios-release/continued-edition.jFwFBV4I/)

### 2026-12-20 실기기용 Archive와 자동 서명

- 소스 `c96fd87`의 격리 사본에서 Xcode 27.3·iOS SDK 27.3으로 기기용 ARM64 Release Archive를 생성했다. 영구 Bundle ID는 `com.seraph.manuals`, 버전은 `0.1.0`, 빌드 번호는 `1`, 최소 iOS는 16.4다. iPhone 및 iPad 대상이며 무서명 Archive다.
- 앱에 `ExpoFileSystem.framework`가 포함됐고 9개 Mach-O의 미해결 `@rpath` 참조는 0개였다. JavaScript 번들에는 LAN 테스트 주소 `http://192.168.0.6:4400`이 들어갔다. 운영 HTTPS 주소는 별도로 확정해야 한다.
- Apple 개발·배포 인증서를 확인하고 자동 서명을 시도했으나 `PLA Update available`로 Archive가 실패했다. 계정 소유자가 최신 Apple Developer Program License Agreement를 검토하고 동의한 뒤 프로비저닝 및 서명을 재시도한다.
- iPhone 14 Pro는 unavailable 상태였다. 개인 대화·요청 데이터를 제외한 개발 DB 복제본을 사용하는 독립 LAN API 스크립트를 준비했지만 실행하지 않았다. 기기가 연결되면 LAN 주소를 재확인한 뒤 테스트한다.
- 증적은 맥북 로컬의 [실기기 준비 기록](../.local/ios-release/archive-device.8vGImQDE/DEVICE-TEST.md), [무서명 Archive 로그](../.local/ios-release/archive-device.8vGImQDE/archive-device.log), [자동 서명 로그](../.local/ios-release/archive-device.8vGImQDE/archive-signed.log)에 보관했다. 이 아카이브와 로그는 저장소 커밋 대상에서 제외한다.

### 2026-12-21 모델별 후속 질문 검증 준비

- 공용 판본의 모델 별칭을 유지하는 최신 JavaScript 번들과 프레임워크를 포함한 테스트 서명 앱을 준비했다. 소스 해시와 번들, 서명, Maestro 시나리오를 확인했다. 키보드를 닫고 기존 답변을 찾아 W 모델로 이어 질문한 뒤 WL_GPIO0, 명시적으로 Pico 2로 전환했을 때 GP25와 범위 표시, 기존 대화 유지 및 새 대화 초기화를 검사할 예정이다.
- 사용자 요청으로 일시 중지 당시 시나리오 실행을 보류했다. [맥북 로컬 준비 기록](../.local/ios-release/alias-continuation-data14.a372_inf/prep.md)과 같은 폴더의 `qa.sh`, `manual.yaml`을 재개 시 확인했다. 검증 결과는 아래에 기록한다.

### 2026-12-21 모델별 후속 질문 검증 완료

- 목표 재개 후 소스 `b383124`와 준비한 번들의 해시가 일치함을 확인했다. iPhone 17·iOS 27.2 시뮬레이터와 격리 키워드 API에서 Maestro 47개 명령이 모두 통과했다. 한국어 질문의 520 kB·4 MB 표시, 같은 판본 선택 버튼, 기존 답변 유지, Pico 2 W 범위의 WL_GPIO0 인용, Pico 2 명시 후 GP25와 모델 범위 전환, 새 대화 초기화를 실제 화면에서 확인했다.
- 초기 `hideKeyboard` 명령은 실패했으나 답변 영역을 아래로 스크롤해 키보드를 닫자 검증이 통과했다. 버튼이 답변 뒤와 출처 앞에 배치된 것도 확인했다. 임시 시뮬레이터 두 개는 모두 삭제했다. [결과와 화면 증적 목록](../.local/ios-release/alias-continuation-data14.a372_inf/result.json)
- 실제 iPhone·운영 API 연결·Apple 서명 Archive 검증은 계정 약관 동의와 기기 연결 뒤 진행한다.

### 2026-12-21 공용 판본 비교 출처 검증

- 소스 `5917805`와 일치하는 앱 코드를 격리 API 주소로 다시 번들링하고 테스트 서명했다. iPhone 17·iOS 27.2 시뮬레이터에서 Pico 2 비교 답변의 GP25·WL_GPIO0, 한 `743d086` 출처 카드의 두 개별 인용 구간, 같은 판본 선택 후 모델 미지정 상태의 두 근거 유지, 명시적으로 W를 질문한 후 WL_GPIO0와 범위 전환, 초기화를 확인했다.
- 최초 Maestro 실행에서 하단 입력 영역으로 가려진 근거 버튼을 탭해 펼침 상태 검사가 실패했다. 같은 시뮬레이터에서 버튼을 화면 중앙으로 스크롤하고 실제 표시를 확인하자 남은 46개 명령이 통과했다. 화면 증적을 확인하고 소유한 임시 시뮬레이터를 삭제했다. [검증 결과와 화면 증적](../.local/ios-release/multi-model-ui04.n8u_f508/result.json)

### 2026-12-21 설명서 요청 보완에서 AI 채팅까지

- 최신 프론트엔드 번들과 테스트 서명을 확인하고 iPhone 17·iOS 27.2 시뮬레이터에서 설명서 요청 여정을 실행했다. 제품을 지정하지 않은 채팅의 후보 목록에서 찾는 제품이 없을 때 요청 양식이 열렸고 자유 채팅 질문이 제품명에 복사되지 않았다. 테스트 제품명을 직접 입력해 접수한 뒤 동일 접수 내역에서 제조사와 모델을 보완했다.
- 검증 도구의 모호한 정적 레이블 선택으로 첫 수정 시 값이 한 필드에 합쳐졌고 격리 DB가 `needs_details`로 유지됐다. 실제 TextField를 직접 지정해 두 값을 수정·저장한 뒤 격리 운영자 CLI로 정확한 접수증만 등록 완료 처리했다. 기존 접수증을 새로고침하고 **AI에게 질문하기**로 `emonTH3 · 문서 Git 83aaea1`의 채팅 범위를 열어 55초 보고·60초 피드 간격 답변과 인용 구간을 확인했다. [맥북 로컬 결과](../.local/ios-release/request-journey.070rli4h/result.json)

### 2026-12-21 제품 분류별 질문 가능 수 검증

- 최신 앱 소스의 테스트 서명 번들을 iPhone 17(402×874pt)과 iPhone SE 3세대(375×667pt), 둘 다 iOS 27.2에서 실행했다. 첫 6개 질문 가능 분류가 먼저 표시되고 각 수량이 격리 운영 설정 API의 직접·하위 집계와 일치했다. 두 크기에서 수량의 가독성 및 배치를 확인했다.
- 전체 보기에서 에어컨의 질문 가능 0개를 선택해 빈 결과 안내와 설명서 요청 버튼을 확인했다. 접수는 하지 않았다. 초기에 AX 도구의 응답 대기 오류가 있어 현재 화면에서 Maestro 흐름을 이어 검증했다. VoiceOver의 수량 낭독은 별도 확인이 필요하다. 소유 시뮬레이터 두 대를 삭제한 후 남은 기기가 없는 것을 확인했다. [맥북 로컬 결과](../.local/ios-release/category-ready.k1uq68be/result.json)
- 후속으로 분류 버튼의 접근성 이름에 수량을 포함했다. 최신 테스트 서명 앱의 iPhone SE 3세대(375pt)에서 `에스프레소 머신, 질문 가능 1개`, `공기질 측정기, 질문 가능 3개`, `에어컨, 질문 가능 0개`를 실제 접근성 이름으로 확인했다. 마지막 항목을 해당 이름으로 선택해 빈 결과와 설명서 요청 버튼을 재검증했으며 요청은 접수하지 않았다. 임시 기기를 삭제했다. VoiceOver 음성 재생은 검증 대기 상태다. [후속 접근성 검증](../.local/ios-release/category-ax.Bgo6Plru/result.json)

### 2026-12-21 등록 설명서가 없는 분류의 요청 검증

- 격리 운영 설정 API에서 냉장고의 등록 설명서 수와 질문 가능 수가 모두 0개인 말단 분류임을 확인했다. iPhone SE 3세대(375×667pt)·iOS 27.2에서 최신 테스트 서명 앱을 실행하고 질문 가능 분류 우선 표시와 전체 보기의 `냉장고, 질문 가능 0개` 접근성 이름을 검증했다.
- 해당 버튼을 눌러 빈 제품 결과를 확인하고 설명서 요청 화면에서 제품명 `냉장고` 자동 입력을 확인했다. 요청은 접수하지 않았다. Maestro 검증이 통과했고 임시 시뮬레이터를 삭제했다. 실제 VoiceOver 음성 출력은 검증 대기 상태다. [결과](../.local/ios-release/empty-category-ax.2EbqSQWL/result.json) · [빈 결과](../.local/ios-release/empty-category-ax.2EbqSQWL/results/screens/screenshots/zero-empty-ax.png) · [요청 화면](../.local/ios-release/empty-category-ax.2EbqSQWL/results/screens/screenshots/request-prefilled-ax.png)

### 2026-12-21 AI 답변 신고 검증

- iPhone SE 3세대 iOS 27.2의 375×667pt 화면에서 저장된 AI 답변의 신고 사유 4종과 `기타` 선택, 취소 후 초기화, 키보드를 연 상태의 상세 설명 입력을 확인했다. 격리 운영 설정 API에 위험한 안내 신고를 제출한 후 실제 접수 표시와 DB의 어시스턴트 메시지에 연결된 신고 한 건을 대조했다.
- 두 번째 질문의 독립적인 신고 버튼과 이전 답변의 접수 표시가 유지됐다. 임시 시뮬레이터를 삭제하고 존재하지 않음을 확인했다. 당시 iOS 다크 모드와 오류·한도 초과 재시도는 후속 검증 대상으로 남겼다. [실행 결과](../.local/ios-release/answer-report-ios.JqR75Cy3/result.json) · [신고 접수](../.local/ios-release/answer-report-ios.JqR75Cy3/resume4-results/screenshots/10-receipt.png) · [이전 답변 접수 표시](../.local/ios-release/answer-report-ios.JqR75Cy3/resume7-results/screenshots/14-previous-receipt.png)

### 2026-12-31 AI 답변 신고 재시도

- iPhone SE 3세대·iOS 27.2·375pt 시뮬레이터에서 라이트→다크→라이트를 전환했다. 접근성 계층에서 기타 사유의 선택과 나머지 세 사유의 미선택 상태를 확인했다.
- API를 중단해 실패 안내와 재시도 버튼을 확인하고 복구 뒤 접수했다. 후속 질문의 서버 오류를 수정한 뒤 새 대화에서 두 질문에 답변을 받았다. 분당 1건 설정에서 두 번째 신고는 약 43초 대기 안내를 표시했고, 대기 후 재시도에서 접수됐다. 임시 기기를 삭제했다. [실행 결과](../.local/ios-release/report-retry.zJOfZzP4/result.json)
- VoiceOver 음성 낭독은 별도 실기기 검증으로 남겼다.

### 2027-01-01 iOS 앱 식별자와 무서명 Archive

- `46bf92b`에 앱 설정을 반영한 격리 사본으로 Expo 프로젝트를 생성했다. 첫 빌드는 `plutil` 출력 경로 누락으로 격리 사본의 Info.plist가 덮어써져 실패했다. 프로젝트와 Pods를 다시 생성하고 plist 검사 후 [재빌드](../.local/ios-release/app-01.UEeCDMYL/Verified.log)했다.
- Xcode 27.3에서 iPhone·iPad ARM64 Release Archive를 생성했다. 실제 앱의 Bundle ID `com.seraph.manuals`, 버전 `0.1.0`, 빌드 `1`, 최소 iOS 16.4, ExpoFileSystem, 개인정보 매니페스트 11개, Mach-O 9개와 미해결 `@rpath` 참조 0개를 확인했다.
- [검증용 Archive](../.local/ios-release/app-01.UEeCDMYL/Seraph-Verified.xcarchive/)는 무서명이며 API 주소는 `http://127.0.0.1:4783`이다. 실기기 시험용 주소와 운영 HTTPS 주소는 해당 빌드 시 각각 지정한다. Apple 약관 동의와 기기 연결 후 서명·설치·검증을 이어간다.

### 2027-01-02 앱 아이콘 포함 기기용 Archive

- `203a042`의 앱 소스와 브랜드 아이콘으로 Xcode 27.3의 무서명 ARM64 Release Archive를 만들었다. iPhone과 iPad용 아이콘 파일, `com.seraph.manuals`, 버전 0.1.0, 빌드 1, 최소 iOS 16.4, ExpoFileSystem, Mach-O 9개, 미해결 `@rpath` 0개와 개인정보 매니페스트 11개를 확인했다.
- 오프라인 설치에 필요한 패키지 한 건이 캐시에 없어 기존 격리 빌드에서 잠금 파일과 의존성 목록이 같은 설치본을 복사했다. 앱 소스는 Git과 대조했다. [기기용 Archive](../.local/ios-release/app-04-refresh.GYG73IbE/Seraph-Brand.xcarchive/) · [빌드 로그](../.local/ios-release/app-04-refresh.GYG73IbE/Brand.log) · [검증 결과](../.local/ios-release/app-04-refresh.GYG73IbE/brand-check.log)
- 검증용 API 주소는 `http://127.0.0.1:4783`이다. 약관 동의와 서명, 기기 테스트 및 운영 HTTPS 주소 확정 후 제출용으로 다시 빌드한다.

## 2. Mac 개발 환경

1. 지원되는 Xcode 설치 및 최초 실행.
2. 라이선스·추가 플랫폼 구성요소 설치.
3. Command Line Tools가 실제 Xcode 경로를 가리키는지 확인.
4. 저장소와 같은 Node/npm 설치.
5. 프로젝트 요구에 맞는 Ruby/CocoaPods 환경 준비.
6. Git에서 특정 commit checkout, npm ci.
7. Apple 계정 로그인·Team 접근 확인.

macOS terminal:

```bash
xcodebuild -version
xcode-select -p
node --version
npm --version
pod --version
npm ci
npm run check
```

toolchain 버전을 기록한다. 원인을 모른 채 Ruby·Pods를 전역 최신 버전으로 교체하지 않는다. 권한 문제 때문에 sudo pod install을 반복하지 않는다.

## 3. 앱 식별자와 버전

영구 Bundle ID `com.seraph.manuals`와 빌드 번호 `1`을 [app.json](../app.json)에 반영했다. [최신 기기용 검증](#2027-01-01-ios-앱-식별자와-무서명-archive)에서 버전 `0.1.0`을 확인했다.

```json
{
  "expo": {
    "version": "<PUBLIC_VERSION>",
    "ios": {
      "bundleIdentifier": "com.seraph.manuals",
      "buildNumber": "1"
    }
  }
}
```

bundle ID·Team·App Store Connect 앱이 서로 일치해야 한다. 공개 버전과 내부 buildNumber를 구분하며 업로드 이력과 충돌하지 않게 증가시킨다. eas.json의 autoIncrement가 로컬 Xcode Archive의 버전을 관리한다고 가정하지 않는다.

## 4. 네이티브 프로젝트 생성

맥북 터미널의 저장소 루트에서 실제 HTTPS API 주소를 지정한 뒤 생성한다. 초기 설치 시험은 접근을 제한한 staging 주소를 사용한다. 스토어 제출용 빌드의 API 주소는 [공개 전 검증](05-네트워크와HTTPS.md#7-공개-검증)을 통과한 운영 주소로 바꾼다.

```bash
export EXPO_PUBLIC_API_URL='https://<API_HOST>'
npm run check:release-api
npx expo prebuild --platform ios
```

생성된 `.xcworkspace` 이름을 확인한다. CocoaPods 프로젝트라면 `.xcodeproj` 대신 workspace를 연다. 필요하면 ios 디렉터리에서 프로젝트에 맞는 pod install 절차를 수행한다.

생성된 앱 타깃의 Release Build Settings에서 Base SDK와 iOS Deployment Target을 확인한다. Xcode 버전, 사용한 SDK, 앱이 지원하는 최소 iOS 버전을 각각 기록한다.

Android와 마찬가지로 generated native 관리 정책을 정한다. prebuild --clean으로 수동 signing·entitlement 수정이 사라질 수 있다. 재현 가능한 app config/plugin 또는 native 버전 관리를 선택한다.

## 5. Signing 준비

처음에는 Xcode의 Signing & Capabilities에서 실제 Team으로 수동 확인한다.

- bundle identifier 일치
- 필요한 capability만 활성화
- 개발 실기기용 서명과 App Store 배포용 서명 구분
- 인증서·private key·provisioning profile 관계 확인
- profile 만료일·인증서 만료일 기록
- 자동 서명 사용 여부와 나중의 CI 인증 방식 기록

인증서 파일만 있고 private key가 없으면 다른 Mac에서 서명할 수 없다. 배포 인증서/private key export와 복구 사본을 보호한다. Apple ID 암호를 문서나 CI YAML에 적지 않는다. API key를 사용할 경우 Team 권한과 필요 최소 역할을 확인한다.

## 6. 실기기 개발 테스트

1. iPhone 연결·기기 신뢰·필요한 Developer Mode 설정.
2. Xcode에서 해당 기기를 선택해 실행.
3. 개발 모드에서 API·검색·채팅·링크 확인.
4. 앱 권한 요청이 실제 기능과 맞는지 확인.
5. 릴리스 테스트는 별도로 수행한다.

iOS simulator 성공만으로 실기기·서명·스토어 준비가 끝나지 않는다.

## 7. Release Archive

1. 실제 API URL로 빌드 환경변수 설정이 반영되는지 확인한다.
2. Xcode Scheme의 Archive 구성이 Release인지 확인한다.
3. 앱 version/buildNumber와 release notes를 확정한다.
4. 시뮬레이터가 아닌 배포용 device destination 선택.
5. Product → Archive 실행.
6. Organizer에서 validation·서명·bundle ID 확인.
7. Distribute App → App Store Connect 흐름으로 업로드.
8. 처리 완료 후 App Store Connect에서 build를 확인한다.

터미널 환경변수가 GUI에서 실행된 Xcode에 자동 전달되지 않을 수 있다. Archive build script가 보는 EXPO_PUBLIC_API_URL을 별도로 설정하고 최종 앱의 실제 요청 주소를 검증한다. 비밀값은 앱 bundle에 넣지 않는다.

저장소 루트에서 `APP_PATH`에 Archive의 `Products/Applications` 아래 실제 앱 디렉터리를 지정하고 `EXPO_PUBLIC_API_URL`에 빌드에 사용한 주소를 지정한다.

```bash
npm run check:release-api -- --bundle "${APP_PATH:?앱 경로 필요}/main.jsbundle"
```

CLI 자동화는 맥북에서 실행한다. `SERAPH_IOS_WORKSPACE`, `SERAPH_IOS_SCHEME`, `SERAPH_IOS_ARCHIVE`에 workspace 경로, scheme 이름, 보호된 Archive 출력 경로를 지정한다.

```bash
xcodebuild \
  -workspace "${SERAPH_IOS_WORKSPACE:?Set the workspace path}" \
  -scheme "${SERAPH_IOS_SCHEME:?Set the scheme name}" \
  -configuration Release \
  -destination 'generic/platform=iOS' \
  -archivePath "${SERAPH_IOS_ARCHIVE:?Set the archive path}" \
  archive
```

workspace·scheme은 생성된 프로젝트에서 확인한다. exportArchive에 필요한 ExportOptions.plist·signing 방식은 실제 Xcode 버전에 맞춰 작성한다. 예시 명령 하나가 업로드까지 자동 처리하는 것은 아니다.

## 8. TestFlight

- App Store Connect 앱에 빌드를 연결.
- 수출 규정·암호화 질문에 실제 기능 기준으로 답변.
- 내부 테스터부터 설치.
- 외부 테스트가 필요하면 해당 심사 절차 진행.
- Metro를 끄고 TestFlight 설치본에서 LTE/와이파이 검증.
- API 중단·TLS 오류·빈 검색·업데이트·백그라운드 복귀 테스트.
- crash와 feedback을 수집하고 수정 build 업로드.

실기기가 없으면 실기기 항목은 미완료로 남긴다. simulator 결과로 대체 체크하지 않는다.

## 9. 스토어 정보와 심사

| 항목 | 준비할 정보와 파일 | 세라프 현재 상태 |
| --- | --- | --- |
| 계정 | 활성 Apple Developer Program, 개인·조직 유형, 판매자 표시명, Team ID, App Store Connect 등록·업로드 권한. 가입이 필요한 경우 Apple 계정의 이중 인증과 개인·조직 확인 자료. 한국 소재 개발자는 계정 유형에 맞는 공개 연락처와 해당되는 사업자 정보를 확인한다. | 사용자가 가입 완료와 기존 세라프 앱 레코드가 없음을 확인했다. 세라프에서 사용할 Team과 역할을 확인한다. [가입 요건](https://developer.apple.com/help/account/membership/program-enrollment/) · [한국 규정 준수 정보](https://developer.apple.com/kr/help/app-store-connect/manage-compliance-information/manage-korea-compliance-information/) |
| 앱 등록과 서명 | 표시 이름, 기본 언어, 영구 Bundle ID, 내부 SKU, 가격·배포 국가, Xcode Team, 배포 인증서와 연결된 개인 키, App Store 프로비저닝 프로파일, 공개 버전과 고유 빌드 번호 | 저장소 표시 이름은 세라프, 공개 버전은 `0.1.0`, Bundle ID는 `com.seraph.manuals`로 확정했다. SKU·최초 제출 버전·프로비저닝 검증은 대기 중이다. [앱 레코드 추가](https://developer.apple.com/help/app-store-connect/create-an-app-record/add-a-new-app/) · [배포 프로파일](https://developer.apple.com/help/account/provisioning-profiles/create-an-app-store-provisioning-profile/) |
| 스토어 페이지 | 이름, 부제, 설명, 검색 키워드, 카테고리, 앱 아이콘 원본(1024×1024 PNG), 지원 기기 크기의 실제 스크린샷. iPad 지원 시 해당 이미지도 준비한다. | [아이콘 원본](../assets/brand/icon.png)과 [한국어 소개 초안](09-Android출시.md#한국어-스토어-소개-초안)을 준비했다. [iPhone·iPad 화면 초안](#iphone과-ipad-화면-초안)을 준비했다. 최종 배포본 확인 대기. [App Store Connect 입력 항목](https://developer.apple.com/help/app-store-connect/reference/app-information/required-localizable-and-editable-properties) · [스크린샷 규격](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/) · [Expo 아이콘 설정](https://docs.expo.dev/versions/latest/config/app/#icon) |
| URL과 개인정보 | 운영 API HTTPS 주소, 공개 지원 URL, 앱에서도 열리는 개인정보처리방침 URL, 채팅·세션 보관과 삭제 절차, 실제 App Privacy 응답, Archive의 SDK privacy manifest·required reason API 검증 | 운영 URL·보관 기간·삭제 절차 대기. 질문·답변·출처·세션은 서버에 저장된다. [App Privacy 신고](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy/) · [채팅 저장 경로](../backend/src/server.ts#L2758) |
| 심사 | 담당자 연락처, 모델 검색→설명서→질문→출처 확인 경로, 연령 등급, 설명서 표시·인용 권리, 암호화·수출 규정 응답. 접근이 제한되는 기능에는 심사용 계정 또는 Apple이 허용하는 접근 수단을 준비한다. | 검색과 채팅에 로그인 화면은 없다. 운영 접근성·권리·암호화 응답은 제출 전에 확인한다. [Apple 심사 지침](https://developer.apple.com/app-store/review/guidelines/) |

[스토어 개인정보 신고 점검](08-보안모니터링백업.md#스토어-개인정보-신고-점검)에서 실제 수집 항목과 미확정 정보를 확인한다.

Gemini를 쓰는 배포 환경에서는 질문 원문이 임베딩에 전달되고, 답변 생성에는 질문과 검색된 설명서 근거가 전달된다. 사용자 개인정보가 제3자 AI로 전달될 수 있는 흐름을 첫 전송 전에 알리고 명시적 동의를 받는다. 채팅에서 Google Gemini 전송 내용을 안내하고 동의·철회 버튼을 제공한다. 서버는 동의한 요청에만 Gemini 호출을 허용한다. 운영 환경의 처리 방식이 정해지면 App Privacy 신고와 심사 안내에 반영한다. [AI 데이터 흐름](06-로컬AI와데이터.md) · [Apple 심사 지침 5.1.2](https://developer.apple.com/app-store/review/guidelines/#data-use-and-sharing)

최근 질문한 설명서 목록은 기기 저장소에 설명서·판본 식별자, 표시 이름과 선택한 모델 별칭을 보관하고 앱의 **기록 지우기**로 삭제한다. [최근 설명서 동작](../docs/frontend.md#5-api와-정적-카탈로그)

심사 기간에 운영 HTTPS API가 접근 가능한 상태인지 확인한다. 외부 공개 전 [접근 제어·세션 격리 검증](08-보안모니터링백업.md#공개-전-통과-기준)을 완료하고, 운영 DB에 표시·인용 권리가 확인된 설명서만 제공되는지 확인한다.

### iPhone과 iPad 화면 초안

2027-01-02에 iOS 27.2의 iPhone 17 Pro Max와 iPad Pro 13형 M5 시뮬레이터에서 [심사 확인 경로](09-Android출시.md#한국어-스토어-소개-초안)를 실행했다. `.local/store-review.sJWxq49r/iphone/`에 1320×2868, `.local/store-review.sJWxq49r/ipad/`에 2064×2752 화면을 각각 PNG 5장으로 보관했다. [Apple 스크린샷 규격](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/)

1. 홈에서 제품 검색
2. Pico 2 W 검색 결과
3. 사용 안내와 한국어 판본 `743d086`
4. 내장 LED 질문과 `WL_GPIO0` 답변
5. 근거 발췌와 제작자·라이선스 표시

시뮬레이터용 Release 빌드에 수정한 JS 번들을 적용했다. 최종 스크린샷은 서명한 배포본과 운영 HTTPS API에서 같은 판본과 답변이 제공되는지 확인하고 확정한다.

## 10. Mac CI runner로 이전

수동 Archive·업로드가 성공한 뒤 다음을 진행한다.

1. 전용 macOS 사용자·러너 label 등록.
2. checkout·Node·Pods·Xcode 버전 고정.
3. 작업용 임시 keychain 생성·필요 인증서만 주입.
4. provisioning profile·업로드 키 최소 권한 주입.
5. Archive→검증→업로드→결과 보관.
6. 작업 종료 후 임시 keychain·profile·민감 파일 정리.
7. 서명 secret이 있는 runner에 신뢰되지 않는 코드 실행 금지.

자동 서명인지 수동 profile 관리인지 정해 한 경로로 재현한다. CI 실패 원인을 해결한다고 인증서 검증·서명 검사를 끄지 않는다.

## 문제 해결

| 증상 | 확인 |
| --- | --- |
| Signing 실패 | Team·bundle ID·certificate private key·profile |
| Archive destination 없음 | Xcode 플랫폼 설치·device 대상 |
| Pods build 실패 | Expo native 호환·lockfile·Xcode·Ruby |
| TestFlight API 실패 | Archive 환경변수·TLS 체인·API 공개 상태 |
| 업로드 거부 | build 중복·SDK 요구·심볼·서명 오류 |
| 심사 중 접속 실패 | Windows 절전·공인 IP 변경·인증서·백엔드 |

## 완료 조건

- [x] MacBook 보유 확인
- [x] 보유 MacBook의 macOS·Xcode 호환성 확인 및 설치
- [ ] 자체 장비 Release Archive·서명 성공
- [ ] 제출용 Archive의 Xcode·Base SDK·iOS Deployment Target 확인
- [ ] 서명 자산 복구 가능
- [ ] TestFlight 실기기·Metro 없는 실행 성공
- [ ] 실제 동작에 맞는 privacy·스토어 정보
- [ ] 심사·공개 후 설치본 확인
- [ ] 같은 Mac CI에서 다음 버전 재현

참고: [Expo 로컬 릴리스 빌드](https://docs.expo.dev/guides/local-app-production/), [Apple 빌드 업로드](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/), [App Privacy](https://developer.apple.com/app-store/app-privacy-details/), [Apple 제출 요건](https://developer.apple.com/support/upcoming-requirements/).
