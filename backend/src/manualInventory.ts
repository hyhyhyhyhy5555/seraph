import { mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

import { closePool, query } from "./db";
import { parseManualPdfInput } from "./importers/manualPdf";
import { parseManualTextInput, sourceDocumentsSchema, verifySourceReview, verifyTextSnapshots } from "./importers/manualText";
import { developmentManualRights, publishedManualRights, searchableRevisionFilter, searchableRevisionStatuses } from "./manualReadiness";

const inventoryPath = resolve(__dirname, "../../docs/data/manual-inventory.md");
const examplesPath = resolve(__dirname, "../examples");

type InventorySnapshot = {
  observedAt: string;
  manualCount: string;
  revisionCount: string;
  chunkCount: string;
  manualsWithoutChunks: string;
  developmentManuals: string;
  developmentRevisions: string;
  publicManuals: string;
  publicRevisions: string;
  geminiChunks: string;
  localChunks: string;
  localRevisions: string;
  categories: {
    name: string;
    slugPath: string;
    hasChildren: boolean;
    manualCount: string;
    developmentManuals: string;
    publicManuals: string;
  }[];
};

class InventoryError extends Error {}

async function readSnapshot() {
  try {
    const { rows: [snapshot] } = await query<InventorySnapshot>(`
      with recursive ready_revisions as (
        select revision.id, revision.manual_id,
          manual.rights_status = any($1::text[]) and
          revision.rights_status = any($1::text[]) as public_ready
        from manual_revisions revision
        join manuals manual on manual.id = revision.manual_id
        where manual.rights_status = any($2::text[])
          and ${searchableRevisionFilter("$2::text[]", "$3::text[]")}
      ), ready_manuals as (
        select manual_id, bool_or(public_ready) as public_ready
        from ready_revisions
        group by manual_id
      ), category_tree as (
        select id as category_id, id as descendant_id from categories
        union
        select tree.category_id, child.id
        from category_tree tree
        join categories child on child.parent_id = tree.descendant_id
      ), category_coverage as (
        select category.name, category.slug_path,
          exists (select 1 from categories child where child.parent_id = category.id) as has_children,
          count(manual.id)::text as manual_count,
          count(ready.manual_id)::text as development_manuals,
          count(ready.manual_id) filter (where ready.public_ready)::text as public_manuals
        from categories category
        join category_tree tree on tree.category_id = category.id
        left join manuals manual on manual.category_id = tree.descendant_id
        left join ready_manuals ready on ready.manual_id = manual.id
        group by category.id
      ), chunk_coverage as (
        select chunk.revision_id, chunk.embedding is not null as has_gemini,
          exists (
            select 1 from local_manual_embeddings local
            where local.chunk_id = chunk.id and local.content_hash = chunk.content_hash
          ) as has_local
        from manual_chunks chunk
      )
      select
        to_char(statement_timestamp() at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI:SS') as "observedAt",
        (select count(*) from manuals) as "manualCount",
        (select count(*) from manual_revisions) as "revisionCount",
        (select count(*) from manuals manual where not exists (
          select 1 from manual_chunks chunk where chunk.manual_id = manual.id
        )) as "manualsWithoutChunks",
        (select count(*) from ready_manuals) as "developmentManuals",
        (select count(*) from ready_revisions) as "developmentRevisions",
        (select count(*) from ready_manuals where public_ready) as "publicManuals",
        (select count(*) from ready_revisions where public_ready) as "publicRevisions",
        count(*) as "chunkCount",
        count(*) filter (where has_gemini) as "geminiChunks",
        count(*) filter (where has_local) as "localChunks",
        count(distinct revision_id) filter (where has_local) as "localRevisions",
        (select coalesce(jsonb_agg(jsonb_build_object(
          'name', name, 'slugPath', slug_path, 'hasChildren', has_children,
          'manualCount', manual_count,
          'developmentManuals', development_manuals,
          'publicManuals', public_manuals
        ) order by slug_path), '[]'::jsonb) from category_coverage) as categories
      from chunk_coverage
    `, [publishedManualRights, developmentManualRights, searchableRevisionStatuses]);
    return snapshot;
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : undefined;
    const detail = typeof code === "string" && /^[0-9A-Z]{5}$/.test(code) ? ` (SQLSTATE ${code})` : "";
    throw new InventoryError(`DB 집계에 실패했습니다${detail}. 연결 설정과 마이그레이션을 확인하세요.`);
  } finally {
    await closePool();
  }
}

export function renderInventorySnapshot(snapshot: InventorySnapshot) {
  const leaves = snapshot.categories.filter((category) => !category.hasChildren);
  const missing = leaves.filter((category) => category.manualCount === "0");
  const pending = leaves.filter((category) => category.manualCount !== "0" && category.publicManuals === "0");
  const rows = [
    ["등록 설명서", snapshot.manualCount],
    ["등록 판본", snapshot.revisionCount],
    ["청크 없는 설명서", snapshot.manualsWithoutChunks],
    ["개발 환경에서 질문 가능한 설명서", snapshot.developmentManuals],
    ["개발 환경에서 질문 가능한 판본", snapshot.developmentRevisions],
    ["공개 환경에서 질문 가능한 설명서", snapshot.publicManuals],
    ["공개 환경에서 질문 가능한 판본", snapshot.publicRevisions],
    ["전체 청크", snapshot.chunkCount],
    ["Gemini 저장 벡터가 있는 청크", snapshot.geminiChunks],
    ["내용 해시가 일치하는 로컬 벡터가 있는 청크", snapshot.localChunks],
    ["내용 해시가 일치하는 로컬 벡터가 있는 판본", snapshot.localRevisions]
  ];

  const number = (value: string) => BigInt(value).toLocaleString("ko-KR") + "개";
  const categoryLabel = (value: string) => value.replaceAll("|", "\\|").replace(/\r?\n|\r/g, " ");
  const names = (categories: InventorySnapshot["categories"]) =>
    categories.map(({ name }) => categoryLabel(name)).join(" · ") || "없음";

  return [
    `조회 시각 ${snapshot.observedAt} KST`,
    "",
    "| 구분 | 수량 |",
    "| --- | ---: |",
    ...rows.map(([label, count]) => `| ${label} | ${number(count)} |`),
    "",
    "#### 공개 질문이 가능한 설명서가 없는 말단 분류",
    "",
    `하위 분류가 없는 ${leaves.length}개 분류 중 공개 질문이 가능한 분류는 ${leaves.length - missing.length - pending.length}개입니다.`,
    "",
    `- 미등록 ${missing.length}개 — ${names(missing)}`,
    `- 등록 후 공개 질문 대기 ${pending.length}개 — ${names(pending)}`,
    "",
    "#### 분류별 설명서 집계",
    "",
    "각 분류의 직접 등록 및 모든 하위 분류를 포함합니다. 여러 판본이 질문 가능한 설명서도 분류 안에서 한 번만 계산합니다. 상위와 하위 행은 합산하면 중복되므로 전체 수량은 위 표를 사용합니다. 공개 질문 가능이 0개인 분류는 수집 후보를 찾는 데 활용합니다.",
    "",
    "| 분류 | 분류 경로 | 등록 설명서 | 개발 질문 가능 | 공개 질문 가능 |",
    "| --- | --- | ---: | ---: | ---: |",
    ...snapshot.categories.map((category) => `| ${categoryLabel(category.name)} | ${categoryLabel(category.slugPath)} | ${number(category.manualCount)} | ${number(category.developmentManuals)} | ${number(category.publicManuals)} |`)
  ].join("\n");
}

export function replaceInventorySnapshot(document: string, markdown: string) {
  const [start, end, duplicate] = document.matchAll(/^<!-- manual-inventory-snapshot:(start|end) -->(\r?\n|$)/gm);
  if (!start || !end || duplicate || start[1] !== "start" || end[1] !== "end") {
    throw new InventoryError("인벤토리에 시작·끝 주석이 올바른 순서로 한 쌍 있어야 합니다.");
  }

  const newline = start[2];
  return document.slice(0, start.index + start[0].length) + newline +
    markdown.replaceAll("\n", newline) + newline + newline + document.slice(end.index);
}

async function writeInventorySnapshot(markdown: string) {
  const original = await readFile(inventoryPath, "utf8");
  const updated = replaceInventorySnapshot(original, markdown);
  const mode = (await stat(inventoryPath)).mode & 0o777;
  const tempDirectory = await mkdtemp(join(dirname(inventoryPath), ".manual-inventory-"));
  try {
    const tempFile = join(tempDirectory, "snapshot.md");
    await writeFile(tempFile, updated, { mode });
    if (await readFile(inventoryPath, "utf8") !== original) {
      throw new InventoryError("갱신 중 인벤토리 파일이 바뀌었습니다. 변경 내용을 확인하고 다시 실행하세요.");
    }
    await rename(tempFile, inventoryPath);
  } finally {
    await rm(tempDirectory, { recursive: true, force: true });
  }
}

type RecordedEdition = {
  sourceUrl: string | null;
  revisionKey: string;
  languageCode: string;
  title: string;
  categorySlugPath: string;
  rightsStatus: string;
  sourceHash: string | null;
  sourceCommit: string | null;
  sourceDocuments?: unknown;
};

type ManifestEdition = RecordedEdition & { file: string };

function sourceIdentities(documents: unknown) {
  if (documents == null) return [];
  const parsed = sourceDocumentsSchema.safeParse(documents);
  if (!parsed.success) return null;
  return parsed.data.map(({ sourceUrl, sha256 }) => JSON.stringify([sourceUrl, sha256])).sort();
}

export function auditInventory(document: string, manifests: ManifestEdition[], registered: RecordedEdition[]) {
  const references = new Set(Array.from(document.matchAll(/\]\(\.\.\/\.\.\/backend\/examples\/(manual-[\w.-]+\.json)\)/gu), (match) => match[1]));
  const files = new Set(manifests.map(({ file }) => file));
  const issues: string[] = [];
  const missingEvidence = new Set<string>();
  const identity = (entry: RecordedEdition) => JSON.stringify([entry.sourceUrl, entry.revisionKey, entry.languageCode]);
  const byIdentity = new Map(registered.map((entry) => [identity(entry), entry]));
  if (byIdentity.size !== registered.length) issues.push("DB에 출처·판본·언어가 같은 공개 판본이 있습니다.");
  for (const file of references) {
    if (!files.has(file)) issues.push(`대장 링크 대상 없음: ${file}`);
  }
  for (const manifest of manifests) {
    const { file } = manifest;
    if (!references.has(file)) issues.push(`대장 링크 누락: ${file}`);
    const key = identity(manifest);
    const row = byIdentity.get(key);
    if (!row) {
      issues.push(`공개 판본 누락 또는 중복 매니페스트: ${file}`);
      continue;
    }
    byIdentity.delete(key);
    for (const field of ["title", "categorySlugPath", "rightsStatus", "sourceHash", "sourceCommit"] as const) {
      if (manifest[field] !== row[field]) issues.push(`등록 정보 불일치: ${file} (${field})`);
    }
    const sources = sourceIdentities(manifest.sourceDocuments);
    const registeredSources = sourceIdentities(row.sourceDocuments);
    if (!sources || !registeredSources || JSON.stringify(sources) !== JSON.stringify(registeredSources)) {
      issues.push(`원문 목록 또는 해시 불일치: ${file} (${manifest.revisionKey})`);
    }
    if (!manifest.sourceHash && !manifest.sourceCommit) missingEvidence.add(file);
  }
  if (byIdentity.size) issues.push(`매니페스트가 없는 공개 판본 ${byIdentity.size}건`);
  return { files: files.size, publicRevisions: registered.length, issues, missingEvidence: [...missingEvidence] };
}

