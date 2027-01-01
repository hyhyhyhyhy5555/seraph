import { isIP } from "node:net";
import { execFile } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

function validApiOrigin(value) {
  if (!value || !/^https:\/\/[^\s/?#@\\:]+(?::\d+)?$/u.test(value)) return false;
  const url = URL.parse(value);
  if (!url || url.username || url.password || url.pathname !== "/") return false;

  const host = url.hostname.replace(/\.$/u, "");
  if (!host.includes(".") || isIP(host) || url.port === "0") return false;
  if (!host.split(".").every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/u.test(label))) return false;
  return !/(?:^|\.)(?:localhost|local|internal|invalid|test|example|example\.(?:com|org|net))$/u.test(host);
}

async function verifyArtifact(kind, path, expected) {
  if (kind === "--bundle") {
    const platform = process.platform === "darwin" ? "osx-bin" : "linux64-bin";
    const compiler = new URL(`../node_modules/hermes-compiler/hermesc/${platform}/hermesc`, import.meta.url);
    const { stdout } = await promisify(execFile)(fileURLToPath(compiler), ["-dump-bytecode", path], { maxBuffer: 64 * 1024 * 1024 });
    const strings = new Set(Array.from(stdout.matchAll(/^s\d+\[[^\]]+\]: (.*)$/gm), (match) => match[1]));
    return strings.has("/api/chat/ask") && strings.has(expected) && !strings.has("http://localhost:4000");
  }
  const files = (await readdir(path, { recursive: true })).filter((name) => name.endsWith(".js"));
  let found = false;
  for (const file of files) {
    const bundle = await readFile(join(path, file), "utf8");
    if (!bundle.includes("/api/chat/ask")) continue;
    if (!bundle.includes(JSON.stringify(expected)) || bundle.includes("http://localhost:4000")) return false;
    found = true;
  }
  return found;
}

const expected = process.env.EXPO_PUBLIC_API_URL;
const [kind, path, ...extra] = process.argv.slice(2);
if (!validApiOrigin(expected)) {
  console.error("EXPO_PUBLIC_API_URL에 공개 HTTPS API 주소를 입력하세요. 인증 정보, 경로, 쿼리와 끝 슬래시는 제외하세요.");
  process.exitCode = 1;
} else if (kind) {
  if (!["--web", "--bundle"].includes(kind) || !path || extra.length) {
    console.error("사용법 npm run check:release-api -- [--web <디렉터리> | --bundle <파일>]");
    process.exitCode = 1;
  } else if (!await verifyArtifact(kind, path, expected).catch(() => false)) {
    console.error("빌드에서 채팅 API 주소를 확인하지 못했거나 설정과 일치하지 않습니다.");
    process.exitCode = 1;
  }
}
