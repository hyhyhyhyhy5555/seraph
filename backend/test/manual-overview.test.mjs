import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

const attribution = { creator: "제작자", licenseName: "CC BY-SA 4.0", licenseUrl: "https://example.test/license" };
const manual = {
  id: "f2919534-329a-40be-b182-6880b1704ade",
  title: "샘플 설명서",
  modelName: "샘플",
  rightsStatus: "licensed",
  ingestionStatus: "processing",
  sourceUrl: "https://example.test/manual"
};
const revision = {
  id: "abaea5f0-4b61-4133-b019-c346cbe8fbd8",
  versionLabel: "개정판",
  softwareVersion: "iOS 7.1",
  languageCode: "ko",
  pageCount: 40,
  sourceUrl: "https://example.test/revision",
  pdfUrl: "https://example.test/revision.pdf",
  attribution,
  rightsStatus: "licensed",
  ingestionStatus: "parsed",
  hasChunks: true
};

function getOverview(nodeEnv, fixtureManual, fixtureRevisions) {
  const script = `
    const assert = require("node:assert/strict");
    const { Pool } = require("pg");
    const express = require("express");
    const manual = ${JSON.stringify(fixtureManual)};
    const revisions = ${JSON.stringify(fixtureRevisions)};
    let handler;
    const get = express.application.get;
    express.application.get = function (path, ...handlers) {
      if (path === "/api/manuals/:id/overview") handler = handlers[0];
      return get.call(this, path, ...handlers);
    };
    express.application.listen = () => ({});
    Pool.prototype.query = async (sql, params) => {
      assert.deepEqual(params, [manual.id]);
      if (sql.includes("from manuals")) return { rows: [manual] };
      assert.match(sql, /software_version as "softwareVersion"/);
      assert.match(sql, /from manual_revisions/);
      return { rows: revisions };
    };
    require("./backend/src/server.ts");
    assert.equal(typeof handler, "function");
    handler({ params: { id: manual.id } }, { json: (result) => console.log(JSON.stringify(result.data)) }, (error) => {
      console.error(error);
      process.exitCode = 1;
    });
  `;
  const result = spawnSync(process.execPath, ["--import", "tsx", "--eval", script], {
    encoding: "utf8",
    timeout: 10_000,
    env: {
      ...process.env,
      DOTENV_CONFIG_PATH: "/dev/null",
      NODE_ENV: nodeEnv,
      CORS_ORIGINS: "https://example.test",
      DATABASE_URL: "postgresql://test@127.0.0.1:1/test",
      GEMINI_API_KEY: "",
      LOCAL_EMBEDDING_MODEL: "",
      LOCAL_EMBEDDING_DIGEST: ""
    }
  });
  assert.equal(result.status, 0, result.stderr || result.error?.message);
  return JSON.parse(result.stdout);
}

test("overview reports each revision's query eligibility and propagates the highest aggregate readiness", () => {
  const pending = { ...revision, ingestionStatus: "embedding" };
  const unknown = { ...revision, rightsStatus: "unknown" };
  const empty = { ...revision, ingestionStatus: "ready", hasChunks: false };
  const data = getOverview("production", manual, [revision, pending, unknown, empty]);
  assert.equal(data.aiStatus, "ready");
  assert.deepEqual(data.revisions.map(({ aiStatus }) => aiStatus), ["ready", "pending", "unavailable", "unavailable"]);
  assert.equal(data.revisions[0].softwareVersion, revision.softwareVersion);
  assert.equal(data.sourceUrl, null);
  assert.equal(data.revisions[0].sourceUrl, revision.sourceUrl);
  assert.deepEqual(data.revisions[0].attribution, attribution);
  assert.equal(data.revisions[2].sourceUrl, null);
  assert.equal(data.revisions[2].attribution, null);
  assert.equal(getOverview("production", manual, [pending, empty]).aiStatus, "pending");
  assert.equal(getOverview("production", manual, [unknown, empty]).aiStatus, "unavailable");
});

test("developer-only manuals can use chat while their links stay private", () => {
  const uploadedManual = { ...manual, rightsStatus: "user_provided" };
  const uploadedRevision = { ...revision, rightsStatus: "user_provided" };
  for (const [environment, expected] of [["development", "ready"], ["production", "unavailable"]]) {
    const data = getOverview(environment, uploadedManual, [uploadedRevision]);
    assert.equal(data.aiStatus, expected);
    assert.equal(data.revisions[0].aiStatus, expected);
    assert.equal(data.revisions[0].sourceUrl, null);
    assert.equal(data.revisions[0].pdfUrl, null);
    assert.equal(data.revisions[0].attribution, null);
  }
});

test("parent rights apply to every revision and unparsed manuals remain pending", () => {
  const blocked = getOverview("production", { ...manual, rightsStatus: "blocked" }, [revision]);
  assert.equal(blocked.aiStatus, "unavailable");
  assert.equal(blocked.revisions[0].aiStatus, "unavailable");
  assert.equal(blocked.revisions[0].sourceUrl, null);
  assert.equal(blocked.revisions[0].pdfUrl, null);
  assert.equal(blocked.revisions[0].attribution, null);
  const pending = getOverview("production", manual, []);
  assert.equal(pending.aiStatus, "pending");
  assert.equal(pending.sourceUrl, manual.sourceUrl);
});
