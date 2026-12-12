import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

const digest = "a".repeat(64);
const model = "qwen3-embedding:0.6b";

function runWorker({ dryRun = false, force = false, rowCount = 0 } = {}) {
  const argv = ["--provider=local", "--manual-id=test-manual"];
  if (dryRun) argv.push("--dry-run");
  if (force) argv.push("--force");

  const prelude = `
    const assert = require("node:assert/strict");
    const { Pool } = require("pg");
    const argv = ${JSON.stringify(argv)};
    const dryRun = ${dryRun};
    const force = ${force};
    const rowCount = ${rowCount};
    let embeddingCalls = 0;
    globalThis.fetch = async (url, options) => {
      assert.equal(dryRun, false);
      const path = new URL(url).pathname;
      if (path === "/api/status") return Response.json({ cloud: { disabled: true } });
      if (path === "/api/tags") return Response.json({ models: [{ name: ${JSON.stringify(model)}, model: ${JSON.stringify(model)}, digest: ${JSON.stringify(digest)} }] });
      assert.equal(path, "/api/embed");
      assert.deepEqual(JSON.parse(options.body).input, ["테스트 설명서 청크"]);
      embeddingCalls++;
      return Response.json({ model: ${JSON.stringify(model)}, embeddings: [Array.from({ length: 1024 }, (_, index) => index === 0 ? 1 : 0)] });
    };
    Pool.prototype.query = async function (sql, params) {
      if (sql.includes("insert into import_jobs")) {
        const metadata = JSON.parse(params[0]);
        assert.equal(metadata.provider, "local");
        assert.ok(metadata.modelKey.includes(${JSON.stringify(digest)}));
        return { rows: [{ id: "job-1" }], rowCount: 1 };
      }
      if (sql.includes("from manual_chunks") && sql.includes("order by")) {
        assert.match(sql, /local_manual_embeddings/);
        assert.match(sql, /manuals\\.rights_status/);
        assert.match(sql, /manual_revisions\\.rights_status/);
        assert.doesNotMatch(sql, /allowExternalProcessing/);
        assert.equal(sql.includes("local_manual_embeddings.content_hash is distinct from manual_chunks.content_hash"), !force);
        assert.ok(params.includes("test-manual"));
        assert.deepEqual(params.find(Array.isArray), ["allowed", "licensed", "user_provided"]);
        return { rows: [{ id: "1", manualId: "test-manual", revisionId: "rev", contentHash: "hash-1", embeddingContent: "테스트 설명서 청크" }], rowCount: 1 };
      }
      if (sql.includes("insert into local_manual_embeddings")) {
        assert.equal(dryRun, false);
        assert.match(sql, /manual_chunks\\.content_hash\\s*=/);
        assert.match(sql, /for share/);
        assert.ok(params.includes("hash-1"));
        assert.ok(params.includes(force));
        return { rows: [], rowCount };
      }
      if (sql.includes("update import_jobs")) {
        assert.equal(params[1], "succeeded", params[4]);
        assert.equal(embeddingCalls, dryRun ? 0 : 1);
        assert.equal(params[2], dryRun ? 0 : rowCount);
        assert.equal(params[3], dryRun ? 1 : 1 - rowCount);
        return { rows: [], rowCount: 1 };
      }
      throw new Error("Unexpected SQL: " + sql);
    };
    process.argv = [process.execPath, "embedManualChunks.ts", ...argv];
    require("./backend/src/importers/embedManualChunks.ts");
  `;

  return spawnSync(process.execPath, ["--import", "tsx", "--eval", prelude], {
    encoding: "utf8",
    env: {
      ...process.env,
      DOTENV_CONFIG_PATH: "/dev/null",
      NODE_ENV: "development",
      DATABASE_URL: "",
      PGPORT: "1",
      GEMINI_API_KEY: "",
      LOCAL_EMBEDDING_MODEL: model,
      LOCAL_EMBEDDING_DIGEST: digest
    },
    timeout: 10_000
  });
}

test("local embedding dry run selects allowed missing vectors without calling the model", () => {
  const result = runWorker({ dryRun: true });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).pendingChunkCount, 1);
});

test("local embedding reports an unchanged or deleted candidate as skipped", () => {
  const result = runWorker();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).embeddedChunkCount, 0);
});

test("local embedding can force a fresh vector while preserving existing provider state", () => {
  const result = runWorker({ force: true, rowCount: 1 });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).embeddedChunkCount, 1);
});
