import "dotenv/config";

function toNumber(value: string | undefined, fallback: number) {
  if (!value) {
    return fallback;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toBoolean(value: string | undefined, fallback = false) {
  if (!value) {
    return fallback;
  }

  return value === "1" || value.toLowerCase() === "true";
}

function positiveInteger(name: string, fallback: number) {
  const value = process.env[name]?.trim();
  if (value === undefined) return fallback;

  const parsed = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error(`${name} must be a positive safe integer.`);
  }
  return parsed;
}

function toCsv(value: string | undefined) {
  return value
    ?.split(",")
    .map((item) => item.trim())
    .filter(Boolean) ?? [];
}

const nodeEnv = process.env.NODE_ENV ?? "development";
const databaseUrl = process.env.DATABASE_URL?.trim() || undefined;
const corsOrigins = toCsv(process.env.CORS_ORIGINS);
const localEmbeddingModel = process.env.LOCAL_EMBEDDING_MODEL?.trim() || undefined;
const localEmbeddingDigest = process.env.LOCAL_EMBEDDING_DIGEST?.trim().toLowerCase() || undefined;

if ((localEmbeddingModel || localEmbeddingDigest) &&
    (!localEmbeddingModel || !localEmbeddingDigest || !/^[0-9a-f]{64}$/.test(localEmbeddingDigest))) {
  throw new Error("Local embedding requires LOCAL_EMBEDDING_MODEL and its full LOCAL_EMBEDDING_DIGEST.");
}

if (
  nodeEnv === "production" &&
  !databaseUrl &&
  (!process.env.PGHOST ||
    !process.env.PGDATABASE ||
    !process.env.PGUSER ||
    !process.env.PGPASSWORD)
) {
  throw new Error(
    "Production requires DATABASE_URL or explicit PGHOST, PGDATABASE, PGUSER, and PGPASSWORD."
  );
}

if (nodeEnv === "production" && corsOrigins.length === 0) {
  throw new Error("Production requires at least one CORS_ORIGINS value.");
}

export const env = {
  nodeEnv,
  port: toNumber(process.env.PORT, 4000),
  databaseUrl,
  pgHost: process.env.PGHOST ?? "localhost",
  pgPort: toNumber(process.env.PGPORT, 5432),
  pgDatabase: process.env.PGDATABASE ?? "seraph",
  pgUser: process.env.PGUSER ?? "seraph",
  pgPassword: process.env.PGPASSWORD ?? "seraph",
  corsOrigins,
  trustProxy: toBoolean(process.env.TRUST_PROXY),
  apiAiRequestsPerMinute: positiveInteger("API_AI_REQUESTS_PER_MINUTE", 60),
  apiSubmissionsPerMinute: positiveInteger("API_SUBMISSIONS_PER_MINUTE", 20),
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || undefined,
  geminiEmbeddingModel:
    process.env.GEMINI_EMBEDDING_MODEL?.trim() || "gemini-embedding-001",
  geminiEmbeddingDimensions: toNumber(
    process.env.GEMINI_EMBEDDING_DIMENSIONS,
    1024
  ),
  geminiGenerationModel:
    process.env.GEMINI_GENERATION_MODEL?.trim() || "gemini-3.8-flash",
  geminiRequestTimeoutMs: toNumber(process.env.GEMINI_REQUEST_TIMEOUT_MS, 30_000),
  geminiMaxOutputTokens: toNumber(process.env.GEMINI_MAX_OUTPUT_TOKENS, 1200),
  localEmbeddingModel,
  localEmbeddingDigest,
  localEmbeddingPort: toNumber(process.env.LOCAL_EMBEDDING_PORT, 11434),
  localEmbeddingTimeoutMs: toNumber(process.env.LOCAL_EMBEDDING_TIMEOUT_MS, 30_000),
  localGenerationModel: process.env.LOCAL_GENERATION_MODEL?.trim() || undefined,
  localGenerationPort: toNumber(process.env.LOCAL_GENERATION_PORT, 11434),
  localGenerationTimeoutMs: toNumber(process.env.LOCAL_GENERATION_TIMEOUT_MS, 45_000)
};
