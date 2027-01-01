import assert from "node:assert/strict";
import { test } from "node:test";

import AsyncStorage from "@react-native-async-storage/async-storage";
import { API_URL } from "./api.ts";
import { listSavedManuals, matchesSavedManual, savedManualKey, savedManualLabel, setSavedManual } from "./savedManuals.ts";

const asyncStorage = AsyncStorage.default ?? AsyncStorage;
const key = `@seraph/saved-manuals/${encodeURIComponent(API_URL)}`;
const otherKey = `@seraph/saved-manuals/${encodeURIComponent("https://other.example.test")}`;
const manual = (index, overrides = {}) => ({
  manualId: `abcdef00-1111-2222-3333-${String(index).padStart(12, "0")}`, label: `제품 ${index}`, ...overrides
});

function fixture(t, entries = []) {
  const storage = new Map(entries);
  t.mock.method(asyncStorage, "getItem", async (key) => storage.get(key) ?? null);
  t.mock.method(asyncStorage, "setItem", async (key, value) => { storage.set(key, value); });
  return storage;
}

test("saving the same model twice is idempotent, while distinct aliases remain independent", async (t) => {
  const storage = fixture(t, [[otherKey, JSON.stringify([manual(9)])]]);
  const base = manual(1);
  const alias = manual(1, { modelAlias: "Pico 2 W", label: "Pico 2 W" });
  await setSavedManual(base, true);
  await setSavedManual(alias, true);
  await setSavedManual({ ...alias, manualId: alias.manualId.toUpperCase(), modelAlias: " pico 2 w " }, true);
  assert.equal((await listSavedManuals()).length, 2);
  assert.equal(savedManualKey(alias), savedManualKey((await listSavedManuals())[0]));
  await setSavedManual(alias, false);
  assert.deepEqual(await listSavedManuals(), [base]);
  assert.deepEqual(JSON.parse(storage.get(otherKey)), [manual(9)]);
});

test("a confirmed single-model edition recognizes old alias bookmarks but keeps other editions", async (t) => {
  const base = manual(1);
  const old = { ...base, revisionId: manual(2).manualId, modelAlias: "SXCO-56" };
  const other = { ...old, revisionId: manual(3).manualId };
  const current = { ...base, revisionId: old.revisionId, singleModel: true };
  fixture(t, [[key, JSON.stringify([old, other, base])]]);
  assert.equal(matchesSavedManual(current, old), true);
  assert.equal(matchesSavedManual(current, other), false);
  assert.equal(matchesSavedManual(current, base), false);
  assert.equal(matchesSavedManual({ ...current, singleModel: false }, old), false);
  await setSavedManual(current, true);
  assert.deepEqual(await listSavedManuals(), [{ ...base, revisionId: old.revisionId }, other, base]);
  await setSavedManual(current, false);
  assert.deepEqual(await listSavedManuals(), [other, base]);
});

test("editions coexist with legacy product bookmarks and only the selected edition is removed", async (t) => {
  const base = manual(1, { modelAlias: "Pico 2 W" });
  const first = { ...base, revisionId: manual(2).manualId };
  const second = { ...base, revisionId: manual(3).manualId };
  fixture(t, [[key, JSON.stringify([base, { ...base, revisionId: "" }])]]);
  await setSavedManual({ ...first, revisionId: first.revisionId.toUpperCase() }, true);
  await setSavedManual(second, true);
  assert.deepEqual(await listSavedManuals(), [second, first, base]);
  await setSavedManual(first, false);
  assert.deepEqual(await listSavedManuals(), [second, base]);
  await assert.rejects(setSavedManual({ ...base, revisionId: null }, true), /Invalid saved manual/);
});

test("long edition labels retain the model and edition suffix without splitting emoji", async (t) => {
  fixture(t);
  const label = savedManualLabel("제품\n" + "가".repeat(200), "📘".repeat(200) + " · 판본 2");
  assert.ok(label.length <= 512);
  assert.ok(label.isWellFormed());
  assert.match(label, /^제품 .*판본 2$/u);
  const item = manual(1, { label, revisionId: manual(2).manualId });
  await setSavedManual(item, true);
  assert.deepEqual(await listSavedManuals(), [item]);
});

test("malformed records are ignored and only bookmark metadata is persisted", async (t) => {
  const good = manual(1, { modelAlias: "  500+  ", sessionToken: "SECRET", question: "private" });
  const storage = fixture(t, [[key, JSON.stringify([null, manual(2, { modelAlias: [] }), manual(3, { manualId: "bad" }), good, good])]]);
  assert.deepEqual(await listSavedManuals(), [manual(1, { modelAlias: "500+" })]);
  await setSavedManual(good, true);
  assert.doesNotMatch(storage.get(key), /SECRET|private|sessionToken/);
  storage.set(key, "{bad JSON");
  assert.deepEqual(await listSavedManuals(), []);
  await assert.rejects(setSavedManual(manual(2, { label: "\ninvalid" }), true), /Invalid saved manual/);
});

test("queued reads and writes keep concurrent saves and deletes consistent", async (t) => {
  const storage = fixture(t);
  await Promise.all([setSavedManual(manual(1), true), setSavedManual(manual(2), true), setSavedManual(manual(1), false)]);
  assert.deepEqual(await listSavedManuals(), [manual(2)]);
  t.mock.method(asyncStorage, "setItem", async () => { throw new Error("Write unavailable"); });
  await assert.rejects(setSavedManual(manual(2), false), /Write unavailable/);
  assert.deepEqual(JSON.parse(storage.get(key)), [manual(2)]);
  t.mock.method(asyncStorage, "getItem", async () => { throw new Error("Read unavailable"); });
  await assert.rejects(listSavedManuals(), /Read unavailable/);
});
