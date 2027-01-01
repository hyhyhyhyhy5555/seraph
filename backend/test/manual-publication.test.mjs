import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { PDF_PARSER_VERSION } from "../src/manualParserVersion.ts";
import { modelKeySql } from "../src/modelIdentity.ts";
import { contentsListPattern, contentsNavigationQuestion } from "../src/ragContents.ts";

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
const generatedAnswer = "Press the start button.";
const physicalPdf = {
  ...evidence,
  parserVersion: PDF_PARSER_VERSION,
  pdfUrl: `${publishedLinks.pdfUrl}?lang=ko`,
  pageStart: 4,
  pageEnd: 5
};

function runRoute({
  route, rows, hybrid = false, environment = "development", generation, generationResult, externalAiConsent, externalEmbedding = false,
  question = "How do I start it?", expectedTerms, expectedLimit, scoped = true, catalogRows, requestQuery, aliasScope,
  applicability, recentQuestions, pdfPages, expectedCatalogAlias, expectedRevisionIds, editionRows, manualOnly = false,
  expectContentsFilter, expectedAcronyms, revisionOnly = false, limit, categoryId, manufacturerLabels
}) {
  const options = { route, rows, hybrid, environment, generation, question, expectedTerms, expectedLimit, scoped, categoryId, externalAiConsent, externalEmbedding, manufacturerLabels,
    catalogRows, requestQuery, aliasScope, applicability, recentQuestions, pdfPages, expectedCatalogAlias, expectedRevisionIds, editionRows, manualOnly, expectContentsFilter, expectedAcronyms, revisionOnly, limit };
  const script = String.raw`
    const assert = require("node:assert/strict");
    const Module = require("node:module");
    const express = require("express");
    const { Pool } = require("pg");
    const { route, rows, hybrid, environment, generation, question, expectedTerms, expectedLimit, scoped, categoryId, externalAiConsent, externalEmbedding, manufacturerLabels,
      catalogRows, requestQuery, aliasScope, applicability, recentQuestions, pdfPages, expectedCatalogAlias,
      expectedRevisionIds, editionRows, manualOnly, expectContentsFilter, expectedAcronyms, revisionOnly, limit } = ${JSON.stringify(options)};
    const parserVersion = ${JSON.stringify(PDF_PARSER_VERSION)};
    const manualId = ${JSON.stringify(id)};
    const revisionId = ${JSON.stringify(revisionId)};
    const sessionToken = "A".repeat(43);
    let handler;
    let catalogQuery;
    let catalogLookups = 0;
    let aliasLookups = 0;
    let pageReads = 0;
    let retrievals = 0;
    for (const method of ["get", "post"]) {
      const register = express.application[method];
      express.application[method] = function (path, ...handlers) {
        if (path === route) handler = handlers.at(-1);
        return register.call(this, path, ...handlers);
      };
    }
    express.application.listen = () => ({});

    const generationRequests = [];
    let externalEmbeddings = 0;
    async function generateAnswer(prompt, evidenceCount, primaryOnlyPrompt) {
      generationRequests.push({
        prompt: JSON.parse(prompt), evidenceCount,
        primaryOnlyPrompt: primaryOnlyPrompt === undefined ? undefined : JSON.parse(primaryOnlyPrompt)
      });
      return ${JSON.stringify(generationResult === undefined ? { answer: generatedAnswer, citationIndexes: [1] } : generationResult)};
    }
    const load = Module._load;
    Module._load = function (path, ...args) {
      if (path === "./localEmbeddings") return {
        getLocalEmbeddingProfile: () => hybrid ? "test-profile" : undefined,
        createLocalEmbeddings: async () => [Array(1024).fill(0.1)]
      };
      if (path === "./embeddings" && externalEmbedding) return {
        ...load.call(this, path, ...args),
        isEmbeddingConfigured: () => true,
        createEmbeddings: async () => { externalEmbeddings++; return [Array(1024).fill(0.1)]; }
      };
      if (path === "./gemini" && generation === "gemini") return {
        isGenerationConfigured: () => true,
        generateGroundedAnswer: generateAnswer
      };
      if (path === "./localGeneration" && generation === "local") return { generateLocalAnswer: generateAnswer };
      return load.call(this, path, ...args);
    };

    Pool.prototype.query = async (sql, params) => {
      if (sql.includes("join manual_pages pages on")) {
        pageReads++;
        assert.equal(route, "/api/chat/ask");
        assert.deepEqual(params.slice(0, 4), [[rows[0].chunkId], parserVersion, ["parsed", "ready"], ["allowed", "licensed"]]);
        assert.match(sql, /pages\.revision_id = chunk\.revision_id and pages\.manual_id = chunk\.manual_id/);
        assert.match(sql, /pages\.page_number between chunk\.page_start and chunk\.page_end/);
        if (pdfPages === null) throw new Error("fixture page lookup failed");
        return { rows: pdfPages };
      }
      if (sql.includes("insert into chat_sessions")) return { rows: [{ id: manualId }] };
      if (sql.includes("insert into chat_messages")) return { rows: [{ id: manualId }] };
      if (sql.startsWith("select owner_token_hash")) {
        assert.deepEqual(params, [manualId]);
        return { rows: [{ owner_token_hash: require("node:crypto").createHash("sha256").update(sessionToken).digest() }] };
      }
      if (sql.includes("where session_id = $1 and role = 'user'")) {
        assert.deepEqual(params, [manualId]);
        return { rows: recentQuestions.map((content) => ({ content })) };
      }
      if (sql.includes("with matching_models as")) {
        catalogLookups++;
        if (categoryId && !scoped) {
          assert.match(sql, /where m\.category_id in \(/);
          assert.equal(params[2], categoryId);
        }
        if (expectedCatalogAlias) assert.ok(params[0].includes(expectedCatalogAlias));
        return { rows: (catalogRows ?? []).filter(({ alias }) => params[0].includes(alias)) };
      }
      if (recentQuestions && sql.includes("labels where strpos")) {
        assert.deepEqual(params, [[question, ...recentQuestions].join("\n").normalize("NFKC").toLowerCase()]);
        return { rows: manufacturerLabels ?? [] };
      }
      if (sql.includes("where m.manufacturer_id = $1")) {
        assert.deepEqual(params, [manufacturerLabels[0].manufacturerId]);
        return { rows: [{ id: revisionId }] };
      }
      if (sql.includes('select revision.id, revision.version_label as "versionLabel"')) {
        assert.ok(editionRows);
        const rights = environment === "development" ? ["allowed", "licensed", "user_provided"] : ["allowed", "licensed"];
        const selectedRevision = scoped ? aliasScope ? aliasScope.revisionId ?? null : manualOnly ? null : revisionId : null;
        const eligibleRevisions = aliasScope?.revisions ?? (!scoped ? catalogRows.map(({ revisionId }) => revisionId) : null);
        const selectedAlias = aliasScope?.value.trim() ?? (!scoped ? catalogRows[0]?.alias ?? null : null);
        assert.deepEqual(params, [scoped ? manualId : null, selectedRevision, eligibleRevisions, rights, ["parsed", "ready"], selectedAlias]);
        assert.match(sql, /manual\.rights_status = any\(\$4::text\[\]\)/);
        assert.match(sql, /manual_chunks\.revision_id = revision\.id/);
        assert.match(sql, /applicable\.revision_id = revision\.id/);
        assert.ok(sql.includes(${JSON.stringify(`${modelKeySql("applicable.model_name")} = ${modelKeySql("$6")}`)}));
        return { rows: editionRows.filter(({ id }) => (!params[1] || id === params[1]) && (!params[2] || params[2].includes(id))) };
      }
      if (sql.includes('as "applicableModels"')) {
        const rights = environment === "development" ? ["allowed", "licensed", "user_provided"] : ["allowed", "licensed"];
        assert.deepEqual(params.slice(1), [rights, ["parsed", "ready"]]);
        assert.ok(params[0].every((candidate) => rows.some(({ revisionId }) => candidate === revisionId)));
        assert.match(sql, /revision\.id = any\(\$1::uuid\[\]\)/);
        assert.match(sql, /manuals\.rights_status = any\(\$2::text\[\]\)/);
        assert.match(sql, /revision\.rights_status = any\(\$2::text\[\]\)/);
        assert.match(sql, /revision\.ingestion_status = any\(\$3::text\[\]\)/);
        return { rows: applicability ? params[0].map((revisionId) => ({ revisionId, applicableModels: applicability })) : [] };
      }
      if (sql.includes("select distinct revision.id")) {
        const originalAlias = aliasScope && params[1].toLowerCase() === aliasScope.value.trim().toLowerCase();
        if (originalAlias) aliasLookups++;
        const rights = environment === "development" ? ["allowed", "licensed", "user_provided"] : ["allowed", "licensed"];
        const selectedRevision = aliasScope ? aliasScope.revisionId ?? null : manualOnly ? null : revisionId;
        assert.deepEqual(params, [manualId, originalAlias ? aliasScope.value.trim() : params[1], selectedRevision, rights, ["parsed", "ready"]]);
        assert.match(sql, /where manuals\.id = \$1[\s\S]*and \(\$3::uuid is null or revision\.id = \$3\)/);
        assert.ok(sql.includes(${JSON.stringify(`${modelKeySql("applicable.model_name")} = ${modelKeySql("$2")}`)}));
        assert.match(sql, /manual_chunks\.manual_id = revision\.manual_id and manual_chunks\.revision_id = revision\.id/);
        const matched = originalAlias ? aliasScope.revisions : (catalogRows ?? []).filter(({ alias, revisionId }) =>
          alias === params[1].toLowerCase() && revisionId && (!selectedRevision || selectedRevision === revisionId)).map(({ revisionId }) => revisionId);
        return { rows: matched.map((id) => ({ id })) };
      }
      if (route === "/api/manuals") {
        assert.match(sql, /exists \(select 1 from manual_revisions where manual_id = manuals.id\) as "hasRevisions"/);
        catalogQuery = { sql, params };
        return { rows };
      }

      if (externalEmbedding && sql.startsWith("select 1 from manual_revisions")) return { rowCount: 0 };
      const hybridRetrieval = (hybrid || externalEmbeddings > 0) && retrievals === 0;
      retrievals++;
      assert.match(sql, hybridRetrieval ? /with eligible as/ : /with ranked_chunks as/);
      assert.match(sql, /manual_revisions\.manual_id = manual_chunks\.manual_id/);
      assert.doesNotMatch(sql, /manuals\.(source_url|pdf_url)/);
      assert.match(sql, /manuals\.rights_status = any/);
      assert.match(sql, /manual_revisions\.rights_status = any/);
      assert.match(sql, /when term ~ '\^\[a-z\]\{2\}\$' then manual_chunks.search_vector @@ plainto_tsquery\('simple', term\)/);
      assert.ok(sql.includes("manual_chunks.content ~* ('(^|[^a-z0-9_.,])'"));
      assert.ok(sql.includes("'\\1[[:space:]]*\\2'"));
      assert.ok(sql.includes("(?:mm|cm)(?:/s)?"));
      assert.ok(sql.includes("(?![[:space:]]*/)"));
      assert.ok(sql.includes("'(^|[^a-z0-9_.,])'"));
      assert.ok(sql.includes("'(^|[^a-z0-9_])'"));
      assert.ok(sql.includes("manual_chunks.search_vector @@ plainto_tsquery('simple', term) or (case when term ~ '^[a-z]+$' then manual_chunks.content ~*"));
      assert.ok(sql.includes("term ~ '^[가-힣]{2,}[은는이가을를와과]$' and manual_chunks.content ilike '%' || left(term, -1) || '%'"));
      assert.ok(sql.includes("then case when length(term) > 3 then 6 else 3 end"));
      assert.ok(sql.includes("term = '+++' then manual_chunks.content ~ '(^|[^+])[+]{3}([^+]|$)'"));
      assert.ok(sql.includes("where (term = '+++' or (term ~ '[[:alpha:]]' and length(term) >= 2))"));
      assert.ok(sql.indexOf("and length(term) >= 3 then 12") < sql.indexOf("and manual_chunks.content ilike '%' || left(term, -1) || '%'"));
      if (expectedAcronyms) {
        assert.deepEqual(params.at(-1), expectedAcronyms);
        assert.ok(sql.includes("term = any($" + (hybridRetrieval ? "13" : "9") + "::text[]) then case when"));
      }
      assert.match(sql, /"manualRightsStatus"/);
      assert.match(sql, /"revisionRightsStatus"/);
      assert.match(sql, hybridRetrieval ? /eligible\.parser_version as "parserVersion"/ : /manual_revisions\.parser_version as "parserVersion"/);
      assert.match(sql, /manual_chunks\.metadata -> 'quoteVerbatim' is not distinct from 'true'::jsonb/);
      assert.match(sql, hybridRetrieval ? /eligible\.quote_verbatim as "quoteVerbatim"/ : /"contentType",\s+"quoteVerbatim",/);
      if (expectedTerms) {
        assert.deepEqual(params[2], expectedTerms.shift());
        assert.deepEqual(params.slice(hybridRetrieval ? 4 : 3, hybridRetrieval ? 6 : 5), scoped ? [manualId, manualOnly ? null : revisionId] : [null, null]);
        if (catalogRows) assert.deepEqual(params[hybridRetrieval ? 10 : 7], [revisionId]);
      }
      const rights = params[hybridRetrieval ? 7 : 6];
      assert.deepEqual(rights, environment === "development" ? ["allowed", "licensed", "user_provided"] : ["allowed", "licensed"]);
      if (aliasScope) {
        assert.ok(aliasScope.revisions.length > 0, "an unmatched alias must skip retrieval");
        assert.ok((params[hybridRetrieval ? 10 : 7] ?? []).every((id) => aliasScope.revisions.includes(id)));
        if (!editionRows) assert.deepEqual(params[hybridRetrieval ? 10 : 7], aliasScope.revisions);
        assert.deepEqual(params.slice(hybridRetrieval ? 4 : 3, hybridRetrieval ? 6 : 5), [manualId, aliasScope.revisionId ?? null]);
      }
      if (expectedTerms?.length) return { rows: [] };
      const limit = params[hybridRetrieval ? 6 : 5];
      const revisionIds = params[hybridRetrieval ? 10 : 7];
      const categoryParam = sql.match(/categories\.slug_path = \$(\d+)/);
      const category = categoryParam && params[Number(categoryParam[1]) - 1];
      const tree = sql.match(/manuals\.category_id in \(\s*with recursive category_tree as \(\s*select id from categories where id = \$(\d+)/);
      if (categoryId && !scoped) {
        assert.ok(tree);
        assert.equal(params[Number(tree[1]) - 1], categoryId);
        assert.match(sql, /join category_tree parent on parent.id = child.parent_id/);
        assert.ok(sql.indexOf("with recursive category_tree") < sql.indexOf("limit"));
      } else if (categoryId) assert.equal(tree, null);
      const contentsFilter = sql.includes(${JSON.stringify(`and manual_chunks.content !~* '${contentsListPattern}'`)});
      if (expectContentsFilter !== undefined) {
        assert.equal(contentsFilter, expectContentsFilter);
        if (contentsFilter) assert.ok(sql.indexOf("and manual_chunks.content !~*") < sql.indexOf("limit"));
      }
      const contentsRegex = new RegExp(${JSON.stringify(contentsListPattern)}, "iu");
      if (expectedLimit) assert.equal(limit, expectedLimit);
      if (expectedRevisionIds) assert.deepEqual(new Set(revisionIds), new Set(expectedRevisionIds));
      const excludeSelectionOnly = sql.includes("manual_revisions.metadata -> 'requiresExplicitSelection' is distinct from 'true'::jsonb");
      return { rows: rows.filter((row) => rights.includes(row.manualRightsStatus) && rights.includes(row.revisionRightsStatus) &&
        (!excludeSelectionOnly || !row.requiresExplicitSelection) &&
        (!category || category === row.categorySlugPath) &&
        (!tree || row.categoryIds?.includes(categoryId)) &&
        (!contentsFilter || !contentsRegex.test(row.content)) &&
        (!revisionIds || revisionIds.includes(row.revisionId))).slice(0, limit) };
    };

    require("./backend/src/server.ts");
    assert.equal(typeof handler, "function");
    const selector = aliasScope
      ? { modelAlias: aliasScope.value, ...(scoped && { manualId }), ...(aliasScope.revisionId && { revisionId: aliasScope.revisionId }) }
      : scoped ? { ...(revisionOnly ? {} : { manualId }), ...(manualOnly ? {} : { revisionId }) } : {};
    handler({ query: requestQuery ?? {}, headers: recentQuestions ? { authorization: "Bearer " + sessionToken } : {},
      body: { question, ...selector, categoryId, externalAiConsent, ...(limit !== undefined && { limit }), ...(recentQuestions && { sessionId: manualId }) } },
      { set() {}, status() { return this; }, json: ({ data }) => {
        if (externalEmbedding) assert.equal(externalEmbeddings, externalAiConsent === true ? 1 : 0);
        if (expectedTerms) assert.equal(expectedTerms.length, 0);
        if (expectedCatalogAlias) assert.ok(catalogLookups > 0);
        if (aliasScope) assert.equal(aliasLookups, 1);
        if (pdfPages !== undefined) data.pageReads = pageReads;
        if (requestQuery) console.log(JSON.stringify({ data, ...catalogQuery }));
        else console.log(JSON.stringify(generation ? { ...data, generationRequests } : data));
      } },
      (error) => {
        if (aliasScope?.invalidPath || categoryId === "invalid") {
          assert.equal(aliasLookups, 0);
          assert.equal(error.name, "ZodError");
          assert.ok(error.issues.some(({ path }) => path[0] === (aliasScope?.invalidPath ?? "categoryId")));
          console.log(JSON.stringify(error.issues));
        } else { console.error(error); process.exitCode = 1; }
      });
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
      LOCAL_GENERATION_MODEL: generation === "local" ? "test-model" : ""
    }
  });
  assert.equal(result.status, 0, result.stderr || result.error?.message);
  return JSON.parse(result.stdout);
}

test("a washer-dryer question cannot inherit spin speeds from a standalone washer", () => {
  for (const hybrid of [false, true]) {
    const result = runRoute({
      route: "/api/rag/search", hybrid, scoped: false,
      question: "세탁건조기의 탈수 속도는 몇 RPM인가요?",
      rows: [{ ...evidence, categorySlugPath: "appliances/washer", content: "탈수 회전 속도는 500 RPM입니다." }]
    });
    assert.deepEqual(result.evidence, []);
  }
});

test("chat requires explicit consent for Gemini embeddings and generation", () => {
  const options = { route: "/api/chat/ask", rows: [{ ...evidence, localOnly: false }], generation: "gemini", externalEmbedding: true };
  for (const externalAiConsent of [undefined, false, true]) {
    const result = runRoute({ ...options, externalAiConsent });
    assert.equal(result.answerStatus, "answered");
    assert.equal(result.generationRequests.length, externalAiConsent ? 1 : 0);
    assert.ok(result.answer.includes(externalAiConsent ? generatedAnswer : evidence.content));
  }
});

test("direct search requires explicit consent for Gemini embeddings and still returns evidence without it", () => {
  for (const externalAiConsent of [undefined, false, true]) {
    const result = runRoute({
      route: "/api/rag/search", rows: [evidence], externalEmbedding: true, externalAiConsent
    });
    assert.equal(result.evidence.length, 1);
  }
});

test("chat keeps the selected category and its descendants across retrieval and follow-ups", () => {
  const categoryId = "8f49799b-b1bf-4b47-a077-ec7ae6fce628";
  const child = { ...evidence, categoryIds: [categoryId, id] };
  const unrelated = { ...evidence, categoryIds: [revisionId], revisionId: id, chunkId: "outside" };
  for (const hybrid of [false, true]) {
    const options = { route: "/api/chat/ask", scoped: false, hybrid, categoryId, rows: [unrelated, child] };
    const answer = runRoute(options);
    assert.equal(answer.answerStatus, "answered");
    assert.deepEqual(answer.citations.map((item) => item.revisionId), [revisionId]);
    const followUp = runRoute({ ...options, recentQuestions: ["How do I start it?"], question: "What about the button?" });
    assert.deepEqual(followUp.citations.map((item) => item.revisionId), [revisionId]);
    const missing = runRoute({ ...options, categoryId: "29966c90-34f0-43dc-a605-62ce0d8f2cd5" });
    assert.equal(missing.answerStatus, "insufficient_evidence");
    assert.deepEqual(missing.citations, []);
  }
});

test("beverage appliance questions reject unrelated products and the other drink's procedure", () => {
  for (const hybrid of [false, true]) {
    for (const [categorySlugPath, question, otherDrink] of [
      ["appliances/coffee-machine", "가정용 커피 머신의 물통은 얼마나 채워요?", "찻잎 주머니는 몇 분 움직이나요?"],
      ["appliances/tea-machine", "가정용 티 머신의 물통은 얼마나 채워요?", "원두 가루를 언제 꺼내나요?"]
    ]) {
      const options = { route: "/api/chat/ask", hybrid };
      const unrelated = { ...evidence, categorySlugPath: "appliances/dryer" };
      assert.equal(runRoute({ ...options, scoped: false, question, rows: [unrelated] }).answerStatus, "insufficient_evidence");
      assert.equal(runRoute({ ...options, question: otherDrink, rows: [{ ...evidence, categorySlugPath }] }).answerStatus, "insufficient_evidence");
    }
  }
});

test("a category alone cannot unlock a manual that requires explicit selection", () => {
  for (const hybrid of [false, true]) {
    const options = {
      route: "/api/chat/ask", hybrid, categoryId: id,
      rows: [{ ...evidence, categoryIds: [id], requiresExplicitSelection: true }]
    };
    for (const scope of [{ scoped: false }, { scoped: false, categoryId: undefined }]) {
      const result = runRoute({ ...options, ...scope });
      assert.equal(result.answerStatus, "insufficient_evidence");
      assert.deepEqual(result.citations, []);
    }
    for (const scope of [{ manualOnly: true }, { revisionOnly: true }]) {
      assert.equal(runRoute({ ...options, ...scope }).answerStatus, "answered");
    }
  }
});

test("chat validates the category and gives explicit product and edition selections precedence", () => {
  const options = { route: "/api/chat/ask", rows: [evidence], categoryId: id };
  assert.equal(runRoute({ ...options, categoryId: "invalid" })[0].path[0], "categoryId");
  for (const scope of [{ manualOnly: true }, { revisionOnly: true }]) {
    assert.equal(runRoute({ ...options, ...scope }).answerStatus, "answered");
  }
});

test("chat preserves the category when hybrid retrieval retries with alternate lexical terms", () => {
  const result = runRoute({
    route: "/api/chat/ask", scoped: false, hybrid: true, categoryId: id,
    question: "본체를 청소하나요?",
    rows: [{ ...evidence, categoryIds: [id], content: "본체를 부드러운 천으로 청소합니다." }],
    expectedTerms: [["본체", "청소"], ["본체", "청소하나요"]]
  });
  assert.equal(result.answerStatus, "answered");
  assert.equal(result.citations[0].revisionId, revisionId);
});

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

test("the catalog exposes selection requirements only for ready products and checks the matched alias", () => {
  const row = { title: "Manual", rightsStatus: "licensed", hasRevisions: true, requiresExplicitSelection: true };
  const { sql, data } = runRoute({
    route: "/api/manuals", requestQuery: { q: "MODEL-B" },
    rows: [{ ...row, aiStatus: "ready" }, { ...row, aiStatus: "pending" }, { ...row, aiStatus: "ready", requiresExplicitSelection: null }]
  });
  assert.deepEqual(data.map((item) => item.requiresExplicitSelection), [true, false, false]);
  assert.match(sql, /bool_and\(revision.metadata -> 'requiresExplicitSelection'/);
  assert.match(sql, /then model_alias.selection_required else/);
});

test("catalog pages ready model matches by exact model, recency, title and ID", () => {
  const categoryId = "f2919534-329a-40be-b182-6880b1704ade";
  const manufacturerId = "a1234567-b234-4567-8abc-123456789002";
  const { sql, params, data } = runRoute({
    route: "/api/manuals", rows: [], environment: "production",
    requestQuery: { q: "  ABX_0087  ", limit: "7", offset: "6", aiReady: "true", categoryId, manufacturerId }
  });

  assert.deepEqual(params, [7, 6, ["allowed", "licensed"], ["parsed", "ready"], "ABX_0087", "%ABX\\_0087%", categoryId, manufacturerId]);
  assert.deepEqual(data, []);
  assert.match(sql, /select revision\.manual_id, min\(applicable\.model_name collate "C"\) as model_name,\s+bool_or/);
  const model = modelKeySql("manuals.model_name");
  const search = modelKeySql("$5");
  assert.ok(sql.includes(`case when ${model} is distinct from ${search} then model_alias.model_name end as "matchedModelName"`));
  assert.ok(sql.includes(`${modelKeySql("applicable.model_name")} = ${search}`));
  assert.match(sql, /model_alias on model_alias\.manual_id = manuals\.id and manuals\.rights_status = any\(\$3::text\[\]\)/);
  assert.match(sql, /where manuals\.rights_status = any\(\$3::text\[\]\) and exists \(\s*select 1 from manual_revisions revision\s*where revision\.manual_id = manuals\.id and revision\.rights_status = any\(\$3::text\[\]\)/);
  assert.match(sql, /revision\.ingestion_status = any\(\$4::text\[\]\)\s+and exists \(\s*select 1 from manual_chunks\s+where manual_chunks\.manual_id = revision\.manual_id and manual_chunks\.revision_id = revision\.id/);
  assert.match(sql, /select id from categories where id = \$7/);
  assert.match(sql, /manuals\.manufacturer_id = \$8/);
  assert.ok(sql.includes(`order by case when ${model} = ${search} or model_alias.manual_id is not null then 0 else 1 end, manuals.updated_at desc, manuals.title asc, manuals.id asc`));
  assert.doesNotMatch(sql, /ABX_0087/);
});

test("a selected manual can retrieve an ash removal procedure without repeating the model", () => {
  const result = runRoute({
    route: "/api/rag/search", rows: [evidence], manualOnly: true,
    question: "재는 언제 제거하나요?", expectedTerms: [["재는", "언제", "제거하나요", "재를"]]
  });
  assert.equal(result.evidence.length, 1);
});

test("catalog sends normalized model text to lookup without dropping distinguishing punctuation", () => {
  const { params } = runRoute({ route: "/api/manuals", rows: [],
    requestQuery: { q: "　ＬＥＭＰ１４‑ｂ　", aiReady: "true" } });
  assert.deepEqual(params.slice(4), ["LEMP14-b", "%LEMP14-b%"]);
});

test("catalog readiness follows a matched alias and the ready filter cannot include its pending revision", () => {
  const q = "MODEL‑B";
  const rows = [{ title: "Manual for several models", matchedModelName: "MODEL-B", rightsStatus: "licensed",
    hasRevisions: true, aiStatus: "pending" }];
  const { sql, data } = runRoute({ route: "/api/manuals", rows, environment: "production", requestQuery: { q } });
  assert.match(sql, /when case [\s\S]+? end is not null then case\s+when model_alias\.has_ready_revision then 'ready'\s+when model_alias\.has_pending_revision then 'pending'/);
  assert.deepEqual(data.map(({ aiStatus, matchedModelName }) => [aiStatus, matchedModelName]), [["pending", "MODEL-B"]]);

  const ready = runRoute({ route: "/api/manuals", rows: [], environment: "production", requestQuery: { q, aiReady: "true" } });
  assert.match(ready.sql, /then model_alias\.model_name end is null or model_alias\.has_ready_revision/);
});

test("catalog enables ready filtering only for scalar true and uses zero for invalid offsets", () => {
  for (const offset of ["-1", "1.5", "9007199254740992", ["2", "3"]]) {
    const { sql, params } = runRoute({
      route: "/api/manuals", rows: [], requestQuery: { offset, aiReady: ["true"] }
    });
    assert.deepEqual(params, [30, 0, ["allowed", "licensed", "user_provided"], ["parsed", "ready"],
      ["pending", "processing", "parsed", "embedding"], ["pending", "processing"]]);
    assert.doesNotMatch(sql, /manual_applicability|where manuals\.rights_status = any/);
    assert.match(sql, /end as "aiStatus"/);
    assert.match(sql, /order by manuals\.updated_at desc, manuals\.title asc, manuals\.id asc\s+limit \$1 offset \$2/);
  }

  const { sql, params } = runRoute({
    route: "/api/manuals", rows: [], requestQuery: { aiReady: "true" }
  });
  assert.deepEqual(params, [30, 0, ["allowed", "licensed", "user_provided"], ["parsed", "ready"]]);
  assert.match(sql, /where manuals\.rights_status = any\(\$3::text\[\]\)/);
  assert.match(sql, /'ready'::text as "aiStatus"/);
  assert.doesNotMatch(sql, /manual_applicability/);
});

test("catalog projects readiness with parent rights, eligible revisions, chunks and the unversioned pending rule", () => {
  const rows = [
    { title: "Ready", rightsStatus: "licensed", hasRevisions: true, aiStatus: "ready" },
    { title: "Pending", rightsStatus: "allowed", hasRevisions: false, aiStatus: "pending" },
    { title: "Unavailable", rightsStatus: "user_provided", hasRevisions: true, aiStatus: "unavailable" }
  ];
  const { sql, params, data } = runRoute({
    route: "/api/manuals", rows, environment: "production", requestQuery: {}
  });
  assert.deepEqual(params, [30, 0, ["allowed", "licensed"], ["parsed", "ready"],
    ["pending", "processing", "parsed", "embedding"], ["pending", "processing"]]);
  assert.match(sql, /when not \(manuals\.rights_status = any\(\$3::text\[\]\)\) then 'unavailable'/);
  assert.match(sql, /revision\.rights_status = any\(\$3::text\[\]\)\s+and revision\.ingestion_status = any\(\$4::text\[\]\)/);
  assert.match(sql, /where manual_chunks\.manual_id = revision\.manual_id and manual_chunks\.revision_id = revision\.id\s+\)\s+\) then 'ready'/);
  assert.match(sql, /revision\.rights_status = any\(\$3::text\[\]\)\s+and revision\.ingestion_status = any\(\$5::text\[\]\)/);
  assert.match(sql, /manuals\.ingestion_status = any\(\$6::text\[\]\) and not exists \(select 1 from manual_revisions where manual_id = manuals\.id\)\) then 'pending'/);
  assert.deepEqual(data.map(({ aiStatus }) => aiStatus), rows.map(({ aiStatus }) => aiStatus));
  assert.ok(data.every((entry) => !Object.hasOwn(entry, "hasRevisions")));
});

for (const hybrid of [false, true]) {
  test(`chat binds the selected alias to eligible editions in ${hybrid ? "hybrid" : "lexical"} retrieval`, () => {
    const incompatible = { ...evidence, revisionId: "1342eec5-7ed9-49bd-92e2-731a4fb84fa8", chunkId: "other-edition" };
    const options = { route: "/api/chat/ask", rows: [incompatible, evidence], environment: "production", hybrid };
    const answer = runRoute({ ...options, aliasScope: { value: "  QA_EDGE_42  ", revisions: [revisionId] } });
    assert.equal(answer.answerStatus, "answered");
    assert.deepEqual(answer.citations.map(({ revisionId }) => revisionId), [revisionId]);

    const unavailable = runRoute({ ...options, aliasScope: { value: "QA_EDGE_42", revisions: [], revisionId: incompatible.revisionId } });
    assert.equal(unavailable.answerStatus, "insufficient_evidence");
    assert.deepEqual(unavailable.citations, []);
  });
}

test("chat requires a valid manual selection and bounded alias", () => {
  const route = "/api/chat/ask";
  for (const [value, scoped, invalidPath] of [["QA_EDGE_42", false, "manualId"], ["  ", true, "modelAlias"], ["x".repeat(161), true, "modelAlias"]]) {
    const issues = runRoute({ route, rows: [], scoped, aliasScope: { value, invalidPath } });
    assert.ok(issues.length > 0);
  }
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

  test(`${hybrid ? "hybrid" : "lexical"} RAG builds a page link only from a published PDF with physical pagination`, () => {
    const anchoredPdf = `${physicalPdf.pdfUrl}#nameddest=startup`;
    const rows = [
      physicalPdf,
      { ...physicalPdf, parserVersion: "legacy" },
      { ...physicalPdf, pageStart: null },
      { ...physicalPdf, pageStart: 0 },
      { ...physicalPdf, pageStart: 2.5 },
      { ...physicalPdf, pageStart: Number.MAX_SAFE_INTEGER + 1 },
      { ...physicalPdf, pdfUrl: anchoredPdf },
      { ...physicalPdf, pdfUrl: null },
      { ...physicalPdf, pdfUrl: "https://example-user@example.test/guide.pdf" },
      { ...physicalPdf, manualRightsStatus: "user_provided" },
      { ...physicalPdf, revisionRightsStatus: "user_provided" }
    ];
    const batches = [rows.slice(0, 5), rows.slice(5, 10), rows.slice(10)];
    const result = batches.flatMap((rows) => runRoute({ route: "/api/rag/search", rows, hybrid }).evidence);
    assert.deepEqual(result.map(({ pdfPageUrl }) => pdfPageUrl), [`${physicalPdf.pdfUrl}#page=4`, ...rows.slice(1).map(() => null)]);
    assert.equal(result[0].pdfUrl, physicalPdf.pdfUrl);
    assert.equal(result[6].pdfUrl, anchoredPdf);
    assert.ok(result.every((entry) => !Object.hasOwn(entry, "parserVersion")));
  });
}

