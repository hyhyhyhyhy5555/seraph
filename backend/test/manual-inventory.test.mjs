import assert from "node:assert/strict";
import { test } from "node:test";

import { renderInventorySnapshot, replaceInventorySnapshot } from "../src/manualInventory.ts";

const start = "<!-- manual-inventory-snapshot:start -->";
const end = "<!-- manual-inventory-snapshot:end -->";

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
    localRevisions: "2"
  });
  assert.match(markdown, /^조회 시각 2026-12-12 18:00:01 KST\n/);
  assert.ok(markdown.includes("| 개발 환경에서 질문 가능한 판본 | 4개 |"));
  assert.ok(markdown.includes("| 공개 환경에서 질문 가능한 판본 | 3개 |"));
  assert.ok(markdown.includes("| 전체 청크 | 12,345개 |"));
  assert.ok(markdown.includes("| Gemini 저장 벡터가 있는 청크 | 1,250개 |"));
  assert.ok(markdown.includes("| 내용 해시가 일치하는 로컬 벡터가 있는 청크 | 1,200개 |"));
  assert.ok(markdown.includes("| 내용 해시가 일치하는 로컬 벡터가 있는 판본 | 2개 |"));
});
