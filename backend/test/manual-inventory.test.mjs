import assert from "node:assert/strict";
import { test } from "node:test";

import { auditInventory, renderInventorySnapshot, replaceInventorySnapshot } from "../src/manualInventory.ts";

const start = "<!-- manual-inventory-snapshot:start -->";
const end = "<!-- manual-inventory-snapshot:end -->";

test("checks each edition once even when the candidate and detail link to the same file", () => {
  const file = "manual-test.json";
  const link = `[매니페스트](../../backend/examples/${file})`;
  const entry = {
    sourceUrl: "https://example.test/manual", revisionKey: "v1", languageCode: "ko",
    title: "제품 안내", categorySlugPath: "computer", rightsStatus: "licensed", sourceCommit: null, sourceHash: "a".repeat(64)
  };
  const manifest = { ...entry, file };
  const second = { ...manifest, revisionKey: "v2" };
  const actual = auditInventory(link + "\n" + link, [manifest, second], [entry, second]);
  assert.deepEqual(actual, { files: 1, publicRevisions: 2, issues: [], missingEvidence: [] });
  assert.equal(auditInventory("", [manifest], [entry]).issues.length, 1);
  assert.equal(auditInventory(link, [manifest, manifest], [entry]).issues.length, 1);
  assert.equal(auditInventory(link, [manifest], [{ ...entry, sourceHash: "b".repeat(64) }]).issues.length, 1);
  assert.equal(auditInventory(link, [manifest], [entry, second]).issues.length, 1);
});

test("checks every source document without depending on snapshot paths or order", () => {
  const file = "manual-test.json";
  const link = `[매니페스트](../../backend/examples/${file})`;
  const documents = [
    { sourceUrl: "https://example.test/start", sha256: "a".repeat(64), localSnapshot: ".local/start.html" },
    { sourceUrl: "https://example.test/specs", sha256: "b".repeat(64), localSnapshot: ".local/specs.html" }
  ];
  const manifest = {
    file, sourceUrl: documents[0].sourceUrl, revisionKey: "v1", languageCode: "ko",
    title: "제품 안내", categorySlugPath: "computer", rightsStatus: "licensed",
    sourceCommit: null, sourceHash: documents[0].sha256, sourceDocuments: documents
  };
  const check = (sourceDocuments) => auditInventory(link, [manifest], [{ ...manifest, sourceDocuments }]).issues;
  assert.deepEqual(check(documents.map((doc) => ({ ...doc, localSnapshot: ".local/new.html" })).reverse()), []);
  assert.equal(check([documents[0]]).length, 1);
  assert.equal(check([documents[0], { ...documents[1], sha256: "c".repeat(64) }]).length, 1);
  assert.equal(check([documents[0], { ...documents[1], sourceUrl: "https://example.test/other" }]).length, 1);
});

test("replaces only the marked snapshot and keeps the inventory's line endings", () => {
  for (const newline of ["\n", "\r\n"]) {
    const original = ["수집 후보와 권리 검토", "", start, "지난 집계", end, "", "등록 설명서 목록", ""].join(newline);
    const expected = original.replace(start + newline + "지난 집계", [start, "", "새 집계", "다음 행", ""].join(newline));
    assert.equal(replaceInventorySnapshot(original, "새 집계\n다음 행"), expected);
    assert.equal(replaceInventorySnapshot(expected, "새 집계\n다음 행"), expected);
  }
});

test("refuses missing, reversed, inline, or duplicated snapshot markers", () => {
  for (const document of [start, `${end}\n${start}`, `본문 ${start}\n${end}`, `${start}\n${end}\n${end}`]) {
    assert.throws(() => replaceInventorySnapshot(document, "새 집계"), /시작·끝 주석/);
  }
});

test("reports KST and keeps stored Gemini and hash-matched local counts distinct", () => {
  const markdown = renderInventorySnapshot({
    observedAt: "2026-12-12 18:00:01",
    manualCount: "8",
    revisionCount: "9",
    manualsWithoutChunks: "4",
    developmentManuals: "3",
    developmentRevisions: "4",
    publicManuals: "2",
    publicRevisions: "3",
    chunkCount: "12345",
    geminiChunks: "1250",
    localChunks: "1200",
    localRevisions: "2",
    categories: [
      { name: "가전", slugPath: "appliances", hasChildren: true, manualCount: "6", developmentManuals: "2", publicManuals: "1" },
      { name: "온도 | 습도", slugPath: "appliances/sensor", hasChildren: false, manualCount: "5", developmentManuals: "2", publicManuals: "1" },
      { name: "냉장고", slugPath: "appliances/refrigerator", hasChildren: false, manualCount: "0", developmentManuals: "0", publicManuals: "0" },
      { name: "컴퓨터", slugPath: "computer", hasChildren: false, manualCount: "2", developmentManuals: "1", publicManuals: "0" }
    ]
  });
  assert.match(markdown, /^조회 시각 2026-12-12 18:00:01 KST\n/);
  assert.ok(markdown.includes("| 개발 환경에서 질문 가능한 판본 | 4개 |"));
  assert.ok(markdown.includes("| 공개 환경에서 질문 가능한 판본 | 3개 |"));
  assert.ok(markdown.includes("| 전체 청크 | 12,345개 |"));
  assert.ok(markdown.includes("| Gemini 저장 벡터가 있는 청크 | 1,250개 |"));
  assert.ok(markdown.includes("| 내용 해시가 일치하는 로컬 벡터가 있는 청크 | 1,200개 |"));
  assert.ok(markdown.includes("| 내용 해시가 일치하는 로컬 벡터가 있는 판본 | 2개 |"));
  assert.ok(markdown.includes("상위와 하위 행은 합산하면 중복되므로"));
  assert.ok(markdown.includes("하위 분류가 없는 3개 분류 중 공개 질문이 가능한 분류는 1개입니다."));
  assert.ok(markdown.includes("미등록 1개 — 냉장고"));
  assert.ok(markdown.includes("등록 후 공개 질문 대기 1개 — 컴퓨터"));
  assert.ok(markdown.includes("| 가전 | appliances | 6개 | 2개 | 1개 |"));
  assert.ok(markdown.includes("| 온도 \\| 습도 | appliances/sensor | 5개 | 2개 | 1개 |"));
  assert.ok(markdown.includes("| 냉장고 | appliances/refrigerator | 0개 | 0개 | 0개 |"));
  assert.ok(markdown.includes("| 컴퓨터 | computer | 2개 | 1개 | 0개 |"));
});
