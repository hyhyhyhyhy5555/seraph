import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";

import { z } from "zod";

import { closePool, pool } from "../db";

class RegistrationError extends Error {}

const webUrl = z.string().trim().refine((value) => {
  const hasAuthority = /^https?:\/\/[^/?#@]+(?=[/?#]|$)/i.test(value);
  if (!hasAuthority || /[\s\\\x00-\x1f\x7f]/u.test(value)) {
    return false;
  }
  const parsed = URL.parse(value);
  return parsed !== null && !parsed.username && !parsed.password;
}, "인증 정보가 없는 HTTP 또는 HTTPS 주소를 넣어 주세요.");

const sourceSchema = z.strictObject({
  name: z.string().trim().min(1),
  baseUrl: webUrl,
  ownerName: z.string().trim().min(1).optional(),
  robotsTxtUrl: webUrl.optional(),
  termsUrl: webUrl.optional(),
  contactUrl: webUrl.optional(),
  notes: z.string().trim().optional()
});

type SourceInput = z.infer<typeof sourceSchema>;

type SourceRow = {
  id: string;
  name: string;
  baseUrl: string;
  ownerName: string | null;
  rightsStatus: string;
  importPolicy: string;
};

type SourceResult = Omit<SourceRow, "id"> & {
  id: string | null;
  action: "would_create" | "created" | "existing";
};

const sourceColumns = `id, name, base_url as "baseUrl", owner_name as "ownerName",
  rights_status as "rightsStatus", import_policy as "importPolicy"`;

function parseJson(content: string, line?: number): unknown {
  try {
    return JSON.parse(content);
  } catch {
    const message = line === undefined ? "유효한 JSON 배열을 넣어 주세요." : `JSONL ${line}행에 올바른 JSON 객체를 넣어 주세요.`;
    throw new RegistrationError(message);
  }
}

export function parseManualSources(content: string) {
  const trimmed = content.trim();
  const input = trimmed.startsWith("[")
    ? parseJson(trimmed)
    : content.split("\n").flatMap((line, index) => line.trim() ? [parseJson(line.trim(), index + 1)] : []);
  const sources = z.array(sourceSchema).parse(input);
  const names = new Set<string>();
  const urls = new Set<string>();
  for (const [index, { name, baseUrl }] of sources.entries()) {
    if (names.has(name)) throw new RegistrationError(`소스 항목 ${index + 1}에 중복된 name이 있습니다.`);
    if (urls.has(baseUrl)) throw new RegistrationError(`소스 항목 ${index + 1}에 중복된 baseUrl이 있습니다.`);
    names.add(name);
    urls.add(baseUrl);
  }
  return sources;
}

export async function registerManualSources(sources: SourceInput[], apply = false) {
  const mode = apply ? "apply" : "preview";
  const results: SourceResult[] = [];
  if (!sources.length) return { mode, sources: results };

  const ordered = sources.map((source, index) => ({ source, index })).sort(({ source: a }, { source: b }) => (
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0
  ));

  const client = await pool.connect();
  let discardClient = false;
  try {
    await client.query(apply ? "begin isolation level read committed" : "begin isolation level read committed read only");
    for (const { source, index } of ordered) {
      const ownerName = source.ownerName ?? null;
      if (apply) {
        const { rows: [created] } = await client.query<SourceRow>(`
          insert into source_sites (name, base_url, owner_name, robots_txt_url, terms_url, contact_url, notes, rights_status, import_policy)
          values ($1, $2, $3, $4, $5, $6, $7, 'needs_permission', 'metadata_only')
          on conflict do nothing
          returning ${sourceColumns}
        `, [
          source.name, source.baseUrl, ownerName, source.robotsTxtUrl ?? null,
          source.termsUrl ?? null, source.contactUrl ?? null, source.notes ?? null
        ]);
        if (created) {
          results[index] = { ...created, action: "created" };
          continue;
        }
      }

      const { rows } = await client.query<SourceRow>(`
        select ${sourceColumns}
        from source_sites
        where name = $1 or base_url = $2
      `, [source.name, source.baseUrl]);
      const [existing] = rows;
      if (!apply && rows.length === 0) {
        results[index] = {
          action: "would_create", id: null, name: source.name, baseUrl: source.baseUrl, ownerName,
          rightsStatus: "needs_permission", importPolicy: "metadata_only"
        };
      } else if (
        rows.length === 1 && existing.name === source.name && existing.baseUrl === source.baseUrl && existing.ownerName === ownerName
      ) {
        results[index] = { ...existing, action: "existing" };
      } else {
        throw new RegistrationError(`소스 항목 ${index + 1}의 name, baseUrl 또는 ownerName이 기존 소스와 충돌합니다.`);
      }
    }
    await client.query("commit");
    return { mode, sources: results };
  } catch (error) {
    try {
      await client.query("rollback");
    } catch {
      discardClient = true;
    }
    throw error;
  } finally {
    client.release(discardClient || undefined);
  }
}

async function main() {
  const usage = "사용법 npm run --silent register:manual-sources -- --file=경로 [--apply]";
  const args = parseArgs({ options: { file: { type: "string" }, apply: { type: "boolean" } } });
  if (!args.values.file?.trim()) throw new RegistrationError(usage);

  const sources = parseManualSources(await readFile(args.values.file, "utf8"));
  console.log(JSON.stringify(await registerManualSources(sources, args.values.apply), null, 2));
}

if (require.main === module) {
  main().catch((error: unknown) => {
    if (error instanceof RegistrationError) console.error(error.message);
    else if (error instanceof z.ZodError) console.error(z.prettifyError(error));
    else console.error("소스를 등록하지 못했습니다. 명령 옵션, 입력 파일과 DB 연결을 확인하세요.");
    process.exitCode = 1;
  }).finally(closePool);
}