async function readManifest(file: string, snapshots?: {
  editions: number; documents: number; reviewedEditions: number; reviewedDocuments: number; issues: string[];
}): Promise<ManifestEdition[]> {
  const content = await readFile(join(examplesPath, file), "utf8");
  const entries = JSON.parse(content);
  const manuals = entries[0]?.pdfPath ? parseManualPdfInput(content) : parseManualTextInput(content);
  if (snapshots) {
    for (const manual of manuals) {
      if ("pdfPath" in manual) continue;
      try {
        if (manual.revisionMetadata.sourceDocuments !== undefined) {
          await verifyTextSnapshots(manual);
          snapshots.editions++;
          snapshots.documents += sourceDocumentsSchema.parse(manual.revisionMetadata.sourceDocuments).length;
        }
        if (manual.revisionMetadata.sourceReview !== undefined) {
          const count = await verifySourceReview(manual);
          snapshots.reviewedEditions++;
          snapshots.reviewedDocuments += count;
        }
      } catch (error) {
        const reason = error instanceof Error ? error.message : "원문 확인 실패";
        snapshots.issues.push(`${file} (${manual.revisionKey}): ${reason}`);
      }
    }
  }
  return manuals.map((manual) => {
    if (!manual.sourceUrl || !manual.revisionKey) throw new InventoryError(`출처 또는 판본 키 확인 필요: ${file}`);
    const metadata = manual.revisionMetadata;
    const sourceHash = ("pdfPath" in manual ? manual.expectedSha256 : manual.fileSha256)
      ?? metadata.sourceDocumentSha256 ?? metadata.sourceHtmlSha256;
    return {
      file, title: manual.title, categorySlugPath: manual.categorySlugPath, rightsStatus: manual.rightsStatus,
      sourceUrl: manual.sourceUrl, revisionKey: manual.revisionKey, languageCode: manual.languageCode,
      sourceHash: typeof sourceHash === "string" ? sourceHash : null,
      sourceCommit: typeof metadata.sourceCommit === "string" ? metadata.sourceCommit : null,
      sourceDocuments: metadata.sourceDocuments
    };
  });
}

