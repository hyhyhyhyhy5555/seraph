import { catalogComparison, matchesCatalogVersion } from "./catalogRagScope";
import { matchesDisplayMeasurementEvidence } from "./groundedAnswer";
import { modelKey } from "./modelIdentity";
import { getSpecificationIntent, matchesSpecificationEvidence } from "./specificationSearch";

type ManualOption = {
  manualId: string;
  revisionId: string;
  title: string;
  modelName: string | null;
  versionLabel: string | null;
  softwareVersion: string | null;
};

type Comparison = NonNullable<ReturnType<typeof catalogComparison>>;
type ComparisonAspect = { topic: string; terms: string[] };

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
  if (exactVariant && aliases.every((alias) => alias === target || compatible.has(alias))) return evidence;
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

export function planCatalogAspectEvidence<T extends ManualOption & { content: string; sectionTitle?: string | null }>(
  groups: readonly (readonly string[])[],
  requestedAliases: readonly (readonly string[])[],
  evidence: T[],
  applicability: ReadonlyMap<string, string[]>,
  aspects: ComparisonAspect[]
): T[] {
  const selected: T[] = [];
  for (const [index, revisions] of groups.entries()) {
    const [target, ...otherAliases] = requestedAliases[index];
    if (!target || otherAliases.length) return [];
    const complete: T[][] = [];
    for (const revisionId of revisions) {
      const chunks = preferSpecificationModelEvidence(evidence.filter((item) => item.revisionId === revisionId), applicability, "", target, true);
      const aliases = [...new Set([target, ...(applicability.get(revisionId) ?? [])].map(modelKey))].sort((a, b) => b.length - a.length);
      const pattern = new RegExp(literalTextPattern(aliases).source, "g");
      const normalizedTarget = modelKey(target);
      const isTarget = (name: string) => name === normalizedTarget || name.endsWith(` ${normalizedTarget}`) || normalizedTarget.endsWith(` ${name}`);
      const hasSibling = aliases.some((alias) => !isTarget(alias));
      const coverage = new Map(chunks.map((chunk) => {
        const covered = new Set<number>();
        const chunkNames = modelKey(chunk.content).match(pattern) ?? [];
        let active = chunkNames.length ? chunkNames.every(isTarget) : !hasSibling;
        for (const clause of chunk.content.split(/[.!?](?=\s|$)|[;\n]+/u)) {
          const names = modelKey(clause).match(pattern) ?? [];
          const sentenceActive = names.length ? names.some(isTarget) : active;
          const statements = splitModelStatements(clause, pattern).map((statement) => {
            const names = modelKey(statement).match(pattern) ?? [];
            if (names.length) active = names.some(isTarget);
            return { statement, active };
          });
          aspects.forEach(({ topic, terms }, aspectIndex) => {
            const specification = getSpecificationIntent(topic);
            const keywords = sharedComparisonKeywords(terms);
            const measurement = Boolean(specification || matchesDisplayMeasurementEvidence(topic, "") !== undefined);
            const candidates = measurement ? statements : [{ statement: clause, active: sentenceActive }];
            if (candidates.some(({ statement, active }) => active && (
              matchesComparisonAspect(topic, keywords, specification, statement) ||
              (!measurement && chunk.sectionTitle && keywords.length > 1 &&
                matchesComparisonAspect(topic, keywords.slice(0, 1), undefined, statement) &&
                matchesComparisonAspect(topic, keywords, undefined, `${statement}\n${chunk.sectionTitle}`))
            ))) covered.add(aspectIndex);
          });
        }
        return [chunk, covered] as const;
      }));
      const remaining = new Set(aspects.map((_, i) => i));
      const chosen: T[] = [];
      while (remaining.size && chunks.length) {
        const gain = (chunk: T) => [...coverage.get(chunk)!].filter((aspect) => remaining.has(aspect)).length;
        const next = chunks.reduce((best, chunk) => gain(chunk) > gain(best) ? chunk : best);
        if (!gain(next)) break;
        chosen.push(next);
        coverage.get(next)!.forEach((aspect) => remaining.delete(aspect));
      }
      if (!remaining.size) complete.push(chosen);
    }
    // Do not combine partial coverage across different editions of one compared model.
    if (complete.length !== 1) return [];
    selected.push(...complete[0]);
  }
  return selected;
}

