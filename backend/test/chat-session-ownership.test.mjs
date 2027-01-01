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
for (const method of ["get", "post", "patch", "delete"]) {
  const register = express.application[method];
  mock.method(express.application, method, function (path, ...handlers) {
    if (handlers.length) routes.set(method === "patch" || method === "delete" ? `${method} ${path}` : path, handlers.at(-1));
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
      end() { resolve({ status, headers }); },
      json(body) { resolve({ status, body, headers }); }
    }, reject);
  });
}

const firstId = "db7b2b62-6316-4f47-ada3-e95aa03f94f1";
const secondId = "cb2f489f-1a31-46ac-8ee7-b8106f2eddd0";
const legacyId = "56023bd4-662f-41cc-9d06-ae6b18cff2f9";
const unknownId = "39e76581-4126-4713-b426-47db8d06402e";
const assistantId = "c501239f-7651-426a-9e5d-166767679a77";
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
      return { rows: [{ sessionId: params[0], role: params[1], id: params[1] === "assistant" ? assistantId : unknownId }] };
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
    assert.equal(response.body.data.assistantMessageId, assistantId);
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

test("deletion checks the session and token digest in one statement", async (t) => {
  const token = "a".repeat(43);
  const sessions = new Map([[firstId, tokenDigest(token)], [secondId, tokenDigest("b".repeat(43))], [legacyId, null]]);
  const queries = t.mock.method(pg.Pool.prototype, "query", async (sql, [id, digest]) => {
    assert.equal(sql, "delete from chat_sessions where id = $1 and owner_token_hash = $2");
    assert.ok(Buffer.isBuffer(digest));
    return { rowCount: sessions.get(id)?.equals(digest) && sessions.delete(id) ? 1 : 0 };
  });
  const remove = (id, authorization) => runRoute("delete /api/chat/sessions/:id", { params: { id }, headers: { authorization } });
  const headers = { "Cache-Control": "no-store" };
  const denied = { status: 404, headers, body: { error: "Chat session not found" } };
  assert.deepEqual(await remove(firstId), denied);
  assert.deepEqual(await remove(firstId, "Bearer invalid"), denied);
  assert.equal(queries.mock.callCount(), 0);
  for (const id of [secondId, legacyId, unknownId]) assert.deepEqual(await remove(id, `Bearer ${token}`), denied);
  assert.deepEqual(await remove(firstId, `Bearer ${token}`), { status: 204, headers });
  assert.deepEqual(await remove(firstId, `Bearer ${token}`), denied);
  assert.deepEqual([...sessions.keys()], [secondId, legacyId]);
});

test("a concurrent deletion during either message insert returns 404", async (t) => {
  const token = "a".repeat(43);
  let failAt;
  const writes = [];
  t.mock.method(pg.Pool.prototype, "query", async (sql, params) => {
    if (sql.startsWith("select owner_token_hash")) return { rows: [{ owner_token_hash: tokenDigest(token) }] };
    if (sql.includes("select content from chat_messages")) return { rows: [] };
    assert.match(sql, /insert into chat_messages/);
    writes.push(params[1]);
    if (params[1] === failAt) throw Object.assign(new Error("deleted"), { code: "23503" });
    return { rows: [{ id: unknownId }] };
  });
  for (failAt of ["user", "assistant"]) {
    writes.length = 0;
    const result = await ask({ sessionId: firstId, question: "최저가" }, `Bearer ${token}`);
    assert.equal(result.status, 404);
    assert.deepEqual(writes, failAt === "user" ? ["user"] : ["user", "assistant"]);
  }
});

