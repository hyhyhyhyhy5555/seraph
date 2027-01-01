import assert from "node:assert/strict";
import { test } from "node:test";

const { catalogComparison, catalogDocumentVersions, catalogHardwareVersions, catalogLookupKeys, catalogModelKeys, catalogSoftwareVersions, documentVersionTopic, hasCompatibilityReferenceEvidence, hasGroundedModelIdentifiers, hasUnregisteredNumberedFamilyRequest, hasUnregisteredProcedureTarget, inferCatalogRagScope, scopedCompatibilityReference, softwareReleaseTopic, stripSearchTermParticle } = await import("../src/catalogRagScope.ts");

test("resolves a mixed-script model heading only when the whole alias is registered", () => {
  const alias = "arduino 자동 급수기";
  const question = "Arduino 자동 급수기: 컵을 가까이 대면 물이 나오나요?";
  assert.ok(catalogLookupKeys(question, []).includes(alias));
  assert.equal(inferCatalogRagScope(question, []), undefined);
  const scope = inferCatalogRagScope(question, [{ alias, product: "dispenser", revisionId: "v1", versions: [] }]);
  assert.deepEqual(scope?.revisionIds, ["v1"]);
  assert.equal(scope?.topic, "컵을 가까이 대면 물이 나오나요?");
  assert.ok(!catalogLookupKeys("Arduino 자동 급수기와 다른 제품을 비교해 주세요", []).includes(alias));
});

test("resolves a multiword Korean guide title only through a registered alias", () => {
  const alias = "김치냉장고 공통 사용요령";
  const question = alias + ": 김치 용기를 얼마나 채우나요?";
  assert.ok(catalogLookupKeys(question, []).includes(alias));
  assert.equal(inferCatalogRagScope(question, []), undefined);
  const scope = inferCatalogRagScope(question, [{ alias, product: "guide", revisionId: "v1", versions: [] }]);
  assert.deepEqual(scope?.revisionIds, ["v1"]);
  assert.equal(scope?.topic, "김치 용기를 얼마나 채우나요?");
});

test("recognizes an exact numbered model with a No. abbreviation without joining sentences", () => {
  const alias = "army range no. 5";
  const question = "Army Range No. 5: 조리면에 구멍이 몇 개 있나요?";
  assert.ok(catalogLookupKeys(question, []).includes(alias));
  assert.deepEqual(inferCatalogRagScope(question, [{ alias, product: alias, revisionId: "range", versions: [] }])?.revisionIds, ["range"]);
  assert.ok(!catalogLookupKeys("Army Range. 5 구멍인가요?", []).includes("army range. 5"));
});

const records = [
  { alias: "fx4vc", product: "lg fx4vc", revisionId: "fx4vc", versions: [] },
  { alias: "rh10wtw", product: "lg rh10wtw", revisionId: "dryer", versions: [] },
  { alias: "wio terminal", product: "wio terminal", revisionId: "wio", versions: [] },
  { alias: "uno r4 wifi", product: "uno r4 wifi", revisionId: "arduino", versions: [] },
  { alias: "abx00087", product: "uno r4 wifi", revisionId: "arduino", versions: [] },
  { alias: "r4 wifi", product: "some other model", revisionId: "short-alias", versions: [] },
  { alias: "raspberry pi 5", product: "raspberry pi 5", revisionId: "pi", versions: [] },
  { alias: "raspberry pi 500", product: "raspberry pi 500", revisionId: "pi500", versions: [] },
  { alias: "raspberry pi 500+", product: "raspberry pi 500+", revisionId: "pi500plus", versions: [] },
  { alias: "pi 500", product: "raspberry pi 500", revisionId: "pi500", versions: [] },
  { alias: "ipad 2", product: "ipad 2", revisionId: "ios61", versions: ["iOS 6.1 소프트웨어용"] },
  { alias: "ipad 2", product: "ipad 2", revisionId: "ios611", versions: ["iOS 6.1.1"] },
  { alias: "ipad 2", product: "ipad 2", revisionId: "ios610", versions: ["iOS 6.10"] },
  { alias: "ipad 2", product: "ipad 2", revisionId: "ios71", versions: [null, "iOS 7.1"] },
  { alias: "ipad 2 wi-fi + 3g", product: "ipad 2 wi-fi + 3g", revisionId: "ipad2-3g", versions: [] },
  { alias: "ipad 20", product: "ipad 20", revisionId: "ipad20", versions: ["iPadOS 14.0"] },
  { alias: "powerbook g4 (12-inch, 1.33ghz)", product: "powerbook g4 12", revisionId: "powerbook-12", versions: [] },
  { alias: "a2629", product: "ipad mini 5", revisionId: "mini5", versions: [] },
  { alias: "a2629", product: "ipad mini 6", revisionId: "mini6", versions: [] },
  { alias: "ww90t", product: "ww90t", revisionId: null, versions: [] }
];

const localizedRecords = [
  ...records,
  { alias: "리브렘 5", product: "librem 5", revisionId: "librem5", versions: [] },
  { alias: "리브렘 16", product: "librem 16", revisionId: "librem16", versions: [] },
  { alias: "갤럭시 s24", product: "galaxy s24", revisionId: "galaxy24", versions: [] },
  { alias: "갤럭시 s24 울트라", product: "galaxy s24 ultra", revisionId: "galaxy24ultra", versions: [] },
  { alias: "리브렘5", product: "librem 5", revisionId: "librem5", versions: [] }
];

const singleNameRecords = [
  ...localizedRecords,
  { alias: "lipsync", product: "lipsync", revisionId: "lipsync-v4", versions: [] },
  { alias: "립싱크", product: "lipsync", revisionId: "lipsync-v4", versions: [] },
  { alias: "lipsync v4", product: "lipsync", revisionId: "lipsync-v4", versions: [] },
  { alias: "makers making change lipsync", product: "lipsync", revisionId: "lipsync-v4", versions: [] },
  { alias: "mochi", product: "mochi", revisionId: "mochi", versions: [] }
];

test("distinguishes two dimensional measurements from two numbered product models", () => {
  assert.equal(catalogComparison("120mm와 140mm 팬 중에서 선택할 때 차이가 뭔가요?")?.multipleNumberedModels, false);
  assert.equal(catalogComparison("Raspberry Pi 5와 Raspberry Pi 500의 차이")?.multipleNumberedModels, true);
});

test("does not transfer an appliance procedure to another named product", () => {
  const models = [...records, { alias: "bucket washing machine", product: "bucket washer", revisionId: "bucket", versions: [] }];
  const question = "dooiy Bucket Washing Machine: LG Tromm FX4VC에도 이 수동 세탁기 사용 방법을 똑같이 적용해도 되나요?";
  assert.equal(inferCatalogRagScope(question, models)?.unmatchedModel, true);
  assert.deepEqual(inferCatalogRagScope("Bucket Washing Machine 사용 방법은?", models)?.revisionIds, ["bucket"]);
  assert.equal(inferCatalogRagScope("Bucket Washing Machine와 FX4VC 비교", models)?.comparisonRevisions?.length, 2);
});

test("an unknown model or a transfer to a household machine cannot inherit an unrelated procedure", () => {
  const unknown = "드롱기 EC685의 물통에 물을 보충하는 시점은?";
  assert.equal(inferCatalogRagScope(unknown, [])?.unmatchedModel, true);
  assert.equal(hasUnregisteredProcedureTarget("TM 10-412 차 추출기의 방법을 가정용 티 머신에 그대로 적용해도 되나요?", ["TM 10-412 차 추출기"]), true);
  assert.equal(hasUnregisteredProcedureTarget("이 청소 방법을 가정용 다리미에도 그대로 적용해도 되나요?", ["SXCO-56"]), true);
  assert.equal(hasUnregisteredProcedureTarget("이 청소 방법을 가정용 다리미에도 그대로 적용해도 되나요?", ["가정용 다리미"]), false);
});

