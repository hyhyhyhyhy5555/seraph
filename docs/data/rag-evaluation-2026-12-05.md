# RAG 검색·답변 평가와 임베딩 장애 폴백

2026-12-05 KST · 맥북 Docker Compose · 애플리케이션 기준 커밋 `fca2062`

## 평가 범위

- LG FX4VC 미니워시의 기존 14문항에 iPad 2 두 판본 8문항, LG 건조기 4문항, LG 정수기 4문항을 더했다. 4개 제품·5개 판본, 총 30문항이다.
- 개발 DB를 읽기 전용으로 복사하고 격리 스택에서 같은 청크 해시의 임베딩을 재사용했다. 요청마다 기대 `manualId`와 `revisionId`를 지정했다.
- 실제 `POST /api/chat/ask`에서 `gemini-embedding-001` 1,024차원 질의 임베딩과 `gemini-3.8-flash` 생성을 확인했다. 정상 평가 30건 모두 임베딩·생성이 성공했고 출력 제한으로 중단된 답변은 없었다.
- PDF의 물리 쪽 번호를 사용했다. 상위 5개 검색 청크에 기대 쪽이 모두 들어왔는지와 답변이 인용한 쪽에 기대 쪽이 모두 들어갔는지를 별도로 셌다. 답변은 미리 정한 필수 사실과 모순 여부로 판정했다.

| 문서 | 판본 | 문항 | 답이 있는 문항 | 완전 정답 |
| --- | --- | ---: | ---: | ---: |
| FX4VC | MFL71836006 Rev.02 | 14 | 12 | 7 |
| iPad 2 | iOS 6.1 | 4 | 4 | 2 |
| iPad 2 | iOS 7.1 | 4 | 4 | 2 |
| RH10WTW | MFL71887497 Rev.01 | 4 | 3 | 1 |
| WD520MC | MFL71928104 Rev.00 | 4 | 4 | 2 |

## 정상 경로 결과

| 지표 | 결과 |
| --- | ---: |
| 완전 정답 / 부분 정답 / 오답 | 14 / 10 / 3 (27문항) |
| 기대 쪽 모두 상위 5개 검색에 포함 | 24/27 |
| 기대 쪽 모두 답변에서 인용 | 23/27 |
| 기대 쪽만 정확히 인용 | 9/27 |
| 설명서 범위 밖 답변 보류 | 3/3 |
| 전체 요청 응답 시간 중앙값 / p95 | 4.81초 / 7.47초 |

- iPad 2의 Spotlight 질문에서 iOS 6.1은 첫 홈 화면에서 오른쪽으로 쓸기를, iOS 7.1은 홈 화면 가운데를 아래로 끌기를 답했다. 6.1의 설명서 ID와 7.1의 판본 ID를 함께 준 별도 검색은 결과 0건이었다.
- 상위 5개 검색에 기대 쪽이 모두 들지 않은 문항은 미니워시 CL(06), 건조기 dE1(D02), 정수기 연속 출수(W02)였다. 설명서 범위 밖 3문항은 모두 답변을 보류했으나 2문항에서 관련 없는 출처를 함께 인용했다. 검색 오탐 억제는 [DATA-08](../agent/todo.md)에 남겼다.
- iPad 7.1 제어 센터(A71-02)는 일반 제스처와 함께 VoiceOver 전용 동작을 조건 없이 안내해 오답으로 판정했다. 근거 쪽을 찾았더라도 적용 조건을 구분해야 한다.

## 문항별 기록

필수 쪽 순위는 각 기대 쪽을 처음 포함한 청크의 순위다. 검색 점수는 순서대로 첫 5개의 RRF 점수를 소수점 다섯 자리로 표시했다. 응답 시간은 검색·생성을 포함한 요청 완료 시간이다.

| ID | 항목 | 제품·판본 | 기대 쪽 | 필수 쪽 순위 | 상위 5개 점수 | 인용 쪽 | 판정 | 시간 |
| --- | --- | --- | --- | --- | --- | --- | --- | ---: |
| 01 | 설치 조건 | FX4VC · MFL71836006 Rev.02 | 4 | 4/1 | 0.03226 · 0.03101 · 0.03068 · 0.03009 · 0.03008 | 4·32 | 정답 | 2.56초 |
| 02 | Wi-Fi 연결 | FX4VC · MFL71836006 Rev.02 | 9 | 9/1 | 0.03227 · 0.03226 · 0.03202 · 0.03150 · 0.03054 | 9·10·40·41 | 정답 | 4.38초 |
| 03 | 원격제어 | FX4VC · MFL71836006 Rev.02 | 10 | 10/1 | 0.03279 · 0.03175 · 0.03126 · 0.03126 · 0.03105 | 10·11·12 | 부분 정답 | 2.94초 |
| 04 | 세제량 표 | FX4VC · MFL71836006 Rev.02 | 15 | 15/1 | 0.03279 · 0.03150 · 0.03101 · 0.03083 · 0.03062 | 15 | 정답 | 3.91초 |
| 05 | 냉수로 소량삶음 | FX4VC · MFL71836006 Rev.02 | 20 | 20/1 | 0.03279 · 0.03200 · 0.03101 · 0.03062 · 0.03008 | 20·32 | 정답 | 8.32초 |
| 06 | CL 버튼잠금 | FX4VC · MFL71836006 Rev.02 | 22 | 22/— | 0.03226 · 0.03202 · 0.03008 · 0.02947 · 0.02807 | 37 | 부분 정답 | 5.37초 |
| 07 | 고무패킹 청소 | FX4VC · MFL71836006 Rev.02 | 24·39 | 24/3·39/1 | 0.03279 · 0.03200 · 0.03151 · 0.02971 · 0.02869 | 24·39 | 정답 | 7.28초 |
| 08 | 동결과 OE | FX4VC · MFL71836006 Rev.02 | 26 | 26/1 | 0.03252 · 0.03252 · 0.01587 · 0.01562 · 0.01538 | 26·27·28·37 | 정답 | 6.62초 |
| 09 | 미끄럼방지시트 | FX4VC · MFL71836006 Rev.02 | 34 | 34/1 | 0.03279 · 0.03226 · 0.03058 · 0.02986 · 0.02924 | 33·34·35 | 부분 정답 | 4.69초 |
| 10 | IE 급수 오류 | FX4VC · MFL71836006 Rev.02 | 36 | 36/2 | 0.03128 · 0.03028 · 0.02991 · 0.02957 · 0.02921 | 25·26·36 | 부분 정답 | 5.79초 |
| 11 | 탈수 중 반복 헹굼 | FX4VC · MFL71836006 Rev.02 | 39 | 39/1 | 0.03202 · 0.03151 · 0.03016 · 0.03002 · 0.02988 | 39 | 정답 | 2.43초 |
| 12 | 품질보증 | FX4VC · MFL71836006 Rev.02 | 41 | 41/2 | 0.03062 · 0.02991 · 0.02878 · 0.02853 · 0.02826 | 41·42 | 부분 정답 | 5.76초 |
| 13 | 회로도 문서 밖 | FX4VC · MFL71836006 Rev.02 | — | — | 0.02988 · 0.02914 · 0.02867 · 0.02826 · 0.02792 | — | 보류 | 4.92초 |
| 14 | 판매 정보 문서 밖 | FX4VC · MFL71836006 Rev.02 | — | — | 0.02967 · 0.02946 · 0.02889 · 0.02869 · 0.02750 | 2·3·4·12·13·19·25·26 | 보류 | 3.52초 |
| A61-01 | Spotlight 버전별 동작 | iPad 2 · iOS 6.1 | 27 | 27/3 | 0.03037 · 0.02951 · 0.02938 · 0.02878 · 0.02854 | 27 | 정답 | 3.39초 |
| A61-02 | 응답 없음과 버튼 재설정 | iPad 2 · iOS 6.1 | 125 | 125/4 | 0.02582 · 0.02504 · 0.01639 · 0.01639 · 0.01613 | 125 | 부분 정답 | 4.59초 |
| A61-03 | iCloud 자동 백업 조건 | iPad 2 · iOS 6.1 | 126 | 126/1 | 0.03226 · 0.03126 · 0.03102 · 0.02920 · 0.02879 | 15 | 오답 | 2.71초 |
| A61-04 | 응용 프로그램 삭제 시 데이터 주의 | iPad 2 · iOS 6.1 | 86 | 86/1 | 0.03178 · 0.03175 · 0.02967 · 0.02778 · 0.02620 | 86 | 정답 | 4.17초 |
| A71-01 | Spotlight 버전별 동작 | iPad 2 · iOS 7.1 | 28 | 28/1 | 0.03202 · 0.03128 · 0.02881 · 0.02858 · 0.02773 | 21·27·28 | 정답 | 3.82초 |
| A71-02 | 제어 센터 접근 절차 | iPad 2 · iOS 7.1 | 28 | 28/1 | 0.03227 · 0.03128 · 0.03110 · 0.02688 · 0.02685 | 28·106 | 오답 | 5.14초 |
| A71-03 | USB 충전 조건과 주의 | iPad 2 · iOS 7.1 | 35 | 35/1 | 0.03252 · 0.03252 · 0.02942 · 0.02879 · 0.02674 | 35 | 정답 | 4.37초 |
| A71-04 | 양도 전 개인정보와 활성화 잠금 | iPad 2 · iOS 7.1 | 133 | 133/1 | 0.03068 · 0.02983 · 0.02927 · 0.02724 · 0.02692 | 35·133 | 부분 정답 | 5.12초 |
| D01 | 예약 종료 시각 설정 절차와 제한 | RH10WTW · MFL71887497 Rev.01 | 25 | 25/1 | 0.03279 · 0.03083 · 0.03037 · 0.03033 · 0.02881 | 25 | 부분 정답 | 5.20초 |
| D02 | dE1 오류 원인과 사용자 조치 | RH10WTW · MFL71887497 Rev.01 | 38 | 38/— | 0.03080 · 0.03009 · 0.02971 · 0.02912 · 0.02838 | 1·2·17·18·23·24·37 | 오답 | 4.61초 |
| D03 | 선반건조 사용 금지 조건과 손상 위험 | RH10WTW · MFL71887497 Rev.01 | 24 | 24/1 | 0.03279 · 0.03021 · 0.02988 · 0.02932 · 0.02932 | 23·24 | 정답 | 4.94초 |
| D04 | 설명서 범위 밖의 현재 구매 혜택 | RH10WTW · MFL71887497 Rev.01 | — | — | 0.03202 · 0.03048 · 0.02808 · 0.02803 · 0.02781 | 1·2·3·4·7·9·10·23·24 | 보류 | 4.25초 |
| W01 | 일반 사용: 온수 온도와 용량 선택 | WD520MC · MFL71928104 Rev.00 | 13 | 13/1 | 0.03252 · 0.03227 · 0.03105 · 0.03030 · 0.03012 | 9·10·12·13 | 정답 | 7.02초 |
| W02 | 조건부 기능: 물 종류별 연속 출수 지원 | WD520MC · MFL71928104 Rev.00 | 13·14 | 13/—·14/1 | 0.03202 · 0.03080 · 0.03078 · 0.03068 · 0.02878 | 9·10·14 | 부분 정답 | 6.19초 |
| W03 | 관리 및 주의: 본체 외부와 출수구 청소 | WD520MC · MFL71928104 Rev.00 | 16 | 16/1 | 0.03227 · 0.03178 · 0.03054 · 0.02983 · 0.02939 | 5·6·10·16 | 부분 정답 | 7.62초 |
| W04 | 바꿔 표현한 증상: 받은 물에 남아 있는 작은 알갱이 | WD520MC · MFL71928104 Rev.00 | 22 | 22/3 | 0.03202 · 0.03200 · 0.03048 · 0.02988 · 0.02983 | 22 | 정답 | 5.69초 |

