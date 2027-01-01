import { isIP } from "node:net";

function validApiOrigin(value) {
  if (!value || !/^https:\/\/[^\s/?#@\\:]+(?::\d+)?$/u.test(value)) return false;
  const url = URL.parse(value);
  if (!url || url.username || url.password || url.pathname !== "/") return false;

  const host = url.hostname.replace(/\.$/u, "");
  if (!host.includes(".") || isIP(host) || url.port === "0") return false;
  if (!host.split(".").every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/u.test(label))) return false;
  return !/(?:^|\.)(?:localhost|local|internal|invalid|test|example|example\.(?:com|org|net))$/u.test(host);
}

if (!validApiOrigin(process.env.EXPO_PUBLIC_API_URL)) {
  console.error("EXPO_PUBLIC_API_URL에 공개 HTTPS API 주소를 입력하세요. 인증 정보, 경로, 쿼리와 끝 슬래시는 제외하세요.");
  process.exitCode = 1;
}
