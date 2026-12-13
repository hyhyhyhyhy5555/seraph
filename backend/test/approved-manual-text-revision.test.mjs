import assert from "node:assert/strict";
import { test } from "node:test";

import { pool } from "../src/db.ts";
import {
  importApprovedTextRevision,
  inspectApprovedTextRevision,
  manualTextSchema
} from "../src/importers/manualText.ts";

const sourceName = "Example manuals";
const sourceUrl = "https://example.test/manual";
const fingerprint = "a".repeat(64);
const manual = manualTextSchema.parse({
  title: "테스트 설명서",
  categorySlugPath: "computer",
  sourceUrl,
  revisionKey: "2026",
  rightsStatus: "licensed",
  pages: [{ pageNumber: 1, textContent: "전원 버튼을 누릅니다." }]
});

function mockDatabase(t, { candidateRights } = {}) {
  let parent;
  let revision;
  const client = {
    query: t.mock.fn(async (sql, params) => respond(sql, params)),
    release() {}
  };
  const connect = t.mock.method(pool, "connect", async () => client);
  const preview = t.mock.method(pool, "query", async (sql, params) => respond(sql, params));

  function respond(sql, params) {
    let row;
    if (sql.includes("from source_sites")) {
      row = { id: "source", base_url: sourceUrl, rights_status: "licensed", import_policy: "licensed_full_text" };
    } else if (sql.includes("from categories")) {
      row = { id: "category" };
    } else if (sql.includes("from manuals")) {
      row = parent;
    } else if (sql.includes("from manual_import_candidates") && candidateRights) {
      row = { rights_status: candidateRights, candidate_status: "mapped" };
    } else if (sql.includes("from manual_revisions")) {
      row = revision;
    } else if (sql.includes("insert into manuals")) {
      row = parent = { id: "manual", category_id: "category", rights_status: "licensed" };
    } else if (sql.includes("insert into manual_revisions")) {
      assert.doesNotMatch(sql, /on conflict/i);
      row = revision = {
        id: "revision",
        rights_status: "licensed",
        source_url: sourceUrl,
        fingerprint: JSON.parse(params[18]).batchManifestSha256,
        chunk_count: 1
      };
    }
    return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
  }

  return {
    connect,
    previewQueries: () => preview.mock.calls.map(({ arguments: [sql] }) => sql),
    transactionQueries: () => client.query.mock.calls.map(({ arguments: [sql] }) => sql)
  };
}

const mutations = /\b(insert into|update \w+\s+set|delete from)\b/i;

test("previews a new approved revision without writes or row locks", async (t) => {
  const { connect, previewQueries } = mockDatabase(t);
  assert.deepEqual(await inspectApprovedTextRevision(sourceName, manual, fingerprint), {
    action: "import", plannedChunks: 1
  });
  assert.equal(connect.mock.callCount(), 0);
  assert.ok(previewQueries().length > 0);
  for (const sql of previewQueries()) {
    assert.doesNotMatch(sql, mutations);
    assert.doesNotMatch(sql, /for (share|update|no key update)|advisory/i);
  }
});

test("reuses the same revision without mutations and refuses a changed fingerprint", async (t) => {
  const { transactionQueries } = mockDatabase(t);
  const imported = await importApprovedTextRevision(sourceName, manual, fingerprint);
  assert.deepEqual(imported, { action: "import", revisionId: "revision", plannedChunks: 1 });
  const initial = transactionQueries();
  assert.equal(initial.filter((sql) => /insert into import_jobs/i.test(sql)).length, 1);
  assert.equal(initial.some((sql) => /delete from/i.test(sql)), false);
  assert.equal(initial.some((sql) => /pg_advisory_xact_lock/i.test(sql)), true);

  assert.deepEqual(await importApprovedTextRevision(sourceName, manual, fingerprint), {
    ...imported, action: "reuse"
  });
  await assert.rejects(
    importApprovedTextRevision(sourceName, manual, "b".repeat(64)),
    /missing or different batch fingerprint/
  );
  assert.equal(transactionQueries().slice(initial.length).some((sql) => mutations.test(sql)), false);
  assert.equal(transactionQueries().at(-1), "rollback");
});

test("blocks a known candidate whose approval was withdrawn", async (t) => {
  const { transactionQueries } = mockDatabase(t, { candidateRights: "blocked" });
  await assert.rejects(inspectApprovedTextRevision(sourceName, manual, fingerprint), /candidate.*approved rights/);
  await assert.rejects(importApprovedTextRevision(sourceName, manual, fingerprint), /candidate.*approved rights/);
  assert.equal(transactionQueries().some((sql) => mutations.test(sql)), false);
});
