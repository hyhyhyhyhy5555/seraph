import assert from "node:assert/strict";
import { test } from "node:test";

const model = "qwen3-embedding:0.6b";
const digest = "a".repeat(64);
const otherDigest = "b".repeat(64);
const firstVector = [1, ...Array(1023).fill(0)];
const secondVector = [-1, ...Array(1023).fill(0)];

process.env.LOCAL_EMBEDDING_MODEL = model;
process.env.LOCAL_EMBEDDING_DIGEST = digest;
process.env.LOCAL_EMBEDDING_PORT = "14998";

const { createLocalEmbeddings, getLocalEmbeddingProfile } = await import("../src/localEmbeddings.ts");

function mockOllama(t, {
  tags = [digest, digest],
  modelName = model,
  responseModel = model,
  embeddings = [firstVector],
  embedStatus = 200,
  cloudStatus = { cloud: { disabled: true } },
  remote = {}
} = {}) {
  const calls = [];
  let signal;
  let tagRead = 0;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const destination = new URL(url);
    assert.equal(destination.origin, "http://127.0.0.1:14998");
    assert.equal(options.redirect, "error");
    assert.ok(options.signal instanceof AbortSignal);
    signal ??= options.signal;
    assert.equal(options.signal, signal);

    if (destination.pathname === "/api/status") {
      assert.equal(options.body, undefined);
      calls.push("status");
      return Response.json(cloudStatus);
    }

    if (destination.pathname === "/api/tags") {
      assert.equal(options.method ?? "GET", "GET");
      assert.equal(options.body, undefined);
      calls.push("tags");
      return Response.json({ models: [{ name: modelName, digest: tags[tagRead++], ...remote }] });
    }

    assert.equal(destination.pathname, "/api/embed");
    assert.equal(options.method, "POST");
    const request = JSON.parse(options.body);
    assert.equal(request.model, model);
    assert.equal(request.dimensions, 1024);
    assert.equal(request.truncate, false);
    calls.push(request.input);
    return Response.json({ model: responseModel, embeddings }, { status: embedStatus });
  });
  return calls;
}

test("pins the profile to the digest and preserves document batch order", async (t) => {
  const calls = mockOllama(t, { embeddings: [firstVector, secondVector] });
  assert.equal(getLocalEmbeddingProfile(), `ollama:qwen3-embedding-1024-v1:${digest}`);
  assert.deepEqual(await createLocalEmbeddings(["파이 전원", "Test USB"]), [firstVector, secondVector]);
  assert.deepEqual(calls, ["status", "tags", ["파이 전원", "Test USB"], "tags"]);
});

test("adds the product-manual retrieval instruction to queries", async (t) => {
  const calls = mockOllama(t);
  assert.deepEqual(await createLocalEmbeddings(["전압이 얼마인가요?"], "RETRIEVAL_QUERY"), [firstVector]);
  assert.deepEqual(calls[2], [
    "Instruct: Given a question about a product, retrieve relevant passages from the product manual to answer it\nQuery:전압이 얼마인가요?"
  ]);
});

test("skips the model for an empty batch", async (t) => {
  const calls = mockOllama(t);
  assert.deepEqual(await createLocalEmbeddings([]), []);
  assert.deepEqual(calls, []);
});

test("keeps input local when the configured tag or digest is missing", async (t) => {
  for (const fixture of [
    { modelName: "other:0.6b" },
    { tags: [otherDigest] },
    { remote: { remote_model: "external-name" } },
    { remote: { remote_host: "https://example.invalid" } }
  ]) {
    await t.test(JSON.stringify(fixture), async (subtest) => {
      const calls = mockOllama(subtest, fixture);
      await assert.rejects(createLocalEmbeddings(["설명서"]), /digest/i);
      assert.deepEqual(calls, ["status", "tags"]);
    });
  }
});

test("does not send a document when Ollama cloud status is enabled or unavailable", async (t) => {
  for (const cloudStatus of [{ cloud: { disabled: false } }, {}]) {
    await t.test(JSON.stringify(cloudStatus), async (subtest) => {
      const calls = mockOllama(subtest, { cloudStatus });
      await assert.rejects(createLocalEmbeddings(["로컬 문서"]), /disable ollama cloud/i);
      assert.deepEqual(calls, ["status"]);
    });
  }
});

test("discards vectors when the tag changes during embedding", async (t) => {
  const calls = mockOllama(t, { tags: [digest, otherDigest] });
  await assert.rejects(createLocalEmbeddings(["설명서"]), /digest/i);
  assert.deepEqual(calls, ["status", "tags", ["설명서"], "tags"]);
});

for (const [label, fixture] of [
  ["wrong batch size", { embeddings: [] }],
  ["wrong dimension", { embeddings: [[1, 0]] }],
  ["zero vector", { embeddings: [Array(1024).fill(0)] }],
  ["non-finite vector", { embeddings: [[Infinity, ...firstVector.slice(1)]] }],
  ["out-of-range vector", { embeddings: [[1e100, ...firstVector.slice(1)]] }],
  ["unexpected response model", { responseModel: "other:0.6b" }]
]) {
  test(`rejects ${label}`, async (t) => {
    mockOllama(t, fixture);
    await assert.rejects(createLocalEmbeddings(["설명서"]), /invalid local embedding response/i);
  });
}

test("surfaces provider HTTP failures for keyword fallback", async (t) => {
  mockOllama(t, { embedStatus: 503 });
  await assert.rejects(createLocalEmbeddings(["설명서"]), /503/);
});