test("an oven procedure cannot be transferred to a different oven named after the procedure", () => {
  const aliases = ["Army Range No. 5", "미 육군 5호 오븐"];
  for (const question of [
    "Army Range No. 5의 청소 방법을 가정용 전기 오븐에도 그대로 적용해도 되나요?",
    "이 사용법을 삼성 전기오븐에 적용해도 되나요?",
    "삼성 전기오븐의 문도 같은 방법으로 관리하나요?",
    "가정용 전기 오븐의 청소 방법도 같나요?",
    "청소 절차를 다른 오븐에도 적용할 수 있나요?"
  ]) assert.equal(hasUnregisteredProcedureTarget(question, aliases), true, question);
  for (const question of [
    "청소 방법을 미 육군 5호 오븐에도 그대로 적용하나요?",
    "미 육군 5호 오븐의 문도 같은 방법으로 관리하나요?",
    "이 방법을 같은 오븐에도 그대로 적용할까요?",
    "청소 방법을 오븐 내부에도 적용하나요?",
    "오븐은 어떻게 청소하나요?"
  ]) assert.equal(hasUnregisteredProcedureTarget(question, aliases), false, question);
});

test("scoped procedure targets distinguish other appliances from aliases, settings and conditions", () => {
  const aliases = ["Entropie Four Solaire", "Entropie 태양열 오븐", "Four Solaire V2"];
  for (const question of [
    "Entropie Four Solaire: 삼성 비스포크 전기 오븐에도 이 오븐의 반사판과 겨울 각도를 똑같이 적용해도 돼요?",
    "다른 회사 오븐에도 이 오븐의 가열 절차를 그대로 적용할까요?",
    "다른 회사 냉장고에도 이 농장 워크인 냉장고의 운전 방식을 그대로 적용하나요?",
    "LG 트롬 전기식 건조기에도 이 장치의 조작 방식을 그대로 적용해도 되나요?",
    "삼성 무풍 에어컨에도 이 장치의 사용법을 그대로 적용해도 되나요?",
    "Entropie Four Solaire: NU007 Solar Cooker의 여름 각도와 수동 추적 간격이 같나요?",
    "Entropie Four Solaire: 타사 모델에도 조작법을 그대로 적용하세요."
  ]) assert.equal(hasUnregisteredProcedureTarget(question, aliases), true, question);
  for (const question of [
    "Entropie Four Solaire: Four Solaire V2 모델에도 같은 방법을 적용하나요?",
    "Entropie Four Solaire: Entropie 태양열 오븐에도 이 오븐의 반사판을 똑같이 적용하나요?",
    "Entropie Four Solaire: 해당 모델에도 이 설정을 그대로 적용해도 돼요?",
    "Entropie Four Solaire: 추운 겨울에도 이 오븐의 각도를 그대로 적용하나요?",
    "Entropie Four Solaire: HDMI2.1의 커넥터 크기가 같나요?",
    "Entropie Four Solaire: 120mm의 반사판 각도가 같나요?",
    "Entropie Four Solaire: 반사판의 각도가 같나요?"
  ]) assert.equal(hasUnregisteredProcedureTarget(question, aliases), false, question);
  assert.equal(hasUnregisteredProcedureTarget("Arnov Sharma DIY Handheld Fan: 샤오미 상용 선풍기 모델에도 이 설명서 버튼 조작법을 그대로 적용하세요.", ["DIY Handheld Fan", "Arnov Sharma DIY Handheld Fan"]), true);
});

test("holds procedure transfers to another appliance when the source is only described as this procedure", () => {
  const aliases = ["NAVEDTRA 15008 식기세척기", "미 해군 업소용 식기세척기"];
  for (const question of [
    "NAVEDTRA 15008 식기세척기: LG 디오스 식기세척기에도 이 운전법을 그대로 적용할 수 있나요?",
    "가정용 식기 세척기에도 이 절차를 동일하게 적용해도 돼요?",
    "이 설명서의 사용법을 삼성 인덕션 레인지에도 그대로 적용해도 되나요?",
    "삼성 전기레인지에도 이 사용법을 그대로 적용하나요?"
  ]) assert.equal(hasUnregisteredProcedureTarget(question, aliases), true, question);
  for (const question of [
    "미 해군 업소용 식기세척기에도 이 운전법을 그대로 적용하나요?",
    "이 운전법을 미 해군 업소용 식기세척기에도 그대로 적용하나요?",
    "경수에도 이 세척 절차를 그대로 적용하나요?",
    "추운 겨울에도 이 방법을 그대로 적용하나요?"
  ]) assert.equal(hasUnregisteredProcedureTarget(question, aliases), false, question);
});

test("offers full catalog keys without consuming Korean particles or a model number prefix", () => {
  assert.ok(catalogModelKeys("Arduino UNO R4 WiFi의 Qwiic 커넥터").includes("uno r4 wifi"));
  assert.ok(catalogModelKeys("FX4VC에서 탈수 중 헹굼이 반복돼요").includes("fx4vc"));
  assert.ok(catalogModelKeys("Raspberry Pi 5로 어떤 주변기기를 연결하나요?").includes("raspberry pi 5"));
  assert.ok(catalogModelKeys("iPad 20은 어떤 앱을 설치하나요?").includes("ipad 20"));
  assert.ok(!catalogModelKeys("iPad 20은 어떤 앱을 설치하나요?").includes("ipad 2"));
  const voltageQuestion = "5 V 전원 공급 장치를 사용하세요";
  assert.ok(!catalogModelKeys(voltageQuestion).some((key) => /5|^v$/.test(key)));
  assert.equal(inferCatalogRagScope(voltageQuestion, records), undefined);
});

test("matches an exact standalone model in Latin script or Korean with particles", () => {
  for (const question of ["LipSync 포트는요?", "ＬＩＰＳＹＮＣ로 포트는요?", "립싱크의 포트는요?", "립싱크에서는 포트는요?"]) {
    assert.deepEqual(inferCatalogRagScope(question, singleNameRecords), { revisionIds: ["lipsync-v4"], topic: "포트는요?", modelAlias: question.startsWith("립싱크") ? "립싱크" : "lipsync" }, question);
  }
  assert.deepEqual(inferCatalogRagScope("립싱크는어떻게 켜나요?", singleNameRecords), {
    revisionIds: ["lipsync-v4"], topic: "어떻게 켜나요?", modelAlias: "립싱크"
  });
  assert.deepEqual(inferCatalogRagScope("Where is LipSync’s port?", singleNameRecords), {
    revisionIds: ["lipsync-v4"], topic: "Where is port?", modelAlias: "lipsync"
  });
  for (const question of ["MiniLipSync 포트는요?", "My LipSyncClassic connection", "5LipSync 연결", "미립싱크 포트는요?"]) {
    assert.equal(inferCatalogRagScope(question, singleNameRecords), undefined, question);
  }
});