test("reporting checks ownership and targets a saved assistant message, returning a stable receipt", async (t) => {
  const token = "a".repeat(43);
  const receipt = { id: secondId, createdAt: "2026-12-21T04:00:00.000Z" };
  const payload = { sessionId: firstId, messageId: assistantId, reason: "unsafe", detail: "  근거 오류  " };
  const operations = [];
  t.mock.method(pg.Pool.prototype, "query", async (sql, params) => {
    if (sql.startsWith("select owner_token_hash")) {
      operations.push("owner");
      return { rows: params[0] === firstId ? [{ owner_token_hash: tokenDigest(token) }] : [] };
    }
    operations.push("report");
    assert.match(sql, /message\.role = 'assistant'/);
    assert.match(sql, /session\.owner_token_hash = \$5/);
    assert.match(sql, /on conflict \(message_id\) do update set message_id = excluded\.message_id/);
    assert.equal(params[0], firstId);
    assert.deepEqual(params[4], tokenDigest(token));
    if (params[1] !== assistantId) return { rows: [] };
    assert.equal(params[2], "unsafe");
    if (params[3] === "삭제 중") throw Object.assign(new Error("deleted"), { code: "23503" });
    assert.equal(params[3], "근거 오류");
    return { rows: [receipt] };
  });
  const report = (body, authorization) => runRoute("/api/chat/answer-reports", { body, headers: { authorization } });
  const denied = { status: 404, body: { error: "Answer not found" }, headers: { "Cache-Control": "no-store" } };
  assert.deepEqual(await report(payload), denied);
  assert.deepEqual(await report(payload, "Bearer invalid"), denied);
  assert.deepEqual(operations, []);
  assert.deepEqual(await report(payload, `Bearer ${"b".repeat(43)}`), denied);
  assert.deepEqual(await report({ ...payload, sessionId: secondId }, `Bearer ${token}`), denied);
  assert.deepEqual(operations, ["owner", "owner"]);
  for (const messageId of [legacyId, secondId, unknownId]) {
    assert.deepEqual(await report({ ...payload, messageId }, `Bearer ${token}`), denied);
  }
  assert.deepEqual(operations.slice(2), ["owner", "report", "owner", "report", "owner", "report"]);
  const expected = { status: 201, body: { data: { ...receipt, status: "received" } }, headers: { "Cache-Control": "no-store" } };
  assert.deepEqual(await report(payload, `Bearer ${token}`), expected);
  assert.deepEqual(await report(payload, `Bearer ${token}`), expected);
  assert.deepEqual(await report({ ...payload, detail: "삭제 중" }, `Bearer ${token}`), denied);
  const beforeInvalid = operations.length;
  await assert.rejects(report({ ...payload, reason: "invalid" }, `Bearer ${token}`), { name: "ZodError" });
  await assert.rejects(report({ ...payload, detail: "가".repeat(501) }, `Bearer ${token}`), { name: "ZodError" });
  assert.equal(operations.length, beforeInvalid);
});

test("readiness requires ownership and report migrations and masks a missing migration", async (t) => {
  const request = { headers: {}, socket: { remoteAddress: "192.0.2.10" } };
  let missingTable = "manual_requests";
  const check = t.mock.method(pg.Pool.prototype, "query", async function (sql) {
    assert.equal(this.options.max, 1);
    assert.ok(this.options.connectionTimeoutMillis + this.options.query_timeout < 3000);
    assert.deepEqual(sql.split(";").map((part) => part.trim()).filter(Boolean), [
      "select owner_token_hash from chat_sessions limit 0",
      "select owner_token_hash, manual_id from manual_requests limit 0",
      "select owner_token_hash from contact_requests limit 0",
      "select message_id from chat_answer_reports limit 0"]);
    if (missingTable && sql.includes(missingTable)) throw new Error("Synthetic missing migration");
    return { rows: [] };
  });
  for (missingTable of ["manual_requests", "contact_requests", "chat_answer_reports"]) {
    const unavailable = await runRoute("/health", request);
    assert.equal(unavailable.status, 503);
    assert.deepEqual(unavailable.body, {
      ok: false,
      service: "seraph-backend",
      db: "down",
      message: "Database unavailable"
    });
  }
  missingTable = null;
  const ready = await runRoute("/health", request);
  assert.equal(ready.status, 200);
  assert.equal(ready.body.ok, true);
  assert.equal(check.mock.callCount(), 4);
});

