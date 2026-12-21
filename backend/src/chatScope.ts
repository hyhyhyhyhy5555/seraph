import { catalogComparison, matchesCatalogVersion } from "./catalogRagScope";
import { modelKey } from "./modelIdentity";

type ManualOption = {
  manualId: string;
  revisionId: string;
  title: string;
  modelName: string | null;
  versionLabel: string | null;
  softwareVersion: string | null;
};

type Comparison = NonNullable<ReturnType<typeof catalogComparison>>;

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

function literalTextPattern(values: readonly string[]) {
  const alternatives = values.map((value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  return new RegExp(`(?<![a-z0-9])(?:${alternatives})(?![a-z0-9+]|[./_-][a-z0-9])`);
}

export function preferSpecificationModelEvidence<T extends { revisionId: string; content: string }>(
  evidence: T[], applicability: ReadonlyMap<string, string[]>, question: string, selectedAlias?: string, exactVariant = false
): T[] {
  const revisionId = evidence[0]?.revisionId;
  if (!revisionId || evidence.some((item) => item.revisionId !== revisionId)) return evidence;

  const aliases = [...new Set((applicability.get(revisionId) ?? []).map(modelKey).filter(Boolean))]
    .sort((left, right) => right.length - left.length);
  if (!aliases.length) return evidence;

  const pattern = new RegExp(literalTextPattern(aliases).source, "g");
  const mentions = (value: string): string[] => modelKey(value).match(pattern) ?? [];
  const requested = [...new Set(mentions(question))];
  const target = selectedAlias ? modelKey(selectedAlias) : requested.length === 1 ? requested[0] : undefined;
  if (!target || !aliases.includes(target)) return evidence;

  const compatible = new Set(aliases.filter((alias) => exactVariant
    ? target.endsWith(` ${alias}`) || alias.endsWith(` ${target}`)
    : literalTextPattern([alias]).test(target)));
  const ranked = evidence.map((item) => {
    const names = mentions(item.content);
    const priority = names.includes(target) ? 2 : names.some((name) => compatible.has(name)) ? 1 : names.length ? -1 : 0;
    return { item, priority };
  });
  if (!exactVariant && !ranked.some(({ priority }) => priority > 0)) return evidence;

  return ranked.filter(({ priority }) => priority >= 0)
    .sort((left, right) => right.priority - left.priority).map(({ item }) => item);
}

export function compactCatalogComparisonFallback<T extends { revisionId: string; content: string; contentType: string }>(
  evidence: T[],
  groups: readonly (readonly string[])[],
  aliases: readonly (readonly string[])[] | undefined,
  topicTerms: readonly string[]
): T[] {
  const revisions = groups.flat();
  if (groups.length < 2 || (aliases && groups.length !== aliases.length) || new Set(revisions).size !== revisions.length) return evidence;

  const compared = groups.map((group) => evidence.filter(({ revisionId }) => group.includes(revisionId)));
  if (compared.some((chunks) => new Set(chunks.map(({ revisionId }) => revisionId)).size !== 1)) return evidence;

  const terms = [...new Set(topicTerms.map(modelKey).filter(Boolean))].map((term) => literalTextPattern([term]));
  const focused = new Map<string, T>();
  for (const [index, chunks] of compared.entries()) {
    const names = aliases?.[index]?.map(modelKey).filter(Boolean).map((alias) => literalTextPattern([alias])) ?? [];
    if (chunks.length < 2 || (aliases && !names.length) || chunks.some(({ contentType }) => contentType === "warning")) continue;

    const contents = chunks.map(({ content }) => modelKey(content));
    const covered = terms.filter((term) => contents.some((content) => term.test(content)));
    // Keep distributed evidence when a single excerpt cannot support the same requested terms.
    if (covered.length < 2) continue;
    const match = contents.findIndex((content) => [...names, ...covered].every((pattern) => pattern.test(content)));
    if (match >= 0) focused.set(chunks[match].revisionId, chunks[match]);
  }

  if (!focused.size) return evidence;
  return evidence.flatMap((item, index) => {
    const match = focused.get(item.revisionId);
    if (!match) return [item];
    const first = evidence.findIndex(({ revisionId }) => revisionId === item.revisionId);
    return index === first ? [match] : [];
  });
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

    const patterns = [leftAliases, rightAliases].map(literalTextPattern);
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
  if (requested && compared.length > 1) {
    const revisions = new Set(compared.map((option) => option.revisionId));
    const comparisonRevisions = requested.versions.size > 1
      ? [...requested.versions].map((version) => compared
        .filter((option) => matchesOptionVersion(option, new Set([version]))).map(({ revisionId }) => revisionId))
      : [...new Set(compared.map(({ modelName }) => modelKey(modelName ?? "")))].map((model) =>
        compared.filter(({ modelName }) => modelKey(modelName ?? "") === model).map(({ revisionId }) => revisionId));
    return { evidence: evidence.filter((item) => revisions.has(item.revisionId)), comparisonRevisions };
  }
  return { clarification: { options: options.slice(0, 4) } };
}