test("selects an exact longer alias and holds if the requested model qualifier is unavailable", () => {
  const question = "LipSync V4에서는 포트를 어디에 꽂나요?";
  assert.deepEqual(inferCatalogRagScope(question, singleNameRecords), {
    revisionIds: ["lipsync-v4"], topic: "포트를 어디에 꽂나요?", modelAlias: "lipsync v4"
  });
  const newer = [...singleNameRecords, { alias: "lipsync classic", product: "lipsync classic", revisionId: "classic", versions: [] }];
  assert.deepEqual(inferCatalogRagScope("LipSync Classic 포트는요?", newer)?.revisionIds, ["classic"]);
  for (const unsupported of ["LipSync Classic 연결", "Makers Making Change LipSync Classic 포트", "립싱크 클래식에서 사용법",
    "LipSync V5 연결", "LipSync 5 연결", "LipSync-Pro 포트", "LipSync+ 포트", "LipSync.9 포트", "LipSync Gen 5 포트"]) {
    assert.deepEqual(inferCatalogRagScope(unsupported, singleNameRecords, [question])?.revisionIds, [], unsupported);
    assert.deepEqual(inferCatalogRagScope("포트는요?", singleNameRecords, [unsupported, question])?.revisionIds, [], unsupported);
  }
  for (const topic of ["5초 동안 누르면 되나요?", "5 V 어댑터로 연결해도 되나요?", "프로필 설정은 어디 있나요?",
    "Bluetooth 장치 이름은요?", "2개 버튼으로 설정", "3번 눌러요?", "100% 충전법"]) {
    assert.deepEqual(inferCatalogRagScope(`LipSync ${topic}`, singleNameRecords), { revisionIds: ["lipsync-v4"], topic, modelAlias: "lipsync" }, topic);
  }
  assert.deepEqual(inferCatalogRagScope("Raspberry Pi 5 2개의 USB 장치 연결", singleNameRecords)?.revisionIds, ["pi"]);
});

test("retains an unambiguous named context and checks complete product identity", () => {
  const history = ["LipSync의 포트는 어느 쪽에 있나요?"];
  const question = "연결 방법도 알려줘";
  assert.deepEqual(inferCatalogRagScope(question, singleNameRecords, history), {
    revisionIds: ["lipsync-v4"], topic: question, modelAlias: "lipsync", inheritedModel: true, previousQuestion: history[0]
  });
  assert.deepEqual(inferCatalogRagScope("Mochi는 어떻게 연결하나요?", singleNameRecords, history)?.revisionIds, ["mochi"]);
  for (const multiple of ["LipSync와 Wio Terminal의 포트", "LipSync와Wio Terminal의 포트", "LipSync랑Mochi 포트",
    "LipSync + Wio Terminal 포트"]) {
    assert.equal(inferCatalogRagScope(multiple, singleNameRecords, history), undefined, multiple);
    assert.equal(inferCatalogRagScope(question, singleNameRecords, [multiple, ...history]), undefined, multiple);
  }
  assert.equal(inferCatalogRagScope(history[0], [...singleNameRecords,
    { alias: "lipsync", product: "other", revisionId: "other", versions: [] }]), undefined);
  assert.deepEqual(inferCatalogRagScope(history[0], [...singleNameRecords,
    { alias: "lipsync", product: "lipsync", revisionId: null, versions: [] },
    { alias: "lipsync", product: "lipsync", revisionId: "lipsync-v1", versions: [] }])?.revisionIds, ["lipsync-v4", "lipsync-v1"]);
});

test("explicit comparisons keep only confirmed products and never inherit the comparison as one model", () => {
  const history = ["FX4VC 전원을 켜는 법"];
  const comparison = "LipSync vs Wio Terminal 포트 비교";
  assert.deepEqual(inferCatalogRagScope(comparison, singleNameRecords, history)?.comparisonRevisions, [["lipsync-v4"], ["wio"]]);
  assert.equal(inferCatalogRagScope("연결 방법은요?", singleNameRecords, [comparison, ...history]), undefined);
  assert.deepEqual(inferCatalogRagScope("LipSync USB Mouse와 Bluetooth 차이", singleNameRecords)?.revisionIds, ["lipsync-v4"]);
  assert.deepEqual(inferCatalogRagScope("LipSync USB Mouse vs Bluetooth 차이", singleNameRecords)?.revisionIds, ["lipsync-v4"]);
  assert.deepEqual(inferCatalogRagScope("LipSync vs LipSync V7 포트 비교", singleNameRecords)?.revisionIds, []);
  assert.deepEqual(inferCatalogRagScope("LipSync vs SIP Mouse 비교", singleNameRecords)?.revisionIds, []);
  assert.deepEqual(inferCatalogRagScope("LipSync vs Wio Terminal vs SIP Mouse 비교", singleNameRecords)?.revisionIds, []);
  assert.deepEqual(inferCatalogRagScope("LipSync와 SIP Mouse의 포트를 비교해 주세요", singleNameRecords)?.revisionIds, []);
  assert.deepEqual(inferCatalogRagScope("LipSync와 WW90T 연결 방법 비교", singleNameRecords)?.revisionIds, []);
});

const picoRecords = [
  { alias: "pico", product: "pico", revisionId: "pico1", versions: [] },
  { alias: "pico h", product: "pico", revisionId: "pico1", versions: [] },
  { alias: "pico w", product: "pico", revisionId: "pico1", versions: [] },
  { alias: "pico 2 w", product: "pico 2", revisionId: "pico2", versions: [] }
];

test("same-edition comparisons preserve two exact aliases, with no inherited single-model context", () => {
  const records = [...picoRecords, ...["pico 2", "pico 2 with headers", "pico 2 w with headers"].map((alias) => ({
    alias, product: "pico 2", revisionId: "pico2", versions: []
  }))];
  const question = "Pico 2 W와 Pico 2 W with headers의 SWD 커넥터 차이는?";
  assert.deepEqual(inferCatalogRagScope(question, records), {
    revisionIds: ["pico2"], topic: "SWD 커넥터 차이는?", sharedModelAliases: ["pico 2 w", "pico 2 w with headers"]
  });
  assert.equal(inferCatalogRagScope("그러면 SWD 위치는요?", records, [question, "Pico 2 질문"]), undefined);
  assert.deepEqual(inferCatalogRagScope("Pico 2와 Pico 3 W의 LED 차이", records)?.revisionIds, []);
  assert.deepEqual(inferCatalogRagScope("Pico 2와 Pico 2의 LED 차이", records)?.revisionIds, []);
  const split = records.map((record) => record.alias === "pico 2 w with headers" ? { ...record, revisionId: "pico-other-edition" } : record);
  assert.deepEqual(inferCatalogRagScope(question, split)?.comparisonRevisions, [["pico2"], ["pico-other-edition"]]);
  const unavailable = records.map((record) => record.alias === "pico 2 w with headers" ? { ...record, revisionId: null } : record);
  assert.deepEqual(inferCatalogRagScope(question, unavailable)?.revisionIds, []);
});

test("holds an unavailable model in a registered spelled-out numbered family", () => {
  const record = { alias: "diypresso two", product: "diypresso two", revisionId: "diypresso-two", versions: [] };
  const records = [record, ...singleNameRecords];
  for (const question of ["diyPresso Three 물통 용량?", "DIYPRESSO THREE의 물통 용량?", "diyPresso Two와 diyPresso Three 물통 용량 비교"]) {
    assert.ok(catalogLookupKeys(question, []).includes(record.alias));
    assert.deepEqual(inferCatalogRagScope(question, records)?.revisionIds, [], question);
    assert.equal(inferCatalogRagScope(question, records)?.unmatchedModel, true, question);
  }
  assert.deepEqual(inferCatalogRagScope("diyPresso Two 물통 용량?", records)?.revisionIds, [record.revisionId]);
  assert.equal(inferCatalogRagScope("diyPresso 물통 용량?", records), undefined);
  assert.equal(inferCatalogRagScope("diyPresso three times", records), undefined);
  assert.equal(inferCatalogRagScope("how many buttons do I press three times?", records), undefined);
  assert.deepEqual(inferCatalogRagScope("LipSync three times 연결", records)?.revisionIds, ["lipsync-v4"]);
  const newer = { ...record, alias: "diypresso three", product: "diypresso three", revisionId: "diypresso-three" };
  assert.deepEqual(inferCatalogRagScope("diyPresso Three 물통 용량?", [...records, newer])?.revisionIds, [newer.revisionId]);
});

