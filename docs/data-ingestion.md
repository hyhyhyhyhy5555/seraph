# 세라프 데이터 수집 파이프라인

설명서의 출처와 권리를 확인하고, 페이지·섹션·청크를 저장한 뒤 검색용 임베딩을 만듭니다.

## 수집과 적재 흐름

새로 찾았거나 받은 설명서는 [인벤토리의 새 후보 기록](data/manual-inventory.md#새-후보-기록)에 한 판본당 한 행으로 기록합니다. 제조사·모델과 공식 URL 또는 받은 파일명부터 적고, 같은 행에서 권리와 추출 결과를 갱신합니다. 개발 DB에 적재하면 같은 인벤토리의 해당 카테고리에 판본과 임베딩 상태를 기록하고, `npm run inventory:manuals -- --write`로 [개발 DB 집계](data/manual-inventory.md#개발-db-집계)를 갱신합니다.

[말단 분류 집계](data/manual-inventory.md#공개-질문이-가능한-설명서가-없는-말단-분류)에서 미등록 분류와 등록 자료의 공개 질문 대기 분류를 확인합니다. [분류별 설명서 집계](data/manual-inventory.md#분류별-설명서-집계)에서 상위 분류를 포함한 현황도 볼 수 있습니다. 상위 분류는 직계 설명서와 모든 하위 분류를 합산하며, 하나의 설명서에 판본이 여러 개 있어도 한 번만 계산합니다.

```mermaid
flowchart TD
    A[외부 소스 등록] --> B[카테고리 메타데이터 수집]
    B --> C[후보 매니페스트 적재]
    C --> D[매핑이 확인된 후보의 메타데이터 등록]
    D --> E[권리 확인]
    U[사용자가 제공한 문서의 권리 확인] --> F[PDF 또는 텍스트 매니페스트 적재]
    E --> F
    F --> G[판본·페이지·섹션·청크 저장]
    G --> H[대기 청크 임베딩]
```

## 출처와 권리

- 외부 소스는 `source_sites`에서 관리합니다. Manuall의 초기 설정은 `metadata_only`, `needs_permission`입니다. 이 단계에서는 카테고리와 URL 후보의 메타데이터만 등록합니다.
- 제3자 본문을 적재하려면 매니페스트의 `rightsStatus`와 등록된 소스의 권리 상태가 각각 `allowed` 또는 `licensed`여야 합니다. 각 항목에 원 출처인 `sourceUrl`을 적고 실행 시 등록된 이름을 `--source`로 지정합니다. 수집 대장의 증빙을 기준으로 본문 저장·검색, 공개 답변·인용, 외부 AI 전송의 허용 범위를 각각 확인합니다.
- 사용자가 권리를 확인해 제공한 자료는 `rightsStatus: "user_provided"`로 적재할 수 있습니다. 등록된 외부 소스 이름은 선택 사항입니다.
- 특정 장치에서만 유효한 절차는 `revisionMetadata.requiresExplicitSelection: true`로 등록합니다. 설명서·판본을 선택하거나 질문에서 등록 모델을 확인한 경우에만 해당 판본을 검색합니다. 한 PDF에서 제품마다 별도 설명서를 만들 때는 각 제품의 `sourceUrl`과 소스의 `baseUrl`에 동일한 쪽 링크를 쓰고 원본 해시를 대조합니다. [급식용 커피 추출기 예시](../backend/examples/manual-tm-10-412-coffee-urn.json)
- 소스의 권리 상태 변경은 `source_rights_events`에 기록합니다. `allowed` 또는 `licensed` 변경에는 `licenseUrl` 또는 `permissionDocumentUrl`이 필요합니다. 호스트에서 `NODE_ENV=development npm run backend:dev`로 개발 API를 실행하고 같은 호스트에서 `127.0.0.1`로 직접 호출합니다. Compose와 K3s의 운영 예시는 `NODE_ENV=production`으로 실행하므로 권리 변경 경로가 `404`를 반환합니다. [권리 변경 API](backend-api.md#patch-apisource-sitesidrights)

### 공식 출처 일괄 등록

수집 대장에 기록한 공식 출처를 JSON 배열이나 JSONL로 준비합니다. 각 항목에 `name`과 `baseUrl`을 적습니다. `ownerName`, `robotsTxtUrl`, `termsUrl`, `contactUrl`, `notes`도 함께 기록할 수 있습니다. `baseUrl`에는 공개 제조사 페이지의 실제 주소를 사용합니다. 끝의 슬래시나 `#` 구간까지 입력 표기 그대로 저장하고 대조합니다. [등록 입력 예시](../backend/examples/manual-sources.sample.json)

`DATABASE_URL` 또는 `PGHOST`·`PGPORT`·`PGDATABASE`가 대상 개발 DB에 연결되는지 확인하고 미리보기를 실행합니다.

```sh
npm run --silent register:manual-sources -- --file=backend/examples/manual-sources.sample.json
```

미리보기 결과에서 이름과 URL을 확인한 뒤 적용합니다.

```sh
npm run --silent register:manual-sources -- --file=backend/examples/manual-sources.sample.json --apply
```

미리보기는 등록 후보와 기존 소스를 읽기 전용으로 확인합니다. `--apply`는 새 소스를 `metadata_only`와 `needs_permission`으로 등록합니다. 이름·URL·권리자가 같은 기존 소스는 그 ID와 현재 권리 상태를 반환합니다. 이름이나 URL이 다른 소스와 충돌하면 일괄 등록이 취소됩니다. 원문을 내려받기 전에 권리 범위를 확인하고, 등록 결과의 `id`를 기존 권리 변경 API에 사용합니다. [권리 변경 API](backend-api.md#patch-apisource-sitesidrights)

## 접수된 설명서 요청 검토

검색 결과에서 찾는 제품이 없거나, 채팅의 제품 검색 결과 또는 제시된 설명서 중 맞는 제품이 없으면 설명서 요청을 열 수 있습니다. 요청 양식에는 제품 정보를 입력합니다. 접수하면 `manual_requests`에 `open`으로 저장되고, 채팅에서 연 양식은 원래 대화로 돌아갈 수 있습니다. 접수한 기기나 브라우저의 **설명서 요청 내역**에서 상태를 확인하고 대기 중인 요청의 제조사·모델명을 보완합니다.

운영자는 저장소 루트에서 대상 DB 연결을 설정하고 대기 요청을 확인합니다.

```sh
npm run --silent inventory:requests
```

같은 제조사·모델의 `open`·`searching` 요청을 묶어 한 번에 최대 50개를 JSON으로 출력합니다. 대소문자, 띄어쓰기, 전각 표기를 정규화하고 `500+`처럼 모델을 구분하는 기호를 보존합니다. 출력에는 대표 요청 ID, 제품 정보, 건수, 최초 접수 시각과 일치한 설명서 ID가 들어갑니다. 수집 또는 판본 검토가 필요한 묶음은 요청이 많은 순으로 확인합니다. 다음 50개는 `npm run --silent inventory:requests -- --offset 50`으로 조회합니다.

| `status` | 검토할 내용 |
| --- | --- |
| `missing` | 제조사와 모델이 정확히 일치하는 설명서를 찾습니다. 공식 출처와 이용 범위를 확인해 [수집 후보 표](data/manual-inventory.md#수집-후보와-권리-검토)에 기록합니다. |
| `pending` | 연결된 설명서의 권리, 판본 처리 상태와 청크를 확인합니다. |
| `ambiguous` | 같은 제조사와 모델로 찾은 설명서가 여러 개입니다. 적용 모델과 판본을 확인합니다. |
| `needs_details` | 제조사 또는 모델 정보가 부족합니다. 제품명을 바탕으로 공식 모델을 확인하고 접수자의 정보 보완 후 대기 목록을 다시 조회합니다. |
| `ready` | 정확히 연결된 설명서 한 건에 공개 질문이 가능한 판본이 있습니다. |

공식 원문을 적재한 뒤 다시 조회합니다. `ready` 묶음과 연결된 설명서를 확인하고 출력의 `requestId`와 `manualId`를 각각 `request_id`와 `manual_id`에 넣어 등록 처리를 합니다. 실행 시 권리와 판본 조건을 다시 확인하고 이 묶음의 대기 요청만 `added`로 바꾸면서 설명서 ID를 연결합니다.

```sh
npm run --silent inventory:requests -- --mark-added "$request_id" "$manual_id"
```

등록 뒤 접수자는 요청 내역에서 해당 모델의 판본으로 질문할 수 있습니다. 상태 조회 시점에도 공개 권리와 청크를 확인하고, 이용할 수 있는 판본이 있을 때만 채팅 링크를 제공합니다. [접수 상태 조회](backend-api.md#get-apimanual-requestsid) · [제품 정보 보완](backend-api.md#patch-apimanual-requestsid)

## 실행 환경

아래 명령은 저장소 루트의 터미널에서 실행합니다. 재현 검증에는 별도의 개발 DB를 사용합니다. 이 문서의 `--dry-run`은 각 명령이 처리할 대상을 확인하는 옵션으로, DB 연결이 필요하며 수집 작업 이력을 남깁니다.

`--file`은 매니페스트 경로입니다. JSON은 항목 배열로, JSONL은 줄마다 JSON 객체 하나로 작성합니다.

### 카테고리 수집

`manuall.ts`는 Manuall 소스의 수집 정책이 `metadata_only`일 때 카테고리 메타데이터를 조회합니다. 차단되면 해당 작업을 `blocked`로 기록합니다.

```bash
npm run import:manuall:categories:dry
npm run import:manuall:categories
```

### 설명서 후보 적재·승격

`manualCandidates.ts`는 후보 매니페스트를 읽어 `manual_import_candidates`에 URL과 메타데이터를 등록합니다. `promoteManualCandidates.ts`는 기본적으로 `discovered` 후보를 최대 100개 조회합니다. 상태는 `--status`, 조회 개수는 `--limit`으로 바꿀 수 있습니다. 조회 한도는 최대 1,000개입니다.

```bash
npm run import:manual-candidates -- --source="Manuall KR" --file=backend/examples/manual-candidates.sample.json --dry-run
npm run import:manual-candidates:promote -- --source="Manuall KR" --dry-run
```

소스가 차단됐으면 작업을 중단합니다. 차단된 후보와 `confirmed` 카테고리 매핑을 찾지 못한 후보는 승격 대상에서 빠집니다. 승격 시 `manuals`에 메타데이터를 적재하며 새 설명서의 적재 상태는 `pending`입니다. 실제 쓰기 전에 처리 대상과 메타데이터를 확인한 뒤 `--dry-run`을 빼고 실행합니다.

### 텍스트 적재

`manualText.ts`는 매니페스트의 페이지별 본문을 읽고 설명서와 판본, 페이지, 섹션, 청크, 적용 모델을 트랜잭션으로 저장합니다.

여러 모델이 한 판본을 쓰는 PDF와 텍스트 매니페스트에는 `applicableModels`에 검색용 표기를 함께 등록합니다. 상세 화면에 보여 줄 대표 모델명은 모델당 하나씩 `revisionMetadata.chatModelOptions`에 원하는 순서로 넣습니다. 각 값은 해당 판본의 `applicableModels`에 있어야 합니다. [Touch Display 2 매니페스트](../backend/examples/manual-raspberry-pi-touch-display-2.json)

```bash
npm run import:manual-text -- --file=backend/examples/manual-text.sample.json --dry-run
```

웹 설명서에 쪽수가 없으면 `pages`를 빈 배열로 두고 `pageCount`를 생략합니다. `chunks`의 각 항목을 `sections`의 `sectionKey`와 연결하고 양쪽의 쪽 번호 필드를 비웁니다. `sections[].metadata.sourceUrl`에는 원문 섹션 링크를 넣습니다. [Raspberry Pi 5 매니페스트](../backend/examples/manual-raspberry-pi-5.json)

웹 원문의 열람 사본을 보존하는 판본은 `revisionMetadata.sourceDocuments` 배열에 각 페이지의 `sourceUrl`, 저장소 루트 기준 `.local/` 경로 `localSnapshot`, 원본 `sha256`을 기록합니다. 대표 원문의 `sourceDocumentSha256`과 구간의 `metadata.sourceDocumentSha256`은 해당 페이지의 해시를 사용합니다. 이 배열을 선언한 매니페스트는 개별 텍스트 적재와 승인 일괄 적재 모두 DB 접근 전에 사본 존재 여부, SHA-256, 대표·구간 출처 대응을 확인합니다. 누락·변경·잘못된 경로가 있으면 적재를 중단합니다. [Librem 11 매니페스트](../backend/examples/manual-purism-librem-11.json)

과거 판본의 원문을 다시 확인한 경우 `revisionMetadata.sourceReview`에 재검토일 `reviewedAt`과 사본 목록 `documents`를 기록합니다. 날짜는 YYYY-MM-DD 형식이며 각 항목은 `sourceDocuments`와 같은 구조입니다. `npm run inventory:manuals -- --audit --snapshots`가 재검토 사본의 해시와 출처를 검사합니다. 과거 원문 해시가 없는 경우에도 재검토 사본을 기록할 수 있습니다. [Librem 16 매니페스트](../backend/examples/manual-purism-librem-16.json)

Raspberry Pi 5 시작 안내는 커밋 `743d086`의 전원 공급과 Imager 설치 두 섹션을 한국어로 요약했습니다. `Raspberry Pi 5 Getting started` 소스에 이 범위와 CC BY-SA 4.0 증빙을 등록한 뒤 적재합니다. [제조사 라이선스](https://www.raspberrypi.com/licensing/) · [전원 공급](https://www.raspberrypi.com/documentation/computers/getting-started.html#power) · [Imager 설치](https://www.raspberrypi.com/documentation/computers/getting-started.html#imager-install)

```bash
npm run import:manual-text -- --source='Raspberry Pi 5 Getting started' --file=backend/examples/manual-raspberry-pi-5.json --dry-run
npm run import:manual-text -- --source='Raspberry Pi 5 Getting started' --file=backend/examples/manual-raspberry-pi-5.json
```

#### 승인된 텍스트 판본 일괄 적재

[수집 대장](data/manual-inventory.md#새-후보-기록)에서 권리와 원문을 확인한 텍스트와 PDF 판본을 한 작업 목록에 모을 수 있습니다. [작업 목록 예시](../backend/examples/manual-text-batch.sample.json)는 `sourceName`과 `manifestPath`의 입력 형식을 보여 줍니다. 각 `manifestPath`는 작업 목록 파일을 기준으로 해석하며 매니페스트는 JSON 배열 또는 JSONL로 작성합니다. 출처 URL은 등록된 `baseUrl`과 일치해야 하고 판본마다 `revisionKey`를 지정합니다. 출처는 본문 적재가 승인된 상태여야 합니다.

기본 실행은 목록, 출처 권리·적재 정책, 카테고리와 판본 상태를 읽기 전용으로 확인합니다. 결과에서 신규 적재 `import`와 동일한 판본 재사용 `reuse`를 확인할 수 있습니다. 문제가 있는 항목이 있으면 적용 전에 알려 줍니다.

```sh
npm run --silent import:manual-text:batch -- --file=.local/manuals/approved-batch.json
```

로컬 임베딩 모델과 고정 digest를 설정한 뒤 적용합니다. 새 판본을 하나씩 적재하고 각 판본의 로컬 임베딩을 끝까지 채웁니다. 중간에 실패하면 원인을 해결하고 같은 목록을 다시 실행합니다. 이전에 적재한 판본을 재사용하고 내용 해시가 일치하는 벡터를 건너뜁니다.

```sh
npm run --silent import:manual-text:batch -- --file=.local/manuals/approved-batch.json --apply
```

기존 판본에 일괄 적재의 확인 기록이 없거나 입력 내용이 다르면 해당 목록의 적용을 중단합니다. 개정판을 등록할 때는 새 판본 키를 지정합니다. 적용이 끝나면 [개발 DB 집계](data/manual-inventory.md#개발-db-집계)를 갱신합니다.

##### PDF를 같은 목록에 추가

PDF 항목은 `kind`를 `pdf`로 지정합니다. `kind`를 생략하면 텍스트 매니페스트로 읽습니다. 아래는 `.local/manuals/approved-batch.json`에서 두 형식을 함께 쓰는 예시입니다.

```json
[
  {
    "sourceName": "Raspberry Pi Pico 2 사용 안내",
    "manifestPath": "../../backend/examples/manual-raspberry-pi-pico-2-series.json"
  },
  {
    "sourceName": "Purism Librem 5 빠른 시작 설명서",
    "manifestPath": "../../backend/examples/manual-purism-librem-5.json",
    "kind": "pdf"
  }
]
```

PDF 원본은 [PDF 적재](#pdf-적재)의 매니페스트 형식으로 준비합니다. `pdfPath`는 저장소 루트에서 실행할 때의 상대 경로나 절대 경로입니다. `expectedSha256`에는 검토한 원본의 SHA-256을 지정합니다. `shasum -a 256`으로 확인할 수 있습니다. 미리보기는 해시와 추출 품질을 확인하고 물리 쪽수와 예상 청크 수를 표시합니다. OCR이 필요한 파일은 OCR 결과의 쪽 대응과 이용 범위를 확인해 매니페스트를 갱신한 뒤 같은 목록으로 다시 검증합니다.

목록 내에 중복된 PDF 해시가 있거나 DB에서 다른 출처·판본·언어에 해당 해시가 등록돼 있으면 적용 전에 중단합니다. 과거 개별 명령으로 등록해 일괄 적재 확인 기록이 없는 PDF도 충돌로 표시됩니다. 새 PDF 개정판에는 새 해시와 판본 키를 지정합니다. 동일 파일의 주석이나 적재 내용을 수정할 때는 변경 범위와 임베딩 재처리를 확인한 뒤 개별 PDF 적재 절차를 사용합니다. 위 예시의 기존 판본을 확인하려면 미리보기를 실행하고, 신규 승인 판본은 같은 형식으로 목록에 추가합니다. [원본 파일과 판본 관리](data/manual-inventory.md#수집-후보와-권리-검토)

##### Pico와 Arduino 개발 보드

Raspberry Pi Pico 1세대와 Pico 2의 본문은 공식 웹 문서의 Git 판본 `743d086`, Arduino UNO R4 Minima와 Nano ESP32의 본문은 `0a68951`에서 한국어로 요약했습니다. 출처 등록 시 매니페스트의 `title`을 소스 이름으로, `sourceUrl`을 `baseUrl`로 사용합니다. 권리 승인 후 `manual-text-batch.sample.json`의 4개 판본을 적재하고 로컬 임베딩합니다. [작업 목록 예시](../backend/examples/manual-text-batch.sample.json) · [설명서 수집 대장](data/manual-inventory.md#3-컴퓨터주변기기) · [Raspberry Pi 온라인 문서 라이선스](https://www.raspberrypi.com/licensing/#document-licensing) · [Arduino 고정 판본 라이선스](https://github.com/arduino/docs-content/blob/0a689519abe90189ab3fcf445684357e7fdff92e/CONTRIBUTING.md#L114-L119)

##### OpenFlexure 현미경

`017` 마이그레이션으로 현미경(`digital-mobile/microscope`) 분류를 등록합니다. OpenFlexure handbook의 Git `3c1b7b4`, 하드웨어 `v7.0.0-beta5`, 서버 `v3.0.0-beta1` 기준의 한국어 요약 12개 구간을 준비했습니다. 출처 등록 이름은 `OpenFlexure Microscope 사용 안내`이고 `baseUrl`은 매니페스트의 `sourceUrl`과 동일합니다. 권리 승인 후 작업 목록에서 다음 항목을 사용해 로컬 모델로 적재합니다. [매니페스트](../backend/examples/manual-openflexure-microscope.json) · [인벤토리](data/manual-inventory.md#24-현미경) · [고정 원문과 라이선스](https://gitlab.com/openflexure/microscope-handbook/-/blob/3c1b7b40686b612c49631b9029537a81d401d45a/LICENSE)

```json
[
  {
    "sourceName": "OpenFlexure Microscope 사용 안내",
    "manifestPath": "../../backend/examples/manual-openflexure-microscope.json"
  }
]
```

##### FarmBot 정원 자동화 장비

`018` 마이그레이션으로 `garden-agriculture/automated-garden` 분류를 등록합니다. FarmBot Genesis와 Genesis XL v1.8의 Git `44e0fa2` 고정 원문에서 안전·정비·겨울 보관 등 13개 구간을 한국어로 요약했습니다. 공식 기능 문서의 CC0 정책과 고정 저장소의 MIT 라이선스를 대조해 권리 근거를 기록하고, 외부 AI 전송은 비활성화했습니다. 출처 이름은 `FarmBot Genesis와 Genesis XL v1.8 사용 안내`, `baseUrl`은 `https://genesis.farm.bot/v1.8/`입니다. 권리 승인 후 다음 매니페스트를 작업 목록에 추가해 로컬 임베딩합니다. [매니페스트](../backend/examples/manual-farmbot-genesis-v18.json) · [수집 대장](data/manual-inventory.md#51-정원-자동화-장비) · [공식 문서 정책](https://meta.farm.bot/v2026/farmbot/intro/licensing.html#documentation) · [고정 판본 라이선스](https://github.com/FarmBot-Docs/farmbot-genesis/blob/44e0fa24d4a538dfa1255a4e89308ccabf3abaeb/LICENSE)

##### OpenEnergyMonitor emonTH3

`019` 마이그레이션으로 `appliances/energy-monitor` 분류를 등록합니다. 공식 제품 저장소의 사용자 문서 Git `83aaea1`과 루트 CC BY-SA 4.0 라이선스를 확인했습니다. 공개 웹 문서 접근이 차단된 상태여서 발행자가 공개한 고정 GitHub 원문만 사용합니다. 출처 이름은 `OpenEnergyMonitor emonTH3 사용자 안내`, `baseUrl`은 [매니페스트](../backend/examples/manual-openenergymonitor-emonth3.json)의 `sourceUrl`과 동일합니다. 한국어 요약 14개 구간을 승인된 작업 목록으로 로컬 적재합니다. 전원 제한, 보고 주기, 장치 설정, 오류값과 호환성 설명의 적용 모델을 확인할 수 있습니다. [사용자 문서](https://github.com/openenergymonitor/emonTH3/blob/83aaea17f602e62477c41418b196d025abee7e7c/docs/index.rst) · [수집 대장](data/manual-inventory.md#143-에너지-모니터)

##### 보조 입력 장치와 신디사이저 모듈

Makers Making Change의 Rocket Switch Interface V1.2, Ivy Nunchuck Joystick Adapter V1.0 PDF와 Winterbloom Helium 공식 안내 Git `1cecf97`을 같은 목록으로 관리합니다. PDF는 매니페스트에 기록된 `pdfUrl`에서 확보하고 `expectedSha256`과 일치하는지 확인합니다. 각각의 `title`과 `sourceUrl`로 출처를 등록하고 CC BY-SA 4.0 이용 근거를 기록한 뒤 다음 명령으로 확인·적재합니다. [혼합 작업 목록](../backend/examples/manual-pdf-web-batch.sample.json) · [수집 대장](data/manual-inventory.md#새-후보-기록)

Rocket의 표는 반응 시간과 레벨의 증감 표현이 혼동될 수 있어 4쪽의 레벨별 시간과 3쪽의 조작 내용을 분명히 표시합니다. Ivy의 모드 설정은 마지막 전원 재시작까지, 스크롤은 마우스 모드의 사용 조건까지 포함한 쪽별 요약을 `quoteVerbatim`으로 지정합니다. PDF 열람 URL은 고정 Git 파일과 SHA-256이 일치하면서 `application/pdf`로 응답하는 주소를 사용합니다. [PDF 쪽별 요약](../backend/README.md#pdf-품질-검증)

```sh
npm run --silent import:manual-text:batch -- --file=backend/examples/manual-pdf-web-batch.sample.json
npm run --silent import:manual-text:batch -- --file=backend/examples/manual-pdf-web-batch.sample.json --apply
```

#### Raspberry Pi 키보드 컴퓨터

공식 `Keyboard computers` 웹 문서의 Git 판본 `743d086`에서 400·500·500+의 구간을 모델별로 한국어로 요약했습니다. 각 모델의 공식 구간을 별도 소스로 등록합니다. `500`과 `500+`는 별개 모델이며 `500 Plus`는 `500+`의 검색 별칭입니다. 요약은 CC BY-SA 4.0을 적용하고 로컬 모델로 처리합니다. [제조사 라이선스](https://www.raspberrypi.com/licensing/) · [고정 판본](https://github.com/raspberrypi/documentation/blob/743d086def0d86e651ec1db7666ba1e4fdcd0ce1/documentation/asciidoc/computers/keyboard-computers/intro.adoc)

| 등록명 (`--source`) | 공식 출처 | 매니페스트 |
| --- | --- | --- |
| Raspberry Pi 400 키보드 컴퓨터 사용 안내 | [400](https://www.raspberrypi.com/documentation/computers/keyboard-computers.html#rpi400) | [400](../backend/examples/manual-raspberry-pi-400.json) |
| Raspberry Pi 500 키보드 컴퓨터 사용 안내 | [500](https://www.raspberrypi.com/documentation/computers/keyboard-computers.html#rpi500) | [500](../backend/examples/manual-raspberry-pi-500.json) |
| Raspberry Pi 500+ 키보드 컴퓨터 사용 안내 | [500+](https://www.raspberrypi.com/documentation/computers/keyboard-computers.html#rpi500plus) | [500+](../backend/examples/manual-raspberry-pi-500-plus.json) |

등록한 이름으로 `import:manual-text`를 실행하고 새 판본 ID를 지정해 로컬 임베딩합니다.

#### Seeed Studio Wio Terminal

Seeed Studio Wio Terminal 시작 안내는 커밋 `448cd6d`의 컴퓨터 연결과 부트로더 진입 두 본문 섹션을 한국어로 요약했습니다. `Seeed Studio Wio Terminal Getting Started` 소스에 원문 URL과 CC BY-SA 4.0 증빙을 등록하고 [출처 권리 변경 API](backend-api.md#patch-apisource-sitesidrights)로 확인된 범위를 기록한 뒤 적재합니다. 본문과 요약은 로컬 모델로 처리합니다. [공식 라이선스](https://wiki.seeedstudio.com/License/#documents-and-images) · [고정 판본의 증빙](https://github.com/Seeed-Studio/wiki-documents/blob/448cd6db42a78cff2428a20bb9dec3fc9dbf2ed8/sites/en/docs/License.md#L40-L50)

```bash
npm run import:manual-text -- --source='Seeed Studio Wio Terminal Getting Started' --file=backend/examples/manual-wio-terminal.json --dry-run
npm run import:manual-text -- --source='Seeed Studio Wio Terminal Getting Started' --file=backend/examples/manual-wio-terminal.json
```

#### 트래커·마이크·공유기 설명서

원문 판본과 구간이 확인된 본문을 한국어로 요약했습니다. 요약에는 원 저작자, 변경 내용과 CC BY-SA 4.0을 표시합니다. 각 행의 등록명으로 `source_sites`에 원문 주소를 등록하고 권리 API로 `licensed`와 `licensed_full_text`를 적용합니다. 모든 판본은 로컬 모델로 처리합니다. [Seeed Studio 라이선스](https://wiki.seeedstudio.com/License/#documents-and-images) · [Turris 문서 라이선스](https://github.com/turris-cz/user-docs/blob/0dfa15c6d8a57a78bfa1acf0c7954cddc74c29dd/LICENSE) · [권리 API](backend-api.md#patch-apisource-sitesidrights)

| 등록명 (`--source`) | 매니페스트 |
| --- | --- |
| SenseCAP T1000 트래커 시작 안내 | [T1000-A/B](../backend/examples/manual-sensecap-t1000.json) |
| SenseCAP T1000-E Meshtastic 시작 안내 | [T1000-E](../backend/examples/manual-sensecap-t1000-e.json) |
| reSpeaker XVF3800 USB 마이크 어레이 사용 안내 | [XVF3800](../backend/examples/manual-respeaker-xvf3800.json) |
| Turris Omnia 첫 설정과 LED 밝기 안내 | [Omnia](../backend/examples/manual-turris-omnia.json) |
| Turris Omnia NG 표시등과 화면 안내 | [Omnia NG](../backend/examples/manual-turris-omnia-ng.json) |

등록 후 매니페스트와 동일한 소스 이름으로 `npm run import:manual-text -- --source=… --file=… --dry-run`을 실행합니다. 정상 검증 뒤 실제 적재하고 `npm run embed:manual-chunks -- --provider=local --revision-id=…`로 새 판본만 임베딩합니다. 업데이트 중 전원 차단 금지처럼 원문에서 경고로 표시한 구간은 `contentType: "warning"`으로 기록합니다. [경고 답변 규칙](rag-pipeline.md#4-답변과-폴백)

출처와 대조한 청크의 본문과 부품별 조건을 그대로 보여 줘야 하면 해당 청크의 `metadata.quoteVerbatim`을 `true`로 설정합니다. 첫 근거로 선택됐을 때 그 저장 본문과 출처가 답변에 표시됩니다. 예를 들어 Meerkat의 두 M.2 슬롯은 각각의 SSD 규격과 어댑터 조건을 명시합니다. [Meerkat 매니페스트](../backend/examples/manual-system76-meerkat-meer10.json)

#### Raspberry Pi 카메라와 Purism Librem 16

Raspberry Pi 카메라 3종은 공식 웹 설명서의 Git 판본 `743d086`을 한국어로 요약했습니다. 매니페스트의 각 구간에 공개 웹 링크와 고정 소스 줄 범위를 기록했습니다. 카메라는 `012_camera_category.sql`이 등록하는 `digital-mobile/camera`에 넣습니다. Purism Librem 16은 CC BY-SA 4.0을 표시한 시작 안내와 하드웨어 사양의 2026-12-12 웹 열람본을 사용합니다. [Raspberry Pi 라이선스](https://www.raspberrypi.com/licensing/) · [Purism 시작 안내](https://docs.puri.sm/Hardware/l16/overview/getting_started.html) · [Purism 하드웨어 사양](https://docs.puri.sm/Hardware/l16/overview/specs.html#hardware)

| 등록명 (`--source`) | 매니페스트 |
| --- | --- |
| Raspberry Pi Camera Module 3 사용 안내 | [Camera Module 3](../backend/examples/manual-raspberry-pi-camera-module-3.json) |
| Raspberry Pi High Quality Camera 사용 안내 | [High Quality Camera](../backend/examples/manual-raspberry-pi-high-quality-camera.json) |
| Raspberry Pi AI Camera 사용 안내 | [AI Camera](../backend/examples/manual-raspberry-pi-ai-camera.json) |
| Purism Librem 16 시작 안내 | [Librem 16](../backend/examples/manual-purism-librem-16.json) |

각 매니페스트의 `sourceUrl`과 `revisionMetadata.rightsEvidenceUrl`로 소스를 등록하고 권리 검토 이력을 남깁니다. 새 판본을 적재한 뒤 해당 판본만 로컬 임베딩합니다. 실제 원문과 권리·모델 검증 결과는 [설명서 인벤토리](data/manual-inventory.md#2026-12-12-카메라와-purism)에서 확인합니다.

#### System76 Lemur Pro 노트북

공식 기술 문서 Git 판본 `5384f29`에서 외부 구성, 전원 표시등과 단축키를 한국어로 요약했습니다. `lemp13`·`lemp13-b`와 `lemp14`·`lemp14-b`는 각각의 판본에 연결합니다. `lemp14` 판본은 14인치 `lemp14`와 16인치 `lemp14-b`의 단축키를 모델별로 구분합니다. 각 매니페스트의 제목을 등록 소스 이름으로 사용하고 해당 판본만 로컬로 임베딩합니다. [원문 라이선스](https://github.com/system76/tech-docs/blob/5384f29e6e8a03764522482b1b3d7cb2c5e3794f/LICENSE) · [`lemp13` 계열 매니페스트](../backend/examples/manual-system76-lemur-pro-lemp13.json) · [`lemp14` 계열 매니페스트](../backend/examples/manual-system76-lemur-pro-lemp14.json)

#### 디스플레이·확장 보드와 개방형 기기

아래 공식 웹 설명서의 한국어 요약과 CC BY-SA 4.0 출처 표시를 매니페스트에 함께 저장합니다. `014_accessory_and_air_quality_categories.sql`이 디스플레이, 확장 보드, 공기질 측정기 분류를 등록합니다. Touch Display 2의 화면 크기와 M.2 HAT+의 표준형·Compact는 각각 같은 원문 판본 안에서 모델 별칭을 나눕니다. [원문·판본·권리 증빙](data/manual-inventory.md#2026-12-12-디스플레이확장-보드와-개방형-기기)

| 등록명 (`--source`) | 매니페스트 |
| --- | --- |
| Raspberry Pi Touch Display 사용 안내 | [Touch Display](../backend/examples/manual-raspberry-pi-touch-display.json) |
| Raspberry Pi Touch Display 2 사용 안내 | [Touch Display 2](../backend/examples/manual-raspberry-pi-touch-display-2.json) |
| Raspberry Pi M.2 HAT+ 사용 안내 | [M.2 HAT+](../backend/examples/manual-raspberry-pi-m2-hat-plus.json) |
| System76 Darter Pro darp10 사용과 부품 안내 | [Darter Pro](../backend/examples/manual-system76-darter-pro-darp10.json) |
| Turris MOX 공유기 초기 설정 안내 | [Turris MOX](../backend/examples/manual-turris-mox.json) |
| AirGradient Open Air O-1PST PCB 1.3 설치 안내 | [Open Air O-1PST](../backend/examples/manual-airgradient-open-air-o1pst.json) |

`sourceUrl`과 `revisionMetadata.rightsEvidenceUrl`을 사용해 소스를 등록하고 `licensed` 권리 검토 이력을 남깁니다. `allowExternalProcessing`을 `false`로 유지하고 새 판본 ID로 범위를 지정해 로컬 임베딩을 실행합니다.

#### Raspberry Pi Debug Probe와 System76 Meerkat `meer10`

공식 출처 일괄 등록으로 기록한 두 웹 문서에서 제조사 본문을 한국어로 요약했습니다. Raspberry Pi는 Git `743d086`의 신호 전압·핀·표시등 안내, System76은 Git `5384f29`의 하판·SSD·RAM 교체와 VESA 장착 안내를 사용합니다. 각 매니페스트에 원문 구간, 고정 판본, CC BY-SA 4.0 출처 표시를 담고 `allowExternalProcessing`을 `false`로 설정합니다. [Raspberry Pi 온라인 문서 라이선스](https://www.raspberrypi.com/licensing/#document-licensing) · [System76 고정 판본 라이선스](https://github.com/system76/tech-docs/blob/5384f29e6e8a03764522482b1b3d7cb2c5e3794f/LICENSE)

| 등록명 (`--source`) | 매니페스트 |
| --- | --- |
| Raspberry Pi Debug Probe 사용 안내 | [Debug Probe](../backend/examples/manual-raspberry-pi-debug-probe.json) |
| System76 Meerkat meer10 부품 교체 안내 | [Meerkat meer10](../backend/examples/manual-system76-meerkat-meer10.json) |

#### AirGradient 실내 측정기와 monome norns

AirGradient의 `ONE I-9PSL-DE` PCB 9+와 `DIY Basic` PCB 4.0은 독립 매니페스트로 관리합니다. 원문 HTML의 해시를 기록하고 CC BY-SA 4.0으로 공개된 제조사 본문을 한국어로 요약합니다. `monome norns`에는 2026-12-02 GitHub 보관판 `1d4f35d`의 CC BY 4.0 사용 안내를 적용하며, 전원과 오디오 단자가 다른 standard와 shield를 구분합니다. 각 요약은 원문의 라이선스를 따르며 임베딩과 답변 처리는 로컬로 설정합니다. [ONE 라이선스](https://www.airgradient.com/documentation/kb/one-v9#license) · [DIY Basic 라이선스](https://www.airgradient.com/documentation/kb/kb-old-instructions-the-airgradient-diy-air-quality-sensor-basic-version-pcb-version-4-0#license) · [norns 고정 판본 라이선스](https://github.com/monome/docs/blob/1d4f35d9fd40dba4207f1ea523a2d18e6a07a6af/LICENSE)

| 등록명 (`--source`) | 매니페스트 |
| --- | --- |
| AirGradient ONE I-9PSL-DE PCB 9+ 조립 안내 | [ONE PCB 9+](../backend/examples/manual-airgradient-one-i9psl-de.json) |
| AirGradient DIY Basic PCB 4.0 조립 안내 | [DIY Basic PCB 4.0](../backend/examples/manual-airgradient-diy-basic-pcb4.json) |
| monome norns standard 사용 안내 | [norns standard](../backend/examples/manual-monome-norns.json) |
| monome norns shield 설치 안내 | [norns shield](../backend/examples/manual-monome-norns-shield.json) |

### PDF 적재

Poppler의 `pdfinfo`와 `pdftotext`를 준비합니다. PDF 매니페스트에는 `pdfPath`와 문서 메타데이터를 넣습니다. `pdfPath`는 절대 경로나 명령을 실행하는 디렉터리 기준 상대 경로입니다. [샘플 매니페스트](../backend/examples/manual-pdf.sample.json)를 복사해 `pdfPath`를 `backend/examples/sample-authorized-washer.pdf`로 바꿀 수 있습니다.

```bash
pdfinfo -v
pdftotext -v
read -r -p 'PDF 매니페스트 경로: ' manifest_path
npm run import:manual-pdf -- --file="$manifest_path" --dry-run
```

`manualPdf.ts`는 PDF의 SHA-256과 페이지 수를 확인하고, 페이지별 추출 텍스트를 구조화합니다. 목차·섹션 경계를 복원하고 경고·절차·참고 등을 나눕니다. 청크 목표는 450토큰이며 최대 720토큰, 겹침은 80토큰입니다. 임베딩 입력에는 제목·소프트웨어 버전·섹션 경로를 붙입니다.

추출된 텍스트가 한 페이지에도 없으면 적재가 시작되기 전에 실패합니다. 페이지별 품질 기준과 OCR 대상 분류는 [DATA-03](agent/todo.md#-현재-최우선-개발-항목)에서 추적합니다.

#### Makers Making Change LipSync

공식 Git 판본 `eb15886`의 LipSync User Guide V4.1을 `.local/manuals/makers-making-change/LipSync_User_Guide_4.1.pdf`에 저장합니다. `013_input_device_category.sql`이 만드는 `computer/input-device`에 적재합니다. 매니페스트는 공식 PDF의 SHA-256을 검증하고 연결·모드·메뉴를 한국어로 요약한 쪽별 청크를 함께 적재합니다. 쪽 링크는 동일한 PDF를 `application/pdf`로 응답하는 고정 CDN 주소를 사용합니다. [공식 PDF](https://raw.githubusercontent.com/makersmakingchange/LipSync/eb158862de0eed5a05579fa49f0ec45a6a1fe7c7/Documentation/LipSync_User_Guide.pdf) · [발행자 권리 표시](https://github.com/makersmakingchange/LipSync/blob/eb158862de0eed5a05579fa49f0ec45a6a1fe7c7/README.md#license) · [매니페스트](../backend/examples/manual-makers-making-change-lipsync-4-1.json)

```sh
npm run import:manual-pdf -- --source='Makers Making Change LipSync 4.1 사용 설명서' --file=backend/examples/manual-makers-making-change-lipsync-4-1.json --dry-run
```

#### diyPresso Two 에스프레소 머신

공식 Quick Installation & User Guide V1.1(2026-10) PDF 24쪽의 원본 4쪽에서 CC BY-SA 4.0을 확인했습니다. PDF는 `.local/manuals/diypresso/diyPresso-Two-User-guide-1.1.pdf`에 보관하고 [매니페스트](../backend/examples/manual-diypresso-two.json)의 SHA-256과 일치하는지 확인합니다. 출처 이름은 `diyPresso Two V1.1 빠른 설치 및 사용 안내`, `baseUrl`은 공식 안내 페이지입니다. 권리 승인 후 PDF 작업 목록으로 적재하고 로컬 임베딩합니다. 최초 사용 전 세척, 압력 상한, 전원 분리, 추출 후 레버 복귀 등의 안전 조건을 한국어 쪽별 요약에 표시했습니다. [공식 PDF 및 권리 근거](https://www.diypresso.com/wp-content/uploads/2026/10/diyPresso-Two-User-guide-1.1.pdf#page=4) · [수집 대장](data/manual-inventory.md#123-에스프레소-머신)

#### OpenSprinkler 관수 제어기

공식 보관 PDF `os_fw214_manual.pdf`의 15쪽에서 CC BY-SA 3.0 이용 조건을 확인했습니다. AC 관수 제어기 v2.x의 펌웨어 2.1.4(2015-05-17) 판본이며 원본을 `.local/manuals/opensprinkler/os_fw214_manual.pdf`에 저장해 [매니페스트](../backend/examples/manual-opensprinkler-v2-fw214.json)의 SHA-256과 대조합니다. 출처 이름은 `OpenSprinkler v2.x 펌웨어 2.1.4 사용 설명서`, `baseUrl`은 발행자의 판본 보관 페이지입니다. 권리 승인 후 PDF 작업 목록으로 적재하고 로컬 임베딩합니다. 실외 설치 외함, 호환 변압기·밸브, Run-Once의 비 센서 무시 조건과 펌웨어 업데이트 전 백업 경고도 보존합니다. [공식 PDF](https://rayshobby.net/docs/os_fw214_manual.pdf#page=15) · [수집 대장](data/manual-inventory.md#51-정원-자동화-장비)

#### Makers Making Change Twitch Switch

공식 Git `2568bce`의 PDF 원본에서 V3.0(2024-03) 판본과 3·16쪽의 CC BY-SA 4.0 조건을 확인했습니다. PDF를 `.local/manuals/makers-making-change/Twitch_Switch_User_Guide_V3.0.pdf`에 저장하고 [매니페스트](../backend/examples/manual-makers-making-change-twitch-switch.json)의 SHA-256을 대조합니다. `sourceName`은 `Makers Making Change Twitch Switch V3.0 사용 설명서`입니다. 승인 PDF 작업 목록으로 적재하고 로컬 임베딩합니다. 센서·제어기의 사용 방법과 생명 유지·안전 장치 제어 용도 금지, 초기화의 프로필 삭제 및 물에 담그지 말라는 조건을 쪽별 요약에서 보존합니다. [공식 권리 표시](https://github.com/makersmakingchange/Twitch-Switch/blob/2568bce0ad01b6f720d286bd0e26e99f339be0e4/README.md#license) · [수집 대장](data/manual-inventory.md#33-입력-장치)

#### 공개 라이선스 파일럿

Arduino UNO R4 WiFi 핀 배치 안내는 원본 1쪽에 CC BY-SA 4.0이 표시돼 있습니다. 확인 범위는 2025-04-23 판본 `ABX00087-full-pinout.pdf`입니다. SHA-256은 `5c4dc5fcee15d3f870eb3a01f0c114993032f39e4d8facc52f84dd75d7ce26cc`입니다. [Arduino 원본](https://docs.arduino.cc/resources/pinouts/ABX00087-full-pinout.pdf#page=1) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)

원본 파일을 `.local/manuals/arduino/ABX00087-full-pinout.pdf`에 두고 `Arduino ABX00087 Full Pinout` 소스를 원본 파일 URL로 등록합니다. 권리 변경 API에서 해당 PDF를 증빙 URL로, CC BY-SA 4.0을 라이선스 URL로 지정한 뒤 아래 명령을 실행합니다. [권리 변경 API](backend-api.md#patch-apisource-sitesidrights) · [판본 매니페스트](../backend/examples/manual-arduino-pinout.json)

```bash
npm run import:manual-pdf -- --source='Arduino ABX00087 Full Pinout' --file=backend/examples/manual-arduino-pinout.json --dry-run
npm run import:manual-pdf -- --source='Arduino ABX00087 Full Pinout' --file=backend/examples/manual-arduino-pinout.json
```

`revisionMetadata.attribution`에는 제작자·라이선스·링크·발췌 고지를 저장합니다. 이 판본은 라이선스의 재허락 범위와 Google API의 제출 조건을 고려해 `allowExternalProcessing: false`로 적재했습니다. 이 설정이 있는 판본은 Gemini 임베딩과 생성 입력에서 제외됩니다. 채팅은 로컬 모델로 답변하거나 근거 발췌문을 반환합니다. [CC BY-SA 4.0 법률 문서](https://creativecommons.org/licenses/by-sa/4.0/legalcode.en) · [Google API 약관 제5조](https://developers.google.com/terms#b_submission_of_content)

#### LulzBot TAZ SideKick 3D 프린터

TAZ SideKick 289와 747은 매니페스트 한 건에 적용 모델로 등록합니다. 확인한 PDF는 100쪽의 `v1.2 · 2022-02-09` 판본입니다. 물리 4쪽의 CC BY-SA 4.0 표기와 문서 이용 조건을 확인했습니다. 원본을 `.local/manuals/lulzbot/SK_User_Guide.pdf`에 저장합니다. 적재기는 원본 SHA-256을 매니페스트의 `expectedSha256`과 대조한 뒤 60·61·67쪽의 한국어 요약을 원문 청크와 함께 저장합니다. 인용 링크는 PDF의 물리 쪽에 연결됩니다. [공식 모델 안내](https://lulzbot.com/legacy-printers/sidekick-289) · [PDF 권리 표시](https://download.lulzbot.com/SideKick/Documents/SK_User_Guide.pdf#page=4) · [매니페스트](../backend/examples/manual-lulzbot-taz-sidekick.json)

`020`은 `computer/3d-printer` 분류를 생성하고, `021`은 기존 SideKick 설명서를 원본 해시와 공식 URL로 확인해 해당 분류에 옮깁니다. 판본·청크 ID와 벡터는 유지됩니다.

`LulzBot TAZ SideKick 289·747 사용 설명서`를 소스 이름으로 등록하고 [출처와 권리](#출처와-권리)의 절차를 적용합니다. 적재 후 새 판본만 로컬에서 임베딩합니다.

```sh
npm run import:manual-pdf -- --source='LulzBot TAZ SideKick 289·747 사용 설명서' --file=backend/examples/manual-lulzbot-taz-sidekick.json --dry-run
npm run import:manual-pdf -- --source='LulzBot TAZ SideKick 289·747 사용 설명서' --file=backend/examples/manual-lulzbot-taz-sidekick.json
```

#### LulzBot Mini 3D 프린터

공식 Mini 1.04 다운로드 경로의 PDF 90쪽을 확인했습니다. 2쪽에 Aleph Objects, Inc.의 CC BY-SA 4.0과 문서 판본 `6.0-20161006`이 표시됩니다. 원본을 `.local/manuals/lulzbot-mini/interior_9780989378468.pdf`에 저장하고 [매니페스트](../backend/examples/manual-lulzbot-mini.json)의 해시와 대조합니다. 출처 이름은 `LulzBot Mini 3D 프린터 사용 설명서`입니다. 승인된 PDF 일괄 적재로 로컬 임베딩하고, 안전 조건과 Cura 사용 안내를 물리 쪽별 한국어 요약에 보존합니다. [공식 원본 및 권리 표시](https://download.lulzbot.com/Mini/1.04/documentation/Manual/interior_9780989378468.pdf#page=2)

#### Mutable Instruments Beads 신시사이저

`022`로 신시사이저 분류를 등록합니다. 제작자가 연결한 공식 문서 저장소의 Git `14d04a7` 원문과 저장소 README의 CC BY-SA 3.0을 확인했습니다. [매니페스트](../backend/examples/manual-mutable-instruments-beads.json)의 18개 구간에는 전원 극성·소비 전류·입력 설정·그레인·클록·딜레이·업데이트 신호음의 안전 안내를 한국어로 요약하고 공식 구간 앵커와 고정 원문 위치를 기록했습니다. 출처 이름은 `Mutable Instruments Beads 사용 안내`입니다. 원본은 `.local/manuals/mutable-instruments-beads-14d04a7/`에 보관합니다. 이 Git 커밋은 문서 판본으로 사용하며 펌웨어 버전 정보는 별도 확인이 필요합니다. [공식 설명서](https://pichenettes.github.io/mutable-instruments-documentation/modules/beads/manual/) · [고정 라이선스](https://github.com/pichenettes/mutable-instruments-documentation/blob/14d04a75ad54cd97e5e5f7b8f5a2ec7bb23046d5/README.md#L1-L7)

#### Purism Librem 11 태블릿과 Nukit FilterBoxBuilder 공기청정기

- `Purism Librem 11 사용 안내`는 2026-12-21 열람한 시작 안내·전원·키보드·전원 문제 해결 공식 웹 문서 네 개의 CC BY-SA 4.0 표시를 확인했습니다. 개별 원문의 SHA-256과 섹션 앵커를 [매니페스트](../backend/examples/manual-purism-librem-11.json)에 넣고 원본은 `.local/data-25-librem11/`에 보관합니다. 제조사 문서의 번호가 없는 웹 열람본이므로 제품의 펌웨어 버전은 별도로 확인합니다. [공식 시작 안내](https://docs.puri.sm/Hardware/l11/overview/get-started.html) · [문서 권리 정책](https://docs.puri.sm/about/policy.html#about-this-website)
- `Nukit FilterBoxBuilder DIY 공기청정기 사용 안내`는 공식 웹 문서와 저장소의 Git `687e7d5` 원문을 대조했습니다. 문서와 설계에 CC BY-SA 4.0이 적용됨을 확인한 뒤 21개 구간을 한국어로 요약했습니다. 원본은 `.local/manuals/nukit-filterboxbuilder-687e7d5/`에 보관합니다. 출처와 적용 대상은 직접 제작하는 FilterBoxBuilder이며 상용 Tempest Pro의 성능·인증·보증은 이 문서의 적용 범위에 포함되지 않습니다. [매니페스트](../backend/examples/manual-nukit-filterboxbuilder.json) · [공식 문서](https://filterboxbuilder.com/help.html) · [고정 라이선스](https://github.com/opennukit/Nukit-Air-Purifier-Builder/blob/687e7d5ca65eba582c9b279252d025b4e543708d/public/help.html#L794-L848)

두 문서는 기존 `digital-mobile/tablet`과 `appliances/air-purifier` 분류에 등록하며, 문서의 저작자·라이선스·한국어 요약 변경 고지를 보존합니다. 등록 전 출처 증빙과 열람 원문의 해시를 대조하고, 승인 일괄 적재와 로컬 임베딩 이후 같은 판본의 앵커·권리·질문 가능 상태를 확인합니다.

#### Purism Librem 5 빠른 시작 설명서

공식 `1.3.5` PDF 20쪽의 CC BY-SA 4.0 표기와 문서 리비전 `b25d6cf`를 확인했습니다. 원본을 `.local/manuals/purism/Librem5-Quick-Start-1.3.5.pdf`에 저장합니다. 매니페스트의 SHA-256이 일치해야 적재하며 충전·전원 표시를 설명하는 5·6쪽에 한국어 요약을 추가합니다. [공식 PDF 권리 표시](https://docs.puri.sm/_downloads/5428785492e7ac9479bfc906d8b806b1/Librem5-Quick-Start-1.3.5.pdf#page=20) · [매니페스트](../backend/examples/manual-purism-librem-5.json)

`Purism Librem 5 빠른 시작 설명서`를 소스 이름으로 쓰고 권리 변경 API에 PDF 20쪽을 증빙으로 기록합니다. 건별 검증과 적재 뒤 새 판본 ID로 로컬 임베딩을 실행합니다.

```sh
npm run import:manual-pdf -- --source='Purism Librem 5 빠른 시작 설명서' --file=backend/examples/manual-purism-librem-5.json --dry-run
npm run import:manual-pdf -- --source='Purism Librem 5 빠른 시작 설명서' --file=backend/examples/manual-purism-librem-5.json
```

#### dooiy 수동 버킷 세탁기와 CAWST 모래 여과 장치

- `dooiy Bucket Washing Machine 수동 버킷 세탁기 사용 안내`는 2026-12-21 열람한 제작자 웹 문서와 사이트 이용 조건의 CC BY-SA 4.0 표시를 대조했습니다. [매니페스트](../backend/examples/manual-dooiy-bucket-washer.json)의 원문·권리 페이지 해시와 사용 절차의 앵커를 확인합니다. 원문 사본은 `.local/data-26-dooiy-bucket-washer/`에 보관합니다. 수동 세탁·헹굼·압착·건조 범위이며 열을 이용한 가공 단계는 한국어 요약에서 제외했습니다. [공식 안내](https://dooiy.org/guides/bucket-washing-machine/) · [이용 조건](https://dooiy.org/terms-of-use#content-and-licenses)
- `CAWST Biosand Filter Version 10.0 사용 및 설치 설명서`는 2012-08 공식 원본 PDF 190쪽이며 3쪽의 CC BY 3.0 및 출처 표기를 확인했습니다. [매니페스트](../backend/examples/manual-cawst-biosand-v10.json)에 원본 SHA-256과 22개 한국어 쪽별 요약을 기록했습니다. 원본은 `.local/data-26-cawst-biosand-v10/BSF-PI-Construction-Manual-2012-08-en.pdf`에 보관하며 승인 일괄 목록의 `kind`를 `pdf`로 지정합니다. 물리 30·101쪽의 여과수 소독 권장과 30쪽의 화학 오염물 제거 한계를 보존합니다. [공식 출처](https://washresources.cawst.org/en/resources/b6be2637/biosand-filter-construction-manual)

기존 `appliances/washer`와 `appliances/water-purifier` 분류에 등록할 때 출처의 이용 조건과 로컬 원본 해시를 검증합니다. 두 장치는 각각 수동 제작 세탁기와 가정용 모래 여과 장치로 해당 설계의 실제 적용 범위를 표시합니다.

#### Entropie 태양열 오븐과 Sharma 휴대용 선풍기 후보

- [오븐 후보](../backend/examples/manual-entropie-solar-oven-v2.json)는 공식 PDF 20쪽의 CC BY-SA 4.0 권리 표시와 원본 SHA-256을 확인했습니다. 원본에 Poppler 구문 오류가 있어 PDF 적재가 중단됐습니다. 원본을 수정하지 않고 별도로 열람한 물리 4·5·6·16·18·19쪽의 사용 관련 한국어 발췌를 텍스트 매니페스트로 준비했습니다. 인용은 원문 페이지가 포함된 구간 URL을 사용합니다. 승인 일괄 목록의 `kind`는 `text`입니다.
- [선풍기 후보](../backend/examples/manual-sharma-handheld-fan.json)는 제작자 웹 안내의 CC BY-SA 3.0 원문과 SHA-256을 확인했습니다. 모델의 전원·풍량·충전·표시등 등 7개 구간을 요약했습니다.

두 매니페스트는 원본 사본 검증과 격리 적재 후 검색·안전 범위를 보완해 신규 49문항과 직접 검색 14문항을 키워드 및 로컬 하이브리드에서 각각 통과했습니다. 실제 개발 DB의 승인 일괄 적재와 동일 판본 재사용을 검증했습니다. [평가 결과](data/rag-evaluation-2026-12-05.md#2026-12-21-태양열-오븐과-휴대용-선풍기-검색-개선)

#### 로봇 청소기 v2와 탁상용 냉방 장치

- [로봇 청소기 v2](../backend/examples/manual-temba-vacuum-cleaner-v2.json)는 제작자 저장소의 Git `ad1f972`에 고정한 README, MIT 라이선스와 PDF를 대조했습니다. 공통 기능과 v2의 부품·스위치 설명을 선택하고 v1의 버튼 조작은 제외했습니다.
- [탁상용 냉방 장치](../backend/examples/manual-ijert-table-fan-ac.json)는 발행처의 CC BY 4.0 표시와 PDF의 해시를 각각 확인했습니다. 원본 4쪽 중 설계·작동 설명이 있는 물리 1~3쪽을 요약하고 원본 쪽 링크를 보존했습니다.

두 판본 모두 텍스트 매니페스트로 적재하며 원문 사본의 해시를 검사합니다. 한국어 요약은 공개 검색과 인용에 사용하고 외부 AI 전송은 비활성화했습니다. [평가 결과](data/rag-evaluation-2026-12-05.md#2026-12-31-로봇-청소기와-탁상용-냉방-장치)

### 임베딩 생성

`embedManualChunks.ts`는 새 임베딩이 필요한 청크를 기본적으로 최대 1,000개 조회해 64개씩 처리합니다. `--limit`과 `--batch-size`로 조절할 수 있으며 상한은 각각 10,000과 256입니다. 필요하면 `--manual-id` 또는 `--revision-id`로 범위를 좁힙니다. 두 공급자 모두 `--dry-run`은 모델 호출과 벡터 쓰기 없이 대기 청크를 세고 `import_jobs`에 이력을 기록합니다.

```bash
npm run embed:manual-chunks -- --dry-run
npm run embed:manual-chunks
```

기본 공급자는 Gemini이며 기본 모델은 `gemini-embedding-001`입니다. 실제 생성에는 `GEMINI_API_KEY`가 필요합니다. 실데이터를 보낼 때는 출처 증빙과 외부 처리 범위를 확인합니다.

로컬 임베딩은 `010`을 적용한 DB와 Ollama 모델 태그 및 전체 digest 설정을 사용합니다. [로컬 모델 설정](../운영/06-로컬AI와데이터.md#2-로컬-임베딩-설정)

```bash
npm run embed:manual-chunks -- --provider=local --dry-run
npm run embed:manual-chunks -- --provider=local
```

로컬 적재는 운영에서 권리 상태가 `allowed` 또는 `licensed`인 설명서와 판본을, 개발에서는 `user_provided`도 처리합니다. 외부 처리 제한 판본도 권리 상태가 맞으면 로컬에서 임베딩할 수 있습니다. 1024차원 벡터는 `local_manual_embeddings`에 저장합니다. 같은 모델 키에 현재 본문 해시가 저장된 청크는 건너뜁니다. `--force`는 지정 범위의 청크를 한도 안에서 다시 임베딩합니다.

## 작업 이력

`import_jobs`에는 작업의 종류, 상태, 발견·적재·건너뜀 건수와 오류 정보가 기록됩니다. 종류와 상태는 [DB 스키마](database.md#enum-값-text-check-제약조건), 조회 방법은 [수집 작업 API](backend-api.md#get-apiimport-jobs)를 참고합니다. PDF 추출처럼 작업 행을 만들기 전에 실패하는 오류는 명령의 출력에서 확인합니다.
