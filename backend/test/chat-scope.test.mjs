import assert from "node:assert/strict";
import { test } from "node:test";

import { catalogComparison } from "../src/catalogRagScope.ts";
import { compactCatalogComparisonFallback, planCatalogAspectEvidence, planChatEvidence, planSharedModelEvidence, preferSpecificationModelEvidence, selectCatalogComparisonEvidence } from "../src/chatScope.ts";

test("shared model comparisons select both exact variants and reject a missing side", () => {
  const option = { manualId: "pico", revisionId: "pico2", modelName: "Pico 2", title: "Pico 2", versionLabel: null, softwareVersion: null };
  const base = { ...option, content: "Pico 2 LED is controlled by GP25." };
  const wireless = { ...option, content: "Pico 2 W LED uses WL_GPIO0." };
  const sibling = { ...option, content: "Pico 2 W with headers LED is WL_GPIO0." };
  const nonTopic = { ...option, content: "Pico 2 W supports Wi-Fi." };
  const aliases = new Map([["pico2", ["Pico 2", "Pico 2 W", "Pico 2 W with headers"]]]);
  const scoped = { aliases: ["pico 2", "pico 2 w"], topicTerms: ["led", "핀", "차이"] };
  const plan = planSharedModelEvidence(undefined, [nonTopic, sibling, wireless, base], aliases, scoped);
  assert.deepEqual(plan.evidence, [wireless, base]);
  assert.equal(plan.coversBothModels([wireless]), false);
  assert.equal(plan.coversBothModels([base, sibling]), false);
  assert.equal(plan.coversBothModels(plan.evidence), true);
  assert.equal(planSharedModelEvidence(undefined, [base, sibling], aliases, scoped), undefined);
  assert.equal(planSharedModelEvidence(undefined, [base, nonTopic], aliases, scoped), undefined);
});

test("shared comparison covers paired topic wording and contextually shortened model labels", () => {
  const option = { manualId: "farm", revisionId: "farm-v1", modelName: "FarmBot Genesis", title: "FarmBot", versionLabel: null, softwareVersion: null };
  const common = { ...option, content: "FarmBot Genesis와 Genesis XL의 겨울 보관 준비에서 갠트리 위치를 이동한 뒤 전원을 분리합니다." };
  const difference = { ...option, content: "FarmBot Genesis와 Genesis XL의 갠트리 분리 방법입니다. Genesis 크기는 중앙을 당깁니다. Genesis XL 크기는 두 사람이 기둥을 당깁니다." };
  const aliases = new Map([[option.revisionId, ["FarmBot Genesis", "FarmBot Genesis XL"]]]);
  const plan = planSharedModelEvidence(undefined, [common, difference], aliases, {
    aliases: ["farmbot genesis", "farmbot genesis xl"], topicTerms: ["겨울", "보관", "갠트리", "분리"]
  });
  assert.ok(plan.evidence.includes(difference));
  assert.equal(plan.coversBothModels([common]), false);
  assert.equal(plan.coversBothModels(plan.evidence), true);
  const ambiguous = { ...option, content: "Genesis XL에서 갠트리 분리 방법입니다." };
  assert.equal(planSharedModelEvidence(undefined, [ambiguous], aliases, {
    aliases: ["farmbot genesis", "farmbot genesis xl"], topicTerms: ["갠트리", "분리"]
  }), undefined);
});

test("shared memory comparison requires edition evidence for projecting a header variant", () => {
  const option = { manualId: "pico", revisionId: "pico2", modelName: "Pico 2", title: "Pico 2", versionLabel: null, softwareVersion: null };
  const mapping = { ...option, content: "Pico 2와 Pico 2 with headers는 납땜된 GPIO 헤더 유무로 구분합니다." };
  const base = { ...option, content: "Pico 2는 SRAM 520 kB와 내장 플래시 4 MB를 제공합니다." };
  const wireless = { ...option, content: "Pico 2 W는 SRAM 520 kB와 내장 플래시 4 MB를 제공합니다." };
  const aliases = new Map([[option.revisionId, ["Pico 2", "Pico 2 W", "Pico 2 with headers"]]]);
  const scoped = { aliases: ["pico 2 with headers", "pico 2 w"], topicTerms: ["sram", "플래시"] };
  const plan = planSharedModelEvidence(undefined, [base, wireless, mapping], aliases, scoped);
  assert.deepEqual(plan.evidence, [base, wireless, mapping]);
  assert.equal(plan.coversBothModels([base, wireless]), false);
  assert.equal(planSharedModelEvidence(undefined, [base, wireless], aliases, scoped), undefined);
});

