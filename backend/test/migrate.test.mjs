import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const require = createRequire(import.meta.url);
const pgPath = require.resolve("pg");
const fixturePassword = "test-password-do-not-log";
const migrationUrl = `postgresql://fixture:${fixturePassword}@127.0.0.1:1/fixture`;
const first = "001_create_first.sql";
const second = "002_create_second.sql";
const fixtureSql = {
  [first]: "CREATE TABLE sample_first(id integer);\r\n",
  [second]: "CREATE TABLE sample_second(id integer);\n"
};

const preload = String.raw`
  const assert = require("node:assert/strict");
  const { writeFileSync } = require("node:fs");
  const { Client } = require(${JSON.stringify(pgPath)});
  const { options, tracePath } = JSON.parse(process.env.SERAPH_MIGRATION_TEST_FIXTURE);
  const events = [];
  let entries = options.applied || [];
  let changes = null;
  let connected = false;
  process.on("exit", () => writeFileSync(tracePath, JSON.stringify({ events, entries })));

  const Module = require("node:module");
  const load = Module._load;
  Module._load = function (request, ...args) {
    if (/^\.\/migrationBaseline(?:\.js)?$/.test(request)) {
      return {
        hasLegacyObjects: async () => Boolean(options.legacy),
        assertLegacyBaseline: async (_client, version) => {
          events.push(["inspectBaseline", version]);
          if (options.rejectBaseline) throw new Error("Fixture legacy schema is incomplete.");
        }
      };
    }
    return load.call(this, request, ...args);
  };

  Client.prototype.connect = async function () {
    events.push(["connect"]);
    assert.equal(connected, false);
    connected = true;
    assert.equal(this.connectionParameters.database, "fixture");
    assert.equal(this.connectionParameters.user, "fixture");
    if (options.requireSsl) assert.ok(this.connectionParameters.ssl);
    if (options.failConnect) {
      const error = new Error("Fixture connection rejected " + process.env.MIGRATION_DATABASE_URL);
      error.code = "28P01";
      throw error;
    }
  };

  Client.prototype.end = async function () {
    events.push(["end"]);
    connected = false;
  };

  Client.prototype.query = async function (statement, values = []) {
    assert.equal(connected, true);
    if (typeof statement !== "string") {
      values = statement.values || [];
      statement = statement.text;
    }
    const sql = statement.trim().toLowerCase().replace(/\s+/g, " ");
    const result = (rows = []) => ({ rows, rowCount: rows.length });
    if (sql.includes("pg_try_advisory_lock(")) {
      events.push(["lock"]);
      return result([{ locked: !options.busy }]);
    }
    if (sql.includes("pg_advisory_unlock(")) return result([{ unlocked: true }]);
    if (/^set (?:local )?search_path\b/.test(sql)) return result();
    if (sql.includes("to_regclass('public.schema_migrations')")) return result([{ present: entries.length > 0 }]);
    if (sql.startsWith("create table") && sql.includes("schema_migrations")) {
      assert.ok(changes, "The ledger must be created in a transaction");
      events.push(["createLedger"]);
      return result();
    }
    if (sql.startsWith("select") && sql.includes("from public.schema_migrations")) {
      return result(entries.map(entry => ({ ...entry, applied_at: new Date(entry.applied_at ?? "2026-12-12T00:00:00.000Z") })));
    }
    if (/^create (?:or replace )?function/.test(sql) && sql.includes("pg_temp")) return result();
    if (sql === "begin") {
      assert.equal(changes, null);
      changes = [];
      events.push(["begin"]);
      return result();
    }
    if (sql === "commit") {
      assert.ok(changes);
      entries = [...entries, ...changes];
      changes = null;
      events.push(["commit"]);
      return result();
    }
    if (sql === "rollback") {
      assert.ok(changes);
      changes = null;
      events.push(["rollback"]);
      return result();
    }
    if (sql.startsWith("select") && sql.includes("pg_temp.") && values.length === 1) {
      assert.ok(changes, "Migration SQL must run in a transaction");
      events.push(["sql", values[0]]);
      if (values[0].includes("invalid_fixture_sql")) throw new Error("Fixture statement failed.");
      return result();
    }
    if (sql.startsWith("insert into public.schema_migrations")) {
      assert.ok(changes, "Ledger writes must run in a transaction");
      const [version, filename, checksum, adopted = false] = values;
      changes.push({ version, filename, checksum, adopted });
      events.push(["record", version]);
      return result();
    }
    assert.fail("Unexpected SQL in fixture: " + sql);
  };
`;

