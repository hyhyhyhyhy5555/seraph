import assert from "node:assert/strict";
import { test } from "node:test";

process.env.LOCAL_GENERATION_MODEL = "qwen-test:3b";
process.env.LOCAL_GENERATION_PORT = "14999";

const { generateLocalAnswer } = await import("../src/localGeneration.ts");
const { groundedAnswerInstructions } = await import("../src/groundedAnswer.ts");

const answer = { status: "answered", answer: "The test device uses 5V.", citationIndexes: [2] };
const abstention = { status: "insufficient_evidence", answer: "", citationIndexes: [] };
const question = "What voltage does it use?";
const previousQuestion = "테스트 장치는 어떻게 켜나요?";
const excerpt = { number: 1, excerpt: "테스트 장치의 전압은 5V입니다.", locatePdfPage: true };
const secondExcerpt = { number: 2, excerpt: "테스트 장치에는 5V를 공급하세요.", locatePdfPage: true };
const fullPrompt = JSON.stringify({ question, previousQuestion, evidence: [excerpt, secondExcerpt] });
const primaryPrompt = JSON.stringify({ question, previousQuestion, evidence: [excerpt] });
const localInstruction = "previousQuestion이 있으면 생략된 대상이나 기능을 파악하는 데만 참고하고, 발췌문을 근거로 현재 question의 언어로 답하세요. 질문에 직접 답하는 설명서 문장을 찾아 필요한 사실이 전부 들어간 완전한 문장으로 답하세요. 메뉴는 최종 항목까지 경로를, 호환되는 단자가 여럿이면 각 단자의 이름을 모두 적으세요.";
const completed = (result) => ({ done: true, done_reason: "stop", message: { content: JSON.stringify(result) } });

function replyWith(t, body, status = 200, retry) {
  let signal;
  let checks = 0;
  let chats = 0;
  return t.mock.method(globalThis, "fetch", async (url, options) => {
    if (String(url) === "http://127.0.0.1:14999/api/status") {
      checks += 1;
      assert.equal(checks, chats + 1);
      assert.equal(options.body, undefined);
      assert.ok(options.signal instanceof AbortSignal);
      signal ??= options.signal;
      assert.equal(options.signal, signal);
      return Response.json({ cloud: { disabled: checks === 1 || retry?.cloudDisabled !== false } });
    }

    chats += 1;
    assert.equal(checks, chats);
    assert.ok(chats === 1 || (chats === 2 && retry));
    assert.equal(String(url), "http://127.0.0.1:14999/api/chat");
    assert.equal(options.method, "POST");
    assert.equal(options.redirect, "error");
    assert.equal(options.signal, signal);
    const request = JSON.parse(options.body);
    assert.equal(request.model, "qwen-test:3b");
    assert.equal(request.stream, false);
    assert.equal(request.think, false);
    assert.match(request.messages[0].content, /질문 문장과 같은 언어로 답하세요/);
    assert.match(request.messages[0].content, /locatePdfPage가 true이면.*원문 구절/);
    assert.deepEqual(request.messages, [
      { role: "system", content: `${groundedAnswerInstructions} ${localInstruction}` },
      { role: "user", content: chats === 1 ? fullPrompt : primaryPrompt }
    ]);
    assert.ok(request.format.properties.citationIndexes);
    assert.equal(request.format.properties.citationQuotes.maxItems, 5);
    assert.ok(!request.format.required.includes("citationQuotes"));
    if (chats === 1) return Response.json(body, { status });
    if (retry.error) throw retry.error;
    return Response.json(retry.body, { status: retry.status ?? 200 });
  });
}

test("uses the loopback model and validates the chosen source", async (t) => {
  const fetch = replyWith(t, completed(answer));
  assert.deepEqual(await generateLocalAnswer(fullPrompt, 2, primaryPrompt), {
    answer: answer.answer,
    citationIndexes: [2]
  });
  assert.equal(fetch.mock.callCount(), 2);
});