test("contact deletion requires the matching receipt and never deletes legacy rows", async (t) => {
  const path = "/api/contact-requests";
  const contact = { email: "reader@example.test", subject: "제목", message: "문의 내용" };
  const receipt = { id: firstId, ...contact, status: "open", createdAt: "2027-01-01T00:00:00Z" };
  const stored = new Map([[legacyId, null]]);
  t.mock.method(pg.Pool.prototype, "query", async (sql, params) => {
    if (sql.includes("insert into contact_requests")) {
      assert.match(sql, /owner_token_hash/);
      assert.deepEqual(params.slice(0, 3), [contact.email, contact.subject, contact.message]);
      stored.set(firstId, params[3]);
      return { rows: [receipt] };
    }
    assert.equal(sql, "delete from contact_requests where id = $1 and owner_token_hash = $2");
    const [id, digest] = params;
    if (!stored.get(id)?.equals(digest)) return { rowCount: 0 };
    stored.delete(id);
    return { rowCount: 1 };
  });
  const created = await runRoute(path, { body: contact, headers: {} });
  const token = created.body.data.requestToken;
  const headers = { "Cache-Control": "no-store" };
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  assert.deepEqual(stored.get(firstId), tokenDigest(token));
  assert.deepEqual(created, { status: 201, headers, body: { data: { ...receipt, requestToken: token } } });

  const remove = (id, authorization) => runRoute(`delete ${path}/:id`, { params: { id }, headers: { authorization } });
  const bearer = `Bearer ${token}`;
  const denied = { status: 404, headers, body: { error: "Contact request not found" } };
  assert.deepEqual(await remove(firstId), denied);
  assert.deepEqual(await remove(firstId, "Bearer invalid"), denied);
  assert.deepEqual(await remove(firstId, `Bearer ${"x".repeat(43)}`), denied);
  assert.deepEqual(await remove("invalid", bearer), denied);
  assert.deepEqual(await remove(legacyId, bearer), denied);
  assert.deepEqual(await remove(unknownId, bearer), denied);
  assert.deepEqual(await remove(firstId, bearer), { status: 204, headers });
  assert.deepEqual(await remove(firstId, bearer), denied);
  assert.deepEqual([...stored.keys()], [legacyId]);
});

