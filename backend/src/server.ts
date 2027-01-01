import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

import cors from "cors";
import express, {
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response
} from "express";
import { z } from "zod";

import { catalogComparison, catalogDocumentVersions, catalogHardwareVersions, catalogLookupKeys, catalogSoftwareVersions, documentVersionTopic, hasCompatibilityReferenceEvidence, hasGroundedModelIdentifiers, hasUnregisteredNumberedFamilyRequest, hasUnregisteredProcedureTarget, inferCatalogRagScope, mayRequestNumberedWattModel, scopedCompatibilityReference, softwareReleaseTopic, stripIdentifierParticle, stripSearchTermParticle, type CatalogModelCandidate, type CatalogRagScope } from "./catalogRagScope";
import { compactCatalogComparisonFallback, planCatalogAspectEvidence, planChatEvidence, planSharedModelEvidence, preferSpecificationModelEvidence, selectCatalogComparisonEvidence } from "./chatScope";
import { getSpecificationIntent, hasGroundedSpecificationAnswer, matchesSpecificationEvidence } from "./specificationSearch";
import { checkDatabaseReadiness, closePool, query } from "./db";
import {
  createEmbeddings,
  isEmbeddingConfigured,
  toVectorLiteral
} from "./embeddings";
import { env } from "./env";
import { generateGroundedAnswer, isGenerationConfigured } from "./gemini";
import { coversSupportEvidence, explicitEvidenceRequest, explicitSupportEvidenceRequest, matchesSupportEvidence, hasGroundedDisplayMeasurements, hasGroundedElectricalUnit, hasGroundedElectricalValues, matchesExplicitEvidenceRequest } from "./groundedAnswer";
import { connectionTargets, filterConnectionEvidence, hasGroundedConnectorLabel } from "./connectionEvidence";
import { hasGroundedIndicatorConditions } from "./indicatorConditions";
import { findEvidencePage, maxEvidencePageSpan, maxEvidencePageTextLength } from "./pdfCitationPage";
import { createLocalEmbeddings, getLocalEmbeddingProfile } from "./localEmbeddings";
import { generateLocalAnswer } from "./localGeneration";
import { PDF_PARSER_VERSION } from "./manualParserVersion";
import { developmentManualRights, pendingManualStatuses, pendingRevisionStatuses, publishedManualRights, searchableRevisionFilter, searchableRevisionStatuses } from "./manualReadiness";
import { readManualRequestReceipt, updateManualRequestDetails } from "./manualRequestTriageQueries";
import { modelKey, modelKeySql, normalizeModelPunctuation } from "./modelIdentity";
import { createRequestLimit } from "./requestLimit";
import { contentsListPattern, contentsNavigationQuestion } from "./ragContents";
import { reportsBatterySwelling, transferredBatteryModel } from "./batterySafety";
import { expandScopedRagTerms, normalizeScopedRagTerm, preferFocusedClauseEvidence } from "./ragTopic";

type CategoryRow = {
  id: string;
  parent_id: string | null;
  depth: number;
  slug: string;
  slug_path: string;
  name: string;
  description: string | null;
  sort_order: number;
  manual_count: number;
  ai_ready_count: number;
  selection_only_count: number;
};

type CategoryNode = {
  id: string;
  parentId: string | null;
  depth: number;
  slug: string;
  slugPath: string;
  name: string;
  description: string | null;
  sortOrder: number;
  manualCount: number;
  aiReadyCount: number;
  selectionOnlyCount: number;
  children: CategoryNode[];
};

type SourceCategoryRow = {
  id: string;
  parent_id: string | null;
  source_site_id: string;
  source_url: string;
  source_slug_path: string;
  name: string;
  depth: number;
  category_kind: string;
  discovered_at: string;
  mappings: unknown[];
};

type SourceCategoryNode = {
  id: string;
  parentId: string | null;
  sourceSiteId: string;
  sourceUrl: string;
  sourceSlugPath: string;
  name: string;
  depth: number;
  categoryKind: string;
  discoveredAt: string;
  mappings: unknown[];
  children: SourceCategoryNode[];
};

type RagEvidence = {
  chunkId: string;
  manualId: string;
  revisionId: string;
  title: string;
  versionLabel: string | null;
  softwareVersion: string | null;
  modelName: string | null;
  manufacturerName: string | null;
  categoryName: string;
  categorySlugPath: string;
  sourceUrl: string | null;
  pdfUrl: string | null;
  pdfPageUrl: string | null;
  attribution: ManualAttribution | null;
  localOnly: boolean;
  pageStart: number | null;
  pageEnd: number | null;
  sectionTitle: string | null;
  sectionUrl: string | null;
  content: string;
  contentType: string;
  quoteVerbatim: boolean;
  score: number | string;
};

const importPolicySchema = z.enum([
  "metadata_only",
  "licensed_full_text",
  "official_full_text",
  "blocked"
]);
const rightsStatusSchema = z.enum([
  "needs_permission",
  "allowed",
  "licensed",
  "blocked"
]);
const searchableManualRights = env.nodeEnv === "development"
  ? developmentManualRights
  : publishedManualRights;
const maxModelAliasLength = 160;
const modelAliasSchema = z.string().trim().min(1).max(maxModelAliasLength).optional();

const manualAttributionSchema = z.object({
  creator: z.string().trim().min(1).max(160),
  licenseName: z.string().trim().min(1).max(120),
  licenseUrl: z.url({ protocol: /^https$/ }).refine((value) => {
    const url = new URL(value);
    return !url.username && !url.password;
  }),
  notice: z.string().trim().min(1).max(500).optional()
});
type ManualAttribution = z.infer<typeof manualAttributionSchema>;

function readManualAttribution(value: unknown) {
  return manualAttributionSchema.safeParse(value).data ?? null;
}

const app = express();
const ragSearchPath = "/api/rag/search";
const chatAskPath = "/api/chat/ask";
const chatSessionPath = "/api/chat/sessions/:id";
const chatAnswerReportPath = "/api/chat/answer-reports";
const contactRequestPath = "/api/contact-requests";
const contactRequestReceiptPath = `${contactRequestPath}/:id`;
const manualRequestPath = "/api/manual-requests";
const manualRequestStatusPath = `${manualRequestPath}/:id`;

app.set("trust proxy", env.trustProxy);
app.use(
  cors({
    origin: env.corsOrigins.length > 0 ? env.corsOrigins : true,
    exposedHeaders: ["Retry-After"]
  })
);
app.post([ragSearchPath, chatAskPath], createRequestLimit(env.apiAiRequestsPerMinute));
const submissionLimit = createRequestLimit(env.apiSubmissionsPerMinute);
app.delete([chatSessionPath, contactRequestReceiptPath], submissionLimit);
app.post([contactRequestPath, manualRequestPath, chatAnswerReportPath], submissionLimit);
const manualRequestReceiptLimit = createRequestLimit(env.apiSubmissionsPerMinute);
app.get(manualRequestStatusPath, manualRequestReceiptLimit);
app.patch(manualRequestStatusPath, manualRequestReceiptLimit);
app.delete(manualRequestStatusPath, manualRequestReceiptLimit);
app.use(express.json({ limit: "1mb" }));

function isLocalDevelopmentRequest(request: Request) {
  const address = request.socket.remoteAddress;
  return env.nodeEnv === "development" &&
    (address === "127.0.0.1" || address === "::1" || address === "::ffff:127.0.0.1") &&
    request.headers.forwarded === undefined && request.headers["x-forwarded-for"] === undefined &&
    request.headers["x-real-ip"] === undefined;
}

const requireLocalDevelopment: RequestHandler = (request, response, next) => {
  if (isLocalDevelopmentRequest(request)) return next();
  response.status(404).json({ error: "Not found" });
};

const asyncHandler =
  (handler: RequestHandler): RequestHandler =>
  (request, response, next) => {
    Promise.resolve(handler(request, response, next)).catch(next);
  };

function buildCategoryTree(rows: CategoryRow[]) {
  const nodes = new Map<string, CategoryNode>();
  const roots: CategoryNode[] = [];

  for (const row of rows) {
    nodes.set(row.id, {
      id: row.id,
      parentId: row.parent_id,
      depth: row.depth,
      slug: row.slug,
      slugPath: row.slug_path,
      name: row.name,
      description: row.description,
      sortOrder: row.sort_order,
      manualCount: row.manual_count,
      aiReadyCount: row.ai_ready_count,
      selectionOnlyCount: row.selection_only_count,
      children: []
    });
  }

  for (const node of nodes.values()) {
    if (!node.parentId) {
      roots.push(node);
      continue;
    }

    nodes.get(node.parentId)?.children.push(node);
  }

  return roots;
}

function buildSourceCategoryTree(rows: SourceCategoryRow[]) {
  const nodes = new Map<string, SourceCategoryNode>();
  const roots: SourceCategoryNode[] = [];

  for (const row of rows) {
    nodes.set(row.id, {
      id: row.id,
      parentId: row.parent_id,
      sourceSiteId: row.source_site_id,
      sourceUrl: row.source_url,
      sourceSlugPath: row.source_slug_path,
      name: row.name,
      depth: row.depth,
      categoryKind: row.category_kind,
      discoveredAt: row.discovered_at,
      mappings: row.mappings,
      children: []
    });
  }

  for (const node of nodes.values()) {
    if (!node.parentId) {
      roots.push(node);
      continue;
    }

    nodes.get(node.parentId)?.children.push(node);
  }

  return roots;
}

function toPositiveInteger(value: unknown, fallback: number, max: number) {
  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed < 1) {
    return fallback;
  }

  return Math.min(parsed, max);
}

function defaultImportPolicyForRights(rightsStatus: z.infer<typeof rightsStatusSchema>) {
  if (rightsStatus === "allowed") {
    return "official_full_text";
  }

  if (rightsStatus === "licensed") {
    return "licensed_full_text";
  }

  if (rightsStatus === "blocked") {
    return "blocked";
  }

  return "metadata_only";
}

const searchStopWords = new Set([
  "이거", "그거", "저거", "어떻게", "어디", "뭐야", "무엇", "설명서", "사용", "방법", "알려줘", "해주세요", "해줘",
  "하는", "하고", "있어", "있나요", "되나요", "무엇인가요", "보여줘", "보여", "주세요", "현재", "지금", "오늘",
  "a", "an", "are", "as", "at", "be", "been", "being", "by", "can", "could", "did", "do", "does", "for", "from",
  "had", "has", "have", "help", "how", "i", "if", "in", "into", "is", "it", "its", "know", "me", "my", "of", "or",
  "our", "please", "should", "tell", "than", "that", "the", "their", "them", "these", "they", "this", "those", "to", "us",
  "want", "was", "we", "were", "what", "when", "where", "which", "who", "why", "will", "with", "would", "you", "your"
]);

const releaseQuestionWords = new Set([
  "version", "edition", "release", "correct", "right", "버전", "판본", "맞아", "맞나요", "맞습니까", "인가", "인가요", "입니까", "인지",
  "은", "는", "이", "가", "에서", "에서는", "의", "에", "을", "를", "로"
]);

function extractSearchTerms(question: string, normalizeTerm = stripIdentifierParticle) {
  const terms = question.match(/(?<![a-zA-Z0-9_.,])\d+(?:[.,]\d+)?(?:\s*(?:[kKmM]?[vV]|[mM][aA]|A|[mcMC][mM](?:\s*\/\s*[sS])?|[mM]?[lL]|[kK][gG])|a)(?![a-zA-Z0-9])|(?<![a-zA-Z0-9+])\+{3}(?![a-zA-Z0-9+])|[\p{L}\p{N}]+/gu) ?? [];
  return [...new Set(terms
    .map((term) => term.toLowerCase().replace(/\s+/g, ""))
    .map(normalizeTerm)
    .filter((term) => term && !searchStopWords.has(term)))].slice(0, 12);
}

function explicitComparisonAspects(topic: string) {
  const parts = topic.split(/(?<=(?:[\p{L}\p{N}]{2}|[핀값색수폭점빛층칸축면열선키]))[와과](?=\s)|\b(?:and|as well as)\b|(?<![\p{L}\p{N}])(?:및|그리고)(?![\p{L}\p{N}])|,(?=\s)/iu);
  if (parts.length < 2) return undefined;
  const aspects = parts.map((part) => part.replace(/비교(?:해)?|차이[은는이가을를]?|각각|\b(?:compare|comparison|difference|differences|vs|versus|each)\b/giu, " ").trim())
    .map((topic) => ({ topic, terms: extractSearchTerms(topic, stripSearchTermParticle) }))
    .filter(({ terms }) => terms.length > 0);
  return aspects.length > 1 ? aspects : undefined;
}

type RagSearchOptions = {
  manualId?: string;
  revisionId?: string;
  revisionIds?: string[];
  modelAlias?: string;
  resolveModelContext?: boolean;
  allowExternalAi?: boolean;
  categoryId?: string;
  categorySlugPath?: string;
};

async function findCatalogRagScope(question: string, previousQuestions: readonly string[], categoryId?: string): Promise<CatalogRagScope | undefined> {
  const questions = [question, ...previousQuestions];
  const keys = catalogLookupKeys(question, previousQuestions);
  if (!keys.length) return undefined;

  const matchingModels = query<CatalogModelCandidate>(`
    with matching_models as (
      select id as manual_id, ${modelKeySql("model_name")} as alias
      from manuals
      where ${modelKeySql("model_name")} = any($1::text[])
    ), matched_revisions as (
      select matching_models.manual_id, r.id as revision_id, matching_models.alias, a.software_version
      from matching_models
      left join manual_revisions r on r.manual_id = matching_models.manual_id
      left join manual_applicability a on a.revision_id = r.id
      union all
      select r.manual_id, r.id, ${modelKeySql("a.model_name")}, a.software_version
      from manual_applicability a
      join manual_revisions r on r.id = a.revision_id
      where ${modelKeySql("a.model_name")} = any($1::text[])
    )
    select distinct matched_revisions.alias, category.name as "categoryName",
      concat_ws(':', m.manufacturer_id, ${modelKeySql("coalesce(m.model_name, m.title)")}) as product,
      case when m.rights_status = any($2::text[]) and r.rights_status = any($2::text[])
        and r.ingestion_status in ('parsed', 'ready') then r.id end as "revisionId",
      array[r.software_version, r.version_label, matched_revisions.software_version] as versions
    from matched_revisions
    join manuals m on m.id = matched_revisions.manual_id
    join categories category on category.id = m.category_id
    left join manual_revisions r on r.id = matched_revisions.revision_id
    ${categoryId ? `where ${categoryManualFilter("$3", "m")}` : ""}
  `, [keys, searchableManualRights, ...(categoryId ? [categoryId] : [])]);
  const catalogLabels = previousQuestions.length ? query<{ name: string; manufacturerId: string | null }>(`
    select name, manufacturer_id as "manufacturerId" from (
      select name, id as manufacturer_id from manufacturers
      union select slug as name, id from manufacturers
      union select name, null from categories where depth > 1
    ) labels where strpos($1, lower(name)) > 0
  `, [questions.join("\n").normalize("NFKC").toLowerCase()]) : undefined;
  const [models, labels] = await Promise.all([matchingModels, catalogLabels]);
  const scope = inferCatalogRagScope(question, models.rows, previousQuestions, labels?.rows.map((row) => row.name));
  if (scope || !labels || catalogComparison(question)) return scope;
  const text = modelKey(question);
  const manufacturer = labels.rows.find(({ name, manufacturerId }) => {
    const brand = modelKey(name);
    return manufacturerId && brand.length > 1 && text.startsWith(`${brand} `);
  });
  if (!manufacturer) return undefined;
  // A new manufacturer breaks inheritance. Search only that manufacturer's manuals.
  const revisions = await query<{ id: string }>(`
    select r.id from manual_revisions r join manuals m on m.id = r.manual_id
    where m.manufacturer_id = $1
  `, [manufacturer.manufacturerId]);
  return { revisionIds: revisions.rows.map(({ id }) => id), topic: question };
}

const liveCommerceQuestion = /(?:현재|오늘|지금|실시간).*(?:판매\s*가|할인|사은품)|구매[가-힣]*\s+(?:[가-힣]+\s+){0,4}혜택|최저가/u;
const maxSemanticDistance = 0.287;
const maxSemanticDistanceWithKeywordMatch = 0.315;
const maxLocalSemanticDistance = 0.48;
const maxLocalSemanticDistanceWithKeywordMatch = 0.52;