test("retrieved numbered model families reject an unregistered identifier while allowing registered aliases and measurements", () => {
  const models = ["OpenSprinkler v2.x", "OpenSprinkler 2.1", "OpenSprinkler v2.3"];
  for (const question of ["OpenSprinkler 9.0의 구역 수는?", "OpenSprinkler v2.10 port count?", "OPENSPRINKLER 2.1과 OpenSprinkler 9.0 비교"]) {
    assert.equal(hasUnregisteredNumberedFamilyRequest(question, models), true, question);
  }
  for (const question of ["OpenSprinkler 2.1에서 구역 수는?", "OpenSprinkler v2.3의 구역 수", "OpenSprinkler 2.x 구역 수", "OpenSprinkler 12 V 어댑터를 연결하나요?", "OpenSprinkler 5개 구역 설정", "OpenSprinkler의 9.0 버전 펌웨어", "OtherProduct 9.0 사양"]) {
    assert.equal(hasUnregisteredNumberedFamilyRequest(question, models), false, question);
  }
});

test("compatibility references require an explicit primary, related identifier and usage context", () => {
  const aliases = ["emonTH3", "OpenEnergyMonitor emonTH3"];
  const reference = scopedCompatibilityReference("emonTH3에 emonTH2 디코더를 그대로 써도 돼?", "emonTH3", aliases);
  assert.equal(reference.primary, "3");
  assert.equal(reference.reference, "2");
  assert.match(reference.topic, /디코더/);
  assert.equal(hasCompatibilityReferenceEvidence(reference, "emonTH3용 디코더를 사용합니다. emonTH2와 달리 필드가 추가됩니다."), true);
  assert.equal(hasCompatibilityReferenceEvidence(reference, "emonTH3용 디코더를 사용합니다."), false);
  assert.equal(scopedCompatibilityReference("emonTH2 디코더를 그대로 써도 돼?", "emonTH3", aliases), undefined);
  assert.equal(scopedCompatibilityReference("emonTH3와 emonTH2의 디코더 차이 비교", "emonTH3", aliases), undefined);
  assert.equal(scopedCompatibilityReference("emonTH3 말고 emonTH2 디코더 설명해 줘", "emonTH3", aliases), undefined);
});

test("extracts explicit document editions independently of firmware, hardware and ordinary quantities", () => {
  assert.deepEqual([...catalogDocumentVersions("emonTH3 문서 v9.9에서 기본 보고 주기는?")], ["document 9.9"]);
  assert.deepEqual([...catalogDocumentVersions("문서 Git 83aaea1")], ["document git 83aaea1"]);
  assert.deepEqual([...catalogDocumentVersions("v1.2", true)], ["document 1.2"]);
  assert.deepEqual([...catalogDocumentVersions("V3.0 · 2024-03", true)], ["document 3.0"]);
  assert.deepEqual([...catalogDocumentVersions("V1.2 · 2022-02-09", true)], ["document 1.2"]);
  assert.deepEqual([...catalogDocumentVersions("v2.x · Firmware 2.1.4 · Hardware 2.3", true)], []);
  assert.deepEqual([...catalogDocumentVersions("emonTH3 firmware v1.2.3의 주기는?")], []);
  assert.deepEqual([...catalogDocumentVersions("emonTH3 문서 5개 질문")], []);
  assert.equal(documentVersionTopic("emonTH3 문서 v9.9 기본 보고 주기").trim().replace(/\s+/g, " "), "emonTH3 기본 보고 주기");
});

test("resolves separately requested answers for joined catalog models with multiple attributes", () => {
  const question = "Pico H와 Pico 2 W의 SRAM과 내장 플래시는 각각 얼마예요?";
  assert.deepEqual(inferCatalogRagScope(question, picoRecords)?.comparisonRevisions, [["pico1"], ["pico2"]]);
  assert.deepEqual(inferCatalogRagScope(`${question} 비교`, picoRecords)?.comparisonRevisions, [["pico1"], ["pico2"]]);
  assert.deepEqual(inferCatalogRagScope("Pico H와 Pico 2 W는 SRAM과 플래시가 각각 얼마인가요?", picoRecords)?.comparisonRevisions, [["pico1"], ["pico2"]]);
  assert.deepEqual(inferCatalogRagScope("Pico 2 W의 SRAM과 내장 플래시는 각각?", picoRecords)?.revisionIds, ["pico2"]);
  assert.equal(inferCatalogRagScope("전원은요?", picoRecords, [question, "Pico H의 헤더는요?"]), undefined);
  assert.deepEqual(inferCatalogRagScope("Pico H와 Pico 2 W와 Orange Pi 5의 플래시는 각각?", picoRecords)?.revisionIds, []);
});

test("holds an unknown numbered W variant using only a registered sibling as identity evidence", () => {
  for (const question of ["How much flash does Pico 3 W have?", "Pico 3 W에서 플래시는?", "Pico 3W에서 플래시는?", "Pico H와 Pico 3 W의 플래시는 각각?"]) {
    assert.ok(catalogLookupKeys(question, []).includes("pico w"), question);
    assert.equal(inferCatalogRagScope(question, picoRecords)?.unmatchedModel, true, question);
  }
  assert.deepEqual(inferCatalogRagScope("Pico에 3 W 어댑터를 연결해도 돼?", picoRecords)?.revisionIds, ["pico1"]);
  assert.deepEqual(inferCatalogRagScope("Pico에 3W 어댑터를 연결해도 돼?", picoRecords)?.revisionIds, ["pico1"]);
  assert.deepEqual(inferCatalogRagScope("립싱크 5 W 전원인가요?", singleNameRecords)?.revisionIds, ["lipsync-v4"]);
  assert.deepEqual(inferCatalogRagScope("Pico 2 W 가격", picoRecords)?.revisionIds, ["pico2"]);
  assert.deepEqual(inferCatalogRagScope("Pico 2W의 내장 플래시는?", picoRecords)?.revisionIds, ["pico2"]);
});

test("matches exactly registered numbered Korean and mixed-script aliases beside particles", () => {
  assert.ok(catalogModelKeys("리브렘 ５에서는 충전 표시등이 어떻게 바뀌나요?").includes("리브렘 5"));
  assert.ok(!catalogModelKeys("리브렘 50은 어떻게 충전하나요?").includes("리브렘 5"));
  assert.ok(!catalogModelKeys("리브렘 5+에서는 어떻게 충전하나요?").includes("리브렘 5"));
  assert.deepEqual(inferCatalogRagScope("리브렘5의 충전 상태는요?", localizedRecords), {
    revisionIds: ["librem5"], topic: "충전 상태는요?", modelAlias: "리브렘5"
  });
  assert.deepEqual(inferCatalogRagScope("갤럭시 S24에서 화면 설정을 열려면?", localizedRecords), {
    revisionIds: ["galaxy24"], topic: "화면 설정을 열려면?", modelAlias: "갤럭시 s24"
  });
  assert.deepEqual(inferCatalogRagScope("갤럭시 S24 울트라에서 화면 설정을 열려면?", localizedRecords), {
    revisionIds: ["galaxy24ultra"], topic: "화면 설정을 열려면?", modelAlias: "갤럭시 s24 울트라"
  });
  for (const question of ["리브렘 5초 동안 누르면 켜지나요?", "리브렘 5-플러스의 충전 상태는요?", "X리브렘 5 충전 상태는요?"]) {
    assert.equal(inferCatalogRagScope(question, localizedRecords), undefined, question);
  }
});