test("cross-revision aspect evidence does not combine incomplete editions and requires the requested feature", () => {
  const first = { manualId: "uno", revisionId: "uno1", modelName: "UNO R4 Minima", title: "UNO R4 Minima", versionLabel: null, softwareVersion: null };
  const second = { ...first, manualId: "nano", revisionId: "nano1", modelName: "Nano ESP32", title: "Nano ESP32" };
  const unoUart = { ...first, content: "UNO R4 Minima의 UART는 Serial1입니다." };
  const unoI2c = { ...first, content: "UNO R4 Minima의 I2C 데이터선 SDA와 클록선 SCL은 A4와 A5입니다.", sectionTitle: "기본 I2C 핀" };
  const nanoUart = { ...second, content: "Nano ESP32의 UART는 Serial0입니다." };
  const nanoI2c = { ...second, content: "Nano ESP32 기본 I2C SDA는 A4, SCL은 A5입니다." };
  const groups = [["uno1", "uno2"], ["nano1"]];
  const targets = [["uno r4 minima"], ["nano esp32"]];
  const aliases = new Map([["uno1", ["UNO R4 Minima"]], ["uno2", ["UNO R4 Minima"]], ["nano1", ["Nano ESP32"]]]);
  const aspects = [{ topic: "UART", terms: ["uart"] }, { topic: "I2C 기본 핀", terms: ["i2c", "기본", "핀"] }];
  assert.deepEqual(planCatalogAspectEvidence(groups, targets, [unoUart, unoI2c, nanoUart, nanoI2c], aliases, aspects), [unoUart, unoI2c, nanoUart, nanoI2c]);
  assert.deepEqual(planCatalogAspectEvidence(groups, targets, [unoUart, { ...unoI2c, revisionId: "uno2" }, nanoUart, nanoI2c], aliases, aspects), []);
  assert.deepEqual(planCatalogAspectEvidence(groups, targets, [unoUart, unoI2c, nanoUart, nanoI2c], aliases, [{ topic: "UART", terms: ["uart"] }, { topic: "내장 스피커 출력", terms: ["내장", "스피커", "출력"] }]), []);
});

test("prefers the selected specification model and keeps neutral evidence", () => {
  const revisionId = "pico2";
  const base = { revisionId, content: "Pico 2: 4 MB flash." };
  const wireless = { revisionId, content: "Pico 2 W: 4 MB flash and Wi-Fi." };
  const wirelessHeaders = { revisionId, content: "Pico 2 W with headers: wireless connectivity." };
  const neutral = { revisionId, content: "All boards have 520 kB SRAM." };
  const anonymous = { revisionId, content: "USB voltage is 5 V." };
  const names = new Map([[revisionId, ["Pico 2", "Pico 2 W", "Pico 2 with headers", "Pico 2 W with headers"]]]);
  const evidence = [base, wirelessHeaders, anonymous, wireless, neutral];
  assert.deepEqual(preferSpecificationModelEvidence(evidence, names, "Flash?", "Pico 2 W"), [wireless, base, anonymous, neutral]);
  assert.deepEqual(preferSpecificationModelEvidence(evidence, names, "Pico 2 W flash?"), [wireless, base, anonymous, neutral]);
  assert.deepEqual(preferSpecificationModelEvidence(evidence, names, "Flash?", "Pico 2 with headers"), [base, anonymous, neutral]);
  assert.deepEqual(preferSpecificationModelEvidence(evidence, names, "Pico 2 with headers flash?"), [base, anonymous, neutral]);
  assert.deepEqual(preferSpecificationModelEvidence(evidence, names, "Pico 2 flash?"), [base, anonymous, neutral]);
});

