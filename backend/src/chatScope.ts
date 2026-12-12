import { catalogComparison, matchesCatalogVersion } from "./catalogRagScope";

type ManualOption = {
  manualId: string;
  revisionId: string;
  title: string;
  modelName: string | null;
  versionLabel: string | null;
  softwareVersion: string | null;
};

function comparisonOptions(requested: NonNullable<ReturnType<typeof catalogComparison>>, options: ManualOption[], manualId?: string) {
  const modelKey = (option: ManualOption) => option.modelName?.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
  const named = options.filter((option) => requested.models.has(modelKey(option) ?? ""));
  const namedModels = new Set(named.map(modelKey));
  if (!requested.versions.size && namedModels.size > 1) return named;
  if (requested.versions.size === 1 && namedModels.size > 1) {
    const matched = named.filter((option) => matchesOptionVersion(option, requested.versions));
    return new Set(matched.map(modelKey)).size === namedModels.size ? matched : [];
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

export function planChatEvidence<T extends ManualOption>(question: string, evidence: T[], manualId?: string) {
  const byRevision = new Map<string, ManualOption>();
  for (const { manualId, revisionId, title, modelName, versionLabel, softwareVersion } of evidence) {
    if (!byRevision.has(revisionId)) {
      byRevision.set(revisionId, { manualId, revisionId, title, modelName, versionLabel, softwareVersion });
    }
  }
  const options = [...byRevision.values()];
  const requested = catalogComparison(question);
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
