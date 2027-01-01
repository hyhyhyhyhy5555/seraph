import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, relative } from "node:path";
import { test } from "node:test";
import { verifySourceReview } from "../src/importers/manualText.ts";

const metadata = {
  title: "Batch fixture",
  categorySlugPath: "computer",
  sourceUrl: "https://example.invalid/manual",
  revisionKey: "edition-1",
  rightsStatus: "licensed"
};
const pdfBytes = "fixture PDF";
const pdfHash = createHash("sha256").update(pdfBytes).digest("hex");

function fixture(t, { scanOnly = false } = {}) {
  const folder = mkdtempSync(join(tmpdir(), "seraph-mixed-batch-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const pdfPath = join(folder, "source.pdf");
  writeFileSync(pdfPath, pdfBytes);
  writeFileSync(join(folder, "pdfinfo"), "#!/bin/sh\nprintf 'Pages: 1\\n'\n", { mode: 0o755 });
  const extractedText = scanOnly ? "\\f" : "Press the power button to start the device.\\f";
  writeFileSync(join(folder, "pdftotext"), `#!/bin/sh\nprintf '${extractedText}'\n`, { mode: 0o755 });
  return {
    pdfPath,
    run(manifests, batch) {
      for (const [name, value] of Object.entries(manifests)) {
        writeFileSync(join(folder, name), JSON.stringify(value));
      }
      const batchPath = join(folder, "batch.json");
      writeFileSync(batchPath, JSON.stringify(batch));
      return spawnSync(process.execPath, ["--import", "tsx", "backend/src/importers/importApprovedManualBatch.ts", `--file=${batchPath}`, "--apply"], {
        encoding: "utf8",
        env: { ...process.env, DOTENV_CONFIG_PATH: "/dev/null", DATABASE_URL: "postgres://fixture:fixture@127.0.0.1:1/fixture",
          PATH: `${folder}${delimiter}${process.env.PATH}` },
        timeout: 15_000
      });
    }
  };
}

test("blocks the whole mixed list if a later PDF does not match its approved hash", (t) => {
  const { pdfPath, run } = fixture(t);
  const result = run({
    "text.json": [{ ...metadata, pages: [{ pageNumber: 1, textContent: "Start the device." }] }],
    "pdf.json": [{ ...metadata, sourceUrl: "https://example.invalid/other", pdfPath, expectedSha256: "a".repeat(64) }]
  }, [
    { sourceName: "Text fixture", manifestPath: "text.json" },
    { sourceName: "PDF fixture", manifestPath: "pdf.json", kind: "pdf" }
  ]);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /pdf\.json.*source_hash_mismatch/);
  assert.doesNotMatch(result.stderr, /ECONNREFUSED/);
});

test("reports an OCR requirement before starting a mixed batch", (t) => {
  const { pdfPath, run } = fixture(t, { scanOnly: true });
  const result = run({
    "text.json": [{ ...metadata, pages: [{ pageNumber: 1, textContent: "Start the device." }] }],
    "scan.json": [{ ...metadata, sourceUrl: "https://example.invalid/scan", pdfPath, expectedSha256: pdfHash }]
  }, [
    { sourceName: "Text fixture", manifestPath: "text.json" },
    { sourceName: "Scanned fixture", manifestPath: "scan.json", kind: "pdf" }
  ]);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /scan\.json.*insufficient_text.*OCR/);
  assert.doesNotMatch(result.stderr, /ECONNREFUSED/);
});

test("rejects duplicate PDF bytes across distinct batch sources before opening the database", (t) => {
  const { pdfPath, run } = fixture(t);
  const result = run({
    "pdf.json": [{ ...metadata, pdfPath, expectedSha256: pdfHash }],
    "other.json": [{ ...metadata, sourceUrl: "https://example.invalid/other", pdfPath, expectedSha256: pdfHash }]
  }, [
    { sourceName: "PDF fixture", manifestPath: "pdf.json", kind: "pdf" },
    { sourceName: "Other fixture", manifestPath: "other.json", kind: "pdf" }
  ]);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /동일한 PDF 해시가 중복/);
  assert.doesNotMatch(result.stderr, /ECONNREFUSED/);
});

test("requires PDF preparation for a text manifest that supplies fileSha256", (t) => {
  const { run } = fixture(t);
  const result = run({ "text.json": [{ ...metadata, fileSha256: pdfHash,
    pages: [{ pageNumber: 1, textContent: "Start the device." }] }] },
  [{ sourceName: "Text fixture", manifestPath: "text.json" }]);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /kind를 pdf로 지정/);
  assert.doesNotMatch(result.stderr, /ECONNREFUSED/);
});