// Quantities can have compact or spaced units, including a Korean suffix.
function searchTermMatch(column: string) {
  return String.raw`(case when term = '+++' then ${column} ~ '(^|[^+])[+]{3}([^+]|$)'
    when term ~ '^[0-9]+(?:[.,][0-9]+)?(?:kv|mv|v|ma|a|ml|l|kg|(?:mm|cm)(?:/s)?)$'
    then ${column} ~* ('(^|[^a-z0-9_.,])' || replace(replace(regexp_replace(term, '^([0-9]+(?:[.,][0-9]+)?)([a-z]+(?:/s)?)$', '\1[[:space:]]*\2'), '.', '[.]'), '/', '[[:space:]]*/[[:space:]]*') ||
      case when term ~ '(mm|cm)$' then '(?![[:space:]]*/)' else '' end || '([^a-z0-9_]|$)')
    else ${column} ilike '%' || term || '%' end)`;
}

const contentTermMatch = searchTermMatch("manual_chunks.content");
function latinWordMatch(column: string) {
  return `(case when term ~ '^[a-z]+$' then ${column} ~* ('(^|[^a-z0-9_])' || term || '([^a-z0-9_]|$)') else false end)`;
}

const exactLatinTerm = `(manual_chunks.search_vector @@ plainto_tsquery('simple', term) or ${latinWordMatch("manual_chunks.content")})`;

function questionAcronyms(question: string) {
  return [...new Set((question.match(/(?<![a-zA-Z0-9_])[A-Z]{2,5}(?![a-zA-Z0-9_])/gu) ?? []).map((term) => term.toLowerCase()))];
}

function contentTermScore(acronymParam: string, pinned: string) {
  return `coalesce((
    select sum(case
      when (${pinned}) and ${searchTermMatch(catalogTermText)} then 0
      when term = '+++' and ${contentTermMatch} then 30
      when term = any(${acronymParam}) then case when ${exactLatinTerm} then 30 else 0 end
      when ${contentTermMatch} and term ~ '[0-9]' and term ~ '[[:alpha:]]' and length(term) <= 8 then 30
      when ${contentTermMatch} and term ~ '^[0-9]+$' then 4
      when term ~ '^[a-z]{2,4}$' and term not in ('and', 'on', 'off', 'not', 'no') and ${exactLatinTerm} then 16
      when ${contentTermMatch} and length(term) >= 3 then 12
      when ${contentTermMatch} then 3
      when term ~ '^[가-힣]{2,}[은는이가을를와과]$' and manual_chunks.content ilike '%' || left(term, -1) || '%'
        then case when length(term) > 3 then 6 else 3 end
      else 0 end)
    from unnest($3::text[]) as term
  ), 0)`;
}

const catalogTermText = "concat_ws(' ', manuals.title, manuals.model_name, manufacturers.name, categories.name)";
const sectionTermMatch = searchTermMatch("coalesce(manual_sections.title, '')");

function sectionTopicScore(acronymParam: string) {
  return `coalesce((
    select sum(case when term = any(${acronymParam}) then 12 when length(term) >= 2 then 8 else 0 end)
    from unnest($3::text[]) as term
    where ${sectionTermMatch} and not ${searchTermMatch(catalogTermText)}
  ), 0)`;
}

function topicTermsQuery(acronymParam: string) {
  return `
  select
    count(*) as term_count,
    coalesce(bool_or(case
      when term = any(${acronymParam}) then ${exactLatinTerm}
      when term ~ '^[a-z]{2}$' then manual_chunks.search_vector @@ plainto_tsquery('simple', term)
      else ${contentTermMatch}
    end), false) as body_match
  from unnest($3::text[]) as term
  where (term = '+++' or (term ~ '[[:alpha:]]' and length(term) >= 2))
    and not (case when term = any(${acronymParam}) then ${latinWordMatch(catalogTermText)} else ${searchTermMatch(catalogTermText)} end)
`;
}

function literalSearchPattern(question: string) {
  return `%${question.replace(/[\\%_]/g, "\\$&")}%`;
}

function excludeContentsList(question: string) {
  return contentsNavigationQuestion(question) ? "" : `and manual_chunks.content !~* '${contentsListPattern}'`;
}

type RagEvidenceRow = Omit<RagEvidence, "attribution" | "pdfPageUrl"> & {
  attribution: unknown;
  parserVersion: string | null;
  manualRightsStatus: string;
  revisionRightsStatus: string;
};

const selectionOnly = "revision.metadata -> 'requiresExplicitSelection' is not distinct from 'true'::jsonb";

function explicitSelectionFilter({ manualId, revisionId, modelAlias }: RagSearchOptions) {
  // A category alone cannot establish that a historical procedure applies to the user's device.
  if (manualId || revisionId || modelAlias) return "";
  return "and manual_revisions.metadata -> 'requiresExplicitSelection' is distinct from 'true'::jsonb";
}

async function retrieveLexicalRagEvidence(
  question: string,
  terms: string[],
  limit = 5,
  options: RagSearchOptions = {},
  sectionTitle?: string
) {
  const result = await query<RagEvidenceRow>(
    `
      with ranked_chunks as (
        select
          manual_chunks.id as "chunkId",
          manuals.id as "manualId",
          manual_revisions.id as "revisionId",
          manuals.title,
          manual_revisions.version_label as "versionLabel",
          manual_revisions.software_version as "softwareVersion",
          manuals.model_name as "modelName",
          manufacturers.name as "manufacturerName",
          categories.name as "categoryName",
          categories.slug_path as "categorySlugPath",
          manual_revisions.source_url as "sourceUrl",
          manual_revisions.pdf_url as "pdfUrl",
          manual_revisions.parser_version as "parserVersion",
          manuals.rights_status as "manualRightsStatus",
          manual_revisions.rights_status as "revisionRightsStatus",
          manual_revisions.metadata -> 'attribution' as attribution,
          (manual_revisions.metadata -> 'allowExternalProcessing' is not distinct from 'false'::jsonb) as "localOnly",
          manual_chunks.page_start as "pageStart",
          manual_chunks.page_end as "pageEnd",
          manual_sections.title as "sectionTitle",
          manual_sections.metadata ->> 'sourceUrl' as "sectionUrl",
          manual_chunks.content,
          manual_chunks.content_type as "contentType",
          (manual_chunks.metadata -> 'quoteVerbatim' is not distinct from 'true'::jsonb) as "quoteVerbatim",
          (
            case
              when manual_chunks.search_vector @@ plainto_tsquery('simple', $1) then 16
              else 0
            end +
            case when manual_chunks.content ilike $2 then 12 else 0 end +
            ${contentTermScore("$9::text[]", "$4::uuid is not null or $5::uuid is not null")} + ${sectionTopicScore("$9::text[]")}
          )::int as content_score,
          (
            case when manuals.title ilike $2 then 10 else 0 end +
            case when coalesce(manuals.model_name, '') ilike $2 then 10 else 0 end +
            case when coalesce(manufacturers.name, '') ilike $2 then 8 else 0 end +
            coalesce((
              select sum(
                case when manuals.title ilike '%' || term || '%' then 3 else 0 end +
                case when coalesce(manuals.model_name, '') ilike '%' || term || '%' then 3 else 0 end +
                case when coalesce(manufacturers.name, '') ilike '%' || term || '%' then 2 else 0 end +
                case when categories.name ilike '%' || term || '%' then 2 else 0 end
              )
              from unnest($3::text[]) as term
            ), 0)
          )::int as metadata_score
        from manual_chunks
        join manual_revisions on manual_revisions.id = manual_chunks.revision_id
          and manual_revisions.manual_id = manual_chunks.manual_id
        left join manual_sections on manual_sections.id = manual_chunks.section_id
          and manual_sections.revision_id = manual_chunks.revision_id
        join manuals on manuals.id = manual_chunks.manual_id
        join categories on categories.id = manuals.category_id
        left join manufacturers on manufacturers.id = manuals.manufacturer_id
        cross join lateral (${topicTermsQuery("$9::text[]")}) as topic
        where manual_revisions.ingestion_status in ('parsed', 'ready')
          and ($4::uuid is null or manuals.id = $4)
          and ($5::uuid is null or manual_revisions.id = $5)
          and ($8::uuid[] is null or manual_revisions.id = any($8))
          ${explicitSelectionFilter(options)}
          ${options.categoryId ? `and ${categoryManualFilter(sectionTitle ? "$11" : "$10")}` : ""}
          ${options.categorySlugPath ? "and categories.slug_path = $10" : ""}
          and manuals.rights_status = any($7::text[])
          and manual_revisions.rights_status = any($7::text[])
          and ${sectionTitle ? `btrim(manual_sections.title) = $10 and manual_chunks.metadata -> 'quoteVerbatim' = 'true'::jsonb` : "topic.body_match"}
          ${excludeContentsList(question)}
      )
      select
        "chunkId",
        "manualId",
        "revisionId",
        title,
        "versionLabel",
        "softwareVersion",
        "modelName",
        "manufacturerName",
        "categoryName",
        "categorySlugPath",
        "sourceUrl",
        "pdfUrl",
        "parserVersion",
        "manualRightsStatus",
        "revisionRightsStatus",
        attribution,
        "localOnly",
        "pageStart",
        "pageEnd",
        "sectionTitle",
        "sectionUrl",
        content,
        "contentType",
        "quoteVerbatim",
        (content_score + metadata_score) as score
      from ranked_chunks
      where content_score + metadata_score > 0
      order by content_score + metadata_score desc, content_score desc, title asc, "pageStart" asc nulls last
      limit $6
    `,
    [
      terms.join(" "),
      literalSearchPattern(question),
      terms,
      options.manualId ?? null,
      options.revisionId ?? null,
      limit,
      searchableManualRights,
      options.revisionIds ?? null,
      questionAcronyms(question),
      ...(sectionTitle ? [sectionTitle] : []),
      ...(options.categoryId ? [options.categoryId] : []),
      ...(options.categorySlugPath ? [options.categorySlugPath] : [])
    ]
  );

  return result.rows.map(readRagEvidence);
}

async function retrieveHybridRagEvidence(
  question: string,
  terms: string[],
  queryEmbedding: number[],
  limit: number,
  options: RagSearchOptions,
  localProfile?: string
) {
  const embeddingColumn = localProfile ? "local_manual_embeddings.embedding" : "manual_chunks.embedding";
  const acronymParam = localProfile ? "$13::text[]" : "$12::text[]";
  const embeddingJoin = localProfile ? `
        left join local_manual_embeddings on local_manual_embeddings.chunk_id = manual_chunks.id
          and local_manual_embeddings.model_key = $12
          and local_manual_embeddings.content_hash = manual_chunks.content_hash
  ` : "";
  const result = await query<RagEvidenceRow>(
    `
      with eligible as (
        select
          manual_chunks.id as chunk_id,
          manuals.id as manual_id,
          manual_revisions.id as revision_id,
          manuals.title,
          manual_revisions.version_label,
          manual_revisions.software_version,
          manuals.model_name,
          manufacturers.name as manufacturer_name,
          categories.name as category_name,
          categories.slug_path as category_slug_path,
          manual_revisions.source_url,
          manual_revisions.pdf_url,
          manual_revisions.parser_version,
          manuals.rights_status as manual_rights_status,
          manual_revisions.rights_status as revision_rights_status,
          manual_revisions.metadata -> 'attribution' as attribution,
          (manual_revisions.metadata -> 'allowExternalProcessing' is not distinct from 'false'::jsonb) as local_only,
          manual_chunks.page_start,
          manual_chunks.page_end,
          manual_sections.title as section_title,
          manual_sections.metadata ->> 'sourceUrl' as section_url,
          manual_chunks.content,
          manual_chunks.content_type,
          (manual_chunks.metadata -> 'quoteVerbatim' is not distinct from 'true'::jsonb) as quote_verbatim,
          ${embeddingColumn} as embedding,
          topic.body_match,
          (
            case
              when manual_chunks.search_vector @@ plainto_tsquery('simple', $1) then 16
              else 0
            end +
            case when manual_chunks.content ilike $2 then 12 else 0 end +
            ${contentTermScore(acronymParam, "$5::uuid is not null or $6::uuid is not null")} + ${sectionTopicScore(acronymParam)} +
            case when manuals.title ilike $2 then 10 else 0 end +
            case when coalesce(manuals.model_name, '') ilike $2 then 10 else 0 end +
            case when coalesce(manufacturers.name, '') ilike $2 then 8 else 0 end
          )::int as lexical_score
        from manual_chunks
        ${embeddingJoin}
        join manual_revisions on manual_revisions.id = manual_chunks.revision_id
          and manual_revisions.manual_id = manual_chunks.manual_id
        left join manual_sections on manual_sections.id = manual_chunks.section_id
          and manual_sections.revision_id = manual_chunks.revision_id
        join manuals on manuals.id = manual_chunks.manual_id
        join categories on categories.id = manuals.category_id
        left join manufacturers on manufacturers.id = manuals.manufacturer_id
        cross join lateral (${topicTermsQuery(acronymParam)}) as topic
        where manual_revisions.ingestion_status in ('parsed', 'ready')
          and ($5::uuid is null or manuals.id = $5)
          and ($6::uuid is null or manual_revisions.id = $6)
          and ($11::uuid[] is null or manual_revisions.id = any($11))
          ${explicitSelectionFilter(options)}
          ${options.categoryId ? `and ${categoryManualFilter(localProfile ? "$14" : "$13")}` : ""}
          ${options.categorySlugPath ? "and categories.slug_path = $" + (localProfile ? 14 : 13) : ""}
          and manuals.rights_status = any($8::text[])
          and manual_revisions.rights_status = any($8::text[])
          and topic.term_count > 0
          ${excludeContentsList(question)}
      ),
      lexical as (
        select
          chunk_id,
          row_number() over (
            order by lexical_score desc, page_start asc nulls last
          ) as lexical_rank
        from eligible
        where body_match and lexical_score > 0
        order by lexical_score desc, page_start asc nulls last
        limit 30
      ),
      semantic as (
        select
          chunk_id,
          row_number() over (
            order by embedding <=> $4::vector(1024)
          ) as semantic_rank
        from eligible
        where embedding is not null
          and embedding <=> $4::vector(1024) <= case when body_match then $10 else $9 end::double precision
        order by embedding <=> $4::vector(1024)
        limit 30
      ),
      fused as (
        select
          coalesce(lexical.chunk_id, semantic.chunk_id) as chunk_id,
          coalesce(1.0 / (60 + lexical.lexical_rank), 0) +
          coalesce(1.0 / (60 + semantic.semantic_rank), 0) as score
        from lexical
        full join semantic on semantic.chunk_id = lexical.chunk_id
      )
      select
        eligible.chunk_id as "chunkId",
        eligible.manual_id as "manualId",
        eligible.revision_id as "revisionId",
        eligible.title,
        eligible.version_label as "versionLabel",
        eligible.software_version as "softwareVersion",
        eligible.model_name as "modelName",
        eligible.manufacturer_name as "manufacturerName",
        eligible.category_name as "categoryName",
        eligible.category_slug_path as "categorySlugPath",
        eligible.source_url as "sourceUrl",
        eligible.pdf_url as "pdfUrl",
        eligible.parser_version as "parserVersion",
        eligible.manual_rights_status as "manualRightsStatus",
        eligible.revision_rights_status as "revisionRightsStatus",
        eligible.attribution,
        eligible.local_only as "localOnly",
        eligible.page_start as "pageStart",
        eligible.page_end as "pageEnd",
        eligible.section_title as "sectionTitle",
        eligible.section_url as "sectionUrl",
        eligible.content,
        eligible.content_type as "contentType",
        eligible.quote_verbatim as "quoteVerbatim",
        fused.score
      from fused
      join eligible on eligible.chunk_id = fused.chunk_id
      order by fused.score desc,
        case when $5::uuid is not null or $6::uuid is not null then eligible.lexical_score end desc,
        eligible.page_start asc nulls last
      limit $7
    `,
    [
      terms.join(" "),
      literalSearchPattern(question),
      terms,
      toVectorLiteral(queryEmbedding),
      options.manualId ?? null,
      options.revisionId ?? null,
      limit,
      searchableManualRights,
      localProfile ? maxLocalSemanticDistance : maxSemanticDistance,
      localProfile ? maxLocalSemanticDistanceWithKeywordMatch : maxSemanticDistanceWithKeywordMatch,
      options.revisionIds ?? null,
      ...(localProfile ? [localProfile] : []),
      questionAcronyms(question),
      ...(options.categoryId ? [options.categoryId] : []),
      ...(options.categorySlugPath ? [options.categorySlugPath] : [])
    ]
  );

  return result.rows.map(readRagEvidence);
}

