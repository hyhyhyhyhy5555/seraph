import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

const { pool } = require("../src/db.ts");
const {
  importApprovedRevision,
  inspectApprovedRevision,
  manualTextSchema
} = require("../src/importers/manualText.ts");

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

const pdfManual = manualTextSchema.parse({ ...manual, fileSha256: "c".repeat(64) });

function mockDatabase(t, { candidateRights, hashOwner } = {}) {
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
    } else if (sql.includes("from manual_revisions") && sql.includes("where file_sha256 = $1")) {
      row = hashOwner ?? (revision?.file_sha256 === params[0] ? revision : undefined);
    } else if (sql.includes("from manual_revisions")) {
      row = revision && revision.manual_id === params[0] && revision.revision_key === params[1] &&
        revision.language_code === params[2] ? revision : undefined;
    } else if (sql.includes("insert into manuals")) {
      row = parent = { id: "manual", category_id: "category", rights_status: "licensed" };
    } else if (sql.includes("insert into manual_revisions")) {
      assert.doesNotMatch(sql, /on conflict/i);
      row = revision = {
        id: "revision",
        rights_status: "licensed",
        source_url: params[5],
        manual_id: params[0],
        revision_key: params[1],
        language_code: params[4],
        file_sha256: params[10],
        fingerprint: JSON.parse(params[18]).batchManifestSha256,
        chunk_count: 1
      };
    }
    return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
  }

  return {
    connect,
    previewQueries: () => preview.mock.calls.map(({ arguments: [sql] }) => sql),
    transactionQueries: () => client.query.mock.calls.map(({ arguments: [sql] }) => sql),
    transactionCalls: () => client.query.mock.calls.map(({ arguments: [sql, params] }) => ({ sql, params })),
    changeRevision: (changes) => Object.assign(revision, changes)
  };
}

const mutations = /\b(insert into|update \w+\s+set|delete from)\b/i;

test("previews a new approved revision without writes or row locks", async (t) => {
  const { connect, previewQueries } = mockDatabase(t);
  assert.deepEqual(await inspectApprovedRevision(sourceName, manual, fingerprint), {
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
  const imported = await importApprovedRevision(sourceName, manual, fingerprint);
  assert.deepEqual(imported, { action: "import", revisionId: "revision", plannedChunks: 1 });
  const initial = transactionQueries();
  assert.equal(initial.filter((sql) => /insert into import_jobs/i.test(sql)).length, 1);
  assert.equal(initial.some((sql) => /delete from/i.test(sql)), false);
  assert.equal(initial.some((sql) => /pg_advisory_xact_lock/i.test(sql)), true);

  assert.deepEqual(await importApprovedRevision(sourceName, manual, fingerprint), {
    ...imported, action: "reuse"
  });
  await assert.rejects(
    importApprovedRevision(sourceName, manual, "b".repeat(64)),
    /missing or different batch fingerprint/
  );
  assert.equal(transactionQueries().slice(initial.length).some((sql) => mutations.test(sql)), false);
  assert.equal(transactionQueries().at(-1), "rollback");
});

test("blocks a known candidate whose approval was withdrawn", async (t) => {
  const { transactionQueries } = mockDatabase(t, { candidateRights: "blocked" });
  await assert.rejects(inspectApprovedRevision(sourceName, manual, fingerprint), /candidate.*approved rights/);
  await assert.rejects(importApprovedRevision(sourceName, manual, fingerprint), /candidate.*approved rights/);
  assert.equal(transactionQueries().some((sql) => mutations.test(sql)), false);
});


test("checks and stores an approved PDF hash without rewriting its existing revision", async (t) => {
  const { transactionQueries, transactionCalls, previewQueries, changeRevision } = mockDatabase(t);
  assert.deepEqual(await inspectApprovedRevision(sourceName, pdfManual, fingerprint), { action: "import", plannedChunks: 1 });
  assert.ok(previewQueries().some((sql) => /where file_sha256 = \$1/.test(sql)));
  assert.ok(previewQueries().every((sql) => !mutations.test(sql) && !sql.includes("advisory")));

  const imported = await importApprovedRevision(sourceName, pdfManual, fingerprint);
  const initial = transactionQueries();
  assert.deepEqual(imported, { action: "import", revisionId: "revision", plannedChunks: 1 });
  assert.deepEqual(transactionCalls().filter(({ sql }) => sql.includes("pg_advisory_xact_lock")).map(({ params }) => params), [
    [sourceUrl], [`pdf-sha256:${pdfManual.fileSha256}`]
  ]);
  const audit = transactionCalls().find(({ sql }) => sql.includes("insert into import_jobs"));
  assert.equal(JSON.parse(audit.params[2]).importer, "manual-pdf-batch");
  assert.equal(initial.some((sql) => /delete from/i.test(sql)), false);
  assert.equal(initial.filter((sql) => /update manual_revisions/i.test(sql)).length, 1);
  assert.doesNotMatch(initial.find((sql) => /update manual_revisions/i.test(sql)), /file_sha256|metadata\s*=/i);
  assert.deepEqual(await inspectApprovedRevision(sourceName, pdfManual, fingerprint), { ...imported, action: "reuse" });
  assert.deepEqual(await importApprovedRevision(sourceName, pdfManual, fingerprint), { ...imported, action: "reuse" });

  for (const changed of [
    { ...pdfManual, revisionKey: "2027" },
    { ...pdfManual, languageCode: "en" }
  ]) {
    await assert.rejects(inspectApprovedRevision(sourceName, changed, fingerprint), /PDF hash already belongs/);
    await assert.rejects(importApprovedRevision(sourceName, changed, fingerprint), /PDF hash already belongs/);
  }
  await assert.rejects(importApprovedRevision(sourceName, { ...pdfManual, fileSha256: "d".repeat(64) }, fingerprint), /different PDF identity/);
  await assert.rejects(importApprovedRevision(sourceName, pdfManual, "b".repeat(64)), /different batch fingerprint/);
  changeRevision({ chunk_count: 0 });
  await assert.rejects(importApprovedRevision(sourceName, pdfManual, fingerprint), /expected search chunks/);
  assert.ok(transactionQueries().slice(initial.length).every((sql) => !mutations.test(sql)));
});

test("rejects a PDF hash already used by another source before a new parent can be created", async (t) => {
  const { transactionQueries } = mockDatabase(t, { hashOwner: {
    manual_id: "different-manual", revision_key: pdfManual.revisionKey,
    language_code: pdfManual.languageCode, source_url: "https://example.test/other"
  } });
  await assert.rejects(inspectApprovedRevision(sourceName, pdfManual, fingerprint), /PDF hash already belongs/);
  await assert.rejects(importApprovedRevision(sourceName, pdfManual, fingerprint), /PDF hash already belongs/);
  assert.ok(transactionQueries().every((sql) => !mutations.test(sql)));
  assert.equal(transactionQueries().at(-1), "rollback");
});