test("scoped lexical search retries with the speaker noun after an empty first pass", () => {
  const result = runRoute({
    route: "/api/rag/search",
    rows: [evidence],
    question: "XVF3800 스피커는 어느 단자에 연결하나요?",
    expectedTerms: [
      ["xvf3800", "스피커는", "어느", "단자에", "연결하나요"],
      ["xvf3800", "스피커", "어느", "단자에", "연결하나요"]
    ]
  });
  assert.equal(result.evidence[0].chunkId, evidence.chunkId);
});

test("chat returns the manufacturer's excerpt when the generated memory answer is incomplete", () => {
  const content = "The board has 264 kB SRAM and 2 MB flash.";
  const result = runRoute({ route: "/api/chat/ask", rows: [{ ...evidence, content }],
    question: "메모리 용량?", generation: "local", generationResult: { answer: "내장 플래시 2 MB", citationIndexes: [1] } });
  assert.equal(result.answerStatus, "answered");
  assert.ok(result.answer.includes(content));
  assert.equal(result.citations[0].excerpt, content);
});

for (const hybrid of [false, true]) {
  test(`${hybrid ? "hybrid" : "lexical"} specification search ranks matching model evidence and removes unrelated excerpts`, () => {
    const rows = [
      { ...evidence, chunkId: "startup", content: "BOOTSEL is in read-only memory." },
      { ...evidence, chunkId: "wireless", content: "Pico 2 W has 520 kB SRAM." },
      { ...evidence, chunkId: "base", content: "Pico 2 with headers has 520 kB SRAM." }
    ];
    const result = runRoute({ route: "/api/rag/search", rows, hybrid,
      question: "Pico 2 with headers SRAM?", applicability: ["Pico 2", "Pico 2 W", "Pico 2 with headers"],
      expectedLimit: 10, expectedTerms: [["pico", "2", "headers", "sram", "ram", "dram", "메모리", "memory"]] });
    assert.deepEqual(result.evidence.map(({ chunkId }) => chunkId), ["base"]);
  });

  test(`${hybrid ? "hybrid" : "lexical"} chat resolves and retains an applicable submodel in one shared revision`, () => {
    const applicability = ["Pico 2", "Pico 2 W", "Pico 2 with headers", "Pico 2 W with headers"];
    const catalogRows = [
      ...applicability.map((model) => ({ alias: model.toLowerCase(), product: "pico 2", revisionId, versions: [] })),
      { alias: "pico", product: "pico", revisionId: "pico-old", versions: [] },
      { alias: "pico h", product: "pico", revisionId: "pico-old", versions: [] },
      { alias: "pico w", product: "pico", revisionId: "pico-old", versions: [] }
    ];
    const base = { ...evidence, modelName: "Pico 2", chunkId: "base", content: "Pico 2는 SRAM 520 kB, 최대 클록 150 MHz입니다. 내장 LED는 GP25로 제어합니다." };
    const wireless = { ...base, chunkId: "wireless", content: "Pico 2 W는 SRAM 520 kB, 최대 클록 150 MHz입니다. 내장 LED는 WL_GPIO0에 연결되어 있습니다." };
    const rows = [base, wireless];
    const options = { route: "/api/chat/ask", rows, hybrid, applicability, catalogRows };
    const question = "Pico 2 W 메모리 용량을 알려줘";
    const first = runRoute({ ...options, question, scoped: false });
    assert.equal(first.answerStatus, "answered");
    assert.equal(first.resolvedModelAlias, "Pico 2 W");
    assert.equal(first.citations[0].chunkId, "wireless");
    const unverified = runRoute({ ...options, rows: [wireless], question, scoped: false, applicability: [] });
    assert.equal(unverified.answerStatus, "answered");
    assert.equal(unverified.resolvedModelAlias, undefined);

    const aliasScope = { value: "Pico 2 W", revisions: [revisionId], revisionId };
    const followup = runRoute({ ...options, question: "최대 클록 속도?", aliasScope });
    assert.equal(followup.resolvedModelAlias, "Pico 2 W");
    assert.equal(followup.citations[0].chunkId, "wireless");

    const legacy = runRoute({ ...options, question: "내장 LED는요?", recentQuestions: [question] });
    assert.equal(legacy.resolvedModelAlias, "Pico 2 W");
    assert.equal(legacy.citations[0].chunkId, "wireless");
    assert.match(legacy.answer, /WL_GPIO0/);
    assert.doesNotMatch(legacy.answer, /GP25/);
    const staleLegacy = runRoute({ ...options, question: "최대 클록 속도?", recentQuestions: ["Pico H 메모리 용량"] });
    assert.equal(staleLegacy.answerStatus, "answered");
    assert.equal(staleLegacy.resolvedModelAlias, undefined);

    const switched = runRoute({ ...options, question: "Pico 2 내장 LED는요?", aliasScope });
    assert.equal(switched.resolvedModelAlias, "Pico 2");
    assert.equal(switched.citations[0].chunkId, "base");
    assert.match(switched.answer, /GP25/);

    for (const unknown of ["Pico 3 W 내장 LED는요?", "Pico H 내장 LED는요?"]) {
      const blocked = runRoute({ ...options, question: unknown, aliasScope });
      assert.equal(blocked.answerStatus, "insufficient_evidence", unknown);
      assert.equal(blocked.resolvedModelAlias, undefined);
    }

    const wrongVariant = runRoute({ ...options, rows: [base], question: "내장 LED는요?", aliasScope });
    assert.equal(wrongVariant.answerStatus, "insufficient_evidence");
    assert.equal(wrongVariant.resolvedModelAlias, undefined);

    const compared = runRoute({ ...options, question: "Pico 2와 Pico 2 W 내장 LED 차이?", aliasScope });
    assert.equal(compared.answerStatus, "answered");
    assert.equal(compared.isComparison, true);
    assert.equal(compared.resolvedModelAlias, undefined);
    assert.deepEqual(compared.citations.map(({ chunkId }) => chunkId).sort(), ["base", "wireless"]);
    assert.match(compared.answer, /GP25/);
    assert.match(compared.answer, /WL_GPIO0/);
    const oneSide = runRoute({ ...options, rows: [wireless], question: "Pico 2와 Pico 2 W 내장 LED 차이?", aliasScope });
    assert.equal(oneSide.answerStatus, "insufficient_evidence");
    assert.equal(oneSide.isComparison, undefined);
    assert.deepEqual(oneSide.citations, []);

    const priorComparison = ["Pico 2와 Pico 2 W 내장 LED 차이?"];
    for (const scoped of [true, false]) {
      const afterComparison = runRoute({ ...options, scoped, question: "내장 LED 제어 핀은?", recentQuestions: priorComparison });
      assert.equal(afterComparison.answerStatus, "answered");
      assert.equal(afterComparison.isComparison, true);
      assert.equal(afterComparison.resolvedModelAlias, undefined);
      assert.deepEqual(afterComparison.citations.map(({ chunkId }) => chunkId).sort(), ["base", "wireless"]);
      assert.match(afterComparison.answer, /GP25/);
      assert.match(afterComparison.answer, /WL_GPIO0/);
    }
    const afterComparisonNamed = runRoute({ ...options, question: "Pico 2 W 내장 LED는요?", recentQuestions: priorComparison });
    assert.equal(afterComparisonNamed.isComparison, undefined);
    assert.equal(afterComparisonNamed.resolvedModelAlias, "Pico 2 W");
    assert.deepEqual(afterComparisonNamed.citations.map(({ chunkId }) => chunkId), ["wireless"]);
  });

  test(`${hybrid ? "hybrid" : "lexical"} search keeps technical terms after English question wording`, () => {
    const question = "Could you tell me what I should do if I want to know where the joystick interface cable connects in mode 2?";
    const result = runRoute({ route: "/api/rag/search", rows: [evidence], hybrid, question,
      expectedTerms: [["joystick", "interface", "cable", "connects", "mode", "2"]] });
    assert.equal(result.query, question);
    assert.equal(result.evidence.length, 1);
  });

  test(`${hybrid ? "hybrid" : "lexical"} search keeps spaced and compact voltage/current quantities together`, () => {
    const question = "Current draw on +12 V and -12V or 35 mA?";
    const result = runRoute({ route: "/api/rag/search", rows: [{ ...evidence, content: "전원 소비 전류는 +12 V에서 35mA입니다." }],
      hybrid, question, expectedTerms: [["current", "draw", "on", "12v", "and", "35ma"]] });
    assert.equal(result.evidence.length, 1);
  });

  test(`${hybrid ? "hybrid" : "lexical"} search preserves decimal quantities and leaves the English article alone`, () => {
    const question = "For mode 2 a supply of 1.5V and 2 A is needed?";
    const result = runRoute({ route: "/api/rag/search", rows: [evidence], hybrid, question,
      expectedTerms: [["mode", "2", "supply", "1.5v", "and", "2a", "needed"]] });
    assert.equal(result.evidence.length, 1);
  });
}

