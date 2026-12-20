import AsyncStorage from "@react-native-async-storage/async-storage";

import { API_URL, parseManualModelAlias } from "./api";

export type RecentManual = {
  manualId: string;
  revisionId: string;
  modelAlias?: string;
  label: string;
};

const storageKey = `@seraph/recent-manuals/${encodeURIComponent(API_URL)}`;
const limit = 5;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const controlCharacters = /[\u0000-\u001f\u007f]/u;

function readManual(value: unknown): RecentManual | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const { manualId, revisionId, modelAlias, label } = value as Record<string, unknown>;
  if (typeof manualId !== "string" || !uuid.test(manualId) ||
      typeof revisionId !== "string" || !uuid.test(revisionId) ||
      typeof label !== "string" || !label.trim() || label.length > 512 || controlCharacters.test(label) ||
      (modelAlias !== undefined && (typeof modelAlias !== "string" || controlCharacters.test(modelAlias)))) return null;
  const alias = parseManualModelAlias(modelAlias);
  if (alias === null) return null;
  return { manualId: manualId.toLowerCase(), revisionId: revisionId.toLowerCase(), ...(alias ? { modelAlias: alias } : {}), label: label.trim() };
}

function sameScope(left: RecentManual, right: RecentManual) {
  return left.manualId === right.manualId && left.revisionId === right.revisionId && left.modelAlias === right.modelAlias;
}

async function readStoredManuals(): Promise<RecentManual[]> {
  const stored = await AsyncStorage.getItem(storageKey);
  if (!stored) return [];
  let values: unknown;
  try { values = JSON.parse(stored); } catch { return []; }
  if (!Array.isArray(values)) return [];

  const manuals: RecentManual[] = [];
  for (const value of values) {
    const manual = readManual(value);
    if (manual && !manuals.some((item) => sameScope(item, manual))) manuals.push(manual);
    if (manuals.length === limit) break;
  }
  return manuals;
}

// Serialize local read-modify-write operations, including clearing, within this app instance.
let pending: Promise<void> = Promise.resolve();
function withStorage<T>(operation: () => Promise<T>): Promise<T> {
  const next = pending.then(operation);
  pending = next.then(() => undefined, () => undefined);
  return next;
}

export async function listRecentManuals(): Promise<RecentManual[]> {
  return withStorage(readStoredManuals);
}

export async function rememberRecentManual(manual: RecentManual): Promise<RecentManual[]> {
  const item = readManual(manual);
  if (!item) throw new Error("Invalid recent manual");
  return withStorage(async () => {
    const stored = await readStoredManuals();
    const manuals = [item, ...stored.filter((entry) => !sameScope(entry, item))].slice(0, limit);
    await AsyncStorage.setItem(storageKey, JSON.stringify(manuals));
    return manuals;
  });
}

export async function clearRecentManuals(): Promise<void> {
  return withStorage(() => AsyncStorage.removeItem(storageKey));
}