test("retains the Korean model for topical follow-ups and avoids guessing across a new model", () => {
  const history = ["리브렘 5에서는 충전 표시등이 어떻게 바뀌나요?"];
  const topic = "전원 버튼을 5초 동안 누르나요?";
  assert.deepEqual(inferCatalogRagScope(topic, localizedRecords, history), { revisionIds: ["librem5"], topic, modelAlias: "리브렘 5", inheritedModel: true, previousQuestion: history[0] });
  assert.deepEqual(inferCatalogRagScope("리브렘 16은 어느 포트로 충전하나요?", localizedRecords, history), {
    revisionIds: ["librem16"], topic: "어느 포트로 충전하나요?", modelAlias: "리브렘 16"
  });
  const comparison = "리브렘 5와 리브렘 16 비교";
  assert.deepEqual(inferCatalogRagScope(comparison, localizedRecords, history)?.comparisonRevisions, [["librem5"], ["librem16"]]);
  assert.equal(inferCatalogRagScope(topic, localizedRecords, [comparison, ...history]), undefined);
  for (const question of ["리브렘 99 충전 방법", "리브렘 5와 리브렘 16 충전 방법"]) {
    assert.equal(inferCatalogRagScope(question, localizedRecords, history), undefined, question);
    assert.equal(inferCatalogRagScope(topic, localizedRecords, [question, ...history]), undefined, question);
  }
  assert.equal(catalogComparison("전원 5 와 배터리 16 용량 차이")?.multipleNumberedModels, false);
});

test("blocks stale scope across ambiguously named catalogue models without digits", () => {
  const namedRecords = [...localizedRecords,
    { alias: "hq camera", product: "hq camera", revisionId: "hq-camera", versions: [] },
    { alias: "ai camera", product: "ai camera", revisionId: "ai-camera", versions: [] }
  ];
  const question = "How do I use HQ Camera and AI Camera?";
  const history = ["RH10WTW 전원을 켜는 법"];
  assert.equal(inferCatalogRagScope(question, namedRecords, history), undefined);
  assert.equal(inferCatalogRagScope("처음에는 어떻게 켜나요?", namedRecords, [question, ...history]), undefined);
});

test("checks generated model numbers against the cited model and a corroborated Korean spelling", () => {
  const cited = [{ modelName: "Librem 16", content: "Librem 16의 M.2 슬롯은 2280 규격입니다." }];
  const question = "리브렘 16의 M.2 슬롯 길이는요?";
  assert.equal(hasGroundedModelIdentifiers("리브렘 １: M.2 2280 규격입니다.", question, cited), false);
  assert.equal(hasGroundedModelIdentifiers("Librem 15 uses M.2 2280.", question, cited), false);
  assert.equal(hasGroundedModelIdentifiers("리브렘 16은 M.2 2280 규격입니다.", question, cited), true);
  assert.equal(hasGroundedModelIdentifiers("M.2 슬롯 2개와 2280 규격이 있습니다.", question, cited), true);
  assert.equal(hasGroundedModelIdentifiers("Other Model 1은 M.2 2280 규격입니다.", question, cited), true);
  assert.equal(hasGroundedModelIdentifiers("리브렘 1: 2280", "길이 규격은 어떻게 되나요?", cited, "리브렘 16"), false);
  assert.equal(hasGroundedModelIdentifiers("Librem 160: 2280", question, cited, "Librem 160"), true);
  assert.equal(hasGroundedModelIdentifiers("리브렘 1: 2280", "이전 질문은 16개였나요?", cited), true);
});

test("retains explicitly cited secondary models and distinguishes literal model suffixes", () => {
  const cited = [{ modelName: "Librem 16", content: "Librem 16 and Librem 5 support the feature." }];
  assert.equal(hasGroundedModelIdentifiers("Librem 5 also supports it.", "How do I use Librem 16?", cited), true);
  assert.equal(hasGroundedModelIdentifiers("리브렘 5도 지원합니다.", "리브렘 16의 사용법은요?", cited), true);
  assert.equal(hasGroundedModelIdentifiers("리브렘 5도 지원합니다.", "사용법은요?", cited, "리브렘 16"), true);
  assert.equal(hasGroundedModelIdentifiers("Librem 6 supports it.", "How do I use Librem 16?", cited), false);
  assert.equal(hasGroundedModelIdentifiers("Librem 6 supports it.", "Compare Librem 16 and Librem 6", cited), true);

  const plus = [{ modelName: "Raspberry Pi 500+", content: "Keyboard backlight." }];
  assert.equal(hasGroundedModelIdentifiers("Raspberry Pi 500 includes this key.", "Where is the key?", plus), false);
  assert.equal(hasGroundedModelIdentifiers("Raspberry Pi 500+ includes this key.", "Where is the key?", plus), true);
});

test("looks up the longest model phrase and removes only the matched mention", () => {
  assert.deepEqual(inferCatalogRagScope("Arduino UNO R4 WiFi의 Qwiic 전원은 몇 V인가요?", records), {
    revisionIds: ["arduino"],
    topic: "Arduino Qwiic 전원은 몇 V인가요?", modelAlias: "uno r4 wifi"
  });
});

test("groups two aliases for the same model and removes an alias-only question", () => {
  assert.deepEqual(inferCatalogRagScope("UNO R4 WiFi (ABX00087)의 Qwiic 전압", records).revisionIds, ["arduino"]);
  assert.deepEqual(inferCatalogRagScope("ABX00087", records), { revisionIds: ["arduino"], topic: "", modelAlias: "abx00087" });
});

test("recognizes registered multi-word product names without digits", () => {
  assert.deepEqual(inferCatalogRagScope("Seeed Wio Terminal에서 부트로더 모드로 들어가려면?", records), {
    revisionIds: ["wio"],
    topic: "Seeed 부트로더 모드로 들어가려면?", modelAlias: "wio terminal"
  });
  assert.deepEqual(inferCatalogRagScope("bootloader mode 확인", records, ["Wio Terminal을 연결하는 법"])?.revisionIds, ["wio"]);
});

test("retains all catalog revisions for a model without an explicit operating-system version", () => {
  assert.deepEqual(inferCatalogRagScope("iPad 2 Spotlight 검색을 열려면 어떻게 하나요?", records), {
    revisionIds: ["ios61", "ios611", "ios610", "ios71"],
    topic: "Spotlight 검색을 열려면 어떻게 하나요?", modelAlias: "ipad 2"
  });
});

test("preserves punctuation in known hardware variants and retains their longest match", () => {
  assert.deepEqual(inferCatalogRagScope("iPad 2 Wi-Fi + 3G의 네트워크 설정", records), {
    revisionIds: ["ipad2-3g"],
    topic: "네트워크 설정", modelAlias: "ipad 2 wi-fi + 3g"
  });
  assert.deepEqual(inferCatalogRagScope("PowerBook G4 (12-inch, 1.33GHz)의 전원 연결", records), {
    revisionIds: ["powerbook-12"],
    topic: "전원 연결", modelAlias: "powerbook g4 (12-inch, 1.33ghz)"
  });
});