function readRagEvidence({ manualRightsStatus, revisionRightsStatus, parserVersion, ...item }: RagEvidenceRow): RagEvidence {
  const rights = publishedManualRights.includes(manualRightsStatus) ? revisionRightsStatus : manualRightsStatus;
  const pdfUrl = publishedManualUrl(item.pdfUrl, rights);
  const { pageStart } = item;
  const hasPhysicalPage = parserVersion === PDF_PARSER_VERSION &&
    pageStart !== null && pageStart > 0 && Number.isSafeInteger(pageStart);
  return {
    ...item,
    sourceUrl: publishedManualUrl(item.sourceUrl, rights),
    pdfUrl,
    pdfPageUrl: pdfUrl && hasPhysicalPage && !pdfUrl.includes("#") ? `${pdfUrl}#page=${pageStart}` : null,
    sectionUrl: publishedManualUrl(item.sectionUrl, rights),
    attribution: publishedManualRights.includes(rights) ? readManualAttribution(item.attribution) : null
  };
}

async function hasLocalOnlyRevision({ manualId, revisionId, revisionIds, categoryId }: RagSearchOptions) {
  if (!manualId && !revisionId && !revisionIds && !categoryId) return false;

  const { rowCount } = await query(
    `select 1 from manual_revisions
     where ($1::uuid is null or manual_id = $1)
       and ($2::uuid is null or id = $2)
       and ($3::uuid[] is null or id = any($3))
       ${categoryId ? `and manual_id in (select id from manuals where ${categoryManualFilter("$4")})` : ""}
       and metadata -> 'allowExternalProcessing' = 'false'::jsonb
     limit 1`,
    [manualId ?? null, revisionId ?? null, revisionIds ?? null, ...(categoryId ? [categoryId] : [])]
  );
  return rowCount === 1;
}

async function findEditionRevisions({ manualId, revisionId, revisionIds, modelAlias, categoryId }: RagSearchOptions, versions: ReadonlySet<string>) {
  const { rows } = await query<{ id: string; versionLabel: string | null; softwareVersions: (string | null)[] }>(`
    select revision.id, revision.version_label as "versionLabel",
      array[revision.software_version] || array(
        select applicable.software_version from manual_applicability applicable
        where applicable.revision_id = revision.id
          and ($6::text is null or ${modelKeySql("applicable.model_name")} = ${modelKeySql("$6")})
      ) as "softwareVersions"
    from manual_revisions revision join manuals manual on manual.id = revision.manual_id
    where ($1::uuid is null or revision.manual_id = $1)
      and ($2::uuid is null or revision.id = $2)
      and ($3::uuid[] is null or revision.id = any($3))
      ${categoryId ? `and ${categoryManualFilter("$7", "manual")}` : ""}
      and manual.rights_status = any($4::text[])
      and ${searchableRevisionFilter("$4::text[]", "$5::text[]")}
  `, [manualId ?? null, revisionId ?? null, revisionIds ?? null, searchableManualRights, searchableRevisionStatuses, modelAlias ?? null, ...(categoryId ? [categoryId] : [])]);

  const foundVersions = new Set<string>();
  const documentVersions = [...versions].filter((version) => version.startsWith("document "));
  const softwareCommits = [...versions].filter((version) => version.startsWith("release git "));
  const matched = rows.filter(({ versionLabel, softwareVersions }) => {
    const documentLabels = catalogDocumentVersions(versionLabel ?? "", true);
    if (!documentVersions.every((version) => documentLabels.has(version))) return false;
    const rowVersions = [
      ...documentLabels,
      ...catalogHardwareVersions(versionLabel ?? ""),
      ...catalogSoftwareVersions(versionLabel ?? ""),
      ...softwareVersions.flatMap((label) => [...catalogSoftwareVersions(label ?? "", true)])
    ];
    if (!softwareCommits.every((version) => rowVersions.includes(version))) return false;
    const matches = rowVersions.filter((version) => versions.has(version));
    matches.forEach((version) => foundVersions.add(version));
    return matches.length > 0;
  });
  return foundVersions.size === versions.size ? matched.map(({ id }) => id) : [];
}

function preferCompleteControlEvidence(question: string, evidence: RagEvidence[], modelAlias?: string) {
  if (evidence.length < 2 || evidence[0].contentType === "warning" || new Set(evidence.map(({ revisionId }) => revisionId)).size !== 1) return evidence;
  const ordinals = [...new Set((question.match(/(?:첫|두|세|네|다섯|여섯|일곱|여덟|아홉|열|\d+)\s*번째/gu) ?? []).map((value) => value.replace(/\s+/g, "")))];
  if (ordinals.length === 1) {
    const [ordinal] = ordinals;
    const match = evidence.findIndex(({ sectionTitle }) => sectionTitle?.replace(/\s+/g, "").startsWith(ordinal));
    if (match > 0) return [evidence[match], ...evidence.slice(0, match), ...evidence.slice(match + 1)];
  }
  const labels = evidence.flatMap(({ title, modelName, manufacturerName, categoryName, versionLabel, softwareVersion }) =>
    [title, modelName, manufacturerName, categoryName, versionLabel, softwareVersion]);
  labels.push(modelAlias ?? null);
  const catalogWords = new Set(labels.filter(Boolean).flatMap((label) => (label!.match(/[a-z0-9_]+/giu) ?? []).map((word) => word.toLowerCase())));
  const controls = [...new Set((question.match(/(?<![a-zA-Z0-9_])[A-Z]{3,12}(?![a-zA-Z0-9_])/gu) ?? []).map((word) => word.toLowerCase()))]
    .filter((word) => !catalogWords.has(word) && !searchStopWords.has(word));
  if (controls.length < 2) return evidence;
  const complete = evidence.findIndex(({ content }) => {
    const words = new Set((content.match(/[a-z0-9_]+/giu) ?? []).map((word) => word.toLowerCase()));
    return controls.every((control) => words.has(control));
  });
  return complete > 0 ? [evidence[complete], ...evidence.slice(0, complete), ...evidence.slice(complete + 1)] : evidence;
}

function explicitCategory(question: string) {
  if (/^\s*(?:가정용\s*)?(?:커피\s*(?:머신|메이커|추출기)|에스프레소\s*머신)/u.test(question)) return "appliances/coffee-machine";
  if (/^\s*(?:가정용\s*)?(?:티\s*머신|차\s*추출기)/u.test(question)) return "appliances/tea-machine";
  if (/^\s*(?:(?:미국|한국|FCC)(?:에서)?\s*)?(?:지상파\s*)?(?:디지털\s*|아날로그\s*)?(?:TV|텔레비전)/iu.test(question)) return "tv-audio/tv";
  if (/^\s*(?:gnome\s*)?프린터/iu.test(question)) return "computer/printer";
  if (/^\s*토스터/u.test(question)) return "appliances/toaster";
  if (/^\s*제빵\s*기/u.test(question)) return "appliances/bread-maker";
  if (/^\s*(?:스팀\s*)?다리미/u.test(question)) return "appliances/iron";
  if (/^\s*(?:튀김\s*기|(?:식용유|튀김유)\s*화재)/u.test(question)) return "appliances/deep-fryer";
  if (/^\s*(?:주방\s*(?:후드|환풍기)|(?:가스\s*)?레인지\s*후드|쿠커\s*후드)/u.test(question)) return "appliances/cooker-hood";
  if (/^\s*냉동\s*고/u.test(question)) return "appliances/freezer";
  if (/^\s*전기\s*(?:난로|히터|스토브)/u.test(question)) return "appliances/heater";
  if (/^\s*(?:일체형\s*)?세탁(?:기\s*겸\s*|\s*)건조기/u.test(question)) return "appliances/washer-dryer";
  if (/^\s*(?:(?:무선|전기)\s*주전자|전기\s*포트|주전자)/u.test(question)) return "appliances/kettle";
  return undefined;
}

async function retrieveRagEvidence(
  question: string,
  limit = 5,
  options: RagSearchOptions = {},
  previousQuestions: readonly string[] = []
): Promise<{
  evidence: RagEvidence[];
  modelAlias?: string;
  previousQuestion?: string;
  comparisonScope?: { revisions: string[][]; aliases?: string[][]; topicTerms: string[]; aspects?: { topic: string; terms: string[] }[] };
  sharedModelComparison?: { aliases: [string, string]; topicTerms: string[]; aspects?: { topic: string; terms: string[] }[] };
}> {
  if (liveCommerceQuestion.test(question) || options.revisionIds?.length === 0 || reportsBatterySwelling(question)) return { evidence: [] };

  const pinned = Boolean(options.manualId || options.revisionId);
  let inferred = !pinned || options.resolveModelContext || mayRequestNumberedWattModel(question)
    ? await findCatalogRagScope(question, previousQuestions, options.categoryId) : undefined;
  if (inferred?.unmatchedModel || (catalogComparison(question) && inferred?.revisionIds.length === 0)) return { evidence: [] };
  if (pinned && options.revisionId && inferred?.comparisonRevisions?.some((group) => !group.includes(options.revisionId!))) return { evidence: [] };
  if (!inferred?.sharedModelAliases && options.resolveModelContext && (!pinned || options.revisionId) && !options.modelAlias && !inferred?.modelAlias &&
      !catalogComparison(question) && previousQuestions[0] && catalogComparison(previousQuestions[0]) &&
      (/\b(?:LED|SWD)\b|표시등|지시등/iu.test(question) || getSpecificationIntent(question))) {
    const prior = await findCatalogRagScope(previousQuestions[0], [], options.categoryId);
    // A shared revision does not select either of the two previously compared models.
    if (prior?.sharedModelAliases && (!options.revisionId || prior.revisionIds.includes(options.revisionId))) {
      inferred = { revisionIds: prior.revisionIds, sharedModelAliases: prior.sharedModelAliases, topic: question };
    }
  }
  const catalogScope = pinned && !inferred?.comparisonRevisions ? undefined : inferred;
  const sharedAliases = inferred?.sharedModelAliases;
  const evidenceLimit = catalogScope?.comparisonRevisions || sharedAliases ? Math.max(limit, maxRagEvidence) : limit;
  const scopedTopic = Boolean(pinned && inferred?.modelAlias && !sharedAliases && !catalogComparison(question));
  const topic = (sharedAliases || scopedTopic ? inferred?.topic : catalogScope?.topic) ?? question;
  const category = !options.categoryId && !pinned && !inferred && !catalogComparison(question)
    ? explicitCategory(question) : undefined;
  const normalizeTerm = scopedTopic || category || options.categoryId ? normalizeScopedRagTerm : stripIdentifierParticle;
  let topicTerms = extractSearchTerms(topic, normalizeTerm);
  if (!topicTerms.length || catalogScope?.revisionIds.length === 0) return { evidence: [] };

  let lexicalTopic = topic;
  const scope = catalogScope ? { ...options, revisionIds: catalogScope.revisionIds, modelAlias: catalogScope.modelAlias } : { ...options };
  if (category) scope.categorySlugPath = category;
  if (sharedAliases && inferred) {
    scope.revisionIds = inferred.revisionIds.filter((id) => (!options.revisionId || id === options.revisionId) &&
      (!options.revisionIds || options.revisionIds.includes(id)));
    if (!scope.revisionIds.length) return { evidence: [] };
    scope.modelAlias = undefined;
  }
  if (pinned && options.resolveModelContext && !sharedAliases && !catalogComparison(question) && inferred?.modelAlias &&
      (!inferred.inheritedModel || (!options.modelAlias && options.revisionId))) {
    const alias = inferred.modelAlias;
    const revisions = options.manualId && modelKey(options.modelAlias ?? "") !== alias
      ? await findManualAliasRevisions(options.manualId, alias, options.revisionId)
      : inferred.revisionIds;
    const compatible = revisions.filter((revisionId) => inferred.revisionIds.includes(revisionId) &&
      (!options.revisionId || options.revisionId === revisionId) &&
      (!options.revisionIds || options.revisionIds.includes(revisionId)));
    if (!compatible.length && !inferred.inheritedModel) return { evidence: [] };
    if (compatible.length) {
      scope.revisionIds = compatible;
      scope.modelAlias = options.modelAlias && modelKey(options.modelAlias) === alias ? options.modelAlias : alias;
    }
  }
  const softwareVersions = catalogSoftwareVersions(question);
  const documentVersions = catalogDocumentVersions(question);
  const versions = pinned
    ? new Set([...catalogHardwareVersions(question), ...softwareVersions, ...documentVersions])
    : new Set([...documentVersions, ...[...softwareVersions].filter((version) => version.startsWith("release "))]);
  if (versions.size && (pinned || catalogScope)) {
    scope.revisionIds = await findEditionRevisions(scope, versions);
    if (!scope.revisionIds.length) return { evidence: [] };
    if (documentVersions.size) {
      lexicalTopic = documentVersionTopic(topic);
      topicTerms = extractSearchTerms(lexicalTopic, normalizeTerm);
    }
    if ([...versions].some((version) => version.startsWith("release "))) {
      const releaseTopic = softwareReleaseTopic(lexicalTopic);
      if (extractSearchTerms(releaseTopic.withoutMention, stripSearchTermParticle).some((term) => !releaseQuestionWords.has(term))) {
        lexicalTopic = releaseTopic.withLabel;
        topicTerms = extractSearchTerms(lexicalTopic, normalizeTerm);
      }
    }
  }

  const scoped = Boolean(scope.manualId || scope.revisionId || scope.revisionIds?.length || scope.categoryId);
  if (scoped && /^\s*(?:용량[은이를가]?|capacity)[\s?!]*$/iu.test((inferred?.topic ?? topic).normalize("NFKC"))) return { evidence: [] };
  const specification = scoped && !sharedAliases && !catalogComparison(question) ? getSpecificationIntent(topic) : undefined;
  const catalogAspects = catalogScope?.comparisonAliases ? explicitComparisonAspects(lexicalTopic) : undefined;
  const comparisonSpecification = !catalogAspects && (sharedAliases || catalogScope?.comparisonAliases)
    ? getSpecificationIntent(lexicalTopic.replace(/비교(?:해)?|차이[은는이가을를]?|각각|\b(?:compare|comparison|difference|differences|vs|versus|each)\b/giu, " ")) : undefined;
  const indicator = options.resolveModelContext && scoped && scope.modelAlias && !sharedAliases && !catalogComparison(question) &&
    /\bLED\b|표시등|지시등/iu.test(topic);
  const specificationTerms = specification?.terms ?? comparisonSpecification?.terms ?? catalogAspects?.flatMap(({ topic }) => getSpecificationIntent(topic)?.terms ?? []);
  const headerTerms = sharedAliases?.some((alias) => alias.endsWith(" with headers")) &&
    [...topicTerms, ...(specificationTerms ?? [])].some((term) => /^(?:sram|dram|ram|memory|메모리|플래시|flash)$/iu.test(term))
    ? ["headers", "헤더", "납땜"] : [];
  if (/김치\s*통/u.test(lexicalTopic)) topicTerms.push("김치 용기", "김치냉장고 용기");
  if ((pinned || inferred?.modelAlias || category || options.categoryId) && !sharedAliases && !catalogComparison(question)) topicTerms = expandScopedRagTerms(lexicalTopic, topicTerms);
  const terms = [...new Set([...topicTerms, ...(specificationTerms ?? []), ...headerTerms])];
  const retrievalLimit = specification || indicator ? maxRagEvidence : evidenceLimit;

  // A suggested topic can be present only in the heading, not in the paragraph it names.
  const heading = options.manualId && !sharedAliases && !catalogComparison(question)
    ? question.trim().match(/^(.{2,52})에 대해 알려주세요\.$/u)?.[1] : undefined;
  if (heading) {
    const exact = await retrieveLexicalRagEvidence(question, terms, retrievalLimit, scope, heading);
    if (exact.length) return { evidence: exact, modelAlias: scope.modelAlias };
  }

  let evidence: RagEvidence[] | undefined;
  const localProfile = getLocalEmbeddingProfile();
  if (localProfile || (options.allowExternalAi && isEmbeddingConfigured() && !(await hasLocalOnlyRevision(scope)))) {
    try {
      const embed = localProfile ? createLocalEmbeddings : createEmbeddings;
      const [queryEmbedding] = await embed(
        [scopedTopic && topicTerms.length ? lexicalTopic : question],
        "RETRIEVAL_QUERY"
      );
      evidence = await retrieveHybridRagEvidence(
        question,
        terms,
        queryEmbedding,
        retrievalLimit,
        scope,
        localProfile
      );
    } catch (error) {
      console.warn(
        `${localProfile ? "Local" : "Gemini"} hybrid retrieval failed; falling back to lexical retrieval.`,
        error instanceof Error ? error.message : error
      );
    }
  }

  const usedHybrid = evidence !== undefined;
  evidence ??= await retrieveLexicalRagEvidence(question, terms, retrievalLimit, scope);
  if (!scoped && !catalogComparison(question)) {
    const categoryQuery = question.trimStart().replace(/^전자레인지/u, "전자렌지");
    const categoryMatches = evidence.filter(({ categoryName }) => categoryName && categoryQuery.startsWith(categoryName));
    if (categoryMatches.length) evidence = categoryMatches;
  }
  const { previousQuestion, comparisonRevisions, comparisonAliases } = catalogScope ?? {};
  const comparisonTopicTerms = [...new Set([...extractSearchTerms(lexicalTopic, stripSearchTermParticle), ...(comparisonSpecification?.terms ?? [])])];
  const comparisonScope = comparisonRevisions && {
    revisions: comparisonRevisions,
    aliases: comparisonAliases,
    topicTerms: comparisonTopicTerms,
    aspects: catalogAspects
  };
  const sharedModelComparison = sharedAliases && { aliases: sharedAliases, topicTerms: comparisonTopicTerms, aspects: explicitComparisonAspects(lexicalTopic) };
  if (catalogAspects && comparisonRevisions && comparisonAliases) {
    const plan = async (items: RagEvidence[]) => planCatalogAspectEvidence(comparisonRevisions, comparisonAliases, items, await findEvidenceModels(items), catalogAspects);
    evidence = await plan(evidence);
    if (!evidence.length && usedHybrid) evidence = await plan(await retrieveLexicalRagEvidence(question, terms, retrievalLimit, scope));
    return { evidence, comparisonScope, previousQuestion };
  }
  if (comparisonSpecification && comparisonRevisions && comparisonAliases) {
    const rankComparison = async (items: RagEvidence[]) => {
      const relevant = items.filter(({ content }) => matchesSpecificationEvidence(comparisonSpecification, content));
      const models = await findEvidenceModels(relevant);
      return comparisonRevisions.flatMap((revisions, index) => {
        const group = relevant.filter(({ revisionId }) => revisions.includes(revisionId));
        const aliases = comparisonAliases[index];
        return aliases.length === 1 ? preferSpecificationModelEvidence(group, models, question, aliases[0], true) : group;
      });
    };
    evidence = await rankComparison(evidence);
    const matchedRevisions = new Set(evidence.map(({ revisionId }) => revisionId));
    if (usedHybrid && !comparisonRevisions.every((revisions) => revisions.some((revisionId) => matchedRevisions.has(revisionId)))) {
      evidence = await rankComparison(await retrieveLexicalRagEvidence(question, terms, retrievalLimit, scope));
    }
    return { evidence: evidence.slice(0, evidenceLimit), previousQuestion, comparisonScope };
  }
  if (specification || indicator) {
    async function rank(items: RagEvidence[]) {
      const relevant = specification ? items.filter(({ content }) => matchesSpecificationEvidence(specification, content)) : items;
      if (!relevant.length) return relevant;
      return preferSpecificationModelEvidence(relevant, await findEvidenceModels(relevant), question, scope.modelAlias, Boolean(indicator));
    }
    evidence = await rank(evidence);
    if (!evidence.length && usedHybrid) {
      evidence = await rank(await retrieveLexicalRagEvidence(question, terms, retrievalLimit, scope));
    }
    return { evidence: evidence.slice(0, evidenceLimit), previousQuestion, modelAlias: scope.modelAlias };
  }
  if (evidence.length || !scoped) {
    if (scoped && !sharedAliases && !catalogComparison(question)) {
      if (scopedTopic || (usedHybrid && inferred?.modelAlias)) evidence = preferFocusedClauseEvidence(evidence, topicTerms);
      evidence = preferCompleteControlEvidence(question, evidence, scope.modelAlias);
    }
    return { evidence, previousQuestion, comparisonScope, sharedModelComparison, modelAlias: scope.modelAlias };
  }

  const tried = new Set([terms.join(" ")]);
  const normalizers = pinned ? [stripSearchTermParticle, normalizeScopedRagTerm] : [stripSearchTermParticle];
  for (const normalize of normalizers) {
    const fallbackTerms = extractSearchTerms(lexicalTopic, normalize);
    const key = fallbackTerms.join(" ");
    if (!key || tried.has(key)) continue;
    tried.add(key);
    evidence = await retrieveLexicalRagEvidence(question, fallbackTerms, evidenceLimit, scope);
    if (evidence.length) break;
  }
  return { evidence, previousQuestion, comparisonScope, sharedModelComparison, modelAlias: scope.modelAlias };
}