test("question wording alone cannot produce lexical evidence from a selected manual", () => {
  const result = runRoute({ route: "/api/rag/search", rows: [evidence], question: "Where is it?", expectedTerms: [] });
  assert.deepEqual(result.evidence, []);
});

test("English query filtering preserves short technical terms", () => {
  const result = runRoute({ route: "/api/rag/search", rows: [evidence], question: "Could you tell me what IP it has?",
    expectedTerms: [["ip"]] });
  assert.equal(result.evidence.length, 1);
});

test("scoped lexical and hybrid searches preserve evidence from original terms", () => {
  for (const hybrid of [false, true]) {
    const result = runRoute({
      route: "/api/rag/search",
      hybrid,
      rows: [{ ...evidence, pageStart: 16 }],
      question: "본체 외부와 출수구를 어떻게 청소하나요?",
      expectedTerms: [["본체", "외부와", "출수구를", "청소하나요"]]
    });
    assert.equal(result.evidence[0].pageStart, 16);
  }
});

test("scoped chat retries an empty hybrid search with a two-syllable Korean object noun", () => {
  const result = runRoute({
    route: "/api/chat/ask",
    hybrid: true,
    generation: "local",
    generationResult: { answer: "Fn + F5로 밝기를 낮춥니다.", citationIndexes: [1] },
    rows: [{ ...evidence, sectionUrl: "https://example.test/guide#backlight-controls", content: "백라이트 밝기는 Fn + F5로 낮추고 Fn + F6으로 높입니다." }],
    question: "그럼 밝기를 낮추려면요?",
    expectedTerms: [["그럼", "밝기를", "낮추려면요"], ["그럼", "밝기", "낮추려면요"]]
  });
  assert.equal(result.answerStatus, "answered");
  assert.equal(result.answer, "Fn + F5로 밝기를 낮춥니다.");
  assert.equal(result.citations[0].sectionUrl, "https://example.test/guide#backlight-controls");
});

test("unscoped results and unchanged terms do not trigger a second pass", () => {
  for (const { hybrid = false, scoped = true, question, term } of [
    { hybrid: true, scoped: false, question: "스피커는", term: "스피커는" },
    { scoped: false, question: "스피커는", term: "스피커는" },
    { hybrid: true, question: "스피커", term: "스피커" },
    { question: "스피커", term: "스피커" }
  ]) {
    const result = runRoute({ route: "/api/rag/search", rows: [], hybrid, scoped, question, expectedTerms: [[term]] });
    assert.deepEqual(result.evidence, []);
  }
});

test("a known catalog product can retry within its eligible revision only", () => {
  const options = { route: "/api/rag/search", scoped: false, question: "XVF3800 스피커는?", rows: [evidence] };
  const candidate = { alias: "xvf3800", product: "xvf3800", versions: [], revisionId };
  const eligible = runRoute({ ...options, catalogRows: [candidate], expectedTerms: [["스피커는"], ["스피커"]] });
  assert.equal(eligible.evidence[0].chunkId, evidence.chunkId);
  const unavailable = runRoute({ ...options, catalogRows: [{ ...candidate, revisionId: null }], expectedTerms: [] });
  assert.deepEqual(unavailable.evidence, []);
});

const lipSyncGuide = {
  ...physicalPdf,
  title: "LipSync User Guide",
  modelName: "LipSync",
  content: "조이스틱의 인터페이스 케이블을 허브의 JOY 포트에 꽂습니다.",
  pageStart: 11,
  pageEnd: 11
};
const lipSyncCandidate = { alias: "lipsync", product: "lipsync", revisionId, versions: [] };

const joystickConnection = {
  ...lipSyncGuide,
  localOnly: false,
  content: 'Connect the LipSync Joystick to the Hub with the Interface Cable. The Joystick Port on the Hub is labeled JOY.'
};

for (const generation of [undefined, "local", "gemini"]) {
  test(`chat rejects a substituted connection target with ${generation ?? "excerpt fallback"}`, () => {
    const cases = [
      "How do I connect a refrigerator to the LipSync Hub?",
      "Where does the LipSync holographic scanner plug in?",
      "Where in the dishwasher should I connect my joystick?",
      "Where do I plug the refrigerator's RJ11 cable into the LipSync Hub?",
      "Where do I plug the sticks into the LipSync Hub?",
      "Where does the joystick go? Where do I connect the refrigerator?"
    ];
    for (const question of cases) {
      const response = runRoute({ route: "/api/chat/ask", question, rows: [joystickConnection], generation, externalAiConsent: generation === "gemini" });
      assert.equal(response.answerStatus, "insufficient_evidence");
      assert.deepEqual(response.citations, []);
      if (generation) assert.deepEqual(response.generationRequests, []);
    }
  });
}

test("chat gives generation only excerpts supporting the requested connections", () => {
  const rows = [{ ...joystickConnection, chunkId: "hub-only", content: "The hub has several ports." }, joystickConnection];
  const response = runRoute({ route: "/api/chat/ask", rows, generation: "gemini", externalAiConsent: true,
    question: "Where should I connect the joystick to the LipSync Hub?",
    generationResult: { answer: "Use the JOY port on the hub.", citationIndexes: [1] } });
  assert.equal(response.answerStatus, "answered");
  assert.deepEqual(response.generationRequests[0].prompt.evidence.map(({ excerpt }) => excerpt), [joystickConnection.content]);
  assert.deepEqual(response.citations.map(({ chunkId }) => chunkId), [joystickConnection.chunkId]);
});

test("chat recognizes the named cable in an indirect question and never combines separate endpoint excerpts", () => {
  const yes = runRoute({ route: "/api/chat/ask", rows: [joystickConnection],
    question: "Which connector should the joystick cable go into, please?", expectedLimit: 10 });
  assert.equal(yes.answerStatus, "answered");
  assert.match(yes.answer, /JOY/);

  const switches = runRoute({ route: "/api/chat/ask", question: "Where do I plug in the switches?", rows: [
    { ...evidence, content: "Plug an external switch into the jack marked S1." }
  ] });
  assert.equal(switches.answerStatus, "answered");
  assert.match(switches.answer, /S1/);

  const no = runRoute({ route: "/api/chat/ask", question: "How can I connect the speakers to the audio board?", rows: [
    { ...evidence, content: "The speaker is mounted on the front panel." },
    { ...evidence, chunkId: "audio-board", content: "The audio board carries power to the headphone jack." }
  ] });
  assert.equal(no.answerStatus, "insufficient_evidence");
  assert.deepEqual(no.citations, []);
});

test("chat checks fronted and indirect connection destinations", () => {
  for (const question of [
    "What port on the refrigerator can I plug the joystick into?",
    "Where on the refrigerator does the joystick plug in?",
    "Where does the joystick plug into the refrigerator?",
    "How does the joystick connect to the refrigerator?",
    "How do I connect to the refrigerator?",
    "Can the joystick plug into the refrigerator?",
    "Can I attach my fridge to the LipSync Hub?"
  ]) {
    const response = runRoute({ route: "/api/chat/ask", rows: [joystickConnection], question });
    assert.equal(response.answerStatus, "insufficient_evidence", question);
    assert.deepEqual(response.citations, []);
  }

  const wireless = runRoute({ route: "/api/chat/ask", question: "How do I connect to Wi-Fi?", rows: [
    { ...evidence, content: "Connect to a WiFi network by opening Settings." }
  ] });
  assert.equal(wireless.answerStatus, "answered");
});

test("chat connects a part definition to its instruction without joining separate cable connections", () => {
  const rows = [{ ...joystickConnection, content: "Connect the LipSync Interface Cable to the LipSync Joystick and LipSync Hub. " +
    "Connect the USB-C cable to the LipSync Hub. If a replacement is required, the LipSync Interface Cable is a 4 conductor RJ11 phone cable." }];
  const ask = (part) => runRoute({ route: "/api/chat/ask", rows, question: `Can I plug the ${part} into the LipSync Joystick?` });
  assert.equal(ask("RJ11 cable").answerStatus, "answered");
  const wrong = ask("USB-C cable");
  assert.equal(wrong.answerStatus, "insufficient_evidence");
  assert.deepEqual(wrong.citations, []);

  const withCable = (part) => runRoute({ route: "/api/chat/ask", rows,
    question: `Can I connect the LipSync Joystick to the LipSync Hub using an ${part}?` });
  assert.equal(withCable("RJ11 cable").answerStatus, "answered");
  assert.equal(withCable("USB-C cable").answerStatus, "insufficient_evidence");
});

test("chat uses the selected revision's registered model on a connection endpoint", () => {
  const rows = [{ ...evidence, modelName: "LulzBot TAZ SideKick", manufacturerName: "LulzBot",
    content: "Plug the USB cable into the top of the electronics enclosure on the back of the printer." }];
  const ask = (name) => runRoute({ route: "/api/chat/ask", rows, applicability: ["TAZ SideKick 747"],
    question: `Where do I plug the USB cable into the LulzBot TAZ SideKick ${name}?` });
  assert.equal(ask("747").answerStatus, "answered");
  const wrong = ask("289");
  assert.equal(wrong.answerStatus, "insufficient_evidence");
  assert.deepEqual(wrong.citations, []);

  const chosen = runRoute({ route: "/api/chat/ask", rows, applicability: ["TAZ SideKick 289", "TAZ SideKick 747"],
    aliasScope: { value: "TAZ SideKick 747", revisions: [revisionId], revisionId },
    question: "Where do I plug the USB cable into the LulzBot TAZ SideKick 289?" });
  assert.equal(chosen.answerStatus, "insufficient_evidence");
  assert.deepEqual(chosen.citations, []);
});

test("chat does not skip the primary warning to offer a procedure", () => {
  const response = runRoute({ route: "/api/chat/ask", generation: "local",
    question: "How do I connect the joystick to the LipSync Hub?", rows: [
      { ...joystickConnection, chunkId: "precaution", contentType: "warning", content: "Disconnect the power before starting." },
      joystickConnection
    ] });
  assert.equal(response.answerStatus, "insufficient_evidence");
  assert.deepEqual(response.citations, []);
  assert.deepEqual(response.generationRequests, []);
});

const lipSyncRequest = {
  route: "/api/chat/ask", scoped: false, generation: "local", environment: "production",
  question: "LipSync 인터페이스 케이블을 어느 포트에 꽂나요?",
  catalogRows: [lipSyncCandidate], expectedCatalogAlias: lipSyncCandidate.alias,
  generationResult: { answer: "JOY 포트에 꽂습니다.", citationIndexes: [1] }
};