test("distinguishes a literal plus suffix from the base model in questions and follow-ups", () => {
  for (const label of ["Raspberry Pi 500+", "Raspberry Pi 500＋", "Ｒａｓｐｂｅｒｒｙ　Ｐｉ　５００＋"]) {
    const question = `${label}에서 키보드 조명을 어떻게 바꾸나요?`;
    const keys = catalogModelKeys(question);
    assert.ok(keys.includes("raspberry pi 500+"));
    assert.ok(!keys.includes("raspberry pi 500"));
    assert.deepEqual(inferCatalogRagScope(question, records), {
      revisionIds: ["pi500plus"],
      topic: "키보드 조명을 어떻게 바꾸나요?", modelAlias: "raspberry pi 500+"
    });
    assert.deepEqual(inferCatalogRagScope("키캡도 바꿀 수 있나요?", records, [question]), {
      revisionIds: ["pi500plus"],
      topic: "키캡도 바꿀 수 있나요?",
      modelAlias: "raspberry pi 500+", inheritedModel: true, previousQuestion: question
    });
  }
  assert.deepEqual(inferCatalogRagScope("Raspberry Pi 500의 전원 키는 어디에 있나요?", records), {
    revisionIds: ["pi500"],
    topic: "전원 키는 어디에 있나요?", modelAlias: "raspberry pi 500"
  });
  assert.deepEqual(inferCatalogRagScope("Pi 500의 전원 키는 어디에 있나요?", records)?.revisionIds, ["pi500"]);

  const comparison = "Raspberry Pi 500과 Raspberry Pi 500+ 비교";
  assert.deepEqual(inferCatalogRagScope(comparison, records)?.comparisonRevisions, [["pi500"], ["pi500plus"]]);
  assert.equal(catalogComparison(comparison)?.multipleNumberedModels, true);
  assert.ok(catalogComparison(comparison)?.models.has("raspberry pi 500+"));
});

test("matches a typographic hyphen in a model code without choosing its base variant", () => {
  const lemurRecords = [
    { alias: "lemp14", product: "lemp14", revisionId: "14-inch", versions: [] },
    { alias: "lemp14-b", product: "lemp14-b", revisionId: "16-inch", versions: [] }
  ];
  for (const label of ["lemp14-b", "lemp14‐b", "ｌｅｍｐ１４‑ｂ"]) {
    const question = `${label}에서 키보드 조명을 어떻게 바꾸나요?`;
    assert.ok(catalogModelKeys(question).includes("lemp14-b"));
    assert.ok(!catalogModelKeys(question).includes("lemp14"));
    assert.deepEqual(inferCatalogRagScope(question, lemurRecords)?.revisionIds, ["16-inch"]);
  }
});

test("uses the exact OS version even with a Korean particle and removes it from the topic", () => {
  assert.deepEqual(inferCatalogRagScope("iPad 2 iOS 6.1에서 Spotlight 검색을 열려면?", records), {
    revisionIds: ["ios61"],
    topic: "Spotlight 검색을 열려면?", modelAlias: "ipad 2"
  });
  assert.deepEqual(inferCatalogRagScope("iPad 2 iOS 6.1.1의 Spotlight는?", records).revisionIds, ["ios611"]);
  assert.deepEqual(inferCatalogRagScope("iPad 2 iOS 6.10에서는 어떻게 해요?", records).revisionIds, ["ios610"]);
  assert.deepEqual(inferCatalogRagScope("iPad 20 iPadOS 14.0 알림 설정", records).revisionIds, ["ipad20"]);
});

test("keeps operating-system labels distinct and rejects an unavailable version", () => {
  assert.deepEqual(inferCatalogRagScope("iPad 2 iPadOS 6.1 Spotlight 검색", records).revisionIds, []);
  assert.deepEqual(inferCatalogRagScope("iPad 2 iOS 6.12 Spotlight 검색", records).revisionIds, []);
  assert.deepEqual(inferCatalogRagScope("iPad 2 iPhone OS 6.1 Spotlight 검색", records).revisionIds, []);
  assert.deepEqual(inferCatalogRagScope("WW90T 세탁 코스를 알려줘", records).revisionIds, []);
});

test("does not pick one version when the question names multiple versions of the same model", () => {
  const scope = inferCatalogRagScope("iPad 2 iOS 6.1에서 iOS 7.1로 업데이트하려면?", records);
  assert.deepEqual(scope?.revisionIds, ["ios61", "ios611", "ios610", "ios71"]);
  assert.equal(scope?.topic, "iOS 6.1에서 iOS 7.1로 업데이트하려면?");
});

test("finds both exact OS editions when a comparison asks for each one", () => {
  const scope = inferCatalogRagScope("iPad 2의 iOS 6.1과 iOS 7.1에서는 Spotlight 검색을 각각 어떻게 열어요?", records);
  assert.deepEqual(scope?.revisionIds, ["ios61", "ios71"]);
  assert.deepEqual(scope?.comparisonRevisions, [["ios61"], ["ios71"]]);
  assert.equal(scope?.topic, "Spotlight 검색을 각각 어떻게 열어요?");
  assert.deepEqual(inferCatalogRagScope("iPad 2 iOS 6.1과 iOS 7.2 Spotlight 비교", records)?.revisionIds, []);
});

test("leaves generic questions and ambiguous models unscoped, and holds explicit comparisons with unknown sides", () => {
  for (const question of [
    "전원을 어떻게 연결하나요?",
    "Orange Pi 5 설정 방법",
    "FX4VC와 Raspberry Pi 5 전원 사용법",
    "A2629 저장 용량 알려줘"
  ]) {
    assert.equal(inferCatalogRagScope(question, records), undefined, question);
  }
  assert.deepEqual(inferCatalogRagScope("Raspberry Pi 5와 Orange Pi 5 비교", records)?.revisionIds, []);
  assert.deepEqual(inferCatalogRagScope("Raspberry Pi 5 vs. Orange Pi 5", records)?.revisionIds, []);
  assert.deepEqual(catalogModelKeys("Raspberry Pi 5 versus Orange Pi 5"), []);
});

test("skips inference for long questions rather than selecting from a truncated prefix", () => {
  const question = "FX4VC " + "문장 ".repeat(500) + "Raspberry Pi 5";
  assert.deepEqual(catalogModelKeys(question), []);
  assert.equal(inferCatalogRagScope(question, records), undefined);
});

const ios61Question = "iPad 2 iOS 6.1에서 Spotlight를 어떻게 열어?";
const followUp = "Spotlight에서 앱은 어떻게 검색해?";

test("extracts software editions without treating model numbers or PCB versions as OS versions", () => {
  assert.deepEqual([...catalogSoftwareVersions("iPad 2, iOS 버전 6.1, iPadOS 17.2, ＰＣＢ ９, ｉＯＳ ７.１, iOS 6.1.1")], [
    "ios 6.1", "ipados 17.2", "ios 7.1", "ios 6.1.1"
  ]);
  assert.deepEqual([...catalogSoftwareVersions("iPad 2와 PCB 9.0, OS 6.1, 7.1 V")], []);
});

