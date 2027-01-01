import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

const { pool } = require("../src/db.ts");
const { parseManualSources, registerManualSources } = require("../src/importers/registerManualSources.ts");

const source = { name: "Official guide", baseUrl: "https://manuals.example.invalid", ownerName: "Guide maker" };
const second = { name: "Second guide", baseUrl: "https://manuals.example.invalid/series#model-a" };

test("source file parsing keeps literal URLs and rejects conflicting input or pre-approved rights", () => {
  assert.deepEqual(parseManualSources(`\n${JSON.stringify(source)}\n\n${JSON.stringify(second)}`), [source, second]);
  for (const invalid of [
    [source, { ...second, name: source.name }],
    [source, { ...second, baseUrl: source.baseUrl }],
    [{ ...source, rightsStatus: "licensed" }],
    [{ ...source, baseUrl: "https://reader:password@manuals.example.invalid/guides" }],
    [{ ...source, baseUrl: "https:manuals.example.invalid" }]
  ]) assert.throws(() => parseManualSources(JSON.stringify(invalid)));
});

function mockDatabase(t, selectRows, insertRows = () => []) {
  const calls = [];
  const client = {
    async query(sql, params) {
      const statement = sql.trim();
      calls.push({ statement, params });
      if (statement.startsWith("select")) return { rows: selectRows(params) };
      if (statement.startsWith("insert")) return { rows: insertRows(params) };
      return { rows: [] };
    },
    release() { calls.push({ statement: "release" }); }
  };
  t.mock.method(pool, "connect", async () => client);
  return calls;
}

const approved = { ...source, id: "existing-source", rightsStatus: "licensed", importPolicy: "licensed_full_text" };

test("the source preview only reads and reports existing rights in input order", async (t) => {
  const calls = mockDatabase(t, ([name]) => name === source.name ? [approved] : []);
  const result = await registerManualSources([second, source]);
  assert.equal(result.mode, "preview");
  assert.deepEqual(result.sources, [
    { ...second, action: "would_create", id: null, ownerName: null, rightsStatus: "needs_permission", importPolicy: "metadata_only" },
    { ...approved, action: "existing" }
  ]);
  assert.match(calls[0].statement, /read only$/);
  assert.ok(calls.slice(1, -2).every(({ statement }) => statement.startsWith("select")));
  assert.deepEqual(calls.slice(-2).map(({ statement }) => statement), ["commit", "release"]);
});

test("an identity conflict rolls back earlier registrations in the batch", async (t) => {
  const newSource = { ...second, name: "A new guide" };
  const conflict = { ...source, ownerName: "Different maker" };
  const calls = mockDatabase(t, () => [approved], ([name]) => name === newSource.name ? [{ ...newSource, id: "new-id" }] : []);
  await assert.rejects(registerManualSources([newSource, conflict], true), /소스 항목 2.*충돌/);
  assert.ok(calls[1].statement.startsWith("insert"));
  assert.ok(calls[2].statement.startsWith("insert"));
  assert.ok(calls[3].statement.startsWith("select"));
  assert.deepEqual(calls.slice(-2).map(({ statement }) => statement), ["rollback", "release"]);
});
