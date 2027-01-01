import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

const { pool } = require("../src/db.ts");
const { importManualTexts, manualTextSchema } = require("../src/importers/manualText.ts");

const sourceUrl = "https://example.com/manual.pdf";
const sourceName = "Example manuals";
const sourceSiteId = "example-source";

function mockIngestion(t) {
  const client = {
    query: t.mock.fn(async (sql) => {
      if (sql.includes("from categories")) return { rows: [{ id: "category" }] };
      if (sql.includes("insert into manuals")) return { rows: [{ id: "manual" }] };
      if (sql.includes("insert into manual_revisions")) return { rows: [{ id: "revision" }] };
      return { rows: [], rowCount: 0 };
    }),
    release() {}
  };
  t.mock.method(pool, "connect", async () => client);
  t.mock.method(pool, "query", async (sql, params) => {
    if (sql.includes("from source_sites")) {
      assert.deepEqual(params, [sourceName]);
      return { rows: [{ id: sourceSiteId, name: sourceName, rights_status: "licensed" }], rowCount: 1 };
    }
    return { rows: [{ id: "job" }], rowCount: 1 };
  });
  return client.query;
}

function exampleManual(rightsStatus) {
  return manualTextSchema.parse({
    title: "테스트 설명서",
    categorySlugPath: "computer",
    sourceUrl,
    rightsStatus,
    pages: [{ pageNumber: 1, textContent: "전원 버튼을 누릅니다." }]
  });
}

test("marks an imported candidate by both the registered source and the original URL", async (t) => {
  const query = mockIngestion(t);
  const result = await importManualTexts([exampleManual("licensed")], sourceName, false);
  const updates = query.mock.calls.filter(({ arguments: [sql] }) => sql.includes("update manual_import_candidates"));

  assert.equal(result.importedCount, 1);
  assert.equal(updates.length, 1);
  const [sql, params] = updates[0].arguments;
  assert.match(sql, /where source_manual_url = \$1\s+and source_site_id = \$4/);
  assert.deepEqual(params, [sourceUrl, "manual", "licensed", sourceSiteId]);
});

test("does not touch any candidate when a user-provided manual has no registered source", async (t) => {
  const query = mockIngestion(t);
  const result = await importManualTexts([exampleManual("user_provided")], undefined, false);

  assert.equal(result.importedCount, 1);
  assert.equal(query.mock.calls.some(({ arguments: [sql] }) => sql.includes("update manual_import_candidates")), false);
});
