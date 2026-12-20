import assert from "node:assert/strict";
import { test } from "node:test";

import AsyncStorage from "@react-native-async-storage/async-storage";
import { API_URL } from "./api.ts";
import { clearRecentManuals, listRecentManuals, rememberRecentManual } from "./recentManuals.ts";

const asyncStorage = AsyncStorage.default ?? AsyncStorage;
const key = `@seraph/recent-manuals/${encodeURIComponent(API_URL)}`;
const otherKey = `@seraph/recent-manuals/${encodeURIComponent("https://other.example.test")}`;
const uuid = (index) => `abcdef00-1111-2222-3333-${String(index).padStart(12, "0")}`;
const manual = (index, overrides = {}) => ({
  manualId: uuid(index), revisionId: uuid(99), label: `제품 ${index}`, ...overrides
});

function fixture(t, entries = []) {
  const storage = new Map(entries);
  t.mock.method(asyncStorage, "getItem", async (key) => storage.get(key) ?? null);
  t.mock.method(asyncStorage, "setItem", async (key, value) => { storage.set(key, value); });
  t.mock.method(asyncStorage, "removeItem", async (key) => { storage.delete(key); });
  return storage;
}

test("keeps a maximum of five newest distinct scopes and moves reused scopes to the front", async (t) => {
  const storage = fixture(t, [[otherKey, JSON.stringify([manual(98)])]]);
  assert.deepEqual(await listRecentManuals(), []);
  for (let i = 0; i < 6; i++) await rememberRecentManual(manual(i));
  assert.deepEqual(await listRecentManuals(), [5, 4, 3, 2, 1].map((index) => manual(index)));
  const revised = manual(2, { label: "  최신 이름  " });
  assert.deepEqual(await rememberRecentManual(revised), [manual(2, { label: "최신 이름" }), ...[5, 4, 3, 1].map((index) => manual(index))]);
  const aliased = manual(2, { modelAlias: "500+" });
  const anotherEdition = manual(2, { revisionId: uuid(111) });
  await rememberRecentManual(aliased);
  await rememberRecentManual(anotherEdition);
  assert.deepEqual(await listRecentManuals(), [anotherEdition, aliased, manual(2, { label: "최신 이름" }), manual(5), manual(4)]);
  await clearRecentManuals();
  assert.deepEqual(await listRecentManuals(), []);
  assert.equal(storage.has(key), false);
  assert.deepEqual(JSON.parse(storage.get(otherKey)), [manual(98)]);
});

test("ignores malformed storage entries and projects only validated metadata", async (t) => {
  const storage = fixture(t);
  storage.set(key, "{bad JSON");
  assert.deepEqual(await listRecentManuals(), []);
  storage.set(key, JSON.stringify({ recent: [manual(1)] }));
  assert.deepEqual(await listRecentManuals(), []);
  const good = manual(1, { modelAlias: "500+", sessionToken: "SECRET", question: "private" });
  storage.set(key, JSON.stringify([null, manual(2, { revisionId: "bad" }), manual(3, { modelAlias: [] }), manual(4, { label: "\n bad" }), good, good]));
  assert.deepEqual(await listRecentManuals(), [manual(1, { modelAlias: "500+" })]);
  const safe = manual(2, { modelAlias: "Alias", manualId: uuid(2).toUpperCase() });
  await rememberRecentManual({ ...safe, modelAlias: " Alias ", question: "private question" });
  assert.deepEqual(await listRecentManuals(), [manual(2, { modelAlias: "Alias" }), manual(1, { modelAlias: "500+" })]);
  assert.doesNotMatch(storage.get(key), /SECRET|private|sessionToken|question/);
  for (const bad of [manual(1, { label: "" }), manual(1, { label: "a".repeat(513) }), manual(1, { modelAlias: " " }), manual(1, { modelAlias: "a".repeat(161) }), manual(1, { manualId: "x" })]) {
    await assert.rejects(rememberRecentManual(bad), /Invalid recent manual/);
  }
  assert.equal((await listRecentManuals()).length, 2);
});

test("serializes overlapping saves and clearing, and recovers after I/O errors", async (t) => {
  const storage = fixture(t);
  let firstWrite = true;
  t.mock.method(asyncStorage, "setItem", async (key, value) => {
    if (firstWrite) {
      firstWrite = false;
      throw new Error("Storage unavailable");
    }
    await new Promise((resolve) => setImmediate(resolve));
    storage.set(key, value);
  });
  await assert.rejects(rememberRecentManual(manual(1)), /Storage unavailable/);
  await Promise.all([rememberRecentManual(manual(2)), rememberRecentManual(manual(3)), rememberRecentManual(manual(4))]);
  assert.deepEqual(await listRecentManuals(), [4, 3, 2].map((index) => manual(index)));
  await Promise.all([rememberRecentManual(manual(5)), clearRecentManuals(), rememberRecentManual(manual(6))]);
  assert.deepEqual(await listRecentManuals(), [manual(6)]);
  t.mock.method(asyncStorage, "getItem", async () => { throw new Error("Read unavailable"); });
  await assert.rejects(listRecentManuals(), /Read unavailable/);
  await assert.rejects(rememberRecentManual(manual(7)), /Read unavailable/);
});