export function planSharedModelEvidence<T extends ManualOption & { content: string }>(
  requested: Comparison | undefined,
  evidence: T[],
  applicability: ReadonlyMap<string, string[]>,
  scoped?: { aliases: [string, string]; topicTerms: string[]; aspects?: ComparisonAspect[] }
) {
  const [left, right] = requested?.numberedModelGroups ?? [];
  const versions = requested?.versions;
  if ((!scoped && requested?.numberedModelGroups.length !== 2) || (versions && versions.size > 1)) return undefined;

  let match: { evidence: T[]; coversBothModels: (excerpts: T[]) => boolean } | undefined;
  for (const [revisionId, names] of applicability) {
    const chunks = evidence.filter((item) => item.revisionId === revisionId);
    if (!chunks.length || (versions?.size && !matchesOptionVersion(chunks[0], versions))) continue;

    const aliases = [...new Set(names.map(modelKey).filter(Boolean))].sort((a, b) => b.length - a.length);
    const targets = scoped?.aliases ?? [aliases.find((name) => left?.has(name)), aliases.find((name) => right?.has(name))];
    const sameAlias = (a: string, b: string) => a === b || a.endsWith(` ${b}`) || b.endsWith(` ${a}`);
    const [a, b] = targets;
    if (!a || !b || !aliases.includes(a) || !aliases.includes(b) || sameAlias(a, b)) continue;

    // Match against every registered alias first, so a longer sibling cannot count as its shorter base name.
    const pattern = new RegExp(literalTextPattern(aliases).source, "g");
    const terms = sharedComparisonTerms(scoped?.topicTerms ?? []);
    const shortened = scoped && contextualModelLabels(a, b);
    const abbreviated = shortened && new RegExp(literalTextPattern([...shortened].sort((x, y) => y.length - x.length)).source, "g");
    const mentioned = new Map(chunks.map((chunk) => [chunk, modelKey(chunk.content).match(pattern) ?? []]));
    const modelMaps = [a, b].map((target) => {
      // A soldered header option can share memory figures with its base board only when this edition explains the option.
      if (!scoped || !/ with headers$/u.test(target) || !terms.some((term) => /^(?:sram|dram|ram|memory|메모리|플래시|flash)$/iu.test(term))) return undefined;
      const base = target.replace(/ with headers$/u, "");
      if (!aliases.includes(base)) return undefined;
      const proof = chunks.find((chunk) => {
        const names = mentioned.get(chunk)!;
        return names.some((name) => sameAlias(name, base)) && names.some((name) => sameAlias(name, target)) &&
          /(?:납땜|solder)/iu.test(chunk.content) && /(?:헤더|headers)/iu.test(chunk.content);
      });
      return proof && { base, proof };
    });
    const projected = new Map<T, (T | undefined)[]>();
    const matches = new Map(chunks.map((chunk) => {
      const mentions = mentioned.get(chunk)!;
      const direct = [a, b].map((target) => mentions.some((name) => sameAlias(name, target)));
      if (abbreviated && shortened && direct.some(Boolean)) {
        const shortMentions: string[] = modelKey(chunk.content).match(abbreviated) ?? [];
        shortened.forEach((label, i) => { if (shortMentions.includes(label)) direct[i] = true; });
      }
      const proofs = modelMaps.map((mapping, i) => !direct[i] && mapping && mentions.some((name) => sameAlias(name, mapping.base)) &&
        /\d+(?:\.\d+)?\s*(?:[kmgt]i?b|킬로바이트|메가바이트|기가바이트)/iu.test(chunk.content) ? mapping.proof : undefined);
      projected.set(chunk, proofs);
      return [chunk, direct.map((matched, i) => matched || Boolean(proofs[i]))] as const;
    }));
    const relevant = chunks.filter((chunk) => matches.get(chunk)!.some(Boolean));
    const aspects = scoped?.aspects ?? [];
    const aspectMatches = aspects.map(({ topic, terms }) => {
      const specification = getSpecificationIntent(topic);
      const keywords = sharedComparisonKeywords(terms);
      const measurement = Boolean(specification || matchesDisplayMeasurementEvidence(topic, "") !== undefined);
      return { specification, topic, keywords, measurement };
    });
    const covered = new Map(relevant.map((chunk) => {
      const keywords = terms.filter((term) => literalTextPattern([term]).test(modelKey(chunk.content)));
      const bySide = [new Set<number>(), new Set<number>()];
      if (aspects.length) {
        const mayAbbreviate = abbreviated && shortened && mentioned.get(chunk)!.some((name) => [a, b].some((target) => sameAlias(name, target)));
        const eligible = matches.get(chunk)!;
        let active = eligible.filter(Boolean).length === 1 ? eligible : [false, false];
        const modelSides = (clause: string) => {
          const text = modelKey(clause);
          const names = text.match(pattern) ?? [];
          const shortNames: string[] = mayAbbreviate ? text.match(abbreviated) ?? [] : [];
          if (!names.length && !shortNames.length) return undefined;
          return [a, b].map((target, side) => names.some((name) => sameAlias(name, target)) ||
            Boolean(shortened && shortNames.includes(shortened[side])) ||
            Boolean(projected.get(chunk)?.[side] && names.some((name) => sameAlias(name, modelMaps[side]!.base))));
        };
        for (const clause of chunk.content.split(/[.!?](?=\s|$)|[;\n]+/u)) {
          const sentenceSides = modelSides(clause) ?? active;
          const quantities = splitModelStatements(clause, pattern, mayAbbreviate ? abbreviated : undefined).map((statement) => {
            active = modelSides(statement) ?? active;
            return { statement, sides: active };
          });
          aspectMatches.forEach(({ specification, topic, keywords, measurement }, index) => {
            const statements = measurement ? quantities : [{ statement: clause, sides: sentenceSides }];
            for (const { statement, sides } of statements) {
              if (!matchesComparisonAspect(topic, keywords, specification, statement)) continue;
              sides.forEach((isActive, side) => {
                const projectedMemory = projected.get(chunk)?.[side];
                if (isActive && (!projectedMemory || specification?.kind === "memory" || specification?.kind === "flash" ||
                    keywords.every((term) => /^(?:sram|dram|ram|memory|메모리|플래시|flash)$/iu.test(term)))) bySide[side].add(index);
              });
            }
          });
        }
      }
      return [chunk, bySide.map((indices, side) => matches.get(chunk)![side] ? [...keywords, ...indices] : [])] as const;
    }));
    const requirements = [0, 1].map((side) => new Set(relevant.filter((chunk) => matches.get(chunk)![side])
      .flatMap((chunk) => covered.get(chunk)![side]).concat(aspects.map((_, index) => index))));
    if (terms.length && requirements.some((side) => !side.size)) continue;
    const coversBothModels = (excerpts: T[]) => [0, 1].every((side) => {
      const forSide = excerpts.filter((chunk) => {
        const proof = projected.get(chunk)?.[side];
        return matches.get(chunk)?.[side] && (!proof || excerpts.includes(proof));
      });
      const coverage = new Set(forSide.flatMap((chunk) => covered.get(chunk)?.[side] ?? []));
      return forSide.length > 0 && [...requirements[side]].every((term) => coverage.has(term));
    });
    if (!coversBothModels(relevant)) continue;
    if (match) return undefined;

    if (terms.length) {
      const selected: T[] = [];
      const remaining = requirements.map((side) => new Set(side));
      while (remaining.some((side) => side.size)) {
        const gain = (chunk: T) => remaining.reduce((sum, side, index) => sum + (matches.get(chunk)![index]
          ? covered.get(chunk)![index].filter((term) => side.has(term)).length : 0), 0);
        const next = relevant.reduce((best, chunk) => gain(chunk) > gain(best) ? chunk : best);
        if (!gain(next)) break;
        selected.push(next);
        remaining.forEach((side, index) => {
          if (matches.get(next)![index]) covered.get(next)![index].forEach((term) => side.delete(term));
        });
      }
      for (const proof of selected.flatMap((chunk) => projected.get(chunk) ?? [])) {
        if (proof && !selected.includes(proof)) selected.push(proof);
      }
      if (!coversBothModels(selected)) continue;
      match = { evidence: selected, coversBothModels };
    } else {
      const shared = relevant.find((item) => coversBothModels([item]));
      match = { evidence: shared ? [shared, ...relevant.filter((item) => item !== shared)] : relevant, coversBothModels };
    }
  }
  return match;
}

