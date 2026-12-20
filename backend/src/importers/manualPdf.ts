import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { promisify } from "node:util";

import { z } from "zod";

import { closePool } from "../db";
import {
  MANUAL_CHUNKER_VERSION,
  PDF_PARSER_VERSION,
  normalizePageText,
  structureManualPdf
} from "./manualStructure";
import {
  chunkSchema,
  importManualTexts,
  manualTextSchema,
  type ManualTextInput
} from "./manualText";

const execFileAsync = promisify(execFile);

const pdfPageNoteSchema = chunkSchema.pick({ contentType: true }).extend({
  pageNumber: z.number().int().positive(),
  content: z.string().trim().min(1).max(2_000),
  quoteVerbatim: z.boolean().optional()
});

const manualPdfSchema = z.object({
  title: z.string().min(1).max(240),
  categorySlugPath: z.string().min(1),
  manufacturerName: z.string().min(1).max(160).optional(),
  modelName: z.string().min(1).max(160).optional(),
  languageCode: z.string().min(2).max(12).default("ko"),
  sourceUrl: z.string().url().optional(),
  pdfUrl: z.string().url().optional(),
  pdfPath: z.string().min(1),
  expectedSha256: z.string().regex(/^[0-9a-f]{64}$/).optional(),
  pageNotes: z.array(pdfPageNoteSchema).default([]),
  storagePath: z.string().min(1).optional(),
  sourceType: z
    .enum(["official", "partner", "user_upload", "sample"])
    .default("partner"),
  rightsStatus: z.enum(["allowed", "licensed", "user_provided"]),
  summary: z.string().max(2000).optional(),
  revisionKey: z.string().min(1).max(180).optional(),
  versionLabel: z.string().min(1).max(240).optional(),
  softwareVersion: z.string().min(1).max(240).optional(),
  publishedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  applicableModels: z.array(z.string().min(1).max(160)).default([]),
  revisionMetadata: z.record(z.string(), z.unknown()).default({})
}).refine(({ pageNotes, expectedSha256 }) => pageNotes.length === 0 || expectedSha256 !== undefined, {
  path: ["expectedSha256"],
  message: "PDF page notes require an expected SHA-256."
});

const manualPdfsSchema = z.array(manualPdfSchema);
export type ManualPdfInput = z.infer<typeof manualPdfSchema>;

type PageQuality = {
  pageNumber: number;
  textCharacters: number;
  damagedCharacters: number;
  damagedRatio: number;
  privateUseCharacters: number;
  possibleTable: boolean;
};

type PdfQualityReport = {
  pdfPath: string;
  status: "ready" | "needs_ocr" | "failed";
  reason?: string;
  detail?: string;
  expectedPageCount?: number;
  extractedPageCount?: number;
  textPageCount?: number;
  textCoverage?: number;
  possibleTablePageCount?: number;
  sectionCount?: number;
  warningChunkCount?: number;
  pageNoteCount?: number;
  pages?: PageQuality[];
};

function parseArgs() {
  const fileArg = process.argv.find((arg) => arg.startsWith("--file="));
  const sourceArg = process.argv.find((arg) => arg.startsWith("--source="));
  const pdftotextArg = process.argv.find((arg) =>
    arg.startsWith("--pdftotext=")
  );
  const pdfinfoArg = process.argv.find((arg) => arg.startsWith("--pdfinfo="));

  return {
    filePath: fileArg?.replace("--file=", ""),
    sourceName: sourceArg?.replace("--source=", ""),
    pdftotextPath:
      pdftotextArg?.replace("--pdftotext=", "") ?? "pdftotext",
    pdfinfoPath: pdfinfoArg?.replace("--pdfinfo=", "") ?? "pdfinfo",
    dryRun: process.argv.includes("--dry-run")
  };
}

export function parseManualPdfInput(content: string): ManualPdfInput[] {
  const trimmed = content.trim();

  if (!trimmed) {
    return [];
  }

  if (trimmed.startsWith("[")) {
    return manualPdfsSchema.parse(JSON.parse(trimmed));
  }

  return trimmed
    .split("\n")
    .filter(Boolean)
    .map((line) => manualPdfSchema.parse(JSON.parse(line)));
}

