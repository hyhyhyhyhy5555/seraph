export function normalizeModelPunctuation(value: string) {
  return value.normalize("NFKC").replace(/[\u2010\u2011]/g, "-");
}

export function modelKey(value: string) {
  return normalizeModelPunctuation(value).trim().replace(/\s+/gu, " ").toLowerCase();
}

export function modelKeySql(expression: string) {
  return `lower(btrim(regexp_replace(translate(normalize(${expression}, NFKC), '‐‑', '--'), '[[:space:]]+', ' ', 'g')))`;
}
