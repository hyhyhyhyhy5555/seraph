import { z } from "zod";

import { env } from "./env";
import { requireOllamaCloudDisabled } from "./localOllama";

const dimensions = 1024;
const queryInstruction = "Instruct: Given a question about a product, retrieve relevant passages from the product manual to answer it\nQuery:";

const modelListSchema = z.object({
  models: z.array(z.object({
    name: z.string(),
    digest: z.string(),
    remote_model: z.string().optional(),
    remote_host: z.string().optional()
  }))
});

const localEmbeddingSchema = z.object({
  model: z.string(),
  embeddings: z.array(z.array(z.number()).length(dimensions).refine((vector) => {
    const stored = vector.map(Math.fround);
    return stored.every(Number.isFinite) && stored.some((value) => value !== 0);
  }))
});

export function getLocalEmbeddingProfile(): string | undefined {
  const { localEmbeddingModel, localEmbeddingDigest } = env;
  return localEmbeddingModel && localEmbeddingDigest
    ? `ollama:qwen3-embedding-${dimensions}-v1:${localEmbeddingDigest}`
    : undefined;
}

export async function createLocalEmbeddings(
  input: string[],
  taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY" = "RETRIEVAL_DOCUMENT"
): Promise<number[][]> {
  if (input.length === 0) return [];

  const { localEmbeddingModel: model, localEmbeddingDigest: digest } = env;
  if (!model || !digest) {
    throw new Error("LOCAL_EMBEDDING_MODEL and LOCAL_EMBEDDING_DIGEST are required for local embeddings.");
  }

  const signal = AbortSignal.timeout(env.localEmbeddingTimeoutMs);
  const origin = `http://127.0.0.1:${env.localEmbeddingPort}`;

  async function request(path: "/api/tags" | "/api/embed", options?: RequestInit): Promise<unknown> {
    const response = await fetch(`${origin}${path}`, { ...options, redirect: "error", signal });
    if (!response.ok) {
      throw new Error(`Local embedding ${path} returned HTTP ${response.status}.`);
    }
    return response.json();
  }

  async function verifyDigest() {
    const result = modelListSchema.safeParse(await request("/api/tags"));
    const matched = result.success ? result.data.models.find((entry) => entry.name === model) : undefined;
    if (!matched || matched.digest !== digest || matched.remote_model || matched.remote_host) {
      throw new Error("The local embedding model must match the configured tag and digest without a remote backend.");
    }
  }

  await requireOllamaCloudDisabled(origin, signal);
  await verifyDigest();
  const prepared = taskType === "RETRIEVAL_QUERY" ? input.map((text) => `${queryInstruction}${text}`) : input;
  const result = localEmbeddingSchema.safeParse(await request("/api/embed", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, input: prepared, dimensions, truncate: false })
  }));
  if (!result.success || result.data.model !== model || result.data.embeddings.length !== input.length) {
    throw new Error("Invalid local embedding response.");
  }

  await verifyDigest();
  return result.data.embeddings;
}