test("manual request receipts expose only the owned status and current public manual", async (t) => {
  const requestPath = "/api/manual-requests";
  const requestStatusPath = `${requestPath}/:id`;
  const published = { manualId: "36fa3eea-41d9-4097-adc6-0858301adc42", revisionId: "ada43823-30d5-4e1e-b22a-4df4cc559077" };
  const product = { productName: "컴퓨터", manufacturerName: "테스트 제조사", modelName: "500+" };
  const privateFields = { requesterEmail: "receipt@example.test", note: "접수 내용" };
  const summary = { id: firstId, ...product, status: "open", createdAt: "2026-12-13T10:00:00.000Z" };
  let digest;
  let reads = 0;
  let currentStatus = "open";
  let matched = { manualId: null, revisionId: null, modelAlias: null };
  let deleted = false;
  t.mock.method(pg.Pool.prototype, "query", async (sql, params) => {
    if (sql.startsWith("delete")) {
      assert.equal(sql, "delete from manual_requests where id = $1 and owner_token_hash = $2");
      if (deleted || params[0] !== firstId || !digest.equals(params[1])) return { rowCount: 0 };
      deleted = true;
      return { rowCount: 1 };
    }
    if (sql.includes("insert into manual_requests")) {
      assert.match(sql, /owner_token_hash/);
      assert.deepEqual(params.slice(0, 5), [product.productName, product.manufacturerName, product.modelName, privateFields.requesterEmail, privateFields.note]);
      assert.ok(Buffer.isBuffer(params[5]));
      digest = params[5];
      return { rows: [{ ...summary, ...privateFields }] };
    }
    reads++;
    assert.match(sql, /from manual_requests request/);
    assert.doesNotMatch(sql, /request\.(requester_email|note)/);
    assert.match(sql, /where request\.id = \$3::uuid/);
    assert.deepEqual(params.slice(0, 2), [["allowed", "licensed"], ["parsed", "ready"]]);
    if (deleted || (params[2] !== firstId && params[2] !== legacyId)) return { rows: [] };
    return { rows: [{ ...summary, id: params[2], status: currentStatus, ownerTokenHash: params[2] === legacyId ? null : digest, ...matched }] };
  });

  for (const invalid of [{ manufacturerName: "A\u202eB" }, { modelName: "X\u0000Y" }]) {
    await assert.rejects(runRoute(requestPath, { body: { ...product, ...invalid }, headers: {} }), { name: "ZodError" });
  }
  const created = await runRoute(requestPath, {
    body: { ...product, ...privateFields, manufacturerName: "  테스트 제조사  ", modelName: " 500+ " }, headers: {}
  });
  assert.equal(created.status, 201);
  assert.equal(created.headers["Cache-Control"], "no-store");
  const token = created.body.data.requestToken;
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  assert.deepEqual(digest, tokenDigest(token));
  assert.deepEqual(created.body.data, { ...summary, ...privateFields, requestToken: token });

  const status = (id, authorization) => runRoute(requestStatusPath, { params: { id }, headers: { authorization } });
  const denied = { status: 404, body: { error: "Manual request not found" }, headers: { "Cache-Control": "no-store" } };
  assert.deepEqual(await status(firstId), denied);
  assert.deepEqual(await status("not-a-uuid", `Bearer ${token}`), denied);
  assert.equal(reads, 0);
  const wrongToken = `${token[0] === "A" ? "B" : "A"}${token.slice(1)}`;
  assert.deepEqual(await status(firstId, `Bearer ${wrongToken}`), denied);
  assert.deepEqual(await status(legacyId, `Bearer ${token}`), denied);
  assert.deepEqual(await status(unknownId, `Bearer ${token}`), denied);

  const owned = async (manual) => assert.deepEqual(await status(firstId, `Bearer ${token}`), {
    status: 200,
    body: { data: { ...summary, status: currentStatus, manual } },
    headers: { "Cache-Control": "no-store" }
  });
  await owned(null);
  currentStatus = "added";
  matched = { ...published, modelAlias: "500+" };
  await owned({ ...published, modelAlias: "500+" });
  matched = { ...published, modelAlias: null };
  await owned(published);
  matched = { manualId: null, revisionId: null, modelAlias: null };
  await owned(null);

  matched = { ...published, modelAlias: null };
  const remove = (id, authorization) => runRoute(`delete ${requestStatusPath}`, { params: { id }, headers: { authorization } });
  assert.deepEqual(await remove(firstId), denied);
  assert.deepEqual(await remove(firstId, "Bearer invalid"), denied);
  assert.deepEqual(await remove("not-a-uuid", `Bearer ${token}`), denied);
  assert.deepEqual(await remove(firstId, `Bearer ${wrongToken}`), denied);
  assert.deepEqual(await remove(unknownId, `Bearer ${token}`), denied);
  assert.deepEqual(await remove(legacyId, `Bearer ${token}`), denied);
  await owned(published);
  assert.deepEqual(await remove(firstId, `Bearer ${token}`), { status: 204, headers: denied.headers });
  assert.deepEqual(await remove(firstId, `Bearer ${token}`), denied);
  assert.deepEqual(await status(firstId, `Bearer ${token}`), denied);
});