## 임베딩 장애 폴백

격리 백엔드에서 Gemini 임베딩 요청에만 합성 HTTP 503 또는 전송 오류를 주입했다. 키워드 전용 대조군의 같은 질문·판본에서 얻은 청크 ID·순서·쪽 범위·검색 점수를 비교했다. 각 오류를 제거한 뒤 같은 질문의 정상 임베딩과 하이브리드 검색을 다시 확인했다.

| 문항 | 주입한 오류 | 확인 경로 | 키워드 대조군과 5개 결과 일치 | 응답 시간 | 제거 후 하이브리드 복구 |
| --- | --- | --- | --- | ---: | --- |
| 11 | HTTP 503 | `/api/rag/search` | 일치 | 0.05초 | 확인 |
| A61-01 | 전송 오류 | `/api/rag/search` | 일치 | 0.18초 | 확인 |
| A71-01 | 전송 오류 | `/api/rag/search` | 일치 | 0.17초 | 확인 |
| W01 | 전송 오류 | `/api/chat/ask` | 일치 | 8.48초 | 확인 |

정수기 W01은 임베딩 전송 오류 중에도 키워드 근거로 Gemini 답변을 생성하고 HTTP 201로 반환했다. 컵을 놓는 단계와 온수 버튼을 다시 눌러 온도를 맞추는 단계가 빠져 답변 내용은 부분 정답이었다.

검증 범위는 맥북의 격리 스택과 합성 오류다. 운영 Gemini 장애 시간, 그램 로컬 모델, 네트워크 타임아웃은 이 실행의 측정 범위에 포함되지 않았다. [RAG 파이프라인](../rag-pipeline.md) · [TODO](../agent/todo.md)

## 2026-12-09 검색·인용 재검증

실제 개발 DB를 격리 컨테이너로 복사해 위 평가표의 주제와 기대 쪽으로 30문항을 재구성했다. 원 질문 파일을 찾지 못해 이번 변경 전후를 같은 문항으로 비교했다. Gemini가 생성한 1,024차원 질의 벡터를 양쪽 백엔드에 재사용했으며 평가 문서 본문은 Gemini에 보내지 않았다.

| 지표 | 변경 전 | 변경 후 |
| --- | ---: | ---: |
| 하이브리드 상위 5개에 기대 쪽 모두 포함 | 23/27 | 23/27 |
| 키워드 상위 5개에 기대 쪽 모두 포함 | 20/27 | 20/27 |
| 범위 밖 질문에서 하이브리드 검색 결과 없음 | 0/3 | 3/3 |
| 범위 밖 질문에서 키워드 검색 결과 없음 | 0/3 | 3/3 |

- 범위 밖 문항은 FX4VC 회로도, FX4VC 현재 판매가·구매 혜택, RH10WTW 구매 혜택이다. 모델명만 있는 검색과 `%` 입력도 각각 5건에서 0건으로 줄었으며, 서로 다른 iPad 설명서·판본을 조합한 검색은 0건을 유지했다.
- 하이브리드에서 미니워시 고무패킹 청소와 iPad 6.1의 재설정·자동 백업·앱 삭제 질문은 기대 쪽을 모두 가져오지 못했다. 0.713과 0.685 유사도 기준은 이 데이터와 임베딩 모델에서 확인한 값이다. 새 제조사와 판본을 적재하면 적용 범위를 재평가한다.
- 별도로 만든 합성 설명서로 실제 Gemini의 구조화된 답변과 인용 번호를 확인했다. 잘린 JSON, 범위를 벗어난 인용 번호, 근거 부족 응답은 합성 응답 테스트에서 보류 처리했다. 기존 설명서 30문항의 생성 답변 정확도와 전체 응답 시간은 이번에 다시 측정하지 않았다.
- 격리 API에서 선택한 근거만 응답과 저장 메시지에 들어가는지 확인했다. 임베딩 전송 오류에서는 출수구 청소 질문의 청크 ID·순서·점수가 키워드 대조군과 일치했다. 합성 판본으로 범위 지정 여부와 관계없이 개발·운영의 권리 필터가 적용되는지 확인했다.

## 2026-12-12 제품과 판본 검색 비교

로컬 벡터 10,246개가 저장된 동일한 개발 DB에서 제품명을 명시한 질문 6개를 비교했다. 설명서 ID와 판본 ID는 보내지 않았다. `iPad 2` 질문에는 `iOS 6.1`도 명시했다. 두 백엔드에서 같은 Ollama 임베딩 모델과 검색 한도를 사용했다.

| 질문의 제품 | 다른 제품·판본 근거 / 전체 근거, 변경 전 | 변경 후 |
| --- | ---: | ---: |
| Arduino UNO R4 WiFi | 1/5 | 0/4 |
| Raspberry Pi 5 | 3/5 | 0/2 |
| iPad 2 iOS 6.1 | 4/5 | 0/5 |
| LG FX4VC | 0/5 | 0/5 |
| LG WD520MC | 3/5 | 0/5 |
| LG RH10WTW | 5/5 | 0/5 |