test("chat scopes a single named model and cites its physical page even with competing search results", () => {
  const unrelated = { ...evidence, revisionId: "033f0465-fe73-4e1a-9ef2-464de758b554", score: 2 };
  const answer = runRoute({ ...lipSyncRequest, rows: [unrelated, lipSyncGuide], hybrid: true });
  assert.equal(answer.answerStatus, "answered");
  assert.match(answer.answer, /JOY/);
  assert.deepEqual(answer.citations.map(({ revisionId, pdfPageUrl }) => [revisionId, pdfPageUrl]),
    [[revisionId, `${lipSyncGuide.pdfUrl}#page=11`]]);
});

test("chat skips retrieval and generation for an unsupported named variant", () => {
  const answer = runRoute({ ...lipSyncRequest, question: "LipSync Classic 인터페이스 케이블을 어느 포트에 꽂나요?",
    rows: [lipSyncGuide], expectedTerms: [], expectedCatalogAlias: undefined });
  assert.equal(answer.answerStatus, "insufficient_evidence");
  assert.deepEqual(answer.citations, []);
  assert.deepEqual(answer.generationRequests, []);
});

test("chat holds an unknown spelled-out model number when a registered sibling exists", () => {
  const modelName = "diyPresso Two";
  const row = { ...evidence, modelName, content: "diyPresso Two 물통의 용량은 1 L입니다." };
  const options = { route: "/api/chat/ask", rows: [row], applicability: [modelName], generation: "local",
    catalogRows: [{ alias: modelName.toLowerCase(), product: modelName.toLowerCase(), revisionId, versions: [] }] };
  for (const scoped of [false, true]) {
    const blocked = runRoute({ ...options, scoped, question: "diyPresso Three 물통 용량?", expectedTerms: [], expectedCatalogAlias: modelName.toLowerCase() });
    assert.equal(blocked.answerStatus, "insufficient_evidence");
    assert.deepEqual(blocked.citations, []);
    assert.deepEqual(blocked.generationRequests, []);
  }
});

test("chat rejects an unknown numbered family after retrieval and verifies registered applicability before answering", () => {
  const modelName = "OpenSprinkler v2.x";
  const row = { ...evidence, modelName, content: "OpenSprinkler 2.1의 기본 구역은 8개입니다." };
  const applicability = [modelName, "OpenSprinkler 2.1", "OpenSprinkler v2.3"];
  const options = { route: "/api/chat/ask", rows: [row], applicability, generation: "local" };
  for (const scoped of [false, true]) {
    const blocked = runRoute({ ...options, scoped, question: "OpenSprinkler 9.0의 구역 수는?", hybrid: scoped });
    assert.equal(blocked.answerStatus, "insufficient_evidence");
    assert.deepEqual(blocked.citations, []);
    assert.deepEqual(blocked.generationRequests, []);
    const available = runRoute({ ...options, scoped, question: "OpenSprinkler 2.1의 구역 수는?", generation: undefined });
    assert.equal(available.answerStatus, "answered");
    assert.match(available.answer, /8개/);
    assert.deepEqual(available.citations.map(({ chunkId }) => chunkId), [row.chunkId]);
  }
  const aliasPinned = runRoute({ ...options, question: "OpenSprinkler 9.0의 구역 수는?", aliasScope: { value: "OpenSprinkler 2.1", revisionId, revisions: [revisionId] } });
  assert.equal(aliasPinned.answerStatus, "insufficient_evidence");
  assert.deepEqual(aliasPinned.generationRequests, []);
});

test("pinned compatibility questions quote exact predecessor evidence without accepting wrong-model questions", () => {
  const modelName = "emonTH3";
  const applicability = [modelName, "OpenEnergyMonitor emonTH3"];
  const catalogRows = [{ alias: "emonth3", product: "emonth3", revisionId, versions: [] }];
  const aliasScope = { value: modelName, revisionId, revisions: [revisionId] };
  const decoder = { ...evidence, modelName, chunkId: "decoder", content: "emonTH3용 디코더를 사용합니다. emonTH2와 달리 co2 필드가 추가되고 외부 온도와 배터리 값의 배율은 0.01입니다." };
  const radio = { ...decoder, chunkId: "radio", content: "emonTH3의 기본 무선 주파수는 433.92 MHz입니다. freqBand = 49입니다. 기존 emonTH2와 통신할 수 없습니다." };
  const distractor = { ...decoder, chunkId: "other", content: "emonTH3는 emonTH2와 달리 펄스 계수가 기본으로 꺼져 있습니다." };
  const options = { route: "/api/chat/ask", rows: [distractor, decoder, radio], applicability, catalogRows, aliasScope, generation: "local" };
  for (const hybrid of [false, true]) {
    for (const [question, expectedChunk] of [["emonTH3에 emonTH2 디코더를 그대로 써도 돼?", decoder], ["emonTH3 기본 주파수와 freqBand 값은? 기존 emonTH2도 그대로 수신돼?", radio]]) {
      const answer = runRoute({ ...options, hybrid, question });
      assert.equal(answer.answerStatus, "answered", question);
      assert.equal(answer.resolvedModelAlias, modelName);
      assert.deepEqual(answer.citations.map(({ chunkId }) => chunkId), [expectedChunk.chunkId]);
      assert.deepEqual(answer.generationRequests, []);
    }
    for (const question of ["emonTH2 디코더를 그대로 써도 돼?", "emonTH3에 emonTH9 디코더를 그대로 써도 돼?", "emonTH3와 emonTH2 배터리 사용 시간 그대로 맞아?"]) {
      const answer = runRoute({ ...options, hybrid, question });
      assert.equal(answer.answerStatus, "insufficient_evidence", question);
      assert.deepEqual(answer.citations, []);
    }
  }
});

test("explicit document editions must match revision metadata independently of firmware", () => {
  const modelName = "emonTH3";
  const row = { ...evidence, modelName, versionLabel: "문서 Git 83aaea1", content: "emonTH3 기본 보고 주기는 55초입니다." };
  const aliasScope = { value: modelName, revisionId, revisions: [revisionId] };
  const options = { route: "/api/chat/ask", rows: [row], aliasScope, applicability: [modelName], catalogRows: [{ alias: "emonth3", product: "emonth3", revisionId, versions: [] }], editionRows: [{ id: revisionId, versionLabel: row.versionLabel, softwareVersions: ["9.9.9"] }] };
  for (const question of ["emonTH3 문서 v9.9에서 기본 보고 주기는?", "emonTH3 문서 v9.9.9에서 기본 보고 주기는?"]) {
    const blocked = runRoute({ ...options, question, generation: "local" });
    assert.equal(blocked.answerStatus, "insufficient_evidence");
    assert.deepEqual(blocked.citations, []);
    assert.deepEqual(blocked.generationRequests, []);
  }
  const matched = runRoute({ ...options, question: "emonTH3 문서 Git 83aaea1에서 기본 보고 주기는?" });
  assert.equal(matched.answerStatus, "answered");
  assert.match(matched.answer, /55초/);
});

test("explicit IP rating and monetary questions require matching protection or currency evidence", () => {
  const question = "IP67 방수 인증과 물속 허용 깊이는?";
  const options = { route: "/api/chat/ask", generation: "local", hybrid: true };
  const irrelevant = { ...evidence, content: "직사광선을 피합니다. 케이스 크기는 86×86×25.5 mm입니다." };
  for (const rows of [[irrelevant], [{ ...irrelevant, content: "제품은 IP67입니다. 크기는 25.5 mm입니다." }], [{ ...irrelevant, content: "제품은 IP65로 보호됩니다." }]]) {
    const missing = runRoute({ ...options, question, rows });
    assert.equal(missing.answerStatus, "insufficient_evidence");
    assert.deepEqual(missing.generationRequests, []);
  }
  for (const content of ["제품은 IP67이며 수심 1 m까지 일시 침수할 수 있습니다.", "제품은 방수가 아니므로 물에 담그지 마세요."]) {
    const matched = runRoute({ ...options, question, rows: [{ ...irrelevant, content }] });
    assert.equal(matched.answerStatus, "answered");
    assert.deepEqual(matched.generationRequests, []);
    assert.equal(matched.citations[0].excerpt, content);
  }
  const priceQuestion = "도시가스 계량기 1펄스당 정확히 몇 원으로 계산해?";
  const missingPrice = runRoute({ ...options, question: priceQuestion, rows: [{ ...irrelevant, content: "누적 펄스 합계는 wh_accumulator를 사용합니다." }] });
  assert.equal(missingPrice.answerStatus, "insufficient_evidence");
  const actualPrice = runRoute({ ...options, question: priceQuestion, rows: [{ ...irrelevant, content: "1펄스당 2원으로 계산합니다." }] });
  assert.equal(actualPrice.answerStatus, "answered");
  assert.match(actualPrice.answer, /2원/);
  const formula = runRoute({ ...options, question: "단가가 200원일 때 3펄스에 몇 원인지 계산해?", rows: [{ ...irrelevant, content: "요금 = 펄스 수 × 단가입니다." }] });
  assert.equal(formula.answerStatus, "answered");
  assert.match(formula.answer, /펄스 수 × 단가/);
});

test("chat holds an unknown numbered W variant even when its base manual was selected", () => {
  const answer = runRoute({
    ...lipSyncRequest, scoped: true, question: "Pico 3 W에서 내장 플래시 용량은 얼마예요?",
    catalogRows: ["pico", "pico w"].map((alias) => ({ alias, product: "pico", revisionId, versions: [] })),
    expectedCatalogAlias: "pico w", rows: [lipSyncGuide], expectedTerms: []
  });
  assert.equal(answer.answerStatus, "insufficient_evidence");
  assert.deepEqual(answer.citations, []);
  assert.deepEqual(answer.generationRequests, []);
});

test("an unavailable named revision does not reopen chat search across the catalog", () => {
  const answer = runRoute({ ...lipSyncRequest, catalogRows: [{ ...lipSyncCandidate, revisionId: null }],
    rows: [evidence], expectedTerms: [] });
  assert.equal(answer.answerStatus, "insufficient_evidence");
  assert.deepEqual(answer.citations, []);
  assert.deepEqual(answer.generationRequests, []);
});

test("chat holds an explicit model outside the selected manual and revision", () => {
  const answer = runRoute({ ...lipSyncRequest, scoped: true, expectedCatalogAlias: undefined,
    catalogRows: [{ ...lipSyncCandidate, revisionId: "033f0465-fe73-4e1a-9ef2-464de758b554" }], rows: [evidence],
    generationResult: { answer: generatedAnswer, citationIndexes: [1] } });
  assert.equal(answer.answerStatus, "insufficient_evidence");
  assert.deepEqual(answer.citations, []);
  assert.deepEqual(answer.generationRequests, []);
});

test("chat rejects an unregistered version qualifier of the pinned model", () => {
  const alias = "FarmBot Genesis";
  const rows = [{ ...evidence, modelName: alias, content: "FarmBot Genesis v1.8은 겨울 보관 전에 급수를 차단합니다." }];
  const response = runRoute({ route: "/api/chat/ask", rows, question: "FarmBot Genesis v9.9 겨울 보관 절차는?",
    aliasScope: { value: alias, revisionId, revisions: [revisionId] }, applicability: [alias],
    catalogRows: [{ alias: alias.toLowerCase(), product: alias.toLowerCase(), revisionId, versions: ["v1.8"] }] });
  assert.equal(response.answerStatus, "insufficient_evidence");
  assert.deepEqual(response.citations, []);
  assert.equal(response.resolvedModelAlias, undefined);
});

const wioGuide = {
  ...evidence,
  chunkId: "wio-port",
  manualId: "509cdcd7-2ff5-4671-a855-9ac9121b9905",
  revisionId: "033f0465-fe73-4e1a-9ef2-464de758b554",
  title: "Wio Terminal User Guide",
  modelName: "Wio Terminal",
  content: "Wio Terminal을 컴퓨터에 USB-C 포트로 연결합니다."
};
const portComparison = {
  ...lipSyncRequest,
  question: "LipSync와 Wio Terminal의 연결 포트를 비교해 주세요.",
  catalogRows: [lipSyncCandidate, { alias: "wio terminal", product: "wio terminal", revisionId: wioGuide.revisionId, versions: [] }],
  expectedRevisionIds: [lipSyncGuide.revisionId, wioGuide.revisionId]
};

test("chat compares two named products within their eligible revisions and cites both", () => {
  const generated = { answer: "LipSync는 JOY 포트, Wio Terminal은 USB-C 포트를 사용합니다.", citationIndexes: [1, 2] };
  const unrelated = { ...evidence, revisionId: "9f3ed056-cb52-4c40-aee5-faf763b5a23b", score: 2 };
  const answer = runRoute({ ...portComparison, rows: [unrelated, lipSyncGuide, wioGuide], generationResult: generated });
  assert.equal(answer.answerStatus, "answered");
  assert.equal(answer.answer, generated.answer);
  assert.deepEqual(new Set(answer.citations.map(({ revisionId }) => revisionId)), new Set(portComparison.expectedRevisionIds));
});

test("chat skips generation when a named comparison finds evidence for only one side", () => {
  const answer = runRoute({ ...portComparison, rows: [lipSyncGuide] });
  assert.equal(answer.answerStatus, "insufficient_evidence");
  assert.deepEqual(answer.citations, []);
  assert.deepEqual(answer.generationRequests, []);
});

test("chat retains both source excerpts when generation cites only one named product", () => {
  const answer = runRoute({ ...portComparison, rows: [lipSyncGuide, wioGuide] });
  assert.equal(answer.answerStatus, "answered");
  assert.equal(answer.generationRequests.length, 1);
  assert.ok(answer.answer.includes(lipSyncGuide.content));
  assert.ok(answer.answer.includes(wioGuide.content));
  assert.deepEqual(new Set(answer.citations.map(({ revisionId }) => revisionId)), new Set(portComparison.expectedRevisionIds));
});

test("chat keeps a broad comparison prompt but shows only complete matching fallback excerpts", () => {
  const left = { ...lipSyncGuide, content: "LipSync의 연결 포트는 JOY입니다." };
  const right = { ...wioGuide, content: "Wio Terminal의 연결 포트는 USB-C입니다." };
  const supplemental = { ...wioGuide, chunkId: "wio-display", content: "Wio Terminal은 LCD도 지원합니다." };
  const answer = runRoute({ ...portComparison, rows: [left, right, supplemental] });
  assert.equal(answer.answerStatus, "answered");
  assert.equal(answer.generationRequests[0].prompt.evidence.length, 3);
  assert.deepEqual(answer.citations.map(({ chunkId }) => chunkId), [left.chunkId, right.chunkId]);
  assert.ok(answer.answer.includes(left.content) && answer.answer.includes(right.content));
  assert.ok(!answer.answer.includes(supplemental.content));
});

test("cross-revision multi-aspect comparisons preserve exact variants and require all requested aspects", () => {
  const secondRevisionId = "033f0465-fe73-4e1a-9ef2-464de758b554";
  const first = { ...evidence, modelName: "Pico", chunkId: "pico-h-memory", content: "Pico, Pico H, Pico W, Pico WH는 모두 SRAM 264 kB와 플래시 2 MB를 제공합니다." };
  const second = { ...first, chunkId: "pico2-w-memory", revisionId: secondRevisionId, modelName: "Pico 2", content: "Pico 2 W의 SRAM은 520 kB이고 내장 플래시는 4 MB입니다. 무선 기능이 추가되어도 최대 클록은 150 MHz입니다." };
  const firstLed = { ...first, chunkId: "pico-h-led", content: "Pico H의 내장 LED는 GP25로 제어합니다." };
  const secondLed = { ...second, chunkId: "pico2-w-led", content: "Pico 2 W의 내장 LED는 WL_GPIO0으로 제어합니다." };
  const wrongFirst = { ...first, chunkId: "pico-wh-led", content: "Pico WH의 내장 LED는 WL_GPIO0으로 제어합니다." };
  const wrongSecond = { ...second, chunkId: "pico2-base-led", content: "Pico 2의 내장 LED는 GP25로 제어합니다." };
  const wrongMemory = { ...second, chunkId: "pico2-base-memory", content: "Pico 2의 SRAM은 520 kB이고 내장 플래시는 4 MB입니다." };
  const firstWireless = { ...first, chunkId: "pico-h-wireless", content: "Pico H에는 무선 기능은 없습니다." };
  const secondWireless = { ...second, chunkId: "pico2-w-wireless", content: "Pico 2 W는 Wi-Fi와 Bluetooth를 지원합니다." };
  const rows = [wrongFirst, wrongSecond, wrongMemory, firstLed, first, second, secondLed];
  const catalogRows = [
    { alias: "pico h", product: "pico-family", revisionId, versions: [] },
    { alias: "pico 2 w", product: "pico2-family", revisionId: secondRevisionId, versions: [] }
  ];
  const options = { route: "/api/chat/ask", scoped: false, rows, catalogRows, generation: "local", applicability: ["Pico", "Pico H", "Pico W", "Pico WH", "Pico 2", "Pico 2 W"], expectedRevisionIds: [revisionId, secondRevisionId] };
  for (const hybrid of [false, true]) {
    const question = "Pico H와 Pico 2 W의 SRAM과 내장 LED 제어 핀 비교";
    const complete = runRoute({ ...options, question, hybrid });
    assert.equal(complete.answerStatus, "answered");
    assert.deepEqual(complete.citations.map(({ chunkId }) => chunkId).sort(), [first.chunkId, firstLed.chunkId, second.chunkId, secondLed.chunkId].sort());
    assert.deepEqual(complete.generationRequests, []);
    const missing = runRoute({ ...options, hybrid, question: "Pico H와 Pico 2 W의 SRAM과 내장 스피커 출력 비교" });
    assert.equal(missing.answerStatus, "insufficient_evidence");
    assert.deepEqual(missing.citations, []);
    const unavailableVariant = runRoute({ ...options, hybrid, rows: rows.filter((row) => row !== secondLed), question });
    assert.equal(unavailableVariant.answerStatus, "insufficient_evidence");
    const memory = runRoute({ ...options, hybrid, question: "Pico H와 Pico 2 W의 SRAM과 내장 플래시 용량 비교" });
    assert.equal(memory.answerStatus, "answered");
    assert.deepEqual(memory.citations.map(({ chunkId }) => chunkId).sort(), [first.chunkId, second.chunkId].sort());
    const wireless = runRoute({ ...options, hybrid, rows: [...rows, firstWireless, secondWireless], question: "Pico H와 Pico 2 W의 무선 기능과 내장 LED 제어 핀 비교" });
    assert.equal(wireless.answerStatus, "answered");
    assert.deepEqual(wireless.citations.map(({ chunkId }) => chunkId).sort(), [firstWireless.chunkId, firstLed.chunkId, secondWireless.chunkId, secondLed.chunkId].sort());
    assert.match(wireless.answer, /Wi-Fi와 Bluetooth를 지원/);
  }
});