function contextualModelLabels(left: string, right: string): [string, string] | undefined {
  const words = [left.split(" "), right.split(" ")];
  const limit = Math.min(...words.map((name) => name.length)) - 1;
  let prefix = 0;
  while (prefix < limit && words[0][prefix] === words[1][prefix]) prefix++;
  if (!prefix) return undefined;
  const [a, b] = words.map((name) => name.slice(prefix).join(" "));
  // These labels are usable only alongside an explicit full model name in the same excerpt.
  return [a, b].every((label) => label.length >= 3 && /\p{L}/u.test(label) && !/^\d+\s*[a-z]*$/iu.test(label)) ? [a, b] : undefined;
}

function sharedComparisonKeywords(terms: string[]) {
  const topical = [...new Set(terms.map(modelKey).map((term) => term.replace(/^([가-힣]{3,})[와과]$/u, "$1")))].filter((term) => term.length > 1 &&
    !/^(?:비교|차이|각각|서로|어떤|같은|다른|모델|두개|둘다|vs|versus|compare|comparison|difference|differences|and|both|each|model)s?[은는이가을를]?$/iu.test(term));
  const focused = topical.filter((term) => !/^(?:내장|제어|핀|위치|커넥터|단자|지원|사용|built-?in|pin|pins|control|connector|connectors|position|location|support)$/iu.test(term));
  return focused.length ? focused : topical;
}

