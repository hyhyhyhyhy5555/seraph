import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

const id = "f2919534-329a-40be-b182-6880b1704ade";
const revisionId = "abaea5f0-4b61-4133-b019-c346cbe8fbd8";
const publishedLinks = {
  sourceUrl: "https://example.test/guide",
  pdfUrl: "https://example.test/guide.pdf",
  sectionUrl: "https://example.test/guide#startup",
  attribution: { creator: "Maker", licenseName: "CC BY-SA 4.0", licenseUrl: "https://example.test/license" }
};
const evidence = {
  ...publishedLinks,
  chunkId: "ch1",
  manualId: id,
  revisionId,
  title: "Sample product",
  content: "Hold the button to start the product.",
  score: 1,
  manualRightsStatus: "licensed",
  revisionRightsStatus: "allowed",
  localOnly: true
};

function runRoute({ route, rows, hybrid = false, environment = "development" }) {
  const script = String.raw`
    const assert = require("node:assert/strict");
    const Module = require("node:module");
    const express = require("express");
    const { Pool } = require("pg");
    const { route, rows, hybrid, environment } = ${JSON.stringify({ route, rows, hybrid, environment })};
    const manualId = ${JSON.stringify(id)};
    const revisionId = ${JSON.stringify(revisionId)};
    let handler;
    for (const method of ["get", "post"]) {
      const register = express.application[method];
      express.application[method] = function (path, ...handlers) {
        if (path === route) handler = handlers.at(-1);
        return register.call(this, path, ...handlers);
      };
    }
    express.application.listen = () => ({});

    const load = Module._load;
    Module._load = function (path, ...args) {
      if (path === "./localEmbeddings") return {
        getLocalEmbeddingProfile: () => hybrid ? "test-profile" : undefined,
        createLocalEmbeddings: async () => [Array(1024).fill(0.1)]
      };
      return load.call(this, path, ...args);
    };

    Pool.prototype.query = async (sql, params) => {
      if (sql.includes("insert into chat_sessions")) return { rows: [{ id: manualId }] };
      if (sql.includes("insert into chat_messages")) return { rows: [{ id: manualId }] };
      if (route === "/api/manuals") {
        assert.match(sql, /exists \(select 1 from manual_revisions where manual_id = manuals.id\) as "hasRevisions"/);
        assert.match(sql, /order by manuals.updated_at desc, manuals.title asc/);
        return { rows };
      }

      assert.match(sql, hybrid ? /with eligible as/ : /with ranked_chunks as/);
      assert.match(sql, /manual_revisions\.manual_id = manual_chunks\.manual_id/);
      assert.doesNotMatch(sql, /manuals\.(source_url|pdf_url)/);
      assert.match(sql, /manuals\.rights_status = any/);
      assert.match(sql, /manual_revisions\.rights_status = any/);
      assert.match(sql, /"manualRightsStatus"/);
      assert.match(sql, /"revisionRightsStatus"/);
      const rights = params[hybrid ? 7 : 6];
      assert.deepEqual(rights, environment === "development" ? ["allowed", "licensed", "user_provided"] : ["allowed", "licensed"]);
      return { rows: rows.filter((row) => rights.includes(row.manualRightsStatus) && rights.includes(row.revisionRightsStatus)) };
    };

    require("./backend/src/server.ts");
    assert.equal(typeof handler, "function");
    handler({ query: {}, body: { question: "How do I start it?", manualId, revisionId } },
      { set() {}, status() { return this; }, json: (result) => console.log(JSON.stringify(result.data)) },
      (error) => { console.error(error); process.exitCode = 1; });
  `;
  const result = spawnSync(process.execPath, ["--import", "tsx", "--eval", script], {
    encoding: "utf8",
    timeout: 10_000,
    env: {
      ...process.env,
      DOTENV_CONFIG_PATH: "/dev/null",
      NODE_ENV: environment,
      CORS_ORIGINS: "https://example.test",
      DATABASE_URL: "postgresql://test@127.0.0.1:1/test",
      GEMINI_API_KEY: "",
      LOCAL_EMBEDDING_MODEL: "",
      LOCAL_EMBEDDING_DIGEST: "",
      LOCAL_GENERATION_MODEL: ""
    }
  });
  assert.equal(result.status, 0, result.stderr || result.error?.message);
  return JSON.parse(result.stdout);
}

test("catalog keeps metadata and shows only approved parent links without revisions", () => {
  const row = {
    title: "Example manual",
    sourceUrl: publishedLinks.sourceUrl,
    pdfUrl: publishedLinks.pdfUrl,
    rightsStatus: "licensed",
    hasRevisions: false
  };
  const rows = [row, { ...row, hasRevisions: true }, { ...row, rightsStatus: "blocked" },
    { ...row, rightsStatus: "unknown" }, { ...row, rightsStatus: "user_provided" },
    { ...row, sourceUrl: "file:///example", pdfUrl: "https://example-user@example.test/guide.pdf" }];
  const result = runRoute({ route: "/api/manuals", rows });
  assert.deepEqual(result.map((entry) => entry.rightsStatus), rows.map((entry) => entry.rightsStatus));
  assert.equal(result[0].sourceUrl, row.sourceUrl);
  assert.equal(result[0].pdfUrl, row.pdfUrl);
  for (const entry of result.slice(1)) {
    assert.equal(entry.sourceUrl, null);
    assert.equal(entry.pdfUrl, null);
  }
  assert.ok(result.every((entry) => entry.title === row.title && !Object.hasOwn(entry, "hasRevisions")));
});

for (const hybrid of [false, true]) {
  test(`${hybrid ? "hybrid" : "lexical"} RAG exposes only approved and safe revision links`, () => {
    const rows = [
      evidence,
      { ...evidence, sourceUrl: null, pdfUrl: null },
      { ...evidence, sourceUrl: "invalid-url", pdfUrl: "https://example-user@example.test/manual.pdf", sectionUrl: "file:///example" },
      { ...evidence, manualRightsStatus: "user_provided" },
      { ...evidence, revisionRightsStatus: "user_provided" },
      { ...evidence, revisionRightsStatus: "blocked" }
    ];
    const result = runRoute({ route: "/api/rag/search", rows, hybrid }).evidence;
    assert.equal(result.length, 5);
    for (const [key, expected] of Object.entries(publishedLinks)) assert.deepEqual(result[0][key], expected);
    assert.equal(result[1].sourceUrl, null);
    assert.equal(result[1].pdfUrl, null);
    assert.equal(result[1].sectionUrl, publishedLinks.sectionUrl);
    for (const entry of result.slice(2)) {
      assert.equal(entry.sourceUrl, null);
      assert.equal(entry.pdfUrl, null);
      assert.equal(entry.sectionUrl, null);
    }
    assert.ok(result.slice(3).every((entry) => entry.attribution === null));
    assert.ok(result.every((entry) => entry.content === evidence.content && !Object.hasOwn(entry, "manualRightsStatus") && !Object.hasOwn(entry, "revisionRightsStatus")));
  });
}

test("production excludes uploaded evidence and chat citations use the same link boundary", () => {
  const upload = { ...evidence, manualRightsStatus: "user_provided" };
  const production = runRoute({ route: "/api/rag/search", rows: [upload], environment: "production" });
  assert.deepEqual(production.evidence, []);
  const answer = runRoute({ route: "/api/chat/ask", rows: [upload] });
  assert.equal(answer.citations.length, 1);
  for (const key of Object.keys(publishedLinks)) assert.equal(answer.citations[0][key], null);
  assert.equal(answer.citations[0].excerpt, evidence.content);
});
