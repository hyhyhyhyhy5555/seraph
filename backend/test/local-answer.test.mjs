import assert from "node:assert/strict";
import { test } from "node:test";

process.env.LOCAL_GENERATION_MODEL = "qwen-test:3b";
process.env.LOCAL_GENERATION_PORT = "14999";

const { generateLocalAnswer } = await import("../src/localGeneration.ts");

const answer = { status: "answered", answer: "테스트 장치의 전압은 5V입니다.", citationIndexes: [2] };

function replyWith(t, body, status = 200) {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (String(url) === "http://127.0.0.1:14999/api/status") {
      assert.equal(options.body, undefined);
      return Response.json({ cloud: { disabled: true } });
    }

    assert.equal(String(url), "http://127.0.0.1:14999/api/chat");
    assert.equal(options.method, "POST");
    assert.equal(options.redirect, "error");
    assert.ok(options.signal instanceof AbortSignal);
    const request = JSON.parse(options.body);
    assert.equal(request.model, "qwen-test:3b");
    assert.equal(request.stream, false);
    assert.equal(request.think, false);
    assert.equal(request.messages.at(-1).content, "Synthetic excerpts");
    assert.ok(request.format.properties.citationIndexes);
    return Response.json(body, { status });
  });
}

test("uses the loopback model and validates the chosen source", async (t) => {
  replyWith(t, { done: true, done_reason: "stop", message: { content: JSON.stringify(answer) } });
  assert.deepEqual(await generateLocalAnswer("Synthetic excerpts", 2), {
    answer: answer.answer,
    citationIndexes: [2]
  });
});

test("does not send source excerpts unless the service confirms cloud is disabled", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push(String(url));
    assert.equal(options.body, undefined);
    return Response.json({ cloud: { disabled: false } });
  });
  await assert.rejects(generateLocalAnswer("Local document", 1), /disable ollama cloud/i);
  assert.deepEqual(calls, ["http://127.0.0.1:14999/api/status"]);
});

test("discards a partial response and citations outside the available sources", async (t) => {
  replyWith(t, { done: true, done_reason: "length", message: { content: JSON.stringify(answer) } });
  assert.equal(await generateLocalAnswer("Synthetic excerpts", 2), null);
});

test("discards an answer with an out-of-range citation", async (t) => {
  replyWith(t, { done: true, done_reason: "stop", message: { content: JSON.stringify(answer) } });
  assert.equal(await generateLocalAnswer("Synthetic excerpts", 1), null);
});

test("surfaces unavailable local inference so chat can return an excerpt", async (t) => {
  replyWith(t, { error: "model server unavailable" }, 503);
  await assert.rejects(generateLocalAnswer("Synthetic excerpts", 2), /503/);
});