function checksum(content) {
  return createHash("sha256").update(content).digest("hex");
}

function runCli(t, { files = fixtureSql, options = {}, args = [], url = migrationUrl } = {}) {
  const directory = mkdtempSync(join(tmpdir(), "seraph-migrate-test-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const source = join(directory, "backend", "src");
  const migrations = join(directory, "db", "migrations");
  mkdirSync(source, { recursive: true });
  mkdirSync(migrations, { recursive: true });
  symlinkSync(join(root, "node_modules"), join(directory, "node_modules"), "dir");
  const entry = join(source, "migrate.ts");
  copyFileSync(join(root, "backend", "src", "migrate.ts"), entry);
  for (const [filename, content] of Object.entries(files)) writeFileSync(join(migrations, filename), content);

  const tracePath = join(directory, "trace.json");
  const preloadPath = join(directory, "fake-pg.cjs");
  writeFileSync(preloadPath, preload);
  const result = spawnSync(process.execPath, ["--require", preloadPath, "--import", "tsx", entry, ...args], {
    cwd: directory,
    env: {
      PATH: process.env.PATH,
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://app:ambient-password@127.0.0.1:1/other-db",
      MIGRATION_DATABASE_URL: url,
      SERAPH_MIGRATION_TEST_FIXTURE: JSON.stringify({ tracePath, options })
    },
    encoding: "utf8",
    timeout: 8_000
  });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  return { ...result, ...JSON.parse(readFileSync(tracePath, "utf8")) };
}

test("migration CLI requires an explicit database target instead of inheriting the application's connection", (t) => {
  const result = runCli(t, { url: "" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /MIGRATION_DATABASE_URL/);
  assert.deepEqual(result.events, []);
});

test("migration CLI rejects query options that override the target or credentials before connecting", async (t) => {
  const querySecret = "test-query-value-do-not-log";
  for (const [name, key] of [
    ["host", "host"],
    ["encoded mixed-case user", "%55s%45r"],
    ["port", "port"],
    ["password", "password"],
    ["database", "database"],
    ["dbname", "dbname"]
  ]) {
    await t.test(name, (subtest) => {
      const result = runCli(subtest, { url: `${migrationUrl}?${key}=${querySecret}` });
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /MIGRATION_DATABASE_URL must specify its target and credentials in the URL authority and path/);
      for (const output of [result.stdout, result.stderr]) {
        assert.ok(!output.includes(fixturePassword));
        assert.ok(!output.includes(querySecret));
      }
      assert.deepEqual(result.events, []);
    });
  }
});

test("migration CLI keeps sslmode when the URL target is explicit", (t) => {
  const result = runCli(t, { url: `${migrationUrl}?sslmode=verify-full`, options: { requireSsl: true } });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.events[0], ["connect"]);
  assert.equal(result.entries.length, 2);
});

test("migration CLI leaves credentials out of connection failures", (t) => {
  const result = runCli(t, { options: { failConnect: true } });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /SQLSTATE 28P01/);
  for (const output of [result.stdout, result.stderr]) {
    assert.ok(!output.includes(fixturePassword));
    assert.ok(!output.includes(migrationUrl));
  }
  assert.deepEqual(result.events, [["connect"], ["end"]]);
});

test("migration CLI rejects invalid, duplicate or missing file versions before using the database", async (t) => {
  for (const [name, invalid] of [
    ["invalid filename", "02_wrong.sql"],
    ["duplicate version", "001_also_first.sql"],
    ["missing version", "003_skips_second.sql"]
  ]) {
    await t.test(name, (subtest) => {
      const result = runCli(subtest, { files: { [first]: fixtureSql[first], [invalid]: "select 1;" } });
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /migration|version|file/i);
      assert.deepEqual(result.events, []);
    });
  }
});

test("migration CLI fails fast when another runner holds the advisory lock", (t) => {
  const result = runCli(t, { options: { busy: true } });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /lock|already running/i);
  assert.deepEqual(result.events, [["connect"], ["lock"], ["end"]]);
});

