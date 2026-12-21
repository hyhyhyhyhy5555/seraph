import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { promisify } from "node:util";

import { z } from "zod";

import { closePool, query } from "../db";
import { getLocalEmbeddingProfile } from "../localEmbeddings";
import { parseManualPdfInput, prepareApprovedPdfManual } from "./manualPdf";
import {
  importApprovedRevision,
  inspectApprovedRevision,
  parseManualTextInput,
  verifyTextSnapshots,
  type ManualTextInput
} from "./manualText";

const runFile = promisify(execFile);
const usage = "사용법 npm run --silent import:manual-text:batch -- --file=목록.json [--apply]";
const listSchema = z.array(z.strictObject({
  sourceName: z.string().trim().min(1),
  manifestPath: z.string().trim().min(1),
  kind: z.enum(["text", "pdf"]).default("text")
})).min(1);

type Entry = {
  sourceName: string;
  manifestPath: string;
  kind: "text" | "pdf";
  manual: ManualTextInput;
  contentSha256: string;
};

function fingerprint(manual: ManualTextInput) {
  const canonical = JSON.stringify(manual, (_key: string, value: unknown) => {
    if (value === null || typeof value !== "object" || Array.isArray(value)) return value;
    const record = value as Record<string, unknown>;
    return Object.fromEntries(Object.keys(record).sort().map((key) => [key, record[key]]));
  });
  return createHash("sha256").update(canonical).digest("hex");
}

async function readBatch(file: string) {
  const list = listSchema.parse(JSON.parse(await readFile(file, "utf8")));
  const entries: Entry[] = [];
  for (const { sourceName, manifestPath, kind } of list) {
    let content: string;
    try {
      content = await readFile(resolve(dirname(file), manifestPath), "utf8");
    } catch {
      throw new Error(`${manifestPath} 매니페스트를 읽지 못했습니다.`);
    }

    let manuals: ManualTextInput[];
    try {
      if (kind === "pdf") {
        manuals = [];
        for (const input of parseManualPdfInput(content)) {
          if (input.rightsStatus === "user_provided" || !input.sourceUrl || !input.revisionKey?.trim()) {
            throw new Error(`${input.title}의 승인된 권리·출처 URL·판본 키가 필요합니다.`);
          }
          const { report, manual } = await prepareApprovedPdfManual(input);
          if (!manual || report.status !== "ready") {
            throw new Error(`${input.title} PDF 검증 실패 (${report.reason ?? report.status}). ${report.status === "needs_ocr" ? "OCR 처리와 원본 해시를 확인하세요." : "원본과 추출 품질을 확인하세요."}`);
          }
          manuals.push(manual);
        }
      } else {
        manuals = parseManualTextInput(content);
        if (manuals.some(({ fileSha256 }) => fileSha256 !== undefined)) {
          throw new Error("PDF 파일 해시가 있는 판본은 목록에서 kind를 pdf로 지정하세요.");
        }
        for (const manual of manuals) await verifyTextSnapshots(manual);
      }
    } catch (error) {
      if (error instanceof z.ZodError) {
        throw new Error(`${manifestPath} 매니페스트 검증 실패. 확인할 필드 ${error.issues[0]?.path.join(".") || "입력 형식"}`);
      }
      throw new Error(`${manifestPath} 매니페스트 검증 실패. ${error instanceof Error ? error.message : "입력을 확인하세요."}`);
    }
    if (!manuals.length) throw new Error(`${manifestPath} 매니페스트에 설명서가 없습니다.`);
    entries.push(...manuals.map((manual) => ({ sourceName, manifestPath, kind, manual, contentSha256: fingerprint(manual) })));
  }
  const keys = new Set<string>();
  const pdfHashes = new Set<string>();
  const categoriesByUrl = new Map<string, string>();
  for (const { manifestPath, manual } of entries) {
    const key = JSON.stringify([manual.sourceUrl, manual.revisionKey, manual.languageCode]);
    if (keys.has(key)) throw new Error(`${manifestPath} 목록에 동일한 출처 URL·판본·언어가 중복됩니다.`);
    keys.add(key);
    if (manual.fileSha256) {
      if (pdfHashes.has(manual.fileSha256)) throw new Error(`${manifestPath} 목록에 동일한 PDF 해시가 중복됩니다.`);
      pdfHashes.add(manual.fileSha256);
    }
    if (manual.sourceUrl) {
      const category = categoriesByUrl.get(manual.sourceUrl);
      if (category && category !== manual.categorySlugPath) {
        throw new Error(`${manifestPath} 목록에서 같은 출처 URL에 다른 카테고리가 지정됐습니다.`);
      }
      categoriesByUrl.set(manual.sourceUrl, manual.categorySlugPath);
    }
  }
  return entries;
}