test("keeps retrieval evidence when model applicability is uncertain", () => {
  const revisionId = "pico2";
  const names = new Map([[revisionId, ["Pico 2", "Pico 2 W", "Pico 2 with headers"]]]);
  const wireless = { revisionId, content: "Pico 2 W: 4 MB flash." };
  const translated = { revisionId, content: "피코 2 헤더 모델은 4 MB 플래시를 지원합니다." };
  const evidence = [wireless, translated];
  assert.strictEqual(preferSpecificationModelEvidence(evidence, names, "Pico 2 with headers flash?"), evidence);
  assert.strictEqual(preferSpecificationModelEvidence(evidence, names, "Pico 2 or Pico 2 W?"), evidence);
  assert.strictEqual(preferSpecificationModelEvidence(evidence, names, "피코 2 헤더 모델 사양?"), evidence);
  const multipleRevisions = [...evidence, { ...wireless, revisionId: "another" }];
  assert.strictEqual(preferSpecificationModelEvidence(multipleRevisions, names, "Pico 2 W flash?"), multipleRevisions);
});

test("keeps shared indicator guidance but excludes the incompatible Pico LED pin", () => {
  const revisionId = "pico2";
  const aliases = new Map([[revisionId, ["Pico 2", "Pico 2 W", "Raspberry Pi Pico 2 W"]]]);
  const base = { revisionId, content: "Pico 2 LED is controlled by GP25." };
  const wireless = { revisionId, content: "Pico 2 W LED uses WL_GPIO0." };
  const shared = { revisionId, content: "The indicator lights up when set to high." };
  const evidence = [base, shared, wireless];
  assert.deepEqual(preferSpecificationModelEvidence(evidence, aliases, "LED?", "Raspberry Pi Pico 2 W", true), [wireless, shared]);
  assert.deepEqual(preferSpecificationModelEvidence(evidence, aliases, "LED?", "Pico 2", true), [base, shared]);
  assert.deepEqual(preferSpecificationModelEvidence([base], aliases, "LED?", "Pico 2 W", true), []);
});

test("manufacturer-prefixed aliases for a single model do not demote relevant indicator guidance", () => {
  const revisionId = "fan";
  const aliases = new Map([[revisionId, ["Fan X", "Maker Fan X"]]]);
  const indicator = { revisionId, content: "The red LED lights during charging." };
  const charging = { revisionId, content: "Fan X uses a USB-C charging port." };
  const evidence = [indicator, charging];
  assert.deepEqual(preferSpecificationModelEvidence(evidence, aliases, "Maker Fan X LED?", "Maker Fan X", true), evidence);
});

function planQuestion(question, evidence, manualId) {
  return planChatEvidence(catalogComparison(question), evidence, manualId);
}

function excerpt(manualId, revisionId, modelName, softwareVersion = null, chunkId = `${revisionId}-1`) {
  return { manualId, revisionId, modelName, softwareVersion, title: `${modelName} 설명서`, versionLabel: null,
    chunkId, content: "설명서 본문", pdfUrl: "https://example.test/manual.pdf" };
}

const ipad61 = excerpt("ipad-a", "rev-61", "iPad 2", "iOS 6.1");
const ipad71 = excerpt("ipad-b", "rev-71", "iPad 2", "iOS 7.1");
const mac = excerpt("mac", "rev-mac", "MacBook Pro 13");
const iphone = excerpt("iphone", "rev-iphone", "iPhone 3GS", "iOS 6.1");

test("bounds the comparison prompt while retaining the first result for each product", () => {
  const ranked = [0, 1, 2, 3, 4, 5].map((index) => ({ ...ipad61, chunkId: `ipad-${index}` }));
  const groups = [[ipad61.revisionId, ipad71.revisionId], [mac.revisionId]];
  const evidence = [...ranked, mac];
  assert.deepEqual(selectCatalogComparisonEvidence(groups, evidence, 5), [...ranked.slice(0, 4), mac]);
  assert.deepEqual(selectCatalogComparisonEvidence(groups, ranked, 5), []);
  assert.deepEqual(selectCatalogComparisonEvidence(groups, evidence, 1), []);
});

