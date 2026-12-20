import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";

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
