import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { Client } from "pg";

import { assertLegacyBaseline, hasLegacyObjects } from "./migrationBaseline";

const migrationLock = 1936028257;
const migrationsDirectory = resolve(__dirname, "../../db/migrations");
const connectionTargetParameters = new Set([
  "host", "hostaddr", "port", "user", "username", "password", "passfile", "database", "dbname", "db", "service", "servicefile"
]);

type Migration = {
  version: number;
  filename: string;
  checksum: string;
  sql: string;
};

type LedgerEntry = Pick<Migration, "version" | "filename" | "checksum"> & {
  applied_at: Date;
  adopted: boolean;
};

class MigrationError extends Error {}

function databaseFailure(summary: string, error: unknown) {
  const code = error instanceof Error && "code" in error ? error.code : undefined;
  return new MigrationError(typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)
    ? `${summary} (SQLSTATE ${code}).`
    : `${summary}.`);
}

function readBaselineArgument(args: string[]) {
  if (!args.length) return undefined;
  const match = args.length === 1 && /^--baseline=(009|010|011)$/.exec(args[0]);
  if (!match) throw new MigrationError("Usage: node dist/backend/migrate.js [--baseline=009|010|011]");
  return Number(match[1]);
}

function migrationDatabaseUrl() {
  const value = process.env.MIGRATION_DATABASE_URL?.trim();
  if (!value) throw new MigrationError("MIGRATION_DATABASE_URL is required.");

  const target = URL.canParse(value) ? new URL(value) : null;
  if (!target || !["postgresql:", "postgres:"].includes(target.protocol) ||
      !target.hostname || !target.username || target.pathname.length < 2) {
    throw new MigrationError("MIGRATION_DATABASE_URL must specify a PostgreSQL host, user and database.");
  }
  for (const key of target.searchParams.keys()) {
    if (connectionTargetParameters.has(key.toLowerCase())) {
      throw new MigrationError("MIGRATION_DATABASE_URL must specify its target and credentials in the URL authority and path.");
    }
  }
  if (!target.port) target.port = "5432";
  return target.toString();
}

async function readMigrations() {
  const files = await readdir(migrationsDirectory, { withFileTypes: true }).catch(() => {
    throw new MigrationError("Cannot read db/migrations.");
  });
  const listed = files.filter((file) => /\.sql$/i.test(file.name)).map((file) => {
    const match = /^(\d{3})_[a-z0-9_-]+\.sql$/i.exec(file.name);
    if (!match || !file.name.endsWith(".sql") || !file.isFile()) {
      throw new MigrationError("Invalid migration filename or file type in db/migrations.");
    }
    return { version: Number(match[1]), filename: file.name };
  }).sort((left, right) => left.version - right.version);

  if (!listed.length) throw new MigrationError("No SQL migrations found in db/migrations.");
  for (const [index, file] of listed.entries()) {
    if (file.version === listed[index - 1]?.version) {
      throw new MigrationError(`Duplicate migration version ${file.version}.`);
    }
    if (file.version !== index + 1) {
      throw new MigrationError(`Missing migration version ${String(index + 1).padStart(3, "0")}.`);
    }
  }

  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  return Promise.all(listed.map(async (file): Promise<Migration> => {
    try {
      const bytes = await readFile(resolve(migrationsDirectory, file.filename));
      return { ...file, checksum: createHash("sha256").update(bytes).digest("hex"), sql: decoder.decode(bytes) };
    } catch {
      throw new MigrationError(`Cannot read migration ${file.filename} as UTF-8.`);
    }
  }));
}

async function readLedger(client: Client, migrations: Migration[]) {
  const { rows: relation } = await client.query<{ present: boolean }>(
    "select pg_catalog.to_regclass('public.schema_migrations') is not null as present"
  );
  const present = relation[0]?.present === true;
  if (!present) return { present, count: 0 };

  let rows: LedgerEntry[];
  try {
    ({ rows } = await client.query<LedgerEntry>(
      "select version, filename, checksum, applied_at, adopted from public.schema_migrations order by version"
    ));
  } catch (error) {
    throw databaseFailure("Cannot read migration ledger", error);
  }
  for (const [index, row] of rows.entries()) {
    const migration = migrations[index];
    if (!migration || row.version !== migration.version || row.filename !== migration.filename ||
        row.checksum !== migration.checksum || !(row.applied_at instanceof Date) ||
        !Number.isFinite(row.applied_at.getTime()) || typeof row.adopted !== "boolean") {
      throw new MigrationError(`Migration ledger does not match files at position ${index + 1}.`);
    }
  }
  return { present, count: rows.length };
}