async function pendingLocalChunks(revisionId: string, modelKey: string) {
  const { rows } = await query<{ count: number }>(`
    select count(*)::int as count
    from manual_chunks chunk
    where chunk.revision_id = $1 and not exists (
      select 1 from local_manual_embeddings embedding
      where embedding.chunk_id = chunk.id and embedding.model_key = $2
        and embedding.content_hash = chunk.content_hash
    )
  `, [revisionId, modelKey]);
  return rows[0].count;
}

async function completeLocalEmbeddings(revisionId: string, modelKey: string) {
  const initial = await pendingLocalChunks(revisionId, modelKey);
  let pending = initial;
  while (pending > 0) {
    await runFile(process.execPath, [
      "--import", "tsx", resolve(__dirname, "embedManualChunks.ts"),
      "--provider=local", `--revision-id=${revisionId}`, "--limit=10000"
    ], { env: { ...process.env, GEMINI_API_KEY: "" } });
    const remaining = await pendingLocalChunks(revisionId, modelKey);
    if (remaining >= pending) throw new Error("로컬 벡터 대기 건수가 줄지 않았습니다.");
    pending = remaining;
  }
  return initial;
}

async function main(args: string[]) {
  if (args.length === 1 && args[0] === "--help") {
    console.log(usage);
    return;
  }
  const fileArgs = args.filter((arg) => arg.startsWith("--file="));
  const file = fileArgs[0]?.slice("--file=".length);
  const apply = args.includes("--apply");
  if (!file || fileArgs.length !== 1 || args.length !== (apply ? 2 : 1)) throw new Error(usage);

  const entries = await readBatch(resolve(file));
  const plan = [];
  for (const entry of entries) {
    const { sourceName, manifestPath, kind, manual, contentSha256 } = entry;
    try {
      const inspection = await inspectApprovedRevision(sourceName, manual, contentSha256);
      plan.push({ manifestPath, sourceName, kind, title: manual.title, revisionKey: manual.revisionKey,
        ...(kind === "pdf" && { fileSha256: manual.fileSha256, pageCount: manual.pageCount }), ...inspection });
    } catch (error) {
      throw new Error(`${manifestPath} (${manual.title}) 검증 실패. ${error instanceof Error ? error.message : "판본을 확인하세요."}`);
    }
  }

  if (!apply) {
    console.log(JSON.stringify({ mode: "preview", entries: plan }, null, 2));
    return;
  }

  const modelKey = getLocalEmbeddingProfile();
  if (!modelKey) throw new Error("적용하려면 LOCAL_EMBEDDING_MODEL과 LOCAL_EMBEDDING_DIGEST를 설정하세요.");
  const applied = [];
  for (const [index, entry] of entries.entries()) {
    const { sourceName, manifestPath, manual, contentSha256 } = entry;
    const installed = await importApprovedRevision(sourceName, manual, contentSha256).catch((error: unknown) => {
      throw new Error(`${manifestPath} (${manual.title}) 적재 실패. ${error instanceof Error ? error.message : "판본을 확인하세요."}`);
    });
    let pendingChunksBefore: number;
    try {
      pendingChunksBefore = await completeLocalEmbeddings(installed.revisionId, modelKey);
      const current = await inspectApprovedRevision(sourceName, manual, contentSha256);
      if (current.revisionId !== installed.revisionId) throw new Error("임베딩 중 판본이 바뀌었습니다.");
    } catch {
      throw new Error(`${manifestPath} (${manual.title}) 판본 ${installed.revisionId}의 로컬 임베딩을 완료하지 못했습니다. 원인을 확인한 뒤 같은 목록을 다시 실행하세요.`);
    }
    applied.push({ ...plan[index], ...installed, pendingChunksBefore, pendingChunksAfter: 0 });
  }
  console.log(JSON.stringify({ mode: "apply", modelKey, entries: applied }, null, 2));
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "설명서 일괄 적재 실패");
    process.exitCode = 1;
  }).finally(closePool);
}