function fallbackChunk(revisionId, content, contentType = "reference") {
  return { revisionId, content, contentType };
}

test("compacts Pico fallback excerpts to the requested models and memory terms", () => {
  const base = fallbackChunk("pico2", "Pico 2는 SRAM이 520 kB이며 내장 플래시는 4 MB입니다.");
  const earlier = fallbackChunk("pico1", "Pico H의 SRAM은 264 kB이고 내장 플래시는 2 MB입니다.");
  const otherAlias = fallbackChunk("pico2", "Pico 2 WH의 SRAM은 520 kB이며 내장 플래시는 4 MB입니다.");
  const selected = fallbackChunk("pico2", "Pico 2 W와 헤더 모델의 SRAM은 520 kB이고 내장 플래시는 4 MB입니다.");
  const layout = fallbackChunk("pico2", "Pico 2 W의 내장 LED는 Micro USB 단자 왼쪽에 있습니다.");
  assert.deepEqual(compactCatalogComparisonFallback(
    [base, earlier, otherAlias, selected, layout], [["pico1"], ["pico2"]], [["Pico H"], ["Pico 2 W"]], ["sram", "내장", "플래시"]
  ), [selected, earlier]);
});

test("compacts an Arduino UART fallback without changing the supporting excerpts", () => {
  const minima = fallbackChunk("minima", "UNO R4 Minima의 D0(RX)와 D1(TX)에서 UART 객체는 `Serial1`입니다.");
  const nano = fallbackChunk("nano", "Nano ESP32의 D0과 D1에서 UART 객체는 `Serial0`입니다.");
  const i2c = fallbackChunk("minima", "UNO R4 Minima의 I2C는 SDA와 SCL을 연결합니다.");
  const unrelated = fallbackChunk("nano", "Nano ESP32에서 D01과 D10을 다른 하드웨어에 연결합니다.");
  assert.deepEqual(compactCatalogComparisonFallback(
    [minima, i2c, unrelated, nano], [["minima"], ["nano"]], [["UNO R4 Minima"], ["Nano ESP32"]], ["D0", "D1", "UART"]
  ), [minima, nano]);
});

test("keeps split attributes and groups with weak topic coverage in comparison fallback", () => {
  const sram = fallbackChunk("pico1", "Pico H의 SRAM은 264 kB입니다.");
  const splitFlash = fallbackChunk("pico1", "Pico H의 플래시는 2 MB입니다.");
  const oneTerm = fallbackChunk("pico2", "Pico 2 W의 SRAM은 520 kB입니다.");
  const layout = fallbackChunk("pico2", "Pico 2 W의 LED는 Micro USB 단자 왼쪽에 있습니다.");
  const evidence = [sram, oneTerm, splitFlash, layout];
  assert.strictEqual(compactCatalogComparisonFallback(evidence, [["pico1"], ["pico2"]], [["Pico H"], ["Pico 2 W"]], ["sram", "플래시"]), evidence);
});

test("compacts exact edition groups without requiring a model name in the excerpts", () => {
  const first = fallbackChunk("ios61", "Spotlight 검색은 첫 홈 화면에서 오른쪽으로 쓸어 열 수 있습니다.");
  const second = fallbackChunk("ios71", "Spotlight 검색은 홈 화면 가운데를 아래로 끌어 열 수 있습니다.");
  const unrelated = fallbackChunk("ios71", "화면을 확대하거나 축소하려면 손가락 두 개를 사용합니다.");
  assert.deepEqual(compactCatalogComparisonFallback(
    [first, second, unrelated], [["ios61"], ["ios71"]], undefined, ["spotlight", "검색"]
  ), [first, second]);
});