async function checkInventory(verifySnapshots: boolean) {
  const document = await readFile(inventoryPath, "utf8");
  const files = (await readdir(examplesPath)).filter((name) => /^manual-.*\.json$/u.test(name) && !name.endsWith(".sample.json")).sort();
  const snapshots = verifySnapshots ? { editions: 0, documents: 0, reviewedEditions: 0, reviewedDocuments: 0, issues: [] as string[] } : undefined;
  const manifests = (await Promise.all(files.map((file) => readManifest(file, snapshots)))).flat();
  const { rows } = await query<RecordedEdition>(`
    select revision.source_url as "sourceUrl", revision.revision_key as "revisionKey",
      revision.language_code as "languageCode", manual.title, category.slug_path as "categorySlugPath",
      revision.rights_status as "rightsStatus",
      coalesce(revision.file_sha256, revision.metadata->>'sourceDocumentSha256', revision.metadata->>'sourceHtmlSha256') as "sourceHash",
      revision.metadata->>'sourceCommit' as "sourceCommit",
      revision.metadata->'sourceDocuments' as "sourceDocuments"
    from manual_revisions revision
    join manuals manual on manual.id = revision.manual_id
    join categories category on category.id = manual.category_id
    where manual.rights_status = any($1::text[]) and ${searchableRevisionFilter("$1::text[]", "$2::text[]")}
  `, [publishedManualRights, searchableRevisionStatuses]).finally(closePool);
  const report = auditInventory(document, manifests, rows);
  const { issues, ...counts } = snapshots ?? {};
  if (issues) report.issues.push(...issues.sort());
  console.log(JSON.stringify({ ...report, snapshots: snapshots && counts }, null, 2));
  if (report.issues.length) process.exitCode = 1;
}

async function main(args: string[]) {
  if (args[0] === "--audit" && (args.length === 1 || (args.length === 2 && args[1] === "--snapshots"))) {
    return checkInventory(args.length === 2);
  }
  const write = args.length === 1 && args[0] === "--write";
  if (!write && args.length) throw new InventoryError("사용법 npm run inventory:manuals [-- --write | --audit [--snapshots]]");
  const markdown = renderInventorySnapshot(await readSnapshot());
  if (write) await writeInventorySnapshot(markdown);
  console.log(markdown);
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof InventoryError ? error.message : "인벤토리 갱신에 실패했습니다. 파일 경로와 권한을 확인하세요.");
    process.exitCode = 1;
  });
}