test("an iPad edition comparison keeps both matching excerpts and qualifies their shared title", () => {
  const base = { ...evidence, title: "iPad User Guide", modelName: "iPad 2" };
  const earlier = { ...base, chunkId: "settings-61", versionLabel: "iOS 6.1", softwareVersion: "iOS 6.1", content: "Use the iOS 6.1 Settings menu." };
  const later = { ...base, chunkId: "settings-71", revisionId: "033f0465-fe73-4e1a-9ef2-464de758b554",
    versionLabel: "iOS 7.1", softwareVersion: "iOS 7.1", content: "Use the iOS 7.1 Control Center." };
  const answer = runRoute({ route: "/api/chat/ask", scoped: false, question: "Compare settings on iPad 2 iOS 6.1 vs iOS 7.1.",
    generation: "local", generationResult: { answer: "Use Control Center in both versions.", citationIndexes: [1, 2] },
    expectedRevisionIds: [earlier.revisionId, later.revisionId],
    rows: [earlier, later], catalogRows: [earlier, later].map(({ revisionId, softwareVersion }) =>
      ({ alias: "ipad 2", product: "ipad 2", revisionId, versions: [softwareVersion] })) });
  assert.equal(answer.answerStatus, "answered");
  assert.deepEqual(answer.generationRequests, []);
  assert.match(answer.answer, /Excerpt from iPad User Guide · iOS 6\.1\./);
  assert.match(answer.answer, /Excerpt from iPad User Guide · iOS 7\.1\./);
  assert.deepEqual(answer.citations.map(({ revisionId }) => revisionId), [earlier.revisionId, later.revisionId]);
});

test("chat does not send an incomplete comparison to Gemini when one product is local-only", () => {
  const shareable = { ...wioGuide, localOnly: false };
  const answer = runRoute({ ...portComparison, generation: "gemini", externalAiConsent: true, rows: [shareable, lipSyncGuide] });
  assert.equal(answer.answerStatus, "answered");
  assert.deepEqual(answer.generationRequests, []);
  assert.deepEqual(new Set(answer.citations.map(({ revisionId }) => revisionId)), new Set(portComparison.expectedRevisionIds));
});

test("chat rejects a comparison against an unregistered qualifier of a known product", () => {
  const answer = runRoute({ ...lipSyncRequest, question: "LipSync vs LipSync V7 연결 포트 비교", rows: [lipSyncGuide],
    expectedCatalogAlias: undefined });
  assert.equal(answer.answerStatus, "insufficient_evidence");
  assert.deepEqual(answer.citations, []);
  assert.deepEqual(answer.generationRequests, []);
});

const steadyYellowCondition = "노란색으로 계속 켜져 있으면 전원이 꺼진 상태에서 충전 중입니다.";
const lemurLedGuide = {
  ...wioGuide,
  chunkId: "lemur-led",
  title: "Lemur Pro 외관과 단축키 안내",
  modelName: "lemp14-b",
  pdfUrl: null,
  sectionUrl: "https://example.test/lemur#led-indicators",
  content: `전원·충전 LED가 녹색으로 계속 켜져 있으면 노트북이 작동 중입니다. ${steadyYellowCondition}`
};
const lipSyncLedGuide = {
  ...lipSyncGuide,
  chunkId: "lipsync-led",
  pageStart: 14,
  pageEnd: 14,
  content: "LipSync의 USB Mouse 모드 표시등은 보라색이고 USB Gamepad 모드 표시등은 노란색입니다."
};
const ledComparison = {
  ...lipSyncRequest,
  question: "LipSync와 lemp14-b의 표시등 색을 비교해 주세요.",
  catalogRows: [lipSyncCandidate, { alias: "lemp14-b", product: "lemp14-b", revisionId: lemurLedGuide.revisionId, versions: [] }],
  expectedRevisionIds: [lipSyncLedGuide.revisionId, lemurLedGuide.revisionId]
};

test("chat preserves the power-off requirement in a comparison even when a complete quote accompanies an incomplete answer", () => {
  const unused = { ...lipSyncLedGuide, chunkId: "unused-led-manual-setup", content: "기기 설정 메뉴에서 언어를 바꿀 수 있습니다." };
  const generated = {
    answer: "LipSync의 USB Gamepad 모드 표시등은 노란색입니다. lemp14-b의 전원 LED는 노란색으로 계속 켜져 있으면 충전 중입니다.",
    citationIndexes: [1, 3],
    citationQuotes: [{ index: 3, text: steadyYellowCondition }]
  };
  for (const generation of ["local", "gemini"]) {
    const rows = [lipSyncLedGuide, unused, lemurLedGuide].map((row) => ({ ...row, localOnly: generation === "local" }));
    const answer = runRoute({ ...ledComparison, rows, generation, externalAiConsent: generation === "gemini", generationResult: generated });
    assert.equal(answer.answerStatus, "answered");
    assert.equal(answer.generationRequests.length, 1);
    assert.ok(answer.answer.includes(lipSyncLedGuide.content));
    assert.ok(answer.answer.includes(lemurLedGuide.content));
    assert.ok(!answer.answer.includes(unused.content));
    assert.deepEqual(answer.citations.map(({ chunkId }) => chunkId), [lipSyncLedGuide.chunkId, lemurLedGuide.chunkId]);
    assert.equal(answer.citations[0].pdfPageUrl, `${lipSyncLedGuide.pdfUrl}#page=14`);
    assert.equal(answer.citations[1].sectionUrl, lemurLedGuide.sectionUrl);
    for (const row of [lipSyncLedGuide, lemurLedGuide]) assert.ok(answer.answer.includes(row.title));
  }
});

test("chat does not borrow a power-off condition from the other product in a comparison", () => {
  const firstSource = {
    ...lipSyncLedGuide,
    content: "LipSync의 USB Gamepad 모드 표시등은 노란색입니다. 전원이 꺼진 상태에서는 설정할 수 없습니다."
  };
  const answer = runRoute({ ...ledComparison, rows: [firstSource, lemurLedGuide], generationResult: {
    answer: "LipSync는 전원이 꺼진 상태에서는 설정할 수 없습니다. lemp14-b의 노란색 표시등이 계속 켜져 있으면 충전 중입니다.",
    citationIndexes: [1, 2]
  } });
  assert.equal(answer.answerStatus, "answered");
  assert.ok(answer.answer.includes(steadyYellowCondition));
  assert.deepEqual(answer.citations.map(({ chunkId, excerpt }) => [chunkId, excerpt]), [
    [firstSource.chunkId, firstSource.content], [lemurLedGuide.chunkId, lemurLedGuide.content]
  ]);
});

test("chat uses the cited lower-ranked excerpt when generation reverses an operating condition", () => {
  const scope = { ...lemurLedGuide, manualId: id, revisionId };
  const unrelated = { ...scope, chunkId: "unrelated-top-result", content: "Fn+F2는 마이크 음소거를 전환합니다." };
  const answer = runRoute({ route: "/api/chat/ask", generation: "local", rows: [unrelated, scope],
    question: "lemp14-b의 노란색 전원 LED가 계속 켜져 있으면 무슨 뜻인가요?",
    generationResult: {
      answer: "노란색 전원 LED가 계속 켜져 있으면 전원이 켜진 상태에서 충전 중입니다.", citationIndexes: [2]
    }
  });
  assert.equal(answer.answerStatus, "answered");
  assert.ok(answer.answer.includes(steadyYellowCondition));
  assert.ok(!answer.answer.includes(unrelated.content));
  assert.deepEqual(answer.citations.map(({ chunkId }) => chunkId), [scope.chunkId]);
});

test("chat keeps translations that preserve the operating condition and claims that do not use it", () => {
  const scope = { ...lemurLedGuide, manualId: id, revisionId,
    content: `${lemurLedGuide.content} USB-C 포트는 노트북 왼쪽에 있습니다.` };
  for (const [question, expected] of [
    ["What does the solid yellow power LED mean?", "A solid yellow power LED means the laptop is charging while powered off."],
    ["노란색 전원 LED가 계속 켜져 있으면 무슨 뜻인가요?", "노란색 전원 LED가 계속 켜져 있으면 노트북을 끈 채 충전 중이라는 뜻입니다."],
    ["녹색 전원 LED가 계속 켜져 있으면 무슨 뜻인가요?", "녹색 전원 LED가 계속 켜져 있으면 작동 중입니다."],
    ["USB-C 포트는 어디에 있나요?", "USB-C 포트는 왼쪽에 있습니다."]
  ]) {
    const answer = runRoute({ route: "/api/chat/ask", generation: "local", question, rows: [scope],
      generationResult: { answer: expected, citationIndexes: [1] } });
    assert.equal(answer.answerStatus, "answered", question);
    assert.equal(answer.answer, expected, question);
    assert.equal(answer.citations[0].sectionUrl, scope.sectionUrl);
  }
});

test("production excludes uploaded evidence and chat citations use the same link boundary", () => {
  const upload = { ...physicalPdf, manualRightsStatus: "user_provided" };
  const production = runRoute({ route: "/api/rag/search", rows: [upload], environment: "production" });
  assert.deepEqual(production.evidence, []);
  const answer = runRoute({ route: "/api/chat/ask", rows: [upload] });
  assert.equal(answer.citations.length, 1);
  for (const key of Object.keys(publishedLinks)) assert.equal(answer.citations[0][key], null);
  assert.equal(answer.citations[0].pdfPageUrl, null);
  assert.equal(answer.citations[0].excerpt, evidence.content);
});

test("chat citations include the published PDF page link and preserve the original URL", () => {
  const answer = runRoute({ route: "/api/chat/ask", rows: [physicalPdf], environment: "production" });
  const [citation] = answer.citations;
  assert.equal(citation.pdfUrl, physicalPdf.pdfUrl);
  assert.equal(citation.pdfPageUrl, `${physicalPdf.pdfUrl}#page=4`);
  assert.equal(citation.excerpt, physicalPdf.content);
  assert.ok(!Object.hasOwn(citation, "parserVersion"));
});

const chargingQuote = "The charging indicator turns off when the battery is fully charged.";
const chargingPages = ["Use the supplied charging cable before the first start.", chargingQuote];
const chargingChunk = { ...physicalPdf, content: chargingPages.join("\n\n") };
const chargingRequest = {
  route: "/api/chat/ask", rows: [chargingChunk], generation: "local", question: "충전 완료되면 표시등은요?",
  generationResult: { answer: "표시등이 꺼집니다.", citationIndexes: [1], citationQuotes: [{ index: 1, text: chargingQuote }] }
};
const chargingPageRows = chargingPages.map((text, index) => ({
  chunkId: chargingChunk.chunkId, pageNumber: 4 + index, text, pdfUrl: chargingChunk.pdfUrl
}));

test("chat opens the verified physical page and keeps the original citation range", () => {
  const answer = runRoute({ ...chargingRequest, pdfPages: chargingPageRows });
  const [citation] = answer.citations;
  assert.equal(answer.pageReads, 1);
  assert.equal(answer.answerStatus, "answered");
  assert.equal(answer.answer, chargingRequest.generationResult.answer);
  assert.deepEqual([citation.pageStart, citation.pageEnd], [4, 5]);
  assert.equal(citation.excerpt, chargingChunk.content);
  assert.equal(citation.pdfEvidencePage, 5);
  assert.equal(citation.pdfPageUrl, `${chargingChunk.pdfUrl}#page=5`);
  assert.equal(answer.generationRequests[0].prompt.evidence[0].locatePdfPage, true);
  assert.ok(!Object.hasOwn(answer, "citationQuotes"));
  assert.ok(!Object.hasOwn(citation, "citationQuotes"));
});

test("chat retains its answer and start link on ambiguous pages or lookup failure", () => {
  for (const pdfPages of [chargingPageRows.map((row) => ({ ...row, text: chargingQuote })), null]) {
    const answer = runRoute({ ...chargingRequest, pdfPages });
    assert.equal(answer.pageReads, 1);
    assert.equal(answer.answer, chargingRequest.generationResult.answer);
    assert.equal(answer.citations[0].pdfPageUrl, `${chargingChunk.pdfUrl}#page=4`);
    assert.ok(!Object.hasOwn(answer.citations[0], "pdfEvidencePage"));
  }
});

test("raw search and restricted chat evidence skip exact PDF page lookup", () => {
  const search = runRoute({ route: "/api/rag/search", rows: [chargingChunk], pdfPages: chargingPageRows });
  assert.equal(search.pageReads, 0);
  assert.equal(search.evidence[0].pdfPageUrl, `${chargingChunk.pdfUrl}#page=4`);

  const upload = { ...chargingChunk, revisionRightsStatus: "user_provided" };
  const answer = runRoute({ ...chargingRequest, rows: [upload], pdfPages: chargingPageRows });
  assert.equal(answer.pageReads, 0);
  assert.equal(answer.citations[0].pdfPageUrl, null);
  assert.ok(!Object.hasOwn(answer.generationRequests[0].prompt.evidence[0], "locatePdfPage"));
});

for (const generation of ["gemini", "local"]) {
  test(`chat returns a primary warning verbatim with its citation even when ${generation} generation is enabled`, () => {
    const procedure = { ...evidence, contentType: "procedure", localOnly: generation === "local" };
    const warning = {
      ...procedure,
      chunkId: "ch2",
      content: "Do not disconnect power during an update.\n\nWait until the status light stops blinking.",
      contentType: "warning",
      pageStart: 7,
      pageEnd: 7,
      sectionUrl: "https://example.test/guide#update"
    };
    const warningAnswer = runRoute({ route: "/api/chat/ask", rows: [warning, procedure], generation, externalAiConsent: generation === "gemini" });
    assert.deepEqual(warningAnswer.generationRequests, []);
    assert.equal(warningAnswer.answerStatus, "answered");
    assert.equal(warningAnswer.answer, `Excerpt from ${warning.title}.\n\n${warning.content}`);
    assert.equal(warningAnswer.citations.length, 1);
    const [citation] = warningAnswer.citations;
    assert.equal(citation.chunkId, warning.chunkId);
    assert.equal(citation.contentType, "warning");
    assert.equal(citation.excerpt, warning.content);
    assert.equal(citation.pageStart, warning.pageStart);
    assert.equal(citation.sectionUrl, warning.sectionUrl);

    const procedureAnswer = runRoute({ route: "/api/chat/ask", rows: [procedure, warning], generation, externalAiConsent: generation === "gemini" });
    assert.equal(procedureAnswer.generationRequests.length, 1);
    assert.equal(procedureAnswer.answer, generatedAnswer);
    assert.equal(procedureAnswer.citations[0].chunkId, procedure.chunkId);
    const [request] = procedureAnswer.generationRequests;
    assert.equal(request.evidenceCount, 2);
    assert.deepEqual(request.prompt.evidence.map((row) => row.excerpt), [procedure.content, warning.content]);
    assert.equal(request.primaryOnlyPrompt, undefined);
  });
}

test("chat offers a local focused retry with the first excerpt of the same revision", () => {
  const question = "How do I start it?";
  const nextExcerpt = { ...evidence, chunkId: "ch2", content: "Wait for the ready light." };
  const options = { route: "/api/chat/ask", generation: "local", question, expectedLimit: 5 };
  const answer = runRoute({ ...options, rows: [evidence, nextExcerpt] });
  assert.equal(answer.generationRequests.length, 1);
  const [request] = answer.generationRequests;
  assert.equal(request.evidenceCount, 2);
  assert.equal(request.prompt.question, question);
  assert.deepEqual(request.prompt.evidence.map((row) => row.excerpt), [evidence.content, nextExcerpt.content]);
  assert.deepEqual(request.primaryOnlyPrompt, { question, evidence: [request.prompt.evidence[0]] });
  assert.equal(request.primaryOnlyPrompt.evidence[0].number, 1);

  const singleExcerptAnswer = runRoute({ ...options, rows: [evidence] });
  assert.equal(singleExcerptAnswer.generationRequests.length, 1);
  assert.equal(singleExcerptAnswer.generationRequests[0].evidenceCount, 1);
  assert.equal(singleExcerptAnswer.generationRequests[0].primaryOnlyPrompt, undefined);
});