test("requires an explicit software marker and full release in questions, or a stored software release", () => {
  assert.deepEqual([...catalogSoftwareVersions("서버 v3.0.0-beta1, firmware version: 1.2.3-rc.1, 소프트웨어 버전 4.5.6")], [
    "release 3.0.0-beta1", "release 1.2.3-rc.1", "release 4.5.6"
  ]);
  for (const question of ["서버 v3 업데이트", "firmware 1.2", "서버 v3.0.0.1", "HW v7.0.0-beta5", "PCB v7.0.0", "Model v3.0.0", "3.0.0 V", "v3.0.0-beta1"]) {
    assert.deepEqual([...catalogSoftwareVersions(question)], [], question);
  }
  assert.deepEqual([...catalogSoftwareVersions("v3.0.0-beta1", true)], ["release 3.0.0-beta1"]);
  assert.deepEqual([...catalogSoftwareVersions("PCB v3.0.0", true)], []);
});

test("removes only labeled release numbers while preserving software markers and other topic numbers", () => {
  const topic = "서버 v3.0.0-beta1 업데이트 전에 16 GB SD 카드를 백업해?";
  assert.deepEqual(softwareReleaseTopic(topic), {
    withLabel: "서버  업데이트 전에 16 GB SD 카드를 백업해?",
    withoutMention: "  업데이트 전에 16 GB SD 카드를 백업해?"
  });
  assert.equal(softwareReleaseTopic("PCB v7.0.0과 iOS 7.1 업데이트").withLabel, "PCB v7.0.0과 iOS 7.1 업데이트");
});

const airGradientRecords = [
  { alias: "airgradient one", product: "airgradient:airgradient one i-9psl-de", revisionId: "one-v9", versions: ["PCB 9 / PCB 9+"] },
  { alias: "airgradient one i-9psl-de", product: "airgradient:airgradient one i-9psl-de", revisionId: "one-v9", versions: ["PCB 9 / PCB 9+"] },
  { alias: "i-9psl-de", product: "airgradient:airgradient one i-9psl-de", revisionId: "one-v9", versions: ["PCB 9 / PCB 9+"] },
  { alias: "airgradient one", product: "airgradient:airgradient one i-9psl-de", revisionId: "one-unlabeled", versions: [null] }
];

test("uses exact PCB edition labels and keeps their plus suffix and decimal precision", () => {
  assert.deepEqual([...catalogHardwareVersions("ＰＣＢ ９＋, PCB v9.0, PCB 7개, AirGradient I-8PSL-DE, iOS 6.1")], ["pcb 9+", "pcb 9.0"]);
  const topic = "센서 장착 위치를 알려줘";
  for (const label of ["PCB 9", "PCB 9+", "ＰＣＢ　９＋", "PCB v9+", "PCB 버전 9+"]) {
    assert.deepEqual(inferCatalogRagScope(`AirGradient ONE ${label}에서 ${topic}`, airGradientRecords), {
      revisionIds: ["one-v9"], topic, modelAlias: "airgradient one"
    });
  }
  assert.deepEqual(inferCatalogRagScope(`AirGradient ONE I-9PSL-DE PCB 9+의 ${topic}`, airGradientRecords)?.revisionIds, ["one-v9"]);
  for (const label of ["PCB 7", "PCB 7.0", "PCB 8", "PCB 9.0", "PCB 90+", "PCB 10"]) {
    assert.deepEqual(inferCatalogRagScope(`AirGradient ONE ${label}에서 ${topic}`, airGradientRecords)?.revisionIds, [], label);
  }
  const plusOnly = [{ ...airGradientRecords[0], versions: ["PCB 9+"] }];
  assert.deepEqual(inferCatalogRagScope(`AirGradient ONE PCB 9에서 ${topic}`, plusOnly)?.revisionIds, []);
  assert.deepEqual(inferCatalogRagScope("AirGradient ONE PCB 7개의 센서", airGradientRecords)?.revisionIds, ["one-v9", "one-unlabeled"]);
});

test("holds an adjacent unknown model code after a catalog family in questions and history", () => {
  const initial = "AirGradient ONE PCB 9+ 센서 장착 위치";
  const unknown = "AirGradient ONE I-8PSL-DE의 센서 장착 위치";
  assert.deepEqual(inferCatalogRagScope(unknown, airGradientRecords)?.revisionIds, []);
  assert.deepEqual(inferCatalogRagScope("연결 방법도 알려줘", airGradientRecords, [unknown, initial])?.revisionIds, []);
  assert.deepEqual(inferCatalogRagScope("AirGradient ONE I-9PSL-DE의 센서 장착 위치", airGradientRecords)?.revisionIds, ["one-v9"]);
  assert.deepEqual(inferCatalogRagScope("AirGradient ONE USB-3 데이터 전송", airGradientRecords)?.revisionIds, ["one-v9", "one-unlabeled"]);
});

test("keeps a confirmed PCB edition in history and refuses a requested missing edition", () => {
  const initial = "AirGradient ONE PCB 9+에서 센서 장착 위치";
  assert.deepEqual(inferCatalogRagScope("센서 위치는 어떻게 되나요?", airGradientRecords, [initial])?.revisionIds, ["one-v9"]);
  const change = "PCB 8에서는 센서 위치가 어디인가요?";
  assert.deepEqual(inferCatalogRagScope(change, airGradientRecords, [initial])?.revisionIds, []);
  assert.deepEqual(inferCatalogRagScope("두 센서는요?", airGradientRecords, [change, initial])?.revisionIds, []);
});

test("represents only requested PCB editions and requires evidence from every edition", () => {
  const withPcb8 = [...airGradientRecords, { ...airGradientRecords[0], revisionId: "one-v8", versions: ["PCB 8"] }];
  for (const question of [
    "AirGradient ONE PCB 8과 PCB 9+의 센서 위치",
    "AirGradient ONE PCB 8과 PCB 9+의 센서 위치 비교",
    "AirGradient ONE PCB 8 vs PCB 9+ 센서 위치"
  ]) {
    const scope = inferCatalogRagScope(question, withPcb8);
    assert.deepEqual(scope?.revisionIds, ["one-v8", "one-v9"], question);
    assert.deepEqual(scope?.comparisonRevisions, [["one-v8"], ["one-v9"]], question);
    assert.deepEqual(inferCatalogRagScope(question, airGradientRecords)?.revisionIds, [], question);
    assert.equal(inferCatalogRagScope("센서 장착 방법도 알려줘", withPcb8, [question]), undefined, question);
  }
});

test("keeps the last named product and revision across topical follow-up questions", () => {
  assert.deepEqual(inferCatalogRagScope(followUp, records, ["앱도 찾을 수 있어?", ios61Question]), {
    revisionIds: ["ios61"],
    topic: followUp,
    modelAlias: "ipad 2", inheritedModel: true, previousQuestion: "앱도 찾을 수 있어?"
  });
  assert.equal(inferCatalogRagScope(followUp, records), undefined);
});

test("a version-only follow-up changes the revision of the same product", () => {
  const changeVersion = "iOS 7.1에서는 Spotlight를 어떻게 열어?";
  assert.deepEqual(inferCatalogRagScope(changeVersion, records, [ios61Question]), {
    revisionIds: ["ios71"],
    topic: "Spotlight를 어떻게 열어?", modelAlias: "ipad 2", inheritedModel: true
  });
  const changed = inferCatalogRagScope(followUp, records, [changeVersion, ios61Question]);
  assert.deepEqual(changed.revisionIds, ["ios71"]);
  assert.equal(changed.previousQuestion, undefined);
  assert.deepEqual(inferCatalogRagScope("iOS 99에서는 Spotlight를 어떻게 열어?", records, [ios61Question]).revisionIds, []);
});