const insufficientEvidence = {
  answerStatus: "insufficient_evidence",
  citations: []
} as const;

const chatAnswerCopy = {
  ko: {
    missing: "설명서에서 이 질문에 답할 근거를 찾지 못했어요. 모델명과 확인하려는 기능이나 증상을 알려주세요.",
    // USFA swollen-battery advice: https://www.usfa.fema.gov/blog/lithium-ion-batteries/
    swollenBattery: "배터리가 부풀었다면 충전과 사용을 중단하고 제조사 지원에 문의하세요. 이 상태에서 일반 충전이나 잔량 보정 절차를 진행할 근거를 찾지 못했어요.",
    choose: "제품이나 판본을 골라 주세요. 찾는 제품이 없으면 모델명을 입력해 주세요.",
    excerpt: (title: string) => `${title}에서 찾은 발췌문입니다.`
  },
  en: {
    missing: "I couldn’t find an answer in the manual. Tell me the model and the feature or issue you want to check.",
    swollenBattery: "If a battery is swollen, stop charging and using it and contact the manufacturer. I couldn’t find grounds to continue normal charging or calibration in this condition.",
    choose: "Choose a product or manual edition. If yours isn’t listed, enter its model name.",
    excerpt: (title: string) => `Excerpt from ${title}.`
  }
};

function getChatAnswerCopy(question: string) {
  const sentence = question.trimStart();
  const englishOpening = /(?:^|[.!?,:;]\s*)(?:please\s+)?(?:how|what|where|when|which|who|why|can|could|do|does|did|is|are|should|will|would|explain|show me|tell me|compare)\b/i;
  const englishGrammar = /\b(?:the|and|with|from|after|before|does|it|you|my|your)\b/gi;
  return englishOpening.test(sentence) || (sentence.match(englishGrammar)?.length ?? 0) >= 3
    ? chatAnswerCopy.en : chatAnswerCopy.ko;
}

function canLocatePdfPage(item: RagEvidence): item is RagEvidence & { pdfUrl: string; pageStart: number; pageEnd: number } {
  return item.pdfUrl !== null && item.pdfPageUrl !== null && item.pageStart !== null && item.pageEnd !== null &&
    Number.isSafeInteger(item.pageEnd) && item.pageEnd > item.pageStart && item.pageEnd - item.pageStart < maxEvidencePageSpan;
}

async function locatePdfEvidencePages(evidence: RagEvidence[], answer: string, quotes?: ReadonlyMap<string, string>) {
  const targets = evidence.filter(canLocatePdfPage);
  const locations = new Map<string, { pdfEvidencePage: number; pdfPageUrl: string }>();
  if (!targets.length) return locations;

  try {
    const { rows } = await query<{ chunkId: string; pageNumber: number; text: string; pdfUrl: string }>(`
      select chunk.id as "chunkId", pages.page_number as "pageNumber", pages.text_content as text,
        revision.pdf_url as "pdfUrl"
      from manual_chunks chunk
      join manual_revisions revision on revision.id = chunk.revision_id and revision.manual_id = chunk.manual_id
      join manuals on manuals.id = chunk.manual_id
      join manual_pages pages on pages.revision_id = chunk.revision_id and pages.manual_id = chunk.manual_id
        and pages.page_number between chunk.page_start and chunk.page_end
      where chunk.id = any($1::uuid[])
        and revision.parser_version = $2
        and revision.ingestion_status = any($3::text[])
        and revision.rights_status = any($4::text[])
        and manuals.rights_status = any($4::text[])
        and chunk.page_start > 0 and chunk.page_end > chunk.page_start
        and chunk.page_end - chunk.page_start < $5
        and char_length(pages.text_content) <= $6
    `, [targets.map(({ chunkId }) => chunkId), PDF_PARSER_VERSION, searchableRevisionStatuses,
      publishedManualRights, maxEvidencePageSpan, maxEvidencePageTextLength]);

    for (const { chunkId, content, pageStart, pageEnd, pdfUrl } of targets) {
      const pages = rows.filter((row) => row.chunkId === chunkId && webUrl(row.pdfUrl) === pdfUrl);
      const page = findEvidencePage({ answer, excerpt: content, pageStart, pageEnd, pages, quote: quotes?.get(chunkId) });
      if (page !== undefined) locations.set(chunkId, { pdfEvidencePage: page, pdfPageUrl: `${pdfUrl}#page=${page}` });
    }
  } catch (error) {
    console.warn("PDF citation page lookup failed; using the cited range.", error instanceof Error ? error.message : error);
  }
  return locations;
}

function formatRagExcerpts(evidence: RagEvidence[], heading: (title: string) => string) {
  const byRevision = new Map<string, { title: string; edition: string; excerpts: string[] }>();
  for (const { revisionId, title, versionLabel, softwareVersion, content } of evidence) {
    const edition = [...new Set([versionLabel, softwareVersion].filter(Boolean))].join(" · ");
    const group = byRevision.get(revisionId) ?? { title, edition, excerpts: [] };
    group.excerpts.push(content);
    byRevision.set(revisionId, group);
  }
  const groups = [...byRevision.values()];
  return groups.map((group) => {
    const { title, edition, excerpts } = group;
    const repeatedTitle = groups.some((other) => other !== group && other.title === title);
    return [heading(repeatedTitle && edition ? `${title} · ${edition}` : title), ...excerpts].join("\n\n");
  }).join("\n\n");
}

async function buildRagAnswer(
  question: string, evidence: RagEvidence[], copy: ReturnType<typeof getChatAnswerCopy>,
  { previousQuestion, modelAlias, coversBothModels, selectFallbackEvidence, verbatimComparison, allowExternalAi }: {
    allowExternalAi: boolean;
    previousQuestion?: string;
    modelAlias?: string;
    coversBothModels?: (excerpts: RagEvidence[]) => boolean;
    selectFallbackEvidence?: (excerpts: RagEvidence[]) => RagEvidence[];
    verbatimComparison?: boolean;
  }
) {
  const missing = { ...insufficientEvidence, answer: copy.missing };
  const primary = evidence[0];
  if (!primary) return missing;

  const primaryCoversComparison = !coversBothModels || coversBothModels([primary]);
  let selectedEvidence = primaryCoversComparison ? [primary] : selectFallbackEvidence?.(evidence) ?? evidence;
  let answer = formatRagExcerpts(selectedEvidence, copy.excerpt);
  let generatedCitation: { answer: string; quotes?: ReadonlyMap<string, string> } | undefined;

  const shareable = evidence.filter((item) => !item.localOnly);
  const useGemini = allowExternalAi && isGenerationConfigured() && !primary.localOnly && (!coversBothModels || coversBothModels(shareable));
  // Keep edition-specific instructions attached to their original wording.
  if (!verbatimComparison && (useGemini || env.localGenerationModel) && primary.contentType !== "warning" && !primary.quoteVerbatim) {
    const eligible = useGemini ? shareable : evidence;
    const context = eligible.map((item, index) => ({
      number: index + 1,
      title: item.title,
      manufacturer: item.manufacturerName,
      model: item.modelName,
      version: item.versionLabel,
      softwareVersion: item.softwareVersion,
      pageStart: item.pageStart,
      pageEnd: item.pageEnd,
      ...(canLocatePdfPage(item) && { locatePdfPage: true }),
      section: item.sectionTitle,
      excerpt: item.content
    }));
    try {
      const localContext = !useGemini && previousQuestion ? { previousQuestion } : {};
      const selectedModel = !coversBothModels && modelAlias !== primary.modelName ? modelAlias : undefined;
      const questionContext = { question, ...localContext, selectedModel };
      const prompt = JSON.stringify({ ...questionContext, evidence: context });
      const canFocus = primaryCoversComparison && !useGemini && eligible.length > 1 && eligible.every((item) =>
        item.revisionId === primary.revisionId && item.contentType !== "warning"
      );
      const primaryOnlyPrompt = canFocus ? JSON.stringify({ ...questionContext, evidence: context.slice(0, 1) }) : undefined;
      const generated = useGemini
        ? await generateGroundedAnswer(prompt, eligible.length)
        : await generateLocalAnswer(prompt, eligible.length, primaryOnlyPrompt);
      if (!generated) return missing;

      const cited = generated.citationIndexes.map((index) => eligible[index - 1]);
      if (!coversBothModels || coversBothModels(cited)) {
        const excerpts = cited.map(({ content }) => content);
        if (hasGroundedElectricalValues(generated.answer, excerpts) &&
          hasGroundedModelIdentifiers(generated.answer, question, cited, modelAlias)) {
          selectedEvidence = cited;
          if (hasGroundedIndicatorConditions(question, generated.answer, excerpts) &&
            hasGroundedElectricalUnit(question, generated.answer, excerpts) &&
            (coversBothModels || hasGroundedSpecificationAnswer(question, generated.answer, excerpts)) &&
            hasGroundedConnectorLabel(question, generated.answer, excerpts) &&
            hasGroundedDisplayMeasurements(question, generated.answer, excerpts, selectedModel)) {
            answer = generated.answer;
            const quotes = generated.citationQuotes?.map(({ index, text }) => [eligible[index - 1].chunkId, text] as const);
            generatedCitation = { answer, quotes: quotes ? new Map(quotes) : undefined };
          } else {
            selectedEvidence = selectFallbackEvidence?.(cited) ?? cited;
            answer = formatRagExcerpts(selectedEvidence, copy.excerpt);
          }
        } else if ("usedPrimaryOnly" in generated) {
          return missing;
        }
      }
    } catch (error) {
      console.warn(
        "Answer generation failed; using retrieval-only fallback.",
        error instanceof Error ? error.message : error
      );
    }
  }

  const locations = generatedCitation && await locatePdfEvidencePages(selectedEvidence, generatedCitation.answer, generatedCitation.quotes);
  const citations = selectedEvidence.map((item) => ({
    chunkId: item.chunkId,
    manualId: item.manualId,
    revisionId: item.revisionId,
    title: item.title,
    versionLabel: item.versionLabel,
    softwareVersion: item.softwareVersion,
    manufacturerName: item.manufacturerName,
    modelName: item.modelName,
    categoryName: item.categoryName,
    categorySlugPath: item.categorySlugPath,
    pageStart: item.pageStart,
    pageEnd: item.pageEnd,
    sectionTitle: item.sectionTitle,
    sectionUrl: item.sectionUrl,
    sourceUrl: item.sourceUrl,
    pdfUrl: item.pdfUrl,
    pdfPageUrl: item.pdfPageUrl,
    ...locations?.get(item.chunkId),
    attribution: item.attribution,
    contentType: item.contentType,
    score: item.score,
    excerpt: item.content
  }));

  return {
    answerStatus: "answered" as const,
    answer,
    citations
  };
}