test("chat chooses the notice language from the question, including mixed model labels", () => {
  const request = { route: "/api/chat/ask", question: "How do I charge 리브렘 5?" };
  const missing = runRoute({ ...request, rows: [] });
  const declined = runRoute({ ...request, rows: [evidence], generation: "local", generationResult: null });
  for (const answer of [missing, declined]) {
    assert.equal(answer.answerStatus, "insufficient_evidence");
    assert.match(answer.answer, /^I couldn’t find an answer/);
    assert.deepEqual(answer.citations, []);
  }

  const korean = runRoute({ ...request, rows: [], question: "Raspberry Pi AI Camera의 설정 방법을 알려주세요." });
  assert.match(korean.answer, /^설명서에서/);

  const other = { ...evidence, manualId: "509cdcd7-2ff5-4671-a855-9ac9121b9905", revisionId: "f84b2de6-33c0-4a50-8a62-47131782ceee" };
  const clarify = runRoute({ ...request, question: "Power: how do I start the device?", scoped: false, catalogRows: [], rows: [evidence, other] });
  assert.equal(clarify.answerStatus, "insufficient_evidence");
  assert.match(clarify.answer, /^Choose a product or manual edition/);
  assert.equal(clarify.clarification.options.length, 2);
  assert.deepEqual(clarify.citations, []);

  const warning = { ...evidence, contentType: "warning", content: "업데이트 중에는 전원을 끄지 마세요." };
  const quoted = runRoute({ ...request, rows: [warning], generation: "local" });
  assert.deepEqual(quoted.generationRequests, []);
  assert.equal(quoted.answer, `Excerpt from ${warning.title}.\n\n${warning.content}`);
  assert.equal(quoted.citations[0].excerpt, warning.content);
});

test("a follow-up naming another manufacturer only retrieves its manuals", () => {
  const options = {
    route: "/api/chat/ask", scoped: false, recentQuestions: ["Army Range No. 5: 조리면은요?"],
    question: "LG 오븐은 어떻게 청소하나요?",
    manufacturerLabels: [{ name: "LG", manufacturerId: id }, { name: "오븐", manufacturerId: null }],
    expectedRevisionIds: [revisionId]
  };
  const other = { ...evidence, revisionId: id, manufacturerName: "Other", content: "오븐 청소 방법입니다." };
  for (const hybrid of [false, true]) {
    const missing = runRoute({ ...options, hybrid, rows: [other] });
    assert.deepEqual(missing.citations, []);
    const found = runRoute({ ...options, hybrid, rows: [other, { ...evidence, manufacturerName: "LG", content: "오븐을 청소할 때는 부드러운 천으로 닦습니다." }] });
    assert.equal(found.citations[0].revisionId, revisionId);
  }
});

test("chat sends one inherited question only to the local model on authenticated follow-ups", () => {
  const previousQuestion = "리브렘 5의 충전 표시등은 어떤 색인가요?";
  const question = "What about when it is fully charged?";
  const request = {
    route: "/api/chat/ask", question, scoped: false,
    catalogRows: [{ alias: "리브렘 5", product: "librem 5", revisionId, versions: [] }],
    recentQuestions: [previousQuestion, "Should I install an operating system on an unrelated device?"]
  };
  const content = "The indicator turns off when the battery is fully charged.";
  const row = { ...evidence, modelName: "Librem 5", content };
  const local = runRoute({ ...request, generation: "local", rows: [row, { ...row, chunkId: "ch2" }] });
  assert.equal(local.generationRequests[0].prompt.question, question);
  assert.equal(local.generationRequests[0].prompt.previousQuestion, previousQuestion);
  assert.equal(local.generationRequests[0].primaryOnlyPrompt.previousQuestion, previousQuestion);
  assert.equal(local.citations[0].excerpt, content);

  const cloud = runRoute({ ...request, generation: "gemini", externalAiConsent: true, rows: [{ ...row, localOnly: false }] });
  assert.equal(cloud.generationRequests[0].prompt.question, question);
  assert.equal(Object.hasOwn(cloud.generationRequests[0].prompt, "previousQuestion"), false);

  const explicit = runRoute({ ...request, scoped: true, generation: "local", rows: [row] });
  assert.equal(Object.hasOwn(explicit.generationRequests[0].prompt, "previousQuestion"), false);
});

test("chat keeps both sides of a comparison in local generation", () => {
  const primary = { ...evidence, modelName: "Model A1" };
  const sameRevision = { ...primary, chunkId: "ch2", content: "Wait for the ready light." };
  const differentRevision = {
    ...evidence, manualId: "509cdcd7-2ff5-4671-a855-9ac9121b9905", revisionId: "f84b2de6-33c0-4a50-8a62-47131782ceee",
    chunkId: "ch3", modelName: "Model B2", content: "Press the start button twice to start."
  };
  const answer = runRoute({
    route: "/api/chat/ask", generation: "local", scoped: false,
    question: "Compare Model A1 vs Model B2 startup.", rows: [primary, sameRevision, differentRevision]
  });
  assert.equal(answer.generationRequests.length, 1);
  const [request] = answer.generationRequests;
  assert.equal(request.evidenceCount, 3);
  assert.deepEqual(request.prompt.evidence.map((row) => row.model), ["Model A1", "Model A1", "Model B2"]);
  assert.equal(request.primaryOnlyPrompt, undefined);
});

const [sideKick] = JSON.parse(readFileSync(new URL("../examples/manual-lulzbot-taz-sidekick.json", import.meta.url), "utf8"));
const sideKickComparison = {
  ...physicalPdf,
  title: sideKick.title,
  modelName: sideKick.modelName,
  pdfUrl: sideKick.pdfUrl,
  attribution: sideKick.revisionMetadata.attribution,
  pageStart: 61,
  pageEnd: 61,
  content: sideKick.pageNotes.find((note) => note.pageNumber === 61 && note.contentType === "reference").content
};

test("chat finds shared PDF comparison evidence below the first five ranked chunks", () => {
  const irrelevant = Array.from({ length: 6 }, (_, index) => ({
    ...sideKickComparison, chunkId: `unrelated-${index}`, content: "Check the status light."
  }));
  for (const [question, scoped] of [
    ["LulzBot TAZ SideKick 289와 LulzBot TAZ SideKick 747의 자동 베드 측정 지점 수 차이는?", true],
    ["TAZ SideKick 289 vs TAZ SideKick 747: how many bed probe points?", false]
  ]) {
    const answer = runRoute({
      route: "/api/chat/ask", environment: "production", question, scoped, expectedLimit: 10,
      ...(scoped && { aliasScope: { value: "LulzBot TAZ SideKick 747", revisionId, revisions: [revisionId] } }),
      rows: [...irrelevant, sideKickComparison],
      applicability: sideKick.applicableModels
    });
    assert.equal(answer.answerStatus, "answered");
    assert.match(answer.answer, /289는 9개.*747은 16개/);
    assert.deepEqual(answer.citations.map(({ pdfPageUrl }) => pdfPageUrl), [`${sideKick.pdfUrl}#page=61`]);
    assert.equal(answer.citations[0].attribution.licenseName, "CC BY-SA 4.0");
  }
});

test("chat requires registered model coverage in shared-edition evidence and citations", () => {
  const question = "Compare TAZ SideKick 289 vs TAZ SideKick 747 bed probe points.";
  const left = { ...sideKickComparison, content: "TAZ SideKick 289 probes 9 points." };
  const right = { ...sideKickComparison, chunkId: "ch2", content: "TAZ SideKick 747 probes 16 points." };
  const options = { route: "/api/chat/ask", environment: "production", question, expectedLimit: 10, applicability: sideKick.applicableModels };
  const split = runRoute({ ...options, rows: [left, right], generation: "local",
    generationResult: { answer: left.content, citationIndexes: [1] } });
  assert.equal(split.generationRequests[0].primaryOnlyPrompt, undefined);
  assert.equal(split.answerStatus, "answered");
  assert.match(split.answer, /289 probes 9 points[\s\S]*747 probes 16 points/);
  assert.deepEqual(split.citations.map(({ chunkId }) => chunkId), [left.chunkId, right.chunkId]);

  const unregistered = runRoute({ ...options, rows: [sideKickComparison], applicability: ["TAZ SideKick 289"] });
  const similarCode = runRoute({ ...options, rows: [left, { ...right, content: right.content.replace("747", "7470") }] });
  const sameAlias = runRoute({ ...options, question: "LulzBot TAZ SideKick 289 vs TAZ SideKick 289 comparison.", rows: [left, right] });
  for (const result of [unregistered, similarCode, sameAlias]) {
    assert.equal(result.answerStatus, "insufficient_evidence");
    assert.deepEqual(result.citations, []);
  }
});

test("shared-edition multi-aspect comparison requires every requested aspect for each model", () => {
  const applicability = ["Pico 2", "Pico 2 W"];
  const catalogRows = applicability.map((model) => ({ alias: model.toLowerCase(), product: "pico 2", revisionId, versions: [] }));
  const first = { ...evidence, modelName: "Pico 2", chunkId: "base", content: "Pico 2의 LED는 GP25로 제어합니다." };
  const second = { ...first, chunkId: "wireless", content: "Pico 2 W의 LED는 WL_GPIO0으로 제어합니다." };
  const baseBattery = { ...first, chunkId: "base-battery", content: "Pico 2의 배터리는 500 mAh입니다." };
  const wirelessBattery = { ...first, chunkId: "wireless-battery", content: "Pico 2 W의 배터리는 800 mAh입니다." };
  const options = { route: "/api/chat/ask", scoped: false, applicability, catalogRows, generation: "local" };
  const questions = ["Pico 2와 Pico 2 W의 LED 제어 핀과 배터리 용량 비교", "Pico 2와 Pico 2 W의 LED 제어 핀, 배터리 용량 비교"];
  for (const question of questions) {
    const missing = runRoute({ ...options, question, rows: [first, second] });
    assert.equal(missing.answerStatus, "insufficient_evidence");
    assert.deepEqual(missing.citations, []);
    assert.deepEqual(missing.generationRequests, []);
  }
  const question = questions[0];
  const oneBattery = runRoute({ ...options, question, rows: [first, second, wirelessBattery], hybrid: true });
  assert.equal(oneBattery.answerStatus, "insufficient_evidence");
  const sameChunkMissing = { ...first, content: `${first.content} ${second.content} ${wirelessBattery.content}` };
  const incomplete = runRoute({ ...options, question, rows: [sameChunkMissing] });
  assert.equal(incomplete.answerStatus, "insufficient_evidence");
  const sameSentenceMissing = { ...first, content: "Pico 2의 LED는 GP25, Pico 2 W의 LED는 WL_GPIO0이고 배터리는 800 mAh입니다." };
  const incompleteSentence = runRoute({ ...options, question, rows: [sameSentenceMissing] });
  assert.equal(incompleteSentence.answerStatus, "insufficient_evidence");
  const complete = runRoute({ ...options, question, rows: [first, second, baseBattery, wirelessBattery], hybrid: true });
  assert.equal(complete.answerStatus, "answered");
  assert.equal(complete.resolvedModelAlias, undefined);
  assert.deepEqual(complete.citations.map(({ chunkId }) => chunkId).sort(), ["base", "base-battery", "wireless", "wireless-battery"]);
  assert.match(complete.answer, /500 mAh/);
  assert.match(complete.answer, /800 mAh/);
  assert.deepEqual(complete.generationRequests, []);
});

test("shared display comparison requires each aspect and preserves separately stated touch counts", () => {
  const applicability = ["Touch Display 2 5인치", "Touch Display 2 10인치"];
  const catalogRows = applicability.map((model) => ({ alias: model.toLowerCase(), product: "touch display 2", revisionId, versions: [] }));
  const row = { ...evidence, modelName: "Touch Display 2", content: "Touch Display 2 5인치는 해상도 720 × 1280이며 최대 5점 동시 터치를 지원합니다. 10인치는 해상도 1200 × 1920이며 최대 10점 동시 터치를 지원합니다." };
  const options = { route: "/api/chat/ask", scoped: false, applicability, catalogRows, rows: [row] };
  const missing = runRoute({ ...options, question: "Touch Display 2 5인치와 Touch Display 2 10인치의 해상도와 내장 스피커 출력 비교" });
  assert.equal(missing.answerStatus, "insufficient_evidence");
  assert.deepEqual(missing.citations, []);
  const complete = runRoute({ ...options, question: "Touch Display 2 5인치와 Touch Display 2 10인치의 해상도와 동시 터치 지점 수 비교" });
  assert.equal(complete.answerStatus, "answered");
  assert.match(complete.answer, /720 × 1280.*5점.*1200 × 1920.*10점/);
});

test("chat rejects an unsupported electrical value after a focused retry", () => {
  const primary = { ...evidence, content: "Supply 5 V to the device." };
  const options = {
    route: "/api/chat/ask", generation: "local", question: "What voltage do I supply?",
    rows: [primary, { ...evidence, chunkId: "ch2", content: "Check the power indicator." }]
  };
  const invalidAnswer = { answer: "Supply 50 V to the device.", citationIndexes: [1] };
  const focused = runRoute({ ...options, generationResult: { ...invalidAnswer, usedPrimaryOnly: true } });
  assert.ok(focused.generationRequests[0].primaryOnlyPrompt);
  assert.equal(focused.answerStatus, "insufficient_evidence");
  assert.deepEqual(focused.citations, []);
  assert.doesNotMatch(focused.answer, /50 V/);

  const firstAttempt = runRoute({ ...options, generationResult: invalidAnswer });
  assert.equal(firstAttempt.answerStatus, "answered");
  assert.equal(firstAttempt.answer, `Excerpt from ${primary.title}.\n\n${primary.content}`);
  assert.equal(firstAttempt.citations.length, 1);
  assert.equal(firstAttempt.citations[0].excerpt, primary.content);
});

test("chat replaces an ungrounded model number with the cited excerpt", () => {
  const row = { ...evidence, modelName: "Librem 16", content: "Librem 16에는 2280 규격 M.2 슬롯이 두 개 있습니다." };
  const result = runRoute({
    route: "/api/chat/ask", generation: "local", rows: [row],
    question: "리브렘 16의 M.2 슬롯은 몇 개인가요?",
    generationResult: { answer: "리브렘 1: 슬롯은 두 개입니다.", citationIndexes: [1] }
  });
  assert.equal(result.answerStatus, "answered");
  assert.equal(result.answer, `${row.title}에서 찾은 발췌문입니다.\n\n${row.content}`);
  assert.equal(result.citations[0].modelName, "Librem 16");
});

test("display questions requesting both measurements keep the cited specifications", () => {
  const [display] = JSON.parse(readFileSync(new URL("../examples/manual-raspberry-pi-touch-display.json", import.meta.url), "utf8"));
  const features = {
    ...evidence,
    modelName: display.modelName,
    sectionUrl: display.sections.find(({ sectionKey }) => sectionKey === "features").metadata.sourceUrl,
    content: display.chunks.find(({ sectionKey }) => sectionKey === "features").content
  };
  const question = "화면의 기본 해상도와 동시에 터치할 수 있는 지점은 몇 개인가요?";
  const partial = "화면의 기본 해상도와 동시에 터치할 수 있는 지점은 최대 10개입니다.";
  const complete = "해상도는 800 × 480 픽셀이고, 동시 터치는 최대 10점입니다.";
  const control = { ...features, content: "콘솔 옵션은 video=DSI-1:800x480@60입니다. 최대 10점 동시 터치를 지원합니다." };
  for (const [asked, generated, row, expected] of [
    [question, partial, features, features.content],
    [question, "해상도는 800 × 480 픽셀입니다.", features, features.content],
    [question, "해상도는 800 × 480 픽셀이고, 동시 터치는 최대 2점입니다.", features, features.content],
    [question, complete, features, complete],
    ["동시에 터치할 수 있는 지점은 몇 개인가요?", "동시 터치는 최대 10점입니다.", features, "동시 터치는 최대 10점입니다."],
    [question, partial, control, partial]
  ]) {
    const result = runRoute({
      route: "/api/chat/ask", generation: "local", rows: [row], question: asked,
      generationResult: { answer: generated, citationIndexes: [1] }
    });
    assert.equal(result.answerStatus, "answered");
    assert.ok(result.answer.endsWith(expected), `${asked}\n${result.answer}`);
    assert.deepEqual(result.citations.map(({ sectionUrl }) => sectionUrl), [features.sectionUrl]);
  }
});

test("shared display guides keep resolution and touch count tied to the selected screen size", () => {
  const [display] = JSON.parse(readFileSync(new URL("../examples/manual-raspberry-pi-touch-display-2.json", import.meta.url), "utf8"));
  const features = {
    ...evidence,
    modelName: display.modelName,
    sectionUrl: display.sections.find(({ sectionKey }) => sectionKey === "features").metadata.sourceUrl,
    content: display.chunks.find(({ sectionKey }) => sectionKey === "features").content
  };
  const question = "What is the resolution and how many simultaneous touch points does it support?";
  for (const [aliasSize, resolution, count] of [["７인치", "720 × 1280", 5], ["10‑inch", "1200 × 1920", 10]]) {
    const alias = `Touch Display 2 ${aliasSize}`;
    const correct = `The resolution is ${resolution} pixels and it supports ${count} simultaneous touch points.`;
    const wrong = count === 10 ? correct.replace(resolution, "720 × 1280") : correct.replace("5 simultaneous", "10 simultaneous");
    const wrongLabel = `The ${count === 10 ? 7 : 10}-inch model. ${correct}`;
    for (const [generatedAnswer, expected] of [[correct, correct], [wrong, features.content], [wrongLabel, features.content]]) {
      const result = runRoute({
        route: "/api/chat/ask", generation: "local", rows: [features],
        aliasScope: { value: alias, revisionId, revisions: [revisionId] },
        question,
        generationResult: { answer: generatedAnswer, citationIndexes: [1] }
      });
      assert.equal(result.generationRequests[0].prompt.selectedModel, alias);
      assert.equal(result.answerStatus, "answered");
      assert.ok(result.answer.endsWith(expected), result.answer);
      assert.deepEqual(result.citations.map(({ sectionUrl }) => sectionUrl), [features.sectionUrl]);
    }
  }

  const unspecifiedSize = runRoute({
    route: "/api/chat/ask", generation: "local", rows: [features], question,
    generationResult: { answer: "The resolution is 720 × 1280 pixels with 5 simultaneous touch points.", citationIndexes: [1] }
  });
  assert.equal(unspecifiedSize.answerStatus, "answered");
  assert.ok(unspecifiedSize.answer.endsWith(features.content));
  assert.deepEqual(unspecifiedSize.citations.map(({ sectionUrl }) => sectionUrl), [features.sectionUrl]);
});

