import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { performance } from "node:perf_hooks";
import { test } from "node:test";

import express from "express";
import pg from "pg";

const clientOrigin = "https://example.test";
const testEnv = {
  DOTENV_CONFIG_PATH: "/dev/null",
  NODE_ENV: "production",
  DATABASE_URL: "postgresql://test@127.0.0.1:1/test",
  CORS_ORIGINS: clientOrigin,
  GEMINI_API_KEY: "",
  LOCAL_EMBEDDING_MODEL: "",
  LOCAL_EMBEDDING_DIGEST: "",
  LOCAL_GENERATION_MODEL: ""
};

test("route groups enforce separate capacities before parsing, with CORS and countdown resets", async (t) => {
  Object.assign(process.env, testEnv, {
    API_AI_REQUESTS_PER_MINUTE: "2",
    API_SUBMISSIONS_PER_MINUTE: "2"
  });

  let app;
  t.mock.method(express.application, "listen", function () { app = this; return {}; });
  let now = 0;
  t.mock.method(performance, "now", () => now);

  let parses = 0;
  const json = express.json;
  t.mock.method(express, "json", (options) => {
    const parse = json(options);
    return (request, response, next) => {
      parses += 1;
      parse(request, response, next);
    };
  });

  let queries = 0;
  t.mock.method(pg.Pool.prototype, "query", async (sql, params) => {
    queries += 1;
    assert.match(sql, /select owner_token_hash|select message_id from chat_answer_reports|insert into (chat_sessions|chat_messages|contact_requests|manual_requests)/);
    if (/insert into manual_requests/.test(sql)) assert.equal(params[0], "테스트 제품");
    return { rows: [{ id: "db7b2b62-6316-4f47-ada3-e95aa03f94f1" }] };
  });
  await import("../src/server.ts");

  function send(path, method, body) {
    const request = new IncomingMessage(new Socket());
    request.url = path;
    request.method = method;
    request.headers = { origin: clientOrigin };
    if (body !== undefined) {
      const payload = Buffer.from(typeof body === "string" ? body : JSON.stringify(body));
      request.headers["content-type"] = "application/json";
      request.headers["content-length"] = String(payload.length);
      request.push(payload);
    }
    request.push(null);
    if (method === "OPTIONS") {
      request.headers["access-control-request-method"] = "POST";
      request.headers["access-control-request-headers"] = "content-type, authorization";
    }

    return new Promise((resolve) => {
      const response = new ServerResponse(request);
      response.end = function (payload) {
        resolve(new Response(payload || null, { status: this.statusCode, headers: this.getHeaders() }));
        return this;
      };
      app.handle(request, response);
    });
  }
  async function status(path, method, expected, body) {
    const response = await send(path, method, body);
    await response.text();
    assert.equal(response.status, expected, `${method} ${path}`);
  }
  async function limited(path, seconds, method = "POST") {
    const before = { parses, queries };
    const response = await send(path, method, method === "POST" || method === "PATCH" ? "{" : undefined);
    assert.equal(response.status, 429);
    assert.equal(response.headers.get("Retry-After"), String(seconds));
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), clientOrigin);
    assert.equal(response.headers.get("Access-Control-Expose-Headers"), "Retry-After");
    assert.deepEqual(await response.json(), { error: "Too many requests" });
    assert.deepEqual({ parses, queries }, before);
  }

  await status("/api/chat/ask/", "OPTIONS", 204);
  await status("/api/chat/ask", "GET", 404);
  await status("/api/chat/ask/extra", "POST", 404, {});
  await status("/api/chat/sessions", "POST", 404, {});
  await status("/live", "GET", 200);
  await status("/health", "GET", 200);

  const aiQuestion = { question: "최저가" };
  await status("/API/RAG/SEARCH/?limit=1", "POST", 200, aiQuestion);
  now = 10_001;
  await status("/api/chat/ask/", "POST", 201, aiQuestion);
  await limited("/API/CHAT/ASK/", 50);
  await limited("/api/rag/search", 50);

  now = 15_000;
  const contact = { subject: "제목", message: "문의 내용" };
  await status("/api/contact-requests", "POST", 201, contact);
  await status("/api/manual-requests?source=example", "POST", 201, { productName: " \t테스트 제품\n " });
  await limited("/api/contact-requests/", 60);
  await limited("/API/MANUAL-REQUESTS", 60);
  await limited("/api/chat/answer-reports", 60);
  await limited("/api/contact-requests/db7b2b62-6316-4f47-ada3-e95aa03f94f1", 60, "DELETE");

  const requestStatus = "/api/manual-requests/db7b2b62-6316-4f47-ada3-e95aa03f94f1";
  const session = "/api/chat/sessions/db7b2b62-6316-4f47-ada3-e95aa03f94f1";
  await limited("/api/chat/sessions/invalid", 60, "DELETE");
  await limited(session, 60, "DELETE");
  const beforeMissingToken = queries;
  await status(requestStatus, "GET", 404);
  await status(requestStatus, "PATCH", 404, { modelName: "모델" });
  assert.equal(queries, beforeMissingToken);
  await limited(requestStatus, 60, "GET");
  await limited("/API/MANUAL-REQUESTS/9926fcd3-060b-40f1-bb44-e44e5f626084/", 60, "GET");
  await limited(requestStatus, 60, "PATCH");
  await limited(requestStatus, 60, "DELETE");

  now = 59_999;
  await limited("/api/chat/ask", 1);
  now = 60_000;
  await status("/api/rag/search", "POST", 200, aiQuestion);
  await status("/api/rag/search", "POST", 400, { question: "" });
  await limited("/api/chat/ask", 60);
  await limited("/api/manual-requests", 15);
  now = 75_000;
  await status("/api/contact-requests", "POST", 201, contact);
  await status(session, "DELETE", 404);
  await limited("/api/manual-requests", 60);
  now = 135_000;
  await status("/api/rag/search", "POST", 400, { ...aiQuestion, externalAiConsent: "true" });
  const beforeBlankProduct = queries;
  await status("/api/manual-requests", "POST", 400, { productName: " \t\n " });
  assert.equal(queries, beforeBlankProduct);
});

test("quotas default independently and reject invalid overrides at startup", () => {
  const base = { ...process.env, ...testEnv };
  delete base.API_AI_REQUESTS_PER_MINUTE;
  delete base.API_SUBMISSIONS_PER_MINUTE;
  const script = `
    const { env } = require('./backend/src/env.ts');
    process.stdout.write(JSON.stringify([env.apiAiRequestsPerMinute, env.apiSubmissionsPerMinute]));
  `;
  const run = (variables) => spawnSync(process.execPath, ["--import", "tsx", "--eval", script], {
    encoding: "utf8", env: { ...base, ...variables }, timeout: 10_000
  });

  assert.equal(run({}).stdout, "[60,20]");
  assert.equal(run({ API_SUBMISSIONS_PER_MINUTE: " 7 " }).stdout, "[60,7]");
  for (const [key, value] of [
    ["API_AI_REQUESTS_PER_MINUTE", "0"],
    ["API_AI_REQUESTS_PER_MINUTE", "1.5"],
    ["API_SUBMISSIONS_PER_MINUTE", "9007199254740992"],
    ["API_SUBMISSIONS_PER_MINUTE", ""]
  ]) {
    const result = run({ [key]: value });
    assert.equal(result.status, 1, result.stderr || result.error?.message);
    assert.match(result.stderr, new RegExp(`${key} must be a positive safe integer`));
  }
});