6개 질문 모두 키워드 검색에서도 같은 제품·판본 범위를 적용했다. 등록되지 않은 iOS 판본과 본문 이용 범위가 확인되지 않은 삼성 판본은 빈 결과를 반환했다. 제품 ID를 명시한 요청은 해당 제품으로 검색했다. [검색 API](../backend-api.md#post-apiragsearch)

## 2026-12-12 후속 질문의 제품과 판본

같은 개발 DB에서 키워드 검색과 Ollama 하이브리드 검색·Qwen3 4B 생성을 각각 검증했다. 첫 질문에서 `iPad 2 iOS 6.1`을 명시한 뒤 별도 ID 없이 Spotlight 질문을 이어갔다.

| 요청 | 로컬 생성 답변과 인용 |
| --- | --- |
| 모델명을 생략한 6.1 후속 질문 | 첫 홈 화면에서 오른쪽으로 쓸기 또는 홈 버튼. iOS 6.1 27쪽에서 시작하는 검색 절 |
| `iOS 7.1`로 바꾼 뒤 모델명과 판본을 생략한 후속 질문 | 홈 화면 가운데에서 아래로 끌기. iOS 7.1 27쪽에서 시작하는 검색 절 |
| 7.1 대화에서 6.1 판본 ID를 명시 | iOS 6.1 검색 절 인용 |
| 등록되지 않은 `iOS 99` | 답변 보류, 인용 없음 |
| `Raspberry Pi 5`로 전환한 뒤 모델명을 생략한 전원 질문 | Raspberry Pi 5의 전원 공급 장치 섹션 인용 |

키워드 경로에서도 같은 제품·판본으로 검색했다. 새 세션과 독립 검색 요청에서는 이전 세션의 범위를 사용하지 않았다. 비교와 여러 버전 언급, 오류 코드, 제조사·제품군 변경은 회귀 테스트로 확인했다. [채팅 API](../backend-api.md#post-apichatask)

Raspberry Pi 5 전원 후속 질문에서 Qwen3 4B가 `600 mA`를 `6.000 A`로 바꾼 응답을 관찰했다. 수정 후 실제 로컬 모델은 `600 mA`와 적용 조건을 답했다. 같은 오류를 모델 응답에 고정해 주입했을 때는 API가 전원 섹션 발췌문과 출처를 반환했고, 근거에 있는 `600 mA`를 생성한 경우는 생성 답변을 반환했다.

## 2026-12-12 대화에서 설명서 선택

`Spotlight에서 앱을 어떻게 검색해?`를 제품을 고르지 않은 새 대화에서 재시험했다. 변경 전에는 iPhone 3GS 설명서를 인용해 바로 답했다. 변경 후 로컬 하이브리드 모드에서 iPhone 3GS iOS 6.1, MacBook Pro, iPad 2 iOS 7.1과 8.4를 선택지로 표시했다. 키워드 모드에서도 서로 다른 기기의 선택지를 반환했다. 두 모드에서 최초 응답에는 인용문이 없었다.

로컬 모드에서 iPad 2 iOS 7.1을 골라 원래 질문과 후속 질문을 보냈다. 두 답변의 출처는 선택한 판본으로 일치했다. 새 대화에서는 제품 선택지가 다시 나왔다. 질문에서 iOS 6.1을 명시했거나 같은 대화에서 그 판본을 이어받으면 바로 답했고, 미등록 iOS 99는 답을 보류했다. 독립 검색 API는 기존 검색 근거를 반환했다. [채팅 API](../backend-api.md#post-apichatask)

Android 16KB 에뮬레이터의 약 411dp 화면에서 모의 API로 후보 두 개를 표시했다. iPad 판본을 누르자 선택지가 해당 판본의 답변으로 바뀌고 최초 질문은 한 번만 표시됐다. 다음 질문은 같은 세션·설명서·판본 ID로 전송됐다.

## 2026-12-12 공개 링크 제한 후 검색 재검증

같은 30문항과 설명서·판본 ID로 개발 DB의 검색을 재실행했다. 기대 쪽을 상위 5개 근거에 포함한 문항은 키워드 검색 20/27, 로컬 하이브리드 검색 23/27이었다. 두 경로 모두 설명서 범위 밖 3문항에 빈 결과를 반환했다.

합성 설명서로 이전 부모 링크, 개발용 링크, 사용자 정보가 든 URL을 가린 상태에서도 공개 판본의 섹션 링크를 인용하는지 확인했다. 운영 설정의 로컬 하이브리드에서는 개발 전용 발췌문을 반환하지 않았고 Wio Terminal의 공개 섹션 링크는 유지했다. SQL 검색과 인용 응답을 검증했으며, 30문항의 생성 답변 정확도와 응답 시간은 이 실행에서 측정하지 않았다. [API 공개 범위](../backend-api.md#rag-검색답변)

## 2026-12-12 트래커·마이크·공유기 20문항

맥북 개발 DB에 공개 라이선스 설명서 5개와 구간 청크 12개를 추가했다. 카탈로그 검색과 상세 화면에서 각 모델의 판본, 저작자, 이용 조건과 질문 가능 상태를 확인했다. 페이지 번호가 없는 웹 문서는 원문 구간 링크를 인용했다. 새 문서와 질문은 로컬에서 처리했다. [인벤토리](manual-inventory.md#전체-현황) · [원문과 판본](../data-ingestion.md#트래커마이크공유기-설명서)

키워드 검색·발췌와 로컬 하이브리드·Qwen3 4B 생성에 같은 20문항을 보냈다. 질문에 답이 있는 16건은 필요한 사실과 해당 판본·구간의 인용을 기준으로 판정했다. 그중 3건은 모델명 없이 이전 대화를 이어갔다. 근거가 없는 4건은 답변 보류와 빈 인용을 확인했다.

| 경로 | 답변과 인용 일치 | 근거 없는 질문 보류 | 응답 시간 중앙값 |
| --- | ---: | ---: | ---: |
| 키워드 검색과 발췌 | 16/16 | 4/4 | 0.006초 |
| 로컬 하이브리드와 생성 | 14/16 | 4/4 | 1.026초 |

처음 묻는 질문 13건에서는 두 경로 모두 기대 구간이 검색 1위였다. 생성 답변 두 건은 근거 1위를 찾았어도 기준에 못 미쳤다. 기존 30문항의 상위 5개 내 기대 쪽 포함은 키워드 20/27과 로컬 하이브리드 23/27로 이전과 같았다. 기존 범위 밖 세 문항도 두 경로에서 모두 빈 결과였다.

| ID | 제품과 질문 | 기대 답 또는 보류 사유 | 로컬 판정 |
| --- | --- | --- | --- |
| S1 | T1000-A 전원 켜기와 페어링 | 버튼 3초 | 통과 |
| S2 | T1000-B 오프라인 저장 한도 | 1,000건 | 통과 |
| S3 | T1000 전원 끄기 | 버튼 9초 | 통과 |
| S4 | 페어링 중 표시등의 점멸 간격 | 같은 대화에서 초당 한 번 | 통과 |
| E1 | T1000-E 전원 켜기 | 버튼 한 번 | 통과 |
| E2 | T1000-E의 Meshtastic 알림음 메뉴 | Settings의 Ringtone Config | 상위 메뉴 Settings만 답함 |
| E3 | 전원 켠 직후의 LED 점등 시간 | 같은 대화에서 약 1초 | 통과 |
| A1 | XVF3800의 음소거 표시등 | 빨간색 | 통과 |
| A2 | XVF3800 RST 버튼 동작 | 칩·시스템 재시작 | 통과 |
| A3 | XVF3800의 스피커 연결 단자 | 3.5 mm AUX 또는 JST | 근거 1위를 찾고도 답을 보류함 |
| T1 | Omnia 밝기 조절 버튼 위치 | 앞면 | 통과 |
| T2 | Omnia 첫 설정에서 연결 포트와 주소 | LAN, `192.168.1.1` | 통과 |
| T3 | Omnia 업데이트 중 재부팅과 전원 | 전원을 유지하고 업데이트 완료 대기 | 경고 발췌로 통과 |
| T4 | `turris.local`을 쓸 수 있는 OS 버전 | 같은 대화에서 Turris OS 4.0 이상 | 통과 |
| U1 | Omnia NG 밝기 조절 버튼 위치 | 뒷면 | 통과 |
| U2 | Omnia NG 화면이 꺼졌을 때 | 버튼을 눌러 화면 켜기 | 통과 |
| N1 | T1000 보증·무상 반품 기간 | 적재 범위 밖 | 보류 |
| N2 | XVF3800 다이어프램 직경 | 적재 범위 밖 | 보류 |
| N3 | Omnia 벽걸이 나사 간격 | 적재 범위 밖 | 보류 |
| V1 | T1000-E의 오프라인 저장 한도 | T1000-B 수치로 대체하지 않고 보류 | 보류 |

첫 평가에서 생성 답변이 업데이트 중 전원 유지 경고와 모순되는 문장을 반환했다. 이제 첫 근거가 경고 유형인 T3은 키워드·하이브리드 두 경로에서 같은 경고 구간을 그대로 반환한다. Omnia NG는 별도 판본을 추가해 기본 Omnia의 앞면 버튼과 NG의 뒷면 버튼을 구분했다. A3은 첫 키워드 결과가 비어 `스피커`로 재검색했고 기대 구간을 발췌했다. [답변 규칙](../rag-pipeline.md#4-답변과-폴백)

## 2026-12-12 로컬 답변의 메뉴 경로와 연결 단자

같은 20문항을 맥북의 개발 DB와 Qwen3 4B로 다시 평가했다. 답변 16건은 필요한 정보를 모두 답했는지와 각 인용이 의도한 설명서·판본·구간에 연결되는지 확인했다. 제품명 없이 이어진 3건은 기존 대화와 판본을 유지했다. 범위 밖 4건은 답변 보류와 빈 인용을 반환했다.

| 문항 | 수정 전 실제 모델 응답 | 수정 후 채팅 응답 | 수정 후 시간 |
| --- | --- | --- | ---: |
| E2 · T1000-E의 알림음을 바꾸려면 Meshtastic 앱에서 어느 메뉴를 열어야 해요? | `Settings`만 답함 | `Settings`를 열고 `Ringtone Config`로 이동. 알림음 설정 구간 인용 | 1.368초 |
| A3 · XVF3800 스피커는 어느 단자에 연결하나요? | `insufficient_evidence`로 보류 | `3.5 mm AUX` 또는 `JST` 커넥터. 스피커 연결 구간 인용 | 2.876초 |

로컬 모델은 구체적인 경로와 선택지를 답하도록 설정했다. A3은 같은 판본의 구간을 전달한 첫 요청에서 보류했고, 첫 구간만 전달한 재시도에서 두 단자를 답했다. 전원 업데이트 경고 문항은 경고 발췌와 원문 출처를 그대로 반환했다. [재시도와 검증 규칙](../rag-pipeline.md#4-답변과-폴백)

키워드 검색·발췌와 로컬 하이브리드·생성 모두 20/20이었다. 로컬 답변 시간 중앙값은 이번 실행에서 1.526초였으며, 이전 20문항 실행에서는 1.026초였다. 별도의 기존 30문항 검색 검증은 문항별 판정이 유지됐다. 기대 쪽 포함은 각각 20/27과 23/27이며 범위 밖 3건은 두 경로 모두 근거가 비어 있었다.

## 2026-12-12 키보드 컴퓨터와 3D 프린터

Raspberry Pi 400·500·500+의 한국어 웹 안내와 LulzBot TAZ SideKick 289·747의 영문 공용 PDF를 개발 DB에 추가했다. 새 청크 74개는 Qwen3 Embedding으로 임베딩했다. 기존 Gemini 벡터 10,253개의 집계 해시는 유지됐다. 평가 답변은 맥북의 Qwen3 4B로 생성했다. [모델별 출처와 적재 절차](../data-ingestion.md#raspberry-pi-키보드-컴퓨터) · [SideKick 원문과 적재 절차](../data-ingestion.md#lulzbot-taz-sidekick-3d-프린터)

격리 DB의 운영 설정에서 Raspberry Pi 11문항을 평가했다. 답변 가능 10건 모두 올바른 모델과 원문 구간을 인용했고, 키캡 하나의 무게를 묻는 범위 밖 질문은 인용 없이 보류했다. 생성 답변의 시간 중앙값은 2.038초였다. 개발 DB에서도 500+로 백라이트 밝기를 높이는 질문에 이어 모델명 없이 낮추는 방법을 물었을 때, 같은 구간을 근거로 각각 `Fn + F6`과 `Fn + F5`를 확인했다.

SideKick 두 모델 별칭은 같은 영문 PDF 판본을 반환한다. 초기 4문항 중 USB 상태와 모델별 자동 측정은 원하는 61쪽을 인용하지 못했다. 파일 해시와 쪽수를 검증해 60·61·67쪽의 한국어 요약 청크 네 개를 추가했다. 원문 100쪽과 추출 청크 55개의 내용 해시는 유지됐다. 초기에 사용한 4문항과 표현을 바꾼 2문항 모두 기대 답변과 PDF 쪽을 확인했다.

| 문항 | 확인된 답 | 인용 |
| --- | --- | --- |
| USB 연결 없이 SD 카드로 인쇄 | gLCD와 SD 카드 준비, Cura에서 파일 저장, `Print from Media`에서 선택 | [60쪽](https://download.lulzbot.com/SideKick/Documents/SK_User_Guide.pdf#page=60) |
| Cura 연결 후 USB 상태 표시 | `USB device available`에서 `Connected via USB`로 바뀜 | [61쪽](https://download.lulzbot.com/SideKick/Documents/SK_User_Guide.pdf#page=61) |
| 289·747의 자동 베드 측정 지점 수 | 289는 9지점, 747은 16지점 | [61쪽](https://download.lulzbot.com/SideKick/Documents/SK_User_Guide.pdf#page=61) |
| SK175·SK285 필라멘트 지름 | 각각 1.75 mm, 2.85 mm | [67쪽](https://download.lulzbot.com/SideKick/Documents/SK_User_Guide.pdf#page=67) |
| 747이 플랫폼 높이 지도를 만들 때 확인하는 위치 수 | 16지점 | [61쪽](https://download.lulzbot.com/SideKick/Documents/SK_User_Guide.pdf#page=61) |
| 상단 표시줄에서 289 연결 성공 확인 | `Connected via USB` 확인 | [61쪽](https://download.lulzbot.com/SideKick/Documents/SK_User_Guide.pdf#page=61) |

## 2026-12-12 Raspberry Pi 카메라와 Purism

개발 DB를 운영 설정으로 연결한 API에서 공식 공개 라이선스 설명서 5개를 평가했다. 맥북의 Qwen3 Embedding과 Qwen3 4B를 사용했다. 답변 가능 18건에서 기대 답과 판본 및 인용 위치를 확인했고, 설명서 범위 밖 2건은 인용 없이 보류했다. 20건의 응답 시간 중앙값은 2.054초였다. 두 문항은 제품을 선택하지 않고 질문에 모델명을 넣어 검색했다. [등록 판본과 권리 근거](manual-inventory.md#2026-12-12-카메라와-purism)

격리 DB 첫 실행에서 HQ Camera 광각 렌즈 질문에 초점거리 6 mm 대신 최소 촬영 거리 0.2 m를 답했다. 요약에서 두 측정값의 명칭을 구분하자 같은 질문에 6 mm를 반환했다. 수정한 요약으로 개발 DB에서 20문항을 다시 실행했다.

| 제품 | 질문 | 확인한 답과 위치 |
| --- | --- | --- |
| Camera Module 3 | 사진 해상도는 몇 픽셀인가요? | 4608 × 2592. [사양](https://www.raspberrypi.com/documentation/accessories/camera-module-3.html#camera-module-3) |
| Camera Module 3 NoIR | NoIR에도 적외선 필터가 들어 있나요? | 적외선 필터가 없다. [변형 모델](https://www.raspberrypi.com/documentation/accessories/camera-module-3.html#variants) |
| Camera Module 3 NoIR | 자동 초점이 적외선 조명에서 느린 이유가 뭐예요? | 대비 검출(CDAF)을 사용한다. [자동 초점](https://www.raspberrypi.com/documentation/accessories/camera-module-3.html#camera-module-3-autofocus) |
| HQ Camera | 선택할 수 있는 렌즈 마운트 두 종류는 무엇인가요? | M12와 C/CS. [사양](https://www.raspberrypi.com/documentation/accessories/high-quality-camera.html#hq-camera) |
| HQ Camera | 적외선 필터를 제거하면 보증은 어떻게 되나요? | 보증이 무효가 된다. [필터 경고](https://www.raspberrypi.com/documentation/accessories/high-quality-camera.html#transmission-characteristics) |
| HQ Camera | C/CS 마운트에서 권장 광각 렌즈의 초점 거리는 얼마인가요? | 6 mm. [C/CS 렌즈](https://www.raspberrypi.com/documentation/accessories/high-quality-camera.html#ccs-lenses) |
| HQ Camera | M12 마운트용으로 권장하는 렌즈는 어떤 것인가요? | 8 mm, 25 mm, 어안 렌즈. [M12 렌즈](https://www.raspberrypi.com/documentation/accessories/high-quality-camera.html#m12-lenses) |
| HQ Camera | 두 대에서 유선 동기 촬영에 어떤 핀을 쓰나요? | XVS. [동기 촬영](https://www.raspberrypi.com/documentation/accessories/high-quality-camera.html#synchronous-captures) |
| AI Camera | 시작 예제는 어떤 Raspberry Pi 기기를 기준으로 하나요? | Raspberry Pi 4 Model B 또는 Raspberry Pi 5. [예제 조건](https://www.raspberrypi.com/documentation/accessories/ai-camera.html#prerequisites) |
| AI Camera | IMX500 펌웨어 설치 명령은 무엇인가요? | `sudo apt install imx500-all`. [펌웨어 설치](https://www.raspberrypi.com/documentation/accessories/ai-camera.html#install-the-imx500-firmware) |
| AI Camera | 펌웨어 설치가 끝난 다음 어떤 명령으로 재부팅하나요? | `sudo reboot`. [재부팅](https://www.raspberrypi.com/documentation/accessories/ai-camera.html#reboot) |
| AI Camera | MobileNet SSD 객체 검출 미리보기를 실행하는 명령은 무엇인가요? | `rpicam-hello`로 `imx500_mobilenet_ssd.json`을 사용한다. [객체 검출](https://www.raspberrypi.com/documentation/accessories/ai-camera.html#object-detection) |
| Librem 16 | 어느 포트로 충전하고 어떻게 처음 켜나요? | USB-C로 충전하고 전원 버튼을 누른다. [처음 켜기](https://docs.puri.sm/Hardware/l16/overview/getting_started.html#power-on-the-laptop) |
| Librem 16 | PureOS 초기 설정할 때 개인정보가 필요한가요? | 개인정보 제공이 필요 없다. [초기 설정](https://docs.puri.sm/Hardware/l16/overview/getting_started.html#start-using-pureos) |
| Librem 16 | 킬 스위치를 끄면 부품 연결은 어떻게 되나요? | 해당 부품의 물리적 연결이 끊긴다. [킬 스위치](https://docs.puri.sm/Hardware/l16/overview/getting_started.html#hardware-kill-switches) |
| Librem 16 | M.2 저장 장치 슬롯 개수와 길이 규격은요? | 슬롯 2개, 2280. [하드웨어 사양](https://docs.puri.sm/Hardware/l16/overview/specs.html#hardware) |
| Librem 5 | 충전 중이거나 완충되면 표시등이 어떻게 바뀌나요? | 충전 중에는 빨간색, 완충되면 꺼진다. [PDF 5쪽](https://docs.puri.sm/_downloads/5428785492e7ac9479bfc906d8b806b1/Librem5-Quick-Start-1.3.5.pdf#page=5) |
| Librem 5 | 전원 버튼은 표시등이 무슨 색이 될 때까지 누르나요? | 초록색. [PDF 6쪽](https://docs.puri.sm/_downloads/5428785492e7ac9479bfc906d8b806b1/Librem5-Quick-Start-1.3.5.pdf#page=6) |
| Librem 16 | 오늘 최저가는 얼마예요? | 근거가 없어 보류. |
| Camera Module 3 | 세탁기 통세척은 어떤 버튼으로 실행하나요? | 근거가 없어 보류. |

## 2026-12-12 한글 제품 별칭과 영어 후속 질문

같은 격리 PostgreSQL과 Qwen3를 사용해 이전 커밋 `d760d90`과 수정본을 비교했다. 이전 API는 `리브렘 5`의 저장 장치 질문에 Librem 16 근거도 검색했고, 한국어 모델명으로 충전 표시를 물으면 판본 선택을 안내했다. 영어 질문에도 한국어로 답했다.

최종 API에서 11개 확인 항목을 통과했고, 위의 카메라·Purism 20문항도 다시 통과했다. 한국어 질문에 이어 `What about when it is fully charged?`라고 묻는 과정은 Chrome에서도 확인했다. Gemini의 언어 지침과 이전 질문 제외는 공급자 요청을 모의한 테스트에서 확인했다.

| 확인 항목 | 결과 |
| --- | --- |
| `리브렘 5`로 노트북 전용 M.2 슬롯을 검색하고 질문 | 검색은 Librem 5 판본으로 제한됐고 채팅은 근거 없이 답을 보류했다. |
| 설명서를 지정하지 않고 `리브렘 5의 충전 표시등은 어떤 색인가요?`라고 질문 | 빨간색으로 답하고 [Librem 5 PDF 5쪽](https://docs.puri.sm/_downloads/5428785492e7ac9479bfc906d8b806b1/Librem5-Quick-Start-1.3.5.pdf#page=5)을 인용했다. |
| 같은 대화에서 영어로 완충 상태를 후속 질문 | 표시등이 꺼진다고 영어로 답했다. 인용은 끝까지 같은 판본이었으며 PDF 3–7쪽 범위에 물리 5쪽이 포함됐다. |
| 같은 대화에서 `리브렘 16`의 M.2 슬롯을 질문하고 길이 규격을 다시 질문 | 두 슬롯과 2280 규격을 [Librem 16 사양](https://docs.puri.sm/Hardware/l16/overview/specs.html#hardware)에서 인용했다. 생성 답변이 `리브렘 1`로 잘못 적은 문항에는 확인된 원문 발췌를 반환했다. |
| Librem 5 충전 질문을 영어로 보내고, 한글 별칭이 섞인 영어 질문도 전송 | 충전 중에는 빨간색, 완충되면 꺼진다고 영어로 답했다. 두 인용의 범위에 PDF 5쪽이 포함됐다. |
| AI Camera IMX500의 설치 방법을 영어로 질문 | 한국어 요약 청크에서 명령어 `sudo apt install imx500-all`을 찾아 영어로 설치 항목을 설명했다. [펌웨어 설치](https://www.raspberrypi.com/documentation/accessories/ai-camera.html#install-the-imx500-firmware) |
| HQ Camera 필터 제거 경고와 제품 범위 밖 질문을 영어로 요청 | 발췌 안내와 근거 부족 안내는 영어로 표시했다. [필터 제거 경고](https://www.raspberrypi.com/documentation/accessories/high-quality-camera.html#transmission-characteristics)의 저장 본문은 그대로 인용했다. |

## 2026-12-12 여러 쪽에 걸친 PDF 인용 링크

같은 격리 PostgreSQL, 로컬 Qwen3와 Librem 5 빠른 시작 설명서 1.3.5 판본으로 충전 표시등의 색을 영어로 물었다. 이전 API(`ca388ad`)와 수정 API는 모두 충전 중 빨간색, 완충 후 꺼짐이라고 답했다. 이전 API의 채팅 링크는 PDF 3쪽을 열었다. 수정 API는 근거 범위 3–7쪽과 발췌문을 유지하고 해당 설명이 있는 PDF 5쪽을 열었다. 검색 API는 인용 시작 쪽인 3쪽을 반환했다. [Librem 5 빠른 시작 PDF 5쪽](https://docs.puri.sm/_downloads/5428785492e7ac9479bfc906d8b806b1/Librem5-Quick-Start-1.3.5.pdf#page=5)

한국어 첫 질문은 기존 단일 쪽 근거로 PDF 5쪽을 열었다. 같은 대화에서 완충 상태를 영어로 물었을 때 표시등이 꺼진다고 답했고, 3–7쪽 범위에 있는 원문 구절을 확인해 채팅 링크로 5쪽을 반환했다.

## 2026-12-12 System76과 LipSync

외부 AI를 비활성화한 운영 설정의 격리 PostgreSQL과 로컬 Qwen3에서 11문항을 확인했다. 답변 가능 10건에서 판본, 답변과 인용 위치가 모두 일치했고 범위 밖 1건은 인용 없이 보류했다. 카탈로그에서 `입력 장치` 하위 분류의 LipSync를 확인했고, System76의 네 모델 코드가 각각 해당 계열 판본을 선택했다.

기존 설명서가 포함된 개발 DB에서 같은 11문항 중 10개를 통과했다. 판본을 선택하지 않고 `LipSync`만 입력한 한 문항은 Wio Terminal과 Turris Omnia 근거도 검색해 제품·판본 선택 안내를 표시했다. `LipSync V4`를 명시해 같은 질문을 추가로 보냈을 때 `JOY`와 PDF 11쪽을 반환했다. [DATA-10 수정과 재검증](#2026-12-12-단일-모델명과-비교-근거)

| 질문 범위 | 확인한 답과 위치 |
| --- | --- |
| LipSync 조이스틱과 Hub 연결 | `JOY` 포트. Chrome에서 검색 결과, 4.1 판본 상세, 채팅 답변을 거쳐 PDF 뷰어가 51쪽 중 11쪽을 여는 것을 확인했다. [11쪽](https://cdn.jsdelivr.net/gh/makersmakingchange/LipSync@eb158862de0eed5a05579fa49f0ec45a6a1fe7c7/Documentation/LipSync_User_Guide.pdf#page=11) |
| LipSync 작동 모드와 USB 준비 상태 | USB Mouse 보라색, Wireless Mouse 파란색, USB Gamepad 노란색. USB 연결 후 `Ready for use`를 표시. [14쪽](https://cdn.jsdelivr.net/gh/makersmakingchange/LipSync@eb158862de0eed5a05579fa49f0ec45a6a1fe7c7/Documentation/LipSync_User_Guide.pdf#page=14) · [15쪽](https://cdn.jsdelivr.net/gh/makersmakingchange/LipSync@eb158862de0eed5a05579fa49f0ec45a6a1fe7c7/Documentation/LipSync_User_Guide.pdf#page=15) |
| LipSync Bluetooth 이름과 메뉴 버튼 | `LS_<Device-ID>`의 ID는 영숫자 8자리이며, 인용 범위 17–19쪽에서 17쪽을 직접 열었다. `Next`로 다음 메뉴 이동, `Sel`로 현재 항목 선택. [17쪽](https://cdn.jsdelivr.net/gh/makersmakingchange/LipSync@eb158862de0eed5a05579fa49f0ec45a6a1fe7c7/Documentation/LipSync_User_Guide.pdf#page=17) · [30쪽](https://cdn.jsdelivr.net/gh/makersmakingchange/LipSync@eb158862de0eed5a05579fa49f0ec45a6a1fe7c7/Documentation/LipSync_User_Guide.pdf#page=30) |
| System76 `lemp13-b` 전원 LED와 키보드 백라이트 | 노란색이 계속 켜지면 전원이 꺼진 상태에서 충전 중. 백라이트는 `Fn+F4`. [전원 LED](https://system76.com/tech-docs/models/lemp13/external-overview/#led-indicators) · [단축키](https://system76.com/tech-docs/models/lemp13/external-overview/#keyboard-shortcuts) |
| System76 `lemp14`·`lemp14-b` 백라이트와 화면 밝기 | 14인치 백라이트는 `Fn+F4`, 16인치 백라이트는 `Fn+*`·`Fn+-`·`Fn++`. 화면 밝기는 `Fn+F8`·`Fn+F9`. [14인치](https://system76.com/tech-docs/models/lemp14/external-overview/#14-model-lemp14-only) · [16인치](https://system76.com/tech-docs/models/lemp14/external-overview/#16-model-lemp14-b-only) · [공통 단축키](https://system76.com/tech-docs/models/lemp14/external-overview/#both-models) |

## 2026-12-12 단일 모델명과 비교 근거

개발 DB의 설명서 205개와 청크 10,430개를 복제한 격리 DB에 이전 API(`f18f587`)와 수정 API를 연결해서 로컬 Qwen3로 비교했다. 이전 API는 `LipSync 조이스틱의 인터페이스 케이블을 허브의 어느 포트에 꽂나요?`에 LipSync와 Turris Omnia의 근거를 함께 검색해 제품 선택으로 돌아갔다.

| 확인 항목 | 수정 결과 |
| --- | --- |
| 설명서 선택 없이 입력한 `LipSync`, `립싱크`, `립싱크의`, 영어 문장 속 `LipSync` | 모두 LipSync 판본에서 `JOY`로 답하고 PDF 11쪽을 열었다. 기존 Chrome 프로필에서도 `립싱크의`로 질문해 뷰어의 11/51쪽을 확인했다. |
| 같은 대화에서 USB 준비 상태를 묻고 `lemp14-b`로 제품 전환 | LipSync의 `Ready for use`와 PDF 15쪽을 인용했고, 제품 전환 뒤에는 16인치 모델의 백라이트 단축키 구간만 인용했다. |
| `LipSync Classic`, `립싱크 클래식`, `LipSync V7` | 검색과 채팅에서 근거를 반환하지 않았다. 미등록 변형을 물은 뒤 이어서 기능만 질문해도 이전 등록 판본을 가져오지 않았다. |
| LipSync와 16인치 Lemur Pro 표시등 비교 | LipSync의 모드 표시등과 Lemur의 충전·상태 표시등에 답하며 두 공식 근거를 인용했다. 생성 답변에서 Lemur의 노란색 표시 조건 중 전원 꺼짐이 생략됐다. [LipSync PDF 14쪽](https://cdn.jsdelivr.net/gh/makersmakingchange/LipSync@eb158862de0eed5a05579fa49f0ec45a6a1fe7c7/Documentation/LipSync_User_Guide.pdf#page=14) · [System76 표시등](https://system76.com/tech-docs/models/lemp14/external-overview/#led-indicators) |
| LipSync와 미등록 V7 비교, 두 제품의 키보드 백라이트 비교 | 미등록 모델 비교와 한쪽 설명서에서만 관련 정보를 찾은 비교 모두 인용 없이 보류했다. |

기존 카메라·Purism 평가 20문항과 System76·LipSync 평가 11문항을 같은 복제본에서 다시 통과했다. System76·LipSync 평가에는 직전 개발 DB에서 제품 선택으로 돌아갔던 `LipSync` 단일 모델명 질문이 포함됐다.

## 2026-12-12 표시등의 전원 조건

설명서 205개가 있는 개발 DB 복제본과 로컬 Qwen3를 사용했다. `bd913a4`에서 LipSync와 `lemp14-b`의 표시등을 비교하면 두 곳을 인용하면서도 Lemur의 노란색 LED를 단순히 충전 중으로 설명했다. 인용된 설명서는 노란색이 계속 켜질 때 전원이 꺼진 채 충전 중이라고 안내한다. [LipSync PDF 14쪽](https://cdn.jsdelivr.net/gh/makersmakingchange/LipSync@eb158862de0eed5a05579fa49f0ec45a6a1fe7c7/Documentation/LipSync_User_Guide.pdf#page=14) · [System76 전원 상태 안내](https://system76.com/tech-docs/models/lemp14/external-overview/#led-indicators)

수정 API는 같은 비교에서 인용한 두 설명서의 발췌문을 제목별로 표시했다. Chrome 채팅 본문에서 `노란색으로 계속 켜져 있으면 전원이 꺼진 상태에서 충전 중입니다.`를 읽을 수 있었고, LipSync PDF와 System76 섹션의 인용 버튼이 각각 표시됐다.

같은 판본으로 노란색과 불이 꺼진 경우를 각각 물었다. 한국어 답변은 전원·충전 상태를 함께 설명했고, 영어 질문은 기존과 같이 영어 안내와 저장된 한국어 발췌문을 반환했다. LipSync의 모드별 색은 조건 없이 답했으며, 미등록 V7 비교는 인용 없이 보류했다. 표시에 필요한 전원 상태를 생략하거나 뒤집고 다른 제품이나 다른 색의 조건을 가져오는 형태도 테스트에 포함했다.

카메라·Purism 20문항과 System76·LipSync 11문항을 재실행했다. 31문항이 모두 통과했고 System76·LipSync의 PDF 문항 다섯 개에서 정확한 파일 쪽 링크가 유지됐다.

## 2026-12-12 영어 질문의 키워드 검색

설명서 205개가 있는 개발 DB 복제본에서 이전 API(`6694857`)와 수정 API를 비교했다. 실제 LipSync 4.1로 시험했다. 앞선 iOS 검증에 쓴 임시 판본에는 11쪽의 한국어 청크 한 개만 있어서, 임베딩을 끈 상태에서 `JOY`가 빠진 영어 질문을 보류했다.

| 질문과 모드 | 수정 전 | 수정 후 |
| --- | --- | --- |
| `Where should I connect the joystick to the LipSync Hub?` · 로컬 하이브리드 | 연결법이 포함된 10–12쪽 청크 5위. 채팅은 JOY 포트와 PDF 11쪽 인용. | 같은 청크 3위. 채팅은 JOY 포트와 PDF 11쪽 인용. |
| 같은 질문 · 임베딩 연결 실패, 로컬 답변 모델 정상 | 비교 기준 미측정. | 키워드 검색으로 전환해 10–12쪽을 후보에 포함하고, 채팅에서 JOY 포트와 PDF 11쪽 인용. |
| `What is the interstellar holoprojector retrofit price?` · 판본 지정 | 키워드 검색에서 무관한 근거 5건을 찾았고, 생성 없이 답하면 12–13쪽을 인용했다. | 키워드와 로컬 하이브리드 모두 검색 근거 0건. 채팅에서 인용 없이 보류. |

긴 영어 연결 질문, `JOY`를 명시한 질문, 한국어 연결 질문도 로컬 하이브리드에서 실제 파일 11쪽을 인용했다. 모델을 모두 끈 키워드 검색에서는 연결법이 있는 청크가 여전히 첫 번째로 오지 않았다. [LipSync PDF 11쪽](https://cdn.jsdelivr.net/gh/makersmakingchange/LipSync@eb158862de0eed5a05579fa49f0ec45a6a1fe7c7/Documentation/LipSync_User_Guide.pdf#page=11)

질문 대상과 설명서의 대상이 다른 경우는 남아 있다. 냉장고나 설명서에 없는 홀로그램 스캐너를 연결하는 질문에 로컬 Qwen3가 조이스틱의 절차를 잘못 적용했다. 절차 대상의 일치를 강조한 별도 프롬프트 실험에서도 냉장고 질문의 오답이 재현됐다.

기존 카메라·Purism 20문항과 System76·LipSync 11문항에서 기대한 답변과 근거 또는 보류가 모두 유지됐다. LipSync PDF 평가 5건에서 실제 파일 쪽 링크를 확인했다.

## 2026-12-12 연결 질문의 부품과 판본 확인

개발 DB 복제본의 LipSync 4.1과 LulzBot TAZ SideKick 설명서에 대해 이전 API(`24c9cb5`)와 수정 API를 로컬 Qwen3로 비교했다. 영어 연결 질문에 나온 부품과 연결 위치는 같은 설명 문장에서 확인한다. 발췌문이 케이블 종류 등을 명시적으로 정의하면 그 이름도 대조한다.

| 질문 | 이전 결과 | 수정 결과 |
| --- | --- | --- |
| LipSync 허브에 냉장고 또는 홀로그램 스캐너 연결 | 조이스틱 절차를 적용하고 PDF 11쪽을 인용했다. | 판본을 지정한 질문과 모델명이 들어간 일반 질문에서 인용 없이 보류했다. |
| 식기세척기 안에서 LipSync 조이스틱 연결 | 조이스틱 장착 안내를 인용했다. | 연결 위치 근거가 없어 보류했다. |
| LipSync 조이스틱에 USB 케이블 직접 연결 | USB 모드 안내를 읽고 조이스틱에 직접 연결한다고 답했다. | USB는 근거 없이 보류하고 RJ11로 물으면 케이블과 PDF 11쪽을 반환했다. |
| 등록된 SideKick 747의 USB 케이블 연결 | 올바른 절차와 PDF 23쪽을 반환했다. | 같은 절차와 PDF 23쪽을 유지했다. 커피 분쇄기 연결 질문은 인용 없이 보류했다. |

질의 임베딩이 실패하도록 설정한 API에서도 잘못된 USB·냉장고·스캐너 연결 질문에 인용을 반환하지 않았다. 조이스틱 케이블 질문에 `JOY`와 11쪽을 반환하더라도, 모호한 영어 질문에서는 로컬 모델이 조이스틱 쪽 `Hub Port`를 허브 쪽 이름으로 잘못 부른 사례가 남아 있다. [LipSync PDF 11쪽](https://cdn.jsdelivr.net/gh/makersmakingchange/LipSync@eb158862de0eed5a05579fa49f0ec45a6a1fe7c7/Documentation/LipSync_User_Guide.pdf#page=11)

연결 대상을 그대로 두고 케이블만 바꿔 물었다. `using a USB cable`에는 답변을 보류했고, `using an RJ11 cable`에는 PDF 11쪽과 케이블 정의가 있는 4–6쪽을 인용했다.

기존 카메라·Purism 및 System76·LipSync 평가 31문항의 답변과 인용도 유지됐다. LipSync PDF 평가 5건에서 해당 파일 쪽 링크를 확인했다.

## 2026-12-12 디스플레이와 개방형 기기

개발 DB 복제본에 공식 웹 설명서 6개를 적재하고 운영 설정의 API에서 로컬 Qwen3 4B와 Qwen3 Embedding 0.6B로 질문 29건을 실행했습니다. 정답을 확인할 수 있는 문항은 예상 원문 구간과 선택한 설명서·판본의 인용을 함께 검사했습니다. [원문과 판본](manual-inventory.md#2026-12-12-디스플레이확장-보드와-개방형-기기)

| 설명서 | 첫 실행 | 확인한 내용 |
| --- | ---: | --- |
| Raspberry Pi Touch Display | 3/4 | Pi 5 연결 케이블, 콘솔 회전, 터치 끄기. 해상도와 최대 동시 터치 수를 함께 물은 문항은 해상도가 빠졌습니다. |
| Raspberry Pi Touch Display 2 | 5/5 | 10인치 해상도와 터치 수, 7인치 케이블, 10인치의 Pi 4B 연결 제한, 화면 회전과 가상 키보드. |
| Raspberry Pi M.2 HAT+ | 6/6 | Compact의 2230 SSD, 표준형의 케이스 장착, NVMe 인식·부팅, 전원 분리와 PCIe Gen 3 불안정 가능성. |
| System76 Darter Pro | 4/4 | `darp10`과 `darp10-b` 백라이트 키 차이, SSD 슬롯과 메모리 규격. |
| Turris MOX | 4/4 | SFP 구성의 WAN·LAN 포트, 단일 포트 초기 설정, 부팅 LED와 로컬 설정 주소. |
| AirGradient Open Air O-1PST | 4/4 | PM1·PM2 센서 단자, 5 V·2 A 전원, 외함과 Home Assistant 자동 검색. |
| 설명서 범위 밖 질문 | 2/2 | 현재 최저가와 미등록 Touch Display 3 질문을 인용 없이 보류했습니다. |

첫 실행은 29건 중 28건이 통과했고 응답 시간 중앙값은 5.1초였습니다. 해상도가 빠진 문항에도 예상 원문 구간이 반환됐습니다. 가로×세로 픽셀 수와 최대 동시 터치 수를 명시해 다시 묻자 800×480 픽셀과 10점을 모두 답했습니다. [초대 Touch Display 사양](https://www.raspberrypi.com/documentation/accessories/display.html#features)

맥북 개발 DB에서도 여섯 설명서별 대표 질문, Touch Display 2의 보드 호환성, 미등록 모델 질문까지 8건을 다시 실행해 모두 통과했습니다. 새 청크 39개는 전부 현재 본문 해시와 일치하는 로컬 벡터를 갖췄고 기존 Gemini 벡터 10,253개의 내용은 동일했습니다. [개발 DB 집계](manual-inventory.md#개발-db-집계)

## 2026-12-12 복합 사양 질문과 화면 모델 선택

개발 DB 복제본에서 동일한 Qwen3 4B로 `화면의 기본 해상도와 동시에 터치할 수 있는 지점은 몇 개인가요?`를 재현했습니다. 기존 API는 최대 10점만 답했습니다. 수정한 API는 같은 질문에 800×480 픽셀과 최대 10점을 답했고, 두 응답 모두 초대 모델의 사양 구간을 인용했습니다. [초대 Touch Display 사양](https://www.raspberrypi.com/documentation/accessories/display.html#features)

Touch Display 2에서는 질문 문장을 그대로 두고 선택한 모델만 바꿨습니다. 7인치는 720×1280 픽셀·5점, 10인치는 1200×1920 픽셀·10점을 답했습니다. 화면 크기를 지정하지 않았을 때는 크기별 사양이 포함된 발췌문을 반환했습니다. [Touch Display 2 사양](https://www.raspberrypi.com/documentation/accessories/touch-display-2.html#features)

임베딩 포트를 연결할 수 없게 설정한 검증에서도 초대·7인치·10인치의 세 사양 질문이 키워드 검색으로 전환해 같은 수치와 원문 구간을 반환했습니다. 미등록 모델 질문도 인용 없이 보류해 총 4건이 통과했습니다.

회귀 테스트는 한쪽 값만 답한 경우, 다른 화면 크기의 수치를 섞은 경우, 수치는 맞지만 모델 표기가 틀린 경우에 설명서 발췌문을 반환하는지 확인합니다. 전각 숫자나 줄바꿈 방지 하이픈이 포함된 화면 크기 표기도 선택한 모델로 처리합니다.

38문항 전체 실행에서 37건이 통과했습니다. 화면 크기와 회전 메뉴를 함께 물은 1건은 크기에 픽셀 해상도를 적고 메뉴의 마지막 항목을 빠뜨렸습니다. 인용문에 나온 대각선 길이도 확인하도록 보완한 뒤, 같은 질문에서 7인치와 `Orientation`이 적힌 두 원문 구간을 반환했습니다. 이 보완 조건은 38문항 중 해당 질문에만 적용됐고, 최종 코드에서 대표 사양·설정과 근거가 부족한 질문 7건도 다시 확인했습니다. [화면 사양](https://www.raspberrypi.com/documentation/accessories/display.html#features) · [회전 메뉴](https://www.raspberrypi.com/documentation/accessories/display.html#with-the-desktop)

## 2026-12-13 Debug Probe와 Meerkat `meer10`

공식 웹 판본을 한국어로 요약한 16개 구간을 평가했습니다. 개발 DB 복제본에서 Qwen3 4B와 Qwen3 Embedding 0.6B로 첫 18문항을 실행했습니다. 답변에 사용한 설명서·판본과 공식 구간을 확인했고, 최저가와 미등록 모델 질문은 인용 없이 보류했습니다. [설명서 인벤토리](manual-inventory.md#3-컴퓨터주변기기)

| 설명서 | 첫 실행 검토 | 확인한 범위 |
| --- | ---: | --- |
| Raspberry Pi Debug Probe | 7/8 | 입출력 공칭 전압, 케이블 색과 접지, 표시등, Pico H의 SWD 연결, UART 장치 경로, 펌웨어 표기 |
| System76 Meerkat `meer10` | 6/8 | 수리 전 전원과 주변기기 분리, 하판 힌지, CPU별 SSD 규격, 메모리, VESA 장착 조건. 후면 확장 카드와 무선 카드 문항에는 다른 SSD 장착 위치가 섞였습니다. |
| 설명서 범위 밖 질문 | 2/2 | 온라인 최저가와 등록하지 않은 `meer999` 질문 |

필수 답변 표현과 인용만 검사한 첫 점수는 17/18이었습니다. 답변 전문을 검토해 Meerkat 두 문항에 섞인 다른 슬롯 설명까지 반영한 결과는 15/18입니다. Pico H UART 문항은 공식 근거와 `RX→TX`를 반환했고 Debug Probe 본체 `U` 포트는 빠졌습니다. 맥북 개발 DB의 첫 대표 질문 6건은 모두 통과했습니다. [Pico H 연결 원문](https://www.raspberrypi.com/documentation/microcontrollers/debug-probe.html#getting-started) · [Meerkat 정비 원문](https://system76.com/tech-docs/models/meer10/repairs)

인용에 있는 `U` 포트나 요청한 전기 단위가 생성 답변에서 빠지면 설명서 발췌문을 표시하도록 보완했습니다. Meerkat 설명서의 후면 확장 카드 선택지와 별도의 무선 카드 슬롯을 구분했고, 공식 문서에 있는 안테나 핀 손상 주의를 함께 보존했습니다. 보완한 복제본에서 공칭 전압 `3.3 V`, UART `U` 포트 및 `RX→TX`, 후면의 2280 SSD·2.5GbE 선택지, Core 3의 `Intel BE202`와 M.2 2230 E-key 슬롯을 다시 확인했습니다. [공칭 전압](https://www.raspberrypi.com/documentation/microcontrollers/debug-probe.html#the-debug-probe) · [후면 확장 카드](https://system76.com/tech-docs/models/meer10/repairs#replacing-an-expansion-card) · [무선 카드](https://system76.com/tech-docs/models/meer10/repairs#replacing-the-wireless-card)

디버깅 도구와 케이블 고정 장치 질문을 추가한 20문항에서 자동 검사는 모두 통과했습니다. 답변 전문 검토 결과는 19/20이며, 응답 중앙값은 5.5초였습니다. 두 번째 M.2 슬롯 문항에서는 기본 2242 규격과 2280용 어댑터를 맞혔습니다. 답변에 첫 번째 슬롯에도 같은 어댑터를 쓸 수 있고 그 SSD를 먼저 빼야 한다는 오류가 있었습니다. 공식 문서에서 2280용 어댑터는 두 번째 슬롯에 장착합니다. [M.2 드라이브 교체 원문](https://system76.com/tech-docs/models/meer10/repairs#replacing-an-m2-drive)

임베딩 포트 연결을 차단한 복제본의 전압·UART·수리 전 조치·메모리 질문 4건은 모두 키워드 검색으로 전환했고 예상 원문 구간을 반환했습니다. 실제 맥북 개발 DB에서도 전압·UART·후면 확장 카드·무선 카드 4건을 다시 확인했습니다.

### Meerkat SSD 슬롯 재검증

이전 커밋에서 두 번째 슬롯 질문을 세 번 반복했으며 세 번 모두 첫 번째 SSD를 분리하라는 설명이 붙었습니다. 별도로 물은 두 번째 슬롯의 PCIe 세대에도 첫 번째 슬롯의 CPU별 사양이 섞였습니다. 공식 문서의 첫 번째 SSD 분리는 무선 카드에 접근하는 절차입니다. 두 번째 SSD의 교체는 그 슬롯의 기존 SSD를 분리하는 절차에 따릅니다. [M.2 드라이브 교체](https://system76.com/tech-docs/models/meer10/repairs#replacing-an-m2-drive) · [무선 카드 교체](https://system76.com/tech-docs/models/meer10/repairs#replacing-the-wireless-card)

SSD 청크는 첫 번째 슬롯의 2280 규격과 CPU별 PCIe 세대, 두 번째 슬롯의 2242 기본 규격·PCIe Gen 4·2280 어댑터 조건을 각각 적었습니다. 이 청크가 첫 근거이면 채팅이 저장된 본문과 공식 출처를 그대로 반환합니다. [발췌 답변 규칙](../rag-pipeline.md#4-답변과-폴백)

복제본에서는 최초 오류 문항, 슬롯별 사양 두 문항, 슬롯 비교, 첫 번째 SSD 분리 여부를 하이브리드와 키워드 검색으로 각각 확인했습니다. 두 경로 모두 5/5였고 10건 모두 M.2 드라이브 구간을 인용했습니다. 기존 Debug Probe·Meerkat 20문항을 다시 실행해 20건의 답변과 인용을 검토했습니다. 실제 맥북 개발 DB에서는 SSD 다섯 문항과 무선 카드 한 문항을 확인했습니다. 저장 본문을 발췌하는 경우에는 질문 언어와 관계없이 해당 청크의 언어가 유지됩니다.

## 2026-12-13 AirGradient 실내 측정기와 monome norns

세 공식 문서의 한국어 요약 25개를 개발 DB 복제본에 적재하고 Qwen3 4B와 로컬 임베딩의 답변·설명서·판본·원문 구간을 함께 확인했습니다. [공기질 측정기](manual-inventory.md#142-공기질-측정기) · [TV/음향](manual-inventory.md#4-tv음향)

| 설명서 | 첫 실행 직접 검토 | 확인 범위 |
| --- | ---: | --- |
| AirGradient ONE I-9PSL-DE PCB 9+ | 9/9 | 조립 도구, 센서 슬롯, 보정 주기, 일련번호, 외함, 전원, 로컬 연동, 오류 표시 |
| AirGradient DIY Basic PCB 4.0 | 7/7 | 브라우저·Arduino 펌웨어, 핫스팟과 오프라인 전환, 케이블, 외함, 온습도 모듈, 초기 연결 |
| monome norns standard | 7/8 | 전원 두 문항, USB 오디오, 라인 레벨, LEVELS, 녹음 저장과 믹스. PSET 저장 질문에서 순서 오류가 있었습니다. |

초기 자동 검사는 24/24였고, 답변 전문 검토는 23/24였습니다. norns PSET 답변이 기존에 불러온 PSET을 먼저 선택한 뒤 저장하라고 안내했습니다. 원문은 `SAVE`를 선택하고 `K3`을 누르는 순서를 안내하므로 이 절에서 검토한 발췌문을 그대로 보여 주도록 했습니다. [PSET 저장 원문](https://monome.org/docs/norns/play/#saving-PSETs)

기존 코드에서는 미등록 AirGradient ONE `PCB 7` 또는 `I-8PSL-DE`를 물어도 `PCB 9+` 문서를 인용했습니다. 수정 후 두 질문, PCB 9+ 판본을 선택한 상태의 PCB 7 질문, PCB 9와 미등록 PCB 7 비교 질문을 모두 인용 없이 보류했습니다. 지원 범위에 든 `PCB 9` 질문에는 공식 `SHT1` 구간을 반환했습니다. [공식 SHT4x 장착 안내](https://www.airgradient.com/documentation/kb/one-v9#1-install-the-sht4x-module-temperature-and-humidity-sensor)

임베딩 연결 장애에서는 답할 근거가 있는 5문항이 키워드로 전환해 해당 원문을 반환했습니다. 미등록 판본을 묻는 3건은 검색 전에 답변을 보류했습니다. 실제 개발 DB에서도 대표 질문 10건과 PSET 수정 답변을 확인했고, 새 청크 25개에 로컬 벡터를 저장한 뒤 기존 Gemini 벡터 10,253개의 내용이 동일한지 대조했습니다.

앞의 세 설명서에서 기존 문항과 판본·범위 밖 질문을 포함한 30문항을 재평가해 30건의 답변과 출처를 확인했습니다. 이후 미등록 norns shield를 물었을 때 standard의 K1 전원 절차가 나온 사례를 확인했습니다. shield 전용 공식 문서를 6개 구간으로 추가하고 전원 켜기와 전원 정격을 각각의 절에서 찾도록 용어를 분명히 했습니다. shield 전원 켜기·Pi 4B 정격·종료 후 케이블 분리와 standard 전원 켜기 4건을 복제본의 하이브리드·키워드 검색 및 실제 개발 DB에서 각각 확인했습니다. [shield 전원 절차](https://monome.org/docs/norns/shield/#power-on-power-off) · [standard 전원 절차](https://monome.org/docs/norns/play/#power-on)

## 2026-12-13 Pico와 Arduino 개발 보드

공식 웹 설명서 4개의 한국어 요약 27개를 개발 DB 복제본에 일괄 적재하고 Qwen3 Embedding과 Qwen3 4B로 평가했습니다. 제품·별칭 검색에서 첫 결과, 상세의 적용 판본과 원문 표시, 채팅의 판본 ID·인용 구간·라이선스를 대조했습니다. [적재 목록과 원문](../data-ingestion.md#pico와-arduino-개발-보드)

| 검증 | 결과 | 확인한 내용 |
| --- | --- | --- |
| 개별 제품 질문 | 19/19 | Pico의 헤더·메모리·LED·SWD와 Arduino의 IDE·아날로그 입력·전원·시리얼. 이 중 3건은 제품과 판본 ID 없이 질문 |
| 임베딩 연결 장애 | 4/4 | Pico 두 세대의 메모리, Minima 전원, Nano ESP32 GPIO에서 키워드 검색과 원문 인용 확인 |
| 모델 비교·번호 구분 재검증 | 하이브리드 5/5 · 키워드 5/5 | Pico H와 Pico 2 W 메모리, Minima와 Nano ESP32의 UART, `Pico 3 W`·`Pico 3W` 보류, 등록된 `Pico 2W` 표기 |
| 실제 개발 DB | 6/6 | 대표 메모리·IDE·GPIO 질문과 공식 원문 인용 확인 |

초기 비교 두 건은 모델을 선택하라고 안내했고 `Pico 3 W`에는 1세대 메모리를 인용했습니다. 비교 대상과 사양 항목의 연결어를 구분하고, 등록된 W 계열 별칭이 있으면 번호를 모델명으로 대조하도록 바꿨습니다. 재검증에서 두 비교 모두 양쪽 판본을 인용했습니다. 복수 판본의 답변에는 질문의 사양과 함께 다른 구간의 발췌가 포함되기도 했습니다. 미등록 번호 두 표기는 인용 없이 보류했습니다. [비교·모델 번호 처리](../rag-pipeline.md#4-답변과-폴백)

일괄 적재를 반복했을 때 새 판본 4개를 재사용했고 추가 임베딩은 0개였습니다. 맥북 개발 DB에 설명서·판본 4개와 로컬 벡터 27개가 늘었고, 기존 Gemini 벡터 10,253개의 집계 해시가 일치했습니다. [개발 DB 집계](manual-inventory.md#개발-db-집계)

### 비교 발췌와 판본별 출처 카드

Pico H와 Pico 2 W의 메모리, UNO R4 Minima와 Nano ESP32의 UART 비교를 다시 실행했습니다. 하이브리드와 임베딩 연결 장애의 키워드 경로에서 두 비교 모두 제품별 핵심 구간 하나씩을 인용했고 미등록 `Pico 3W`에는 답을 보류했습니다. Pico 2 W 인용은 무선 모델의 메모리 구간을 가리켰습니다. [발췌 처리](../rag-pipeline.md#4-답변과-폴백)

iPad 2의 Spotlight 질문에서는 두 판본을 인용하면서 iOS 7.1의 동작을 6.1에도 적용한 생성 답변을 재현했습니다. 해당 판본만 검색하고 각각의 발췌를 그대로 표시하도록 수정했습니다. 격리 개발 DB에서 iOS 6.1의 오른쪽 쓸기와 iOS 7.1의 아래로 끌기를 각각 27쪽과 27–28쪽에서 확인했습니다.

기존 Chrome의 데스크톱과 360px 화면, Android API 36의 16KB 에뮬레이터 320dp에서 검색·상세·판본 채팅을 확인했습니다. Pico 2 W의 `520 kB`와 `4 MB` 답변을 확인했고, 비교 응답의 여러 근거는 설명서 판본별 카드로 모였습니다. 좁은 화면에서 발췌를 펼치고, Chrome에서 인용한 Pico 2 W 원문 구간으로 이동했습니다. [근거 카드 동작](../frontend.md#5-api와-정적-카탈로그)

2026-12-20에는 iPhone 17 iOS 27.2 시뮬레이터에서 Pico 2 W의 `743d086` 판본을 선택하고 키보드가 열린 채로 SRAM·플래시 용량을 질문했습니다. 키워드 폴백의 답변은 `520 kB`와 `4 MB`를 포함했고, 근거 발췌를 펼친 화면과 격리 DB의 한 질문·한 답변에서 같은 판본의 [공식 Pico 2 설명서](https://www.raspberrypi.com/documentation/microcontrollers/pico-series.html#pico2) 인용을 확인했습니다.

## 2026-12-20 보조 입력 장치와 Helium

Rocket Switch Interface V1.2(4쪽), Ivy Nunchuck Joystick Adapter V1.0(2쪽), Winterbloom Helium Git `1cecf97`을 격리 DB에 적재했습니다. 한·영 24문항에서 답변과 정확한 판본, 원문 PDF 쪽 또는 웹 구간, CC BY-SA 4.0 인용을 대조했습니다. 제품을 선택하지 않은 개별 제품 질문과 미등록 모델 `99` 질문을 포함했습니다. [수집·권리 기준](manual-inventory.md#새-후보-기록)

| 검증 경로 | 답이 있는 문항 | 미등록 모델 보류 | 답한 문항 응답시간 중앙값 |
| --- | ---: | ---: | ---: |
| Qwen3 Embedding · Qwen3 4B 로컬 하이브리드 | 21/21 | 3/3 | 5.26초 |
| 임베딩 주소 연결 실패 · 키워드 발췌 | 21/21 | 3/3 | 9ms |

- Rocket은 스위치 단자, 모드·색상, 반응 레벨과 반응 시간, 한계 표시등을 확인했습니다. 원문 3쪽의 시간 증감 표현이 4쪽의 수치 표와 혼동될 수 있어 레벨 조작과 시간 수치를 분명히 표시했습니다.
- Ivy는 모드 선택 뒤 전원 재시작과 스크롤 모드 해제 동작을 생성 결과에서 다시 검토했습니다. 저장된 검증 요약을 직접 답변에 표시해 마지막 단계, 마우스 모드 조건, 게임패드의 스크롤 조작 안내가 없다는 점을 유지했습니다.
- Helium의 영문 `+12V`·`-12V` 질문은 초기 키워드 폴백에서 보류됐습니다. 전압·전류 단위의 공백 차이를 검색에 반영한 뒤 각 레일의 `35 mA`와 사양 구간을 반환했습니다. 실제 PostgreSQL에서 `12V`와 `112 V`, `35mA`와 `135 mA`를 구별하는 등의 경계 조건 10건도 통과했습니다.
- 결과는 마지막 매니페스트와 검색 로직으로 재평가한 값입니다. PDF 원문과 열람 URL의 SHA-256이 일치하고 열람 URL은 `application/pdf`로 응답했습니다.
- 실제 개발 DB에 같은 혼합 목록을 적재해 3개 설명서·23개 청크의 로컬 벡터를 추가했습니다. 재실행 시 3개 판본이 재사용됐으며, 실제 DB 대표 질문 10문항도 통과했습니다. 기존 Gemini 벡터 10,253개의 집계 해시가 일치합니다.

## 2026-12-20 짧은 사양 질문과 모델별 근거

실제 개발 DB에서 설명서 224개·청크 10,566개·로컬 벡터 10,553개를 격리 복제했습니다. Pico 1·2세대, Arduino UNO R4 Minima·Nano ESP32, Helium, Meerkat, norns shield의 25문항을 대상으로 수치, 판본, 원문 구간, 권리 출처 및 보류 여부를 확인했습니다. 개발 DB의 데이터와 매니페스트는 이 검증에서 수정하지 않았습니다.

| 검증 경로 | 답할 수 있는 문항 | 보류할 문항 | 답할 수 있는 문항 응답시간 중앙값 |
| --- | ---: | ---: | ---: |
| 임베딩 연결 실패 · 수정 전 키워드 | 10/18 | 7/7 | 6ms |
| 임베딩 연결 실패 · 수정 후 키워드 | 18/18 | 7/7 | 8ms |
| 수정 후 Qwen3 로컬 하이브리드 | 18/18 | 7/7 | 3.29초 |

- Pico W의 264 kB SRAM·2 MB 플래시와 Pico 2 W의 520 kB SRAM·4 MB 플래시를 공식 설명서의 메모리 구간에서 확인했습니다. `Pico 2 with headers`는 비무선 모델 구간을 인용합니다. `Pico 2 W maximum clock speed`의 150 MHz와 Nano ESP32 무선 주파수 2.4 GHz도 원문 구간을 반환했습니다.
- 첫 로컬 하이브리드 재평가는 22/25였습니다. Pico W의 생성 답변에 SRAM 용량이 빠졌고, Pico 2 W의 배터리 용량과 대상을 특정하지 않은 용량 질문에 메모리 구간을 인용했습니다. 수치와 두 메모리 항목을 확인하고 배터리 용량의 단위 및 항목이 있는 근거를 요구하도록 보완했습니다. 최종 재평가에서 두 경로 모두 25/25로 통과했습니다.
- 로컬 모델은 Qwen3 Embedding 0.6B 및 Qwen3 4B이며, 수정한 부분의 실제 Gemini API 생성 평가는 진행하지 않았습니다.
