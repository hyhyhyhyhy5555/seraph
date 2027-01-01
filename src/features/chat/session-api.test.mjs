import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError, askManualQuestion, deleteChatSession, getManualOverview, reportChatAnswer } from "../../lib/api.ts";

test("deletion requires a confirmed 204 and only sends the token in the header", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 204 }));
  await deleteChatSession("session", "token");
  const [url, request] = fetch.mock.calls[0].arguments;
  assert.equal(new URL(url).pathname, "/api/chat/sessions/session");
  assert.equal(new URL(url).search, "");
  assert.equal(request.method, "DELETE");
  assert.equal(request.headers.Authorization, "Bearer token");
  assert.equal(request.body, undefined);
  fetch.mock.mockImplementation(async () => new Response(null, { status: 404 }));
  await assert.rejects(deleteChatSession("session", "token"), { status: 404 });
});

test("answer report sends only the session capability in the authorization header and propagates retry advice", async (t) => {
  const signal = new AbortController().signal;
  const data = { id: "report", status: "received", createdAt: "2026-01-01" };
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ data }, { status: 201 }));
  const request = { sessionId: "session", sessionToken: "capability", messageId: "assistant", reason: "unsafe", detail: "위험", signal };
  assert.deepEqual(await reportChatAnswer(request), data);
  const [url, init] = fetch.mock.calls[0].arguments;
  assert.equal(new URL(url).pathname, "/api/chat/answer-reports");
  assert.equal(init.method, "POST");
  assert.equal(init.headers.Authorization, "Bearer capability");
  assert.equal(init.signal, signal);
  assert.deepEqual(JSON.parse(init.body), { sessionId: "session", messageId: "assistant", reason: "unsafe", detail: "위험" });
  fetch.mock.mockImplementation(async () => new Response("rate limited", { status: 429, headers: { "Retry-After": "10" } }));
  await assert.rejects(reportChatAnswer(request), { status: 429, retryAfterSeconds: 10 });
});

test("overview preserves alias punctuation and accepts only a confirmed alias scope", async (t) => {
  const controller = new AbortController();
  let data = { id: "manual", matchedModelName: "PI 500+" };
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ data }));

  assert.deepEqual(await getManualOverview("manual", controller.signal, "Pi 500+"), data);
  const [url, request] = fetch.mock.calls[0].arguments;
  assert.equal(new URL(url).searchParams.get("modelAlias"), "Pi 500+");
  assert.equal(request.signal, controller.signal);

  for (data of [{ id: "manual" }, { id: "manual", matchedModelName: "PI 500" }]) {
    await assert.rejects(getManualOverview("manual", undefined, "Pi 500+"), { status: 404 });
  }

  await getManualOverview("manual");
  assert.equal(new URL(fetch.mock.calls.at(-1).arguments[0]).search, "");

  data = { id: "manual", matchedModelName: "PI 500+" };
  await getManualOverview("manual", undefined, "Ｐｉ　５００＋");
  data = { id: "manual", matchedModelName: "lemp14-b" };
  assert.equal((await getManualOverview("manual", undefined, "ＬＥＭＰ１４‑ｂ")).matchedModelName, "lemp14-b");
  await assert.rejects(getManualOverview("manual", undefined, "lemp14"), { status: 404 });
});

test("chat transport sends the continuation capability only in the authorization header", async (t) => {
  const token = "fixture-capability";
  const answer = { sessionId: "session", answer: "답변", citations: [] };
  const fetch = t.mock.method(globalThis, "fetch", async (_url, { headers }) => {
    const data = headers.Authorization ? answer : { ...answer, sessionToken: token };
    return Response.json({ data });
  });

  const firstTurn = await askManualQuestion({ question: "첫 질문", sessionToken: token });
  assert.equal(firstTurn.sessionToken, token);
  const followUp = await askManualQuestion({ question: "후속 질문", sessionId: firstTurn.sessionId, sessionToken: firstTurn.sessionToken });
  assert.equal(followUp.sessionToken, undefined);

  const [[firstUrl, firstRequest], [followUpUrl, followUpRequest]] = fetch.mock.calls.map(({ arguments: args }) => args);
  assert.equal(firstUrl, followUpUrl);
  assert.equal(new URL(firstUrl).pathname, "/api/chat/ask");
  assert.equal(new URL(firstUrl).search, "");
  assert.equal(firstRequest.headers.Authorization, undefined);
  assert.deepEqual(JSON.parse(firstRequest.body), { question: "첫 질문" });
  assert.equal(followUpRequest.headers.Authorization, `Bearer ${token}`);
  assert.deepEqual(JSON.parse(followUpRequest.body), { question: "후속 질문", sessionId: "session" });
});

test("chat transport exposes a typed 404 without retaining server error text", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ error: "Chat session not found" }, { status: 404 }));

  await assert.rejects(askManualQuestion({ question: "후속 질문", sessionId: "session" }), (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 404);
    assert.equal(error.message, "RAG 질문 요청에 실패했습니다.");
    return true;
  });
});

test("chat transport exposes numeric Retry-After and tolerates headerless and malformed 429s", async (t) => {
  let retryAfter = "15";
  t.mock.method(globalThis, "fetch", async () => new Response("Too Many Requests", {
    status: 429,
    headers: retryAfter === undefined ? undefined : { "Retry-After": retryAfter }
  }));

  for (const [header, seconds] of [["15", 15], ["0", 0], ["1.5", undefined], ["-3", undefined], ["9".repeat(30), undefined], [undefined, undefined]]) {
    retryAfter = header;
    await assert.rejects(askManualQuestion({ question: "질문" }), (error) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 429);
      assert.equal(error.retryAfterSeconds, seconds);
      return true;
    });
  }
});
