export type CatalogModelCandidate = {
  alias: string;
  product: string;
  revisionId: string | null;
  versions: (string | null)[];
};

type Mention = { key: string; start: number; end: number };

const comparison = /비교(?!적)|차이|대비|\b(?:vs|versus|compare|comparison|difference)\b/i;
const productSwitch = /다른\s*(?:기기|제품|모델|설명서)|\b(?:another|different)\s+(?:device|product|model|manual)\b/i;
const technicalCode = /\b[a-z]{1,3}\d{1,2}(?=\s*(?:오류|에러|코드|핀|\b(?:error|code|pin)\b))|(?:오류\s*코드|에러\s*코드|\berror\s+code)\s*[a-z]{1,3}\d{1,2}\b/gi;
const koreanParticle = /^(?:에서부터|으로부터|에서는|에서의|에게서|으로는|까지는|이라면|이라고|와는|과는|에서|에게|에는|으로|까지|부터|처럼|보다|은|는|이|가|에|의|을|를|와|과|로|도|만)(?![\p{L}\p{N}])/u;

function versionMentions(text: string): Mention[] {
  return Array.from(text.matchAll(/\b(i(?:pad|phone\s+)?os)\s*(?:버전\s*)?(\d+(?:\.\d+)*)(?![a-z0-9_-]|\.\d)/gi), (match) => ({
    key: `${match[1].replace(/\s+/g, " ").toLowerCase()} ${match[2]}`,
    start: match.index,
    end: match.index + match[0].length
  }));
}

function modelMentions(text: string, includeNamedPhrases = false): Mention[] {
  if (text.length > 1500) return [];

  const versions = versionMentions(text);
  const words = Array.from(text.matchAll(/[a-z0-9]+(?:[./_-][a-z0-9]+)*(?:\+(?![a-z0-9]))?/gi));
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
      if (containsNumber || (includeNamedPhrases && index > first)) {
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
  const text = question.normalize("NFKC");
  return comparison.test(text) ? [] : [...new Set(modelMentions(text, true).map((mention) => mention.key))];
}

export function catalogComparison(question: string) {
  const text = question.normalize("NFKC");
  const versions = new Set(versionMentions(text).map((mention) => mention.key));
  if (!comparison.test(text) && versions.size < 2) return undefined;
  const models = new Set(modelMentions(text, true).map((mention) => mention.key));
  const numberedModelGroups = text.split(/\b(?:vs|versus|and)\b\.?|(?:와|과)(?=\s)/i)
    .map((part) => new Set(modelMentions(part).map(({ key }) => key)))
    .filter((group) => group.size > 0);
  return { models, versions, numberedModelGroups, multipleNumberedModels: numberedModelGroups.length > 1 };
}

export function matchesCatalogVersion(label: string | null, versions: ReadonlySet<string>) {
  return label !== null && versionMentions(label.normalize("NFKC")).some((mention) => versions.has(mention.key));
}

export function stripIdentifierParticle(term: string) {
  const identifier = /^[a-z0-9]+/i.exec(term)?.[0];
  if (!identifier) return term;
  const suffix = term.slice(identifier.length);
  return koreanParticle.exec(suffix)?.[0] === suffix ? identifier : term;
}

export function stripSearchTermParticle(term: string) {
  const match = /^([가-힣]{2,})([은는을를])$/u.exec(term);
  if (!match) return stripIdentifierParticle(term);
  if (term.endsWith("하는")) return term;

  const [, stem, particle] = match;
  if (stem.length === 2 && (particle === "은" || particle === "는")) return term;
  // Hangul syllables without a final consonant start each group of 28 code points.
  const hasFinalConsonant = (stem.charCodeAt(stem.length - 1) - 0xac00) % 28 !== 0;
  const requiresFinalConsonant = particle === "은" || particle === "을";
  return hasFinalConsonant === requiresFinalConsonant ? stem : term;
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

function resolveScope(text: string, byAlias: Map<string, CatalogModelCandidate[]>, followUpVersions: Mention[] = []) {
  if (comparison.test(text)) return undefined;
  const matches = modelMentions(text, true)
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
  const requested = followUpVersions.length ? followUpVersions : versions;
  const version = new Set(requested.map((mention) => mention.key)).size === 1 ? requested[0].key : undefined;
  const revisionIds = new Set<string>();
  for (const record of candidates) {
    if (!record.revisionId) continue;
    if (!version || record.versions.some((value) => value && versionMentions(value).some((mention) => mention.key === version))) {
      revisionIds.add(record.revisionId);
    }
  }

  return { revisionIds: [...revisionIds], topic: topicWithoutMentions(text, version ? [...models, ...versions] : models) };
}

function startsIndependentScope(text: string, catalogLabels: RegExp | undefined) {
  if (text.length > 1500 || comparison.test(text) || productSwitch.test(text)) return true;
  if (new Set(versionMentions(text).map((mention) => mention.key)).size > 1) return true;
  if (modelMentions(text.replace(technicalCode, " ")).length > 0) return true;
  if (!catalogLabels) return false;

  for (const match of text.matchAll(catalogLabels)) {
    const remaining = text.slice(match.index + match[0].length);
    if (!/^[\p{L}\p{N}]/u.test(remaining) || koreanParticle.test(remaining)) return true;
  }
  return false;
}

export function inferCatalogRagScope(
  question: string,
  records: readonly CatalogModelCandidate[],
  previousQuestions: readonly string[] = [],
  catalogLabels: readonly string[] = []
): { revisionIds: string[]; topic: string } | undefined {
  const text = question.normalize("NFKC");
  const byAlias = new Map<string, CatalogModelCandidate[]>();
  for (const record of records) {
    const group = byAlias.get(record.alias) ?? [];
    group.push(record);
    byAlias.set(record.alias, group);
  }

  const explicit = resolveScope(text, byAlias);
  if (explicit || !previousQuestions.length) return explicit;

  const labels = catalogLabels.map((label) => label.normalize("NFKC").trim())
    .filter((label) => label.length > 1)
    .sort((left, right) => right.length - left.length)
    .map((label) => label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const catalogLabel = labels.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${labels.join("|")})`, "giu") : undefined;
  if (startsIndependentScope(text, catalogLabel)) return undefined;

  const currentVersions = versionMentions(text);
  let followUpVersions = currentVersions;
  for (const previous of previousQuestions) {
    const earlier = previous.normalize("NFKC");
    const inherited = resolveScope(earlier, byAlias, followUpVersions);
    if (inherited) {
      return {
        revisionIds: inherited.revisionIds,
        topic: topicWithoutMentions(text, currentVersions)
      };
    }
    if (startsIndependentScope(earlier, catalogLabel)) return undefined;
    if (!followUpVersions.length) followUpVersions = versionMentions(earlier);
  }
  return undefined;
}