test("migration CLI records exact-byte checksums in order and resumes without replaying recorded SQL", (t) => {
  const applied = runCli(t);
  assert.equal(applied.status, 0, applied.stderr);
  assert.deepEqual(applied.entries, Object.entries(fixtureSql).map(([filename, content], index) => ({
    version: index + 1,
    filename,
    checksum: checksum(content),
    adopted: false
  })));
  assert.deepEqual(applied.events.filter(([event]) => ["begin", "sql", "record", "commit"].includes(event)), [
    ["begin"], ["sql", fixtureSql[first]], ["record", 1], ["commit"],
    ["begin"], ["sql", fixtureSql[second]], ["record", 2], ["commit"]
  ]);

  const rerun = runCli(t, { options: { applied: applied.entries, legacy: true } });
  assert.equal(rerun.status, 0, rerun.stderr);
  assert.deepEqual(rerun.events.filter(([event]) => ["sql", "record"].includes(event)), []);
  assert.deepEqual(rerun.entries, applied.entries);
});

test("migration CLI stops before pending SQL when history differs from the current files", async (t) => {
  for (const [name, version, filename, digest] of [
    ["renamed", 1, "001_old_name.sql", checksum(fixtureSql[first])],
    ["changed bytes", 1, first, checksum(fixtureSql[first].replace("\r\n", "\n"))],
    ["missing recorded version", 3, "003_removed.sql", checksum("select 1;")],
    ["incomplete history", 2, second, checksum(fixtureSql[second])]
  ]) {
    await t.test(name, (subtest) => {
      const recorded = { version, filename, checksum: digest, adopted: false, applied_at: "2026-12-12T00:00:00.000Z" };
      const result = runCli(subtest, { options: { applied: [recorded] } });
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /migration|checksum|history/i);
      assert.deepEqual(result.events.filter(([event]) => ["sql", "record"].includes(event)), []);
      assert.deepEqual(result.entries, [recorded]);
    });
  }
});

test("migration CLI rolls back the failing file, keeps the previous entry, and skips subsequent files", (t) => {
  const badSql = "CREATE TABLE partial_fixture(id integer); SELECT invalid_fixture_sql();";
  const thirdSql = "CREATE TABLE never_reached(id integer);";
  const result = runCli(t, {
    files: { [first]: fixtureSql[first], [second]: badSql, "003_not_reached.sql": thirdSql }
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, new RegExp(second.replace(".", "\\.")));
  assert.ok(result.stdout.includes(first));
  assert.ok(!result.stdout.includes(second));
  assert.deepEqual(result.entries.map(({ version }) => version), [1]);
  assert.deepEqual(result.events.filter(([event]) => ["sql", "record", "commit", "rollback"].includes(event)), [
    ["sql", fixtureSql[first]], ["record", 1], ["commit"], ["sql", badSql], ["rollback"]
  ]);
});

test("migration CLI requires explicit adoption for schemas created outside the runner", (t) => {
  const result = runCli(t, { options: { legacy: true } });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /--baseline/);
  assert.deepEqual(result.entries, []);
  assert.ok(!result.events.some(([event]) => event === "begin" || event === "sql"));
});

function filesThroughEleven() {
  const source = join(root, "db", "migrations");
  const files = Object.fromEntries(readdirSync(source)
    .filter(filename => /^0(?:0[1-9]|1[01])_.+\.sql$/.test(filename))
    .sort().map(filename => [filename, readFileSync(join(source, filename), "utf8")]));
  assert.equal(Object.keys(files).length, 11);
  return files;
}

test("migration CLI adopts only the verified legacy prefix and executes the newer file bodies", (t) => {
  const files = filesThroughEleven();
  const result = runCli(t, { files, args: ["--baseline=009"], options: { legacy: true } });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.entries.map(({ version, adopted }) => [version, adopted]),
    Array.from({ length: 11 }, (_, index) => [index + 1, index < 9]));
  assert.deepEqual(result.events.filter(([event]) => event === "inspectBaseline"), [["inspectBaseline", 9]]);
  assert.deepEqual(result.events.filter(([event]) => event === "sql").map(([, sql]) => sql), Object.values(files).slice(9));
});

test("migration CLI leaves a legacy database untouched when baseline validation rejects it", (t) => {
  const result = runCli(t, {
    files: filesThroughEleven(), args: ["--baseline=011"], options: { legacy: true, rejectBaseline: true }
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /baseline 011/i);
  assert.deepEqual(result.entries, []);
  assert.deepEqual(result.events, [["connect"], ["lock"], ["begin"], ["inspectBaseline", 11], ["rollback"], ["end"]]);
});