test("chat uses the cited size and menu when the generated answer gives pixels as the screen size", () => {
  const specs = { ...evidence, content: "The 7-inch display uses an 800 × 480 pixel panel." };
  const procedure = { ...evidence, chunkId: "ch2", content: "Open Preferences > Control Centre > Screens and choose Orientation." };
  const result = runRoute({
    route: "/api/chat/ask", generation: "local", rows: [specs, procedure],
    question: "Where is the rotation menu and what is the screen size?",
    generationResult: { answer: "Open Preferences > Control Centre > Screens. The screen size is 800 × 480 pixels.", citationIndexes: [2, 1] }
  });
  assert.equal(result.answerStatus, "answered");
  assert.match(result.answer, /choose Orientation[\s\S]*7-inch display/);
  assert.deepEqual(result.citations.map(({ chunkId }) => chunkId), [procedure.chunkId, specs.chunkId]);
});

test("chat keeps a cited physical connector when the question asks for both connector and pin", () => {
  const [probe] = JSON.parse(readFileSync(new URL("../examples/manual-raspberry-pi-debug-probe.json", import.meta.url), "utf8"));
  const sectionKey = "pico-h-ports";
  const row = {
    ...evidence,
    title: probe.title,
    modelName: probe.modelName,
    sectionUrl: probe.sections.find((section) => section.sectionKey === sectionKey).metadata.sourceUrl,
    content: probe.chunks.find((chunk) => chunk.sectionKey === sectionKey).content
  };
  const asked = "Pico H에서 UART를 쓸 때 프로브의 포트와 프로브 RX에 연결할 Pico H 핀을 알려주세요.";
  const partial = "프로브의 RX 포트는 Pico H의 TX 핀에 연결합니다.";
  const complete = "프로브의 `U` 포트에 케이블을 꽂고 RX 신호선을 Pico H의 TX 핀에 연결합니다.";
  for (const [question, answer, fallsBack] of [
    [asked, partial, true],
    [asked, "프로브의 D 포트에 연결하고, RX 신호선은 Pico H의 TX 핀에 연결합니다.", true],
    [asked, complete, false],
    ["UART에서 프로브 RX 신호선은 Pico H의 어느 핀으로 연결하나요?", "Pico H의 TX 핀입니다.", false]
  ]) {
    const result = runRoute({
      route: "/api/chat/ask", generation: "local", rows: [row], question,
      generationResult: { answer, citationIndexes: [1] }
    });
    assert.equal(result.answerStatus, "answered");
    assert.equal(result.answer, fallsBack ? `${row.title}에서 찾은 발췌문입니다.\n\n${row.content}` : answer);
    assert.deepEqual(result.citations.map(({ sectionUrl }) => sectionUrl), [row.sectionUrl]);
  }
});

test("chat keeps a cited voltage unit when the generated answer gives only a number", () => {
  const row = { ...evidence, content: "입출력 신호의 공칭 전압은 3.3 V입니다." };
  const result = runRoute({
    route: "/api/chat/ask", generation: "local", rows: [row], question: "입출력 신호의 공칭 전압은 몇 볼트인가요?",
    generationResult: { answer: "3.3", citationIndexes: [1] }
  });
  assert.equal(result.answerStatus, "answered");
  assert.match(result.answer, /3\.3 V/);
  assert.equal(result.citations[0].excerpt, row.content);
});

test("chat quotes marked storage specs without mixing in the wireless card procedure", () => {
  const [meerkat] = JSON.parse(readFileSync(new URL("../examples/manual-system76-meerkat-meer10.json", import.meta.url), "utf8"));
  const storageKey = "m2-drives";
  const storageChunk = meerkat.chunks.find(({ sectionKey }) => sectionKey === storageKey);
  const storage = {
    ...evidence,
    title: meerkat.title,
    modelName: meerkat.modelName,
    sectionUrl: meerkat.sections.find(({ sectionKey }) => sectionKey === storageKey).metadata.sourceUrl,
    content: storageChunk.content,
    contentType: storageChunk.contentType,
    quoteVerbatim: storageChunk.metadata.quoteVerbatim
  };
  const wireless = {
    ...storage,
    chunkId: "ch2",
    content: meerkat.chunks.find(({ sectionKey }) => sectionKey === "wireless-card").content,
    contentType: "warning",
    quoteVerbatim: false
  };
  const request = {
    route: "/api/chat/ask",
    question: "두 번째 M.2 슬롯의 기본 SSD 크기는 무엇이고, 2280 SSD를 달려면 무엇이 필요한가요?",
    generationResult: {
      answer: "첫 번째 슬롯의 SSD를 먼저 제거한 뒤 그 슬롯에 2280용 어댑터를 장착합니다.",
      citationIndexes: [1, 2]
    }
  };
  for (const [hybrid, generation] of [[true, "local"], [false, "gemini"]]) {
    const rows = [storage, wireless].map((row) => ({ ...row, localOnly: generation === "local" }));
    const result = runRoute({ ...request, rows, hybrid, generation, externalAiConsent: generation === "gemini" });
    assert.equal(result.answerStatus, "answered");
    assert.equal(result.answer, `${storage.title}에서 찾은 발췌문입니다.\n\n${storage.content}`);
    assert.deepEqual(result.generationRequests, []);
    assert.deepEqual(result.citations.map(({ sectionUrl, contentType }) => [sectionUrl, contentType]), [[storage.sectionUrl, "reference"]]);
    const search = runRoute({ ...request, route: "/api/rag/search", rows, hybrid });
    assert.equal(search.evidence[0].sectionUrl, storage.sectionUrl);
    assert.ok(!Object.hasOwn(search.evidence[0], "quoteVerbatim"));
  }
});

test("an explicit PCB version limits chat and keyword search within the selected manual", () => {
  const editionRows = [{ id: revisionId, versionLabel: "PCB 9+ · PCB 9", softwareVersions: [] }];
  const rows = [{ ...evidence, content: "PCB 9+의 온습도 센서는 SHT1에 꽂습니다." }];
  const matched = runRoute({ route: "/api/rag/search", rows, editionRows,
    question: "PCB 9 온습도 센서 단자는 어디인가요?", expectedRevisionIds: [revisionId] });
  assert.equal(matched.evidence[0].revisionId, revisionId);

  for (const question of ["PCB 7 온습도 센서 단자는 어디인가요?", "PCB 7과 PCB 9를 비교해 주세요."]) {
    const result = runRoute({ route: "/api/chat/ask", hybrid: true, generation: "local", rows, editionRows, question, expectedTerms: [] });
    assert.equal(result.answerStatus, "insufficient_evidence");
    assert.deepEqual(result.citations, []);
    assert.deepEqual(result.generationRequests, []);
  }
});

test("an explicit OS version respects a selected revision and holds conflicting or unregistered editions", () => {
  const laterId = "033f0465-fe73-4e1a-9ef2-464de758b554";
  const editionRows = [
    { id: revisionId, versionLabel: "iOS 6.1", softwareVersions: [null, "iOS 6.1"] },
    { id: laterId, versionLabel: "사용 설명서", softwareVersions: ["iOS 7.1"] }
  ];
  const rows = [
    { ...evidence, modelName: "iPad 2", versionLabel: "iOS 6.1", softwareVersion: "iOS 6.1",
      content: "Spotlight는 첫 홈 화면에서 오른쪽으로 쓸어 검색합니다." },
    { ...evidence, modelName: "iPad 2", revisionId: laterId, chunkId: "settings-71", versionLabel: "사용 설명서", softwareVersion: "iOS 7.1",
      content: "Spotlight는 홈 화면 가운데를 아래로 끌어 엽니다." }
  ];
  for (const hybrid of [false, true]) {
    const matched = runRoute({ route: "/api/rag/search", rows, editionRows, hybrid,
      question: "iOS 6.1에서 Spotlight를 어떻게 열어요?", expectedRevisionIds: [revisionId] });
    assert.deepEqual(matched.evidence.map(({ revisionId: id }) => id), [revisionId]);

    for (const question of ["iOS 7.1에서 Spotlight를 어떻게 열어요?", "iOS 99에서 Spotlight를 어떻게 열어요?",
      "iOS 6.1.1에서 Spotlight를 어떻게 열어요?", "iOS 6.1과 iOS 7.1에서 Spotlight 열기 비교"]) {
      const blocked = runRoute({ route: "/api/chat/ask", rows, editionRows, hybrid, generation: "local", question, expectedTerms: [] });
      assert.equal(blocked.answerStatus, "insufficient_evidence", question);
      assert.deepEqual(blocked.citations, []);
      assert.deepEqual(blocked.generationRequests, []);
    }

    const selectedManual = runRoute({ route: "/api/chat/ask", rows, editionRows, hybrid, manualOnly: true,
      question: "iOS 7.1에서 Spotlight를 어떻게 열어요?", expectedRevisionIds: [laterId] });
    assert.equal(selectedManual.answerStatus, "answered");
    assert.deepEqual(selectedManual.citations.map(({ revisionId: id }) => id), [laterId]);

    const comparison = runRoute({ route: "/api/chat/ask", rows, editionRows, hybrid, manualOnly: true, generation: "local",
      question: "iOS 6.1과 iOS 7.1에서 Spotlight 열기 비교", expectedRevisionIds: [revisionId, laterId] });
    assert.equal(comparison.answerStatus, "answered");
    assert.deepEqual(comparison.citations.map(({ revisionId: id }) => id), [revisionId, laterId]);
    assert.deepEqual(comparison.generationRequests, []);
  }
});

test("an explicit OS version intersects the selected model alias and accepted applicability versions", () => {
  const laterId = "033f0465-fe73-4e1a-9ef2-464de758b554";
  const rows = [{ ...evidence, modelName: "iPad 2", revisionId: laterId, softwareVersion: "iOS 7.1", content: "Spotlight는 아래로 끕니다." }];
  const editionRows = [
    { id: revisionId, versionLabel: null, softwareVersions: ["iOS 6.1"] },
    { id: laterId, versionLabel: null, softwareVersions: [null, "iOS 7.1"] }
  ];
  const allowed = runRoute({ route: "/api/chat/ask", rows, editionRows, aliasScope: { value: "iPad 2", revisions: [revisionId, laterId] },
    question: "iOS 7.1에서 Spotlight를 어떻게 열어요?", expectedRevisionIds: [laterId] });
  assert.equal(allowed.answerStatus, "answered");
  assert.deepEqual(allowed.citations.map(({ revisionId: id }) => id), [laterId]);
  const blocked = runRoute({ route: "/api/chat/ask", rows, editionRows, aliasScope: { value: "iPad 2", revisions: [revisionId] },
    question: "iOS 7.1에서 Spotlight를 어떻게 열어요?", expectedTerms: [] });
  assert.equal(blocked.answerStatus, "insufficient_evidence");
  assert.deepEqual(blocked.citations, []);
});

test("an explicit server release respects the selected software edition without treating a hardware release as software", () => {
  const [manual] = JSON.parse(readFileSync(new URL("../examples/manual-openflexure-microscope.json", import.meta.url), "utf8"));
  const chunk = manual.chunks.find(({ sectionKey }) => sectionKey === "software-update");
  const rows = [{ ...evidence, title: manual.title, modelName: manual.modelName, versionLabel: manual.versionLabel,
    softwareVersion: manual.softwareVersion, content: chunk.content, contentType: chunk.contentType }];
  const editionRows = [{ id: revisionId, versionLabel: manual.versionLabel, softwareVersions: [manual.softwareVersion] }];
  for (const hybrid of [false, true]) {
    const matched = runRoute({ route: "/api/chat/ask", rows, editionRows, hybrid, generation: "local",
      question: "서버 v3.0.0-beta1 업데이트 방법?", expectedRevisionIds: [revisionId] });
    assert.equal(matched.answerStatus, "answered");
    assert.deepEqual(matched.citations.map(({ softwareVersion }) => softwareVersion), ["v3.0.0-beta1"]);
    assert.ok(matched.answer.includes("SD 카드"));
    for (const question of ["서버 v4.0.0 업데이트 방법?", "서버 v3.0.0 업데이트 방법?", "서버 v3.0.0-beta2 업데이트 방법?",
      "서버 v7.0.0-beta5 업데이트 방법?"]) {
      const blocked = runRoute({ route: "/api/chat/ask", rows, editionRows, hybrid, generation: "local", question, expectedTerms: [] });
      assert.equal(blocked.answerStatus, "insufficient_evidence", question);
      assert.deepEqual(blocked.citations, []);
      assert.deepEqual(blocked.generationRequests, []);
    }
    const majorOnly = runRoute({ route: "/api/chat/ask", rows, hybrid, generation: "local", question: "서버 v3 업데이트 방법?" });
    assert.equal(majorOnly.answerStatus, "answered");
    assert.deepEqual(majorOnly.citations.map(({ softwareVersion }) => softwareVersion), ["v3.0.0-beta1"]);
  }
  const aliasScope = { value: manual.modelName, revisions: [revisionId] };
  const applicabilityOnly = [{ ...editionRows[0], softwareVersions: [null, manual.softwareVersion] }];
  const selected = runRoute({ route: "/api/chat/ask", rows, editionRows: applicabilityOnly, aliasScope,
    question: "server version v3.0.0-beta1 update?", expectedRevisionIds: [revisionId] });
  assert.equal(selected.answerStatus, "answered");
});

test("an explicit release in a direct model question stays within the inferred registered revisions", () => {
  const [manual] = JSON.parse(readFileSync(new URL("../examples/manual-openflexure-microscope.json", import.meta.url), "utf8"));
  const chunk = manual.chunks.find(({ sectionKey }) => sectionKey === "software-update");
  const otherId = "033f0465-fe73-4e1a-9ef2-464de758b554";
  const rows = [
    { ...evidence, title: manual.title, modelName: manual.modelName, versionLabel: manual.versionLabel, softwareVersion: manual.softwareVersion,
      content: chunk.content, contentType: chunk.contentType },
    { ...evidence, chunkId: "other-device", revisionId: otherId, modelName: "Other Device", softwareVersion: "v4.0.0",
      content: "서버 v4.0.0는 앱으로 업데이트하세요." }
  ];
  const editionRows = [
    { id: revisionId, versionLabel: manual.versionLabel, softwareVersions: [manual.softwareVersion] },
    { id: otherId, versionLabel: null, softwareVersions: ["v4.0.0"] }
  ];
  const catalogRows = [{ alias: manual.modelName.toLowerCase(), product: manual.modelName.toLowerCase(), revisionId, versions: [manual.softwareVersion] }];
  for (const hybrid of [false, true]) {
    const request = { route: "/api/chat/ask", scoped: false, rows, editionRows, catalogRows, hybrid, generation: "local" };
    const matched = runRoute({ ...request, question: `${manual.modelName} 서버 v3.0.0-beta1 업데이트 방법?`, expectedRevisionIds: [revisionId] });
    assert.equal(matched.answerStatus, "answered");
    assert.deepEqual(matched.citations.map(({ revisionId: id }) => id), [revisionId]);
    const blocked = runRoute({ ...request, question: `${manual.modelName} 서버 v4.0.0 업데이트 방법?`, expectedTerms: [] });
    assert.equal(blocked.answerStatus, "insufficient_evidence");
    assert.deepEqual(blocked.citations, []);
    assert.deepEqual(blocked.generationRequests, []);
  }
});

test("a validated full software release does not compete with procedure terms in lexical ranking", () => {
  const [manual] = JSON.parse(readFileSync(new URL("../examples/manual-openflexure-microscope.json", import.meta.url), "utf8"));
  const edition = manual.chunks.find(({ sectionKey }) => sectionKey === "edition");
  const update = manual.chunks.find(({ sectionKey }) => sectionKey === "software-update");
  const base = { ...evidence, title: manual.title, modelName: manual.modelName, versionLabel: manual.versionLabel, softwareVersion: manual.softwareVersion };
  const editionChunk = { ...base, chunkId: "edition", content: edition.content, contentType: edition.contentType };
  const updateChunk = { ...base, chunkId: "update", content: update.content, contentType: update.contentType };
  const editionRows = [{ id: revisionId, versionLabel: manual.versionLabel, softwareVersions: [manual.softwareVersion] }];
  const catalogRows = [{ alias: manual.modelName.toLowerCase(), product: manual.modelName.toLowerCase(), revisionId, versions: [manual.softwareVersion] }];
  for (const scoped of [true, false]) {
    const prefix = scoped ? "" : `${manual.modelName} `;
    const request = { route: "/api/chat/ask", scoped, editionRows, catalogRows, expectedRevisionIds: [revisionId] };
    for (const hybrid of [false, true]) {
      const procedure = runRoute({ ...request, rows: [updateChunk, editionChunk], hybrid,
        question: `${prefix}서버 v3.0.0-beta1 업데이트 전에 무엇을 백업해?`,
        expectedTerms: [["서버", "업데이트", "전에", "무엇을", "백업해"]] });
      assert.equal(procedure.answerStatus, "answered");
      assert.equal(procedure.citations[0].chunkId, updateChunk.chunkId);
      assert.ok(procedure.answer.includes("Wi-Fi 설정"));
    }
    const editionQuestion = runRoute({ ...request, rows: [editionChunk, updateChunk],
      question: `${prefix}서버 v3.0.0-beta1?`, expectedTerms: [["서버", "v3", "0", "beta1"]] });
    assert.equal(editionQuestion.answerStatus, "answered");
    assert.equal(editionQuestion.citations[0].chunkId, editionChunk.chunkId);
  }
});

