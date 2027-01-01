import AsyncStorage from "@react-native-async-storage/async-storage";

import { API_URL, ApiError } from "./api";

export type RequestReceipt = { id: string; requestToken: string; createdAt: string };

export function parseRequestId(value: unknown) {
  return typeof value === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value)
    ? value.toLowerCase() : undefined;
}

export function readRequestReceipt(value: unknown): RequestReceipt | null {
  if (!value || typeof value !== "object") return null;
  const { id, requestToken, createdAt } = value as Partial<RequestReceipt>;
  const parsedId = parseRequestId(id);
  if (!parsedId || typeof requestToken !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(requestToken) ||
      typeof createdAt !== "string" || !Number.isFinite(Date.parse(createdAt))) return null;
  return { id: parsedId, requestToken, createdAt };
}

export function requestReceipts<T extends RequestReceipt>(kind: "manual" | "contact", parse: (value: unknown) => T | null) {
  const prefix = `@seraph/${kind}-request/${encodeURIComponent(API_URL)}/`;
  const url = `${API_URL}/api/${kind}-requests`;

  async function save(receipt: T) {
    await AsyncStorage.setItem(prefix + receipt.id, JSON.stringify(receipt));
    return receipt.id;
  }

  async function list() {
    const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(prefix));
    if (!keys.length) return [];
    const receipts = (await AsyncStorage.multiGet(keys)).flatMap(([key, value]) => {
      if (!value) return [];
      try {
        const receipt = parse(JSON.parse(value));
        return receipt && key === prefix + receipt.id ? [receipt] : [];
      } catch {
        return [];
      }
    });
    return receipts.sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));
  }

  async function deleteRemote(receipt: T, signal?: AbortSignal) {
    const response = await fetch(`${url}/${receipt.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${receipt.requestToken}` },
      cache: "no-store",
      signal
    });
    if (response.status !== 204) throw ApiError.fromResponse(response, "요청 삭제를 확인하지 못했습니다.");
  }

  return { url, list, save, deleteRemote, remove: (receipt: T) => AsyncStorage.removeItem(prefix + receipt.id) };
}
