import assert from "node:assert/strict";
import { test } from "node:test";

process.env.GEMINI_API_KEY = "synthetic-test-key";
const { generateGroundedAnswer } = await import("../src/gemini.ts");
const prompt = JSON.stringify({
  question: "Device 5의 전원을 어떻게 켜나요?",
  evidence: [
    { number: 1, excerpt: "Press the power button." },
    { number: 2, excerpt: "A light shows whether the device has power." },
    { number: 3, excerpt: "The device starts when you press the power button.", locatePdfPage: true }
  ]
});

function replyWith(t, answer, finishReason = "STOP") {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.match(String(url), /generativelanguage\.googleapis\.com\/.*:generateContent/);
    const request = JSON.parse(options.body);
    assert.match(request.systemInstruction.parts[0].text, /질문 문장과 같은 언어로 답하세요/);
    assert.match(request.systemInstruction.parts[0].text, /모델명은 답에 필요할 때만 근거의 model 필드에 적힌 그대로/);
    assert.match(request.systemInstruction.parts[0].text, /locatePdfPage가 true이면.*원문 구절/);
    assert.equal(request.contents[0].parts[0].text, prompt);
    assert.equal(request.generationConfig.responseMimeType, "application/json");
    assert.ok(request.generationConfig.responseJsonSchema.properties.citationIndexes);
    assert.equal(request.generationConfig.responseJsonSchema.properties.citationQuotes.items.properties.text.maxLength, 240);
    return Response.json({
      candidates: [{ content: { parts: [{ text: answer }], role: "model" }, finishReason }]
    });
  });
}

test("keeps the explicitly selected source indexes in the answer's order", async (t) => {
  replyWith(t, JSON.stringify({
    status: "answered",
    answer: "전원 버튼을 누릅니다.",
    citationIndexes: [3, 1, 3]
  }));
  assert.deepEqual(await generateGroundedAnswer(prompt, 3), {
    answer: "전원 버튼을 누릅니다.",
    citationIndexes: [3, 1]
  });
});

test("keeps valid quote hints and discards ambiguous or unrelated hints", async (t) => {
  const quote = { index: 3, text: "press the power button" };
  replyWith(t, JSON.stringify({
    status: "answered",
    answer: "전원 버튼을 누릅니다.",
    citationIndexes: [3, 1],
    citationQuotes: [
      quote,
      { index: 1, text: "Press the power button." },
      { index: 1, text: "power button" },
      { index: 2, text: "A light shows" },
      { index: 4, text: "Unknown excerpt" }
    ]
  }));
  assert.deepEqual(await generateGroundedAnswer(prompt, 3), {
    answer: "전원 버튼을 누릅니다.",
    citationIndexes: [3, 1],
    citationQuotes: [quote]
  });
});

test("keeps a valid answer when all quote hints are malformed or exceed the limit", async (t) => {
  for (const [name, citationQuotes] of [
    ["wrong type", { index: 3, text: "press the power button" }],
    ["invalid entries", [null, { index: 3, text: " " }, { index: 3, text: "x".repeat(241) }]],
    ["too many entries", Array(6).fill({ index: 3, text: "power button" })]
  ]) {
    await t.test(name, async (subtest) => {
      const answer = { answer: "전원 버튼을 누릅니다.", citationIndexes: [3] };
      replyWith(subtest, JSON.stringify({ status: "answered", ...answer, citationQuotes }));
      assert.deepEqual(await generateGroundedAnswer(prompt, 3), answer);
    });
  }
});

for (const [name, answer, finishReason] of [
  ["abstains even if the model supplies indexes", { status: "insufficient_evidence", answer: "", citationIndexes: [1] }],
  ["rejects a nonexistent excerpt", { status: "answered", answer: "잘못된 답변", citationIndexes: [1, 4] }],
  ["rejects an answer with no citation", { status: "answered", answer: "출처 없는 답변", citationIndexes: [] }],
  ["rejects malformed JSON", "{\"answer\":"],
  ["rejects a token-limited answer", { status: "answered", answer: "잘린 답변", citationIndexes: [1] }, "MAX_TOKENS"]
]) {
  test(name, async (t) => {
    replyWith(t, typeof answer === "string" ? answer : JSON.stringify(answer), finishReason);
    assert.equal(await generateGroundedAnswer(prompt, 3), null);
  });
}
