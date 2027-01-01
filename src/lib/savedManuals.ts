import AsyncStorage from "@react-native-async-storage/async-storage";

import { API_URL, modelIdentity, parseManualModelAlias } from "./api";

export type SavedManual = {
  manualId: string;
  modelAlias?: string;
  revisionId?: string;
  singleModel?: boolean;
  label: string;
};

const storageKey = `@seraph/saved-manuals/${encodeURIComponent(API_URL)}`;
const maxLabelLength = 512;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

export function savedManualLabel(title: string, edition?: string) {
  const label = (edition ? `${title} · ${edition}` : title).replace(/[\u0000-\u001f\u007f]+/gu, " ").trim();
  if (label.length <= maxLabelLength) return label;
  // Keep the product name and the edition suffix, including the disambiguating number.
  const head = label.slice(0, maxLabelLength - 41).replace(/[\uD800-\uDBFF]$/u, "");
  const tail = label.slice(-40).replace(/^[\uDC00-\uDFFF]/u, "");
  return `${head}…${tail}`;
}

function readManual(value: unknown): SavedManual | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const { manualId, modelAlias, revisionId, label } = value as Record<string, unknown>;
  if (typeof manualId !== "string" || !uuid.test(manualId) || typeof label !== "string" ||
      (revisionId !== undefined && (typeof revisionId !== "string" || !uuid.test(revisionId))) ||
      !label.trim() || label.length > maxLabelLength || /[\u0000-\u001f\u007f]/u.test(label) ||
      (modelAlias !== undefined && typeof modelAlias !== "string")) return null;
  const alias = parseManualModelAlias(modelAlias);
  if (alias === null) return null;
  return {
    manualId: manualId.toLowerCase(),
    ...(alias ? { modelAlias: alias } : {}),
    ...(typeof revisionId === "string" ? { revisionId: revisionId.toLowerCase() } : {}),
    label: label.trim()
  };
}

export function savedManualKey(manual: Pick<SavedManual, "manualId" | "modelAlias" | "revisionId">) {
  return JSON.stringify([manual.manualId.toLowerCase(), modelIdentity(manual.modelAlias ?? ""), manual.revisionId?.toLowerCase()]);
}

export function matchesSavedManual(manual: SavedManual, stored: SavedManual) {
  if (manual.singleModel && manual.revisionId) {
    return manual.manualId.toLowerCase() === stored.manualId.toLowerCase() &&
      manual.revisionId.toLowerCase() === stored.revisionId?.toLowerCase();
  }
  return savedManualKey(manual) === savedManualKey(stored);
}

async function readStoredManuals() {
  const stored = await AsyncStorage.getItem(storageKey);
  if (!stored) return [];
  let values: unknown;
  try { values = JSON.parse(stored); } catch { return []; }
  if (!Array.isArray(values)) return [];

  const manuals = new Map<string, SavedManual>();
  for (const value of values) {
    const manual = readManual(value);
    if (manual && !manuals.has(savedManualKey(manual))) manuals.set(savedManualKey(manual), manual);
  }
  return [...manuals.values()];
}

let pending: Promise<void> = Promise.resolve();
function withStorage<T>(operation: () => Promise<T>): Promise<T> {
  const next = pending.then(operation);
  pending = next.then(() => undefined, () => undefined);
  return next;
}

export function listSavedManuals() {
  return withStorage(readStoredManuals);
}

export async function setSavedManual(manual: SavedManual, saved: boolean) {
  const item = readManual(manual);
  if (!item) throw new Error("Invalid saved manual");
  return withStorage(async () => {
    const stored = await readStoredManuals();
    const remaining = stored.filter((entry) => !matchesSavedManual(manual, entry));
    const manuals = saved ? [item, ...remaining] : remaining;
    await AsyncStorage.setItem(storageKey, JSON.stringify(manuals));
    return manuals;
  });
}
