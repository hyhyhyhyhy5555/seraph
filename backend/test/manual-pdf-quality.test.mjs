import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { parseManualPdfInput, prepareApprovedPdfManual } from "../src/importers/manualPdf.ts";

const fixturePdf = "PDF tool stub fixture";
const fixtureSha256 = createHash("sha256").update(fixturePdf).digest("hex");

function runPdfImport(t, documents, { captureImport = false } = {}) {
  const directory = mkdtempSync(join(tmpdir(), "seraph-pdf-quality-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));

  const manifest = documents.map(({ name, fields }) => {
    const pdfPath = join(directory, `${name}.pdf`);
    writeFileSync(pdfPath, fixturePdf);
    return { title: name, categorySlugPath: "appliances/washer", pdfPath, rightsStatus: "user_provided", ...fields };
  });
  const manifestPath = join(directory, "manifest.json");
  writeFileSync(manifestPath, JSON.stringify(manifest));

  const pdfinfo = join(directory, "pdfinfo");
  const pdftotext = join(directory, "pdftotext");
  const outputs = JSON.stringify(Object.fromEntries(documents.map((document) => [`${document.name}.pdf`, document])));
  writeFileSync(pdfinfo, `#!/usr/bin/env node\nconst path = require('node:path');\nconst inputs = ${outputs};\nconsole.log('Pages: ' + inputs[path.basename(process.argv.at(-1))].pages);\n`, { mode: 0o755 });
  writeFileSync(pdftotext, `#!/usr/bin/env node\nconst path = require('node:path');\nconst inputs = ${outputs};\nconst input = inputs[path.basename(process.argv.at(-2))];\nif (input.extractError) process.exit(2);\nif (input.diagnostic) process.stderr.write(input.diagnostic);\nprocess.stdout.write(input.text);\n`, { mode: 0o755 });

  const importStub = join(directory, "capture-import.cjs");
  if (captureImport) {
    writeFileSync(importStub, `
const Module = require("node:module");
const load = Module._load;
Module._load = function (request, parent, isMain) {
  const exports = load.call(this, request, parent, isMain);
  if (request === "./manualText" && parent.filename.endsWith("/manualPdf.ts")) {
    return { ...exports, importManualTexts: async (manuals) => ({ manuals }) };
  }
  return exports;
};
`);
  }

  return spawnSync(process.execPath, [
    "--import", "tsx", ...(captureImport ? ["--require", importStub] : []), "backend/src/importers/manualPdf.ts",
    `--file=${manifestPath}`, `--pdfinfo=${pdfinfo}`, `--pdftotext=${pdftotext}`
  ], {
    encoding: "utf8",
    env: { ...process.env, DOTENV_CONFIG_PATH: "/dev/null", DATABASE_URL: "", PGHOST: "127.0.0.1", PGPORT: "1" },
    timeout: 10_000
  });
}

test("routes a scan-only PDF to OCR before opening the database", (t) => {
  const result = runPdfImport(t, [{ name: "scan", pages: 2, text: "\f\f" }]);
  assert.equal(result.status, 1, result.stderr);
  assert.ok(result.stdout.trim(), result.stderr);
  const { qualityReports, ocrRequired } = JSON.parse(result.stdout);
  assert.equal(qualityReports[0].status, "needs_ocr");
  assert.equal(qualityReports[0].textPageCount, 0);
  assert.equal(qualityReports[0].extractedPageCount, 2);
  assert.deepEqual(ocrRequired, [qualityReports[0].pdfPath]);
});

test("reports missing pages, damaged text and tool errors without writing a partial batch", (t) => {
  const result = runPdfImport(t, [
    { name: "normal", pages: 2, text: "경고: 전원 플러그를 뽑으세요.\n\n정격 전압     220 V\n\f\f" },
    { name: "missing", pages: 2, text: "추출된 첫 페이지입니다.\f" },
    { name: "damaged", pages: 1, text: "전원 � � � � � � 연결\f" },
    { name: "failed-tool", pages: 1, extractError: true }
  ]);
  assert.equal(result.status, 1, result.stderr);
  assert.ok(result.stdout.trim(), result.stderr);
  const { qualityReports, jobId } = JSON.parse(result.stdout);
  assert.equal(jobId, undefined);
  assert.deepEqual(qualityReports.map(({ status }) => status), ["ready", "failed", "failed", "failed"]);
  assert.deepEqual(qualityReports.slice(1).map(({ reason }) => reason), ["page_count_mismatch", "damaged_text", "extraction_failed"]);
  assert.equal(qualityReports[0].pages[1].textCharacters, 0);
  assert.equal(qualityReports[0].warningChunkCount, 1);
  assert.equal(qualityReports[0].possibleTablePageCount, 1);
  assert.equal(qualityReports[1].extractedPageCount, 1);
  assert.equal(qualityReports[2].pages[0].damagedCharacters, 6);
});

test("keeps visual-heavy manuals with body text and flags a repeated header without body text", (t) => {
  const result = runPdfImport(t, [
    { name: "visual-manual", pages: 3, text: "전원 버튼을 눌러 기기를 시작합니다.\f\f\f" },
    { name: "repeated-header", pages: 3, text: "SW-2000 세탁기\fSW-2000 세탁기\fSW-2000 세탁기\f" }
  ]);
  assert.equal(result.status, 1, result.stderr);
  assert.ok(result.stdout.trim(), result.stderr);
  const { qualityReports, ocrRequired } = JSON.parse(result.stdout);
  assert.deepEqual(qualityReports.map((report) => report.status), ["ready", "needs_ocr"]);
  assert.equal(qualityReports[0].textPageCount, 1);
  assert.deepEqual(ocrRequired, [qualityReports[1].pdfPath]);
});

test("treats vendor symbols as advisory and rejects a Poppler syntax error with exit status zero", (t) => {
  const result = runPdfImport(t, [
    { name: "vendor-symbols", pages: 1, text: "Use  icons\f" },
    { name: "partial-text", pages: 1, text: "Choose the wash cycle.\f", diagnostic: "Syntax Error: Unknown operator" }
  ]);
  assert.equal(result.status, 1, result.stderr);
  assert.ok(result.stdout.trim(), result.stderr);
  const { qualityReports } = JSON.parse(result.stdout);
  assert.equal(qualityReports[0].status, "ready");
  assert.equal(qualityReports[0].pages[0].privateUseCharacters, 3);
  assert.equal(qualityReports[0].pages[0].damagedCharacters, 0);
  assert.equal(qualityReports[1].reason, "extraction_failed");
  assert.match(qualityReports[1].detail, /Syntax Error/);
});

test("carries an authored note to import with the original page and extracted chunk intact", (t) => {
  const text = "Press the power button to start the washer.";
  const note = "세탁기를 시작하려면 전원 버튼을 누릅니다.";
  const result = runPdfImport(t, [{
    name: "adapted",
    pages: 1,
    text: `${text}\f`,
    fields: { expectedSha256: fixtureSha256, pageNotes: [{ pageNumber: 1, content: note }] }
  }], { captureImport: true });

  assert.equal(result.status, 0, result.stderr);
  const { manuals: [manual], qualityReports: [report] } = JSON.parse(result.stdout);
  assert.equal(report.pageNoteCount, 1);
  assert.equal(manual.fileSha256, fixtureSha256);
  assert.equal(manual.pages[0].textContent, text);
  assert.equal(manual.chunks.length, 2);
  assert.equal(manual.chunks[0].content, text);
  assert.deepEqual(manual.chunks[1], {
    pageStart: 1,
    pageEnd: 1,
    content: note,
    contentType: "reference",
    metadata: { pdfPageNote: true }
  });
});

test("only explicitly enabled verbatim PDF page notes carry quote metadata", (t) => {
  const notes = [
    { pageNumber: 1, content: "기본 요약입니다." },
    { pageNumber: 1, content: "일반 요약입니다.", quoteVerbatim: false },
    { pageNumber: 1, content: "모드를 고른 뒤 전원을 다시 연결합니다.", contentType: "procedure", quoteVerbatim: true }
  ];
  const result = runPdfImport(t, [{
    name: "verbatim-notes", pages: 1, text: "Select the mode and reconnect power.\f",
    fields: { expectedSha256: fixtureSha256, pageNotes: notes }
  }], { captureImport: true });
  assert.equal(result.status, 0, result.stderr);
  const { manuals: [manual] } = JSON.parse(result.stdout);
  assert.deepEqual(manual.chunks.slice(1).map(({ metadata }) => metadata), [
    { pdfPageNote: true }, { pdfPageNote: true }, { pdfPageNote: true, quoteVerbatim: true }
  ]);
  assert.throws(() => parseManualPdfInput(JSON.stringify([{
    title: "Invalid note", categorySlugPath: "appliances/washer", pdfPath: "source.pdf",
    rightsStatus: "licensed", expectedSha256: fixtureSha256,
    pageNotes: [{ ...notes[0], quoteVerbatim: "true" }]
  }])), /quoteVerbatim/);
});

test("rejects stale hashes and out-of-range page notes before extracting text or importing a batch", (t) => {
  const note = { pageNumber: 2, content: "두 번째 쪽의 요약입니다." };
  const result = runPdfImport(t, [
    { name: "stale", pages: 2, extractError: true, fields: { expectedSha256: "0".repeat(64), pageNotes: [note] } },
    { name: "outside", pages: 1, extractError: true, fields: { expectedSha256: fixtureSha256, pageNotes: [note] } }
  ]);

  assert.equal(result.status, 1, result.stderr);
  const { qualityReports, jobId } = JSON.parse(result.stdout);
  assert.equal(jobId, undefined);
  assert.deepEqual(qualityReports.map(({ status, reason }) => [status, reason]), [
    ["failed", "source_hash_mismatch"],
    ["failed", "page_note_out_of_range"]
  ]);
});

test("requires a source hash before accepting any page note", (t) => {
  const result = runPdfImport(t, [{
    name: "unverified",
    pages: 1,
    extractError: true,
    fields: { pageNotes: [{ pageNumber: 1, content: "첫 번째 쪽의 요약입니다." }] }
  }]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /PDF page notes require an expected SHA-256/);
});

test("approved PDFs reject missing and stale hashes before invoking either Poppler command", async (t) => {
  const directory = mkdtempSync(join(tmpdir(), "seraph-approved-pdf-test-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const pdfPath = join(directory, "source.pdf");
  const unavailableCommand = join(directory, "unavailable-command");
  writeFileSync(pdfPath, fixturePdf);
  const [input] = parseManualPdfInput(JSON.stringify([{
    title: "Approved manual", categorySlugPath: "appliances/washer", pdfPath, rightsStatus: "licensed"
  }]));

  for (const [expectedSha256, reason] of [[undefined, "source_hash_required"], ["0".repeat(64), "source_hash_mismatch"]]) {
    const result = await prepareApprovedPdfManual({ ...input, expectedSha256 }, unavailableCommand, unavailableCommand);
    assert.deepEqual(result, { report: { pdfPath, status: "failed", reason } });
  }
});

test("approved PDFs preserve page provenance even if the source changes during extraction", async (t) => {
  const directory = mkdtempSync(join(tmpdir(), "seraph-approved-pdf-test-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const pdfPath = join(directory, "approved.pdf");
  writeFileSync(pdfPath, fixturePdf);
  const snapshotRecord = join(directory, "snapshot-path");
  const pdfinfo = join(directory, "pdfinfo");
  const pdftotext = join(directory, "pdftotext");
  const text = "Press the power button to start the washer.";
  const note = "세탁기를 시작하려면 전원 버튼을 누릅니다.";
  writeFileSync(pdfinfo, `#!/usr/bin/env node
const assert = require("node:assert/strict");
const fs = require("node:fs");
const snapshot = process.argv.at(-1);
assert.notEqual(snapshot, ${JSON.stringify(pdfPath)});
assert.equal(fs.readFileSync(snapshot, "utf8"), ${JSON.stringify(fixturePdf)});
fs.writeFileSync(${JSON.stringify(snapshotRecord)}, snapshot);
fs.writeFileSync(${JSON.stringify(pdfPath)}, "replaced after verification");
console.log("Pages: 1");
console.error("Notice: " + snapshot);
`, { mode: 0o755 });
  writeFileSync(pdftotext, `#!/usr/bin/env node
const assert = require("node:assert/strict");
const fs = require("node:fs");
const snapshot = process.argv.at(-2);
assert.equal(snapshot, fs.readFileSync(${JSON.stringify(snapshotRecord)}, "utf8"));
assert.equal(fs.readFileSync(snapshot, "utf8"), ${JSON.stringify(fixturePdf)});
process.stdout.write(${JSON.stringify(text + "\f")});
`, { mode: 0o755 });
  const [input] = parseManualPdfInput(JSON.stringify([{
    title: "Approved manual", categorySlugPath: "appliances/washer", pdfPath,
    rightsStatus: "licensed", expectedSha256: fixtureSha256,
    pageNotes: [{ pageNumber: 1, content: note }]
  }]));

  const { report, manual } = await prepareApprovedPdfManual(input, pdftotext, pdfinfo);
  assert.equal(report.status, "ready", report.detail);
  const snapshot = readFileSync(snapshotRecord, "utf8");
  assert.equal(existsSync(snapshot), false);
  assert.equal(report.pdfPath, pdfPath);
  assert.equal(report.detail, "Notice: " + pdfPath);
  assert.equal(manual.storagePath, pdfPath);
  assert.equal(manual.fileSha256, fixtureSha256);
  assert.equal(manual.pages[0].textContent, text);
  assert.equal(manual.chunks[1].pageStart, 1);
  assert.equal(manual.chunks[1].pageEnd, 1);
  assert.equal(manual.chunks[1].content, note);
  assert.ok(!JSON.stringify({ report, manual }).includes(snapshot));

  writeFileSync(pdfPath, fixturePdf);
  writeFileSync(pdftotext, `#!/usr/bin/env node
process.stderr.write("Could not read " + process.argv.at(-2));
process.exit(2);
`, { mode: 0o755 });
  const failed = await prepareApprovedPdfManual(input, pdftotext, pdfinfo);
  const failedSnapshot = readFileSync(snapshotRecord, "utf8");
  assert.equal(failed.report.reason, "extraction_failed");
  assert.equal(failed.report.pdfPath, pdfPath);
  assert.equal(failed.manual, undefined);
  assert.equal(existsSync(failedSnapshot), false);
  assert.ok(!JSON.stringify(failed).includes(failedSnapshot));
});