function webSnapshot(t) {
  mkdirSync(".local", { recursive: true });
  const folder = mkdtempSync(join(process.cwd(), ".local", "web-snapshot-test-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const file = join(folder, "source.html");
  const bytes = "<html><h1 id='start'>Start the device</h1></html>";
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  writeFileSync(file, bytes);
  const document = { sourceUrl: metadata.sourceUrl, localSnapshot: relative(process.cwd(), file), sha256 };
  const manual = {
    ...metadata,
    revisionMetadata: { sourceDocuments: [document], sourceDocumentSha256: sha256 },
    pages: [],
    sections: [{ sectionKey: "start", level: 1, ordinal: 0, title: "Start", metadata: { sourceUrl: `${metadata.sourceUrl}#start`, sourceDocumentSha256: sha256 } }],
    chunks: [{ sectionKey: "start", content: "Start the device." }]
  };
  return { file, document, manual };
}

test("checks a later review against its own bytes without changing the historical edition", async (t) => {
  const { file, manual, document } = webSnapshot(t);
  const review = { reviewedAt: "2027-01-01", documents: [document] };
  const original = { ...manual, revisionMetadata: { sourceAccessedAt: "2026-12-12", sourceReview: review } };
  const before = structuredClone(original);
  assert.equal(await verifySourceReview(original), 1);
  assert.deepEqual(original, before);
  await assert.rejects(verifySourceReview({ ...original, sourceUrl: "https://example.invalid/other" }), /대표 웹 원문/);
  writeFileSync(file, "changed");
  await assert.rejects(verifySourceReview(original), /SHA-256/);
});

test("validates declared web source bytes before opening the database", (t) => {
  const { run } = fixture(t);
  const { file, manual } = webSnapshot(t);
  const list = [{ sourceName: "Text fixture", manifestPath: "text.json" }];
  const valid = run({ "text.json": [manual] }, list);
  assert.equal(valid.status, 1, valid.stderr);
  assert.match(valid.stderr, /connect (?:ECONNREFUSED|EPERM)/);

  writeFileSync(file, "unapproved replacement");
  const changed = run({ "text.json": [manual] }, list);
  assert.equal(changed.status, 1, changed.stderr);
  assert.match(changed.stderr, /웹 원문 스냅샷 SHA-256/);
  assert.doesNotMatch(changed.stderr, /connect (?:ECONNREFUSED|EPERM)/);
});

test("rejects section provenance inconsistent with the declared web source", (t) => {
  const { run } = fixture(t);
  const { manual } = webSnapshot(t);
  manual.sections[0].metadata.sourceUrl = "https://example.invalid/unrecorded#start";
  const result = run({ "text.json": [manual] }, [{ sourceName: "Text fixture", manifestPath: "text.json" }]);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /설명서 구간의 웹 원문 URL 또는 SHA-256/);
  assert.doesNotMatch(result.stderr, /connect (?:ECONNREFUSED|EPERM)/);
});

test("rejects missing snapshots and local paths outside the evidence directory", (t) => {
  const { run, pdfPath } = fixture(t);
  const { file, document, manual } = webSnapshot(t);
  const list = [{ sourceName: "Text fixture", manifestPath: "text.json" }];
  document.localSnapshot = pdfPath;
  const outside = run({ "text.json": [manual] }, list);
  assert.equal(outside.status, 1, outside.stderr);
  assert.match(outside.stderr, /\.local 디렉토리 안의 상대 경로/);
  document.localSnapshot = relative(process.cwd(), `${file}.missing`);
  const missing = run({ "text.json": [manual] }, list);
  assert.equal(missing.status, 1, missing.stderr);
  assert.match(missing.stderr, /웹 원문 스냅샷을 읽지 못했습니다/);
  assert.doesNotMatch(missing.stderr, /connect (?:ECONNREFUSED|EPERM)/);
});

test("checks the web snapshot before an individual text import starts", (t) => {
  const { file, manual } = webSnapshot(t);
  const manifest = join(file, "..", "manual.json");
  writeFileSync(manifest, JSON.stringify([manual]));
  writeFileSync(file, "unapproved replacement");
  const result = spawnSync(process.execPath, ["--import", "tsx", "backend/src/importers/manualText.ts", `--file=${manifest}`, "--source=Text fixture", "--dry-run"], {
    encoding: "utf8",
    env: { ...process.env, DOTENV_CONFIG_PATH: "/dev/null", DATABASE_URL: "postgres://fixture:fixture@127.0.0.1:1/fixture" },
    timeout: 15_000
  });
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /웹 원문 스냅샷 SHA-256/);
  assert.doesNotMatch(result.stderr, /connect (?:ECONNREFUSED|EPERM)/);
});
