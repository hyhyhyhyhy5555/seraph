import AsyncStorage from "@react-native-async-storage/async-storage";

import { API_URL, ApiError, parseManualModelAlias } from "./api";

export const manualRequestLimits = { productName: 160, manufacturerName: 120, modelName: 120 };

const requestUrl = `${API_URL}/api/manual-requests`;
const receiptPrefix = `@seraph/manual-request/${encodeURIComponent(API_URL)}/`;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const receiptToken = /^[A-Za-z0-9_-]{43}$/;

export type ManualRequestReceipt = {
  id: string;
  requestToken: string;
  productName: string;
  createdAt: string;
};

export type ManualRequestStatus = {
  status: "open" | "searching" | "added" | "rejected";
  manufacturerName: string | null;
  modelName: string | null;
  manual: { manualId: string; revisionId: string; modelAlias?: string } | null;
};

export type ManualRequestDetails = { manufacturerName?: string; modelName?: string };

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

export function parseManualRequestId(value: unknown) {
  return typeof value === "string" && uuid.test(value) ? value.toLowerCase() : undefined;
}

function readReceipt(value: unknown): ManualRequestReceipt | null {
  const item = asRecord(value);
  const id = parseManualRequestId(item?.id);
  if (!item || !id) return null;
  const { requestToken, productName, createdAt } = item;
  if (typeof requestToken !== "string" || !receiptToken.test(requestToken) ||
      typeof productName !== "string" || !productName.trim() || productName.length > manualRequestLimits.productName ||
      typeof createdAt !== "string" || !Number.isFinite(Date.parse(createdAt))) return null;
  return { id, requestToken, productName, createdAt };
}

function readManualTarget(value: unknown): ManualRequestStatus["manual"] {
  const item = asRecord(value);
  if (!item) return null;
  const manualId = parseManualRequestId(item.manualId);
  const revisionId = parseManualRequestId(item.revisionId);
  if (!manualId || !revisionId || (item.modelAlias !== undefined && typeof item.modelAlias !== "string")) return null;
  const modelAlias = parseManualModelAlias(item.modelAlias);
  if (modelAlias === null) return null;
  return { manualId, revisionId, ...(modelAlias ? { modelAlias } : {}) };
}

export function getManualRequestPrefill(value?: string | string[], maxLength = manualRequestLimits.productName) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]+/g, " ").trim().slice(0, maxLength)
    .replace(/[\ud800-\udfff]$/u, "");
}

export function manualRequestParams(query?: string, category?: string, manufacturer?: string) {
  const search = getManualRequestPrefill(query);
  const product = getManualRequestPrefill(category);
  const manufacturerName = getManualRequestPrefill(manufacturer, manualRequestLimits.manufacturerName);
  const modelName = search.length <= manualRequestLimits.modelName &&
    /^[a-z0-9][a-z0-9._+-]*$/iu.test(search) && /\d/u.test(search) && /[a-z+]/iu.test(search) ? search : undefined;
  const productName = modelName && product ? product : search || product;
  return {
    ...(productName && { productName }),
    ...(manufacturerName && { manufacturerName }),
    ...(modelName && { modelName })
  };
}

export async function submitManualRequest({ productName, manufacturerName, modelName }: {
  productName: string;
  manufacturerName: string;
  modelName: string;
}) {
  const name = productName.trim();
  const response = await fetch(requestUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      productName: name,
      manufacturerName: manufacturerName.trim() || undefined,
      modelName: modelName.trim() || undefined
    })
  });
  if (!response.ok) throw ApiError.fromResponse(response, "설명서 요청을 보내지 못했습니다.");

  const payload: unknown = await response.json().catch(() => null);
  const data = asRecord(asRecord(payload)?.data);
  if (!data) return null;
  return readReceipt({
    id: data.id,
    requestToken: data.requestToken,
    productName: name,
    createdAt: data.createdAt
  });
}

export async function saveManualRequestReceipt(receipt: ManualRequestReceipt) {
  await AsyncStorage.setItem(`${receiptPrefix}${receipt.id}`, JSON.stringify(receipt));
  return receipt.id;
}

export async function deleteManualRequest(receipt: ManualRequestReceipt, signal: AbortSignal) {
  const response = await fetch(`${requestUrl}/${receipt.id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${receipt.requestToken}` },
    cache: "no-store",
    signal
  });
  if (response.status !== 204) throw ApiError.fromResponse(response, "요청 삭제를 확인하지 못했습니다.");
}

export async function removeManualRequestReceipt(receipt: ManualRequestReceipt) {
  await AsyncStorage.removeItem(`${receiptPrefix}${receipt.id}`);
}

export async function listManualRequestReceipts(): Promise<ManualRequestReceipt[]> {
  const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(receiptPrefix));
  if (!keys.length) return [];

  const receipts = (await AsyncStorage.multiGet(keys)).flatMap(([key, value]) => {
    if (!value) return [];
    try {
      const receipt = readReceipt(JSON.parse(value));
      return receipt && key === `${receiptPrefix}${receipt.id}` ? [receipt] : [];
    } catch {
      return [];
    }
  });
  return receipts.sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));
}

export async function getManualRequestStatus(receipt: ManualRequestReceipt, signal?: AbortSignal): Promise<ManualRequestStatus> {
  const response = await fetch(`${requestUrl}/${receipt.id}`, {
    headers: { Authorization: `Bearer ${receipt.requestToken}` },
    cache: "no-store",
    signal
  });
  if (!response.ok) throw ApiError.fromResponse(response, "요청 상태를 불러오지 못했습니다.");
  return readRequestStatus(await response.json(), receipt);
}

export async function updateManualRequestDetails(receipt: ManualRequestReceipt, details: ManualRequestDetails, signal?: AbortSignal): Promise<ManualRequestStatus> {
  const manufacturerName = details.manufacturerName?.trim() || undefined;
  const modelName = details.modelName?.trim() || undefined;
  if ((!manufacturerName && !modelName) || (manufacturerName?.length ?? 0) > manualRequestLimits.manufacturerName ||
      (modelName?.length ?? 0) > manualRequestLimits.modelName) throw new Error("Invalid manual request details");

  const response = await fetch(`${requestUrl}/${receipt.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${receipt.requestToken}` },
    body: JSON.stringify({ manufacturerName, modelName }),
    cache: "no-store",
    signal
  });
  if (!response.ok) throw ApiError.fromResponse(response, "제품 정보를 저장하지 못했습니다.");
  return readRequestStatus(await response.json(), receipt);
}

function readRequestStatus(payload: unknown, receipt: ManualRequestReceipt): ManualRequestStatus {
  const data = asRecord(asRecord(payload)?.data);
  const status = data?.status;
  if (!data || parseManualRequestId(data.id) !== receipt.id ||
      (status !== "open" && status !== "searching" && status !== "added" && status !== "rejected")) {
    throw new Error("Invalid manual request status");
  }
  return {
    status,
    manufacturerName: typeof data.manufacturerName === "string" ? data.manufacturerName : null,
    modelName: typeof data.modelName === "string" ? data.modelName : null,
    manual: status === "added" ? readManualTarget(data.manual) : null
  };
}
