export type CatalogModelCandidate = {
  alias: string;
  product: string;
  revisionId: string | null;
  versions: (string | null)[];
};

type Mention = { key: string; start: number; end: number };

const comparison = /비교(?!적)|차이|대비|\b(?:vs|versus|compare|comparison|difference)\b/i;
const koreanParticle = /^(?:에서부터|으로부터|에서는|에서의|에게서|으로는|까지는|이라면|이라고|와는|과는|에서|에게|에는|으로|까지|부터|처럼|보다|은|는|이|가|에|의|을|를|와|과|로|도|만)(?![\p{L}\p{N}])/u;

function versionMentions(text: string): Mention[] {
  return Array.from(text.matchAll(/\b(i(?:pad|phone\s+)?os)\s*(?:버전\s*)?(\d+(?:\.\d+)*)(?![a-z0-9_-]|\.\d)/gi), (match) => ({
    key: `${match[1].replace(/\s+/g, " ").toLowerCase()} ${match[2]}`,
    start: match.index,
    end: match.index + match[0].length
  }));
}

function modelMentions(text: string): Mention[] {
  if (text.length > 1500 || comparison.test(text)) return [];

  const versions = versionMentions(text);
  const words = Array.from(text.matchAll(/[a-z0-9]+(?:[./_-][a-z0-9]+)*/gi));
  const mentions: Mention[] = [];

  for (let first = 0; first < words.length; first++) {
    if (!/[a-z]/i.test(words[first][0])) continue;

    const start = words[first].index;
    let previousEnd = start;
    let containsNumber = false;

    for (let index = first; index < Math.min(first + 6, words.length); index++) {
      const word = words[index];
      if (index !== first && !/^[\s+(),]+$/.test(text.slice(previousEnd, word.index))) break;

      const end = word.index + word[0].length;
      if (versions.some((version) => version.start < end && start < version.end)) break;

      containsNumber ||= /\d/.test(word[0]);
      if (containsNumber) {
        const key = text.slice(start, end).replace(/\s+/g, " ").toLowerCase();
        mentions.push({ key, start, end });
        if (text[end] === ")" && key.lastIndexOf("(") > key.lastIndexOf(")")) {
          mentions.push({ key: `${key})`, start, end: end + 1 });
        }
      }
      previousEnd = end;
    }
  }

  return mentions;
}

export function catalogModelKeys(question: string): string[] {
  return [...new Set(modelMentions(question.normalize("NFKC")).map((mention) => mention.key))];
}

function topicWithoutMentions(question: string, mentions: Mention[]) {
  let end = 0;
  const pieces: string[] = [];
  for (const mention of mentions.sort((left, right) => left.start - right.start)) {
    if (mention.start > end) pieces.push(question.slice(end, mention.start));
    const particleLength = question.slice(mention.end).match(koreanParticle)?.[0].length ?? 0;
    end = Math.max(end, mention.end + particleLength);
  }
  pieces.push(question.slice(end));
  return pieces.join(" ").trim().replace(/\s+/g, " ");
}

export function inferCatalogRagScope(
  question: string,
  records: readonly CatalogModelCandidate[]
): { revisionIds: string[]; topic: string } | undefined {
  const text = question.normalize("NFKC");
  const byAlias = new Map<string, CatalogModelCandidate[]>();
  for (const record of records) {
    const group = byAlias.get(record.alias) ?? [];
    group.push(record);
    byAlias.set(record.alias, group);
  }

  const matches = modelMentions(text)
    .filter((mention) => byAlias.has(mention.key))
    .sort((left, right) => left.start - right.start || right.end - left.end);
  let widestEnd = 0;
  const models = matches.filter((mention) => {
    if (mention.end <= widestEnd) return false;
    widestEnd = mention.end;
    return true;
  });
  const candidates = models.flatMap((mention) => byAlias.get(mention.key) ?? []);
  if (new Set(candidates.map((record) => record.product)).size !== 1) return undefined;

  const versions = versionMentions(text);
  const version = new Set(versions.map((mention) => mention.key)).size === 1 ? versions[0].key : undefined;
  const revisionIds = new Set<string>();
  for (const record of candidates) {
    if (!record.revisionId) continue;
    if (!version || record.versions.some((value) => value && versionMentions(value).some((mention) => mention.key === version))) {
      revisionIds.add(record.revisionId);
    }
  }

  return { revisionIds: [...revisionIds], topic: topicWithoutMentions(text, version ? [...models, ...versions] : models) };
}