app.get(
  "/live",
  (_request, response) => {
    response.json({
      ok: true,
      service: "seraph-backend"
    });
  }
);

app.get(
  "/health",
  asyncHandler(async (request, response) => {
    const startedAt = Date.now();

    try {
      await checkDatabaseReadiness(Boolean(getLocalEmbeddingProfile()));

      response.json({
        ok: true,
        service: "seraph-backend",
        db: "up",
        latencyMs: Date.now() - startedAt
      });
    } catch (error) {
      response.status(503).json({
        ok: false,
        service: "seraph-backend",
        db: "down",
        message: isLocalDevelopmentRequest(request) && error instanceof Error ? error.message : "Database unavailable"
      });
    }
  })
);

app.get(
  "/api/library-stats",
  asyncHandler(async (_request, response) => {
    const localProfile = getLocalEmbeddingProfile();
    const embeddedChunks = localProfile ? `
      select count(*)::int from local_manual_embeddings
      join manual_chunks on manual_chunks.id = local_manual_embeddings.chunk_id
      where local_manual_embeddings.model_key = $3
        and local_manual_embeddings.content_hash = manual_chunks.content_hash
    ` : "select count(*)::int from manual_chunks where embedding is not null";
    const result = await query(`
      select
        count(*)::int as "manualCount",
        count(*) filter (where manuals.rights_status = any($1::text[]) and exists (
          select 1 from manual_revisions revision
          where revision.manual_id = manuals.id and ${searchableRevisionFilter("$1::text[]", "$2::text[]")}
        ))::int as "aiReadyCount",
        (select count(*)::int from manual_chunks) as "chunkCount",
        (${embeddedChunks}) as "embeddedChunkCount",
        (select count(*)::int from categories where exists (
          select 1 from manuals where manuals.category_id = categories.id
        )) as "categoryCount"
      from manuals
    `, [searchableManualRights, searchableRevisionStatuses, ...(localProfile ? [localProfile] : [])]);

    response.json({ data: result.rows[0] });
  })
);

app.get(
  "/api/categories",
  asyncHandler(async (_request, response) => {
    const result = await query<CategoryRow>(`
      select
        c.id,
        c.parent_id,
        c.depth,
        c.slug,
        c.slug_path,
        c.name,
        c.description,
        c.sort_order,
        count(m.id)::int as manual_count,
        count(ready.manual_id)::int as ai_ready_count,
        count(ready.manual_id) filter (where ready.selection_required)::int as selection_only_count
      from categories c
      left join manuals m on m.category_id = c.id
      left join (
        select revision.manual_id, bool_and(${selectionOnly}) as selection_required
        from manual_revisions revision
        where ${searchableRevisionFilter("$1::text[]", "$2::text[]")}
        group by revision.manual_id
      ) ready on ready.manual_id = m.id and m.rights_status = any($1::text[])
      group by c.id
      order by c.depth asc, c.sort_order asc, c.name asc
    `, [searchableManualRights, searchableRevisionStatuses]);

    response.json({
      data: buildCategoryTree(result.rows)
    });
  })
);

app.get(
  "/api/manufacturers",
  asyncHandler(async (_request, response) => {
    const result = await query(`
      select
        manufacturers.id,
        manufacturers.name,
        manufacturers.slug,
        manufacturers.country_code as "countryCode",
        manufacturers.website_url as "websiteUrl",
        count(manuals.id)::int as "manualCount"
      from manufacturers
      left join manuals on manuals.manufacturer_id = manufacturers.id
      group by manufacturers.id
      order by manufacturers.name asc
    `);

    response.json({ data: result.rows });
  })
);

app.get(
  "/api/source-sites",
  requireLocalDevelopment,
  asyncHandler(async (_request, response) => {
    const result = await query(`
      select
        source_sites.id,
        source_sites.name,
        source_sites.base_url as "baseUrl",
        source_sites.robots_txt_url as "robotsTxtUrl",
        source_sites.terms_url as "termsUrl",
        source_sites.contact_url as "contactUrl",
        source_sites.owner_name as "ownerName",
        source_sites.import_policy as "importPolicy",
        source_sites.rights_status as "rightsStatus",
        source_sites.license_url as "licenseUrl",
        source_sites.permission_document_url as "permissionDocumentUrl",
        source_sites.permission_checked_at as "permissionCheckedAt",
        source_sites.permission_checked_by as "permissionCheckedBy",
        source_sites.notes,
        coalesce(category_counts.category_count, 0)::int as "categoryCount",
        coalesce(candidate_counts.candidate_count, 0)::int as "candidateCount",
        latest_job.job as "latestJob"
      from source_sites
      left join lateral (
        select count(*)::int as category_count
        from source_categories
        where source_categories.source_site_id = source_sites.id
      ) category_counts on true
      left join lateral (
        select count(*)::int as candidate_count
        from manual_import_candidates
        where manual_import_candidates.source_site_id = source_sites.id
      ) candidate_counts on true
      left join lateral (
        select json_build_object(
          'id', import_jobs.id,
          'jobType', import_jobs.job_type,
          'status', import_jobs.status,
          'requestedMode', import_jobs.requested_mode,
          'scopeUrl', import_jobs.scope_url,
          'foundCount', import_jobs.found_count,
          'importedCount', import_jobs.imported_count,
          'skippedCount', import_jobs.skipped_count,
          'errorMessage', import_jobs.error_message,
          'startedAt', import_jobs.started_at,
          'finishedAt', import_jobs.finished_at
        ) as job
        from import_jobs
        where import_jobs.source_site_id = source_sites.id
        order by import_jobs.created_at desc
        limit 1
      ) latest_job on true
      order by source_sites.name asc
    `);

    response.json({ data: result.rows });
  })
);

app.get(
  "/api/source-sites/:id/categories",
  requireLocalDevelopment,
  asyncHandler(async (request, response) => {
    const result = await query<SourceCategoryRow>(
      `
        select
          source_categories.id,
          source_categories.parent_id,
          source_categories.source_site_id,
          source_categories.source_url,
          source_categories.source_slug_path,
          source_categories.name,
          source_categories.depth,
          source_categories.category_kind,
          source_categories.discovered_at,
          coalesce(
            json_agg(
              json_build_object(
                'id', category_source_mappings.id,
                'status', category_source_mappings.mapping_status,
                'confidence', category_source_mappings.confidence,
                'categoryId', categories.id,
                'categoryName', categories.name,
                'categorySlugPath', categories.slug_path
              )
              order by category_source_mappings.confidence desc
            ) filter (where category_source_mappings.id is not null),
            '[]'::json
          ) as mappings
        from source_categories
        left join category_source_mappings
          on category_source_mappings.source_category_id = source_categories.id
        left join categories
          on categories.id = category_source_mappings.category_id
        where source_categories.source_site_id = $1
        group by source_categories.id
        order by
          source_categories.depth asc,
          source_categories.category_kind asc,
          source_categories.name asc
      `,
      [request.params.id]
    );

    response.json({
      data: buildSourceCategoryTree(result.rows)
    });
  })
);

app.get(
  "/api/source-sites/:id/rights-events",
  requireLocalDevelopment,
  asyncHandler(async (request, response) => {
    const limit = toPositiveInteger(request.query.limit, 50, 200);

    const result = await query(
      `
        select
          id,
          previous_import_policy as "previousImportPolicy",
          new_import_policy as "newImportPolicy",
          previous_rights_status as "previousRightsStatus",
          new_rights_status as "newRightsStatus",
          license_url as "licenseUrl",
          permission_document_url as "permissionDocumentUrl",
          reviewed_by as "reviewedBy",
          reason,
          metadata,
          created_at as "createdAt"
        from source_rights_events
        where source_site_id = $1
        order by created_at desc
        limit $2
      `,
      [request.params.id, limit]
    );

    response.json({ data: result.rows });
  })
);

const updateSourceRightsSchema = z
  .object({
    rightsStatus: rightsStatusSchema,
    importPolicy: importPolicySchema.optional(),
    licenseUrl: z.string().url().nullable().optional(),
    permissionDocumentUrl: z.string().url().nullable().optional(),
    permissionCheckedBy: z.string().min(1).max(120).optional(),
    notes: z.string().max(4000).optional(),
    reason: z.string().min(1).max(2000),
    metadata: z.record(z.string(), z.unknown()).default({})
  })
  .superRefine((value, context) => {
    const opensFullText =
      value.rightsStatus === "allowed" || value.rightsStatus === "licensed";

    if (opensFullText && !value.licenseUrl && !value.permissionDocumentUrl) {
      context.addIssue({
        code: "custom",
        path: ["permissionDocumentUrl"],
        message:
          "allowed/licensed 상태로 변경하려면 licenseUrl 또는 permissionDocumentUrl이 필요합니다."
      });
    }
  });

app.patch(
  "/api/source-sites/:id/rights",
  requireLocalDevelopment,
  asyncHandler(async (request, response) => {
    const body = updateSourceRightsSchema.parse(request.body);
    const nextImportPolicy =
      body.importPolicy ?? defaultImportPolicyForRights(body.rightsStatus);
    const checkedAt =
      body.rightsStatus === "needs_permission" ? null : new Date().toISOString();
    const checkedBy =
      body.rightsStatus === "needs_permission" ? null : body.permissionCheckedBy ?? null;

    const result = await query(
      `
        with current_source as (
          select
            id,
            import_policy,
            rights_status,
            license_url,
            permission_document_url,
            permission_checked_by,
            notes
          from source_sites
          where id = $1
        ),
        updated_source as (
          update source_sites
          set
            import_policy = $2,
            rights_status = $3,
            license_url = $4,
            permission_document_url = $5,
            permission_checked_at = $6,
            permission_checked_by = $7,
            notes = $8
          from current_source
          where source_sites.id = current_source.id
          returning
            source_sites.*,
            current_source.import_policy as previous_import_policy,
            current_source.rights_status as previous_rights_status
        ),
        rights_event as (
          insert into source_rights_events (
            source_site_id,
            previous_import_policy,
            new_import_policy,
            previous_rights_status,
            new_rights_status,
            license_url,
            permission_document_url,
            reviewed_by,
            reason,
            metadata
          )
          select
            updated_source.id,
            updated_source.previous_import_policy,
            updated_source.import_policy,
            updated_source.previous_rights_status,
            updated_source.rights_status,
            updated_source.license_url,
            updated_source.permission_document_url,
            $9,
            $10,
            $11::jsonb
          from updated_source
          returning
            id,
            previous_import_policy,
            new_import_policy,
            previous_rights_status,
            new_rights_status,
            license_url,
            permission_document_url,
            reviewed_by,
            reason,
            metadata,
            created_at
        )
        select json_build_object(
          'sourceSite',
          json_build_object(
            'id', updated_source.id,
            'name', updated_source.name,
            'baseUrl', updated_source.base_url,
            'importPolicy', updated_source.import_policy,
            'rightsStatus', updated_source.rights_status,
            'licenseUrl', updated_source.license_url,
            'permissionDocumentUrl', updated_source.permission_document_url,
            'permissionCheckedAt', updated_source.permission_checked_at,
            'permissionCheckedBy', updated_source.permission_checked_by,
            'notes', updated_source.notes
          ),
          'event',
          json_build_object(
            'id', rights_event.id,
            'previousImportPolicy', rights_event.previous_import_policy,
            'newImportPolicy', rights_event.new_import_policy,
            'previousRightsStatus', rights_event.previous_rights_status,
            'newRightsStatus', rights_event.new_rights_status,
            'licenseUrl', rights_event.license_url,
            'permissionDocumentUrl', rights_event.permission_document_url,
            'reviewedBy', rights_event.reviewed_by,
            'reason', rights_event.reason,
            'metadata', rights_event.metadata,
            'createdAt', rights_event.created_at
          )
        ) as data
        from updated_source
        join rights_event on true
      `,
      [
        request.params.id,
        nextImportPolicy,
        body.rightsStatus,
        body.licenseUrl ?? null,
        body.permissionDocumentUrl ?? null,
        checkedAt,
        checkedBy,
        body.notes ?? null,
        body.permissionCheckedBy ?? null,
        body.reason,
        JSON.stringify(body.metadata)
      ]
    );

    if (result.rowCount === 0) {
      response.status(404).json({ error: "Source site not found" });
      return;
    }

    response.json({ data: result.rows[0].data });
  })
);

app.get(
  "/api/import-jobs",
  requireLocalDevelopment,
  asyncHandler(async (request, response) => {
    const sourceSiteId =
      typeof request.query.sourceSiteId === "string" ? request.query.sourceSiteId : "";
    const status = typeof request.query.status === "string" ? request.query.status : "";
    const jobType = typeof request.query.jobType === "string" ? request.query.jobType : "";
    const limit = toPositiveInteger(request.query.limit, 50, 200);

    const params: unknown[] = [];
    const filters: string[] = [];

    if (sourceSiteId) {
      params.push(sourceSiteId);
      filters.push(`import_jobs.source_site_id = $${params.length}`);
    }

    if (status) {
      params.push(status);
      filters.push(`import_jobs.status = $${params.length}`);
    }

    if (jobType) {
      params.push(jobType);
      filters.push(`import_jobs.job_type = $${params.length}`);
    }

    params.push(limit);
    const where = filters.length > 0 ? `where ${filters.join(" and ")}` : "";

    const result = await query(
      `
        select
          import_jobs.id,
          import_jobs.job_type as "jobType",
          import_jobs.scope_url as "scopeUrl",
          import_jobs.status,
          import_jobs.requested_mode as "requestedMode",
          import_jobs.started_at as "startedAt",
          import_jobs.finished_at as "finishedAt",
          import_jobs.found_count as "foundCount",
          import_jobs.imported_count as "importedCount",
          import_jobs.skipped_count as "skippedCount",
          import_jobs.error_message as "errorMessage",
          import_jobs.metadata,
          import_jobs.created_at as "createdAt",
          case when source_sites.id is null then null else json_build_object(
            'id', source_sites.id,
            'name', source_sites.name,
            'rightsStatus', source_sites.rights_status,
            'importPolicy', source_sites.import_policy
          ) end as "sourceSite"
        from import_jobs
        left join source_sites on source_sites.id = import_jobs.source_site_id
        ${where}
        order by import_jobs.created_at desc
        limit $${params.length}
      `,
      params
    );

    response.json({ data: result.rows });
  })
);

app.get(
  "/api/manual-import-candidates",
  requireLocalDevelopment,
  asyncHandler(async (request, response) => {
    const sourceSiteId =
      typeof request.query.sourceSiteId === "string" ? request.query.sourceSiteId : "";
    const status = typeof request.query.status === "string" ? request.query.status : "";
    const search = typeof request.query.q === "string" ? request.query.q.trim() : "";
    const limit = toPositiveInteger(request.query.limit, 50, 200);

    const params: unknown[] = [];
    const filters: string[] = [];

    if (sourceSiteId) {
      params.push(sourceSiteId);
      filters.push(`manual_import_candidates.source_site_id = $${params.length}`);
    }

    if (status) {
      params.push(status);
      filters.push(`manual_import_candidates.candidate_status = $${params.length}`);
    }

    if (search) {
      params.push(`%${search}%`);
      filters.push(`(
        manual_import_candidates.title ilike $${params.length} or
        coalesce(manual_import_candidates.manufacturer_name, '') ilike $${params.length} or
        coalesce(manual_import_candidates.model_name, '') ilike $${params.length}
      )`);
    }

    params.push(limit);
    const where = filters.length > 0 ? `where ${filters.join(" and ")}` : "";

    const result = await query(
      `
        select
          manual_import_candidates.id,
          manual_import_candidates.title,
          manual_import_candidates.manufacturer_name as "manufacturerName",
          manual_import_candidates.model_name as "modelName",
          manual_import_candidates.source_manual_url as "sourceManualUrl",
          manual_import_candidates.source_pdf_url as "sourcePdfUrl",
          manual_import_candidates.language_code as "languageCode",
          manual_import_candidates.category_path as "categoryPath",
          manual_import_candidates.candidate_status as "candidateStatus",
          manual_import_candidates.rights_status as "rightsStatus",
          manual_import_candidates.import_mode as "importMode",
          manual_import_candidates.discovered_at as "discoveredAt",
          manual_import_candidates.last_seen_at as "lastSeenAt",
          source_sites.name as "sourceSiteName",
          source_categories.name as "sourceCategoryName",
          source_categories.source_slug_path as "sourceCategorySlugPath"
        from manual_import_candidates
        join source_sites on source_sites.id = manual_import_candidates.source_site_id
        left join source_categories
          on source_categories.id = manual_import_candidates.source_category_id
        ${where}
        order by manual_import_candidates.discovered_at desc
        limit $${params.length}
      `,
      params
    );

    response.json({ data: result.rows });
  })
);

