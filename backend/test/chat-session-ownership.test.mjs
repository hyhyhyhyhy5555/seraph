import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { after, mock, test } from "node:test";

import express from "express";
import pg from "pg";

Object.assign(process.env, {
  DOTENV_CONFIG_PATH: "/dev/null",
  NODE_ENV: "production",
  DATABASE_URL: "postgresql://test@127.0.0.1:1/test",
  CORS_ORIGINS: "https://example.test",
  GEMINI_API_KEY: "",
  LOCAL_EMBEDDING_MODEL: "",
  LOCAL_EMBEDDING_DIGEST: "",
  LOCAL_GENERATION_MODEL: ""
});

const routes = new Map();
for (const method of ["get", "post"]) {
  const register = express.application[method];
  mock.method(express.application, method, function (path, ...handlers) {
    if (handlers.length) routes.set(path, handlers.at(-1));
    return register.call(this, path, ...handlers);
  });
}
mock.method(express.application, "listen", () => ({}));
await import("../src/server.ts");
after(() => mock.restoreAll());

function runRoute(path, request) {
  const headers = {};
  return new Promise((resolve, reject) => {
    let status = 200;
    routes.get(path)(request, {
      set(name, value) { headers[name] = value; },
      status(code) { status = code; return this; },
      json(body) { resolve({ status, body, headers }); }
    }, reject);
  });
}

const firstId = "db7b2b62-6316-4f47-ada3-e95aa03f94f1";
const secondId = "cb2f489f-1a31-46ac-8ee7-b8106f2eddd0";
const legacyId = "56023bd4-662f-41cc-9d06-ae6b18cff2f9";
const unknownId = "39e76581-4126-4713-b426-47db8d06402e";
const tokenDigest = (token) => createHash("sha256").update(token).digest();

function ask(body, authorization) {
  return runRoute("/api/chat/ask", {
    body: { question: "설명서 초기화 방법", ...body },
    headers: authorization === undefined ? {} : { authorization }
  });
}

test("chat capabilities are stored as digests and checked before history, retrieval, or writes", async (t) => {
  const sessions = new Map([[legacyId, null]]);
  const availableIds = [firstId, secondId];
  const operations = [];
  t.mock.method(pg.Pool.prototype, "query", async (sql, params) => {
    if (sql.includes("insert into chat_sessions")) {
      operations.push("create session");
      assert.match(sql, /owner_token_hash/);
      assert.equal(params.length, 3);
      assert.ok(Buffer.isBuffer(params[2]));
      const id = availableIds.shift();
      sessions.set(id, params[2]);
      return { rows: [{ id }] };
    }
    if (sql.startsWith("select owner_token_hash")) {
      operations.push("check owner");
      assert.equal(params.length, 1);
      const [id] = params;
      return { rows: sessions.has(id) ? [{ owner_token_hash: sessions.get(id) }] : [] };
    }
    if (sql.includes("select content from chat_messages")) {
      operations.push("read history");
      return { rows: [] };
    }
    if (sql.includes("with matching_models as")) {
      operations.push("look up models");
      return { rows: [] };
    }
    if (sql.includes("with ranked_chunks as")) {
      operations.push("retrieve evidence");
      return { rows: [] };
    }
    if (sql.includes("insert into chat_messages")) {
      operations.push(`write ${params[1]}`);
      return { rows: [{ sessionId: params[0], role: params[1] }] };
    }
    assert.fail(`Unexpected query ${sql}`);
  });

  const first = await ask({ question: "최저가" });
  const second = await ask({ question: "최저가" });
  for (const [response, expectedId] of [[first, firstId], [second, secondId]]) {
    const { sessionId, sessionToken } = response.body.data;
    assert.equal(response.status, 201);
    assert.equal(response.headers["Cache-Control"], "no-store");
    assert.equal(sessionId, expectedId);
    assert.match(sessionToken, /^[A-Za-z0-9_-]{43}$/);
    assert.deepEqual(sessions.get(sessionId), tokenDigest(sessionToken));
  }
  assert.notEqual(first.body.data.sessionToken, second.body.data.sessionToken);

  const token = first.body.data.sessionToken;
  const attempts = [
    [{ sessionId: firstId }, undefined, []],
    [{ sessionId: firstId, manualId: secondId }, "Bearer invalid", []],
    [{ sessionId: firstId }, `Bearer ${second.body.data.sessionToken}`, ["check owner"]],
    [{ sessionId: legacyId }, `Bearer ${token}`, ["check owner"]],
    [{ sessionId: unknownId }, `Bearer ${token}`, ["check owner"]]
  ];
  for (const [body, authorization, expectedOperations] of attempts) {
    operations.length = 0;
    const response = await ask(body, authorization);
    assert.deepEqual(response, {
      status: 404,
      body: { error: "Chat session not found" },
      headers: { "Cache-Control": "no-store" }
    });
    assert.deepEqual(operations, expectedOperations);
  }

  operations.length = 0;
  const continued = await ask({ sessionId: firstId }, `Bearer ${token}`);
  assert.equal(continued.status, 201);
  assert.equal(continued.headers["Cache-Control"], "no-store");
  assert.equal(continued.body.data.sessionId, firstId);
  assert.equal(Object.hasOwn(continued.body.data, "sessionToken"), false);
  assert.deepEqual(operations, ["check owner", "read history", "look up models", "retrieve evidence", "write user", "write assistant"]);
});

test("readiness requires the session ownership column and masks a missing migration", async (t) => {
  const request = { headers: {}, socket: { remoteAddress: "192.0.2.10" } };
  let migrated = false;
  t.mock.method(pg.Pool.prototype, "query", async (sql) => {
    assert.equal(sql, "select owner_token_hash from chat_sessions limit 0");
    if (!migrated) throw new Error("Synthetic missing owner_token_hash column");
    return { rows: [] };
  });
  const unavailable = await runRoute("/health", request);
  assert.equal(unavailable.status, 503);
  assert.deepEqual(unavailable.body, {
    ok: false,
    service: "seraph-backend",
    db: "down",
    message: "Database unavailable"
  });

  migrated = true;
  const ready = await runRoute("/health", request);
  assert.equal(ready.status, 200);
  assert.equal(ready.body.ok, true);
});
