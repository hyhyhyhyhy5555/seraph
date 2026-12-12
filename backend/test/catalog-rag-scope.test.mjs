import assert from "node:assert/strict";
import { test } from "node:test";

const { catalogModelKeys, inferCatalogRagScope } = await import("../src/catalogRagScope.ts");

const records = [
  { alias: "fx4vc", product: "lg fx4vc", revisionId: "fx4vc", versions: [] },
  { alias: "uno r4 wifi", product: "uno r4 wifi", revisionId: "arduino", versions: [] },
  { alias: "abx00087", product: "uno r4 wifi", revisionId: "arduino", versions: [] },
  { alias: "r4 wifi", product: "some other model", revisionId: "short-alias", versions: [] },
  { alias: "raspberry pi 5", product: "raspberry pi 5", revisionId: "pi", versions: [] },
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

test("offers full catalog keys without consuming Korean particles or a model number prefix", () => {
  assert.ok(catalogModelKeys("Arduino UNO R4 WiFi의 Qwiic 커넥터").includes("uno r4 wifi"));
  assert.ok(catalogModelKeys("FX4VC에서 탈수 중 헹굼이 반복돼요").includes("fx4vc"));
  assert.ok(catalogModelKeys("Raspberry Pi 5로 어떤 주변기기를 연결하나요?").includes("raspberry pi 5"));
  assert.ok(catalogModelKeys("iPad 20은 어떤 앱을 설치하나요?").includes("ipad 20"));
  assert.ok(!catalogModelKeys("iPad 20은 어떤 앱을 설치하나요?").includes("ipad 2"));
  assert.deepEqual(catalogModelKeys("5 V 전원 공급 장치를 사용하세요"), []);
});

test("looks up the longest model phrase and removes only the matched mention", () => {
  assert.deepEqual(inferCatalogRagScope("Arduino UNO R4 WiFi의 Qwiic 전원은 몇 V인가요?", records), {
    revisionIds: ["arduino"],
    topic: "Arduino Qwiic 전원은 몇 V인가요?"
  });
});

test("groups two aliases for the same model and removes an alias-only question", () => {
  assert.deepEqual(inferCatalogRagScope("UNO R4 WiFi (ABX00087)의 Qwiic 전압", records).revisionIds, ["arduino"]);
  assert.deepEqual(inferCatalogRagScope("ABX00087", records), { revisionIds: ["arduino"], topic: "" });
});

test("retains all catalog revisions for a model without an explicit operating-system version", () => {
  assert.deepEqual(inferCatalogRagScope("iPad 2 Spotlight 검색을 열려면 어떻게 하나요?", records), {
    revisionIds: ["ios61", "ios611", "ios610", "ios71"],
    topic: "Spotlight 검색을 열려면 어떻게 하나요?"
  });
});

test("preserves punctuation in known hardware variants and retains their longest match", () => {
  assert.deepEqual(inferCatalogRagScope("iPad 2 Wi-Fi + 3G의 네트워크 설정", records), {
    revisionIds: ["ipad2-3g"],
    topic: "네트워크 설정"
  });
  assert.deepEqual(inferCatalogRagScope("PowerBook G4 (12-inch, 1.33GHz)의 전원 연결", records), {
    revisionIds: ["powerbook-12"],
    topic: "전원 연결"
  });
});

test("uses the exact OS version even with a Korean particle and removes it from the topic", () => {
  assert.deepEqual(inferCatalogRagScope("iPad 2 iOS 6.1에서 Spotlight 검색을 열려면?", records), {
    revisionIds: ["ios61"],
    topic: "Spotlight 검색을 열려면?"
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

test("leaves generic questions, comparisons, and multiple or ambiguous models unscoped", () => {
  for (const question of [
    "전원을 어떻게 연결하나요?",
    "Orange Pi 5 설정 방법",
    "Raspberry Pi 5와 Orange Pi 5 비교",
    "Raspberry Pi 5 vs. Orange Pi 5",
    "FX4VC와 Raspberry Pi 5 전원 사용법",
    "A2629 저장 용량 알려줘"
  ]) {
    assert.equal(inferCatalogRagScope(question, records), undefined, question);
  }
  assert.deepEqual(catalogModelKeys("Raspberry Pi 5 versus Orange Pi 5"), []);
});

test("skips inference for long questions rather than selecting from a truncated prefix", () => {
  const question = "FX4VC " + "문장 ".repeat(500) + "Raspberry Pi 5";
  assert.deepEqual(catalogModelKeys(question), []);
  assert.equal(inferCatalogRagScope(question, records), undefined);
});