test("keeps warning groups intact and skips overlapping or mixed-revision comparisons", () => {
  const warning = fallbackChunk("release1", "Device A를 켜기 전 전원 상태를 확인합니다.", "warning");
  const first = fallbackChunk("release1", "Device A는 USB 및 Bluetooth를 지원합니다.");
  const otherEdition = fallbackChunk("release2", "Device A는 USB 및 Bluetooth를 지원합니다.");
  const second = fallbackChunk("release3", "Device B는 USB 및 Bluetooth를 지원합니다.");
  const distraction = fallbackChunk("release3", "Device B에서 내장 LED를 확인합니다.");
  const aliases = [["Device A"], ["Device B"]];
  const terms = ["usb", "bluetooth"];
  const valid = [warning, first, distraction, second];
  assert.deepEqual(compactCatalogComparisonFallback(valid, [["release1"], ["release3"]], aliases, terms), [warning, first, second]);
  assert.strictEqual(compactCatalogComparisonFallback(valid, [["release1"], ["release1", "release3"]], aliases, terms), valid);
  const mixed = [first, otherEdition, distraction, second];
  assert.strictEqual(compactCatalogComparisonFallback(mixed, [["release1", "release2"], ["release3"]], aliases, terms), mixed);
});

test("one revision keeps all its chunks available to generation", () => {
  const evidence = [ipad61, { ...ipad61, chunkId: "rev-61-2" }];
  assert.deepEqual(planQuestion("Spotlight에서 앱 검색", evidence), { evidence });
  assert.deepEqual(planQuestion("등록되지 않은 기기", []), { evidence: [] });
});

test("different products yield ranked revision choices without excerpts or sources", () => {
  const evidence = [iphone, { ...iphone, chunkId: "second" }, mac, ipad71, ipad61, excerpt("other", "fifth", "Device 5")];
  const { clarification, evidence: selected } = planQuestion("Spotlight에서 앱을 어떻게 검색해?", evidence);
  assert.equal(selected, undefined);
  assert.deepEqual(clarification.options.map(({ revisionId }) => revisionId), ["rev-iphone", "rev-mac", "rev-71", "rev-61"]);
  assert.deepEqual(Object.keys(clarification.options[0]), ["manualId", "revisionId", "title", "modelName", "versionLabel", "softwareVersion"]);
});

test("different editions of one product are selectable even with product scope", () => {
  const { clarification } = planQuestion("iPad 2 Spotlight 앱 검색", [ipad61, { ...ipad71, manualId: ipad61.manualId }], ipad61.manualId);
  assert.deepEqual(clarification.options.map(({ softwareVersion }) => softwareVersion), ["iOS 6.1", "iOS 7.1"]);
});

test("explicit product comparisons can use the named products and exclude an unrelated option", () => {
  assert.deepEqual(planQuestion("iPad 2와 iPhone 3GS의 Spotlight 차이", [mac, ipad61, iphone]), {
    evidence: [ipad61, iphone], comparisonRevisions: [[ipad61.revisionId], [iphone.revisionId]]
  });
  assert.ok(planQuestion("검색 기능 차이가 뭐야?", [ipad61, iphone]).clarification);
});

test("explicit version comparisons require both named editions on the same product", () => {
  const question = "iPad 2 iOS 6.1과 iOS 7.1의 Spotlight 차이";
  assert.deepEqual(planQuestion(question, [iphone, ipad61, ipad71]), {
    evidence: [ipad61, ipad71], comparisonRevisions: [[ipad61.revisionId], [ipad71.revisionId]]
  });
  assert.ok(planQuestion(question, [iphone, ipad61]).clarification);
});

test("two explicitly compared products can share the requested OS version", () => {
  const question = "iPad 2 iOS 6.1과 iPhone 3GS iOS 6.1의 Spotlight 차이";
  assert.deepEqual(planQuestion(question, [ipad71, ipad61, iphone]), {
    evidence: [ipad61, iphone], comparisonRevisions: [[ipad61.revisionId], [iphone.revisionId]]
  });
  assert.ok(planQuestion(question, [ipad71, iphone]).clarification);
});

test("does not answer a product or edition comparison with only one retrieved revision", () => {
  assert.deepEqual(planQuestion("iPad 2와 iPhone 3GS의 Spotlight 차이", [ipad61]), { evidence: [] });
  assert.deepEqual(planQuestion("iPad 2 iOS 6.1과 iOS 7.1의 Spotlight 차이", [ipad61]), { evidence: [] });
  assert.deepEqual(planQuestion("iPad 2에서 Spotlight 검색과 설정의 차이", [ipad61]), { evidence: [ipad61] });
});
