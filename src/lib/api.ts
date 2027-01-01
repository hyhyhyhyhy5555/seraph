export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000";

export type ChatAnswerStatus = "answered" | "insufficient_evidence";
export type ChatAnswerReportReason = "incorrect" | "unsafe" | "offensive" | "other";

export type ChatManualOption = {
  manualId: string;
  revisionId: string;
  title: string;
  modelName: string | null;
  versionLabel: string | null;
  softwareVersion: string | null;
};

export type ChatClarification = { options: ChatManualOption[] };

export type ManualAttribution = {
  creator: string;
  licenseName: string;
  licenseUrl: string;
  notice?: string;
};

export type RagCitation = {
  chunkId: string;
  manualId: string;
  revisionId?: string;
  title: string;
  versionLabel?: string | null;
  softwareVersion?: string | null;
  manufacturerName: string | null;
  modelName: string | null;
  categoryName: string;
  categorySlugPath: string;
  pageStart: number | null;
  pageEnd: number | null;
  sectionTitle?: string | null;
  sectionUrl?: string | null;
  sourceUrl: string | null;
  pdfUrl: string | null;
  pdfPageUrl?: string | null;
  pdfEvidencePage?: number | null;
  score: number;
  excerpt: string;
  attribution?: ManualAttribution | null;
};

type AskResponse = {
  data: {
    sessionId: string;
    sessionToken?: string;
    assistantMessageId?: string;
    answer: string;
    answerStatus?: ChatAnswerStatus;
    citations: RagCitation[];
    isComparison?: true;
    resolvedModelAlias?: string;
    clarification?: ChatClarification;
  };
};

export async function askManualQuestion({ sessionToken, ...params }: {
  question: string;
  categoryId?: string;
  externalAiConsent?: boolean;
  sessionId?: string;
  sessionToken?: string;
  manualId?: string;
  revisionId?: string;
  modelAlias?: string;
}) {
  const response = await fetch(`${API_URL}/api/chat/ask`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(params.sessionId && sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {})
    },
    body: JSON.stringify(params)
  });

  if (!response.ok) {
    throw ApiError.fromResponse(response, "RAG 질문 요청에 실패했습니다.");
  }

  const payload = (await response.json()) as AskResponse;
  return payload.data;
}

export async function deleteChatSession(sessionId: string, sessionToken: string) {
  const response = await fetch(`${API_URL}/api/chat/sessions/${encodeURIComponent(sessionId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${sessionToken}` }
  });
  if (response.status !== 204) throw ApiError.fromResponse(response, "대화 삭제를 확인하지 못했습니다.");
}

