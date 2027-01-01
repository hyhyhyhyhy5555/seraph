# 사용 설명서 인벤토리

설명서 수집 후보, 이용 범위 검토, 개발 DB 등록 결과를 이 문서에서 관리한다. 새로 찾거나 받은 설명서는 [새 후보 기록](#새-후보-기록)에 추가하고, 적재 후 [개발 DB 집계](#개발-db-집계)를 갱신한다.

## 상태 표기

- `실제 PDF`: 사용자 제공 PDF에서 페이지·청크를 생성하고 임베딩까지 완료한 매뉴얼
- `공개 라이선스 PDF`: 제작자가 공개 라이선스를 표시한 원본에서 페이지·청크를 적재한 매뉴얼
- `공개 라이선스 PDF 발췌`: 공개 라이선스 원본에서 검토한 일부 물리 쪽을 한국어 텍스트로 각색하고 원본 쪽 링크를 보존한 매뉴얼
- `공개 도메인 PDF 발췌`: 공개 도메인 근거를 확인하고 검토한 물리 쪽을 한국어로 각색해 원본 쪽 링크를 보존한 매뉴얼
- `공개 라이선스 웹 문서`: 공개 라이선스를 확인한 섹션을 텍스트로 적재한 매뉴얼
- `공개 라이선스 문서 발췌`: 공개 이용 조건을 확인한 한글 문서에서 사용 지침을 요약하고 첨부 파일과 구간 제목을 연결한 매뉴얼
- `사용자 제공 샘플`: 테스트용 텍스트 또는 PDF를 적재한 매뉴얼
- `샘플`: 제품 UI와 RAG 동작 확인을 위한 짧은 샘플 데이터
- `대기`: 메타데이터만 등록됐으며 페이지·청크·임베딩이 없는 항목

## 수집 후보와 권리 검토

- 앱이나 웹에서 접수된 제품은 `npm run --silent inventory:requests`에서 제조사·모델별 대기 건수와 카탈로그 상태를 확인한 뒤 이 목록에 기록한다. [요청 검토와 등록 처리](../data-ingestion.md#접수된-설명서-요청-검토)
- 제조사별로 공식 지원 또는 제품 페이지를 기록한다. 자동 접근이 막힌 사이트는 브라우저에서 직접 확인한다. 한국어 정식 사용설명서 본편을 우선 찾는다. [LG 수동 수집 예시](../../tools/manual-helper/README.md#pdf-선택-및-중복-처리-기준)
- 제조사, 문서번호 또는 제목, 판본·언어·지역을 대조해 한 판본당 한 행을 둔다. 같은 지원 페이지가 여러 판본·언어를 제공하면 각각 기록하고, 같은 공용 설명서라면 한 행에 적용 모델을 모은다. PDF의 SHA-256이 같은 파일은 기존 행에서 함께 관리한다. 파일명 날짜만 확인했으면 날짜와 근거를 따로 적고 판본은 `미확인`으로 둔다.
- 검토한 권리 근거와 확인일을 기록한다. 본문 저장·검색, 공개 답변·인용, 외부 AI 전송 범위를 각각 적고, 확인 전에는 `미확인`으로 둔다. Git에는 공개 출처와 파일명만 적고 내려받은 원본, 절대 경로와 비공개 권리 증빙은 로컬 `.local/manuals/`에서 관리한다. [수집과 권리 기준](../data-ingestion.md#출처와-권리)

### 새 후보 기록

처음에는 제조사·모델과 공식 URL 또는 받은 파일명만 있어도 기록한다. 모르는 칸은 `미확인`으로 두고 확인한 내용을 같은 행에 채운다. 아래 행을 복사해 작성한다.

| 카테고리 | 제조사·적용 모델 | 문서번호·판본·언어 · 파일명 | 공식 출처 | 원본 쪽수·추출 | 상태 · 권리 근거·확인일 · 다음 확인 |
| --- | --- | --- | --- | --- | --- |
| 미확인 | 제조사 · 모델명 | 미확인 | 공식 출처 URL 또는 파일명 | 미확인 | 수집 전 · 다음 확인 항목 |
| `1.26 와인 캐비닛` | rickkas7 · Rickkas7 Wine Chiller | Git `4ccbf05` · 2017-10-24 · 영어 · README.md 및 LICENSE | [제작자 안내](https://github.com/rickkas7/wine-chiller-controller/blob/4ccbf056b16c47b26f80051b11855d8c98943977/README.md) · [MIT](https://github.com/rickkas7/wine-chiller-controller/blob/4ccbf056b16c47b26f80051b11855d8c98943977/LICENSE) | 웹 원문 2건 · [SHA-256](../../backend/examples/manual-rickkas7-wine-chiller.json) | 2027-01-02 MIT의 문서 이용 조건과 저작권 고지를 확인했다. 온도 표시·경고·조명과 제어 장치 동작을 한국어로 요약해 저장·검색·공개 인용한다. 사진·도면·배선·전원 작업과 외부 AI 전송은 제외했다. |
| `1.40 휴대용 진공청소기` | DrLex0 · MicroVac Turbo | Git `1e24c43` · 2026-04-11 · 영어 · README.md | [제작자 안내](https://github.com/DrLex0/print3d-microvac-turbo/blob/1e24c4330a31912a615291991a22fdbf0666cf8d/README.md) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | 웹 원문 1건 · [SHA-256](../../backend/examples/manual-drlex-microvac-turbo.json) | 2027-01-02 제작자 표시와 원문·라이선스 링크, 한국어 요약 사실을 명시했다. 사용·관리 안내를 저장·검색하고 공개 답변에 인용한다. 외부 AI 전송, 사진·도면·배선·배터리 개조는 제외했다. |
| `1.12 다림질 시스템` | Hoffman · SXCO-56 함정용 수동 의류 프레스 | Ship Servicemen’s Handbook NAVPERS 10292-A · 1971년 개정판 · 영어 · ED082009.pdf | [미국 교육부 ERIC 원문](https://files.eric.ed.gov/fulltext/ED082009.pdf#page=147) · [미국 저작권법 §105](https://www.copyright.gov/title17/92chap1.html#105) | PDF 263쪽 · 서지 267쪽 · 인쇄 145~148쪽, PDF 147~150쪽 대조 · SHA-256 `b47cbb8ab7f6e07c4a045d61d91f291e11a5efab099f3dc1eea3a52ef8008e82` | 2027-01-02 미국 연방정부 업무상 작성 본문 중 구성·조작부·주의·청소·점검의 한국어 요약 저장·검색·공개 답변·인용 가능. 외부 AI 전송 제외. 도표와 삽화, 압력 설정, 가열, 윤활 주기와 수리는 제외. |
| `1.18 스탠딩오븐` | 미 전쟁부 · Army Range No. 5 | The Army Cook TM 10-405 · 1946-08-28 · 영어 · tm-10-405.pdf | [GovInfo 원문](https://www.govinfo.gov/content/pkg/GOVPUB-W-4ac619966150bf81fdfeba201164e1cb/pdf/GOVPUB-W-4ac619966150bf81fdfeba201164e1cb.pdf#page=136) · [미국 저작권법 §105](https://www.copyright.gov/title17/92chap1.html#105) | PDF 208쪽 · 제179절 인쇄 126~128쪽, PDF 136~138쪽 대조 · SHA-256 `5f53231c2323880a78913a235631105631c9437695f778699b0dbdf18363f740` | 2027-01-02 미국 연방정부 업무상 저작물 본문에 한해 한국어 요약 저장·검색·공개 답변·인용 가능. 외부 AI 전송 제외. 점화·연료·개조와 그림은 제외하고 구조와 관리 지침만 사용. |
| `1.34 창 클리너` | 영국 HSE · 창 청소 작업 일반 | Window cleaning · 2026-06-11 · 영어 · hse-window-cleaning.html | [공식 안내](https://www.hse.gov.uk/cleaning/topics/window-cleaning.htm) · [OGL v3.0 이용 조건](https://www.hse.gov.uk/help/copyright.htm) | HTML · 급수식 길이 조절 봉과 고소 작업 회피 설명 확인 | 2027-01-01 보조 자료. 본문에 제품별 조작법이 없어 등록 보류. 별도 PDF는 이용 범위 미확인. 제품 설명서 확보 후 재검토. |
| `1.27 워밍 드로워` | Miele · ESW 7010 AM | Gourmet Drawer · M.-Nr. 11 924 070 · 영어(미국·캐나다) · 04_C7F12828AC5F1EDFA4D8992079044EF9.pdf | [제품 페이지](https://www.mieleusa.com/product/11794740/handleless-gourmet-warming-drawer-24-width-and-5-5-8-height-esw-7010-am-graphite-grey) · [원문](https://media.miele.com/downloads/4e/f9/04_C7F12828AC5F1EDFA4D8992079044EF9.pdf#page=19) · [미국 이용 조건](https://www.mieleusa.com/cs/legal/terms-of-use-304) | PDF 60쪽 중 19~21쪽 · 기본 조작, 운전 모드, 시간·온도 설정 확인 | 2027-01-02 후보 보류. 미국 사이트의 개인·비상업적 이용 조건을 확인했다. 본문 저장·검색, 공개 답변·인용 및 외부 AI 전송은 별도 허가 확인 대기다. 한국 판매 모델 적용 여부는 미확인이다. |
| `1.27 워밍 드로워` | GE Monogram · ZTD910·ZKD910 | Electric Warming Drawer · 판본 미확인 · 영어 | [GE 공식 설명서](https://service.geappliances.ca/medias/ZTD910SF4SS-UserManual-WarmingDrawer.pdf?context=bWFzdGVyfGltYWdlc3wxNjk2OTd8YXBwbGljYXRpb24vcGRmfGFXMWhaMlZ6TDJobVppOW9NREl2T1RBeE5qQXdPVEU1TlRVMU1DNXdaR1l8YmZkZjU3N2E1ZDk5MTBjYmM1OGRiNzFkMjZiYWNkNWYyZjIxMzBmM2Y0MWI3OWNjOTY1MWMzYjI0ZTk2NGQ3Yg) | 6~7쪽 구성과 조절 항목 확인 · 원본 쪽수 미확인 | 2027-01-02 수집 후보. 본문 저장·검색, 공개 답변·인용, 외부 AI 전송 조건 미확인. 제조사 허락과 판본 확인 대기. |
| `1.28 워터 디스펜서` | Ciril C Reji · Arduino Automatic Water Dispenser | Git `20706f7` · 2026-02-08 · 영어 · README.md 및 Arduino 코드 | [제작자 안내](https://github.com/ciril7/Arduino-Automatic-Water-Dispenser/blob/20706f778088360fc372592b59b30e0367334559/README.md) · [코드](https://github.com/ciril7/Arduino-Automatic-Water-Dispenser/blob/20706f778088360fc372592b59b30e0367334559/Arduino-Automatic-Water-Dispenser.ino) · [MIT](https://github.com/ciril7/Arduino-Automatic-Water-Dispenser/blob/20706f778088360fc372592b59b30e0367334559/LICENSE) | 웹 원문 3건 · [SHA-256](../../backend/examples/manual-ciril-arduino-water-dispenser.json) | 2027-01-02 MIT의 문서 포함 조항과 저작권 고지를 확인했다. 한국어 요약 저장·검색·공개 인용에 한정하고 외부 AI 전송을 제외했다. 개인·교육용 개선을 권하는 문구와 LICENSE를 대조했다. 사진·회로도·전원 연결 안내는 제외했다. |
| `1.28 워터 디스펜서` | NHS England · 의료시설 급수기 관리 | Cleaning Methodologies 2022 · 영어 · NSoHC-Cleaning-Methodologies_final-2022.pdf | [원문 39쪽](https://www.infectionpreventioncontrol.co.uk/wp-content/uploads/2024/11/NSoHC-Cleaning-Methodologies_final-2022.pdf#page=39) · [배포처](https://www.infectionpreventioncontrol.co.uk/resources/nsohc-cleaning-methodologies-2022-national-standards-of-healthcare-cleanliness/) | PDF 49쪽 중 39쪽 · 제37절의 외함·수도꼭지·받침대 관리 확인 | 2027-01-02 후보 보류. 배포처의 게시 허가를 확인했다. 별도 이용 조건을 확인할 때까지 본문 저장·검색, 공개 답변·인용과 외부 AI 전송은 미확인으로 둔다. |
| `1.28 워터 디스펜서` | 홍콩 위생방호센터 · 직수형과 물통형 급수기 | Health Advice on Using Water Dispensers · 2023-02-03 갱신 · 영어 · guidelines_on_use_of_drink_fountain_public.pdf | [원문](https://www.chp.gov.hk/files/pdf/guidelines_on_use_of_drink_fountain_public.pdf) · [저작권 안내](https://www.chp.gov.hk/en/static/24027.html) | PDF 5쪽 · 직수형과 물통형 구분, 관리 지침과 5쪽 이용 조건 확인 | 2027-01-02 후보 보류. 출처를 밝힌 교육·훈련·비상업적 인용 범위만 확인했다. 본문 저장·검색, 번역, 서비스 공개 답변과 외부 AI 전송은 별도 확인이 필요하다. |
| `1.28 워터 디스펜서` | NASA JSC · 물통식 급수기 일반 관리 | JPR 1700.1M Appendix F · 2024-10-02 발효 · 영어 | [부록 6.3A](https://www.nasa.gov/wp-content/uploads/2026/06/x-appendixf-m.pdf#page=31) · [NASA 이용 정책](https://www.nasa.gov/nasa-brand-center/images-and-media/) | PDF 47쪽 중 31쪽 · 물받이 관리 확인 | 2027-01-02 후보 보류. AI 답변의 출처 표기 제한과 원문 인용의 적용 범위를 확인해야 한다. 소독액 배합 단위는 추가 대조가 필요하다. 본문 저장·검색, 공개 답변·인용과 외부 전송 미확인. |
| `1.28 워터 디스펜서` | Alberta Health · 업소용 급수기 일반 관리 | Food Retail and Foodservices Code 2003 · 2020-06 개정 · 영어 | [부록 F-5](https://open.alberta.ca/dataset/0ea69179-2f90-4776-a64d-c903299b2ca6/resource/3354d461-6834-4744-b185-18dfa401960d/download/health-food-retail-and-foodservices-code-2020.pdf#page=106) · [이용 조건](https://open.alberta.ca/licence) | 인쇄 106쪽 · PDF 쪽수 미확인 | 원문 확보 대기 · 2027-01-01 색인에서 Open Government Licence – Alberta 표시와 물통 교체·세척 지침 확인. PDF 열람은 HTTP 403. 공식 사본과 해시, 적용 대상, 소독 기준, 출처 표시 조건을 대조한 뒤 등록 여부를 판단한다. |
| `1.35 커피 머신` · `1.39 티 머신` | 미 전쟁부 · 급식용 대형 추출기(urn) · 모델 미지정 | Army Recipes TM 10-412 · 1946-08 · 영어 | [GovInfo 원문](https://www.govinfo.gov/content/pkg/GOVPUB-W-634178533146d26ddf3f7ecd37cc5361/pdf/GOVPUB-W-634178533146d26ddf3f7ecd37cc5361.pdf) · [미국 연방정부 저작물](https://www.copyright.gov/title17/92chap1.html#105) | 468쪽 · PDF 16~17쪽, 인쇄 8~9쪽 · 스캔 대조 | 등록 완료 · 2027-01-01 표제지와 조작 지침 확인. 원문 SHA-256 `219dce077967fd87a9e6583006bf023ac66fa996cb76786dcb5a4a10ec7803da`. 텍스트 층의 분수 오류를 이미지로 확인했다. 미 연방정부 업무 자료의 조작 지침만 한국어로 요약했다. 직접 선택 조건을 적용하고 외부 AI 전송을 제한했다. [평가](rag-evaluation-2026-12-05.md#2027-01-01-급식용-커피와-차-추출기) |
| `1.35 커피 머신` | Matias Iturbides · STRAD Espresso Maker v1 | ES000049 · 2024-07-18 인증 · 문서 판본 미확인 | [제작자 저장소](https://gitlab.com/iturbides/strad-oshw) · [OSHWA 인증](https://certification.oshwa.org/es000049.html) | 웹 문서 · 본문 미확보 | 원문 확보 대기 · 2027-01-01 문서 CC BY-SA 4.0 확인. 저장소 본문은 로딩 화면만 표시됐고 API 접근은 차단됐다. 원본 커밋과 조작 지침을 확인한 뒤 수집 범위를 정한다. |
| `1.35 커피 머신` | 미 육군 급식용 자동 커피메이커 · 모델 미지정 | C 003 00 · 영어 · 판본 확인 대기 | [급식용 조작 지침](https://quartermaster.army.mil/jccoe/publications/recipes/section_c/C00300.pdf) | 원문 확보 대기 | 2027-01-01 색인에서 필터·추출 작동 순서를 확인했다. 원본 및 PDF 조회에서 연결이 끊겨 배포 조건·해시 확인과 등록을 보류했다. |
| `4.1 TV` | FCC 소비자·정부업무국 · 미국 지상파 TV 수신 안내 | 2019-12-10 검토판 · 영어 | [GovInfo 원문](https://www.govinfo.gov/content/pkg/GOVPUB-CC-PURL-gpo255168/pdf/GOVPUB-CC-PURL-gpo255168.pdf) | PDF 2쪽 · SHA-256 `c0f5c895b9346819b1a14a4208465f5cf964e131e60a0b260601b328a1fb2bbd` | [개발 DB 등록](#41-tv) · 미국 연방정부 업무 자료 [§105(a)](https://www.copyright.gov/title17/92chap1.html#105) · [평가](rag-evaluation-2026-12-05.md#2027-01-01-미국-fcc-지상파-tv-수신-안내) |
| `3.2 프린터` | GNOME Help 기여자 · GNOME 프린터 사용 안내 | GNOME 51 · 영어 · 2027-01-01 확인 | [프린터 연결](https://help.gnome.org/gnome-help/printing-setup.html) | 웹 본문 5건 · [출처별 해시](../../backend/examples/manual-gnome-printer-51.json) | [개발 DB 등록](#32-프린터) · 텍스트 CC BY-SA 3.0 · [평가](rag-evaluation-2026-12-05.md#2027-01-01-gnome-프린터-일반-사용-안내) |
| `3.2 프린터` | Ubuntu Documentation Team · Ubuntu 환경의 일반 프린터 사용 안내 | 영어 · 판본 확인 대기 | [인쇄 목차](https://help.ubuntu.com/stable/ubuntu-help/printing.html.en) · [프린터 연결](https://help.ubuntu.com/stable/ubuntu-help/printing-setup.html.en) | 원문 확보 대기 | 2027-01-01 [공통 라이선스](https://help.ubuntu.com/legal.html) 검색 결과에서 CC BY-SA 4.0 확인. 연결 페이지와 권리 원문 요청은 HTTP 503이었다. 판본·개별 예외·기여자와 해시 확인 후 평가한다. |
| `1.37 토스터` | Wikibooks 기여자 · 토스터 일반 사용 안내 | 2023-12-13 · oldid 4350003 · 영어 | [고정 판본](https://en.wikibooks.org/wiki/Cookbook:Toasting?oldid=4350003) | 웹 본문 · SHA-256 `174ea8ba5451a445de2a3ddc26f07c5dcaae56059bb4e3e3a608698428298419` | [개발 DB 등록](#137-토스터) · 텍스트 CC BY-SA 4.0 · [평가](rag-evaluation-2026-12-05.md#2027-01-01-토스터-일반-사용-안내) |
| `1.31 제빵기` | Wikibooks 기여자 · 제빵기 일반 사용 안내 | 2024-06-21 · oldid 4417165 · 영어 | [고정 판본](https://en.wikibooks.org/w/index.php?title=Cookbook:Bread_Machine&oldid=4417165) | 웹 본문 · SHA-256 `914b0eff9bdf632214b40308e49a9bcf32ebc7b3a196037ff94bdad1cb73cba3` | [개발 DB 등록](#131-제빵기) · 텍스트 CC BY-SA 4.0 · [평가](rag-evaluation-2026-12-05.md#2027-01-01-제빵기-일반-사용-안내) |
| `1.11 다리미` | 인천광역시 에너지정책과 · 에너지관리공단 자료 발췌 | 2013-10-12 생활가전 에너지 절약 · 한국어 | [인천광역시 원문](https://www.incheon.go.kr/env/ENV050101/view?nttNo=625) | 웹 본문 · SHA-256 `1ad8874e3bb7dad9c940c07b971b19893f24766e9de0790b921490d1ffcb21c0` | [개발 DB 등록](#111-다리미) · 텍스트 공공누리 제1유형 · [평가](rag-evaluation-2026-12-05.md#2027-01-01-다리미-사용과-에너지-절약-안내) |
| `1.38 튀김기` | 소방청 · 튀김유 화재 예방과 대응 | 2026-09-22 추석 안전 안내 · 한국어 | [정책브리핑](https://www.korea.kr/briefing/pressReleaseView.do?newsId=156782792) · [첨부 HWPX](https://www.korea.kr/common/download.do?fileId=198557844&tblKey=GMN) | HWPX 본문 · SHA-256 `09409eb445a5169427124a7dfe8e7257cdbe24950a8e1e2b4afe730458d5db78` | [개발 DB 등록](#138-튀김기) · 텍스트 공공누리 제1유형 · [평가](rag-evaluation-2026-12-05.md#2027-01-01-튀김유-화재-예방과-대응-안내) |
| `1.36 쿠커 후드` | 환경부 · 주방 후드 사용과 환기 | 2016-05-23 주방 환기 안내 · 한국어 | [정책브리핑](https://www.korea.kr/news/policyNewsView.do?newsId=148815632) | 웹 본문 · SHA-256 `50ac130c2603e6c469e826d19c53fd1bcbe0c89322ba8d3cd3ce5ffdcee99df2` | [개발 DB 등록](#136-쿠커-후드) · 텍스트 공공누리 제1유형 · [평가](rag-evaluation-2026-12-05.md#2027-01-01-주방-후드-사용과-환기-안내) |
| `1.9 냉동고` | 식품의약품안전처 · 냉동식품 보관과 해동 | 2020-09-23 식품 안전 안내 · 한국어 | [정책브리핑](https://www.korea.kr/news/policyNewsView.do?newsId=148878177) | 웹 본문 · SHA-256 `d292bfd7ede8b3c92fc2fd6d2fb341f92d5757e182ac35aa9530b1074eed84ef` | [개발 DB 등록](#19-냉동고) · 텍스트 공공누리 제1유형 · [평가](rag-evaluation-2026-12-05.md#2027-01-01-냉동고-보관과-해동-안내) |
| `1.41 히터` | 행정안전부 · 전기난로와 전기히터 | 2024-11-27 겨울철 화재 예방 안내 · 한국어 | [정책브리핑](https://www.korea.kr/news/policyNewsView.do?newsId=148936776) | 웹 본문 · SHA-256 `3ae28d44a51de52897f3f103bf91e1567b41d658a6aef247c25862d2d53e1753` | [개발 DB 등록](#141-히터) · 텍스트 공공누리 제1유형 · [평가](rag-evaluation-2026-12-05.md#2027-01-01-전기난로-화재-예방-안내) |
| `1.33 주전자` | 한국소비자원 · 무선주전자 공통 사용 주의사항 | 2022-09-20 비교정보 · 한국어 | [브리핑](https://www.korea.kr/briefing/policyBriefingView.do?newsId=156526603) · [첨부 HWP](https://www.korea.kr/common/download.do?fileId=196968180) | 사용 주의사항 · SHA-256 `f5d7ec52e67377ad0cda48e55706c4531825f2a9fd429bb1ec9ef936b8d9314a` | [개발 DB 등록](#133-주전자) · 2027-01-01 텍스트 공공누리 제1유형 표시 확인. 붙임 6의 사용·세척·배출 지침을 평가했다. [평가](rag-evaluation-2026-12-05.md#2027-01-01-무선주전자-사용-및-세척-주의사항) |
| `1.15 세탁기 겸 건조기` | 한국소비자원 · 일체형 세탁건조기 공통 사용요령 | 2025-02-11 품질비교시험 · 한국어 | [보도자료](https://www.kca.go.kr/home/sub.do?menukey=4002&mode=view&no=1003812674) · [첨부 PDF](https://www.kca.go.kr/home/board/download.do?menukey=4002&fno=10045967&bid=00000013&did=1003812674) | 14쪽 중 13쪽 붙임 3 · SHA-256 `bbb13d3b166ecf86846dc03e3f8ebb204b6d199018d4cbd42caf3f4b892ab5b3` | [개발 DB 등록](#115-세탁기-겸-건조기) · 2027-01-01 게시물의 공공누리 제0유형 표시 확인. 사용·관리 지침을 요약하고 모델별 시험 결과는 제외했다. [평가](rag-evaluation-2026-12-05.md#2027-01-01-일체형-세탁건조기-공통-사용요령) |
| `1.30 전자렌지` | 한국소비자원 · 공통 사용 주의사항 | 2017-06-15 가격·품질 비교정보 · 한국어 | [브리핑](https://www.korea.kr/briefing/policyBriefingView.do?newsId=156209722) · [첨부 HWP](https://www.korea.kr/common/download.do?fileId=186353050) | 붙임 3 · 9개 구간 · SHA-256 `7716a42561a2c1c33c5462980924dc3e822b7cfa6a8b30590f2ca520e4d8f93b` | [개발 DB 등록](#130-전자렌지) · 2027-01-01 텍스트 이용 조건 공공누리 제1유형 확인. 한글 문서의 사용 주의사항을 발췌해 격리 검증했다. [평가](rag-evaluation-2026-12-05.md#2027-01-01-한국소비자원-전자레인지-사용-주의사항) |
| `1.8 김치냉장고` | 한국소비자원 · 공통 사용요령 | 2023-10-31 김치냉장고 6개 제품 비교정보 · 한국어 | [정책브리핑](https://www.korea.kr/briefing/pressReleaseView.do?newsId=156597066) · [원본 PDF](https://www.korea.kr/common/download.do?fileId=197506142&tblKey=GMN) | 16쪽 · 물리 15쪽 붙임 3 · SHA-256 `46c401e8474d5b39cdf8cf41e77f9b099fd6afff03166d72794e7e5a80374cdb` | [개발 DB 등록](#18-김치냉장고) · 2027-01-01 텍스트의 [공공누리 출처표시](https://www.kogl.or.kr/info/license.do) 조건 확인. 사진과 모델별 비교 결과를 제외했다. [평가](rag-evaluation-2026-12-05.md#2027-01-01-한국소비자원-김치냉장고-공통-사용요령) |
| `1.30 전자렌지` | 미 해군 `NAVSUP P-486` 급식 장비 · 모델 미지정 | Food Service Management Part 2 · S-2-3 · 영어 | [미 해병대 공개본](https://www.marines.mil/portals/1/publications/navsup%20p-486_part_2.pdf#page=364) | 인쇄면 S-9 · 검색 색인에서 운전·청소 지침 확인 | 수집 전 · 2027-01-01 원본 요청 HTTP 403. 파일을 확보하면 판본·물리 쪽·해시와 미국 정부 저작물 여부를 확인한다. 특정 제조사 모델에 연결하지 않는다. |
| `1.30 전자렌지` | 미 육군 급식 자료 · 모델 미지정 | General Information No. 14(l) · 영어 | [미 육군 급식 지침](https://quartermaster.army.mil/jccoe/Operations_Directorate/QUAD/Menu/recipes/section_a/a014.pdf) | 검색 색인에서 용기·안전 지침 확인 | 수집 전 · 2027-01-01 원본 연결이 끊겼다. 원문 확보 후 권리·해시·쪽수 및 일반 지침으로서의 적용 범위를 확인한다. |
| `3.1 노트북` | System76 `lemp13`, `lemp13-b` | Git `5384f29` · 영어 원문, 한국어 요약 | [공식 웹 설명서](https://system76.com/tech-docs/models/lemp13/external-overview/) | 웹 4개 청크 | [개발 DB 등록](#31-노트북) · 2026-12-12 [CC BY-SA 4.0 확인](https://github.com/system76/tech-docs/blob/5384f29e6e8a03764522482b1b3d7cb2c5e3794f/LICENSE) · 로컬 처리 |
| `3.1 노트북` | System76 `lemp14`, `lemp14-b` | Git `5384f29` · 영어 원문, 한국어 요약 | [공식 웹 설명서](https://system76.com/tech-docs/models/lemp14/external-overview/) | 웹 4개 청크 | [개발 DB 등록](#31-노트북) · 2026-12-12 [CC BY-SA 4.0 확인](https://github.com/system76/tech-docs/blob/5384f29e6e8a03764522482b1b3d7cb2c5e3794f/LICENSE) · 로컬 처리 |
| `3.3 입력 장치` | Makers Making Change `LipSync 4` | 사용자 가이드 `V4.1 · 2025-03` · 영어 PDF, 한국어 구간 요약 | [공식 PDF](https://raw.githubusercontent.com/makersmakingchange/LipSync/eb158862de0eed5a05579fa49f0ec45a6a1fe7c7/Documentation/LipSync_User_Guide.pdf) | 51쪽 · OCR 필요 쪽 없음 | [개발 DB 등록](#33-입력-장치) · 2026-12-12 [CC BY-SA 4.0 확인](https://github.com/makersmakingchange/LipSync/blob/eb158862de0eed5a05579fa49f0ec45a6a1fe7c7/README.md#license) · 로컬 처리 |
| `3 컴퓨터/주변기기` | Raspberry Pi `Debug Probe` | 공식 웹 안내 · Git `743d086` | [공식 Debug Probe 설명서](https://www.raspberrypi.com/documentation/microcontrollers/debug-probe.html) | 웹 본문 요약 8개 구간 | [개발 DB 등록](#3-컴퓨터주변기기) · 2026-12-12 [온라인 문서 라이선스](https://www.raspberrypi.com/licensing/#document-licensing) · 로컬 처리 |
| `3 컴퓨터/주변기기` | System76 `Meerkat meer10` | 공식 웹 부품 교체 안내 · Git `5384f29` | [공식 Meerkat 설명서](https://system76.com/tech-docs/models/meer10/repairs) | 웹 본문 요약 8개 구간 | [개발 DB 등록](#3-컴퓨터주변기기) · 2026-12-12 [고정 판본 라이선스](https://github.com/system76/tech-docs/blob/5384f29e6e8a03764522482b1b3d7cb2c5e3794f/LICENSE) · 로컬 처리 |
| `1.42 공기질 측정기` | AirGradient `ONE I-9PSL-DE` | PCB 9+ · 영어 원문, 한국어 요약 | [공식 조립 안내](https://www.airgradient.com/documentation/kb/one-v9) | 웹 본문 요약 9개 구간 | [개발 DB 등록](#142-공기질-측정기) · 2026-12-13 [CC BY-SA 4.0](https://www.airgradient.com/documentation/kb/one-v9#license) · 로컬 처리 |
| `1.42 공기질 측정기` | AirGradient `DIY Basic` | PCB 4.0 · 영어 원문, 한국어 요약 | [공식 조립 안내](https://www.airgradient.com/documentation/kb/kb-old-instructions-the-airgradient-diy-air-quality-sensor-basic-version-pcb-version-4-0) | 웹 본문 요약 8개 구간 | [개발 DB 등록](#142-공기질-측정기) · 2026-12-13 [CC BY-SA 4.0](https://www.airgradient.com/documentation/kb/kb-old-instructions-the-airgradient-diy-air-quality-sensor-basic-version-pcb-version-4-0#license) · 로컬 처리 |
| `4 TV/음향` | monome `norns standard` | 2026-12-02 보관판 Git `1d4f35d` · 영어 원문, 한국어 요약 | [공식 사용 안내](https://monome.org/docs/norns/play/) | 웹 본문 요약 8개 구간 | [개발 DB 등록](#4-tv음향) · 2026-12-13 [CC BY 4.0](https://github.com/monome/docs/blob/1d4f35d9fd40dba4207f1ea523a2d18e6a07a6af/LICENSE) · 로컬 처리 |
| `4 TV/음향` | monome `norns shield` | 2026-12-02 보관판 Git `1d4f35d` · 영어 원문, 한국어 요약 | [공식 설치 안내](https://monome.org/docs/norns/shield/) | 웹 본문 요약 6개 구간 | [개발 DB 등록](#4-tv음향) · 2026-12-13 [CC BY 4.0](https://github.com/monome/docs/blob/1d4f35d9fd40dba4207f1ea523a2d18e6a07a6af/LICENSE) · 로컬 처리 |
| `3 컴퓨터/주변기기` | Raspberry Pi `Pico`, `Pico H`, `Pico W`, `Pico WH` | Git `743d086` · 영어 원문, 한국어 요약 | [공식 Pico 1세대 안내](https://www.raspberrypi.com/documentation/microcontrollers/pico-series.html#pico1) | 웹 본문 요약 7개 구간 | [개발 DB 등록](#3-컴퓨터주변기기) · 2026-12-13 [CC BY-SA 4.0](https://www.raspberrypi.com/licensing/#document-licensing) · 로컬 처리 |
| `3 컴퓨터/주변기기` | Raspberry Pi `Pico 2`, `Pico 2 W`와 각 헤더 포함 모델 | Git `743d086` · 영어 원문, 한국어 요약 | [공식 Pico 2 안내](https://www.raspberrypi.com/documentation/microcontrollers/pico-series.html#pico2) | 웹 본문 요약 7개 구간 | [개발 DB 등록](#3-컴퓨터주변기기) · 2026-12-13 [CC BY-SA 4.0](https://www.raspberrypi.com/licensing/#document-licensing) · 로컬 처리 |
| `3 컴퓨터/주변기기` | Arduino `UNO R4 Minima` (`ABX00080`) | Git `0a68951` · 영어 원문, 한국어 요약 | [공식 사용자 안내](https://docs.arduino.cc/tutorials/uno-r4-minima/cheat-sheet/) | 웹 본문 요약 6개 구간 | [개발 DB 등록](#3-컴퓨터주변기기) · 2026-12-13 [CC BY-SA 4.0](https://github.com/arduino/docs-content/blob/0a689519abe90189ab3fcf445684357e7fdff92e/CONTRIBUTING.md#L114-L119) · 로컬 처리 |
| `3 컴퓨터/주변기기` | Arduino `Nano ESP32` (`ABX00083`, `ABX00092`) | Git `0a68951` · 영어 원문, 한국어 요약 | [공식 사용자 안내](https://docs.arduino.cc/tutorials/nano-esp32/cheat-sheet/) | 웹 본문 요약 7개 구간 | [개발 DB 등록](#3-컴퓨터주변기기) · 2026-12-13 [CC BY-SA 4.0](https://github.com/arduino/docs-content/blob/0a689519abe90189ab3fcf445684357e7fdff92e/CONTRIBUTING.md#L114-L119) · 로컬 처리 |
| `3.3 입력 장치` | Makers Making Change `Rocket Switch Interface` | V1.2 · 2024-02 · 영어 PDF, 한국어 쪽별 요약 | [공식 고정 PDF](https://raw.githubusercontent.com/makersmakingchange/Rocket-Switch-Interface/1f8c22d23fb023c8e14fb110b52d232ff91361f5/Documentation/Rocket_Switch_Interface_User_Guide.pdf) | 4쪽 · 9개 청크 | [개발 DB 등록](#33-입력-장치) · 2026-12-20 [CC BY-SA 4.0](https://github.com/makersmakingchange/Rocket-Switch-Interface/blob/1f8c22d23fb023c8e14fb110b52d232ff91361f5/README.md#license) · 로컬 처리 |
| `3.3 입력 장치` | Makers Making Change `Ivy Nunchuck Joystick Adapter` | V1.0 · 2023-09 · 영어 PDF, 한국어 쪽별 요약 | [공식 고정 PDF](https://raw.githubusercontent.com/makersmakingchange/Ivy-Nunchuck-Joystick-Adapter/64ba143b0485b3d873f0ae11fb3245a21b0f0e16/Documentation/Ivy_Nunchuck_Joystick_Adapter_User_Guide.pdf) | 2쪽 · 8개 청크 | [개발 DB 등록](#33-입력-장치) · 2026-12-20 [CC BY-SA 4.0](https://github.com/makersmakingchange/Ivy-Nunchuck-Joystick-Adapter/blob/64ba143b0485b3d873f0ae11fb3245a21b0f0e16/README.md#license) · 로컬 처리 |
| `4 TV/음향` | Winterbloom `Helium` | Git `1cecf97` · 2025-04-18 · 영어 원문, 한국어 요약 | [공식 사용 안내](https://helium.wntr.dev/) | 웹 본문 요약 6개 구간 | [개발 DB 등록](#4-tv음향) · 2026-12-20 [CC BY-SA 4.0](https://github.com/wntrblm/Helium/blob/1cecf97abaad73fea063ec5f1eea36465b804c06/LICENSE.md#L1-L25) · 로컬 처리 |
| `2.4 현미경` | OpenFlexure `OpenFlexure Microscope` | HW `v7.0.0-beta5` · 서버 `v3.0.0-beta1` · Git `3c1b7b4` · 영어 원문, 한국어 요약 | [공식 handbook](https://openflexure.gitlab.io/microscope-handbook/) · [고정 판본](https://gitlab.com/openflexure/microscope-handbook/-/blob/3c1b7b40686b612c49631b9029537a81d401d45a/data.json) | 웹 본문 요약 12개 구간 | [개발 DB 등록](#24-현미경) · 2026-12-20 [CC BY-SA 4.0](https://gitlab.com/openflexure/microscope-handbook/-/blob/3c1b7b40686b612c49631b9029537a81d401d45a/LICENSE) · 로컬 처리 |
| `5.1 정원 자동화 장비` | FarmBot `Genesis`, `Genesis XL` | 문서 v1.8 · Git `44e0fa2` · 영어 원문, 한국어 요약 | [공식 v1.8 설명서](https://genesis.farm.bot/v1.8/) · [고정 원문](https://github.com/FarmBot-Docs/farmbot-genesis/tree/44e0fa24d4a538dfa1255a4e89308ccabf3abaeb/v1.8) | 웹 본문 요약 13개 구간 | [개발 DB 등록](#51-정원-자동화-장비) · 2026-12-21 [기능 문서 CC0 정책](https://meta.farm.bot/v2026/farmbot/intro/licensing.html#documentation)과 [저장소 MIT 라이선스](https://github.com/FarmBot-Docs/farmbot-genesis/blob/44e0fa24d4a538dfa1255a4e89308ccabf3abaeb/LICENSE) 대조 · 로컬 처리 |
| `1.23 에스프레소 머신` | diyPresso `Two` | V1.1 · 2026-10 · 영어 PDF, 한국어 쪽별 요약 | [공식 PDF](https://www.diypresso.com/wp-content/uploads/2026/10/diyPresso-Two-User-guide-1.1.pdf) | 24쪽 · 29개 청크 | [개발 DB 등록](#123-에스프레소-머신) · 2026-12-21 [원본 4쪽 CC BY-SA 4.0](https://www.diypresso.com/wp-content/uploads/2026/10/diyPresso-Two-User-guide-1.1.pdf#page=4) · 로컬 처리 |
| `5.1 정원 자동화 장비` | OpenSprinkler `v2.x`, `2.0`–`2.3` | 펌웨어 2.1.4 · 2015-05-17 · 영어 PDF, 한국어 쪽별 요약 | [공식 보관 PDF](https://rayshobby.net/docs/os_fw214_manual.pdf) | 15쪽 · 57개 청크 | [개발 DB 등록](#51-정원-자동화-장비) · 2026-12-21 [원본 15쪽 CC BY-SA 3.0](https://rayshobby.net/docs/os_fw214_manual.pdf#page=15) · 로컬 처리 |
| `1.43 에너지 모니터` | OpenEnergyMonitor `emonTH3` | Git `83aaea1` · 영어 원문, 한국어 요약 | [공식 저장소 사용자 문서](https://github.com/openenergymonitor/emonTH3/blob/83aaea17f602e62477c41418b196d025abee7e7c/docs/index.rst) | 웹 문서 14개 구간 | [개발 DB 등록](#143-에너지-모니터) · 2026-12-21 [CC BY-SA 4.0](https://github.com/openenergymonitor/emonTH3/blob/83aaea17f602e62477c41418b196d025abee7e7c/LICENSE) · 로컬 처리 |
| `3.3 입력 장치` | Makers Making Change `Twitch Switch` V3.0 | V3.0 · 2024-03 · 영어 PDF, 한국어 쪽별 요약 | [공식 고정 PDF](https://raw.githubusercontent.com/makersmakingchange/Twitch-Switch/2568bce0ad01b6f720d286bd0e26e99f339be0e4/Documentation/Twitch_Switch_User_Guide.pdf) | 16쪽 · 28개 청크 | [개발 DB 등록](#33-입력-장치) · 2026-12-21 [CC BY-SA 4.0](https://github.com/makersmakingchange/Twitch-Switch/blob/2568bce0ad01b6f720d286bd0e26e99f339be0e4/README.md#license) · 로컬 처리 |
| `3.6 3D 프린터` | LulzBot `Mini` | `6.0-20161006` · 영어 PDF, 한국어 쪽별 요약 | [공식 PDF](https://download.lulzbot.com/Mini/1.04/documentation/Manual/interior_9780989378468.pdf) | 90쪽 · 90개 청크 | [개발 DB 등록](#36-3d-프린터) · 2026-12-21 [2쪽 CC BY-SA 4.0](https://download.lulzbot.com/Mini/1.04/documentation/Manual/interior_9780989378468.pdf#page=2) · 로컬 처리 |
| `4.3 신시사이저` | Mutable Instruments `Beads` | 문서 Git `14d04a7` · 영어 원문, 한국어 구간 요약 | [공식 보관 설명서](https://pichenettes.github.io/mutable-instruments-documentation/modules/beads/manual/) | 웹 18개 구간 | [개발 DB 등록](#43-신시사이저) · 2026-12-21 [CC BY-SA 3.0](https://github.com/pichenettes/mutable-instruments-documentation/blob/14d04a75ad54cd97e5e5f7b8f5a2ec7bb23046d5/README.md#L1-L7) · 로컬 처리 |
| `2.2 태블릿` | Purism `Librem 11` | 2026-12-21 웹 열람본 · 영어 원문, 한국어 구간 요약 | [공식 시작 안내](https://docs.puri.sm/Hardware/l11/overview/get-started.html) | 웹 4개 문서·18개 구간 | [개발 DB 등록](#22-태블릿) · 2026-12-21 [CC BY-SA 4.0](https://docs.puri.sm/about/policy.html#about-this-website) · 로컬 처리 |
| `2.2 태블릿` | PINE64 `PineTab2` | USB Guide · 판본 확인 대기 | [공식 위키 PDF](https://wiki.pine64.org/images/4/4d/PineTab2_USB_Guide.pdf) | PDF 권리 표시 확인 | 권리 확인 대기 · 2026-12-21 PDF 3쪽의 GFDL 1.3 이상과 파일 설명의 GFDL 1.2 이상 표기를 확인했다. 번역·재배포 시 적용 조건을 확정한 뒤 적재 검토 |
| `1.7 공기 청정기` | Nukit `FilterBoxBuilder DIY air purifier` | 문서 Git `687e7d5` · 영어 원문, 한국어 구간 요약 | [공식 제작 안내](https://filterboxbuilder.com/help.html) | 웹 21개 구간 | [개발 DB 등록](#17-공기-청정기) · 2026-12-21 [CC BY-SA 4.0](https://github.com/opennukit/Nukit-Air-Purifier-Builder/blob/687e7d5ca65eba582c9b279252d025b4e543708d/public/help.html#L794-L848) · 로컬 처리 |
| `1.2 세탁기` | dooiy `Bucket Washing Machine` | 2026-12-21 웹 열람본 · 영어 원문, 한국어 구간 요약 | [공식 사용 안내](https://dooiy.org/guides/bucket-washing-machine/) | 웹 11개 구간 | [개발 DB 등록](#12-세탁기) · 2026-12-21 [CC BY-SA 4.0](https://dooiy.org/terms-of-use#content-and-licenses) · 로컬 처리 |
| `1.4 정수기` | CAWST `Biosand Filter Version 10.0` | 2012-08 · Version 10.0 · 영어 PDF, 한국어 쪽별 요약 | [공식 설명서](https://washresources.cawst.org/en/resources/b6be2637/biosand-filter-construction-manual) | 190쪽 · 127개 청크 | [개발 DB 등록](#14-정수기) · 2026-12-21 [물리 3쪽 CC BY 3.0](https://cdn.sanity.io/files/r8bm187e/production/e84806e136a6ddf9a5eb0cae095c5f10b28350dc.pdf#page=3) · 로컬 처리 |
| `1.25 오븐` (태양열 조리기 범위 확인) | Field Ready `NU007 Solar Cooker` | 2019-12-10 User Manual ZIP | [제작자 문서 포트폴리오](https://www.appropedia.org/Global_Field_Ready_Portfolio/Solar_cooker) · [설명서 파일 페이지](https://www.appropedia.org/File:NU007_User_Manual.zip) | 원본 획득 대기 | 2026-12-21 파일 페이지의 CC BY 4.0 표기 확인. 원본 ZIP 다운로드 HTTP 403으로 차단. 실제 운용 내용·적용 분류 검토 후 적재 |
| `1.1 가습기` | FarmHack `Auto-fill High Output Temperature Controlled Humidifier` | 2014-02-18 웹 사용자 안내 · 제작 프로토타입 | [제작자 공식 페이지](https://farmhack.org/node/2368) | 원본 HTML 획득 대기 | 2026-12-21 공개 검색 색인에 사용자 안내와 CC BY 4.0이 표시됨. 원본 접근 HTTP 403으로 차단되어 해시와 라이선스 원문 재확인 대기. 농업·저장 공간용 프로토타입의 적용 범위 확인 필요 |
| `1.25 오븐` | Association Entropie `Four Solaire` | 2023 V2 · 프랑스어 20쪽 PDF · 한국어 발췌 | [제작자 안내](https://asso-entropie.fr/2024/01/30/fabriquer-un-four-solaire/) · [PDF 2쪽 권리 표시](https://asso-entropie.fr/wp-content/uploads/2024/01/Four-Solaire_MANUEL-ATELIER_v2.pdf#page=2) | 원본 해시 검증 · 사용 관련 6개 물리 쪽·20개 청크 | [개발 DB 등록](#125-오븐) · 2026-12-21 CC BY-SA 4.0. 원본 파서 구문 오류 후 검토한 텍스트 각색을 적재했다. 조리 안전·타 모델 범위 보류 검증 완료. [매니페스트](../../backend/examples/manual-entropie-solar-oven-v2.json) |
| `1.14 선풍기` | Arnov Sharma `DIY Handheld Fan` | 2022-07-17 첫 번째이자 최종판 · 한국어 발췌 | [제작자 작업 안내](https://www.pcbway.com/project/shareproject/DIY_Handheld_Fan_07251391.html) | 원본 HTML 해시 검증 · 7개 구간 | [개발 DB 등록](#114-선풍기) · 2026-12-21 CC BY-SA 3.0. 제작자가 완성·시험한 모델의 조작 및 표시 중심. 타 상용 모델·어린이·전지 개조 질문의 범위 검증 완료. [매니페스트](../../backend/examples/manual-sharma-handheld-fan.json) |
| `1.5 진공 청소기` (세부 유형 확인 대기) | Tim Krahmer `Tenok` | DIY 진공청소기 제작자 게시글 · 판본 확인 대기 | [제작자 안내](https://www.hackster.io/tim-krahmer/tenok-diy-vacuum-cleaner-made-from-trash-8f1598) | 원본 획득 대기 | 2026-12-21 검색 결과의 CC BY 표시와 실물 작동 기술을 확인했으나 원본 접근 HTTP 403으로 원문 권리·해시 재확인 필요 |
| `1.1 가습기` | Thilo Reich `Shroomifier` | Git `6bed73e` · 2025-08-04 · 버섯 재배 텐트용 DIY 가습기 | [원문](https://github.com/T3hlo/Shroomifier/blob/6bed73e2b0054287cc62bd1c67c6fb6d5b1cf79c/README.md) · [MIT 라이선스](https://github.com/T3hlo/Shroomifier/blob/6bed73e2b0054287cc62bd1c67c6fb6d5b1cf79c/LICENSE) | 원문 해시 검증 · 14개 청크 | [개발 DB 등록](#11-가습기) · 2026-12-31 격리 평가 양쪽 31/31 · MIT · 로컬 처리 · [매니페스트](../../backend/examples/manual-shroomifier.json) |
| `1.24 의류 건조기` | SJB Institute of Technology 연구진 `Quick Portable Cloth Drying Machine` | IJERT Vol.8 Issue 6 · 2019-06 · 실험 장치 | [논문](https://www.ijert.org/quick-portable-cloth-drying-machine) · [원본 PDF](https://www.ijert.org/research/quick-portable-cloth-drying-machine-IJERTV8IS060082.pdf) | 원본 3쪽 · 15개 청크 | [개발 DB 등록](#124-의류-건조기) · 2026-12-31 격리 평가 양쪽 26/26 · CC BY 4.0 · 로컬 처리 · [매니페스트](../../backend/examples/manual-sjbit-quick-portable-dryer.json) |
| `1.10 냉장고` | USDA `Plan 7102` 농장 워크인 냉장고 | 1954-06 · 역사적 설계·운전 안내 | [원본 및 권리 표시](https://commons.wikimedia.org/w/index.php?title=File:Instructions_for_building_and_operating_a_two-temperature_walk-in_farm_refrigerator_(IA_CAT10507917).pdf&oldid=912631001) | 원본 36쪽, 검토한 5개 물리 쪽·16개 청크 | [개발 DB 등록](#110-냉장고) · 2026-12-31 격리 평가 양쪽 23/23 · 미국 연방 정부 문서 공개 도메인 · 로컬 처리 · [매니페스트](../../backend/examples/manual-usda-plan-7102-walk-in-refrigerator.json) |
| `1.5 진공 청소기` | Madhukar Temba `Vacuum Cleaner Robot v2` | Git `ad1f972` · 2022-07-29 · 제작자 안내 | [README](https://github.com/madhukartemba/vacuum_cleaner_robot/blob/ad1f972849acfd3158037e7b29200fa663f9c87c/README.md) · [MIT](https://github.com/madhukartemba/vacuum_cleaner_robot/blob/ad1f972849acfd3158037e7b29200fa663f9c87c/LICENSE) | 웹 및 PDF 42·46쪽 · 12개 구간 | 2026-12-31 본문 저장·검색과 공개 인용 검토 완료 · 외부 AI 전송 비활성화 · 격리 평가 양쪽 28/28 · [개발 DB 등록](#15-진공-청소기) · [매니페스트](../../backend/examples/manual-temba-vacuum-cleaner-v2.json) |
| `1.3 에어컨` | P.A. College of Engineering and Technology 연구진 `IJERT Table Fan AC` | ETEST 2023 · IJERTCONV11IS03066 · 연구용 냉방 장치 | [발행처 CC BY 4.0](https://www.ijert.org/design-and-fabrication-of-economical-air-conditioning-using-table-fan) · [PDF](https://www.ijert.org/research/design-and-fabrication-of-economical-air-conditioning-using-table-fan-IJERTCONV11IS03066.pdf) | 원본 4쪽 중 1~3쪽 · 16개 구간 | 2026-12-31 본문 저장·검색과 공개 인용 검토 완료 · 외부 AI 전송 비활성화 · 격리 평가 양쪽 24/24 · [개발 DB 등록](#13-에어컨) · [매니페스트](../../backend/examples/manual-ijert-table-fan-ac.json) |
| `1.32 제습기` | Acharya Institute of Technology 연구진 `IJERT Peltier Dehumidifier` | ACME 2022 · IJERTCONV10IS10007 · 실험 시제품 | [논문 및 권리 표시](https://www.ijert.org/water-extractor-and-dehumidifier-using-peltier-module) · [원본 PDF](https://www.ijert.org/research/water-extractor-and-dehumidifier-using-peltier-module-IJERTCONV10IS10007.pdf) | 1~5쪽 · 한국어 발췌 22개 | 개발 DB 등록 · 격리 평가 양쪽 28/28 · CC BY 4.0 · 로컬 처리 · [매니페스트](../../backend/examples/manual-ijert-peltier-dehumidifier.json) · [평가](rag-evaluation-2026-12-05.md#2026-12-31-펠티어-제습기와-판본별-질문-주제) |
| `1.21 식기 세척기` | 미 해군 Center for Service Support `NAVEDTRA 15008 식기세척기` | 2010-12 · Culinary Specialist · Ch. 5 | [공개 배포 표기](https://navytribe.com/wp-content/uploads/2015/11/navedtra-15008.pdf#page=3) · [집필 기관](https://navytribe.com/wp-content/uploads/2015/11/navedtra-15008.pdf#page=6) · [미국 정부 저작물 근거](https://uscode.house.gov/us/usc/t17/s105/) | 원본 298쪽 중 물리 103~107쪽 · 발췌 20개 | 개발 DB 등록 · 격리 평가 양쪽 24/24 · 2026-12-31 미 해군 작성 본문과 운전표의 일부를 한국어로 요약 · 로컬 처리 · [매니페스트](../../backend/examples/manual-navy-navedtra-15008-dishwasher.json) |
| `1.13 레인지` | GIZ Energy Coordination Office `Mirt Stove` | Energypedia 2013-10-20 등록본 · 발행일 미상 | [파일별 CC BY-SA 3.0](https://energypedia.info/index.php?title=File:Cookstove_-_Mirt_Stove_User_Manual.pdf&oldid=97732) · [원본 PDF](https://energypedia.info/images/8/83/Cookstove_-_Mirt_Stove_User_Manual.pdf) | 원본 23쪽 중 물리 15·22·23쪽 · 발췌 20개 | 개발 DB 등록 · 격리 평가 양쪽 24/24 · 2026-12-31 한국어 발췌에 동일 라이선스 적용 · 로컬 처리 · [매니페스트](../../backend/examples/manual-giz-mirt-stove.json) |
| `1.10 냉장고` | El Domo `Powerless Fridge` | 2021 개념 설계 · 영어 PDF | [제작자 프로젝트](https://hackaday.io/project/202067-el-domo-powerless-fridge) | 31쪽 · 원문 해시 확인 | 수집 보류 · 2026-12-21 PDF 1쪽 CC BY 4.0 표기와 20·24쪽 개념 검증 범위를 확인했다. 완성 장치의 실제 사용 설명서를 확인할 때 검토 |
| 3D 스캐너 분류 대기 | OpenScan `Mini` | Git `c483301` · 영어 웹 문서 | [공식 고정 하드웨어 안내](https://github.com/OpenScan-org/OpenScan-Doc/blob/c48330109869e0af1cfd5f75ea47a138604624d6/docs/hardware/OpenScanMini.md) | 웹 본문 확인 | 권리 확인 대기 · 2026-12-21 [README의 GPL-3.0 선언](https://github.com/OpenScan-org/OpenScan-Doc/blob/c48330109869e0af1cfd5f75ea47a138604624d6/README.md#L16)은 확인했으나 참조한 LICENSE 파일이 해당 트리에 없어 라이선스 전문과 원문 제공 방식을 확인해야 함 |

| 상태 | 다음 단계로 넘기는 기준 |
| --- | --- |
| 수집 전 | 공식 출처에서 적용 모델과 판본을 확인하고 원본을 확보한다. |
| 권리 확인 대기 | 확인된 이용 범위와 증빙을 기록한다. 본문 검색에 필요한 권리를 확인하지 못하면 이 상태로 둔다. |
| 추출 확인 대기 | PDF는 본문과 쪽 순서를 확인한다. 스캔본은 OCR 결과를 점검한다. 웹은 적재할 구간과 원문 링크를 확인한다. |
| 적재 대기 | 필요한 권리와 추출 품질을 확인했다. 판본 매니페스트를 준비하고 적재·임베딩한다. 승인된 텍스트와 PDF 판본은 [작업 목록으로 일괄 적재](../data-ingestion.md#승인된-텍스트-판본-일괄-적재)할 수 있다. |
| 개발 DB 등록 | 해당 카테고리 행에 판본·쪽·청크·임베딩 결과를 남기고 이 후보에서 링크한다. 운영 설정에서 질문 가능 여부를 확인했으면 검증 결과를 함께 기록한다. |

### 2026-12-05 수령 PDF 7개

2026-12-05 검토에서 7개 모두 본문 적재를 보류했고, 4개 문서 145쪽의 OCR 품질을 점검했다. 원본 경로와 해시는 로컬 `.local/manuals/inbox/received-2026-12-05.json`, 이용 범위와 OCR 세부 기록은 같은 폴더의 `rights-review-2026-12-05.md`에 있다. [작업 기록](../agent/agent-log.md#2026-12-05-223800-kst)

| 카테고리 | 제조사·적용 모델 | 판본·원본 파일 | 원본 쪽수·추출 점검 | 공식 출처 | 상태·권리 검토 근거 |
| --- | --- | --- | --- | --- | --- |
| `3.2 프린터` | Epson `L3250` | `NPD6446-00 KO` · `manual.pdf` | 173쪽, 한글 추출 확인 | [Epson 설명서](https://download4.epson.biz/sec_pubs/l3250_series/useg/ko/index.htm) | 권리 확인 대기 · [원본의 이용 안내 8쪽](https://download4.epson.biz/sec_pubs/l3250_series/useg/ko/manual.pdf#page=8) |
| `1.2 세탁기` | 삼성 `WW90T3000KW`, `WW90T3100KW` | 판본 미확인, 파일명 날짜 2026-04-09 · `WW90T3000KW_WW90T3100KW_2026-04-09.pdf` | 52쪽, OCR 점검 | [삼성 다운로드](https://www.samsungsvc.co.kr/download/view?code=WW90T3000KW) | 권리 확인 대기 · [삼성전자서비스 약관](https://www.samsungsvc.co.kr/utils/terms) · [`WW90T3000KW` 메타데이터 등록](#12-세탁기) |
| `1.10 냉장고` | 삼성 `RL2640YBBEC` | `DA68-01236C-20` · `DA68-01236C-20_IB_HBR26B_KO_KO_260304.pdf` | 2쪽, 영역별 OCR 점검 및 단별 읽기 순서 확인 대기 | [삼성 다운로드](https://www.samsungsvc.co.kr/download/view?code=RL2640YBBEC) | 권리 확인 대기 · [삼성전자서비스 약관](https://www.samsungsvc.co.kr/utils/terms) |
| `1.3 에어컨` | 삼성 `AR06A1171HZN` | `TCL002-03` · `TCL002-03_IB_TCL_ODM_INVERTER_WEB_KR_KO_220713-D01.pdf` | 32쪽, 한글 추출 확인 | [삼성 다운로드](https://www.samsungsvc.co.kr/download/view?code=AR06A1171HZN) | 권리 확인 대기 · [삼성전자서비스 약관](https://www.samsungsvc.co.kr/utils/terms) |
| `1.5 진공 청소기` | 로보락 `S6 MaxV` | 판본 미확인 · `S6 MaxV KR 설명서.pdf` | 31쪽, OCR 점검 | [로보락 설명서](https://support.roborock.com/hc/ko-kr/articles/900002143603-S6-MaxV-KR-%EC%84%A4%EB%AA%85%EC%84%9C) | 권리 확인 대기 · [로보락 이용약관](https://kr.roborock.com/pages/user-agreement) |
| `1 가전` (밥솥 분류 대기) | 쿠쿠 `CRP-P0620FDM` | `383-919A Rev.3` · `crp-p0620fdm_사용설명서.pdf` | 60쪽, OCR 점검 | [쿠쿠 제품 페이지](https://www.cuckoo.co.kr/mall/productView?productNo=3530) | 권리 확인 대기 · [쿠쿠 이용약관](https://www.cuckoo.co.kr/policy/service) |
| `1.32 제습기` | 위닉스 `DXJE193-LMK`, `DXJP193-LMK`, `DXJH193-KWK`, `DXJW193-IWK` | `2610-0364-09 Rev.02` · `250722113813479-f24abd8a65f746debc7cb39e715c83ed.pdf` | 38쪽, 한글 추출 확인 | [위닉스 제품 페이지](https://www.winix.com/product/1374) | 권리 확인 대기 · [위닉스 이용약관](https://www.winix.com/terms/agree) |

### 2026-12-21 등록 문서의 공개 이용 권리 검토

이번 수집 전 실제 DB 기준으로 등록 문서가 있으면서 공개 질문 가능 설명서가 없는 분류는 15개, 해당 등록 문서는 77개였다. 등록 수에는 제품 메타데이터만 있는 항목과 샘플 자료가 포함된다. 접수 내역은 0건이었다. [분류별 최신 집계](#분류별-설명서-집계)

| 우선순위 | 분류와 등록 문서 수 (수집 전) | 확인한 공식 권리 근거 | 다음 확인 |
| --- | --- | --- | --- |
| 1 | LG 실제 PDF 34개가 세탁기·정수기·공기청정기·식기세척기·의류건조기·전자레인지·오븐·진공청소기·김치냉장고·레인지·세탁건조기·제습기 등 12분류에 분포 | [공식 설명서 검색](https://www.lge.co.kr/support/product-manuals), [계정 서비스 약관](https://account.lge.co.kr/terms/emp/detailView?tmsDvdCd=RQD&tmsId=A_ITG_TOU), [기존 웹사이트 약관](https://www.lge.co.kr/lgekor/common/commonAgreementDetail.do?category=AM0203&fsite=AM0101&part=C). 설명서의 공개 RAG 이용 허락 근거는 확인하지 못했다. [뉴스룸 운영정책](https://www.lge.co.kr/newsroom-policy)의 콘텐츠 이용 조건은 고객지원 설명서에 별도 확인이 필요하다. | 제조사에 문서 목록과 판본별 이용 범위를 확인할 수 있는 증빙 확보 |
| 2 | 태블릿 35개 (기존 Apple 문서) | [Apple iPad 공식 설명서](https://support.apple.com/ko-kr/docs/ipad), [사이트 이용약관](https://www.apple.com/legal/internet-services/terms/site.html). 다운로드 자료의 개인·비상업 정보용 조건을 확인했다. | [저작물 사용 허락 문의 경로](https://www.apple.com/legal/contact/rights-permissions.html)에서 해당 문서의 이용 조건 확인 |
| 3 | 에어컨 1개와 가습기 1개는 실제 원본 또는 적재 근거가 부족한 기존 등록 항목 | [삼성 AR06A1171HZN](https://www.samsungsvc.co.kr/download/view?code=AR06A1171HZN), 등록 가습기 모델 Boneco U350 | 실제 원문·권리 확인 후 등록 검토 |

사용자가 직접 수령한 PDF 7개는 위 수령 목록의 판본·OCR 및 권리 상태를 유지한다. Epson L3250 설명서의 8쪽에는 정보검색시스템 저장에 대한 사전 서면 동의 조건이 있으며, 로보락·쿠쿠·위닉스의 공식 사이트 이용 조건에서도 공개·영리 또는 제3자 이용 제한을 확인했다. 삼성의 공식 검색 색인에 표시된 약관 제20조는 사전 승낙 조건을 포함하며 자동 접근이 제한돼 직접 약관 사본 확인이 남아 있다. 검토에서는 공개 질문 서비스로 승격할 직접 허용 증거를 확보하지 못했다.

공개 이용 권리를 확인할 때 문서·판본별 본문 및 OCR 저장, 임베딩·검색, 공개 답변과 인용, 상업 이용, 외부 AI 전송을 구분해 기록한다. 확인 전에는 기존 권리 상태를 유지한다. 제조사에 별도 연락은 하지 않았다.

두 설명서의 등록 이후 등록 문서는 있으나 공개 질문 가능 설명서가 0개인 말단 분류는 13개(등록 38개)로 줄었다. 등록 여부와 관계없이 공개 질문 가능 설명서가 0개인 말단 분류는 41개다. [Librem 11과 FilterBoxBuilder 평가](rag-evaluation-2026-12-05.md#2026-12-21-librem-11과-filterboxbuilder-설명서)

후속 수집에서 dooiy 수동 버킷 세탁기와 CAWST Biosand Filter의 이용 조건을 확인해 각 분류에 등록했다. 공개 질문 가능 설명서가 0개인 등록 말단 분류는 11개(등록 24개), 전체 공개 질문 가능 설명서가 0개인 말단 분류는 39개다. Field Ready NU007와 FarmHack 가습기 원본은 자동 접근이 차단됐으며 사용자가 이후 직접 다운로드할 예정이라고 확인했다. [가전 설명서 평가](rag-evaluation-2026-12-05.md#2026-12-21-수동-버킷-세탁기와-cawst-모래-여과-장치)

Entropie 태양열 오븐과 Sharma DIY 선풍기의 공개 라이선스 문서를 평가·등록했다. 당시 공개 질문 가능 설명서가 0개인 등록 말단 분류는 에어컨·제습기·식기세척기·의류건조기·가습기·김치냉장고·전자렌지·레인지·진공 청소기·세탁기 겸 건조기의 10개(등록 21개)다. 등록이 없는 분류를 포함하면 공개 질문 가능 설명서가 0개인 말단 분류는 37개다. [평가](rag-evaluation-2026-12-05.md#2026-12-21-태양열-오븐과-휴대용-선풍기-검색-개선)

2026-12-31 Shroomifier·SJBIT·USDA Plan 7102 등록 후 공개 질문 가능 설명서가 없는 등록 말단 분류는 에어컨·제습기·식기 세척기·김치냉장고·전자렌지·레인지·진공 청소기·세탁기 겸 건조기 8개(등록 17개)다. 미등록 분류까지 포함하면 34개다. [평가](rag-evaluation-2026-12-05.md#2026-12-31-가전-후보-재평가)

2026-12-31 로봇 청소기와 탁상용 냉방 장치를 추가했다. 등록된 말단 분류 중 공개 질문 가능 설명서가 없는 곳은 제습기·식기 세척기·김치냉장고·전자렌지·레인지·세탁기 겸 건조기 6개(등록 13건)다. 미등록 분류를 포함하면 32개다. [평가](rag-evaluation-2026-12-05.md#2026-12-31-로봇-청소기와-탁상용-냉방-장치)

2026-12-31 펠티어 제습 장치의 발췌를 등록했다. 공개 질문 가능 설명서가 없는 등록 말단 분류는 식기 세척기·김치냉장고·전자렌지·레인지·세탁기 겸 건조기 5개(등록 12건)다. 미등록 분류까지 포함하면 31개다. [검색 평가](rag-evaluation-2026-12-05.md#2026-12-31-펠티어-제습기와-판본별-질문-주제)

2026-12-31 업소용 식기세척기와 Mirt 스토브를 등록했다. 공개 질문 가능 자료가 없는 등록 말단 분류는 김치냉장고·전자렌지·세탁기 겸 건조기 3개(등록 7건)다. 미등록 분류까지 포함하면 29개다. [평가](rag-evaluation-2026-12-05.md#2026-12-31-업소용-식기세척기와-mirt-조리용-스토브)

### 2026-12-12 카메라와 Purism

다섯 판본의 원문 CC BY-SA 4.0 표시와 인용 위치를 확인했습니다. 개발 DB에서 각 판본의 로컬 벡터와 운영 설정의 질문 가능 상태를 확인했습니다. [20문항 평가](rag-evaluation-2026-12-05.md#2026-12-12-raspberry-pi-카메라와-purism)

| 카테고리 | 제조사·적용 모델 | 판본·원본 | 검토 결과 |
| --- | --- | --- | --- |
| `2.3 카메라` | Raspberry Pi `Camera Module 3`, `Wide`, `NoIR`, `NoIR Wide` | Git `743d086` · [공식 웹 설명서](https://www.raspberrypi.com/documentation/accessories/camera-module-3.html#camera-module-3) | [Raspberry Pi 온라인 문서 라이선스](https://www.raspberrypi.com/licensing/) · [개발 DB 적재](#23-카메라) |
| `2.3 카메라` | Raspberry Pi `High Quality Camera` | Git `743d086` · [공식 웹 설명서](https://www.raspberrypi.com/documentation/accessories/high-quality-camera.html#hq-camera) | [Raspberry Pi 온라인 문서 라이선스](https://www.raspberrypi.com/licensing/) · [개발 DB 적재](#23-카메라) |
| `2.3 카메라` | Raspberry Pi `AI Camera` | Git `743d086` · [공식 웹 설명서](https://www.raspberrypi.com/documentation/accessories/ai-camera.html#ai-camera) | [Raspberry Pi 온라인 문서 라이선스](https://www.raspberrypi.com/licensing/) · [개발 DB 적재](#23-카메라) |
| `2.1 스마트폰` | Purism `Librem 5` | `1.3.5` 문서 리비전 2023-06-21 · [공식 PDF](https://docs.puri.sm/_downloads/5428785492e7ac9479bfc906d8b806b1/Librem5-Quick-Start-1.3.5.pdf) | [PDF 20쪽의 권리 표시](https://docs.puri.sm/_downloads/5428785492e7ac9479bfc906d8b806b1/Librem5-Quick-Start-1.3.5.pdf#page=20) · [개발 DB 적재](#21-스마트폰) |
| `3.1 노트북` | Purism `Librem 16` | 2026-12-12 웹 열람본 · [시작 안내](https://docs.puri.sm/Hardware/l16/overview/getting_started.html) · [사양](https://docs.puri.sm/Hardware/l16/overview/specs.html) | 두 원문의 하단에 권리 표시 · [개발 DB 적재](#31-노트북) |

### 2026-12-12 디스플레이·확장 보드와 개방형 기기

공식 웹 설명서 6개에서 39개 구간을 한국어로 요약해 개발 DB에 등록했습니다. 각 판본에 CC BY-SA 4.0 출처 표시를 저장하고 로컬에서 임베딩했습니다. [채팅 평가](rag-evaluation-2026-12-05.md#2026-12-12-디스플레이와-개방형-기기)

| 카테고리 | 제조사·적용 모델 | 판본·원본 | 검토 결과 |
| --- | --- | --- | --- |
| `3.4 디스플레이` | Raspberry Pi `Touch Display` | Git `743d086` · [원문](https://www.raspberrypi.com/documentation/accessories/display.html) | [온라인 문서 라이선스](https://www.raspberrypi.com/licensing/) · [개발 DB 적재](#34-디스플레이) |
| `3.4 디스플레이` | Raspberry Pi `Touch Display 2` 5·7·10인치 | Git `743d086` · [원문](https://www.raspberrypi.com/documentation/accessories/touch-display-2.html) | [온라인 문서 라이선스](https://www.raspberrypi.com/licensing/) · [개발 DB 적재](#34-디스플레이) |
| `3.5 확장 보드` | Raspberry Pi `M.2 HAT+`, `M.2 HAT+ Compact` | Git `743d086` · [원문](https://www.raspberrypi.com/documentation/accessories/m2-hat-plus.html) | [온라인 문서 라이선스](https://www.raspberrypi.com/licensing/) · [개발 DB 적재](#35-확장-보드) |
| `3.1 노트북` | System76 `Darter Pro darp10`, `darp10-b` | Git `5384f29` · [원문](https://system76.com/tech-docs/models/darp10/specs/) | [라이선스](https://github.com/system76/tech-docs/blob/5384f29e6e8a03764522482b1b3d7cb2c5e3794f/LICENSE) · [개발 DB 적재](#31-노트북) |
| `3 컴퓨터/주변기기` | CZ.NIC `Turris MOX` | Git `0dfa15c` · [원문](https://docs.turris.cz/basics/first-setup/mox-first-setup/) | [라이선스](https://github.com/turris-cz/user-docs/blob/0dfa15c6d8a57a78bfa1acf0c7954cddc74c29dd/LICENSE) · [개발 DB 적재](#3-컴퓨터주변기기) |
| `1.42 공기질 측정기` | AirGradient `Open Air O-1PST` | PCB `1.3` · [원문과 라이선스](https://www.airgradient.com/documentation/kb/kb-old-instructions-the-airgradient-open-air-outdoor-air-quality-monitor-o-1pst-kit-pcb-version-1-3#cc-by-sa-40-attribution-sharealike-40-international) | [하드웨어 인증과 문서 라이선스](https://certification.oshwa.org/th000014.html) · [개발 DB 적재](#142-공기질-측정기) |

## 고유 카테고리 번호

카테고리 번호는 세라프 프로젝트 내부에서 사용하는 고유 식별자다. 앞으로 카테고리를 지칭할 때 이름과 함께 `1.2 세탁기`처럼 사용한다.

| 고유 번호 | 카테고리 | DB 경로 |
| --- | --- | --- |
| `1` | 가전 | `appliances` |
| `1.1` | 가습기 | `appliances/humidifier` |
| `1.2` | 세탁기 | `appliances/washer` |
| `1.3` | 에어컨 | `appliances/air-conditioner` |
| `1.4` | 정수기 | `appliances/water-purifier` |
| `1.5` | 진공 청소기 | `appliances/vacuum` |
| `1.6` | 감염 제거 캐비닛 | `appliances/disinfection-cabinet` |
| `1.7` | 공기 청정기 | `appliances/air-purifier` |
| `1.8` | 김치냉장고 | `appliances/kimchi-fridge` |
| `1.9` | 냉동고 | `appliances/freezer` |
| `1.10` | 냉장고 | `appliances/refrigerator` |
| `1.11` | 다리미 | `appliances/iron` |
| `1.12` | 다림질 시스템 | `appliances/ironing-system` |
| `1.13` | 레인지 | `appliances/range` |
| `1.14` | 선풍기 | `appliances/fan` |
| `1.15` | 세탁기 겸 건조기 | `appliances/washer-dryer` |
| `1.16` | 소다 제조기 | `appliances/soda-maker` |
| `1.17` | 스태킹 키트 | `appliances/stacking-kit` |
| `1.18` | 스탠딩오븐 | `appliances/freestanding-oven` |
| `1.19` | 스팀 청소기 | `appliances/steam-cleaner` |
| `1.20` | 식기 건조기 | `appliances/dish-dryer` |
| `1.21` | 식기 세척기 | `appliances/dishwasher` |
| `1.22` | 양문형 냉장고 | `appliances/side-by-side-refrigerator` |
| `1.23` | 에스프레소 머신 | `appliances/espresso-machine` |
| `1.24` | 의류 건조기 | `appliances/dryer` |
| `1.25` | 오븐 | `appliances/oven` |
| `1.26` | 와인 캐비닛 | `appliances/wine-cabinet` |
| `1.27` | 워밍 드로워 | `appliances/warming-drawer` |
| `1.28` | 워터 디스펜서 | `appliances/water-dispenser` |
| `1.29` | 의료용 스팀기 | `appliances/medical-steamer` |
| `1.30` | 전자렌지 | `appliances/microwave` |
| `1.31` | 제빵기 | `appliances/bread-maker` |
| `1.32` | 제습기 | `appliances/dehumidifier` |
| `1.33` | 주전자 | `appliances/kettle` |
| `1.34` | 창 클리너 | `appliances/window-cleaner` |
| `1.35` | 커피 머신 | `appliances/coffee-machine` |
| `1.36` | 쿠커 후드 | `appliances/cooker-hood` |
| `1.37` | 토스터 | `appliances/toaster` |
| `1.38` | 튀김기 | `appliances/deep-fryer` |
| `1.39` | 티 머신 | `appliances/tea-machine` |
| `1.40` | 휴대용 진공청소기 | `appliances/handheld-vacuum` |
| `1.41` | 히터 | `appliances/heater` |
| `1.42` | 공기질 측정기 | `appliances/air-quality-monitor` |
| `1.43` | 에너지 모니터 | `appliances/energy-monitor` |
| `2` | 디지털/모바일 | `digital-mobile` |
| `2.1` | 스마트폰 | `digital-mobile/smartphone` |
| `2.2` | 태블릿 | `digital-mobile/tablet` |
| `2.3` | 카메라 | `digital-mobile/camera` |
| `2.4` | 현미경 | `digital-mobile/microscope` |
| `3` | 컴퓨터/주변기기 | `computer` |
| `3.1` | 노트북 | `computer/laptop` |
| `3.2` | 프린터 | `computer/printer` |
| `3.3` | 입력 장치 | `computer/input-device` |
| `3.4` | 디스플레이 | `computer/display` |
| `3.5` | 확장 보드 | `computer/expansion-board` |
| `3.6` | 3D 프린터 | `computer/3d-printer` |
| `4` | TV/음향 | `tv-audio` |
| `4.1` | TV | `tv-audio/tv` |
| `4.2` | 사운드바 | `tv-audio/soundbar` |
| `4.3` | 신시사이저 | `tv-audio/synthesizer` |
| `5` | 정원/농업 장비 | `garden-agriculture` |
| `5.1` | 정원 자동화 장비 | `garden-agriculture/automated-garden` |

## 전체 현황

### 개발 DB 집계

저장소 루트에서 `DATABASE_URL` 또는 `PGHOST`·`PGPORT`·`PGDATABASE` 설정이 맥북 개발 DB를 가리키는지 확인한다. 다음 명령으로 결과를 확인한 후 이 문서의 집계 구간을 갱신한다. 조회 시각은 KST로 표시한다.

```sh
npm run inventory:manuals
npm run inventory:manuals -- --write
npm run inventory:manuals -- --audit
npm run inventory:manuals -- --audit --snapshots
```

`--audit`는 파일이나 DB를 수정하지 않는다. `backend/examples/manual-*.json`에서 샘플을 제외하고 대장 링크와 공개 질문 가능 판본을 대조한다. 출처·판본 키·언어로 판본을 찾고 제목·분류·권리 상태·대표 원문 해시·Git 커밋을 확인한다. `sourceDocuments`가 있는 판본은 모든 원문 주소와 SHA-256을 대조한다. 목록 순서와 로컬 저장 경로는 비교에서 제외한다. `issues`에 누락·중복·불일치가 있으면 종료 코드 1을 반환한다. `missingEvidence`는 원문 해시와 Git 커밋이 모두 없는 파일 목록이다. 로컬 사본까지 검사하려면 `--audit --snapshots`를 사용한다. 텍스트 매니페스트의 `sourceDocuments`에 기록된 `.local/` 원문 파일의 해시, 대표 출처와 각 구간의 출처 연결을 검증한다. 누락이나 내용 변경은 `issues`에 기록하고 종료 코드 1을 반환한다. `snapshots.editions`와 `snapshots.documents`는 검증에 성공한 판본 수와 원문 항목 수다. 별도의 원문 목록이 없는 판본과 Git 커밋만 기록한 판본은 이 수에 포함하지 않는다. 나중에 확인한 사본은 `sourceReview`에 기록하며 `snapshots.reviewedEditions`와 `snapshots.reviewedDocuments`에 따로 집계한다. 기존 판본의 해시나 Git 커밋이 없으면 `missingEvidence`에 남는다.

질문 가능 판본에는 설명서와 판본 각각의 검색 권한이 있고, 처리 상태가 `parsed` 또는 `ready`이며, 해당 판본의 청크가 있는 경우만 포함한다. 개발 집계는 `user_provided`를 포함하고, 공개 집계는 `allowed`와 `licensed`만 센다. 벡터 수는 저장 상태를 보여 준다. 로컬 벡터 청크 수는 현재 본문 해시와 일치하는 청크를 모델 수와 관계없이 한 번씩 센다. [로컬 적재 기록](../../운영/06-로컬AI와데이터.md#3-스키마-전환-전략) · [트래커·마이크·공유기 평가](rag-evaluation-2026-12-05.md#2026-12-12-트래커마이크공유기-20문항)

<!-- manual-inventory-snapshot:start -->

조회 시각 2027-01-02 03:35:13 KST

| 구분 | 수량 |
| --- | ---: |
| 등록 설명서 | 266개 |
| 등록 판본 | 266개 |
| 청크 없는 설명서 | 1개 |
| 개발 환경에서 질문 가능한 설명서 | 259개 |
| 개발 환경에서 질문 가능한 판본 | 259개 |
| 공개 환경에서 질문 가능한 설명서 | 81개 |
| 공개 환경에서 질문 가능한 판본 | 81개 |
| 전체 청크 | 11,300개 |
| Gemini 저장 벡터가 있는 청크 | 10,253개 |
| 내용 해시가 일치하는 로컬 벡터가 있는 청크 | 11,287개 |
| 내용 해시가 일치하는 로컬 벡터가 있는 판본 | 259개 |

#### 공개 질문이 가능한 설명서가 없는 말단 분류

하위 분류가 없는 56개 분류 중 공개 질문이 가능한 분류는 47개입니다.

- 미등록 9개 — 식기 건조기 · 감염 제거 캐비닛 · 의료용 스팀기 · 양문형 냉장고 · 소다 제조기 · 스태킹 키트 · 스팀 청소기 · 워밍 드로워 · 창 클리너
- 등록 후 공개 질문 대기 0개 — 없음

#### 분류별 설명서 집계

각 분류의 직접 등록 및 모든 하위 분류를 포함합니다. 여러 판본이 질문 가능한 설명서도 분류 안에서 한 번만 계산합니다. 상위와 하위 행은 합산하면 중복되므로 전체 수량은 위 표를 사용합니다. 공개 질문 가능이 0개인 분류는 수집 후보를 찾는 데 활용합니다.

| 분류 | 분류 경로 | 등록 설명서 | 개발 질문 가능 | 공개 질문 가능 |
| --- | --- | ---: | ---: | ---: |
| 가전 | appliances | 78개 | 72개 | 36개 |
| 에어컨 | appliances/air-conditioner | 2개 | 1개 | 1개 |
| 공기 청정기 | appliances/air-purifier | 5개 | 5개 | 1개 |
| 공기질 측정기 | appliances/air-quality-monitor | 3개 | 3개 | 3개 |
| 제빵기 | appliances/bread-maker | 1개 | 1개 | 1개 |
| 커피 머신 | appliances/coffee-machine | 1개 | 1개 | 1개 |
| 쿠커 후드 | appliances/cooker-hood | 1개 | 1개 | 1개 |
| 튀김기 | appliances/deep-fryer | 1개 | 1개 | 1개 |
| 제습기 | appliances/dehumidifier | 2개 | 2개 | 1개 |
| 식기 건조기 | appliances/dish-dryer | 0개 | 0개 | 0개 |
| 식기 세척기 | appliances/dishwasher | 4개 | 4개 | 1개 |
| 감염 제거 캐비닛 | appliances/disinfection-cabinet | 0개 | 0개 | 0개 |
| 의류 건조기 | appliances/dryer | 4개 | 4개 | 1개 |
| 에너지 모니터 | appliances/energy-monitor | 1개 | 1개 | 1개 |
| 에스프레소 머신 | appliances/espresso-machine | 1개 | 1개 | 1개 |
| 선풍기 | appliances/fan | 1개 | 1개 | 1개 |
| 스탠딩오븐 | appliances/freestanding-oven | 1개 | 1개 | 1개 |
| 냉동고 | appliances/freezer | 1개 | 1개 | 1개 |
| 휴대용 진공청소기 | appliances/handheld-vacuum | 1개 | 1개 | 1개 |
| 히터 | appliances/heater | 1개 | 1개 | 1개 |
| 가습기 | appliances/humidifier | 2개 | 1개 | 1개 |
| 다리미 | appliances/iron | 1개 | 1개 | 1개 |
| 다림질 시스템 | appliances/ironing-system | 1개 | 1개 | 1개 |
| 주전자 | appliances/kettle | 1개 | 1개 | 1개 |
| 김치냉장고 | appliances/kimchi-fridge | 3개 | 3개 | 1개 |
| 의료용 스팀기 | appliances/medical-steamer | 0개 | 0개 | 0개 |
| 전자렌지 | appliances/microwave | 4개 | 4개 | 1개 |
| 오븐 | appliances/oven | 4개 | 4개 | 1개 |
| 레인지 | appliances/range | 3개 | 3개 | 1개 |
| 냉장고 | appliances/refrigerator | 1개 | 1개 | 1개 |
| 양문형 냉장고 | appliances/side-by-side-refrigerator | 0개 | 0개 | 0개 |
| 소다 제조기 | appliances/soda-maker | 0개 | 0개 | 0개 |
| 스태킹 키트 | appliances/stacking-kit | 0개 | 0개 | 0개 |
| 스팀 청소기 | appliances/steam-cleaner | 0개 | 0개 | 0개 |
| 티 머신 | appliances/tea-machine | 1개 | 1개 | 1개 |
| 토스터 | appliances/toaster | 1개 | 1개 | 1개 |
| 진공 청소기 | appliances/vacuum | 4개 | 3개 | 1개 |
| 워밍 드로워 | appliances/warming-drawer | 0개 | 0개 | 0개 |
| 세탁기 | appliances/washer | 10개 | 8개 | 1개 |
| 세탁기 겸 건조기 | appliances/washer-dryer | 3개 | 3개 | 1개 |
| 워터 디스펜서 | appliances/water-dispenser | 1개 | 1개 | 1개 |
| 정수기 | appliances/water-purifier | 6개 | 5개 | 1개 |
| 창 클리너 | appliances/window-cleaner | 0개 | 0개 | 0개 |
| 와인 캐비닛 | appliances/wine-cabinet | 1개 | 1개 | 1개 |
| 컴퓨터/주변기기 | computer | 86개 | 86개 | 29개 |
| 3D 프린터 | computer/3d-printer | 2개 | 2개 | 2개 |
| 디스플레이 | computer/display | 2개 | 2개 | 2개 |
| 확장 보드 | computer/expansion-board | 1개 | 1개 | 1개 |
| 입력 장치 | computer/input-device | 4개 | 4개 | 4개 |
| 노트북 | computer/laptop | 61개 | 61개 | 4개 |
| 프린터 | computer/printer | 1개 | 1개 | 1개 |
| 디지털/모바일 | digital-mobile | 94개 | 93개 | 8개 |
| 카메라 | digital-mobile/camera | 3개 | 3개 | 3개 |
| 현미경 | digital-mobile/microscope | 1개 | 1개 | 1개 |
| 스마트폰 | digital-mobile/smartphone | 52개 | 51개 | 1개 |
| 태블릿 | digital-mobile/tablet | 36개 | 36개 | 1개 |
| 정원/농업 장비 | garden-agriculture | 2개 | 2개 | 2개 |
| 정원 자동화 장비 | garden-agriculture/automated-garden | 2개 | 2개 | 2개 |
| TV/음향 | tv-audio | 6개 | 6개 | 6개 |
| 신시사이저 | tv-audio/synthesizer | 1개 | 1개 | 1개 |
| TV | tv-audio/tv | 1개 | 1개 | 1개 |

<!-- manual-inventory-snapshot:end -->

### 2026-11-22 적재 기록

아래 표는 2026-11-22 적재 당시의 집계다. 2026-11-23에 [설명서와 청크 합계를 대조했다](../agent/agent-log.md#2026-11-23-005500-kst).

| 구분 | 수량 |
| --- | ---: |
| 등록 매뉴얼 | 185개 |
| 관리 대상 대분류 | 4개 |
| 관리 대상 제품군 | 48개 |
| 검색·RAG 준비 완료 | 184개 |
| 적재 대기 | 1개 |
| 전체 청크 | 10,253개 |
| 임베딩 완료 청크 | 10,253개 |

등록 185개에는 샘플과 적재 대기 1개가 포함된다. 검색·RAG 준비 184개는 이 스냅샷에서 본문과 청크를 적재해 임베딩을 마친 매뉴얼이다. 임베딩 완료 청크 수는 매뉴얼 수와 집계 단위가 다르다.

관리 대상 48개 제품군에는 등록 매뉴얼이 없는 제품군도 포함된다. `/api/library-stats`의 `categoryCount`는 매뉴얼이 직접 연결된 카테고리만 센다. 스냅샷의 매뉴얼은 2단계 카테고리까지 연결돼 있다. [통계 응답](../backend-api.md#get-apilibrary-stats)

아래 상세 목록 47개와 Apple 매니페스트 142개에서 공통 항목 4개를 한 번만 세면 등록 185개가 된다. 2026-11-22에 신규 Apple PDF 138개를 적재하고 청크 6,431개를 임베딩했다. LG 가전 PDF 34개를 12개 제품군에 추가해 청크 2,305개를 임베딩했다.

# 1. 가전

## 1.1 가습기

- `샘플` **Boneco U350 가습기 사용 설명서**
  - 모델: `U350`
  - 상태: 검색·임베딩 완료
  - 청크: 2개

- `공개 라이선스 웹 문서` **Thilo Reich Shroomifier**
  - Git `6bed73e`의 README와 설정·제어 코드에서 버섯 재배 텐트용 가습기 사용 범위를 확인했다. MIT 고지와 원문 행 링크를 보존한 14개 구간의 한국어 요약에 로컬 벡터를 생성했다. [매니페스트](../../backend/examples/manual-shroomifier.json)

## 1.2 세탁기

- `공개 라이선스 웹 문서` **dooiy Bucket Washing Machine 수동 버킷 세탁기 사용 안내**
  - 제조사/모델: `dooiy` / `Bucket Washing Machine`. 2026-12-21 공식 웹 설명서와 권리 정책의 CC BY-SA 4.0 표시, 원본 해시를 확인했다. 손으로 작동하는 DIY 세탁 장치의 준비물·세탁·헹굼·배수·수동 탈수·건조 구간을 요약했다.
  - 상태: 개발 DB 등록·11개 구간·로컬 임베딩 완료. 원문 구간 앵커·저작자·권리 표시와 운영 설정의 질문 가능 상태를 확인했다. [매니페스트](../../backend/examples/manual-dooiy-bucket-washer.json) · [공식 원문](https://dooiy.org/guides/bucket-washing-machine/)
- `실제 PDF` **통돌이 스마트 인버터/표준형 16kg 사용 설명서**
  - 제조사/모델: `LG` / `TR16DV6`
  - 판본: `MFL71831233 Rev.00`
  - 원본 파일: `WM_KOR_MFL71831233_00_250422_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 48페이지 / 72개
- `실제 PDF` **통돌이 오브제컬렉션/블랙라벨 20~22kg 사용 설명서**
  - 제조사/모델: `LG` / `T20WT`
  - 판본: `MFL71831204 Rev.02`
  - 원본 파일: `WM_KOR_MFL71831204_02_240612_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 56페이지 / 82개
- `실제 PDF` **트롬 오브제컬렉션 드럼세탁기 25kg 사용 설명서**
  - 제조사/모델: `LG` / `FX25EA`
  - 판본: `MFL71792812 Rev.08`
  - 원본 파일: `WM_KOR_MFL71792812_08_250904_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 69페이지 / 107개
- `실제 PDF` **트롬 오브제컬렉션 미니워시 4kg 사용 설명서**
  - 제조사/모델: `LG` / `FX4VC`
  - 판본: `MFL71836006 Rev.02`
  - 원본 파일: `MW_KOR_MFL71836006_02_240607_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 48페이지 / 75개
- `실제 PDF` **트롬 인공지능 DD 드럼세탁기 24kg/21kg 사용 설명서**
  - 제조사/모델: `LG` / `FX24EN`
  - 판본: `MFL71792818 Rev.10`
  - 원본 파일: `WM_KOR_MFL71792818_10_251204_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 65페이지 / 100개

- `사용자 제공 샘플` **권한 제공 샘플 세탁기 설명서**
  - 모델: `SW-1000`
  - 형식: 텍스트 샘플
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 2페이지 / 2개
- `사용자 제공 샘플` **권한 제공 샘플 PDF 세탁기 설명서**
  - 모델: `SW-2000`
  - 형식: `sample-authorized-washer.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 1페이지 / 1개
- `샘플` **삼성 Bespoke 세탁기 사용자 매뉴얼**
  - 모델: `Bespoke Washer`
  - 상태: 검색·임베딩 완료
  - 청크: 3개
- `대기` **삼성 WW90T3000KW 세탁기 사용 설명서**
  - 모델: `WW90T3000KW`
  - 상태: 메타데이터만 등록, 본문 적재·임베딩 대기. 받은 공용 PDF의 이용 범위는 [수집 후보 표](#2026-12-05-수령-pdf-7개)에서 관리한다.
  - 청크: 0개

## 1.3 에어컨

- `샘플` **LG 휘센 에어컨 기본 사용 설명서**
  - 모델: `WHISEN`
  - 상태: 검색·임베딩 완료
  - 청크: 2개

- `공개 라이선스 PDF 발췌` **IJERT Table Fan AC 탁상용 냉방 장치**
  - 제작 연구진의 ETEST 2023 논문에서 물리 1~3쪽의 설계와 작동 설명을 발췌했다. 16개 청크와 로컬 벡터를 등록했다. 상용 에어컨의 조작법으로 적용하지 않는다. [매니페스트](../../backend/examples/manual-ijert-table-fan-ac.json)

## 1.4 정수기

- `공개 라이선스 PDF` **CAWST Biosand Filter Version 10.0 사용 및 설치 설명서**
  - 제조사/모델: `Centre for Affordable Water and Sanitation Technology (CAWST)` / `Biosand Filter Version 10.0`. 문서 판본 `2012-08 · Version 10.0`, 공식 원본 190쪽의 CC BY 3.0 표기와 SHA-256을 확인했다.
  - 상태: 개발 DB 등록·190쪽(텍스트 188쪽, 빈 쪽 2·4)·127개 청크·로컬 임베딩 완료. 운영 설정에서 질문 가능하며 음용·소독·화학 오염물 제거 한계를 물리 페이지 근거로 검증했다. [매니페스트](../../backend/examples/manual-cawst-biosand-v10.json) · [공식 원본 출처](https://washresources.cawst.org/en/resources/b6be2637/biosand-filter-construction-manual)
- `실제 PDF` **퓨리케어 오브제컬렉션 얼음정수기 사용 설명서**
  - 제조사/모델: `LG` / `WD721RE`
  - 판본: `MFL72129601 Rev.03`
  - 원본 파일: `WP_KOR_MFL72129601_03_250217_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 36페이지 / 50개
- `실제 PDF` **퓨리케어 오브제컬렉션 맞춤출수 냉온정수기 사용 설명서**
  - 제조사/모델: `LG` / `WD520MC`
  - 판본: `MFL71928104 Rev.00`
  - 원본 파일: `WP_KOR_MFL71928104_00_260731_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 32페이지 / 44개
- `실제 PDF` **퓨리케어 오브제컬렉션 라이트온 정수전용/냉정 사용 설명서**
  - 제조사/모델: `LG` / `WD120MCB`
  - 판본: `MFL72092301 Rev.04`
  - 원본 파일: `WP_KOR_MFL72092301_04_260514_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 28페이지 / 41개
- `실제 PDF` **퓨리케어 듀얼 빌트인 정수기 사용 설명서**
  - 제조사/모델: `LG` / `WU923ACB`
  - 판본: `MFL71729103 Rev.02`
  - 원본 파일: `WP_KOR_MFL71729103_02_240416_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 32페이지 / 50개

- `샘플` **쿠쿠 정수기 설치 및 사용 설명서**
  - 모델: `CP Series`
  - 상태: 검색·임베딩 완료
  - 청크: 2개

## 1.5 진공 청소기

- `실제 PDF` **LG 싸이킹 청소기 사용 설명서**
  - 제조사/모델: `LG` / `V-C716AJ`
  - 판본: `PDF 71e50f0622d5`
  - 원본 파일: `lg싸이킹청소기.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 16페이지 / 20개
- `실제 PDF` **코드제로 R5 로봇청소기 사용 설명서**
  - 제조사/모델: `LG` / `R585WKA`
  - 판본: `MFL71751912 Rev.06`
  - 원본 파일: `VC_KOR_MFL71751912_06_260310_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 36페이지 / 40개

- `샘플` **다이슨 무선 진공 청소기 사용 설명서**
  - 모델: `V Series`
  - 상태: 검색·임베딩 완료
  - 청크: 2개

- `공개 라이선스 웹 문서` **Madhukar Temba Vacuum Cleaner Robot v2**
  - 제작자 Git `ad1f972`의 README와 PDF 42·46쪽에서 공통 기능과 v2 조작부를 확인했다. 12개 청크와 로컬 벡터를 등록했다. [매니페스트](../../backend/examples/manual-temba-vacuum-cleaner-v2.json)

## 1.6 감염 제거 캐비닛

- 등록 제품 없음

## 1.7 공기 청정기

- `공개 라이선스 웹 문서` **Nukit FilterBoxBuilder DIY 공기청정기 사용 안내**
  - 제조사/모델: `Nukit` / `FilterBoxBuilder DIY air purifier`. 문서 Git `687e7d5`, 2026-11-29 공식 저장소의 문서·설계 CC BY-SA 4.0 표시를 확인했다. DIY 제작·설치·유지관리와 추정 성능 범위이며 상용 Tempest Pro의 제품 사양·인증·보증 적용은 확인되지 않았다.
  - 상태: 개발 DB 등록·21개 구간과 로컬 벡터 완료. 운영 설정에서 질문 가능하며 원문 구간 앵커와 저작자·라이선스 표시를 확인했다. [매니페스트](../../backend/examples/manual-nukit-filterboxbuilder.json) · [공식 원문](https://filterboxbuilder.com/help.html)
- `실제 PDF` **퓨리케어 오브제컬렉션 에어로부스터 사용 설명서**
  - 제조사/모델: `LG` / `AS155GWDL`
  - 판본: `MFL71891993 Rev.01`
  - 원본 파일: `GP1_KOR_MFL71891993_01_250319_01_WEB_________________.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 42페이지 / 49개
- `실제 PDF` **퓨리케어 오브제컬렉션 에어로퍼니처 사용 설명서**
  - 제조사/모델: `LG` / `AS065PWHA`
  - 판본: `MFL71953018 Rev.00`
  - 원본 파일: `____MFL71953018_00_250306_03.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 38페이지 / 51개
- `실제 PDF` **퓨리케어 오브제컬렉션 에어로타워 사용 설명서**
  - 제조사/모델: `LG` / `FS062PZGA`
  - 판본: `MFL71825201 Rev.08`
  - 원본 파일: `MFL71825201_08_220701_03_PRINT(CROP).pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 48페이지 / 57개
- `실제 PDF` **퓨리케어 360° 공기청정기 히트/플러스 사용 설명서**
  - 제조사/모델: `LG` / `AS183HWWA`
  - 판본: `MFL72146412 Rev.00`
  - 원본 파일: `360Hit_KOR_MFL72146412_00_241016_00_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 34페이지 / 40개

## 1.8 김치냉장고

- `공개 라이선스 PDF 발췌` **한국소비자원 김치냉장고 사용요령 (2023년 공통 지침)**
  - 발행 기관·판본: 한국소비자원 · 2023-10-31 붙임 3
  - [매니페스트](../../backend/examples/manual-kca-kimchi-fridge-2023.json) · 원본 16쪽 중 15쪽 · 발췌와 로컬 벡터 각 11개
  - 상태: 공개 질문 가능 · 일반 설치·보관·관리 지침을 제공한다. 특정 제품의 조작법은 각 제품의 설명서가 필요하다.

- `실제 PDF` **디오스 김치톡톡 뚜껑형 소형 128~131L급 사용 설명서**
  - 제조사/모델: `LG` / `K131LW121`
  - 판본: `PDF 26ccaf14872f`
  - 원본 파일: `REF_KOR_EBAX00124H_00_250926_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 32페이지 / 51개
- `실제 PDF` **디오스 김치톡톡 뚜껑형 2도어 217~220L급 사용 설명서**
  - 제조사/모델: `LG` / `K223LW121`
  - 판본: `MFL70960302 Rev.10`
  - 원본 파일: `REF_KOR_MFL70960302_10_240911_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 32페이지 / 54개

## 1.9 냉동고

- `공개 라이선스 웹 문서` **식품의약품안전처 냉동고 보관과 해동 안내 (2020년 공통 지침)**
  - 공공누리 제1유형 본문에서 냉동식품 수령, 보관 위치와 해동 지침 4개 구간을 요약해 로컬 임베딩했습니다. [매니페스트](../../backend/examples/manual-mfds-freezer-2020.json)

## 1.10 냉장고

- `공개 도메인 PDF 발췌` **USDA Plan 7102 농장 워크인 냉장고**
  - 1954년판 36쪽 중 물리 5·6·7·22·23쪽을 검토해 운전과 점검을 다룬 한국어 발췌 16개 청크에 로컬 벡터를 생성했다. [매니페스트](../../backend/examples/manual-usda-plan-7102-walk-in-refrigerator.json)

## 1.11 다리미

- `공개 라이선스 웹 문서` **인천광역시 다리미 사용과 에너지 절약 안내 (2013년 공통 지침)**
  - 공공누리 제1유형 자료 중 다리미 사용 시간, 옷감별 다림질과 온도 선택 원칙 3개 구간을 요약해 로컬 임베딩했습니다. [매니페스트](../../backend/examples/manual-incheon-iron-2013.json)

## 1.12 다림질 시스템

- `공개 도메인 PDF 발췌` **미 해군 함정용 의류 프레스 SXCO-56 관리 안내 (1971년 한국어 발췌)**
  - Hoffman SXCO-56 · NAVPERS 10292-A 1971년 개정판 제14장 · 인쇄 145·147·148쪽, PDF 147·149·150쪽. 구조·패딩·헤드 열기·페달·주의 사항·청소·점검 7개 구간과 로컬 벡터 7개. [매니페스트](../../backend/examples/manual-navy-sxco-56-press.json)
  - 설명서와 판본을 선택하거나 모델명을 명시한 질문에만 사용합니다. 가정용 다리미와 다른 프레스의 관리에는 적용하지 않습니다. 도표의 연간 점검과 본문에 적힌 약 2년 주기의 베어링 재충전은 작업 내용이 달라 일반 윤활 주기로 요약하지 않았습니다.

## 1.13 레인지

- `실제 PDF` **디오스 오브제컬렉션 올인덕션 3구 사용 설명서**
  - 제조사/모델: `LG` / `BEI3QEBLOE`
  - 판본: `MFL71922911 Rev.07`
  - 원본 파일: `CK_KOR_MFL71922911_07_260629_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 36페이지 / 57개
- `실제 PDF` **디오스 오브제컬렉션 인덕션 3구 와이드존 사용 설명서**
  - 제조사/모델: `LG` / `BEF3ANBLE`
  - 판본: `MFL71922903 Rev.06`
  - 원본 파일: `CK_KOR_MFL71922903_06_260626_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 36페이지 / 58개

- `공개 라이선스 PDF 발췌` **Mirt Stove 장작 조리용 스토브**
  - 에티오피아 인제라 조리용 스토브의 제품 식별과 사용·관리 안내다. 원문 물리 15·22·23쪽에서 발췌한 20개 청크에 CC BY-SA 3.0을 적용했다. 국내 가스·전기·인덕션 레인지의 조작이나 개조에 일반화하지 않는다. [매니페스트](../../backend/examples/manual-giz-mirt-stove.json)

## 1.14 선풍기

- `공개 라이선스 웹 문서` **Arnov Sharma DIY Handheld Fan 휴대용 선풍기 사용 안내**
  - 제조사/모델: `Arnov Sharma` / `DIY Handheld Fan`
  - 판본: `2022-07-17 첫 번째 및 최종판 웹 안내` · CC BY-SA 3.0
  - 원본: 제작자 HTML 사본, SHA-256 검증 및 한국어 발췌. [매니페스트](../../backend/examples/manual-sharma-handheld-fan.json)
  - 상태: 실제 개발 DB 등록, 공개 질문 가능, 7개 구간·로컬 벡터. 외부 AI 전송 비활성화

## 1.15 세탁기 겸 건조기

- `공개 라이선스 PDF 발췌` **한국소비자원 일체형 세탁건조기 사용요령 (2025년 공통 지침)**
  - 발행 기관·판본: 한국소비자원 · 2025-02-11 붙임 3
  - [매니페스트](../../backend/examples/manual-kca-washer-dryer-2025.json) · 원본 14쪽 중 13쪽 · 발췌와 로컬 벡터 각 11개
  - 상태: 공개 질문 가능 · 일체형 사용과 관리 지침이며 비교 수치는 시험 조건에 한정한다.

- `실제 PDF` **트롬 오브제컬렉션 워시타워 컴팩트 사용 설명서**
  - 제조사/모델: `LG` / `W10BHN`
  - 판본: `MFL71831423 Rev.07`
  - 원본 파일: `WM_KOR_MFL71831423_07_260320_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 72페이지 / 114개
- `실제 PDF` **트롬 오브제컬렉션 워시콤보 25kg 사용 설명서**
  - 제조사/모델: `LG` / `FH25EA`
  - 판본: `MFL71792827 Rev.06`
  - 원본 파일: `WM_KOR_MFLR71792827_06_251204_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 80페이지 / 122개

## 1.16 소다 제조기

- 등록 제품 없음

## 1.17 스태킹 키트

- 등록 제품 없음

## 1.18 스탠딩오븐

- `공개 도메인 PDF 발췌` **미 전쟁부 5호 야전 레인지와 오븐 관리 안내 (1946년 한국어 발췌)**
  - Army Range No. 5 · TM 10-405 1946년 8월 28일판 제179절 · 인쇄 126~128쪽, PDF 136~138쪽. 구조·화실 점검·조리면 청소·외부 세척·오븐 문 관리 5개 구간과 로컬 벡터 5개. [매니페스트](../../backend/examples/manual-tm-10-405-army-range-5.json)
  - 설명서나 판본을 선택하거나 모델명을 명시한 질문에만 사용합니다. 이 장비의 관리 지침은 가정용 오븐에 적용하지 않습니다.

## 1.19 스팀 청소기

- 등록 제품 없음

## 1.20 식기 건조기

- 등록 제품 없음

## 1.21 식기 세척기

- `실제 PDF` **디오스 오브제컬렉션 식기세척기 12인용 빌트인 사용 설명서**
  - 제조사/모델: `LG` / `DUE2BGE`
  - 판본: `MFL71959119 Rev.06`
  - 원본 파일: `DW_KOR_MFL71959119_06_260319_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 56페이지 / 77개
- `실제 PDF` **디오스 오브제컬렉션 식기세척기 14인용 빌트인 사용 설명서**
  - 제조사/모델: `LG` / `DUE6BGL2`
  - 판본: `MFL71959103 Rev.05`
  - 원본 파일: `DW_KOR_MFL71959103_05_240329_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 60페이지 / 81개
- `실제 PDF` **디오스 오브제컬렉션 식기세척기 6인용 카운터탑 사용 설명서**
  - 제조사/모델: `LG` / `D0633WFA`
  - 판본: `MFL47377727 Rev.10`
  - 원본 파일: `DW_KOR_MFL47377727_10_240814_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 36페이지 / 48개

- `공개 도메인 PDF 발췌` **NAVEDTRA 15008 업소용 식기세척기 운전과 점검**
  - 미 해군 급식 담당자 교육서의 2010년 12월판 제5장 물리 103~107쪽에서 20개 청크를 등록했다. 적용 범위는 업소용 세척기의 적재·운전·건조·정비 점검이다. 기종별 운전은 제조사 안내가 우선이다. [매니페스트](../../backend/examples/manual-navy-navedtra-15008-dishwasher.json)

## 1.22 양문형 냉장고

- 등록 제품 없음

## 1.23 에스프레소 머신

- `공개 라이선스 PDF` **diyPresso Two V1.1 빠른 설치 및 사용 안내**
  - 공식 PDF 24쪽을 확보하고 SHA-256을 확인했습니다. 2026-12-21 한국어 요약 17개를 포함해 29개 청크와 로컬 벡터를 개발 DB에 적재했습니다. 원본 4쪽이 설명서 이용 조건을 CC BY-SA 4.0으로 명시합니다. [매니페스트](../../backend/examples/manual-diypresso-two.json) · [19문항 평가](rag-evaluation-2026-12-05.md#2026-12-21-diypresso-two-설명서)

## 1.24 의류 건조기

- `실제 PDF` **트롬 건조기 10kg 컴팩트 사용 설명서**
  - 제조사/모델: `LG` / `RH10WTW`
  - 판본: `MFL71887497 Rev.01`
  - 원본 파일: `DR_KOR_MFL71887497_01_240220_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 48페이지 / 73개
- `실제 PDF` **트롬 오브제컬렉션 건조기 21kg 사용 설명서**
  - 제조사/모델: `LG` / `RD21GN`
  - 판본: `MFL71831424 Rev.06`
  - 원본 파일: `DR_KOR_MFL71831424_06_250627_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 56페이지 / 82개
- `실제 PDF` **트롬 오브제컬렉션 건조기 22kg 사용 설명서**
  - 제조사/모델: `LG` / `RD22KS`
  - 판본: `MFL71831442 Rev.04`
  - 원본 파일: `DR_KOR_MFL71831442_04_260826_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 60페이지 / 91개

- `공개 라이선스 PDF 발췌` **SJBIT Quick Portable Cloth Drying Machine**
  - IJERT 2019년 6월 연구용 시제품 논문 3쪽을 검토했다. CC BY 4.0 출처와 물리 쪽 링크를 보존한 한국어 발췌 15개 청크에 로컬 벡터를 생성했다. [매니페스트](../../backend/examples/manual-sjbit-quick-portable-dryer.json)

## 1.25 오븐

- `실제 PDF` **디오스 오브제컬렉션 광파오븐 32L 스팀 사용 설명서**
  - 제조사/모델: `LG` / `MLJ32ERS`
  - 판본: `MFL68822527 Rev.02`
  - 원본 파일: `CK_KOR_MFL68822527_02_260904_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 64페이지 / 104개
- `실제 PDF` **디오스 광파오븐 32L/39L 스탠다드 사용 설명서**
  - 제조사/모델: `LG` / `ML32EW1`
  - 판본: `MFL68822502 Rev.25`
  - 원본 파일: `MWO_KOR_MFL68822502_25_250904_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 60페이지 / 99개
- `실제 PDF` **디오스 오브제컬렉션 광파오븐 39L 대용량 사용 설명서**
  - 제조사/모델: `LG` / `MLJ39ER`
  - 판본: `MFL69641709 Rev.01`
  - 원본 파일: `CK_KOR_MFL69641709_01_260904_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 56페이지 / 80개
- `공개 라이선스 PDF 발췌` **Entropie Four Solaire V2 태양열 오븐 사용 안내 (한국어 발췌)**
  - 제조사/모델: `Association Entropie` / `Entropie Four Solaire`
  - 판본: `2023 · Version 2` · CC BY-SA 4.0
  - 원본: 공식 PDF 20쪽 중 사용 관련 물리 4·5·6·16·18·19쪽을 검토한 텍스트 각색. [매니페스트](../../backend/examples/manual-entropie-solar-oven-v2.json)
  - 상태: 실제 개발 DB 등록, 공개 질문 가능, 20개 청크·로컬 벡터. 외부 AI 전송 비활성화

## 1.26 와인 캐비닛

- `공개 라이선스 웹 문서` **rickkas7 와인 캐비닛 개조형**
  - EdgeStar TWR282S에 제작자가 설치한 제어 장치의 동작을 설명한다. 화면·경고등·휴대폰 알림과 기존 조명 스위치를 다룬다. [매니페스트](../../backend/examples/manual-rickkas7-wine-chiller.json)
  - 2027-01-02 개발 DB에 한국어 요약 9개 구간과 로컬 벡터 9개를 등록했다. 개조형 모델명 또는 판본을 지정해야 검색할 수 있다. 기본형과 다른 제품에는 적용하지 않는다. [평가](rag-evaluation-2026-12-05.md#2027-01-02-와인-캐비닛-개조형)

## 1.27 워밍 드로워

- 등록 제품 없음

## 1.28 워터 디스펜서

- `공개 라이선스 웹 문서` **Ciril C Reji Arduino 자동 급수기**
  - 초음파 센서로 컵을 감지하는 수중 펌프 시제품이다. README의 시연과 동일 커밋 코드를 대조해 10cm 미만과 정확히 10cm일 때의 차이를 구분했다. [매니페스트](../../backend/examples/manual-ciril-arduino-water-dispenser.json)
  - 2027-01-02 개발 DB에 한국어 요약 9개 구간과 로컬 벡터 9개를 등록했다. 모델명 또는 판본을 지정해야 검색할 수 있다. 상용 급수기 관리, 살균과 음용수 안전은 적용 범위에서 제외했다. [평가](rag-evaluation-2026-12-05.md#2027-01-02-arduino-자동-급수기)

## 1.29 의료용 스팀기

- 등록 제품 없음

## 1.30 전자렌지

- `공개 라이선스 문서 발췌` **한국소비자원 전자레인지 사용 주의사항 (2017년 공통 지침)**
  - 발행 기관·판본: 한국소비자원 · 2017-06-15 붙임 3
  - [매니페스트](../../backend/examples/manual-kca-microwave-2017.json) · 한글 문서 붙임 3의 발췌와 로컬 벡터 각 9개
  - 상태: 공개 질문 가능 · 일반 안전 지침이며 제품별 조리 시간이나 버튼 순서는 다루지 않는다.

- `실제 PDF` **오브제컬렉션 전자레인지 23L 터치식 사용 설명서**
  - 제조사/모델: `LG` / `MWJ23EI`
  - 판본: `MFL68822538 Rev.00`
  - 원본 파일: `CK_KOR_MFL68822538_00_251209_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 40페이지 / 62개
- `실제 PDF` **네오셰프 인버터 전자레인지 23L 버튼식 사용 설명서**
  - 제조사/모델: `LG` / `MW23GD`
  - 판본: `MFL68822520 Rev.22`
  - 원본 파일: `MWO_KOR_MFL68822520_22_250905_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 44페이지 / 64개
- `실제 PDF` **오브제컬렉션/네오셰프 전자레인지 25L 사용 설명서**
  - 제조사/모델: `LG` / `MWJ25E`
  - 판본: `MFL68822525 Rev.07`
  - 원본 파일: `MWO_KOR_MFL68822525_07_250905_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 44페이지 / 64개

## 1.31 제빵기

- `공개 라이선스 웹 문서` **Wikibooks 제빵기 일반 사용 안내 (2024년 공통 지침)**
  - 2024-06-21 판본의 빵틀 장착·반죽·굽기·분리와 일부 제품의 기능을 8개 구간으로 요약해 로컬 임베딩했습니다. 원문과 요약에 CC BY-SA 4.0을 적용했습니다. [매니페스트](../../backend/examples/manual-wikibooks-bread-machine-2024.json)

## 1.32 제습기

- `공개 라이선스 PDF 발췌` **IJERT Peltier Dehumidifier 펠티어 제습 장치**
  - Acharya Institute of Technology 연구진의 ACME 2022 논문에서 물리 1~5쪽의 작동 원리와 시험 조건을 발췌했다. 개발 DB에 22개 청크와 로컬 벡터를 등록했다. 상용 제습기 조작과 응축수 음용 안전은 다루지 않는다. [매니페스트](../../backend/examples/manual-ijert-peltier-dehumidifier.json)

- `실제 PDF` **휘센 오브제컬렉션 제습기 대용량 20~21L 사용 설명서**
  - 제조사/모델: `LG` / `DQ214MWGA`
  - 판본: `MFL71891994 Rev.03`
  - 원본 파일: `KOR_MFL71891994_03_250325_00_OM_WEB.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 38페이지 / 46개

## 1.33 주전자

- `공개 라이선스 문서 발췌` **한국소비자원 무선주전자 사용 및 세척 주의사항 (2022년 공통 지침)**
  - 발행 기관·판본: 한국소비자원 · 2022-09-20 붙임 6
  - [매니페스트](../../backend/examples/manual-kca-kettle-2022.json) · 사용·세척·배출 지침과 로컬 벡터 각 8개
  - 상태: 공개 질문 가능 · 제품별 세척제 양과 가열 시간은 별도 설명서에서 확인한다.

## 1.34 창 클리너

- 등록 제품 없음

## 1.35 커피 머신

- `공개 도메인 PDF 발췌` **미 전쟁부 급식용 커피 추출기 사용 안내 (1946년 한국어 발췌)**
  - TM 10-412 1946년 8월판 · 인쇄 8쪽, PDF 16쪽 · 물 재킷의 수위·가열, 원두 가루와 추출액 처리 5개 구간과 로컬 벡터 각 5개. [매니페스트](../../backend/examples/manual-tm-10-412-coffee-urn.json)
  - 당시 급식용 대형 장치의 조작 지침입니다. 설명서나 판본을 선택하거나 `TM 10-412 커피 추출기`를 명시한 질문에만 사용합니다.

## 1.36 쿠커 후드

- `공개 라이선스 웹 문서` **환경부 주방 후드 사용과 환기 안내 (2016년 공통 지침)**
  - 공공누리 제1유형 본문에서 주방 후드 청결 관리와 조리 전후 환기 지침 5개 구간을 요약해 로컬 임베딩했습니다. [매니페스트](../../backend/examples/manual-me-cooker-hood-2016.json)

## 1.37 토스터

- `공개 라이선스 웹 문서` **Wikibooks 토스터 일반 사용 안내 (2023년 공통 지침)**
  - 슬롯형 토스터 점검·굽기·빵 걸림 주의사항 5개 구간. 위키책 기여자 본문을 한국어로 요약했으며 CC BY-SA 4.0을 적용했다. [매니페스트](../../backend/examples/manual-wikibooks-toaster-2023.json)

## 1.38 튀김기

- `공개 라이선스 문서 발췌` **소방청 튀김유 화재 예방과 대응 안내 (2026년 공통 지침)**
  - 공공누리 제1유형 본문에서 튀김 조리 중 화재 예방, 물 사용 위험, 소화기와 대피 지침 4개 구간을 요약해 로컬 임베딩했습니다. [매니페스트](../../backend/examples/manual-nfa-frying-oil-2026.json)

## 1.39 티 머신

- `공개 도메인 PDF 발췌` **미 전쟁부 급식용 차 추출기 사용 안내 (1946년 한국어 발췌)**
  - TM 10-412 1946년 8월판 · 인쇄 9쪽, PDF 17쪽 · 찻잎 주머니 준비, 탱크의 물과 사이펀 사용, 추출 시간과 제거 5개 구간과 로컬 벡터 각 5개. [매니페스트](../../backend/examples/manual-tm-10-412-tea-urn.json)
  - 당시 급식용 대형 장치의 조작 지침입니다. 설명서나 판본을 선택하거나 `TM 10-412 차 추출기`를 명시한 질문에만 사용합니다.

## 1.40 휴대용 진공청소기

- `공개 라이선스 웹 문서` **DrLex0 MicroVac Turbo 휴대용 진공청소기**
  - 제작자가 공개한 실험용 기기다. 청소 대상, 필터 교체, 먼지통 비우기와 재조립을 한국어로 요약했다. [매니페스트](../../backend/examples/manual-drlex-microvac-turbo.json)
  - 2027-01-02 개발 DB에 9개 구간과 로컬 벡터 9개를 등록했다. 모델명 또는 판본을 지정해야 검색할 수 있다. 동명의 상용 제품에는 적용하지 않는다. [평가](rag-evaluation-2026-12-05.md#2027-01-02-microvac-turbo-휴대용-진공청소기)

## 1.41 히터

- `공개 라이선스 웹 문서` **행정안전부 전기난로 화재 예방 안내 (2024년 공통 지침)**
  - 공공누리 제1유형 본문에서 점검·과열·전원·타이머·가연물 관리 5개 구간을 요약해 로컬 임베딩했습니다. [매니페스트](../../backend/examples/manual-mois-electric-heater-2024.json)

## 1.42 공기질 측정기

- `공개 라이선스 웹 문서` **AirGradient Open Air O-1PST PCB 1.3 설치 안내**
  - 센서 단자, 외함 조립, 전원, Wi-Fi와 로컬 연동 등 6개 구간을 적재하고 로컬 임베딩했습니다. [매니페스트](../../backend/examples/manual-airgradient-open-air-o1pst.json)
- `공개 라이선스 웹 문서` **AirGradient ONE I-9PSL-DE PCB 9+ 조립 안내**
  - 센서 슬롯과 보정, 외함, 전원, Wi-Fi와 로컬 연동 등 9개 구간을 개발 DB에 적재하고 로컬 임베딩했습니다. [매니페스트](../../backend/examples/manual-airgradient-one-i9psl-de.json)
- `공개 라이선스 웹 문서` **AirGradient DIY Basic PCB 4.0 조립 안내**
  - D1 Mini 펌웨어, 핫스팟과 오프라인 전환, 케이블·센서·외함 등 8개 구간을 개발 DB에 적재하고 로컬 임베딩했습니다. [매니페스트](../../backend/examples/manual-airgradient-diy-basic-pcb4.json)

## 1.43 에너지 모니터

- `공개 라이선스 웹 문서` **OpenEnergyMonitor emonTH3 사용자 안내**
  - 공식 저장소 Git `83aaea1` 사용자 문서에서 설치·전원 경고, 설정·센서·펄스 계수·무선 주파수를 한국어로 요약한 14개 구간을 2026-12-21 개발 DB에 적재했습니다. 공식 웹 문서 페이지는 접근하지 못해 제조사가 공개한 고정 GitHub 원문을 사용했습니다. [매니페스트](../../backend/examples/manual-openenergymonitor-emonth3.json) · [CC BY-SA 4.0](https://github.com/openenergymonitor/emonTH3/blob/83aaea17f602e62477c41418b196d025abee7e7c/LICENSE) · [18문항 평가](rag-evaluation-2026-12-05.md#2026-12-21-emonth3와-twitch-switch-설명서)

# 2. 디지털/모바일

- `공개 라이선스 웹 문서` **SenseCAP T1000 트래커 시작 안내**
  - 제조사/모델: `Seeed Studio` / `T1000-A`, `T1000-B`
  - Git `6ce30d5`의 전원·페어링과 오프라인 캐시 2개 구간을 개발 DB에 적재하고 로컬 임베딩했다. [원문](https://wiki.seeedstudio.com/Get_Started_with_SenseCAP_T1000_tracker/) · [매니페스트](../../backend/examples/manual-sensecap-t1000.json)
- `공개 라이선스 웹 문서` **SenseCAP T1000-E Meshtastic 시작 안내**
  - 제조사/모델: `Seeed Studio` / `T1000-E`
  - Git `0eb84e6`의 전원·표시등과 알림음 설정 2개 구간을 개발 DB에 적재하고 로컬 임베딩했다. [원문](https://wiki.seeedstudio.com/sensecap_t1000_e/) · [매니페스트](../../backend/examples/manual-sensecap-t1000-e.json)

## 2.1 스마트폰

- `공개 라이선스 PDF` **Purism Librem 5 빠른 시작 설명서**
  - 판본: `1.3.5 · 2023-06-21`. 원본 20쪽에서 추출한 청크 5개와 5·6쪽 한국어 요약 2개를 로컬 임베딩했습니다. [매니페스트](../../backend/examples/manual-purism-librem-5.json)
- `실제 PDF` **iPhone 사용 설명서**
  - 모델/판본: `iPhone` / `iPhone OS 3.1 한국어판`
  - 원본 파일: `Apple iPhone (iOS 3.1) Mobile Phone.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 209페이지 / 474개
- `실제 PDF` **iPhone 사용 설명서 (iOS 7.1 소프트웨어용)**
  - 모델/판본: `iPhone 4` / `iOS 7.1`
  - 원본 파일: `apple-ma1681-iphone-ios7-user-guide.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 158페이지 / 468개
- `샘플` **삼성 Galaxy 스마트폰 빠른 시작 설명서**
  - 모델: `Galaxy`
  - 상태: 검색·임베딩 완료
  - 청크: 2개

## 2.2 태블릿

- `공개 라이선스 웹 문서` **Purism Librem 11 사용 안내**
  - 제조사/모델: `Purism` / `Librem 11`. 2026-12-21의 공식 시작·전원·키보드·전원 문제 해결 문서 네 개와 원본 SHA-256을 확인했다. CC BY-SA 4.0 텍스트를 한국어로 요약했다.
  - 상태: 개발 DB 등록·18개 구간과 로컬 벡터 완료. 운영 설정에서 질문 가능하며 각 원문 앵커와 저작자·라이선스 표시를 확인했다. [매니페스트](../../backend/examples/manual-purism-librem-11.json) · [공식 원문](https://docs.puri.sm/Hardware/l11/overview/get-started.html)
- `실제 PDF` **iPad 사용 설명서 iOS 7.1용(2013년 10월)**
  - 모델/판본: `iPad 2` / `iOS 7.1`
  - 원본 파일: `apple-ma1683-ipad-ios7-user-guide.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 136페이지 / 402개

## 2.3 카메라

- Raspberry Pi의 `공개 라이선스 웹 문서` 3종을 고정 판본 `743d086`에서 요약해 로컬 임베딩했습니다.
  - **Camera Module 3**. 화각·NoIR·자동 초점 등 3개 청크. [매니페스트](../../backend/examples/manual-raspberry-pi-camera-module-3.json)
  - **High Quality Camera**. 렌즈 마운트·광각 초점거리·필터·동기 촬영 등 5개 청크. [매니페스트](../../backend/examples/manual-raspberry-pi-high-quality-camera.json)
  - **AI Camera**. 시작 조건·펌웨어·객체 검출 등 5개 청크. [매니페스트](../../backend/examples/manual-raspberry-pi-ai-camera.json)

## 2.4 현미경

- `공개 라이선스 웹 문서` **OpenFlexure Microscope 사용 안내**
  - 판본: 하드웨어 `v7.0.0-beta5`, 서버 `v3.0.0-beta1` · Git `3c1b7b4`.
  - 2026-12-20 개발 DB에 한국어 요약 12개 구간·12개 로컬 벡터를 적재했다. 전원·초점·스테이지·촬영·스캔·저장·종료·업데이트를 해당 고정 원문과 연결했다.
  - [매니페스트](../../backend/examples/manual-openflexure-microscope.json) · [권리 근거](https://gitlab.com/openflexure/microscope-handbook/-/blob/3c1b7b40686b612c49631b9029537a81d401d45a/LICENSE) · [20문항 평가](rag-evaluation-2026-12-05.md#2026-12-20-openflexure-현미경과-소프트웨어-판본)

# 3. 컴퓨터/주변기기

- `공개 라이선스 웹 문서` **Raspberry Pi Debug Probe 사용 안내**
  - Git `743d086`의 공칭 전압, 접지 순서, 케이블, Pico H 연결과 표시등 등 8개 구간을 한국어로 요약해 개발 DB에 적재하고 로컬 임베딩했습니다. [매니페스트](../../backend/examples/manual-raspberry-pi-debug-probe.json)
- `공개 라이선스 웹 문서` **Raspberry Pi Pico 1세대·Pico 2 사용 안내**
  - Git `743d086`에서 무선·헤더 유무, 내장 메모리, LED·SWD 위치, BOOTSEL 복사 절차를 두 세대로 나눠 각각 7개 구간으로 요약했습니다. [Pico 1세대 매니페스트](../../backend/examples/manual-raspberry-pi-pico-series.json) · [Pico 2 매니페스트](../../backend/examples/manual-raspberry-pi-pico-2-series.json)
- `공개 라이선스 웹 문서` **Arduino UNO R4 Minima·Nano ESP32 사용 안내**
  - Git `0a68951`의 보드 패키지, 전원·GPIO 조건, 시리얼 통신을 6개와 7개 구간으로 요약했습니다. Nano ESP32의 VIN 입력 범위는 원문 내 표기가 달라 추가 확인 대상으로 뒀습니다. [Minima 매니페스트](../../backend/examples/manual-arduino-uno-r4-minima.json) · [Nano ESP32 매니페스트](../../backend/examples/manual-arduino-nano-esp32.json)
- `공개 라이선스 웹 문서` **System76 Meerkat meer10 부품 교체 안내**
  - Git `5384f29`의 전원과 하판, SSD·RAM·무선 카드 교체, VESA 장착 등 8개 구간을 한국어로 요약해 개발 DB에 적재하고 로컬 임베딩했습니다. [매니페스트](../../backend/examples/manual-system76-meerkat-meer10.json)
- `공개 라이선스 PDF` **Arduino UNO R4 WiFi 핀 배치 안내**
  - 제조사/모델: `Arduino` / `UNO R4 WiFi` (`ABX00087`)
  - 판본: `2025-04-23`, 개발 DB 적재: 2026-12-09 KST
  - 상태: 개발 DB의 키워드·로컬 벡터 검색과 채팅 출처 표시 확인. 외부 모델 전송 제외
  - 페이지/청크: 4쪽 / 4개. [Arduino 원본](https://docs.arduino.cc/resources/pinouts/ABX00087-full-pinout.pdf) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) · [매니페스트](../../backend/examples/manual-arduino-pinout.json)
- `공개 라이선스 웹 문서` **Raspberry Pi 5 시작 안내**
  - 제조사/모델: `Raspberry Pi` / `Raspberry Pi 5`
  - 판본: Git `743d086`, 개발 DB 적재: 2026-12-09 KST
  - 상태: 전원 공급 및 Imager 설치 한국어 요약 2개 섹션·2개 청크. 개발 DB 로컬 벡터와 섹션 인용 확인
  - 원문과 라이선스. [전원 공급](https://www.raspberrypi.com/documentation/computers/getting-started.html#power) · [Imager 설치](https://www.raspberrypi.com/documentation/computers/getting-started.html#imager-install) · [Raspberry Pi 라이선스](https://www.raspberrypi.com/licensing/) · [매니페스트](../../backend/examples/manual-raspberry-pi-5.json)
- `공개 라이선스 웹 문서` **Raspberry Pi 400·500·500+ 키보드 컴퓨터 사용 안내**
  - Git `743d086`을 기준으로 모델을 세 판본으로 등록했습니다. 400은 4개, 500은 5개, 500+는 6개 구간을 한국어로 요약했습니다. [모델별 원문과 매니페스트](../data-ingestion.md#raspberry-pi-키보드-컴퓨터) · [400](../../backend/examples/manual-raspberry-pi-400.json) · [500](../../backend/examples/manual-raspberry-pi-500.json) · [500+](../../backend/examples/manual-raspberry-pi-500-plus.json)
  - 2026-12-12 개발 DB에서 각 판본과 로컬 벡터를 확인했습니다. 전원 단축키, 부팅 저장 장치, 500+ 백라이트 단축키를 해당 모델의 공식 구간에서 인용합니다. [채팅 평가](rag-evaluation-2026-12-05.md#2026-12-12-키보드-컴퓨터와-3d-프린터)
- `공개 라이선스 웹 문서` **Wio Terminal 시작 안내**
  - 제조사/모델: `Seeed Studio` / `Wio Terminal`
  - 판본: Git `448cd6d`, 개발 DB 적재: 2026-12-12 KST
  - 상태: 컴퓨터 연결과 부트로더 진입의 한국어 요약 2개 섹션·2개 청크. 키워드 검색과 로컬 벡터·생성 답변에서 섹션 링크 및 CC BY-SA 4.0 출처를 확인했다.
  - 원문과 라이선스. [컴퓨터 연결](https://wiki.seeedstudio.com/Wio-Terminal-Getting-Started/#hardware) · [부트로더 진입](https://wiki.seeedstudio.com/Wio-Terminal-Getting-Started/#enter-bootloader) · [Seeed Studio 라이선스](https://wiki.seeedstudio.com/License/#documents-and-images) · [매니페스트](../../backend/examples/manual-wio-terminal.json)
- `공개 라이선스 웹 문서` **Turris Omnia 첫 설정과 LED 밝기 안내**
  - 제조사/모델: `CZ.NIC` / `Turris Omnia`
  - Git `0dfa15c`의 밝기 조절·설정 주소·업데이트 경고 3개 구간을 개발 DB에 적재하고 로컬 임베딩했다. [원문](https://docs.turris.cz/basics/first-setup/simple-setup/) · [매니페스트](../../backend/examples/manual-turris-omnia.json)
- `공개 라이선스 웹 문서` **Turris Omnia NG 표시등과 화면 안내**
  - 제조사/모델: `CZ.NIC` / `Turris Omnia NG`
  - Git `0dfa15c`의 LED 밝기 조절·화면 다시 켜기 2개 구간을 개발 DB에 적재하고 로컬 임베딩했다. [원문](https://docs.turris.cz/basics/omnia-ng-faq/) · [매니페스트](../../backend/examples/manual-turris-omnia-ng.json)
- `공개 라이선스 웹 문서` **Turris MOX 공유기 초기 설정 안내**
  - Git `0dfa15c`의 WAN·LAN 배치, 단일 이더넷 포트 설정, 부팅 LED와 접속 주소 등 6개 구간을 적재하고 로컬 임베딩했습니다. [매니페스트](../../backend/examples/manual-turris-mox.json)

## 3.1 노트북

- `공개 라이선스 웹 문서` **Purism Librem 16 시작 안내**
  - 2026-12-12 웹 열람본의 전원 켜기·초기 설정·킬 스위치·M.2 규격 4개 청크를 로컬 임베딩했습니다. [매니페스트](../../backend/examples/manual-purism-librem-16.json)
  - 2027-01-01 재검토에서 [시작 안내](https://docs.puri.sm/Hardware/l16/overview/getting_started.html)와 [사양](https://docs.puri.sm/Hardware/l16/overview/specs.html)의 CC BY-SA 4.0 및 4개 구간을 다시 확인했습니다. 이번에 확보한 HTML의 SHA-256은 시작 안내 `3a45ce389242fd72bf9d584eeb837508b7810ef53817c3a262a6593293e47f6e`, 사양 `b98fe0f2e09369105950b4bddbdd0630229ef59ba97435a1db460c853397713a`입니다. 2026-12-12 사본의 해시는 확인 대기입니다. [공식 저장소](https://source.puri.sm/Purism/docs.puri.sm)의 이력 조회가 차단됐고 당시 배포본을 식별할 기록도 찾지 못했습니다. 해당 날짜의 원본 사본 또는 배포 기록 확보 후 재검토합니다.
- `공개 라이선스 웹 문서` **System76 Lemur Pro `lemp13` 계열 및 `lemp14` 계열**
  - 같은 Git 판본 `5384f29`에서 계열별로 4개 청크를 적재하고 로컬 임베딩했습니다. `lemp13-b`는 `lemp13` 판본, `lemp14-b`는 `lemp14` 판본에 연결됩니다. 14인치 `lemp14`와 16인치 `lemp14-b`의 단축키는 원문 구간을 나눠 기록했습니다. [lemp13 매니페스트](../../backend/examples/manual-system76-lemur-pro-lemp13.json) · [lemp14 매니페스트](../../backend/examples/manual-system76-lemur-pro-lemp14.json)
- `공개 라이선스 웹 문서` **System76 Darter Pro `darp10` 계열**
  - Git `5384f29`의 6개 구간을 적재하고 로컬 임베딩했습니다. 16인치 `darp10`과 14인치 `darp10-b`는 같은 판본을 쓰며 키보드 백라이트 단축키가 다릅니다. [매니페스트](../../backend/examples/manual-system76-darter-pro-darp10.json)
- `실제 PDF` **MacBook Pro (15-형) - 사용 설명서**
  - 모델: `MacBook Pro`
  - 원본 파일: `apple-ma144-macbook-pro-users-guide.pdf`
  - 상태: 검색·임베딩 완료
  - 페이지/청크: 135페이지 / 157개

## 3.2 프린터

- `공개 라이선스 웹 문서` **GNOME 프린터 일반 사용 안내 (GNOME 51)**
  - GNOME 51의 영어 사용자 안내 5개 페이지를 한국어로 요약했다. 프린터 연결·기본 설정·작업 관리·잉크 확인·용지 걸림 7개 구간에 CC BY-SA 3.0을 적용했다. 원문 해시와 기여자는 매니페스트에서 확인한다. [매니페스트](../../backend/examples/manual-gnome-printer-51.json)

## 3.3 입력 장치

- `공개 라이선스 PDF` **Makers Making Change LipSync 4 사용 설명서**
  - V4.1 원본 51쪽과 청크 51개를 개발 DB에 적재했습니다. 청크에는 연결·표시등·메뉴의 한국어 쪽별 요약 5개가 포함되며 전부 로컬 임베딩했습니다. [매니페스트](../../backend/examples/manual-makers-making-change-lipsync-4-1.json) · [평가](rag-evaluation-2026-12-05.md#2026-12-12-system76과-lipsync)
- `공개 라이선스 PDF` **Makers Making Change Rocket Switch Interface V1.2**
  - 원본 4쪽과 한국어 쪽별 요약을 포함한 청크 9개를 로컬 임베딩했습니다. README 목록에 표시된 V1.1과 원본의 V1.2가 다르므로 원본 PDF의 2024-02 판본을 등록했습니다. 4쪽의 반응 레벨별 시간을 별도로 확인했습니다. [매니페스트](../../backend/examples/manual-makers-making-change-rocket-switch-interface.json)
- `공개 라이선스 PDF` **Makers Making Change Ivy Nunchuck Joystick Adapter V1.0**
  - 원본 2쪽과 한국어 쪽별 요약을 포함한 청크 8개를 로컬 임베딩했습니다. 모드 설정 뒤 전원 재시작과 마우스 모드의 스크롤 조건을 해당 쪽으로 인용합니다. [매니페스트](../../backend/examples/manual-makers-making-change-ivy-nunchuck.json)
- `공개 라이선스 PDF` **Makers Making Change Twitch Switch V3.0 사용 설명서**
  - 고정 Git `2568bce`의 PDF 16쪽, 한국어 쪽별 요약 19개를 포함한 청크 28개를 2026-12-21 적재·로컬 임베딩했습니다. README 표기의 안내서 버전과 다르므로 PDF 표지·쪽 하단의 V3.0(2024-03)을 기록했습니다. 생명 유지 장치 용도 금지 등 원문의 안전 제한을 포함합니다. [매니페스트](../../backend/examples/manual-makers-making-change-twitch-switch.json) · [20문항 평가](rag-evaluation-2026-12-05.md#2026-12-21-emonth3와-twitch-switch-설명서)

## 3.4 디스플레이

- `공개 라이선스 웹 문서` **Raspberry Pi Touch Display**
  - Git `743d086`의 화면 사양, 보드 호환성, 회전과 터치 설정 7개 구간을 적재하고 로컬 임베딩했습니다. [매니페스트](../../backend/examples/manual-raspberry-pi-touch-display.json)
- `공개 라이선스 웹 문서` **Raspberry Pi Touch Display 2**
  - Git `743d086`의 호환 보드, 케이블과 화면 설정 등 8개 구간을 적재하고 로컬 임베딩했습니다. 5·7·10인치 모델은 원문과 판본을 공유합니다. [매니페스트](../../backend/examples/manual-raspberry-pi-touch-display-2.json)

## 3.5 확장 보드

- `공개 라이선스 웹 문서` **Raspberry Pi M.2 HAT+ 사용 안내**
  - Git `743d086`의 장착, 전원 주의 사항과 NVMe 부팅 등 6개 구간을 적재하고 로컬 임베딩했습니다. 표준형과 Compact는 같은 판본에 연결하고 사용할 수 있는 SSD 길이를 구분합니다. [매니페스트](../../backend/examples/manual-raspberry-pi-m2-hat-plus.json)

## 3.6 3D 프린터

- `공개 라이선스 PDF` **LulzBot TAZ SideKick 289·747 사용 설명서**
  - 두 모델이 공용 판본 `v1.2 · 2022-02-09`를 씁니다. 원본 PDF 100쪽 중 83쪽에 검색용 텍스트가 있으며, 추출 청크 55개와 한국어 요약 청크 4개를 로컬에서 임베딩했습니다.
  - 2026-12-12 개발 DB에서 두 모델 별칭이 같은 판본에 연결되고 SD 인쇄·USB 연결·자동 측정·필라멘트 규격의 근거가 PDF 물리 쪽을 여는 것을 확인했습니다. [공식 PDF의 이용 조건](https://download.lulzbot.com/SideKick/Documents/SK_User_Guide.pdf#page=4) · [매니페스트](../../backend/examples/manual-lulzbot-taz-sidekick.json)
  - 2026-12-21 기존 설명서 ID와 59개 청크·로컬 벡터를 유지한 채 `021`로 일반 프린터에서 3D 프린터로 이동했습니다.
- `공개 라이선스 PDF` **LulzBot Mini 3D 프린터 사용 설명서**
  - 제조사/모델: `LulzBot` / `LulzBot Mini`. 문서 판본은 `6.0-20161006`이며 Mini 2의 적용 판본은 확인되지 않았습니다.
  - 공식 PDF 90쪽의 83개 텍스트 쪽을 추출하고 실제 빈 7쪽을 확인했습니다. 한국어 쪽별 요약 53개와 원문을 합쳐 90개 청크·로컬 벡터를 2026-12-21 개발 DB에 적재했습니다. [원본 2쪽의 권리 표시](https://download.lulzbot.com/Mini/1.04/documentation/Manual/interior_9780989378468.pdf#page=2) · [매니페스트](../../backend/examples/manual-lulzbot-mini.json) · [28문항 평가](rag-evaluation-2026-12-05.md#2026-12-21-lulzbot-mini-설명서)

# 4. TV/음향

- `공개 라이선스 웹 문서` **reSpeaker XVF3800 USB 마이크 어레이 사용 안내**
  - 제조사/모델: `Seeed Studio` / `reSpeaker XVF3800`
  - Git `ceb30a0`의 음소거·재시작·스피커 연결 3개 구간을 개발 DB에 적재하고 로컬 임베딩했다. [원문](https://wiki.seeedstudio.com/respeaker_xvf3800_introduction/) · [매니페스트](../../backend/examples/manual-respeaker-xvf3800.json)
- `공개 라이선스 웹 문서` **monome norns standard 사용 안내**
  - 전원, 오디오 입출력과 레벨, PSET 저장, TAPE 녹음 등 보관판 `1d4f35d`의 8개 구간을 개발 DB에 적재하고 로컬 임베딩했습니다. [매니페스트](../../backend/examples/manual-monome-norns.json)
- `공개 라이선스 웹 문서` **monome norns shield 설치 안내**
  - 보관판 `1d4f35d`에서 지원 보드, 전원 정격과 켜기·종료, 오디오 단자 등 shield에 해당하는 6개 구간을 개발 DB에 적재하고 로컬 임베딩했습니다. [매니페스트](../../backend/examples/manual-monome-norns-shield.json)
- `공개 라이선스 웹 문서` **Winterbloom Helium 사용 안내**
  - 공식 Git `1cecf97`의 크기·전원, 버퍼 멀티플, 정밀 가산기, 표시등, 보증 등 6개 구간을 한국어로 요약해 로컬 임베딩했습니다. [매니페스트](../../backend/examples/manual-winterbloom-helium.json) · [신규 3종 평가](rag-evaluation-2026-12-05.md#2026-12-20-보조-입력-장치와-helium)

## 4.1 TV

- `공개 도메인 PDF 발췌` **미국 FCC 지상파 TV 수신 안내 (2019년 한국어 발췌)**
  - 미국 지상파 수신 조건과 지역 채널 중단 시 시청 대안을 원본 2쪽에서 5개 구간으로 요약했다. 한국 방송 환경과 제품별 설정은 별도 근거가 필요하다. [매니페스트](../../backend/examples/manual-fcc-tv-reception-2019.json)

## 4.2 사운드바

- 등록 제품 없음

## 4.3 신시사이저

- `공개 라이선스 웹 문서` **Mutable Instruments Beads 사용 안내**
  - 제조사/모델: `Mutable Instruments` / `Beads`. 공식 문서 저장소의 Git `14d04a7` 판본과 CC BY-SA 3.0을 확인했다. 문서 판본의 커밋 일시는 2023-03-13이며 펌웨어 판본 정보는 확인되지 않았다.
  - 전원 극성·레일과 소비 전류, 녹음·그레인·클록·딜레이, 출력·잡음 및 청력을 보호하는 업데이트 경고를 18개 한국어 구간으로 요약해 실제 개발 DB와 로컬 벡터에 등록했다. [공식 보관 설명서](https://pichenettes.github.io/mutable-instruments-documentation/modules/beads/manual/) · [매니페스트](../../backend/examples/manual-mutable-instruments-beads.json) · [34문항 평가](rag-evaluation-2026-12-05.md#2026-12-21-beads-설명서와-판본-지정-검색)

# 5. 정원/농업 장비

## 5.1 정원 자동화 장비

- `공개 라이선스 웹 문서` **FarmBot Genesis와 Genesis XL v1.8 사용 안내**
  - Git `44e0fa2` 고정 원문의 안전·정비·겨울 보관 등 13개 구간을 한국어로 요약하여 2026-12-21 개발 DB와 로컬 벡터에 적재했습니다. [매니페스트](../../backend/examples/manual-farmbot-genesis-v18.json) · [공식 문서 정책](https://meta.farm.bot/v2026/farmbot/intro/licensing.html#documentation) · [17문항 평가](rag-evaluation-2026-12-05.md#2026-12-21-farmbot-설명서와-모델별-후속-질문)
- `공개 라이선스 PDF` **OpenSprinkler v2.x 펌웨어 2.1.4 사용 설명서**
  - 2015-05-17판 원본 15쪽의 이용 조건을 확인하고, 한국어 요약 21개를 포함한 57개 청크와 로컬 벡터를 2026-12-21 개발 DB에 적재했습니다. AC 관수 제어기 2.0–2.3의 해당 펌웨어 문서이며 최신 모델·펌웨어의 적용 범위는 별도로 확인합니다. [매니페스트](../../backend/examples/manual-opensprinkler-v2-fw214.json) · [공식 판본 보관소](https://rayshobby.net/wordpress/opensprinkler/svc-use/) · [22문항 평가](rag-evaluation-2026-12-05.md#2026-12-21-opensprinkler-설명서)

# PDF 매니페스트 등록 제품

아래 142개는 `.local/manuals/manifest.json`의 당시 등록 결과다. 기존 4개와 신규 138개가 개발 DB 스냅샷에 포함되며 이 PDF에서 생성한 청크를 모두 임베딩했다.

## PDF 매니페스트: computer/laptop (57개)

- **PowerBook G4 (15형, Double Layer Super Drive) - 사용 설명서** — 모델: `PowerBook G4 (15-Inch, Double-Layer SD)`, 파일: `apple-ma113-powerbookg4-15in-dbllayersuperdrive.pdf`
- **MacBook Pro (15-형) - 사용 설명서** — 모델: `MacBook Pro`, 파일: `apple-ma144-macbook-pro-users-guide.pdf`
- **MacBook Pro (17-형) - 사용 설명서** — 모델: `MacBook Pro (17 인치)`, 파일: `apple-ma155-macbookpro-17inch-userguide.pdf`
- **MacBook Air (11형, 2012년 중반 모델) - 빠른 시작 설명서** — 모델: `MacBook Air (11-inch, Mid 2012)`, 파일: `apple-ma1609-macbook-air-11-inch-mid-2012-quick-start-guide.pdf`
- **MacBook Air (13형, 2012년 중반 모델) - 빠른 시작 설명서** — 모델: `MacBook Air (13-inch, Mid 2012)`, 파일: `apple-ma1610-macbook-air-13-inch-mid-2012-quick-start-guide.pdf`
- **MacBook Pro (13형, 2012년 중반 모델) - 빠른 시작 설명서** — 모델: `MacBook Pro (13-inch, Mid 2012)`, 파일: `apple-ma1611-macbook-pro-13-mid2012-qs.pdf`
- **MacBook Pro (15형, 2012년 중반 모델) - 빠른 시작 설명서** — 모델: `MacBook Pro (15-inch, Mid 2012)`, 파일: `apple-ma1612-macbook-pro-15-inch-mid-2012-quick-start-guide.pdf`
- **MacBook Pro(Retina, 2012년 중반 모델) - 빠른 시작 설명서** — 모델: `MacBook Pro (Retina, Mid 2012)`, 파일: `apple-ma1614-macbook-pro-retina-quickstart.pdf`
- **MacBook Pro (13형, 2012년 중반 모델) - 정보** — 모델: `MacBook Pro (13-inch, Mid 2012)`, 파일: `apple-ma1615-macbook-pro-13-inch-mid-2012-important-product-info.pdf`
- **MacBook Pro (Retina, 13형, 2012년 후반 모델) - 빠른 시작 설명서** — 모델: `MacBook Pro (Retina, 13-inch, Late 2012)`, 파일: `apple-ma1629-macbook-pro-13-inch-late-2012-quick-start.pdf`
- **MacBook Air (11형, 2013년 중반 모델) - 빠른 시작 설명서** — 모델: `MacBook Air (11-inch, Mid 2013)`, 파일: `apple-ma1642-macbook-air-11-inch-mid-2013-quick-start.pdf`
- **MacBook Air (13형, 2013년 중반 모델) - 빠른 시작 설명서** — 모델: `MacBook Air (13-inch, Mid 2013)`, 파일: `apple-ma1643-macbook-air-13-inch-mid-2013-quick-start.pdf`
- **MacBook Pro (Retina, 13형, 2013년 후반 모델) - 빠른 시작 설명서** — 모델: `MacBook Pro (Retina, 13-inch, Late 2013)`, 파일: `apple-ma1663-macbook-pro-retina-13-inch-late-2013-qs.pdf`
- **MacBook Pro (Retina, 15형, 2013년 후반 모델) - 빠른 시작 설명서** — 모델: `MacBook Pro (Retina, 15-inch, Late 2013)`, 파일: `apple-ma1664-macbook-pro-retina-15-inch-late-2013-qs.pdf`
- **MacBook Air (2014년 초반 모델) - 정보** — 모델: `MacBook Air (11-inch, Early 2014)`, 파일: `apple-ma1672-macbook-air-early-2014-product-info.pdf`
- **MacBook Pro(Retina, 2014년 중반 모델) - 정보** — 모델: `MacBook Pro (Retina, 13-inch, Mid 2014)`, 파일: `apple-ma1678-macbook-pro-retina-mid-2014-ipig.pdf`
- **MacBook Pro(Retina, 15형, 2014년 중반 모델) - 빠른 시작 설명서** — 모델: `MacBook Pro (Retina, 15-inch, Mid 2014)`, 파일: `apple-ma1679-macbook-pro-retina-15-inch-mid-2014-qs.pdf`
- **MacBook Pro(Retina, 13형, 2014년 중반 모델) - 빠른 시작 설명서** — 모델: `MacBook Pro (Retina, 13-inch, Mid 2014)`, 파일: `apple-ma1680-macbook-pro-retina-13-inch-mid-2014-qs.pdf`
- **MacBook Pro (Retina, 13형, 2015년 초반 모델) - 정보** — 모델: `MacBook Pro (Retina 13 인치, 2015년 초)`, 파일: `apple-ma1694-macbook-pro-retina-13-inch-early-2015-info.pdf`
- **MacBook (Retina, 12 인치, 2015년 초) - 중요한 제품 정보 설명서** — 모델: `MacBook (Retina, 12-inch, Early 2015)`, 파일: `apple-ma1702-macbook-retina-12-inch-early2015-info.pdf`
- **MacBook Pro (Retina, 15형, 2015년 중반 모델) - 정보** — 모델: `MacBook Pro (Retina, 15-inch, Mid 2015)`, 파일: `apple-ma1716-macbook-pro-retina-15-inch-mid-2015-info.pdf`
- **MacBook(Retina, 12형, 2016년 초반 모델) - 중요한 제품 정보 설명서** — 모델: `MacBook (Retina, 12-inch, Early 2016)`, 파일: `apple-ma1749-macbook-retina-12-inch-early2016-info.pdf`
- **MacBook Pro (13-inch, 2016, Thunderbolt 3 포트 2개) - 정보** — 모델: `MacBook Pro (13-inch, 2016, Thunderbolt 3 포트 2개)`, 파일: `apple-ma1760-macbook-pro-late2016-info.pdf`
- **MacBook (Retina, 12 인치, 2017) - 정보** — 모델: `MacBook (Retina, 12-inch, 2017)`, 파일: `apple-ma1794-macbook-retina-12-inch-mid2017-info.pdf`
- **MacBook Pro (15 인치, 2017) - 정보** — 모델: `MacBook Pro (15-inch, 2017)`, 파일: `apple-ma1795-macbook-pro-15-mid2017-info.pdf`
- **MacBook Pro (13-inch, 2017, Thunderbolt 3 포트 2개)- 정보** — 모델: `MacBook Pro (13-inch, 2017, Two Thunderbolt 3 ports)`, 파일: `apple-ma1796-macbook-pro-13-mid2017-2t3-info.pdf`
- **MacBook Air (Retina, 13형, 2019) - 정보** — 모델: `MacBook Air (Retina, 13-inch, 2019)`, 파일: `apple-ma1884-macbook-air-13-2019-info.pdf`
- **MacBook Air(Retina, 13형, 2020년) - 정보** — 모델: `MacBook Air (Retina, 13-inch, 2020)`, 파일: `apple-ma1930-macbook-air-13-2020-info.pdf`
- **MacBook Pro (13-inch, 2020, Thunderbolt 3 포트 4개) - 정보** — 모델: `MacBook Pro (13-inch, 2020, Thunderbolt 3 포트 4개)`, 파일: `apple-ma1936-macbook-pro-13in-2020-4t3-info.pdf`
- **MacBook Air (M1, 2020) - 정보** — 모델: `MacBook Air (M1, 2020)`, 파일: `apple-ma1970-macbook-air-m1-2020-info.pdf`
- **MacBook Pro(16형, 2021년) - 정보** — 모델: `MacBook Pro (16-inch, 2021)`, 파일: `apple-ma2036-macbook-pro-16inch-2021-info.pdf`
- **MacBook Pro(16형, 2019년) - 정보** — 모델: `MacBook Pro (16-inch, 2019)`, 파일: `apple-ma2043-macbook-pro-16-inch-2019-info.pdf`
- **MacBook Pro (13-inch, M2, 2022) - 정보** — 모델: `MacBook Pro (13-inch, M2, 2022)`, 파일: `apple-ma2077-macbook-pro-13inch-m2-2022-info.pdf`
- **MacBook Air (M2, 2022) - 정보** — 모델: `MacBook Air (M2, 2022)`, 파일: `apple-ma2081-macbook-air-m2-2022-info.pdf`
- **MacBook Pro (14형, 2023년) - 정보** — 모델: `MacBook Pro 14(2023년)`, 파일: `apple-ma2130-macbook-pro-14inch-2023-info.pdf`
- **MacBook Air 15(M2, 2023년) - 정보** — 모델: `MacBook Air 15(M2, 2023년)`, 파일: `apple-ma2139-macbook-air-15inch-m2-2023-info.pdf`
- **MacBook Pro 14(M3, 2023년 11월) - 정보** — 모델: `MacBook Pro (14-inch, M3, Nov 2023)`, 파일: `apple-ma2164-macbook-pro-14inch-m3-nov23b-info.pdf`
- **MacBook Pro 14(M3 Pro 또는 M3 Max, 2023년 11월) - 정보** — 모델: `MacBook Pro (14-inch, M3 Pro or M3 Max, Nov 2023)`, 파일: `apple-ma2166-macbook-pro-14inch-m3pro-m3max-nov23-info.pdf`
- **PowerBook G4 (12형, 1.33GHz) - 시작하기** — 모델: `PowerBook G4 (12-inch, 1.33GHz)`, 파일: `apple-ma564-powerbookg4-12inch1-33ghzgettingstarted.pdf`
- **PowerBook G4 (15형, 1.331.5GHz) - 시작하기** — 모델: `PowerBook G4 (15-inch, 1.5/1.33GHz)`, 파일: `apple-ma565-powerbookg4-15inch1-33-1-5ghzgettingstarted.pdf`
- **PowerBook G4 (17형, 1.5GHz) - 시작하기** — 모델: `PowerBook G4 (17-inch, 1.5GHz)`, 파일: `apple-ma567-powerbookg4-17inch1-5ghzgettingstarted.pdf`
- **PowerBook G4(12형, 1.5GHz) - 사용 설명서** — 모델: `PowerBook G4 (12-inch, 1.5GHz)`, 파일: `apple-ma572-powerbookg4-12inch1-5ghzuserguide.pdf`
- **PowerBook G4(15형, 1.671.5GHz) - 사용 설명서** — 모델: `PowerBook`, 파일: `apple-ma573-powerbookg4-15inch1-67-1-5ghzuserguide.pdf`
- **iBook G4 - 사용 설명서** — 모델: `iBook G4 (12-inch Mid 2005)`, 파일: `apple-ma97-ibook-g4-mid-2005-users-guide.pdf`
- **MacBook Air 13(M3, 2024년) - 정보** — 모델: `MacBook Air 13(M3, 2024년)`, 파일: `macbook-air-13inch-m3-2024-info.pdf`
- **MacBook Air 13(M4, 2025년) - 정보** — 모델: `MacBook Air 13(M4, 2025년)`, 파일: `macbook-air-13inch-m4-2025-info.pdf`
- **MacBook Air 13(M5) - 정보** — 모델: `MacBook Air 13(M5)`, 파일: `macbook-air-13inch-m5-2026-info.pdf`
- **MacBook Air 15(M3, 2024년) - 정보** — 모델: `MacBook Air 15(M3, 2024년)`, 파일: `macbook-air-15inch-m3-2024-info.pdf`
- **MacBook Air 15(M4, 2025년) - 정보** — 모델: `MacBook Air 15(M4, 2025년)`, 파일: `macbook-air-15inch-m4-2025-info.pdf`
- **MacBook Air 15(M5) - 정보** — 모델: `MacBook Air 15(M5)`, 파일: `macbook-air-15inch-m5-2026-info.pdf`
- **MacBook Neo 13(A18 Pro 모델) - 정보** — 모델: `MacBook Neo`, 파일: `macbook-neo-13inch-a18pro-info.pdf`
- **MacBook Pro(14형, M4, 2024년) - 정보** — 모델: `MacBook Pro 14(M4, 2024년)`, 파일: `macbook-pro-14inch-m4-2024-info.pdf`
- **MacBook Pro 14(M4 Pro 또는 M4 Max, 2024년) - 정보** — 모델: `MacBook Pro 14(M4 Pro 또는 M4 Max, 2024년)`, 파일: `macbook-pro-14inch-m4pro-m4max-2024-info.pdf`
- **MacBook Pro 14(M5 모델) - 정보** — 모델: `MacBook Pro 14(M5 모델)`, 파일: `macbook-pro-14inch-m5-2025-info.pdf`
- **MacBook Pro 14(M5 Pro 또는 M5 Max, 2026년 모델) - 정보** — 모델: `MacBook Pro 14(M5 Pro 또는 M5 Max)`, 파일: `macbook-pro-14inch-m5pro-m5max-2026-info.pdf`
- **MacBook Pro 14(M6) - 정보** — 모델: `MacBook Pro 14(M6)`, 파일: `macbook-pro-14inch-m6-info.pdf`
- **MacBook Pro 14(PROLED XDR, M5 Pro 또는 M5 Max) - 정보** — 모델: `MacBook Pro 14(PROLED XDR, M5 Pro 또는 M5 Max)`, 파일: `macbook-pro-14inch-proled-xdr-display-m5pro-m5max-info.pdf`

## PDF 매니페스트: digital-mobile/smartphone (50개)

- **iPhone 16 - 정보** — 모델: `iPhone 16`, 파일: `iphone-16-info.pdf`
- **iPhone 16 Pro - 정보** — 모델: `iPhone 16 Pro`, 파일: `iphone-16-pro-info.pdf`
- **iPhone 16e - 정보** — 모델: `iPhone 16e`, 파일: `iphone-16e-info.pdf`
- **iPhone 17 - 정보** — 모델: `iPhone 17`, 파일: `iphone-17-info.pdf`
- **iPhone 17 Pro - 정보** — 모델: `iPhone 17 Pro`, 파일: `iphone-17-pro-info.pdf`
- **iPhone 17e - 정보** — 모델: `iPhone 17e`, 파일: `iphone-17e-info.pdf`
- **iPhone 18 Pro - 정보** — 모델: `iPhone 18 Pro`, 파일: `iphone-18-pro-info.pdf`
- **iPhone Air - 정보** — 모델: `iPhone Air`, 파일: `iphone-air-info.pdf`
- **iPhone Duo - 정보** — 모델: `iPhone Duo`, 파일: `iphone-duo-info.pdf`
- **iPhone 3GS - 정보** — 모델: `iPhone 3GS`, 파일: `apple-ma1140-iphone-3gs-important-product-information-guide.pdf`
- **iPhone 사용 설명서 (iOS 4.2 및 4.3 소프트웨어용)** — 모델: `iPhone 3G`, 파일: `apple-ma1539-iphone-ios4-user-guide.pdf`
- **iPhone 4 - 정보** — 모델: `iPhone 4`, 파일: `apple-ma1540-iphone-4-important-product-information-guide.pdf`
- **iPhone 4 Finger Tips - 간략한 팁** — 모델: `iPhone 4`, 파일: `apple-ma1546-iphone-4-finger-tips.pdf`
- **iPhone 5s 정보** — 모델: `iPhone 5`, 파일: `apple-ma1620-iphone-se-5s-2016-info.pdf`
- **iPhone 4 정보** — 모델: `iPhone 4`, 파일: `apple-ma1621-iphone-4-4s-info.pdf`
- **iPhone 사용 설명서 (iOS 5.1 소프트웨어용)** — 모델: `iPhone 3GS`, 파일: `apple-ma1622-iphone-ios5-user-guide.pdf`
- **iPhone 사용 설명서 (iOS 6.1 소프트웨어용)** — 모델: `iPhone 3GS`, 파일: `apple-ma1658-iphone-ios6-user-guide.pdf`
- **iPhone 6 정보** — 모델: `iPhone 6`, 파일: `apple-ma1660-iphone-6-2016-info.pdf`
- **iPhone 사용 설명서 (iOS 7.1 소프트웨어용)** — 모델: `iPhone 4`, 파일: `apple-ma1681-iphone-ios7-user-guide.pdf`
- **iPhone 6 Plus 정보** — 모델: `iPhone 6 Plus`, 파일: `apple-ma1705-iphone-6plus-2016-info.pdf`
- **iPhone 5c 정보** — 모델: `iPhone 5`, 파일: `apple-ma1706-iphone-5c-info.pdf`
- **iPhone SE 정보** — 모델: `iPhone SE (1st generation)`, 파일: `apple-ma1745-iphone-se-5s-2016-info.pdf`
- **iPhone 7 8 정보** — 모델: `iPhone 7`, 파일: `apple-ma1759-iphone-7-and-8-ios13-info.pdf`
- **iPhone 6s Plus 정보** — 모델: `iPhone 6s Plus`, 파일: `apple-ma1803-iphone-6splus-ios13-info.pdf`
- **iPhone 7 Plus 8 Plus 정보** — 모델: `iPhone 7 Plus`, 파일: `apple-ma1804-iphone-7plus-and-8plus-ios13-info.pdf`
- **iPhone X 정보** — 모델: `iPhone X`, 파일: `apple-ma1811-iphone-x-info.pdf`
- **iPhone 6s 정보** — 모델: `iPhone 6s`, 파일: `apple-ma1830-iphone-6s-ios13-info.pdf`
- **iPhone XS 정보** — 모델: `iPhone XS`, 파일: `apple-ma1836-iphone-xs-info.pdf`
- **iPhone XS Max 정보** — 모델: `iPhone XS Max`, 파일: `apple-ma1837-iphone-xs-max-info.pdf`
- **iPhone XR 정보** — 모델: `iPhone XR`, 파일: `apple-ma1841-iphone-xr-03405315-info.pdf`
- **iPhone 11 정보** — 모델: `iPhone 11`, 파일: `apple-ma1896-iphone-11-03406014-info.pdf`
- **iPhone 11 Pro Max 정보** — 모델: `iPhone 11 Pro Max`, 파일: `apple-ma1897-iphone-11-pro-max-info.pdf`
- **iPhone 11 Pro 정보** — 모델: `iPhone 11 Pro`, 파일: `apple-ma1898-iphone-11-pro-info.pdf`
- **iPhone SE (2세대) 정보** — 모델: `iPhone SE (2nd generation)`, 파일: `apple-ma1935-iphone-se-2genb-info.pdf`
- **iPhone 12 - 정보** — 모델: `iPhone 12`, 파일: `apple-ma1957-iphone-12-info.pdf`
- **iPhone 12 Pro - 정보** — 모델: `iPhone 12 Pro`, 파일: `apple-ma1958-iphone-12-pro-info.pdf`
- **iPhone 12 mini - 정보** — 모델: `iPhone 12 mini`, 파일: `apple-ma1963-iphone-12-mini-info.pdf`
- **iPhone 12 Pro Max - 정보** — 모델: `iPhone 12 Pro Max`, 파일: `apple-ma1964-iphone-12-pro-max-info.pdf`
- **iPhone 13 Pro - 정보** — 모델: `iPhone 13 Pro`, 파일: `apple-ma2024-iphone-13-pro-info.pdf`
- **iPhone 13 Pro Max - 정보** — 모델: `iPhone 13 Pro Max`, 파일: `apple-ma2025-iphone-13-pro-max-info.pdf`
- **iPhone SE(3세대) - 정보** — 모델: `iPhone SE(3세대)`, 파일: `apple-ma2062-iphone-se-3gen-info.pdf`
- **iPhone 14 Pro - 정보** — 모델: `iPhone 14 Pro`, 파일: `apple-ma2092-iphone-14-pro-info.pdf`
- **iPhone 14 Pro Max - 정보** — 모델: `iPhone 14 Pro Max`, 파일: `apple-ma2093-iphone-14-pro-max-info.pdf`
- **iPhone 14 Plus - 정보** — 모델: `iPhone 14 Plus`, 파일: `apple-ma2106-iphone-14-plus-info.pdf`
- **iPhone 15 - 정보** — 모델: `iPhone 15`, 파일: `apple-ma2155-iphone-15-info.pdf`
- **iPhone 15 Plus - 정보** — 모델: `iPhone 15 Plus`, 파일: `apple-ma2156-iphone-15-plus-info.pdf`
- **iPhone 15 Pro - 정보** — 모델: `iPhone 15 Pro`, 파일: `apple-ma2157-iphone-15-pro-info.pdf`
- **iPhone 15 Pro Max - 정보** — 모델: `iPhone 15 Pro Max`, 파일: `apple-ma2158-iphone-15-pro-max-info.pdf`
- **iPhone - 사용 설명서 (iPhone OS 3.1 소프트웨어용)** — 모델: `iPhone (original)`, 파일: `apple-ma616-iphone-ios3-1-user-guide.pdf`
- **iPhone 3G - 정보** — 모델: `iPhone 3G`, 파일: `apple-ma618-iphone-3g-important-product-information-guide.pdf`

## PDF 매니페스트: digital-mobile/tablet (35개)

- **iPad (A16) - 정보** — 모델: `iPad(A16) Wi-Fi`, 파일: `ipad-a16-info.pdf`
- **iPad Air 11(M2) - 정보** — 모델: `iPad Air 11(M2 모델) Wi-Fi`, 파일: `ipad-air-11inch-m2-info.pdf`
- **iPad Air 13(M4 모델) Wi-Fi + Cellular - 정보** — 모델: `iPad Air 13(M4 모델) Wi-Fi + Cellular`, 파일: `ipad-air-13inch-m4-cellular-info.pdf`
- **iPad mini (A17 Pro) - 정보** — 모델: `iPad mini (A17 Pro) Wi-Fi`, 파일: `ipad-mini-a17pro-info.pdf`
- **iPad mini (A20 Pro) - 정보** — 모델: `iPad mini(A20 Pro) Wi-Fi`, 파일: `ipad-mini-a20-pro-info.pdf`
- **iPad Pro 11(M4) - 정보** — 모델: `iPad Pro 11(M4 모델) Wi-Fi`, 파일: `ipad-pro-11inch-m4-info.pdf`
- **iPad Pro 11(M5 모델) - 정보** — 모델: `iPad Pro 11(M5 모델) Wi-Fi`, 파일: `ipad-pro-11inch-m5-info.pdf`
- **iPad 사용 설명서 (iOS 4.2 소프트웨어용)** — 모델: `iPad`, 파일: `apple-ma1561-ipad-ios4-user-guide.pdf`
- **iPad (iOS 4.2) - 정보** — 모델: `iPad`, 파일: `apple-ma1562-ipad-ios4-important-product-info.pdf`
- **iPad 2 사용 설명서 (iOS 4.3 소프트웨어용)** — 모델: `iPad 2`, 파일: `apple-ma1569-ipad-2-user-guide.pdf`
- **iPad 2 Wi-Fi 3G - 정보** — 모델: `iPad 2 Wi-Fi + 3G`, 파일: `apple-ma1571-ipad-2-att-important-product-info.pdf`
- **iPad (3세대) Wi-Fi - 정보** — 모델: `iPad (3rd generation)`, 파일: `apple-ma1605-ipad-wifi-important-product-info.pdf`
- **iPad (3세대) Wi-Fi Cellular - 정보** — 모델: `iPad (3rd generation) Wi-Fi + Cellular`, 파일: `apple-ma1606-ipad-wificellular-important-product-info.pdf`
- **iPad 사용 설명서 (iOS 5.1 소프트웨어용)** — 모델: `iPad`, 파일: `apple-ma1632-ipad-ios5-user-guide.pdf`
- **iPad (4세대), iPad mini - 정보** — 모델: `iPad (4th generation)`, 파일: `apple-ma1633-ipad-4th-gen-ipad-mini-info.pdf`
- **iPad - iPad mini 사용 설명서 (iOS 6.1 소프트웨어용)** — 모델: `iPad 2`, 파일: `apple-ma1659-ipad-ios6-user-guide.pdf`
- **iPad 사용 설명서 iOS 7.1용(2013년 10월)** — 모델: `iPad 2`, 파일: `apple-ma1683-ipad-ios7-user-guide.pdf`
- **iPad 정보** — 모델: `iPad`, 파일: `apple-ma1691-ipad-2016-info.pdf`
- **iPad 사용 설명서 iOS 8.4용** — 모델: `iPad 2`, 파일: `apple-ma1725-ipad-user-guide.pdf`
- **iPad Pro (9.7 인치) 정보** — 모델: `iPad Pro (9.7-inch)`, 파일: `apple-ma1746-ipad-pro-9-info.pdf`
- **iPad (5세대) 정보** — 모델: `iPad (5th generation)`, 파일: `apple-ma1772-ipad-5gen-info.pdf`
- **iPad Pro 정보** — 모델: `iPad Pro (9.7-inch)`, 파일: `apple-ma1798-ipad-pro-info.pdf`
- **iPad mini 4 정보** — 모델: `iPad mini 4`, 파일: `apple-ma1810-ipad-mini-4-ipados-info.pdf`
- **iPad (6세대) 정보** — 모델: `iPad (6th generation)`, 파일: `apple-ma1822-ipad-6gen-info.pdf`
- **iPad Pro 11 인치 정보** — 모델: `iPad Pro 11-inch Wi-Fi`, 파일: `apple-ma1848-ipad-pro-11inch-info.pdf`
- **iPad Air (3세대) 정보** — 모델: `iPad Air (3rd generation)`, 파일: `apple-ma1866-ipad-air-3gen-info.pdf`
- **iPad mini (5세대) 정보** — 모델: `iPad mini (5th generation)`, 파일: `apple-ma1867-ipad-mini-5gen-info.pdf`
- **iPad (7세대) (Wi-Fi 모델) 정보** — 모델: `iPad (7th generation)`, 파일: `apple-ma1900-ipad-7gen-info.pdf`
- **iPad Air 2 정보** — 모델: `iPad Air 2`, 파일: `apple-ma1903-ipad-air-2-ipados-info.pdf`
- **iPad Air 정보** — 모델: `iPad Air WiFi + Cellular`, 파일: `apple-ma1904-ipad-air-info.pdf`
- **iPad Pro 11 인치 (2세대) 정보** — 모델: `iPad Pro 11-inch (2nd generation) Wi-Fi`, 파일: `apple-ma1933-ipad-pro-11inch-2gen-info.pdf`
- **iPad (8세대) - 정보** — 모델: `iPad (8th generation)`, 파일: `apple-ma1956-ipad-8gen-info.pdf`
- **iPad(9세대) - 정보** — 모델: `iPad (9th generation)`, 파일: `apple-ma2026-ipad-9gen-info.pdf`
- **iPad mini(6세대) - 정보** — 모델: `iPad mini (6th generation)`, 파일: `apple-ma2027-ipad-mini-6gen-info.pdf`
- **11형 iPad Pro(4세대) - 정보** — 모델: `iPad Pro 11(4세대)`, 파일: `apple-ma2109-ipad-pro-11inch-4gen-034-05977-info.pdf`

## 관리 기준

- 고유 카테고리 번호는 한 번 부여하면 이름이나 화면 정렬이 바뀌어도 변경하거나 다른 카테고리에 재사용하지 않는다.
- 새 하위 카테고리는 같은 상위 번호 아래에서 사용하지 않은 다음 번호를 부여한다. 예: 가전의 다음 카테고리는 `1.42`.
- 3단계 카테고리가 생기면 상위 번호를 이어 `1.2.1` 형식으로 부여한다.
- 코드와 DB에서는 `slug_path`를 사용하고, 사람 간 작업 지시와 문서에서는 고유 번호와 이름을 함께 사용한다.
- 등록 제품 목록과 처리 상태는 판본을 확인해 갱신한다. 문서·판본·청크 수는 [개발 DB 집계](#개발-db-집계) 명령으로 갱신한다.
- 공용 판본에서 모델별 사양이나 사용법이 다르면 적용 모델명을 대조하고, 상세 화면에 보여 줄 대표 이름을 매니페스트에 모델당 하나씩 기록한다. [공용 판본의 모델 선택지](../data-ingestion.md#텍스트-적재)
- 새 PDF나 텍스트를 적재하면 해당 카테고리 아래에 제품명, 모델, 원본 형식, 페이지·청크 수와 임베딩 상태를 추가한다.
- `.local/manuals/manifest*.json`은 적재 명령이 참조하는 원본 경로·권리·해시를 담는다.