function categoryManualFilter(categoryParam: string, table = "manuals") {
  return `${table}.category_id in (
    with recursive category_tree as (
      select id from categories where id = ${categoryParam}
      union all
      select child.id
      from categories child
      join category_tree parent on parent.id = child.parent_id
    )
    select id from category_tree
  )`;
}

app.get(
  "/api/manuals/manufacturer-facets",
  asyncHandler(async (request, response) => {
    const { categoryId } = z.object({ categoryId: z.uuid() }).parse(request.query);
    const result = await query<{ total: number; manufacturers: { id: string; name: string; count: number }[] }>(
      `
        select coalesce(sum(grouped.count), 0)::int as total,
          coalesce(json_agg(
            json_build_object('id', grouped.id, 'name', grouped.name, 'count', grouped.count)
            order by grouped.count desc, grouped.name asc, grouped.id asc
          ) filter (where grouped.id is not null), '[]') as manufacturers
        from (
          select manufacturers.id, manufacturers.name, count(*)::int as count
          from manuals
          left join manufacturers on manufacturers.id = manuals.manufacturer_id
          where ${categoryManualFilter("$1")}
          group by manufacturers.id, manufacturers.name
        ) grouped
      `,
      [categoryId]
    );
    response.json({ data: result.rows[0] });
  })
);

app.get(
  "/api/manuals",
  asyncHandler(async (request, response) => {
    const search = typeof request.query.q === "string" ? normalizeModelPunctuation(request.query.q).trim().replace(/\s+/gu, " ") : "";
    const categoryId =
      typeof request.query.categoryId === "string" ? request.query.categoryId : "";
    const manufacturerId =
      typeof request.query.manufacturerId === "string"
        ? request.query.manufacturerId
        : "";
    const limit = toPositiveInteger(request.query.limit, 30, 100);
    const offsetInput = request.query.offset;
    const parsedOffset = typeof offsetInput === "string" && /^\d+$/.test(offsetInput) ? Number(offsetInput) : 0;
    const offset = Number.isSafeInteger(parsedOffset) ? parsedOffset : 0;
    const aiReady = request.query.aiReady === "true";

    const params: unknown[] = [limit, offset, searchableManualRights, searchableRevisionStatuses];
    const filters: string[] = [];
    let matchOrder = "";
    let matchedModelName = "null::text";
    let searchKey: string | undefined;

    const rightsParam = "$3::text[]";
    const searchableManual = `manuals.rights_status = any(${rightsParam})`;
    const searchableRevision = searchableRevisionFilter(rightsParam, "$4::text[]");
    const hasRevisions = "exists (select 1 from manual_revisions where manual_id = manuals.id)";
    const hasSearchableRevision = `exists (
      select 1 from manual_revisions revision
      where revision.manual_id = manuals.id and ${searchableRevision}
    )`;

    if (aiReady) filters.push(searchableManual, hasSearchableRevision);

    if (search) {
      params.push(search, literalSearchPattern(search));
      const textParam = `$${params.length - 1}`;
      const likeParam = `$${params.length}`;
      searchKey = modelKeySql(textParam);
      const storedModelKey = modelKeySql("manuals.model_name");
      const exactModel = `${storedModelKey} = ${searchKey} or model_alias.manual_id is not null`;
      matchOrder = `case when ${exactModel} then 0 else 1 end, `;
      if (search.length <= maxModelAliasLength) {
        matchedModelName = `case when ${storedModelKey} is distinct from ${searchKey} then model_alias.model_name end`;
        if (aiReady) filters.push(`(${matchedModelName} is null or model_alias.has_ready_revision)`);
      }

      filters.push(`(
        ${exactModel} or
        manuals.search_vector @@ plainto_tsquery('simple', ${textParam}) or
        manuals.title ilike ${likeParam} or
        coalesce(manuals.model_name, '') ilike ${likeParam} or
        coalesce(manuals.summary, '') ilike ${likeParam} or
        coalesce(manufacturers.name, '') ilike ${likeParam} or
        categories.name ilike ${likeParam}
      )`);
    }

    if (categoryId) {
      params.push(categoryId);
      filters.push(categoryManualFilter(`$${params.length}`));
    }

    if (manufacturerId) {
      params.push(manufacturerId);
      filters.push(`manuals.manufacturer_id = $${params.length}`);
    }

    let aiStatus = "'ready'::text";
    let aliasPendingColumn = "";
    if (!aiReady) {
      params.push(pendingRevisionStatuses, pendingManualStatuses);
      const pendingRevisionParam = `$${params.length - 1}::text[]`;
      const pendingManualParam = `$${params.length}::text[]`;
      aliasPendingColumn = `, bool_or(revision.ingestion_status = any(${pendingRevisionParam})) as has_pending_revision`;
      const scopedAliasStatus = searchKey && matchedModelName !== "null::text" ? `
        when ${matchedModelName} is not null then case
          when model_alias.has_ready_revision then 'ready'
          when model_alias.has_pending_revision then 'pending'
          else 'unavailable'
        end` : "";
      aiStatus = `case
        when not (${searchableManual}) then 'unavailable'${scopedAliasStatus}
        when ${hasSearchableRevision} then 'ready'
        when exists (
          select 1 from manual_revisions revision
          where revision.manual_id = manuals.id
            and revision.rights_status = any(${rightsParam})
            and revision.ingestion_status = any(${pendingRevisionParam})
        ) or (manuals.ingestion_status = any(${pendingManualParam}) and not ${hasRevisions}) then 'pending'
        else 'unavailable'
      end`;
    }

    const selectionRequired = `(
      select bool_and(${selectionOnly}) from manual_revisions revision
      where revision.manual_id = manuals.id and ${searchableRevision}
    )`;
    const scopedSelection = searchKey && matchedModelName !== "null::text"
      ? `case when ${matchedModelName} is not null then model_alias.selection_required else ${selectionRequired} end`
      : selectionRequired;
    const aliasJoin = searchKey ? `left join (
      select revision.manual_id, min(applicable.model_name collate "C") as model_name,
        bool_or(${searchableRevision}) as has_ready_revision${aliasPendingColumn},
        bool_and(${selectionOnly}) filter (where ${searchableRevision}) as selection_required
      from manual_applicability applicable
      join manual_revisions revision on revision.id = applicable.revision_id
      where ${modelKeySql("applicable.model_name")} = ${searchKey}
        and revision.rights_status = any(${rightsParam})
      group by revision.manual_id
    ) model_alias on model_alias.manual_id = manuals.id and ${searchableManual}` : "";

    const where = filters.length > 0 ? `where ${filters.join(" and ")}` : "";

    const result = await query<{
      sourceUrl: string | null; pdfUrl: string | null; rightsStatus: string; hasRevisions: boolean;
      aiStatus: "ready" | "pending" | "unavailable"; requiresExplicitSelection: boolean | null;
    }>(
      `
        select
          manuals.id,
          manuals.title,
          manuals.model_name as "modelName",
          ${matchedModelName} as "matchedModelName",
          manuals.language_code as "languageCode",
          manuals.source_url as "sourceUrl",
          manuals.pdf_url as "pdfUrl",
          ${hasRevisions} as "hasRevisions",
          ${aiStatus} as "aiStatus",
          ${scopedSelection} as "requiresExplicitSelection",
          manuals.source_type as "sourceType",
          manuals.ingestion_status as "ingestionStatus",
          manuals.rights_status as "rightsStatus",
          manuals.summary,
          json_build_object(
            'id', categories.id,
            'name', categories.name,
            'slugPath', categories.slug_path
          ) as category,
          case when manufacturers.id is null then null else json_build_object(
            'id', manufacturers.id,
            'name', manufacturers.name,
            'slug', manufacturers.slug
          ) end as manufacturer
        from manuals
        join categories on categories.id = manuals.category_id
        left join manufacturers on manufacturers.id = manuals.manufacturer_id
        ${aliasJoin}
        ${where}
        order by ${matchOrder}manuals.updated_at desc, manuals.title asc, manuals.id asc
        limit $1 offset $2
      `,
      params
    );

    response.json({ data: result.rows.map(({ hasRevisions, ...manual }) => ({
      ...manual,
      requiresExplicitSelection: manual.aiStatus === "ready" && manual.requiresExplicitSelection === true,
      sourceUrl: hasRevisions ? null : publishedManualUrl(manual.sourceUrl, manual.rightsStatus),
      pdfUrl: hasRevisions ? null : publishedManualUrl(manual.pdfUrl, manual.rightsStatus)
    })) });
  })
);

type ManualMetadata = {
  id: string;
  title: string;
  modelName: string | null;
  summary: string | null;
  sourceUrl: string | null;
  pdfUrl: string | null;
  rightsStatus: string;
  ingestionStatus: string;
  category: { id: string; name: string; slugPath: string };
  manufacturer: { id: string; name: string; slug: string } | null;
};

type ManualOverviewRevision = {
  id: string;
  matchedModelName: string | null;
  applicableModels: string[];
  versionLabel: string | null;
  softwareVersion: string | null;
  languageCode: string;
  pageCount: number | null;
  sourceUrl: string | null;
  pdfUrl: string | null;
  attribution: unknown;
  rightsStatus: string;
  ingestionStatus: string;
  hasChunks: boolean;
  questionTopics: string[];
};

async function findManualMetadata(id: string) {
  const result = await query<ManualMetadata>(
    `
        select
          manuals.id,
          manuals.title,
          manuals.model_name as "modelName",
          manuals.normalized_model as "normalizedModel",
          manuals.language_code as "languageCode",
          manuals.source_url as "sourceUrl",
          manuals.pdf_url as "pdfUrl",
          manuals.storage_path as "storagePath",
          manuals.source_type as "sourceType",
          manuals.ingestion_status as "ingestionStatus",
          manuals.rights_status as "rightsStatus",
          manuals.summary,
          manuals.created_at as "createdAt",
          manuals.updated_at as "updatedAt",
          json_build_object(
            'id', categories.id,
            'name', categories.name,
            'slugPath', categories.slug_path
          ) as category,
          case when manufacturers.id is null then null else json_build_object(
            'id', manufacturers.id,
            'name', manufacturers.name,
            'slug', manufacturers.slug,
            'websiteUrl', manufacturers.website_url
          ) end as manufacturer
        from manuals
        join categories on categories.id = manuals.category_id
        left join manufacturers on manufacturers.id = manuals.manufacturer_id
        where manuals.id = $1
    `,
    [id]
  );

  return result.rows[0];
}