test("owned open requests can be enriched atomically without changing the receipt or private fields", async (t) => {
  const token = "a".repeat(43);
  const digest = tokenDigest(token);
  const summary = {
    id: firstId, productName: "온습도 센서", manufacturerName: null, modelName: null,
    status: "open", createdAt: "2026-12-21T10:00:00.000Z"
  };
  let writes = 0;
  let race = false;
  t.mock.method(pg.Pool.prototype, "query", async (sql, params) => {
    if (sql.includes("update manual_requests")) {
      writes++;
      assert.match(sql, /where id = \$1::uuid and owner_token_hash = \$2::bytea\s+and status in \('open', 'searching'\)/u);
      assert.match(sql, /manufacturer_name = coalesce\(\$3, manufacturer_name\)/u);
      assert.doesNotMatch(sql, /requester_email|\bnote\b|set status|product_name =/u);
      assert.equal(params[0], firstId);
      assert.deepEqual(params[1], digest);
      if (race) return { rows: [] };
      summary.manufacturerName = params[2] ?? summary.manufacturerName;
      summary.modelName = params[3] ?? summary.modelName;
      return { rows: [{ ...summary }] };
    }
    assert.match(sql, /from manual_requests request/u);
    if (params[2] !== firstId && params[2] !== legacyId) return { rows: [] };
    return { rows: [{ ...summary, id: params[2], ownerTokenHash: params[2] === legacyId ? null : digest, manualId: null, revisionId: null, modelAlias: null }] };
  });

  const patch = (id, body, authorization = `Bearer ${token}`) => runRoute("patch /api/manual-requests/:id", {
    params: { id }, body, headers: { authorization }
  });
  const denied = { status: 404, body: { error: "Manual request not found" }, headers: { "Cache-Control": "no-store" } };
  const missingToken = await runRoute("patch /api/manual-requests/:id", { params: { id: firstId }, body: {}, headers: {} });
  assert.deepEqual(missingToken, denied);
  assert.deepEqual(await patch(firstId, { modelName: "X" }, `Bearer ${"b".repeat(43)}`), denied);
  assert.deepEqual(await patch(legacyId, { modelName: "X" }), denied);
  assert.deepEqual(await patch(unknownId, { modelName: "X" }), denied);
  assert.equal(writes, 0);

  for (const invalid of [{}, { modelName: "   " }, { manufacturerName: "a".repeat(121) }, { modelName: "X\u0000Y" }, { productName: "다른 제품", modelName: "X" }, { modelName: null }]) {
    await assert.rejects(patch(firstId, invalid), { name: "ZodError" });
  }
  assert.equal(writes, 0);

  const addedManufacturer = await patch(firstId, { manufacturerName: "  OpenEnergyMonitor  " });
  assert.deepEqual(addedManufacturer, { status: 200, body: { data: { ...summary, manufacturerName: "OpenEnergyMonitor", manual: null } }, headers: { "Cache-Control": "no-store" } });
  summary.status = "searching";
  const addedModel = await patch(firstId, { modelName: " emonTH3 " });
  assert.deepEqual(addedModel.body.data, { ...summary, manufacturerName: "OpenEnergyMonitor", modelName: "emonTH3", manual: null });
  assert.equal(writes, 2);
  const status = await runRoute("/api/manual-requests/:id", { params: { id: firstId }, headers: { authorization: `Bearer ${token}` } });
  assert.deepEqual(status.body, addedModel.body);

  const closed = { status: 409, body: { error: "Manual request is closed" }, headers: { "Cache-Control": "no-store" } };
  summary.status = "added";
  assert.deepEqual(await patch(firstId, { modelName: "other" }), closed);
  summary.status = "rejected";
  assert.deepEqual(await patch(firstId, { modelName: "other" }), closed);
  assert.equal(writes, 2);
  summary.status = "searching";
  race = true;
  assert.deepEqual(await patch(firstId, { modelName: "other" }), closed);
  assert.equal(writes, 3);
  assert.equal(summary.modelName, "emonTH3");
});
