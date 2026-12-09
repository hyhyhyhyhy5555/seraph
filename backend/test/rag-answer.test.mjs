import assert from "node:assert/strict";
import { test } from "node:test";

process.env.GEMINI_API_KEY = "synthetic-test-key";
const { generateGroundedAnswer } = await import("../src/gemini.ts");

function replyWith(t, answer, finishReason = "STOP") {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.match(String(url), /generativelanguage\.googleapis\.com\/.*:generateContent/);
    const request = JSON.parse(options.body);
    assert.equal(request.generationConfig.responseMimeType, "application/json");
    assert.ok(request.generationConfig.responseJsonSchema.properties.citationIndexes);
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
  assert.deepEqual(await generateGroundedAnswer("Synthetic excerpts", 3), {
    answer: "전원 버튼을 누릅니다.",
    citationIndexes: [3, 1]
  });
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
    assert.equal(await generateGroundedAnswer("Synthetic excerpts", 3), null);
  });
}
