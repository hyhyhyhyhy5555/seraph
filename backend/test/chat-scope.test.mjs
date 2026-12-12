import assert from "node:assert/strict";
import { test } from "node:test";

import { catalogComparison } from "../src/catalogRagScope.ts";
import { planChatEvidence, selectCatalogComparisonEvidence } from "../src/chatScope.ts";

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
  assert.deepEqual(planQuestion("iPad 2와 iPhone 3GS의 Spotlight 차이", [mac, ipad61, iphone]), { evidence: [ipad61, iphone] });
  assert.ok(planQuestion("검색 기능 차이가 뭐야?", [ipad61, iphone]).clarification);
});

test("explicit version comparisons require both named editions on the same product", () => {
  const question = "iPad 2 iOS 6.1과 iOS 7.1의 Spotlight 차이";
  assert.deepEqual(planQuestion(question, [iphone, ipad61, ipad71]), { evidence: [ipad61, ipad71] });
  assert.ok(planQuestion(question, [iphone, ipad61]).clarification);
});

test("two explicitly compared products can share the requested OS version", () => {
  const question = "iPad 2 iOS 6.1과 iPhone 3GS iOS 6.1의 Spotlight 차이";
  assert.deepEqual(planQuestion(question, [ipad71, ipad61, iphone]), { evidence: [ipad61, iphone] });
  assert.ok(planQuestion(question, [ipad71, iphone]).clarification);
});

test("does not answer a product or edition comparison with only one retrieved revision", () => {
  assert.deepEqual(planQuestion("iPad 2와 iPhone 3GS의 Spotlight 차이", [ipad61]), { evidence: [] });
  assert.deepEqual(planQuestion("iPad 2 iOS 6.1과 iOS 7.1의 Spotlight 차이", [ipad61]), { evidence: [] });
  assert.deepEqual(planQuestion("iPad 2에서 Spotlight 검색과 설정의 차이", [ipad61]), { evidence: [ipad61] });
});