function parsePdfInfo(output: string) {
  const info = new Map<string, string>();

  for (const line of output.split("\n")) {
    const separator = line.indexOf(":");
    if (separator === -1) {
      continue;
    }

    info.set(line.slice(0, separator).trim(), line.slice(separator + 1).trim());
  }

  return info;
}

function toIsoDate(value: string | undefined) {
  if (!value) {
    return undefined;
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

async function inspectPdf(pdfPath: string, pdfinfoPath: string) {
  const absolutePdfPath = resolve(pdfPath);
  const [file, fileStats, pdfInfoResult] = await Promise.all([
    readFile(absolutePdfPath),
    stat(absolutePdfPath),
    execFileAsync(pdfinfoPath, [absolutePdfPath], {
      maxBuffer: 2 * 1024 * 1024
    })
  ]);
  const pdfInfo = parsePdfInfo(pdfInfoResult.stdout);
  const pageCount = Number(pdfInfo.get("Pages"));

  if (!Number.isInteger(pageCount) || pageCount < 1) {
    throw new Error(`Unable to determine PDF page count: ${absolutePdfPath}`);
  }

  return {
    absolutePdfPath,
    fileSha256: createHash("sha256").update(file).digest("hex"),
    fileSizeBytes: fileStats.size,
    pageCount,
    diagnostic: pdfInfoResult.stderr.trim(),
    pdfCreatedAt: toIsoDate(pdfInfo.get("CreationDate")),
    pdfModifiedAt: toIsoDate(pdfInfo.get("ModDate")),
    metadata: {
      pdfTitle: pdfInfo.get("Title") || undefined,
      pdfAuthor: pdfInfo.get("Author") || undefined,
      pdfCreator: pdfInfo.get("Creator") || undefined,
      pdfProducer: pdfInfo.get("Producer") || undefined,
      pdfVersion: pdfInfo.get("PDF version") || undefined,
      tagged: pdfInfo.get("Tagged") || undefined
    }
  };
}

async function extractRawPages(
  absolutePdfPath: string,
  pdftotextPath: string
) {
  const { stdout, stderr } = await execFileAsync(
    pdftotextPath,
    ["-layout", absolutePdfPath, "-"],
    {
      maxBuffer: 50 * 1024 * 1024
    }
  );
  const rawPages = stdout.split("\f");
  if (rawPages.at(-1) === "") rawPages.pop();

  return { rawPages, diagnostic: stderr.trim() };
}

function assessPage(rawText: string, text: string, pageNumber: number): PageQuality {
  const textCharacters = text.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
  const damagedCharacters = text.match(/[\u0000-\u0008\u000B\u000E-\u001F\u007F-\u009F\uFFFD]/gu)?.length ?? 0;
  const visibleCharacters = text.match(/\S/gu)?.length ?? 0;
  return {
    pageNumber,
    textCharacters,
    damagedCharacters,
    damagedRatio: visibleCharacters > 0 ? damagedCharacters / visibleCharacters : 0,
    privateUseCharacters: text.match(/\p{Co}/gu)?.length ?? 0,
    possibleTable: /\S[ \t]{3,}\S/u.test(rawText)
  };
}

async function toManualTextInput(
  input: ManualPdfInput,
  pdftotextPath: string,
  pdfinfoPath: string,
  verifiedSnapshotPath?: string
): Promise<{ report: PdfQualityReport; manual?: ManualTextInput }> {
  const sourcePath = resolve(input.pdfPath);
  const inspection = await inspectPdf(verifiedSnapshotPath ?? input.pdfPath, pdfinfoPath);
  if (input.expectedSha256 && input.expectedSha256 !== inspection.fileSha256) {
    return { report: { pdfPath: sourcePath, status: "failed", reason: "source_hash_mismatch" } };
  }
  const outOfRange = input.pageNotes.find((note) => note.pageNumber > inspection.pageCount);
  if (outOfRange) {
    return { report: {
      pdfPath: sourcePath,
      status: "failed",
      reason: "page_note_out_of_range",
      detail: `Page ${outOfRange.pageNumber} is outside this ${inspection.pageCount}-page PDF.`,
      expectedPageCount: inspection.pageCount
    } };
  }
  const { rawPages, diagnostic } = await extractRawPages(inspection.absolutePdfPath, pdftotextPath);
  const textLayers = rawPages.map((text, index) => normalizePageText(text, index + 1));
  const pages = rawPages.map((raw, index) => assessPage(raw, textLayers[index], index + 1));
  const nonEmptyLayers = textLayers.filter((_, index) => pages[index].textCharacters > 0);
  const textPageCount = nonEmptyLayers.length;
  const textCoverage = Math.min(textPageCount, inspection.pageCount) / inspection.pageCount;
  const possibleTablePageCount = pages.filter((page) => page.possibleTable).length;
  let diagnostics = [inspection.diagnostic, diagnostic].filter(Boolean).join("\n");
  if (verifiedSnapshotPath) {
    diagnostics = diagnostics.replaceAll(verifiedSnapshotPath, sourcePath)
      .replaceAll(dirname(verifiedSnapshotPath), dirname(sourcePath));
  }
  const report: PdfQualityReport = {
    pdfPath: sourcePath,
    status: "ready",
    detail: diagnostics.slice(0, 500) || undefined,
    expectedPageCount: inspection.pageCount,
    extractedPageCount: rawPages.length,
    textPageCount,
    textCoverage,
    possibleTablePageCount,
    pages
  };
  if (/\bSyntax Error:/i.test(diagnostics)) {
    return { report: { ...report, status: "failed", reason: "extraction_failed" } };
  }
  if (rawPages.length !== inspection.pageCount) {
    return { report: { ...report, status: "failed", reason: "page_count_mismatch" } };
  }
  if (pages.some((page) => page.damagedCharacters >= 3 && page.damagedRatio >= 0.05)) {
    return { report: { ...report, status: "failed", reason: "damaged_text" } };
  }
  // Selectable headers can remain on a scan that has no searchable body.
  const repeatedShortLayer = textPageCount > 1 && nonEmptyLayers[0].length <= 80 &&
    !nonEmptyLayers[0].includes("\n") && nonEmptyLayers.every((text) => text === nonEmptyLayers[0]);
  if (textPageCount === 0 || repeatedShortLayer) {
    return { report: { ...report, status: "needs_ocr", reason: "insufficient_text" } };
  }

  const structured = structureManualPdf({
    rawPages,
    documentTitle: input.title,
    softwareVersion: input.softwareVersion
  });
  const sectionCount = structured.sections.length;
  const noteChunks = input.pageNotes.map(({ pageNumber, content, contentType, quoteVerbatim }) => ({
    pageStart: pageNumber,
    pageEnd: pageNumber,
    content,
    contentType,
    metadata: { pdfPageNote: true, ...(quoteVerbatim === true && { quoteVerbatim: true }) }
  }));
  const chunks = [...structured.chunks, ...noteChunks];
  const warningChunkCount = chunks.filter((chunk) => chunk.contentType === "warning").length;
  const pageNoteCount = noteChunks.length || undefined;
  const structuredReport = { ...report, sectionCount, warningChunkCount, pageNoteCount };
  if (structured.chunks.length === 0) {
    return { report: { ...structuredReport, status: "failed", reason: "no_searchable_chunks" } };
  }

  const manual = manualTextSchema.parse({
    title: input.title,
    categorySlugPath: input.categorySlugPath,
    manufacturerName: input.manufacturerName,
    modelName: input.modelName,
    languageCode: input.languageCode,
    sourceUrl: input.sourceUrl,
    pdfUrl: input.pdfUrl,
    storagePath: input.storagePath ?? sourcePath,
    sourceType: input.sourceType,
    rightsStatus: input.rightsStatus,
    summary: input.summary,
    revisionKey: input.revisionKey,
    versionLabel: input.versionLabel,
    softwareVersion: input.softwareVersion,
    publishedAt: input.publishedAt,
    applicableModels: input.applicableModels,
    fileSha256: inspection.fileSha256,
    fileSizeBytes: inspection.fileSizeBytes,
    pageCount: inspection.pageCount,
    pdfCreatedAt: inspection.pdfCreatedAt,
    pdfModifiedAt: inspection.pdfModifiedAt,
    parserVersion: PDF_PARSER_VERSION,
    chunkerVersion: MANUAL_CHUNKER_VERSION,
    revisionMetadata: {
      ...input.revisionMetadata,
      ...inspection.metadata,
      firstContentPage: structured.firstContentPage,
      pdfQuality: { textPageCount, textCoverage, possibleTablePageCount, sectionCount, warningChunkCount, pageNoteCount }
    },
    pages: structured.pages.map((page, index) => ({
      ...page,
      layoutMetadata: {
        ...page.layoutMetadata,
        needsVisualReview: page.layoutMetadata.needsVisualReview === true ||
          pages[index].textCharacters === 0 || pages[index].privateUseCharacters > 0,
        pdfQuality: pages[index]
      }
    })),
    sections: structured.sections,
    chunks
  });
  return { report: structuredReport, manual };
}

export async function prepareApprovedPdfManual(
  input: ManualPdfInput,
  pdftotextPath = "pdftotext",
  pdfinfoPath = "pdfinfo"
): Promise<{ report: PdfQualityReport; manual?: ManualTextInput }> {
  const pdfPath = resolve(input.pdfPath);
  if (!input.expectedSha256) {
    return { report: { pdfPath, status: "failed", reason: "source_hash_required" } };
  }

  const bytes = await readFile(pdfPath);
  if (createHash("sha256").update(bytes).digest("hex") !== input.expectedSha256) {
    return { report: { pdfPath, status: "failed", reason: "source_hash_mismatch" } };
  }

  // Both Poppler commands must inspect the bytes whose hash was approved.
  const directory = await mkdtemp(join(tmpdir(), "seraph-approved-pdf-"));
  const snapshot = join(directory, "source.pdf");
  try {
    await writeFile(snapshot, bytes, { mode: 0o600, flag: "wx" });
    return await toManualTextInput(input, pdftotextPath, pdfinfoPath, snapshot);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      report: {
        pdfPath,
        status: "failed",
        reason: "extraction_failed",
        detail: message.replaceAll(snapshot, pdfPath).replaceAll(directory, pdfPath).slice(0, 500)
      }
    };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function main() {
  const { filePath, sourceName, pdftotextPath, pdfinfoPath, dryRun } =
    parseArgs();

  if (!filePath) {
    throw new Error("Missing --file=/path/to/manual-pdf.json or .jsonl");
  }

  const content = await readFile(filePath, "utf8");
  const pdfInputs = parseManualPdfInput(content);
  const manuals: ManualTextInput[] = [];
  const qualityReports: PdfQualityReport[] = [];

  for (const pdfInput of pdfInputs) {
    try {
      const { report, manual } = await toManualTextInput(pdfInput, pdftotextPath, pdfinfoPath);
      qualityReports.push(report);
      if (manual) manuals.push(manual);
    } catch (error) {
      qualityReports.push({
        pdfPath: resolve(pdfInput.pdfPath),
        status: "failed",
        reason: "extraction_failed",
        detail: (error instanceof Error ? error.message : String(error)).slice(0, 500)
      });
    }
  }

  const ocrRequired = qualityReports.filter((report) => report.status === "needs_ocr").map((report) => report.pdfPath);
  if (manuals.length !== pdfInputs.length) {
    console.log(JSON.stringify({ qualityReports, ocrRequired }, null, 2));
    process.exitCode = 1;
    return;
  }

  const result = await importManualTexts(
    manuals,
    sourceName,
    dryRun,
    "manual-pdf"
  );

  console.log(
    JSON.stringify(
      {
        ...result,
        extractedPdfCount: pdfInputs.length,
        parserVersion: PDF_PARSER_VERSION,
        chunkerVersion: MANUAL_CHUNKER_VERSION,
        qualityReports,
        ocrRequired
      },
      null,
      2
    )
  );
}

if (require.main === module) {
  main()
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await closePool();
    });
}
