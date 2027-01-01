import { Pool, type QueryResultRow } from "pg";

import { env } from "./env";

const connection = env.databaseUrl ? { connectionString: env.databaseUrl } : {
  host: env.pgHost,
  port: env.pgPort,
  database: env.pgDatabase,
  user: env.pgUser,
  password: env.pgPassword
};

export const pool = new Pool({ ...connection, max: 10 });
// Keep connection and read deadlines within the 3-second readiness probe.
const readinessPool = new Pool({ ...connection, max: 1, connectionTimeoutMillis: 1000, query_timeout: 1500 });

// The pool removes disconnected idle clients. An unhandled error would also stop the API.
for (const connections of [pool, readinessPool]) {
  connections.on("error", () => console.error("An idle database connection was lost."));
}

export async function checkDatabaseReadiness(localEmbeddings: boolean) {
  const embeddings = localEmbeddings
    ? "select model_key, chunk_id, content_hash, embedding from local_manual_embeddings limit 0;"
    : "";
  await readinessPool.query(`
    select owner_token_hash from chat_sessions limit 0;
    select owner_token_hash, manual_id from manual_requests limit 0;
    select owner_token_hash from contact_requests limit 0;
    select message_id from chat_answer_reports limit 0;
    ${embeddings}
  `);
}

export async function query<T extends QueryResultRow>(
  text: string,
  params: unknown[] = []
) {
  return pool.query<T>(text, params);
}

export async function closePool() {
  await Promise.all([pool.end(), readinessPool.end()]);
}
