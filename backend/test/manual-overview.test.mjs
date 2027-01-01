import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { modelKeySql } from "../src/modelIdentity.ts";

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
  hasChunks: true,
  questionTopics: ["필터 청소", "전원 연결"]
};

function requestOverview(nodeEnv, fixtureManual, fixtureRevisions, requestQuery = {}, currentParentRights = fixtureManual.rightsStatus) {
  const script = String.raw`
    const assert = require("node:assert/strict");
    const { Pool } = require("pg");
    const { modelKey } = require("./backend/src/modelIdentity.ts");
    const express = require("express");
    const manual = ${JSON.stringify(fixtureManual)};
    const revisions = ${JSON.stringify(fixtureRevisions)};
    const requestQuery = ${JSON.stringify(requestQuery)};
    const currentParentRights = ${JSON.stringify(currentParentRights)};
    const rights = process.env.NODE_ENV === "development"
      ? ["allowed", "licensed", "user_provided"]
      : ["allowed", "licensed"];
    const calls = [];
    let handler;
    const get = express.application.get;
    express.application.get = function (path, ...handlers) {
      if (path === "/api/manuals/:id/overview") handler = handlers[0];
      return get.call(this, path, ...handlers);
    };
    express.application.listen = () => ({});
    Pool.prototype.query = async (sql, params) => {
      calls.push(params);
      if (sql.includes("chatModelOptions")) {
        assert.deepEqual(params, [manual.id, rights, ["parsed", "ready"]]);
        assert.match(sql, /manuals\.rights_status = any\(\$2::text\[\]\)/);
        assert.match(sql, /revision\.rights_status = any\(\$2::text\[\]\)/);
        assert.match(sql, /revision\.ingestion_status = any\(\$3::text\[\]\)/);
        assert.match(sql, /manual_chunks\.manual_id = revision\.manual_id and manual_chunks\.revision_id = revision\.id/);
        assert.match(sql, /applicable\.revision_id = revision\.id/);
        assert.ok(sql.includes(${JSON.stringify(`${modelKeySql("applicable.model_name")} = ${modelKeySql("(candidate.value #>> '{}')")}`)}));
        assert.match(sql, /jsonb_typeof\(revision\.metadata -> 'chatModelOptions'\) = 'array'/);
        assert.match(sql, /jsonb_typeof\(candidate\.value\) = 'string'/);
        assert.match(sql, /order by revision\.created_at desc, revision\.id asc, candidate\.ordinal/);
        if (!rights.includes(currentParentRights)) return { rows: [] };
        return {
          rows: revisions.flatMap(({ aliases = [], chatModelOptions, rightsStatus, ingestionStatus, hasChunks }) => {
            if (!Array.isArray(chatModelOptions) || !rights.includes(rightsStatus) ||
              !["parsed", "ready"].includes(ingestionStatus) || !hasChunks) return [];
            return chatModelOptions.flatMap((option) => {
              if (typeof option !== "string") return [];
              const modelName = aliases.find((alias) => modelKey(alias) === modelKey(option));
              return modelName === undefined ? [] : [{ modelName }];
            });
          })
        };
      }
      if (!sql.includes("from manual_revisions")) {
        assert.match(sql, /from manuals/);
        assert.deepEqual(params, [manual.id]);
        return { rows: [manual] };
      }
      assert.match(sql, /software_version as "softwareVersion"/);
      assert.match(sql, /from manual_revisions/);
      const alias = requestQuery.modelAlias?.trim();
      assert.equal(params[0], manual.id);
      if (alias) {
        assert.deepEqual(params, [manual.id, alias, rights]);
        assert.match(sql, /applicable\.revision_id = manual_revisions\.id/);
        assert.ok(sql.includes(${JSON.stringify(`${modelKeySql("applicable.model_name")} = ${modelKeySql("$2")}`)}));
        assert.match(sql, /manual_revisions\.rights_status = any\(\$3::text\[\]\)/);
        assert.match(sql, /manuals\.id = \$1 and manuals\.rights_status = any\(\$3::text\[\]\)/);
        if (!rights.includes(currentParentRights)) return { rows: [] };
      }
      const rows = revisions.flatMap(({ aliases = [], ...revision }) => {
        if (!alias) return [{ ...revision, matchedModelName: null }];
        const matchedModelName = aliases.find((name) => modelKey(name) === modelKey(alias));
        return matchedModelName && rights.includes(revision.rightsStatus) ? [{ ...revision, matchedModelName }] : [];
      });
      return { rows };
    };
    require("./backend/src/server.ts");
    assert.equal(typeof handler, "function");
    let status = 200;
    handler({ params: { id: manual.id }, query: requestQuery }, {
      status(code) { status = code; return this; },
      json: (body) => console.log(JSON.stringify({ status, body, calls }))
    }, (error) => {
      if (error.issues) {
        console.log(JSON.stringify({ issues: error.issues, calls }));
        return;
      }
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

function getOverview(...args) {
  const result = requestOverview(...args);
  assert.equal(result.status, 200);
  return result.body.data;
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
  assert.deepEqual(data.revisions[0].questionTopics, revision.questionTopics);
  assert.ok(data.revisions.slice(1).every((item) => item.questionTopics === undefined));
  assert.equal(data.revisions[2].sourceUrl, null);
  assert.equal(data.revisions[2].attribution, null);
  assert.equal(getOverview("production", manual, [pending, empty]).aiStatus, "pending");
  assert.equal(getOverview("production", manual, [unknown, empty]).aiStatus, "unavailable");
});

test("marks only a ready edition whose registered names identify the same primary model", () => {
  const product = { ...manual, modelName: "SXCO-56", manufacturer: { name: "Hoffman" } };
  const names = ["SXCO-56", "Hoffman SXCO-56"];
  const data = getOverview("production", product, [
    { ...revision, applicableModels: names },
    { ...revision, id: "shared", applicableModels: [...names, "SXCO-58"] },
    { ...revision, id: "unverified", applicableModels: [] },
    { ...revision, id: "blocked", applicableModels: names, rightsStatus: "blocked" }
  ]);
  assert.deepEqual(data.revisions.map((item) => item.singleModel), [true, undefined, undefined, undefined]);
  assert.ok(data.revisions.every((item) => !("applicableModels" in item)));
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
    assert.equal(data.revisions[0].questionTopics, undefined);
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

test("an exact alias returns permitted matching revisions and their scoped readiness", () => {
  const pending = { ...revision, id: "pending", aliases: ["Model 500+"], ingestionStatus: "pending", hasChunks: false };
  const otherReady = { ...revision, aliases: ["Model 500"] };
  const blocked = { ...revision, aliases: ["Model 500+"], rightsStatus: "blocked" };
  const data = getOverview("production", manual, [pending, otherReady, blocked], { modelAlias: "  model 500+  " });
  assert.equal(data.matchedModelName, "Model 500+");
  assert.deepEqual(data.revisions.map(({ id }) => id), [pending.id]);
  assert.equal(data.aiStatus, "pending");
  assert.equal(data.revisions[0].aiStatus, "pending");
  assert.equal(data.sourceUrl, null);
  assert.equal(data.pdfUrl, null);
  assert.deepEqual(data.revisions[0].attribution, attribution);

  const unscoped = getOverview("production", manual, [pending, otherReady, blocked]);
  assert.equal("matchedModelName" in unscoped, false);
  assert.equal(unscoped.aiStatus, "ready");
  assert.equal(unscoped.revisions.length, 3);
});

test("overview lists only curated aliases on ready revisions and keeps all options on a scoped view", () => {
  const latest = {
    ...revision,
    aliases: ["Slate 10", "Slate 7", "Search synonym", "x".repeat(161)],
    chatModelOptions: ["Slate 7", "Unregistered", { name: "Search synonym" }, "Slate 10", "x".repeat(161)]
  };
  const revisions = [
    latest,
    { ...revision, id: "older", aliases: ["Slate 5", "ＳＬＡＴＥ ７"], chatModelOptions: ["ＳＬＡＴＥ ７", "Slate 5"] },
    { ...revision, id: "missing-metadata", aliases: ["Search only"] },
    { ...revision, id: "bad-metadata", aliases: ["Not a list"], chatModelOptions: "Not a list" },
    { ...revision, id: "pending", aliases: ["Pending"], chatModelOptions: ["Pending"], ingestionStatus: "embedding" },
    { ...revision, id: "empty", aliases: ["Empty"], chatModelOptions: ["Empty"], hasChunks: false },
    { ...revision, id: "private", aliases: ["Private"], chatModelOptions: ["Private"], rightsStatus: "user_provided" },
    { ...revision, id: "blocked", aliases: ["Blocked"], chatModelOptions: ["Blocked"], rightsStatus: "blocked" }
  ];
  const productionOptions = ["Slate 7", "Slate 10", "Slate 5"];
  const unscoped = getOverview("production", manual, revisions);
  assert.deepEqual(unscoped.modelOptions, productionOptions);
  assert.equal(unscoped.revisions.length, revisions.length);
  assert.ok(unscoped.revisions.every((row) => !("chatModelOptions" in row)));

  const scoped = getOverview("production", manual, revisions, { modelAlias: "Slate 5" });
  assert.equal(scoped.matchedModelName, "Slate 5");
  assert.deepEqual(scoped.revisions.map(({ id }) => id), ["older"]);
  assert.deepEqual(scoped.modelOptions, productionOptions);

  assert.deepEqual(getOverview("development", manual, revisions).modelOptions, [...productionOptions, "Private"]);
  assert.deepEqual(getOverview("production", { ...manual, rightsStatus: "blocked" }, revisions).modelOptions, []);
  const revoked = requestOverview("production", manual, revisions, {}, "blocked");
  assert.deepEqual(revoked.body.data.modelOptions, []);
});

test("an unmatched or restricted alias cannot fall back to the parent manual", () => {
  const scoped = { ...revision, aliases: ["Model 500+"] };
  const options = { modelAlias: "Model 500+" };
  const scenarios = [
    [manual, [scoped], { modelAlias: "Model 500" }],
    [manual, [{ ...scoped, rightsStatus: "blocked" }]],
    [manual, [{ ...scoped, rightsStatus: "user_provided" }]],
    [{ ...manual, rightsStatus: "blocked" }, [scoped]],
    [manual, []]
  ];
  for (const [parent, revisions, query = options] of scenarios) {
    const result = requestOverview("production", parent, revisions, query);
    assert.equal(result.status, 404);
    assert.deepEqual(result.body, { error: "Manual not found" });
    if (parent.rightsStatus === "blocked") assert.equal(result.calls.length, 1);
  }

  const revoked = requestOverview("production", manual, [scoped], options, "blocked");
  assert.equal(revoked.calls.length, 2);
  assert.equal(revoked.status, 404);
  assert.deepEqual(revoked.body, { error: "Manual not found" });

  const uploadedManual = { ...manual, rightsStatus: "user_provided" };
  const uploadedRevision = { ...scoped, rightsStatus: "user_provided" };
  const local = getOverview("development", uploadedManual, [uploadedRevision], options);
  assert.equal(local.aiStatus, "ready");
  assert.equal(local.revisions[0].sourceUrl, null);
  assert.equal(local.revisions[0].attribution, null);
});

test("blank, duplicate, or oversized model aliases fail validation before lookup", () => {
  for (const modelAlias of ["", "   ", ["Model 500", "Model 500+"], "x".repeat(161)]) {
    const result = requestOverview("production", manual, [revision], { modelAlias });
    assert.ok(result.issues?.length);
    assert.deepEqual(result.calls, []);
  }
});
