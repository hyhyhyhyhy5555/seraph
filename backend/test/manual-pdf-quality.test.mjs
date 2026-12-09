import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

function runPdfImport(t, documents) {
  const directory = mkdtempSync(join(tmpdir(), "seraph-pdf-quality-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));

  const manifest = documents.map(({ name }) => {
    const pdfPath = join(directory, `${name}.pdf`);
    writeFileSync(pdfPath, "PDF tool stub fixture");
    return { title: name, categorySlugPath: "appliances/washer", pdfPath, rightsStatus: "user_provided" };
  });
  const manifestPath = join(directory, "manifest.json");
  writeFileSync(manifestPath, JSON.stringify(manifest));

  const pdfinfo = join(directory, "pdfinfo");
  const pdftotext = join(directory, "pdftotext");
  const outputs = JSON.stringify(Object.fromEntries(documents.map((document) => [`${document.name}.pdf`, document])));
  writeFileSync(pdfinfo, `#!/usr/bin/env node\nconst path = require('node:path');\nconst inputs = ${outputs};\nconsole.log('Pages: ' + inputs[path.basename(process.argv.at(-1))].pages);\n`, { mode: 0o755 });
  writeFileSync(pdftotext, `#!/usr/bin/env node\nconst path = require('node:path');\nconst inputs = ${outputs};\nconst input = inputs[path.basename(process.argv.at(-2))];\nif (input.extractError) process.exit(2);\nif (input.diagnostic) process.stderr.write(input.diagnostic);\nprocess.stdout.write(input.text);\n`, { mode: 0o755 });

  return spawnSync(process.execPath, [
    "--import", "tsx", "backend/src/importers/manualPdf.ts",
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
