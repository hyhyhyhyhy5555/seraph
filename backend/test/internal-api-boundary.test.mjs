import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

const verifyRoutes = `
  const assert = require("node:assert/strict");
  const express = require("express");
  const { Pool } = require("pg");
  const routes = new Map();
  for (const method of ["get", "post", "patch", "delete"]) {
    const register = express.application[method];
    express.application[method] = function (path, ...handlers) {
      if (handlers.length && typeof path === "string" && path.startsWith("/")) routes.set(method + " " + path, handlers);
      return register.call(this, path, ...handlers);
    };
  }
  express.application.listen = () => ({});
  const fakeDiagnostic = "Synthetic database diagnostic";
  Pool.prototype.query = async () => { throw new Error(fakeDiagnostic); };
  require("./backend/src/server.ts");

  const development = process.env.NODE_ENV === "development";
  const locals = ["127.0.0.1", "::1", "::ffff:127.0.0.1"];
  const privateRoutes = [
    "get /api/source-sites",
    "get /api/source-sites/:id/categories",
    "get /api/source-sites/:id/rights-events",
    "patch /api/source-sites/:id/rights",
    "get /api/import-jobs",
    "get /api/manual-import-candidates",
    "get /api/manuals/:id",
    "post /api/chat/sessions",
    "get /api/chat/sessions/:id/messages",
    "post /api/chat/sessions/:id/messages"
  ];
  const publicRoutes = [
    "get /live", "get /health", "get /api/library-stats", "get /api/categories", "get /api/manufacturers",
    "get /api/manuals", "get /api/manuals/:id/overview", "post /api/rag/search", "post /api/chat/ask", "get /api/chat/processing",
    "post /api/contact-requests", "delete /api/contact-requests/:id", "post /api/chat/answer-reports", "post /api/manual-requests", "get /api/manual-requests/:id", "patch /api/manual-requests/:id", "delete /api/manual-requests/:id"
  ];
  const forwarded = [{ forwarded: "" }, { "x-forwarded-for": "192.0.2.10" }, { "x-real-ip": "192.0.2.10" }];
  const request = (remoteAddress, headers = {}) => ({ socket: { remoteAddress }, headers });

  function checkGate(handler, req, allowed) {
    let nextCalled = false;
    let status;
    let body;
    handler(req, { status: (code) => { status = code; return { json: (result) => { body = result; } }; } },
      () => { nextCalled = true; });
    assert.equal(nextCalled, allowed);
    assert.equal(status, allowed ? undefined : 404);
    assert.deepEqual(body, allowed ? undefined : { error: "Not found" });
  }

  for (const key of privateRoutes) {
    const handlers = routes.get(key);
    assert.equal(handlers?.length, 2, key);
    for (const address of locals) checkGate(handlers[0], request(address), development);
    for (const headers of forwarded) checkGate(handlers[0], request("127.0.0.1", headers), false);
    checkGate(handlers[0], request("192.0.2.10"), false);
  }
  for (const key of publicRoutes) assert.equal(routes.get(key)?.length, 1, key);
  assert.equal(routes.get("delete /api/chat/sessions/:id")?.length, 1);
  let cacheControl;
  routes.get("get /api/chat/processing")[0]({}, {
    set: (name, value) => { if (name === "Cache-Control") cacheControl = value; },
    json: (body) => assert.deepEqual(body, { data: { externalAi: Boolean(process.env.GEMINI_API_KEY) } })
  });
  assert.equal(cacheControl, "no-store");

  async function checkHealth(remoteAddress, headers, expected) {
    await new Promise((resolve, reject) => {
      routes.get("get /health")[0](request(remoteAddress, headers), {
        status: (code) => ({ json: (body) => {
          assert.equal(code, 503);
          assert.equal(body.db, "down");
          assert.equal(body.message, expected);
          resolve();
        } })
      }, reject);
    });
  }

  (async () => {
    await checkHealth("127.0.0.1", {}, development ? fakeDiagnostic : "Database unavailable");
    await checkHealth("127.0.0.1", forwarded[0], "Database unavailable");
    await checkHealth("192.0.2.10", {}, "Database unavailable");
    console.log("verified");
  })().catch((error) => { console.error(error); process.exitCode = 1; });
`;

for (const nodeEnv of ["development", "production", "staging"]) {
  test(`${nodeEnv} preserves public routes and restricts diagnostic access`, () => {
    const result = spawnSync(process.execPath, ["--import", "tsx", "--eval", verifyRoutes], {
      encoding: "utf8",
      timeout: 10_000,
      env: {
        ...process.env,
        DOTENV_CONFIG_PATH: "/dev/null",
        NODE_ENV: nodeEnv,
        DATABASE_URL: "postgresql://test@127.0.0.1:1/test",
        CORS_ORIGINS: "https://example.test",
        LOCAL_EMBEDDING_MODEL: "",
        LOCAL_EMBEDDING_DIGEST: "",
        GEMINI_API_KEY: nodeEnv === "staging" ? "fixture-only" : ""
      }
    });
    assert.equal(result.status, 0, result.stderr || result.error?.message);
    assert.equal(result.stdout.trim(), "verified");
  });
}