function sharedComparisonTerms(terms: string[]) {
  const keywords = sharedComparisonKeywords(terms);
  return [...keywords, ...keywords.slice(1).map((term, index) => `${keywords[index]} ${term}`)];
}

function matchesComparisonAspect(topic: string, keywords: string[], specification: ReturnType<typeof getSpecificationIntent>, content: string) {
  if (specification) return matchesSpecificationEvidence(specification, content);
  const display = matchesDisplayMeasurementEvidence(topic, content);
  if (display !== undefined) return display;
  // A statement that a model has no wireless capabilities also answers Wi-Fi and Bluetooth support questions.
  const radio = /\b(?:wi[ -]?fi|bluetooth)\b|블루투스|와이파이/iu;
  const wirelessCapability = /무선\s*기능|\bwireless\s+(?:capabilities|capability|support)\b/iu.test(topic);
  const absent = /무선\s*기능(?:이|은|을)?\s*(?:없|지원하지)|\b(?:no|without)\s+wireless\b/iu.test(content);
  if ((wirelessCapability || radio.test(topic)) && absent) return true;
  if (wirelessCapability) {
    const explicitSupport = /무선\s*기능(?:이|은|을)?\s*(?:있|지원|제공)|\b(?:supports?|has|provides?)\s+wireless\b/iu.test(content);
    const radioState = radio.test(content) && /지원|동작|제공|사용할 수|없|\b(?:supports?|operates?|provides?|has|uses?|available|without|no)\b/iu.test(content);
    return explicitSupport || radioState;
  }
  const text = modelKey(content);
  return keywords.length > 0 && keywords.every((keyword) => {
    if (/^(?:단축키|shortcuts?)$/iu.test(keyword) && /\b(?:fn|ctrl|alt|shift|cmd|command|control|meta)\s*\+/iu.test(content)) return true;
    if (/^(?:전환|toggle)$/iu.test(keyword) && /켜거나\s*(?:끄|끕)|\b(?:toggle|turn\s+on\s+or\s+off)\b/iu.test(content)) return true;
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`).test(text);
  });
}

function splitModelStatements(sentence: string, names: RegExp, shortened?: RegExp) {
  const statements: string[] = [];
  const parts = sentence.split(/(,\s+|\band\s+)/iu);
  let previous = "";
  for (let index = 0; index < parts.length; index += 2) {
    const part = parts[index];
    const text = modelKey(part);
    const startsWithModel = [names, shortened].some((pattern) => pattern && [...text.matchAll(pattern)].some((match) => match.index === 0));
    let previousTopic = modelKey(previous).replace(names, "");
    if (shortened) previousTopic = previousTopic.replace(shortened, "");
    if (previous && startsWithModel && previousTopic.replace(/(?:와|과|and)|[,\s]/giu, "")) {
      statements.push(previous);
      previous = part;
    } else {
      previous = previous ? `${previous}${parts[index - 1]}${part}` : part;
    }
  }
  if (previous) statements.push(previous);
  return statements;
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