test("a newly named product takes priority and becomes the next question's scope", () => {
  const changeProduct = "Raspberry Pi 5 전원은 어떻게 연결해?";
  assert.deepEqual(inferCatalogRagScope(changeProduct, records, [ios61Question]).revisionIds, ["pi"]);
  assert.deepEqual(inferCatalogRagScope("전원은 어디에 꽂아?", records, [changeProduct, ios61Question]).revisionIds, ["pi"]);
});

test("does not inherit across a comparison or a possibly different model", () => {
  const comparison = "FX4VC와 Raspberry Pi 5 비교";
  assert.deepEqual(inferCatalogRagScope(comparison, records, [ios61Question])?.comparisonRevisions, [["fx4vc"], ["pi"]]);
  assert.equal(inferCatalogRagScope(followUp, records, [comparison, ios61Question]), undefined);
  for (const change of ["다른 제품에서 검색은 어떻게 해?", "Orange Pi 5 설정", "A2629 설정",
    "iOS 6.1과 iOS 7.1의 Spotlight 여는 순서를 각각 알려줘"]) {
    assert.equal(inferCatalogRagScope(change, records, [ios61Question]), undefined, change);
    assert.equal(inferCatalogRagScope(followUp, records, [change, ios61Question]), undefined, change);
  }
});

test("treats a short code in an error question as a topic within the same product", () => {
  for (const question of ["dE1 오류가 뜨면 어떻게 해요?", "오류 코드 dE1은 무엇인가요?"]) {
    assert.deepEqual(inferCatalogRagScope(question, records, ["RH10WTW 전원을 켜는 법"])?.revisionIds, ["dryer"]);
  }
});

test("does not inherit when the question names a manufacturer or device category", () => {
  const history = ["RH10WTW 전원을 켜는 법"];
  const labels = ["삼성", "세탁기", "LG", "A+B"];
  for (const question of ["삼성 세탁기는 어떻게 켜요?", "세탁기에서는 어떻게 해요?", "삼성에서 검색해 줘", "A+B 전원 켜기"]) {
    assert.equal(inferCatalogRagScope(question, records, history, labels), undefined, question);
  }
  assert.deepEqual(inferCatalogRagScope("ABLG 전원 켜기", records, history, labels)?.revisionIds, ["dryer"]);
});

test("a component of the named device stays scoped, but another appliance cannot inherit it", () => {
  const models = [{ alias: "army range no. 5", product: "range", categoryName: "스탠딩오븐", revisionId: "v1", versions: [] }];
  const history = ["Army Range No. 5: 조리면에 구멍이 몇 개 있나요?"];
  const labels = ["오븐", "냉장고", "LG"];
  const door = "오븐 문에 무거운 물건을 올려도 되나요?";
  assert.deepEqual(inferCatalogRagScope(door, models, history, labels)?.revisionIds, ["v1"]);
  assert.deepEqual(inferCatalogRagScope("화실 내벽은 언제 점검하나요?", models, [door, ...history], labels)?.revisionIds, ["v1"]);
  for (const prefix of ["그럼 ", "그러면 ", "그렇다면, "]) {
    const question = prefix + door;
    const scope = inferCatalogRagScope(question, models, history, labels);
    assert.deepEqual(scope?.revisionIds, ["v1"], question);
    assert.equal(scope.topic, door);
    assert.deepEqual(inferCatalogRagScope("화실 내벽은요?", models, [question, ...history], labels)?.revisionIds, ["v1"]);
  }
  for (const question of ["냉장고 문도 그렇게 관리하나요?", "LG 오븐 문은요?", "가정용 오븐 문은요?", "다른 오븐 문은요?",
    "그럼 LG 오븐 문은요?", "그럼 냉장고 문은요?", "그럼 다른 오븐 문은요?", "그럼에도 오븐 문은요?"]) {
    assert.equal(inferCatalogRagScope(question, models, history, labels)?.unmatchedModel, true, question);
    assert.equal(inferCatalogRagScope("내벽은요?", models, [question, ...history], labels)?.modelAlias, undefined);
  }
  assert.equal(inferCatalogRagScope("오븐은 어떻게 청소하나요?", models, history, labels), undefined);
});

test("searches alphanumeric identifiers without a trailing Korean particle", () => {
  assert.deepEqual(["Spotlight에서", "USB를", "dE1은", "Spotlight검색", "Spotlight", "설정"].map(stripSearchTermParticle),
    ["Spotlight", "USB", "dE1", "Spotlight검색", "Spotlight", "설정"]);
});

test("strips topic and object particles when the syllables agree, including short objects", () => {
  assert.deepEqual(["스피커는", "스피커를", "전원선은", "전원선을", "밝기를", "전원을"].map(stripSearchTermParticle),
    ["스피커", "스피커", "전원선", "전원선", "밝기", "전원"]);
  assert.deepEqual(["우리마을", "전원선는", "단자는", "작동하는", "스피커에서"].map(stripSearchTermParticle),
    ["우리마을", "전원선는", "단자는", "작동하는", "스피커에서"]);
});

test("holds an unregistered single-letter model suffix in model position", () => {
  const models = [...picoRecords, { alias: "pico 2", product: "pico 2", revisionId: "pico2", versions: [] }];
  for (const question of ["Pico 2 Z의 GPIO는?", "pico 2 z에서는 GPIO는?", "Pico 2 Z’s GPIO", "Pico 2 Z?", "Pico 2 Z GPIO?"]) {
    assert.ok(catalogLookupKeys(question, []).includes("pico 2"), question);
    assert.equal(inferCatalogRagScope(question, models)?.unmatchedModel, true, question);
  }
  for (const question of ["Pico 2 GPIO?", "Pico 2 HAT", "Pico 2 5 V 전원", "Pico 2의 GPIO", "Pico 2 Z축", "Pico 2 Z axis", "Pico 2 X axis", "Pico 2 W LED"]) {
    assert.deepEqual(inferCatalogRagScope(question, models)?.revisionIds, ["pico2"], question);
  }
});

test("distinguishes labeled software commits from document commits and unlabeled numeric quantities", () => {
  const question = "이 Beads 설명서가 문서 Git 14d04a7이면 펌웨어도 14d04a7인 거죠?";
  assert.deepEqual([...catalogDocumentVersions(question)], ["document git 14d04a7"]);
  assert.deepEqual([...catalogSoftwareVersions(question)], ["release git 14d04a7"]);
  for (const text of ["firmware Git 14D04A7", "서버는 commit 14d04a7", "소프트웨어 버전 14d04a7"]) {
    assert.deepEqual([...catalogSoftwareVersions(text)], ["release git 14d04a7"], text);
  }
  assert.deepEqual([...catalogSoftwareVersions("server git 1234567")], ["release git 1234567"]);
  for (const text of ["문서 Git 14d04a7", "git 14d04a7", "14d04a7", "PCB 14d04a7", "firmware 1234567 V", "firmware 14d04a", "firmware 14d04a7.1", "firmware 14d04a7x"]) {
    assert.deepEqual([...catalogSoftwareVersions(text)], [], text);
  }
  for (const text of ["14d04a7", "Git 14d04a7", "commit 14d04a7"]) {
    assert.deepEqual([...catalogSoftwareVersions(text, true)], ["release git 14d04a7"], text);
  }
  assert.deepEqual([...catalogSoftwareVersions("Git 14d04a7")], []);
  assert.match(softwareReleaseTopic(question).withLabel, /문서 Git 14d04a7이면 펌웨어도 /);
  assert.doesNotMatch(softwareReleaseTopic(question).withLabel, /펌웨어도 14d04a7/);
});