function webUrl(value: string | null) {
  if (!value) return null;
  const url = URL.parse(value);
  return url && (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password
    ? url.href
    : null;
}

function publishedManualUrl(value: string | null, rightsStatus: string) {
  return publishedManualRights.includes(rightsStatus) ? webUrl(value) : null;
}

async function findManualModelOptions(manualId: string) {
  const { rows } = await query<{ modelName: string }>(
    `
      select registered.model_name as "modelName"
      from manual_revisions revision
      join manuals on manuals.id = revision.manual_id
      cross join lateral jsonb_array_elements(
        case when jsonb_typeof(revision.metadata -> 'chatModelOptions') = 'array'
          then revision.metadata -> 'chatModelOptions' else '[]'::jsonb end
      ) with ordinality as candidate(value, ordinal)
      join lateral (
        select applicable.model_name
        from manual_applicability applicable
        where applicable.revision_id = revision.id
          and ${modelKeySql("applicable.model_name")} = ${modelKeySql("(candidate.value #>> '{}')")}
        order by (applicable.model_name = (candidate.value #>> '{}')) desc, applicable.model_name collate "C"
        limit 1
      ) registered on true
      where revision.manual_id = $1
        and manuals.rights_status = any($2::text[])
        and ${searchableRevisionFilter("$2::text[]", "$3::text[]")}
        and jsonb_typeof(candidate.value) = 'string'
      order by revision.created_at desc, revision.id asc, candidate.ordinal
    `,
    [manualId, searchableManualRights, searchableRevisionStatuses]
  );

  const options = new Map<string, string>();
  for (const { modelName } of rows) {
    const alias = modelAliasSchema.safeParse(modelName);
    if (!alias.success || !alias.data) continue;
    const key = modelKey(alias.data);
    if (key && !options.has(key)) options.set(key, alias.data);
  }
  return [...options.values()];
}

app.get(
  "/api/manuals/:id/overview",
  asyncHandler(async (request, response) => {
    const id = z.uuid().parse(request.params.id);
    const modelAlias = modelAliasSchema.parse(request.query.modelAlias);
    const manual = await findManualMetadata(id);
    const canSearchManual = searchableManualRights.includes(manual?.rightsStatus ?? "");
    if (!manual || (modelAlias !== undefined && !canSearchManual)) {
      response.status(404).json({ error: "Manual not found" });
      return;
    }

    const { rows } = await query<ManualOverviewRevision>(
      `
        select
          id,
          model_alias.model_name as "matchedModelName",
          array(
            select applicable.model_name from manual_applicability applicable
            where applicable.revision_id = manual_revisions.id and applicable.model_name is not null
          ) as "applicableModels",
          version_label as "versionLabel",
          software_version as "softwareVersion",
          language_code as "languageCode",
          page_count as "pageCount",
          source_url as "sourceUrl",
          pdf_url as "pdfUrl",
          metadata -> 'attribution' as attribution,
          rights_status as "rightsStatus",
          ingestion_status as "ingestionStatus",
          exists (
            select 1 from manual_chunks
            where manual_chunks.manual_id = $1 and manual_chunks.revision_id = manual_revisions.id
          ) as "hasChunks",
          array(
            select distinct_title.title from (
              select btrim(s.title) as title, min(s.ordinal) as position
              from manual_sections s
              join manual_chunks c on c.section_id = s.id and c.revision_id = s.revision_id
              where s.revision_id = manual_revisions.id and c.manual_id = $1
                and c.metadata -> 'quoteVerbatim' = 'true'::jsonb
                and c.content_type in ('overview', 'reference', 'procedure')
                and char_length(btrim(s.title)) between 2 and 52
                and s.title !~ '[[:cntrl:]]|비교|차이'
              group by btrim(s.title)
            ) distinct_title
            order by distinct_title.position, distinct_title.title
            limit 4
          ) as "questionTopics"
        from manual_revisions
        left join lateral (
          select min(applicable.model_name collate "C") as model_name
          from manual_applicability applicable
          where applicable.revision_id = manual_revisions.id
            and ${modelKeySql("applicable.model_name")} = ${modelKeySql("$2")}
        ) model_alias on true
        where manual_id = $1
          and ($2::text is null or (
            manual_revisions.rights_status = any($3::text[])
            and model_alias.model_name is not null
            and exists (
              select 1 from manuals
              where manuals.id = $1 and manuals.rights_status = any($3::text[])
            )
          ))
        order by created_at desc, id asc
      `,
      [id, modelAlias ?? null, searchableManualRights]
    );

    const matchedModelName = rows[0]?.matchedModelName;
    if (modelAlias !== undefined && !matchedModelName) {
      response.status(404).json({ error: "Manual not found" });
      return;
    }

    const revisions = rows.map((revision) => {
      let aiStatus: "ready" | "pending" | "unavailable" = "unavailable";
      if (canSearchManual && searchableManualRights.includes(revision.rightsStatus)) {
        if (revision.hasChunks && searchableRevisionStatuses.includes(revision.ingestionStatus)) {
          aiStatus = "ready";
        } else if (pendingRevisionStatuses.includes(revision.ingestionStatus)) {
          aiStatus = "pending";
        }
      }

      const rights = publishedManualRights.includes(manual.rightsStatus) ? revision.rightsStatus : manual.rightsStatus;
      const primary = modelKey(manual.modelName ?? "");
      const qualified = modelKey(`${manual.manufacturer?.name ?? ""} ${primary}`);
      const aliases = revision.applicableModels ?? [];
      const singleModel = Boolean(primary && aliases.some((name) => modelKey(name) === primary) &&
        aliases.every((name) => [primary, qualified].includes(modelKey(name))));
      return {
        id: revision.id,
        ...(singleModel && aiStatus === "ready" && { singleModel: true }),
        versionLabel: revision.versionLabel,
        softwareVersion: revision.softwareVersion,
        languageCode: revision.languageCode,
        pageCount: revision.pageCount,
        sourceUrl: publishedManualUrl(revision.sourceUrl, rights),
        pdfUrl: publishedManualUrl(revision.pdfUrl, rights),
        attribution: publishedManualRights.includes(rights) ? readManualAttribution(revision.attribution) : null,
        ...(aiStatus === "ready" && publishedManualRights.includes(rights) && revision.questionTopics?.length
          ? { questionTopics: revision.questionTopics } : {}),
        aiStatus
      };
    });

    let aiStatus: "ready" | "pending" | "unavailable" = "unavailable";
    if (revisions.some((revision) => revision.aiStatus === "ready")) {
      aiStatus = "ready";
    } else if (revisions.some((revision) => revision.aiStatus === "pending") ||
      (canSearchManual && revisions.length === 0 && pendingManualStatuses.includes(manual.ingestionStatus))) {
      aiStatus = "pending";
    }

    const modelOptions = canSearchManual && rows.length ? await findManualModelOptions(id) : [];
    response.json({
      data: {
        id: manual.id,
        title: manual.title,
        modelName: manual.modelName,
        ...(matchedModelName && { matchedModelName }),
        summary: manual.summary,
        category: manual.category,
        manufacturer: manual.manufacturer && {
          id: manual.manufacturer.id,
          name: manual.manufacturer.name,
          slug: manual.manufacturer.slug
        },
        // A parent URL can be retained from an older revision with different rights.
        sourceUrl: revisions.length === 0 ? publishedManualUrl(manual.sourceUrl, manual.rightsStatus) : null,
        pdfUrl: revisions.length === 0 ? publishedManualUrl(manual.pdfUrl, manual.rightsStatus) : null,
        modelOptions,
        revisions,
        aiStatus
      }
    });
  })
);

app.get(
  "/api/manuals/:id",
  requireLocalDevelopment,
  asyncHandler(async (request, response) => {
    const manual = await findManualMetadata(String(request.params.id));

    if (!manual) {
      response.status(404).json({ error: "Manual not found" });
      return;
    }

    const pagesResult = await query(
      `
        select
          manual_pages.revision_id as "revisionId",
          manual_pages.page_number as "pageNumber",
          manual_pages.printed_page_label as "printedPageLabel",
          manual_pages.text_content as "textContent",
          manual_pages.is_embeddable as "isEmbeddable",
          manual_pages.layout_metadata as "layoutMetadata"
        from manual_pages
        join manual_revisions
          on manual_revisions.id = manual_pages.revision_id
        where manual_pages.manual_id = $1
        order by manual_revisions.created_at desc, manual_pages.page_number asc
      `,
      [request.params.id]
    );

    const revisionsResult = await query(
      `
        select
          id,
          revision_key as "revisionKey",
          version_label as "versionLabel",
          software_version as "softwareVersion",
          language_code as "languageCode",
          source_url as "sourceUrl",
          pdf_url as "pdfUrl",
          storage_path as "storagePath",
          source_type as "sourceType",
          rights_status as "rightsStatus",
          file_sha256 as "fileSha256",
          file_size_bytes as "fileSizeBytes",
          page_count as "pageCount",
          parser_version as "parserVersion",
          chunker_version as "chunkerVersion",
          ingestion_status as "ingestionStatus",
          embedding_status as "embeddingStatus",
          metadata,
          created_at as "createdAt",
          updated_at as "updatedAt"
        from manual_revisions
        where manual_id = $1
        order by created_at desc
      `,
      [request.params.id]
    );

    const chunksResult = await query(
      `
        select
          id,
          revision_id as "revisionId",
          section_id as "sectionId",
          page_start as "pageStart",
          page_end as "pageEnd",
          chunk_index as "chunkIndex",
          content,
          content_type as "contentType",
          token_count as "tokenCount",
          embedding_model as "embeddingModel",
          embedding_dimensions as "embeddingDimensions",
          metadata
        from manual_chunks
        where manual_id = $1
        order by chunk_index asc
        limit 20
      `,
      [request.params.id]
    );

    response.json({
      data: {
        ...manual,
        revisions: revisionsResult.rows,
        pages: pagesResult.rows,
        chunks: chunksResult.rows
      }
    });
  })
);

const contactRequestSchema = z.object({
  email: z.string().email().optional(),
  subject: z.string().min(1).max(120),
  message: z.string().min(1).max(4000)
});

app.post(
  contactRequestPath,
  asyncHandler(async (request, response) => {
    response.set("Cache-Control", "no-store");
    const body = contactRequestSchema.parse(request.body);
    const requestToken = randomBytes(32).toString("base64url");
    const result = await query(
      `
        insert into contact_requests (email, subject, message, owner_token_hash)
        values ($1, $2, $3, $4)
        returning id, email, subject, message, status, created_at as "createdAt"
      `,
      [body.email ?? null, body.subject, body.message, hashOwnerToken(requestToken)]
    );

    response.status(201).json({ data: { ...result.rows[0], requestToken } });
  })
);

app.delete(
  contactRequestReceiptPath,
  asyncHandler(async (request, response) => {
    response.set("Cache-Control", "no-store");
    const id = z.uuid().safeParse(request.params.id);
    const token = readBearerToken(request.headers.authorization);
    const deleted = id.success && token && await query(
      "delete from contact_requests where id = $1 and owner_token_hash = $2",
      [id.data, hashOwnerToken(token)]
    );
    if (!deleted || deleted.rowCount !== 1) {
      response.status(404).json({ error: "Contact request not found" });
      return;
    }
    response.status(204).end();
  })
);

const requestDetailField = z.string().trim().max(120)
  .refine((value) => !/[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/u.test(value));
const manualRequestSchema = z.object({
  productName: z.string().trim().min(1).max(160),
  manufacturerName: requestDetailField.optional(),
  modelName: requestDetailField.optional(),
  requesterEmail: z.string().email().optional(),
  note: z.string().max(2000).optional()
});

const manualRequestDetailsSchema = z.strictObject({
  manufacturerName: requestDetailField.min(1).optional(),
  modelName: requestDetailField.min(1).optional()
}).refine(({ manufacturerName, modelName }) => manufacturerName !== undefined || modelName !== undefined);

app.post(
  manualRequestPath,
  asyncHandler(async (request, response) => {
    response.set("Cache-Control", "no-store");
    const body = manualRequestSchema.parse(request.body);
    const requestToken = randomBytes(32).toString("base64url");
    const result = await query(
      `
        insert into manual_requests (
          product_name,
          manufacturer_name,
          model_name,
          requester_email,
          note,
          owner_token_hash
        )
        values ($1, $2, $3, $4, $5, $6)
        returning
          id,
          product_name as "productName",
          manufacturer_name as "manufacturerName",
          model_name as "modelName",
          requester_email as "requesterEmail",
          note,
          status,
          created_at as "createdAt"
      `,
      [
        body.productName,
        body.manufacturerName || null,
        body.modelName || null,
        body.requesterEmail ?? null,
        body.note ?? null,
        hashOwnerToken(requestToken)
      ]
    );

    response.status(201).json({ data: { ...result.rows[0], requestToken } });
  })
);

async function readOwnedManualRequest(request: Request) {
  const id = z.uuid().safeParse(request.params.id);
  const token = readBearerToken(request.headers.authorization);
  const receipt = id.success && token ? await readManualRequestReceipt(id.data) : undefined;
  return receipt && token && ownerTokenMatches(receipt.ownerTokenHash, token) ? { receipt, token } : undefined;
}

app.get(
  manualRequestStatusPath,
  asyncHandler(async (request, response) => {
    response.set("Cache-Control", "no-store");
    const owned = await readOwnedManualRequest(request);
    if (!owned) {
      response.status(404).json({ error: "Manual request not found" });
      return;
    }

    const { id: requestId, productName, manufacturerName, modelName, status, createdAt, manualId, revisionId, modelAlias } = owned.receipt;
    const manual = status === "added" && manualId && revisionId
      ? { manualId, revisionId, ...(modelAlias && { modelAlias }) }
      : null;
    response.json({ data: { id: requestId, productName, manufacturerName, modelName, status, createdAt, manual } });
  })
);

app.patch(
  manualRequestStatusPath,
  asyncHandler(async (request, response) => {
    response.set("Cache-Control", "no-store");
    const owned = await readOwnedManualRequest(request);
    if (!owned) {
      response.status(404).json({ error: "Manual request not found" });
      return;
    }
    if (owned.receipt.status !== "open" && owned.receipt.status !== "searching") {
      response.status(409).json({ error: "Manual request is closed" });
      return;
    }

    const details = manualRequestDetailsSchema.parse(request.body);
    // The conditional update also checks ownership and status after a concurrent operator action.
    const updated = await updateManualRequestDetails(owned.receipt.id, hashOwnerToken(owned.token), details);
    if (!updated) {
      response.status(409).json({ error: "Manual request is closed" });
      return;
    }
    response.json({ data: { ...updated, manual: null } });
  })
);

app.delete(
  manualRequestStatusPath,
  asyncHandler(async (request, response) => {
    response.set("Cache-Control", "no-store");
    const id = z.uuid().safeParse(request.params.id);
    const token = readBearerToken(request.headers.authorization);
    const deleted = id.success && token && await query(
      "delete from manual_requests where id = $1 and owner_token_hash = $2",
      [id.data, hashOwnerToken(token)]
    );
    if (!deleted || deleted.rowCount !== 1) {
      response.status(404).json({ error: "Manual request not found" });
      return;
    }
    response.status(204).end();
  })
);

const createChatSessionSchema = z.object({
  title: z.string().max(120).optional(),
  clientId: z.string().max(120).optional()
});

app.post(
  "/api/chat/sessions",
  requireLocalDevelopment,
  asyncHandler(async (request, response) => {
    const body = createChatSessionSchema.parse(request.body);
    const result = await query(
      `
        insert into chat_sessions (title, client_id)
        values ($1, $2)
        returning id, title, client_id as "clientId", created_at as "createdAt"
      `,
      [body.title ?? null, body.clientId ?? null]
    );

    response.status(201).json({ data: result.rows[0] });
  })
);

app.get(
  "/api/chat/sessions/:id/messages",
  requireLocalDevelopment,
  asyncHandler(async (request, response) => {
    const result = await query(
      `
        select id, role, content, citations, created_at as "createdAt"
        from chat_messages
        where session_id = $1
        order by created_at asc
      `,
      [request.params.id]
    );

    response.json({ data: result.rows });
  })
);

const createChatMessageSchema = z.object({
  role: z.enum(["user", "assistant", "system"]).default("user"),
  content: z.string().min(1).max(12000),
  citations: z.array(z.unknown()).default([])
});

app.post(
  "/api/chat/sessions/:id/messages",
  requireLocalDevelopment,
  asyncHandler(async (request, response) => {
    const body = createChatMessageSchema.parse(request.body);
    const result = await query(
      `
        insert into chat_messages (session_id, role, content, citations)
        values ($1, $2, $3, $4::jsonb)
        returning id, session_id as "sessionId", role, content, citations, created_at as "createdAt"
      `,
      [request.params.id, body.role, body.content, JSON.stringify(body.citations)]
    );

    response.status(201).json({ data: result.rows[0] });
  })
);

const maxRagEvidence = 10;
const defaultRagEvidenceLimit = 5;

const ragSearchSchema = z.object({
  question: z.string().min(1).max(12000),
  externalAiConsent: z.boolean().optional(),
  limit: z.number().int().min(1).max(maxRagEvidence).optional(),
  manualId: z.string().uuid().optional(),
  revisionId: z.string().uuid().optional()
});

function filterSupportedContacts(request: NonNullable<ReturnType<typeof explicitSupportEvidenceRequest>>, evidence: RagEvidence[]) {
  const relevant = evidence.filter(({ content }) => matchesSupportEvidence(request, content));
  const byRevision = new Map<string, RagEvidence[]>();
  for (const item of relevant) {
    const group = byRevision.get(item.revisionId) ?? [];
    group.push(item);
    byRevision.set(item.revisionId, group);
  }
  const covered = new Set([...byRevision].filter(([, items]) => coversSupportEvidence(request, items.map(({ content }) => content))).map(([revisionId]) => revisionId));
  return relevant.filter(({ revisionId }) => covered.has(revisionId));
}

app.post(
  ragSearchPath,
  asyncHandler(async (request, response) => {
    const body = ragSearchSchema.parse(request.body);
    const scope = {
      manualId: body.manualId,
      revisionId: body.revisionId,
      resolveModelContext: true,
      allowExternalAi: body.externalAiConsent === true
    };
    const requestedEvidence = explicitEvidenceRequest(body.question);
    const waterRequest = explicitEvidenceRequest(body.question, true);
    const needsTargetedEvidence = requestedEvidence?.errorCodes || requestedEvidence?.supplyCurrent || waterRequest?.waterSafety || waterRequest?.chemicalWaterSafety || requestedEvidence?.initialWaterTreatment || waterRequest?.priorityDisinfection || requestedEvidence?.certification || requestedEvidence?.flowMeasurement || requestedEvidence?.spin || requestedEvidence?.sensorBoundary || requestedEvidence?.safetyTopics?.length || requestedEvidence?.versions;
    const retrievalLimit = needsTargetedEvidence ? maxRagEvidence : body.limit ?? defaultRagEvidenceLimit;
    const { evidence: retrieved, modelAlias, sharedModelComparison, comparisonScope } = await retrieveRagEvidence(body.question, retrievalLimit, scope);
    let { evidence } = await filterNumberedModelEvidence(body.question, retrieved, scope, modelAlias);
    const explicitRequest = evidence.some((item) => item.categorySlugPath === "appliances/water-purifier") ? waterRequest : requestedEvidence;
    if (explicitRequest && needsTargetedEvidence) {
      evidence = evidence.filter((item) => matchesExplicitEvidenceRequest(explicitRequest, item.content));
    }
    const support = !catalogComparison(body.question) ? explicitSupportEvidenceRequest(body.question) : undefined;
    if (support) evidence = filterSupportedContacts(support, evidence);
    const limit = body.limit ?? defaultRagEvidenceLimit;
    if (sharedModelComparison) {
      const shared = planSharedModelEvidence(catalogComparison(body.question), evidence, await findEvidenceModels(evidence), sharedModelComparison);
      evidence = shared?.evidence.slice(0, limit) ?? [];
      if (shared && !shared.coversBothModels(evidence)) evidence = [];
    } else {
      evidence = comparisonScope?.aspects && evidence.length > limit ? [] : evidence.slice(0, limit);
      if (comparisonScope?.revisions.some((group) => !evidence.some(({ revisionId }) => group.includes(revisionId)))) evidence = [];
    }

    if (support) evidence = filterSupportedContacts(support, evidence);
    response.json({
      data: {
        query: body.question,
        evidence: evidence.map(({ localOnly, quoteVerbatim, ...item }) => item)
      }
    });
  })
);

app.get("/api/chat/processing", (_request, response) => {
  response.set("Cache-Control", "no-store");
  response.json({ data: { externalAi: isEmbeddingConfigured() || isGenerationConfigured() } });
});

const askSchema = z.object({
  externalAiConsent: z.boolean().optional(),
  sessionId: z.string().uuid().optional(),
  categoryId: z.string().uuid().optional(),
  question: z.string().min(1).max(12000),
  clientId: z.string().max(120).optional(),
  manualId: z.string().uuid().optional(),
  revisionId: z.string().uuid().optional(),
  modelAlias: modelAliasSchema
}).refine(({ modelAlias, manualId }) => modelAlias === undefined || manualId !== undefined, {
  path: ["manualId"],
  message: "manualId is required when modelAlias is provided"
});

async function findManualAliasRevisions(manualId: string, modelAlias: string, revisionId?: string) {
  const { rows } = await query<{ id: string }>(`
    select distinct revision.id
    from manual_applicability applicable
    join manual_revisions revision on revision.id = applicable.revision_id
    join manuals on manuals.id = revision.manual_id
    where manuals.id = $1
      and ${modelKeySql("applicable.model_name")} = ${modelKeySql("$2")}
      and ($3::uuid is null or revision.id = $3)
      and manuals.rights_status = any($4::text[])
      and ${searchableRevisionFilter("$4::text[]", "$5::text[]")}
  `, [manualId, modelAlias, revisionId ?? null, searchableManualRights, searchableRevisionStatuses]);
  return rows.map(({ id }) => id);
}

async function findEvidenceModels(evidence: readonly { revisionId: string }[], modelAlias?: string) {
  const revisionIds = [...new Set(evidence.map(({ revisionId }) => revisionId))];
  if (!revisionIds.length) return new Map<string, string[]>();
  if (modelAlias) return new Map(revisionIds.map((revisionId) => [revisionId, [modelAlias]]));

  const { rows } = await query<{ revisionId: string; applicableModels: string[] }>(`
    select revision.id as "revisionId", array_agg(distinct applicable.model_name) as "applicableModels"
    from manual_applicability applicable
    join manual_revisions revision on revision.id = applicable.revision_id
    join manuals on manuals.id = revision.manual_id
    where revision.id = any($1::uuid[])
      and applicable.model_name is not null
      and manuals.rights_status = any($2::text[])
      and ${searchableRevisionFilter("$2::text[]", "$3::text[]")}
    group by revision.id
  `, [revisionIds, searchableManualRights, searchableRevisionStatuses]);
  return new Map(rows.map(({ revisionId, applicableModels }) => [revisionId, applicableModels]));
}

async function filterNumberedModelEvidence(question: string, retrieved: RagEvidence[], scope: RagSearchOptions, modelAlias?: string) {
  let evidence = retrieved.filter(({ categorySlugPath }) =>
    !(categorySlugPath === "appliances/coffee-machine" && /찻잎|티\s*백/u.test(question)) &&
    !(categorySlugPath === "appliances/tea-machine" && /원두|커피\s*가루/u.test(question)));
  let compatibilityGrounded = false;
  const namedModels = [...new Set(retrieved.flatMap(({ modelName }) => modelName ? [modelName] : []))];
  if (modelAlias) namedModels.push(modelAlias);
  if (hasUnregisteredNumberedFamilyRequest(question, namedModels)) {
    const applicable = await findEvidenceModels(retrieved);
    const registered = [...namedModels, ...[...applicable.values()].flat()];
    if (hasUnregisteredNumberedFamilyRequest(question, registered)) {
      const candidateAlias = modelAlias ?? (namedModels.length === 1 ? namedModels[0] : undefined);
      const selectedAlias = scope.manualId && scope.revisionId && candidateAlias && applicable.get(scope.revisionId)?.some((alias) => modelKey(alias) === modelKey(candidateAlias));
      const reference = selectedAlias && candidateAlias ? scopedCompatibilityReference(question, candidateAlias, registered) : undefined;
      const anchors = reference ? extractSearchTerms(reference.topic, stripSearchTermParticle)
        .map((term) => term.replace(/^([가-힣]{2,})[와과]$/u, "$1"))
        .filter((term) => term.length > 1 && !/^(?:에서|기본|기존|그대로|써도|되나|되나요|되죠|되는지|돼요|사용해도|수신돼|수신되나요|함께|같이|호환|가능|가능한가요|가능한지|값[은는이가을를]?|compatible|compatibility|reuse|work|works|use|still|old|existing|previous|default|also)$/iu.test(term)) : [];
      evidence = reference && anchors.length ? retrieved.filter((item) => item.revisionId === scope.revisionId &&
        hasCompatibilityReferenceEvidence(reference, item.content) && anchors.every((term) => modelKey(item.content).includes(term))) : [];
      compatibilityGrounded = evidence.length > 0;
    }
  }
  const transferModel = transferredBatteryModel(question);
  if (transferModel && evidence.length) {
    const applicable = await findEvidenceModels(evidence);
    evidence = evidence.filter((item) =>
      [item.modelName, ...(applicable.get(item.revisionId) ?? [])].some((alias) => alias && modelKey(alias) === transferModel));
  }
  if (!compatibilityGrounded && evidence.length && (scope.manualId || scope.revisionId || modelAlias) && hasUnregisteredProcedureTarget(question, namedModels)) {
    const applicable = await findEvidenceModels(evidence);
    evidence = evidence.filter((item) => !hasUnregisteredProcedureTarget(question,
      [item.modelName, modelAlias, ...(applicable.get(item.revisionId) ?? [])].filter((name): name is string => Boolean(name))));
  }
  return { evidence, compatibilityGrounded };
}

app.post(
  chatAskPath,
  asyncHandler(async (request, response) => {
    response.set("Cache-Control", "no-store");
    const body = askSchema.parse(request.body);
    let sessionId = body.sessionId;
    if (sessionId && !await ownsChatSession(sessionId, request.headers.authorization)) {
      response.status(404).json({ error: "Chat session not found" });
      return;
    }

    const previousQuestions = sessionId && ((!body.manualId && !body.revisionId) || (body.revisionId && !body.modelAlias))
      ? await readRecentChatQuestions(sessionId)
      : [];
    const revisionIds = body.modelAlias && body.manualId
      ? await findManualAliasRevisions(body.manualId, body.modelAlias, body.revisionId)
      : undefined;
    const comparison = catalogComparison(body.question);
    const sharedRequest = comparison?.numberedModelGroups.length === 2 && comparison.versions.size <= 1 ? comparison : undefined;
    const targets = comparison ? [] : connectionTargets(body.question);
    const requestedEvidence = !comparison ? explicitEvidenceRequest(body.question) : undefined;
    const waterRequest = !comparison ? explicitEvidenceRequest(body.question, true) : undefined;
    const limit = comparison || targets.length || requestedEvidence || waterRequest?.waterSafety || waterRequest?.chemicalWaterSafety || waterRequest?.priorityDisinfection ? maxRagEvidence : defaultRagEvidenceLimit;
    const { evidence: retrieved, modelAlias, previousQuestion, comparisonScope, sharedModelComparison } = await retrieveRagEvidence(body.question, limit, {
      allowExternalAi: body.externalAiConsent === true,
      categoryId: body.manualId || body.revisionId ? undefined : body.categoryId,
      manualId: body.manualId,
      revisionId: body.revisionId,
      revisionIds,
      modelAlias: body.modelAlias,
      resolveModelContext: true
    }, previousQuestions);
    let { evidence, compatibilityGrounded } = await filterNumberedModelEvidence(body.question, retrieved, body, modelAlias);
    const explicitRequest = !sharedModelComparison ? (evidence.some((item) => item.categorySlugPath === "appliances/water-purifier") ? waterRequest : requestedEvidence) : undefined;
    if (explicitRequest) evidence = evidence.filter((item) => matchesExplicitEvidenceRequest(explicitRequest, item.content));
    const support = !comparison && !sharedModelComparison ? explicitSupportEvidenceRequest(body.question) : undefined;
    if (support) evidence = filterSupportedContacts(support, evidence);
    const comparisonRevisions = comparisonScope?.revisions;
    const matchingEvidence = targets.length && !compatibilityGrounded ? filterConnectionEvidence(targets, evidence, await findEvidenceModels(evidence, body.modelAlias && modelAlias)) : evidence;
    const plan = comparisonRevisions
      ? { evidence, comparisonRevisions }
      : planChatEvidence(comparison, comparison ? matchingEvidence : matchingEvidence.slice(0, defaultRagEvidenceLimit), body.manualId);
    const comparedRevisions = plan.comparisonRevisions;
    let selectedEvidence = comparedRevisions
      ? comparisonScope?.aspects ? plan.evidence : selectCatalogComparisonEvidence(comparedRevisions, plan.evidence ?? [], defaultRagEvidenceLimit)
      : plan.evidence?.slice(0, defaultRagEvidenceLimit);
    const coversSupport = support && ((items: RagEvidence[]) => filterSupportedContacts(support, items).length > 0);
    if (coversSupport && selectedEvidence && !coversSupport(selectedEvidence)) selectedEvidence = [];
    const coversCatalogComparison = comparedRevisions && ((items: RagEvidence[]) => comparedRevisions.every((revisions) =>
      items.some(({ revisionId }) => revisions.includes(revisionId))));
    const sharedComparison = sharedModelComparison || (!coversCatalogComparison && sharedRequest && !selectedEvidence?.length)
      ? planSharedModelEvidence(comparison, evidence, await findEvidenceModels(evidence), sharedModelComparison) : undefined;
    const copy = getChatAnswerCopy(body.question);
    const compareEditions = Boolean(comparedRevisions && comparison && comparison.versions.size > 1);
    const selectFallbackEvidence = comparisonScope && !comparisonScope.aspects && (comparisonScope.aliases || compareEditions)
      ? (excerpts: RagEvidence[]) => compactCatalogComparisonFallback(excerpts, comparisonScope.revisions, comparisonScope.aliases, comparisonScope.topicTerms)
      : undefined;
    const ragResponse = reportsBatterySwelling(body.question) ? {
      ...insufficientEvidence,
      answer: copy.swollenBattery
    } : plan.clarification && !sharedComparison && !sharedModelComparison ? {
      ...insufficientEvidence,
      answer: copy.choose,
      clarification: plan.clarification
    } : await buildRagAnswer(body.question, sharedModelComparison ? sharedComparison?.evidence ?? [] : sharedComparison?.evidence ?? selectedEvidence ?? [], copy, {
      allowExternalAi: body.externalAiConsent === true,
      previousQuestion, modelAlias, coversBothModels: coversCatalogComparison ?? sharedComparison?.coversBothModels ?? coversSupport,
      selectFallbackEvidence, verbatimComparison: compatibilityGrounded || Boolean(explicitRequest || support) || compareEditions || Boolean(sharedModelComparison || comparisonScope?.aspects)
    });

    const citedRevisionId = ragResponse.citations[0]?.revisionId;
    const isComparison = ragResponse.answerStatus === "answered" && Boolean(comparison || comparisonRevisions || sharedComparison);
    const resolvedModelAlias = !isComparison && modelAlias && citedRevisionId && ragResponse.answerStatus === "answered" &&
      ragResponse.citations.every(({ revisionId }) => revisionId === citedRevisionId) &&
      (await findEvidenceModels(ragResponse.citations)).get(citedRevisionId)?.find((alias) => modelKey(alias) === modelKey(modelAlias));

    let sessionToken: string | undefined;
    if (!sessionId) {
      const session = await createChatSession(body.clientId);
      sessionId = session.id;
      sessionToken = session.token;
    }

    const userMessage = await insertChatMessage(sessionId, "user", body.question, []);
    const assistantMessage = userMessage && await insertChatMessage(sessionId, "assistant", ragResponse.answer, ragResponse.citations);
    if (!assistantMessage) {
      response.status(404).json({ error: "Chat session not found" });
      return;
    }

    response.status(201).json({
      data: {
        sessionId,
        ...(sessionToken && { sessionToken }),
        assistantMessageId: assistantMessage.id,
        ...ragResponse,
        ...(isComparison && { isComparison }),
        ...(resolvedModelAlias && { resolvedModelAlias }),
        messages: [userMessage, assistantMessage]
      }
    });
  })
);

app.delete(
  chatSessionPath,
  asyncHandler(async (request, response) => {
    response.set("Cache-Control", "no-store");
    const id = z.uuid().parse(request.params.id);
    const token = readBearerToken(request.headers.authorization);
    const deleted = token && await query(
      "delete from chat_sessions where id = $1 and owner_token_hash = $2",
      [id, hashOwnerToken(token)]
    );
    if (!deleted || deleted.rowCount !== 1) {
      response.status(404).json({ error: "Chat session not found" });
      return;
    }
    response.status(204).end();
  })
);

const chatAnswerReportSchema = z.strictObject({
  sessionId: z.string().uuid(),
  messageId: z.string().uuid(),
  reason: z.enum(["incorrect", "unsafe", "offensive", "other"]),
  detail: z.string().trim().max(500).optional()
});

app.post(
  chatAnswerReportPath,
  asyncHandler(async (request, response) => {
    response.set("Cache-Control", "no-store");
    const { sessionId, messageId, reason, detail } = chatAnswerReportSchema.parse(request.body);
    const token = readBearerToken(request.headers.authorization);
    if (!token || !await ownsChatSession(sessionId, request.headers.authorization)) {
      response.status(404).json({ error: "Answer not found" });
      return;
    }

    // A repeated request returns the original report, including during concurrent submissions.
    const { rows: [report] } = await query<{ id: string; createdAt: Date }>(`
      insert into chat_answer_reports (message_id, reason, detail)
      select message.id, $3, $4
        from chat_messages message
        join chat_sessions session on session.id = message.session_id
        where session.id = $1 and message.id = $2 and message.role = 'assistant'
          and session.owner_token_hash = $5
      on conflict (message_id) do update set message_id = excluded.message_id
      returning id, created_at as "createdAt"
    `, [sessionId, messageId, reason, detail || null, hashOwnerToken(token)]).catch(handleDeletedChat);

    if (!report) {
      response.status(404).json({ error: "Answer not found" });
      return;
    }
    response.status(201).json({ data: { ...report, status: "received" } });
  })
);

function hashOwnerToken(token: string) {
  return createHash("sha256").update(token).digest();
}

function readBearerToken(authorization?: string) {
  return authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/i)?.[1];
}

function ownerTokenMatches(storedHash: Buffer | null | undefined, token: string) {
  const tokenHash = hashOwnerToken(token);
  return Buffer.isBuffer(storedHash) && storedHash.length === tokenHash.length && timingSafeEqual(storedHash, tokenHash);
}

async function ownsChatSession(sessionId: string, authorization?: string) {
  const token = readBearerToken(authorization);
  if (!token) return false;

  const { rows } = await query<{ owner_token_hash: Buffer | null }>(
    "select owner_token_hash from chat_sessions where id = $1",
    [sessionId]
  );
  return ownerTokenMatches(rows[0]?.owner_token_hash, token);
}

async function readRecentChatQuestions(sessionId: string) {
  const { rows } = await query<{ content: string }>(`
    select content from chat_messages
    where session_id = $1 and role = 'user'
    order by created_at desc, id desc
    limit 8
  `, [sessionId]);
  return rows.map((row) => row.content);
}

async function createChatSession(clientId?: string) {
  const token = randomBytes(32).toString("base64url");
  const result = await query<{ id: string }>(
    `
      insert into chat_sessions (title, client_id, owner_token_hash)
      values ($1, $2, $3)
      returning id
    `,
    ["새 설명서 질문", clientId ?? null, hashOwnerToken(token)]
  );

  return { id: result.rows[0].id, token };
}

// A session may disappear between authorization and the message or report insert.
function handleDeletedChat(error: unknown) {
  if (error instanceof Error && "code" in error && error.code === "23503") return { rows: [] };
  throw error;
}

async function insertChatMessage(
  sessionId: string,
  role: "user" | "assistant" | "system",
  content: string,
  citations: readonly unknown[]
) {
  const result = await query(
    `
      insert into chat_messages (session_id, role, content, citations)
      values ($1, $2, $3, $4::jsonb)
      returning id, session_id as "sessionId", role, content, citations, created_at as "createdAt"
    `,
    [sessionId, role, content, JSON.stringify(citations)]
  ).catch(handleDeletedChat);

  return result.rows[0];
}

app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
  if (error instanceof z.ZodError) {
    response.status(400).json({
      error: "Invalid request",
      issues: error.issues
    });
    return;
  }

  console.error(error);
  response.status(500).json({
    error: "Internal server error"
  });
});

const server = app.listen(env.port, () => {
  console.log(`Seraph backend listening on http://localhost:${env.port}`);
});

let isShuttingDown = false;

async function shutdown(signal: "SIGINT" | "SIGTERM") {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  console.log(`${signal} received. Shutting down Seraph backend.`);

  const forceExitTimer = setTimeout(() => {
    console.error("Graceful shutdown timed out.");
    process.exit(1);
  }, 10_000);
  forceExitTimer.unref();

  server.close(async (error) => {
    try {
      await closePool();
    } finally {
      clearTimeout(forceExitTimer);

      if (error) {
        console.error(error);
        process.exit(1);
      }

      process.exit(0);
    }
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
