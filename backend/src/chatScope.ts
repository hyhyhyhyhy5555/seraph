import { catalogComparison, matchesCatalogVersion } from "./catalogRagScope";

type ManualOption = {
  manualId: string;
  revisionId: string;
  title: string;
  modelName: string | null;
  versionLabel: string | null;
  softwareVersion: string | null;
};

type Comparison = NonNullable<ReturnType<typeof catalogComparison>>;

function modelKey(name: string) {
  return name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

function comparisonOptions(requested: Comparison, options: ManualOption[], manualId?: string) {
  const optionModel = (option: ManualOption) => modelKey(option.modelName ?? "");
  const named = options.filter((option) => requested.models.has(optionModel(option)));
  const namedModels = new Set(named.map(optionModel));
  if (!requested.versions.size && namedModels.size > 1) return named;
  if (requested.versions.size === 1 && namedModels.size > 1) {
    const matched = named.filter((option) => matchesOptionVersion(option, requested.versions));
    return new Set(matched.map(optionModel)).size === namedModels.size ? matched : [];
  }
  if (requested.versions.size < 2 || namedModels.size > 1 || (!named.length && !manualId)) return [];

  const selected = named.length ? named : options.filter((option) => option.manualId === manualId);
  const compared = selected.filter((option) => matchesOptionVersion(option, requested.versions));
  const allVersionsFound = [...requested.versions].every((version) =>
    compared.some((option) => matchesOptionVersion(option, new Set([version])))
  );
  return allVersionsFound ? compared : [];
}

function matchesOptionVersion(option: ManualOption, versions: ReadonlySet<string>) {
  return matchesCatalogVersion(option.softwareVersion, versions) || matchesCatalogVersion(option.versionLabel, versions);
}

export function selectCatalogComparisonEvidence<T extends { revisionId: string }>(groups: string[][], evidence: T[], limit: number) {
  if (groups.length > limit) return [];
  const selected = new Set<T>();
  for (const revisions of groups) {
    const first = evidence.find(({ revisionId }) => revisions.includes(revisionId));
    if (!first) return [];
    selected.add(first);
  }
  for (const item of evidence) {
    if (selected.size >= limit) break;
    selected.add(item);
  }
  return evidence.filter((item) => selected.has(item));
}

export function planSharedModelEvidence<T extends ManualOption & { content: string }>(
  requested: Comparison,
  evidence: T[],
  applicability: ReadonlyMap<string, string[]>
) {
  const [left, right] = requested.numberedModelGroups;
  if (requested.numberedModelGroups.length !== 2 || requested.versions.size > 1) return undefined;

  let match: { evidence: T[]; coversBothModels: (excerpts: T[]) => boolean } | undefined;
  for (const [revisionId, names] of applicability) {
    const chunks = evidence.filter((item) => item.revisionId === revisionId);
    if (!chunks.length || (requested.versions.size && !matchesOptionVersion(chunks[0], requested.versions))) continue;

    const aliases = [...new Set(names.map(modelKey))];
    const leftAliases = aliases.filter((name) => left.has(name));
    const rightAliases = aliases.filter((name) => right.has(name));
    if (!leftAliases.length || !rightAliases.length || leftAliases.some((name) => rightAliases.includes(name))) continue;

    const patterns = [leftAliases, rightAliases].map((side) => {
      const alternatives = side.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
      return new RegExp(`(?<![a-z0-9])(?:${alternatives})(?![a-z0-9+]|[./_-][a-z0-9])`);
    });
    const coversBothModels = (excerpts: T[]) => patterns.every((pattern) =>
      excerpts.some(({ content }) => pattern.test(modelKey(content)))
    );
    const relevant = chunks.filter(({ content }) => patterns.some((pattern) => pattern.test(modelKey(content))));
    if (!coversBothModels(relevant)) continue;
    if (match) return undefined;

    const shared = relevant.find((item) => coversBothModels([item]));
    match = { evidence: shared ? [shared, ...relevant.filter((item) => item !== shared)] : relevant, coversBothModels };
  }
  return match;
}

export function planChatEvidence<T extends ManualOption>(requested: Comparison | undefined, evidence: T[], manualId?: string) {
  const byRevision = new Map<string, ManualOption>();
  for (const { manualId, revisionId, title, modelName, versionLabel, softwareVersion } of evidence) {
    if (!byRevision.has(revisionId)) {
      byRevision.set(revisionId, { manualId, revisionId, title, modelName, versionLabel, softwareVersion });
    }
  }
  const options = [...byRevision.values()];
  if (byRevision.size < 2) {
    const missingSide = requested && (requested.versions.size > 1 || requested.multipleNumberedModels);
    return { evidence: missingSide ? [] : evidence };
  }

  const compared = requested ? comparisonOptions(requested, options, manualId) : [];
  if (compared.length > 1) {
    const revisions = new Set(compared.map((option) => option.revisionId));
    return { evidence: evidence.filter((item) => revisions.has(item.revisionId)) };
  }
  return { clarification: { options: options.slice(0, 4) } };
}
