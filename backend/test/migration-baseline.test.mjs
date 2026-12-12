import assert from "node:assert/strict";
import { test } from "node:test";
import { assertLegacyBaseline, hasLegacyObjects } from "../src/migrationBaseline.ts";

const baseline009 = { missingCore: [], has010: false, valid010: false, has011: false, valid011: false };
const baseline010 = { ...baseline009, has010: true, valid010: true };
const baseline011 = { ...baseline010, has011: true, valid011: true };

function readOnlyClient(...resultRows) {
  return {
    async query(sql) {
      assert.match(sql.trim(), /^(select|with) /);
      assert.ok(resultRows.length, "unexpected catalog query");
      return { rows: [resultRows.shift()] };
    }
  };
}

test("detects existing user-owned public objects", async () => {
  for (const legacy of [false, true]) {
    assert.equal(await hasLegacyObjects(readOnlyClient({ legacy })), legacy);
  }
});

test("accepts each supported legacy boundary after validating seeded roots", async () => {
  for (const [version, schema] of [[9, baseline009], [10, baseline010], [11, baseline011]]) {
    await assertLegacyBaseline(readOnlyClient(schema, { ready: true }), version);
  }
});

test("rejects an unsupported, partial, or inaccurate baseline before reading seed data", async () => {
  await assert.rejects(assertLegacyBaseline(readOnlyClient(), 8), /supported through/);
  await assert.rejects(
    assertLegacyBaseline(readOnlyClient({ ...baseline009, missingCore: ["manual_chunks.embedding"] }), 9),
    /manual_chunks\.embedding/
  );

  for (const [version, schema, boundary] of [
    [9, baseline010, /010 baseline boundary/],
    [9, { ...baseline009, has010: true }, /010 baseline boundary/],
    [10, baseline009, /010 baseline boundary/],
    [11, { ...baseline011, valid010: false }, /010 baseline boundary/],
    [10, { ...baseline010, has011: true }, /011 baseline boundary/],
    [11, { ...baseline011, valid011: false }, /011 baseline boundary/],
    [11, baseline010, /011 baseline boundary/]
  ]) {
    await assert.rejects(assertLegacyBaseline(readOnlyClient(schema), version), boundary);
  }
});

test("rejects a database missing the original category roots", async () => {
  await assert.rejects(assertLegacyBaseline(readOnlyClient(baseline009, { ready: false }), 9), /four original category roots/);
});