export async function reportChatAnswer({ sessionToken, signal, ...params }: {
  sessionId: string;
  sessionToken: string;
  messageId: string;
  reason: ChatAnswerReportReason;
  detail?: string;
  signal?: AbortSignal;
}) {
  const response = await fetch(`${API_URL}/api/chat/answer-reports`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${sessionToken}`
    },
    body: JSON.stringify(params),
    signal
  });
  if (!response.ok) throw ApiError.fromResponse(response, "답변 신고에 실패했습니다.");
  const payload = (await response.json()) as { data: { id: string; status: "received"; createdAt: string } };
  return payload.data;
}

export type Category = {
  id: string;
  parentId?: string | null;
  depth?: number;
  slug?: string;
  name: string;
  slugPath: string;
  description?: string | null;
  sortOrder?: number;
  manualCount: number;
  aiReadyCount?: number;
  selectionOnlyCount?: number;
  children: Category[];
};

export type ManualManufacturerFacets = {
  total: number;
  manufacturers: { id: string; name: string; count: number }[];
};

export type ManualAiStatus = "ready" | "pending" | "unavailable";

export type ManualSummary = {
  id: string;
  title: string;
  modelName: string | null;
  matchedModelName?: string | null;
  languageCode?: string | null;
  sourceUrl?: string | null;
  pdfUrl?: string | null;
  sourceType?: string | null;
  ingestionStatus?: string | null;
  rightsStatus?: string | null;
  aiStatus?: ManualAiStatus;
  requiresExplicitSelection?: boolean;
  summary?: string | null;
  category: { id: string; name: string; slugPath: string };
  manufacturer: { id: string; name: string; slug: string } | null;
};

export type ManualOverviewRevision = {
  id: string;
  singleModel?: boolean;
  versionLabel: string | null;
  softwareVersion: string | null;
  languageCode: string;
  pageCount: number | null;
  sourceUrl: string | null;
  pdfUrl: string | null;
  attribution?: ManualAttribution | null;
  questionTopics?: string[];
  aiStatus: ManualAiStatus;
};

export type ManualOverview = Pick<ManualSummary, "id" | "title" | "modelName" | "matchedModelName" | "category" | "manufacturer"> & {
  summary: string | null;
  sourceUrl: string | null;
  pdfUrl: string | null;
  aiStatus: ManualAiStatus;
  modelOptions?: string[];
  revisions: ManualOverviewRevision[];
};

export type LibraryStats = {
  manualCount: number;
  aiReadyCount?: number;
  chunkCount: number;
  embeddedChunkCount: number;
  categoryCount: number;
};

export class ApiError extends Error {
  constructor(public readonly status: number, message: string, public readonly retryAfterSeconds?: number) {
    super(message);
  }

  static fromResponse(response: Response, message: string) {
    const retryAfter = response.status === 429 ? response.headers.get("Retry-After") : null;
    const seconds = retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) : NaN;
    return new ApiError(response.status, message, Number.isSafeInteger(seconds) ? seconds : undefined);
  }
}

async function getData<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, { signal });
  if (!response.ok) throw new ApiError(response.status, await response.text());
  const payload = (await response.json()) as { data: T };
  return payload.data;
}

export function getCategories(signal?: AbortSignal) {
  return getData<Category[]>("/api/categories", signal);
}

export function getChatProcessing(signal?: AbortSignal) {
  return getData<{ externalAi: boolean }>("/api/chat/processing", signal);
}

export function getManualManufacturerFacets(categoryId: string, signal?: AbortSignal) {
  const query = new URLSearchParams({ categoryId });
  return getData<ManualManufacturerFacets>(`/api/manuals/manufacturer-facets?${query}`, signal);
}

export function parseManualModelAlias(value?: string | string[]) {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || /[\u0000-\u001f\u007f]/u.test(value)) return null;
  const alias = value.trim();
  return alias.length > 0 && alias.length <= 160 ? alias : null;
}

export function modelIdentity(value: string) {
  return value.normalize("NFKC").replace(/[\u2010\u2011]/g, "-").trim().replace(/\s+/gu, " ").toLowerCase();
}

export async function getManualOverview(id: string, signal?: AbortSignal, modelAlias?: string): Promise<ManualOverview> {
  const query = modelAlias === undefined ? "" : `?modelAlias=${encodeURIComponent(modelAlias)}`;
  const manual = await getData<ManualOverview>(`/api/manuals/${encodeURIComponent(id)}/overview${query}`, signal);
  if (modelAlias !== undefined && (typeof manual.matchedModelName !== "string" ||
    modelIdentity(manual.matchedModelName) !== modelIdentity(modelAlias))) {
    throw new ApiError(404, "설명서 모델을 확인할 수 없습니다.");
  }
  return manual;
}

export function searchDbManuals(params: {
  q?: string;
  categoryId?: string;
  manufacturerId?: string;
  limit?: number;
  offset?: number;
  aiReady?: boolean;
} = {}, signal?: AbortSignal) {
  const searchParams = new URLSearchParams();
  if (params.q?.trim()) searchParams.set("q", params.q.trim());
  if (params.categoryId) searchParams.set("categoryId", params.categoryId);
  if (params.manufacturerId) searchParams.set("manufacturerId", params.manufacturerId);
  if (params.offset !== undefined) searchParams.set("offset", String(params.offset));
  if (params.aiReady) searchParams.set("aiReady", "true");
  searchParams.set("limit", String(params.limit ?? 60));
  return getData<ManualSummary[]>(`/api/manuals?${searchParams.toString()}`, signal);
}

export function getLibraryStats() {
  return getData<LibraryStats>("/api/library-stats");
}