test("keeps the source-language quote in the loopback answer", async (t) => {
  const citationQuotes = [{ index: 2, text: secondExcerpt.excerpt }];
  replyWith(t, completed({ ...answer, citationQuotes }));
  assert.deepEqual(await generateLocalAnswer(fullPrompt, 2), {
    answer: answer.answer,
    citationIndexes: [2],
    citationQuotes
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

test("does not retry a truncated response even if it contains an abstention", async (t) => {
  const fetch = replyWith(t, { ...completed(abstention), done_reason: "length" });
  assert.equal(await generateLocalAnswer(fullPrompt, 2, primaryPrompt), null);
  assert.equal(fetch.mock.callCount(), 2);
});

test("discards an answer with an out-of-range citation", async (t) => {
  const fetch = replyWith(t, completed(answer));
  assert.equal(await generateLocalAnswer(fullPrompt, 1, primaryPrompt), null);
  assert.equal(fetch.mock.callCount(), 2);
});

test("returns null when the model explicitly reports insufficient evidence", async (t) => {
  const fetch = replyWith(t, completed(abstention));
  assert.equal(await generateLocalAnswer(fullPrompt, 2), null);
  assert.equal(fetch.mock.callCount(), 2);
});

test("does not retry malformed JSON or an abstention with nonempty fields", async (t) => {
  for (const [name, body] of [
    ["malformed JSON", { ...completed(abstention), message: { content: "{" } }],
    ["nonempty answer", completed({ ...abstention, answer: "Try anyway" })],
    ["nonempty citations", completed({ ...abstention, citationIndexes: [1] })]
  ]) {
    await t.test(name, async (subtest) => {
      const fetch = replyWith(subtest, body);
      assert.equal(await generateLocalAnswer(fullPrompt, 2, primaryPrompt), null);
      assert.equal(fetch.mock.callCount(), 2);
    });
  }
});

test("retries a valid abstention once with the primary excerpt and the same deadline", async (t) => {
  const citationQuotes = [{ index: 1, text: excerpt.excerpt }];
  const fetch = replyWith(t, completed(abstention), 200, {
    body: completed({ ...answer, citationIndexes: [1], citationQuotes })
  });
  assert.deepEqual(await generateLocalAnswer(fullPrompt, 2, primaryPrompt), {
    answer: answer.answer,
    citationIndexes: [1],
    citationQuotes,
    usedPrimaryOnly: true
  });
  assert.equal(fetch.mock.callCount(), 4);
});

test("does not send a second excerpt if the service has enabled cloud", async (t) => {
  const fetch = replyWith(t, completed(abstention), 200, { cloudDisabled: false });
  assert.equal(await generateLocalAnswer(fullPrompt, 2, primaryPrompt), null);
  assert.deepEqual(fetch.mock.calls.map(({ arguments: [url] }) => new URL(url).pathname), [
    "/api/status", "/api/chat", "/api/status"
  ]);
});

test("a failed second attempt preserves the original abstention", async (t) => {
  for (const [name, retry] of [
    ["second abstention", { body: completed(abstention) }],
    ["out-of-range citation", { body: completed(answer) }],
    ["HTTP error", { status: 503, body: { error: "model server unavailable" } }],
    ["timeout", { error: new DOMException("timed out", "TimeoutError") }]
  ]) {
    await t.test(name, async (subtest) => {
      const fetch = replyWith(subtest, completed(abstention), 200, retry);
      assert.equal(await generateLocalAnswer(fullPrompt, 2, primaryPrompt), null);
      assert.equal(fetch.mock.callCount(), 4);
    });
  }
});

test("surfaces unavailable local inference so chat can return an excerpt", async (t) => {
  const fetch = replyWith(t, { error: "model server unavailable" }, 503);
  await assert.rejects(generateLocalAnswer(fullPrompt, 2, primaryPrompt), /503/);
  assert.equal(fetch.mock.callCount(), 2);
});