async function inTransaction(client: Client, action: () => Promise<void>) {
  await client.query("begin");
  try {
    await client.query("set local search_path = public");
    await action();
    await client.query("commit");
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  }
}

async function createLedger(client: Client) {
  await client.query(`
    create table public.schema_migrations (
      version integer primary key,
      filename text not null unique,
      checksum text not null,
      applied_at timestamptz not null default now(),
      adopted boolean not null
    )
  `);
}

async function recordMigration(client: Client, migration: Migration, adopted: boolean) {
  await client.query(
    "insert into public.schema_migrations (version, filename, checksum, adopted) values ($1, $2, $3, $4)",
    [migration.version, migration.filename, migration.checksum, adopted]
  );
}

async function migrate(client: Client, migrations: Migration[], baseline: number | undefined) {
  const { rows } = await client.query<{ locked: boolean }>(
    "select pg_catalog.pg_try_advisory_lock($1::bigint) as locked", [migrationLock]
  );
  if (rows[0]?.locked !== true) throw new MigrationError("Already running migrations for this database.");

  const ledger = await readLedger(client, migrations);
  let { present, count } = ledger;

  if (baseline !== undefined) {
    const cutoff = String(baseline).padStart(3, "0");
    if (count) throw new MigrationError("Cannot baseline a database with recorded migrations.");
    if (baseline > migrations.length) throw new MigrationError(`Baseline ${cutoff} has no matching migration file.`);
    try {
      await inTransaction(client, async () => {
        if (!await hasLegacyObjects(client)) throw new MigrationError("Use normal migration for an empty database.");
        try {
          await assertLegacyBaseline(client, baseline);
        } catch (error) {
          throw databaseFailure(`Legacy schema does not match baseline ${cutoff}`, error);
        }
        if (!present) await createLedger(client);
        for (const migration of migrations.slice(0, baseline)) await recordMigration(client, migration, true);
      });
    } catch (error) {
      if (error instanceof MigrationError) throw error;
      throw databaseFailure(`Failed to record baseline ${cutoff}`, error);
    }
    present = true;
    count = baseline;
    console.log(`Adopted existing migrations through ${cutoff}.`);
  } else if (!count && await hasLegacyObjects(client)) {
    throw new MigrationError("Legacy schema has no migration history. Verify its state and use --baseline=009|010|011.");
  }

  const pending = migrations.slice(count);
  let needsExecutor = true;
  for (const migration of pending) {
    try {
      await inTransaction(client, async () => {
        if (!present) await createLedger(client);
        if (needsExecutor) {
          // PostgreSQL SPI runs the entire file and rejects SQL that controls the transaction.
          await client.query(`
            create function pg_temp.seraph_apply_migration(migration_sql text) returns void
            language plpgsql as $$
            begin
              execute migration_sql;
            end;
            $$
          `);
        }
        await client.query("select pg_temp.seraph_apply_migration($1)", [migration.sql]);
        await recordMigration(client, migration, false);
      });
    } catch (error) {
      throw databaseFailure(`Failed to apply ${migration.filename}`, error);
    }
    present = true;
    needsExecutor = false;
    console.log(`Applied ${migration.filename}.`);
  }
  if (!pending.length) console.log("No pending migrations.");
}

async function main() {
  const baseline = readBaselineArgument(process.argv.slice(2));
  const connectionString = migrationDatabaseUrl();
  const migrations = await readMigrations();

  let client: Client;
  try {
    client = new Client({ connectionString });
  } catch (error) {
    throw databaseFailure("Invalid migration database configuration", error);
  }
  client.on("error", () => undefined);
  try {
    try {
      await client.connect();
    } catch (error) {
      throw databaseFailure("Cannot connect to migration database", error);
    }
    await migrate(client, migrations, baseline);
  } finally {
    await client.end().catch(() => undefined);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof MigrationError ? error.message : databaseFailure("Migration failed", error).message);
  process.exitCode = 1;
});
