import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

test("category facets count the whole subtree and validate the category before querying", () => {
  const script = String.raw`
    const assert = require("node:assert/strict");
    const express = require("express");
    const { Pool } = require("pg");
    const routes = new Map();
    const registerGet = express.application.get;
    express.application.get = function (path, ...handlers) {
      if (path.startsWith("/api/manuals") || path === "/api/categories" || path === "/api/library-stats") {
        routes.set(path, handlers.at(-1));
      }
      return registerGet.call(this, path, ...handlers);
    };
    let handleError;
    const registerUse = express.application.use;
    express.application.use = function (...handlers) {
      if (handlers[0]?.length === 4) handleError = handlers[0];
      return registerUse.apply(this, handlers);
    };
    express.application.listen = () => ({});

    const categoryId = "f2919534-329a-40be-b182-6880b1704ade";
    const missingCategoryId = "0d22bf6e-3181-4c09-bcfe-3a85f563cfe7";
    const data = {
      total: 152,
      manufacturers: [
        { id: "26ab8273-e3cc-4b31-9a63-5026ab8a1991", name: "Apple", count: 145 },
        { id: "a8fd485a-21f8-4a29-af59-ff14e6ef00b9", name: "Acer", count: 3 },
        { id: "06d9f1ca-2d64-444e-a6d1-ad315dc79374", name: "Dell", count: 3 }
      ]
    };
    const queries = [];
    Pool.prototype.query = async (sql, params) => {
      queries.push({ sql, params });
      if (sql.includes('as "aiReadyCount"')) return { rows: [
        { manualCount: 9, aiReadyCount: 3, chunkCount: 20, embeddedChunkCount: 1, categoryCount: 2 }
      ] };
      if (sql.includes('as "aiStatus"')) return { rows: [] };
      if (sql.includes("as ai_ready_count")) return { rows: [
        { id: "root", parent_id: null, name: "가전", manual_count: 3, ai_ready_count: 1, selection_only_count: 1 },
        { id: "child", parent_id: "root", name: "세탁기", manual_count: 6, ai_ready_count: 2, selection_only_count: 0 },
        { id: "empty", parent_id: "root", name: "냉장고", manual_count: 0, ai_ready_count: 0, selection_only_count: 0 }
      ] };
      assert.equal(params.length, 1);
      return { rows: [params[0] === categoryId ? data : { total: 0, manufacturers: [] }] };
    };
    require("./backend/src/server.ts");

    function request(path, query) {
      const route = routes.get(path);
      assert.equal(typeof route, "function", path);
      const request = { query };
      return new Promise((resolve) => {
        let status = 200;
        const response = {
          status(code) { status = code; return this; },
          json(body) { resolve({ status, body }); }
        };
        route(request, response, (error) => handleError(error, request, response, () => {}));
      });
    }

    (async () => {
      const facets = "/api/manuals/manufacturer-facets";
      assert.deepEqual(await request(facets, { categoryId }), { status: 200, body: { data } });
      const { sql, params } = queries[0];
      assert.deepEqual(params, [categoryId]);
      assert.match(sql, /left join manufacturers on manufacturers\.id = manuals\.manufacturer_id/);
      assert.match(sql, /sum\(grouped\.count\)/);
      assert.match(sql, /order by grouped\.count desc, grouped\.name asc, grouped\.id asc/);
      assert.match(sql, /filter \(where grouped\.id is not null\)/);
      assert.doesNotMatch(sql, /limit|offset|rights_status|ingestion_status/i);
      const subtree = /manuals\.category_id in \(\s+with recursive category_tree as \(\s+select id from categories where id = \$\d+\s+union all\s+select child\.id\s+from categories child\s+join category_tree parent on parent\.id = child\.parent_id\s+\)\s+select id from category_tree\s+\)/;
      assert.match(sql, subtree);

      assert.deepEqual(await request("/api/manuals", { categoryId, limit: "20", offset: "20" }), {
        status: 200, body: { data: [] }
      });
      assert.deepEqual(queries[1].params, [20, 20, ["allowed", "licensed"], ["parsed", "ready"], categoryId,
        ["pending", "processing", "parsed", "embedding"], ["pending", "processing"]]);
      assert.match(queries[1].sql, subtree);

      assert.deepEqual(await request(facets, { categoryId: missingCategoryId }), {
        status: 200, body: { data: { total: 0, manufacturers: [] } }
      });
      for (const invalidCategoryId of [undefined, "not-a-uuid", [categoryId, categoryId]]) {
        const result = await request(facets, { categoryId: invalidCategoryId });
        assert.equal(result.status, 400);
        assert.deepEqual(result.body.issues[0].path, ["categoryId"]);
      }
      assert.equal(queries.length, 3);

      const categoryResponse = await request("/api/categories", {});
      assert.equal(categoryResponse.status, 200);
      const [root] = categoryResponse.body.data;
      assert.deepEqual([root.manualCount, root.aiReadyCount], [3, 1]);
      assert.equal(root.selectionOnlyCount, 1);
      assert.deepEqual(root.children.map((child) => child.selectionOnlyCount), [0, 0]);
      assert.deepEqual(root.children.map(({ manualCount, aiReadyCount }) => [manualCount, aiReadyCount]), [[6, 2], [0, 0]]);
      assert.deepEqual(queries[3].params, [["allowed", "licensed"], ["parsed", "ready"]]);
      assert.match(queries[3].sql, /count\(m\.id\)::int as manual_count/);
      assert.match(queries[3].sql, /count\(ready\.manual_id\)::int as ai_ready_count/);
      assert.match(queries[3].sql, /bool_and\(revision\.metadata -> 'requiresExplicitSelection' is not distinct from 'true'::jsonb\)/);
      assert.match(queries[3].sql, /m\.rights_status = any\(\$1::text\[\]\)/);
      assert.match(queries[3].sql, /revision\.rights_status = any\(\$1::text\[\]\)/);
      assert.match(queries[3].sql, /ready\.manual_id = m\.id and m\.rights_status = any\(\$1::text\[\]\)/);
      assert.match(queries[3].sql, /revision\.ingestion_status = any\(\$2::text\[\]\)/);
      assert.match(queries[3].sql, /manual_chunks\.manual_id = revision\.manual_id and manual_chunks\.revision_id = revision\.id/);
      assert.match(queries[3].sql, /left join manuals m on m\.category_id = c\.id/);

      const stats = await request("/api/library-stats", {});
      assert.equal(stats.status, 200);
      assert.equal(stats.body.data.aiReadyCount, root.aiReadyCount + root.children[0].aiReadyCount);
      assert.deepEqual(queries[4].params, queries[3].params);
      assert.match(queries[4].sql, /manuals\.rights_status = any\(\$1::text\[\]\)/);
      assert.match(queries[4].sql, /revision\.rights_status = any\(\$1::text\[\]\)/);
      assert.match(queries[4].sql, /revision\.ingestion_status = any\(\$2::text\[\]\)/);
      assert.match(queries[4].sql, /manual_chunks\.revision_id = revision\.id/);
    })().catch((error) => { console.error(error); process.exitCode = 1; });
  `;
  const result = spawnSync(process.execPath, ["--import", "tsx", "--eval", script], {
    encoding: "utf8",
    timeout: 10_000,
    env: {
      ...process.env,
      DOTENV_CONFIG_PATH: "/dev/null",
      NODE_ENV: "production",
      CORS_ORIGINS: "https://example.test",
      DATABASE_URL: "postgresql://test@127.0.0.1:1/test",
      GEMINI_API_KEY: "",
      LOCAL_EMBEDDING_MODEL: "",
      LOCAL_EMBEDDING_DIGEST: "",
      LOCAL_GENERATION_MODEL: ""
    }
  });
  assert.equal(result.status, 0, result.stderr || result.error?.message);
});