const flatContents = "CONTENTS\n\n2.15 Support · · · 52 3 Maintaining Your 3D Printer · · · 59 3.3 PEI Print Surface · · · 60 4.6 Using 1.75mm filament · · · 66";
const lineContents = "목차\n안전 수칙 ........ 8\n제품 관리 ........ 45";
const mixedContents = lineContents + "\n전원을 끄고 1분 동안 기다리세요.";

test("contents list requires an entire heading and multiple complete leader-page entries", () => {
  const pattern = new RegExp(contentsListPattern, "iu");
  for (const content of [flatContents, lineContents, "Table of Contents\r\nChapter 1 .... 8\r\nChapter 2 .... 10"]) assert.ok(pattern.test(content), content);
  for (const content of [mixedContents, "CONTENTS\n3.1 Support · · · 52", "Safety rules\n1. Start · · · 2 2. Stop · · · 3", "차례\n안전 수칙 ........ 8\n먼저 전원을 끄세요.\n제품 관리 ........ 45"]) assert.ok(!pattern.test(content), content);
  for (const question of ["목차 보여줘", "노즐 교체는 몇 페이지에 있어?", "Which page discusses filament?", "Show the table of contents"]) assert.ok(contentsNavigationQuestion(question), question);
  for (const question of ["PEI 표면에 아세톤을 써도 돼?", "프린터 청소 순서를 차례대로 알려줘", "What are the package contents?"]) assert.ok(!contentsNavigationQuestion(question), question);
});

for (const hybrid of [false, true]) {
  test(`${hybrid ? "hybrid" : "lexical"} excludes only pure contents rows before ranking for factual questions`, () => {
    const rows = [
      { ...evidence, chunkId: "flat-contents", content: flatContents },
      { ...evidence, chunkId: "line-contents", content: lineContents },
      { ...evidence, chunkId: "mixed-contents", content: mixedContents },
      { ...evidence, chunkId: "body", content: "PEI Print Surface: disconnect power before cleaning." }
    ];
    const factual = runRoute({ route: "/api/rag/search", rows, hybrid, question: "How do I clean the PEI print surface?", expectContentsFilter: true });
    assert.deepEqual(factual.evidence.map(({ chunkId }) => chunkId), ["mixed-contents", "body"]);
    const nav = runRoute({ route: "/api/rag/search", rows, hybrid, question: "Show the table of contents", expectContentsFilter: false });
    assert.ok(nav.evidence.some(({ chunkId }) => chunkId === "flat-contents"));
  });
}

for (const hybrid of [false, true]) {
  test(`${hybrid ? "hybrid" : "lexical"} keeps decimal length and speed quantities intact`, () => {
    const rows = [{ ...evidence, content: "1.75 mm filament and 175 mm/s print speed." }];
    for (const question of ["1.75mm 필라멘트?", "1.75 mm 필라멘트?"]) {
      const result = runRoute({ route: "/api/rag/search", rows, hybrid, question, expectedTerms: [["1.75mm", "필라멘트"]], expectedAcronyms: [] });
      assert.equal(result.evidence.length, 1);
    }
    for (const question of ["175mm/s 출력 속도?", "175 mm / s 출력 속도?"]) {
      const result = runRoute({ route: "/api/rag/search", rows, hybrid, question, expectedTerms: [["175mm/s", "출력", "속도"]], expectedAcronyms: [] });
      assert.equal(result.evidence.length, 1);
    }
  });
  test(`${hybrid ? "hybrid" : "lexical"} keeps acronym identity and Korean particle-bearing original terms for scoring`, () => {
    const rows = [{ ...evidence, content: "PLA 권장 온도와 ABS와 APA 재료 설정. 노즐 지름은 0.5 mm, 후퇴 속도는 25 mm/s 미만입니다." }];
    const material = runRoute({ route: "/api/rag/search", rows, hybrid, question: "PLA와 ABS 및 APA 권장 온도는?",
      expectedTerms: [["pla", "abs", "및", "apa", "권장", "온도는"]], expectedAcronyms: ["pla", "abs", "apa"] });
    assert.equal(material.evidence.length, 1);
    const nozzle = runRoute({ route: "/api/rag/search", rows, hybrid, question: "기본 노즐 지름과 권장 후퇴 속도는?",
      expectedTerms: [["기본", "노즐", "지름과", "권장", "후퇴", "속도는"]], expectedAcronyms: [] });
    assert.equal(nozzle.evidence.length, 1);
  });
}

for (const hybrid of [false, true]) {
  test(`${hybrid ? "hybrid" : "lexical"} preserves an explicit three-plus serial command as a technical term`, () => {
    const rows = [{ ...evidence, content: "설정 모드는 RESET 이후 아무 키나 입력하면 됩니다. +++를 보낼 필요가 없습니다." }];
    const result = runRoute({ route: "/api/rag/search", rows, hybrid, question: "설정 메뉴에 들어가려면 +++를 보내야 해? 통신 설정은?",
      expectedTerms: [["설정", "메뉴에", "들어가려면", "+++", "를", "보내야", "해", "통신", "설정은"]], expectedAcronyms: [] });
    assert.equal(result.evidence.length, 1);
  });
}

for (const hybrid of [false, true]) {
  test(`${hybrid ? "hybrid" : "lexical"} pinned search validates explicit model within selected manual and revision`, () => {
    const modelName = "LulzBot Mini";
    const row = { ...evidence, modelName, content: "LulzBot Mini uses 2.85 mm filament." };
    const other = { alias: "lulzbot taz", product: "lulzbot taz", revisionId: "033f0465-fe73-4e1a-9ef2-464de758b554", versions: [] };
    const catalogRows = [{ alias: "lulzbot mini", product: "lulzbot mini", revisionId, versions: [] }, other];
    for (const manualOnly of [true, false]) {
      const options = { route: "/api/rag/search", rows: [row], hybrid, manualOnly, catalogRows, applicability: [modelName] };
      for (const question of ["LulzBot Mini 2의 필라멘트는?", "LulzBot TAZ의 필라멘트는?"]) {
        assert.deepEqual(runRoute({ ...options, question }).evidence, [], question);
      }
      for (const question of ["LulzBot Mini의 필라멘트는?", "필라멘트는?"]) {
        assert.equal(runRoute({ ...options, question }).evidence.length, 1, question);
      }
    }
  });

  test(`${hybrid ? "hybrid" : "lexical"} pinned search preserves only grounded compatibility reference evidence`, () => {
    const modelName = "emonTH3";
    const decoder = { ...evidence, modelName, content: "emonTH3용 디코더를 사용합니다. emonTH2와 달리 co2 필드가 추가됩니다." };
    const distractor = { ...decoder, chunkId: "distractor", content: "emonTH3는 emonTH2와 달리 펄스 계수가 기본으로 꺼져 있습니다." };
    const options = { route: "/api/rag/search", rows: [decoder, distractor], hybrid, applicability: [modelName], catalogRows: [{ alias: "emonth3", product: "emonth3", revisionId, versions: [] }] };
    assert.deepEqual(runRoute({ ...options, question: "emonTH3에 emonTH2 디코더를 그대로 써도 돼?" }).evidence.map(({ chunkId }) => chunkId), [decoder.chunkId]);
    for (const question of ["emonTH2 디코더를 그대로 써도 돼?", "emonTH3에 emonTH9 디코더를 그대로 써도 돼?"]) {
      assert.deepEqual(runRoute({ ...options, question }).evidence, [], question);
    }
  });
}

for (const hybrid of [false, true]) {
  test(`${hybrid ? "hybrid" : "lexical"} revision-only search rejects other models and partial shared comparison`, () => {
    const applicability = ["Pico 2", "Pico 2 W"];
    const catalogRows = [
      ...applicability.map((model) => ({ alias: model.toLowerCase(), product: "pico 2", revisionId, versions: [] })),
      ...["pico", "pico w"].map((alias) => ({ alias, product: "pico", revisionId: "033f0465-fe73-4e1a-9ef2-464de758b554", versions: [] }))
    ];
    const first = { ...evidence, modelName: "Pico 2", chunkId: "base", content: "Pico 2의 내장 LED는 GP25로 제어합니다." };
    const second = { ...first, chunkId: "wireless", content: "Pico 2 W의 내장 LED는 WL_GPIO0으로 제어합니다." };
    const options = { route: "/api/rag/search", hybrid, revisionOnly: true, applicability, catalogRows, rows: [first, second] };
    for (const question of ["Pico W의 내장 LED는?", "Pico 3 W의 내장 LED는?", "Pico 2와 Pico W의 내장 LED 비교"]) {
      assert.deepEqual(runRoute({ ...options, question }).evidence, [], question);
    }
    const valid = runRoute({ ...options, question: "Pico 2 W의 내장 LED는?" });
    assert.equal(valid.evidence[0]?.chunkId, second.chunkId);
    const question = "Pico 2와 Pico 2 W의 내장 LED 제어 핀 차이는?";
    assert.deepEqual(runRoute({ ...options, question, limit: 1 }).evidence, []);
    assert.equal(runRoute({ ...options, question, limit: 2 }).evidence.length, 2);
    const both = { ...first, content: `${first.content} ${second.content}` };
    assert.equal(runRoute({ ...options, rows: [both], question, limit: 1 }).evidence.length, 1);
  });
}

for (const hybrid of [false, true]) {
  test(`${hybrid ? "hybrid" : "lexical"} rejects an unknown single-letter model variant in direct and chat routes`, () => {
    const applicability = ["Pico 2", "Pico 2 W"];
    const catalogRows = applicability.map((alias) => ({ alias: alias.toLowerCase(), product: "pico 2", revisionId, versions: [] }));
    const rows = [{ ...evidence, modelName: "Pico 2", content: "Pico 2의 GPIO는 26개입니다." }];
    const options = { hybrid, rows, applicability, catalogRows, question: "Pico 2 Z의 GPIO는?", expectedTerms: [] };
    for (const scoped of [false, true]) {
      assert.deepEqual(runRoute({ ...options, scoped, route: "/api/rag/search" }).evidence, []);
      const answer = runRoute({ ...options, scoped, route: "/api/chat/ask" });
      assert.equal(answer.answerStatus, "insufficient_evidence");
      assert.deepEqual(answer.citations, []);
    }
    const selected = runRoute({ ...options, route: "/api/chat/ask", aliasScope: { value: "Pico 2", revisionId, revisions: [revisionId] } });
    assert.equal(selected.answerStatus, "insufficient_evidence");
    assert.deepEqual(selected.citations, []);
  });
}

for (const hybrid of [false, true]) {
  test(`${hybrid ? "hybrid" : "lexical"} explicit firmware commit requires independent firmware edition evidence`, () => {
    const modelName = "Beads";
    const row = { ...evidence, modelName, versionLabel: "Git 14d04a7", content: "Beads의 펌웨어는 업데이트 화면에서 확인합니다." };
    const catalogRows = [{ alias: "beads", product: "beads", revisionId, versions: [row.versionLabel] }];
    const edition = { id: revisionId, versionLabel: row.versionLabel, softwareVersions: [] };
    const options = { hybrid, rows: [row], applicability: [modelName] };
    const question = "이 Beads 설명서가 문서 Git 14d04a7이면 펌웨어도 14d04a7인 거죠?";
    for (const route of ["/api/rag/search", "/api/chat/ask"]) {
      for (const selector of [{ scoped: false, catalogRows, question }, { scoped: true, question: "문서 Git 14d04a7이면 펌웨어도 14d04a7인 거죠?" }]) {
        const result = runRoute({ ...options, ...selector, route, editionRows: [edition], expectedTerms: [] });
        assert.deepEqual(route === "/api/rag/search" ? result.evidence : result.citations, []);
      }
    }
    const blocked = runRoute({ ...options, route: "/api/chat/ask", question, catalogRows, aliasScope: { value: modelName, revisionId, revisions: [revisionId] }, editionRows: [edition], expectedTerms: [] });
    assert.equal(blocked.answerStatus, "insufficient_evidence");
    for (const acceptedEdition of [{ ...edition, softwareVersions: ["14d04a7"] }, { ...edition, softwareVersions: ["Git 14d04a7"] }, { ...edition, versionLabel: "문서 Git 14d04a7 · firmware commit 14d04a7" }]) {
      assert.equal(runRoute({ ...options, route: "/api/rag/search", scoped: false, question, catalogRows, editionRows: [acceptedEdition] }).evidence.length, 1, JSON.stringify(acceptedEdition));
    }
    const document = runRoute({ ...options, route: "/api/rag/search", scoped: false, question: "Beads 문서 Git 14d04a7의 업데이트 방법은?", catalogRows, editionRows: [edition] });
    assert.equal(document.evidence.length, 1);
  });
}

for (const hybrid of [false, true]) {
  test(`${hybrid ? "hybrid" : "lexical"} explicit warranty and service phone require every support fact and requested year`, () => {
    const irrelevant = { ...evidence, content: "Beads feedback knob changes the delay feedback level." };
    const warranty = { ...evidence, chunkId: "warranty", content: "Your machine comes with a limited one-year warranty and customer support period." };
    const phone = { ...evidence, chunkId: "phone", content: "Web: www.LulzBot.com/Support Email: Support@LulzBot.com Phone: +1-701-809-0800 ext 2." };
    const warrantyAndPhone = { ...evidence, chunkId: "combined", content: `${warranty.content} ${phone.content}` };
    const cases = [
      { question: "보증기간과 2026년 공식 수리센터 전화번호를 알려줘.", rows: [irrelevant], expected: [] },
      { question: "보증기간과 2026년 공식 수리센터 전화번호를 알려줘.", rows: [warrantyAndPhone], expected: [] },
      { question: "현재 공식 수리센터 전화번호를 알려줘.", rows: [{ ...phone, content: `현재 고객지원 전화번호: +1-701-809-0800. ${phone.content}` }], expected: [] },
      { question: "보증기간과 수리센터 전화번호를 알려줘.", rows: [warranty], expected: [] },
      { question: "보증기간과 수리센터 전화번호를 알려줘.", rows: [phone], expected: [] },
      { question: "보증기간과 수리센터 전화번호를 알려줘.", rows: [irrelevant, warranty, phone], expected: ["warranty", "phone"] },
      { question: "보증기간은 몇 년이야?", rows: [irrelevant, warranty], expected: ["warranty"] },
      { question: "고객 지원 전화번호는?", rows: [irrelevant, phone], expected: ["phone"] },
      { question: "2026년 공식 수리센터 전화번호는?", rows: [{ ...phone, content: "2026년 공식 서비스센터 전화번호는 02-1234-5678입니다." }], expected: ["phone"] }
    ];
    for (const route of ["/api/rag/search", "/api/chat/ask"]) {
      for (const { question, rows, expected } of cases) {
        const result = runRoute({ route, hybrid, question, rows });
        const cited = route === "/api/rag/search" ? result.evidence : result.citations;
        assert.deepEqual(cited.map(({ chunkId }) => chunkId), expected, `${route}: ${question}: ${rows.map(({ chunkId }) => chunkId)}`);
      }
    }
  });
}

for (const hybrid of [false, true]) {
  test(`${hybrid ? "hybrid" : "lexical"} prefers a same-edition excerpt covering every explicit uppercase control`, () => {
    const modelName = "Beads";
    const partial = { ...evidence, modelName, title: "Beads manual", chunkId: "delay-clock", content: "SEED 입력의 외부 클록과 DENSITY는 시간 분할을 선택합니다." };
    const complete = { ...partial, chunkId: "delay-manual", content: "SIZE 노브를 시계방향 끝으로 돌리고 SEED 입력을 비우면 DENSITY 12시는 전체 버퍼 길이입니다." };
    const separate = { ...partial, chunkId: "size-only", content: "SIZE 위치를 시계방향 끝으로 돌립니다." };
    const question = "Beads를 딜레이로 바꾸는 SIZE 위치는? SEED를 비운 수동 모드에서 DENSITY 12시는?";
    const options = { route: "/api/rag/search", hybrid, question };
    assert.deepEqual(runRoute({ ...options, rows: [partial, complete, separate] }).evidence.map(({ chunkId }) => chunkId), [complete.chunkId, partial.chunkId, separate.chunkId]);
    assert.deepEqual(runRoute({ ...options, rows: [partial, separate] }).evidence.map(({ chunkId }) => chunkId), [partial.chunkId, separate.chunkId]);
    assert.deepEqual(runRoute({ ...options, question: `${question} UNKNOWN?`, rows: [partial, complete] }).evidence.map(({ chunkId }) => chunkId), [partial.chunkId, complete.chunkId]);
    assert.deepEqual(runRoute({ ...options, question: "BEADS SIZE?", rows: [partial, complete] }).evidence.map(({ chunkId }) => chunkId), [partial.chunkId, complete.chunkId]);
    assert.deepEqual(runRoute({ ...options, scoped: false, rows: [partial, complete] }).evidence.map(({ chunkId }) => chunkId), [partial.chunkId, complete.chunkId]);
    assert.deepEqual(runRoute({ ...options, rows: [{ ...partial, contentType: "warning" }, complete] }).evidence.map(({ chunkId }) => chunkId), [partial.chunkId, complete.chunkId]);
    const answer = runRoute({ ...options, route: "/api/chat/ask", rows: [partial, complete] });
    assert.deepEqual(answer.citations.map(({ chunkId }) => chunkId), [complete.chunkId]);
  });
}
