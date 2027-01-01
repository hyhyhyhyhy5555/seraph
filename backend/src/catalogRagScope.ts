import { modelKey, normalizeModelPunctuation } from "./modelIdentity";

export type CatalogModelCandidate = {
  alias: string;
  product: string;
  categoryName?: string;
  revisionId: string | null;
  versions: (string | null)[];
};

export type CatalogRagScope = {
  revisionIds: string[];
  topic: string;
  modelAlias?: string;
  inheritedModel?: true;
  previousQuestion?: string;
  comparisonRevisions?: string[][];
  comparisonAliases?: string[][];
  sharedModelAliases?: [string, string];
  unmatchedModel?: true;
};

type Mention = { key: string; start: number; end: number };

const comparison = /비교(?!적)|차이|대비|\b(?:vs|versus|compare|comparison|difference)\b/i;
const comparisonJoin = /\b(?:vs|versus|and)\b\.?|(?:와|과|이랑|랑)(?=\s|\p{Script=Latin})/iu;
const separateAnswers = /(?<![\p{L}\p{N}])각각(?![\p{L}\p{N}])/u;
const wattModelSuffix = /\d+\s*w(?![a-z0-9])/i;
const productSwitch = /다른\s*(?:기기|제품|모델|설명서)|\b(?:another|different)\s+(?:device|product|model|manual)\b/i;
const procedureTransfer = /(?:같은|동일한)\s*(?:사용\s*)?(?:방법|절차|사용법)|(?:방법|절차|사용법)(?:을|를)?\s*(?:똑같이|동일하게|그대로)\s*적용|\bsame\s+(?:method|procedure)\b/iu;
const technicalCode = /\b[a-z]{1,3}\d{1,2}(?=\s*(?:오류|에러|코드|핀|\b(?:error|code|pin)\b))|(?:오류\s*코드|에러\s*코드|\berror\s+code)\s*[a-z]{1,3}\d{1,2}\b/gi;
const koreanParticles = "에서부터|으로부터|에서는|에서의|에게서|으로는|까지는|이라면|이라고|이랑|와는|과는|에서|에게|에는|으로|까지|부터|처럼|보다|은|는|이|가|에|의|을|를|와|과|랑|로|도|만";
const koreanParticle = new RegExp(`^(?:${koreanParticles})(?![\\p{L}\\p{N}])`, "u");
const catalogParticle = new RegExp(`^(?:${koreanParticles})(?=[\\p{Script=Latin}]|어떻게|어느|어디|무엇|뭐|언제|왜|몇|(?![\\p{L}\\p{N}]))`, "u");

function hardwareVersionMentions(text: string): Mention[] {
  const matches = text.matchAll(/\bpcb\s+(?:(v(?:er(?:sion)?)?|rev(?:ision)?|버전)\.?\s*)?(\d+(?:\.\d+)*\+?)(?![a-z0-9_+]|[./-][a-z0-9])/gi);
  return [...matches].flatMap((match) => {
    const [label, marker, version] = match;
    const start = match.index;
    const end = start + label.length;
    if (!marker && adjacentMeasurement.test(version + text.slice(end))) return [];
    return [{ key: `pcb ${version}`, start, end }];
  });
}

export function catalogHardwareVersions(question: string): ReadonlySet<string> {
  return new Set(hardwareVersionMentions(normalizeModelPunctuation(question)).map(({ key }) => key));
}

function softwareVersionMentions(text: string): Mention[] {
  return Array.from(text.matchAll(/\b(i(?:pad|phone\s+)?os)\s*(?:버전\s*)?(\d+(?:\.\d+)*)(?![a-z0-9_-]|\.\d)/gi), (match) => ({
    key: `${match[1].replace(/\s+/g, " ").toLowerCase()} ${match[2]}`,
    start: match.index,
    end: match.index + match[0].length
  }));
}

const releaseNumber = String.raw`\d+\.\d+\.\d+(?:-[a-z0-9]+(?:[.-][a-z0-9]+)*)?(?:\+[a-z0-9]+(?:[.-][a-z0-9]+)*)?`;
const labeledRelease = new RegExp(String.raw`(?<![\p{L}\p{N}])((?:server|software|firmware|서버|소프트웨어|펌웨어)\s+(?:(?:version|release|버전)\s*:?\s*)?)v?(${releaseNumber})(?![a-z0-9_+]|[./-][a-z0-9])`, "giu");
const labeledSoftwareHash = /(?<![\p{L}\p{N}])((?:server|software|firmware|서버|소프트웨어|펌웨어)(?:도|은|는|이|가)?\s+(?:(?:version|release|버전)\s*:?\s*)?)(?:(git|commit)\s+)?([a-f0-9]{7,40})(?![a-z0-9_+]|[./-][a-z0-9])/giu;

function isSoftwareHash(marker: string | undefined, hash: string) {
  return Boolean(marker || /[a-f]/iu.test(hash));
}

const labeledDocumentVersion = /(?<![\p{L}\p{N}])(?:문서|설명서|매뉴얼|판본|manual|guide|document(?:ation)?)\s*(?:(버전|판본|version|edition|revision)\s*:?\s*)?(?:(?:git|commit)\s+([a-f0-9]{7,40})|(v?\d+(?:\.\d+)*))(?![a-z0-9_+]|[./-][a-z0-9])/giu;

export function catalogDocumentVersions(text: string, storedLabel = false): ReadonlySet<string> {
  const normalized = normalizeModelPunctuation(text);
  const versions = new Set<string>();
  for (const [, marker, commit, value] of normalized.matchAll(labeledDocumentVersion)) {
    if (commit) versions.add(`document git ${commit.toLowerCase()}`);
    else if (marker || /^v/i.test(value) || value.includes(".")) versions.add(`document ${value.replace(/^v/i, "")}`);
  }
  if (storedLabel) {
    const bare = normalized.trim().match(/^(?:(?:version|edition|버전|판본)\s*:?\s*)?v?(\d+(?:\.\d+)*)(?:$|\s*·\s*\d{4}-\d{2}(?:-\d{2})?(?=\s*(?:·|$)))/iu);
    const git = normalized.trim().match(/^(?:git|commit)\s+([a-f0-9]{7,40})$/iu);
    if (bare) versions.add(`document ${bare[1]}`);
    if (git) versions.add(`document git ${git[1].toLowerCase()}`);
  }
  return versions;
}

export function documentVersionTopic(text: string) {
  return normalizeModelPunctuation(text).replace(labeledDocumentVersion, (label, marker, commit, value) =>
    marker || commit || /^v/i.test(value) || value.includes(".") ? " " : label);
}

export function catalogSoftwareVersions(text: string, storedRelease = false): ReadonlySet<string> {
  const normalized = normalizeModelPunctuation(text);
  const versions = new Set(softwareVersionMentions(normalized).map(({ key }) => key));
  for (const [, , release] of normalized.matchAll(labeledRelease)) versions.add(`release ${release.toLowerCase()}`);
  for (const [, , marker, hash] of normalized.matchAll(labeledSoftwareHash)) {
    if (isSoftwareHash(marker, hash)) versions.add(`release git ${hash.toLowerCase()}`);
  }
  // An unlabeled full release or commit is an edition only in a stored software-version field.
  if (storedRelease) {
    const bare = normalized.trim().match(new RegExp(`^v?(${releaseNumber})$`, "i"));
    if (bare) versions.add(`release ${bare[1].toLowerCase()}`);
    const commit = normalized.trim().match(/^(?:(git|commit)\s+)?([a-f0-9]{7,40})$/iu);
    if (commit && isSoftwareHash(commit[1], commit[2])) versions.add(`release git ${commit[2].toLowerCase()}`);
  }
  return versions;
}

export function softwareReleaseTopic(text: string) {
  const normalized = normalizeModelPunctuation(text);
  return {
    withLabel: normalized.replace(labeledRelease, "$1").replace(labeledSoftwareHash, (whole, label, marker, hash) => isSoftwareHash(marker, hash) ? label : whole),
    withoutMention: normalized.replace(labeledRelease, " ").replace(labeledSoftwareHash, (whole, _label, marker, hash) => isSoftwareHash(marker, hash) ? " " : whole)
  };
}

function versionMentions(text: string): Mention[] {
  return [...softwareVersionMentions(text), ...hardwareVersionMentions(text)];
}

function modelMentions(text: string, includeNamedPhrases = false, localized = false): Mention[] {
  if (text.length > 1500) return [];

  const versions = versionMentions(text);
  const words = Array.from(text.matchAll(localized
    ? /[a-z0-9]+(?:[./_-][a-z0-9]+)*(?:\+(?![a-z0-9]))?|[가-힣]+/gi
    : /[a-z0-9]+(?:[./_-][a-z0-9]+)*(?:\+(?![a-z0-9]))?/gi));
  const mentions: Mention[] = [];

  for (let first = 0; first < words.length; first++) {
    if (!/[a-z가-힣]/i.test(words[first][0])) continue;

    const start = words[first].index;
    if (localized && /[\p{L}\p{N}]/u.test(text[start - 1] ?? "")) continue;
    let previousEnd = start;
    let previousHangul = false;
    let containsHangul = false;
    let containsNumber = false;

    for (let index = first; index < Math.min(first + 6, words.length); index++) {
      const word = words[index];
      const hangul = /^[가-힣]/.test(word[0]);
      if (index !== first) {
        const gap = text.slice(previousEnd, word.index);
        const joinedScripts = localized && !gap && hangul !== previousHangul;
        const numberedLabel = /^no$/i.test(words[index - 1][0]) && /^\.\s+$/.test(gap) && /^\d/.test(word[0]);
        if (!joinedScripts && !numberedLabel && !/^[\s+(),]+$/.test(gap)) break;
        if (joinedScripts && hangul && koreanParticle.test(text.slice(word.index))) break;
      }

      const end = word.index + word[0].length;
      if (versions.some((version) => version.start < end && start < version.end)) break;

      containsHangul ||= hangul;
      containsNumber ||= /\d/.test(word[0]);
      if (localized ? containsHangul && containsNumber : containsNumber || (includeNamedPhrases && index > first)) {
        const ends = [];
        const suffix = text.slice(end);
        if (!localized || !/^(?:[\p{L}\p{N}+]|[./_-][\p{L}\p{N}])/u.test(suffix) || koreanParticle.test(suffix)) ends.push(end);
        if (localized && hangul) {
          for (let boundary = word.index + 2; boundary < end; boundary++) {
            if (!koreanParticle.test(text.slice(boundary))) continue;
            ends.push(boundary);
            break;
          }
        }
        for (const candidateEnd of ends) {
          const key = text.slice(start, candidateEnd).replace(/\s+/g, " ").toLowerCase();
          mentions.push({ key, start, end: candidateEnd });
          if (text[candidateEnd] === ")" && key.lastIndexOf("(") > key.lastIndexOf(")")) {
            mentions.push({ key: `${key})`, start, end: candidateEnd + 1 });
          }
        }
      }
      previousEnd = end;
      previousHangul = hangul;
    }
  }

  return mentions;
}

const connectionTerms = new Set(["bluetooth", "displayport", "ethernet", "hdmi", "usb", "wi-fi", "wifi"]);
const compactProductJoin = /(?:와|과|이랑|랑)$/u;

function namedModelMentions(text: string): Mention[] {
  if (text.length > 1500) return [];

  const versions = versionMentions(text);
  const mentions: Mention[] = [];
  for (const word of text.matchAll(/(?<![\p{M}\p{N}_+-]|[\p{L}\p{N}]\.)((?<!\p{Script=Latin})\p{Script=Latin}[\p{Script=Latin}\p{M}]{2,}|(?<![가-힣])[가-힣]{3,})(?:[-_]\p{Script=Latin}+)*/gu)) {
    const start = word.index;
    const end = start + word[0].length;
    const suffix = text.slice(end);
    if (/\p{L}/u.test(text[start - 1] ?? "") && !compactProductJoin.test(text.slice(0, start))) continue;
    if (versions.some((version) => version.start < end && start < version.end)) continue;

    const base = word[1];
    const ends = /^\p{L}/u.test(suffix) && !catalogParticle.test(suffix) ? [] : [end, start + base.length];
    if (/^[가-힣]/.test(base)) {
      for (let offset = 3; offset < base.length; offset++) {
        if (!catalogParticle.test(text.slice(start + offset))) continue;
        ends.push(start + offset);
        break;
      }
    }

    for (const candidateEnd of new Set(ends)) {
      const key = text.slice(start, candidateEnd).toLowerCase();
      if (!connectionTerms.has(key)) mentions.push({ key, start, end: candidateEnd });
    }
  }
  return mentions;
}

function catalogMentions(text: string): Mention[] {
  const mentions = [...modelMentions(text, true), ...modelMentions(text, false, true), ...namedModelMentions(text)];
  const heading = text.match(/^((?:[a-z]+\s+)?[가-힣]+(?:\s+[가-힣]+){1,5})\s*:\s*\S/iu);
  if (heading) mentions.push({ key: modelKey(heading[1]), start: 0, end: heading[0].length - 1 });
  return mentions;
}

const numberedIdentifier = /\d+[a-z0-9]*(?:[./_-][a-z0-9]+)*\+?/;
const numberedModelName = new RegExp(`^(\\p{L}[^0-9]*?)(${numberedIdentifier.source})(?=\\s|$)`, "u");
const wordModelNumbers = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const wordNumberedModel = new RegExp(`^([a-z][a-z0-9-]{3,}) (${wordModelNumbers.join("|")})$`);

function numberedModelParts(label: string) {
  const match = numberedModelName.exec(label);
  if (!match) return undefined;
  const family = match[1].trimEnd();
  return /\p{L}.*\p{L}/u.test(family) ? { family, identifier: match[2] } : undefined;
}

function numberedFamilyPattern(family: string, requestedModel = false) {
  const literal = family.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const versionPrefix = requestedModel ? "(?:v\\s*)?" : "";
  return new RegExp(`(?<![\\p{L}\\p{N}])${literal}\\s*${versionPrefix}(${numberedIdentifier.source})(?![a-z0-9+]|[./_-][a-z0-9])`, "gu");
}

function identifiersInFamily(text: string, family: string, requestedModel = false, allowUsageSuffix = false) {
  return [...text.matchAll(numberedFamilyPattern(family, requestedModel))].filter((match) => {
    const suffix = text.slice(match.index + match[0].length);
    if (requestedModel && adjacentMeasurement.test(match[1] + suffix)) return false;
    return !/^\p{L}/u.test(suffix) || koreanParticle.test(suffix) || (allowUsageSuffix && /^용(?![\p{L}\p{N}])/u.test(suffix));
  }).map((match) => match[1]);
}

function unregisteredNumberedFamilyRequests(question: string, modelNames: readonly string[]) {
  const models = new Map<string, Set<string>>();
  for (const name of modelNames) {
    const model = numberedModelParts(modelKey(name));
    if (!model) continue;
    const family = model.family.replace(/\s+v$/u, "");
    const identifiers = models.get(family) ?? new Set<string>();
    identifiers.add(model.identifier);
    models.set(family, identifiers);
  }
  const text = modelKey(question);
  return [...models].flatMap(([family, allowed]) => {
    const identifiers = [...new Set(identifiersInFamily(text, family, true))].filter((identifier) => !allowed.has(identifier));
    return identifiers.length ? [{ family, identifiers }] : [];
  });
}

export function hasUnregisteredNumberedFamilyRequest(question: string, modelNames: readonly string[]) {
  return unregisteredNumberedFamilyRequests(question, modelNames).length > 0;
}

// A selected manual does not establish that its procedure applies to a separately named device.
export function hasUnregisteredProcedureTarget(question: string, modelNames: readonly string[]) {
  const aliases = new Set(modelNames.map(modelKey));
  const normalized = normalizeModelPunctuation(question).trim();
  const introduction = normalized.match(/^([^:]+):\s*(.+)$/u);
  const topic = introduction && aliases.has(modelKey(introduction[1])) ? introduction[2] : normalized;
  const appliance = topic.match(/(?:방법|절차|사용법)(?:을|를)?\s+([가-힣]+\s+(?:커피|티)\s*머신|(?:[가-힣0-9]+\s+){0,4}[가-힣]*(?:오븐|다리미))에(?:도)?\s*(?:그대로|똑같이|동일하게)?\s*적용/u);
  const sameProcedure = /(?:같은|동일한)\s*(?:방법|절차|사용법)|(?:방법|절차|사용법)(?:도|이)?\s*같나요/u;
  const oven = sameProcedure.test(topic) ? topic.match(/^((?:[가-힣0-9]+\s+){0,4}[가-힣]*오븐)의\s+/u) : null;
  const transfer = /(?:똑같이|그대로|동일하게)\s*적용|같은\s*(?:방법|절차|사용법)(?:을|를)?\s*적용/iu.test(topic);
  const equality = /같나요|같습니까|같은가요|같아요|동일한가요|동일합니까|\b(?:same|identical)\b/iu.test(topic);
  const procedure = /^(?:이|해당)\s+(?:[가-힣]+\s+){0,3}(?:운전법|조작법|사용법|작동법|절차|방법|지침)(?:을|를)?\s+/u;
  const targetFirst = topic.replace(procedure, "");
  const destination = transfer ? targetFirst.match(/^([\p{L}\p{N}][\p{L}\p{N} .+_-]{0,79}?)에도\s+(.+)$/u) : null;
  const possessive = equality ? topic.match(/^([\p{L}\p{N}][\p{L}\p{N} .+_-]{0,79}?)의\s+/u) : null;
  const rawTarget = appliance?.[1] ?? oven?.[1] ?? destination?.[1] ?? possessive?.[1];
  if (!rawTarget) return false;
  const target = modelKey(rawTarget);
  if (/^(?:이|저|그|해당|같은|동일한|이전)\s/u.test(target)) return false;
  if (aliases.has(target) || aliases.has(target.replace(/\s*(?:모델|제품|기기)$/u, ""))) return false;
  if (appliance || oven) return true;

  const identifier = /(?:[a-z]+\d|\d+[a-z]+)/iu.test(rawTarget) && !adjacentMeasurement.test(target) &&
    !connectionTerms.has(/^[a-z-]+/iu.exec(target)?.[0] ?? "");
  const explicitDevice = /(?:모델|제품|기기)$/u.test(target);
  const sourceDevice = destination?.[2].match(/^(?:이|해당)\s+(?:[가-힣]+\s+){0,4}([가-힣]{2,})의\s/u)?.[1];
  const namedAppliance = /\s(?:[가-힣]{2,}(?:기|고|장치|제품)|에어컨|[가-힣]*레인지)$/u.test(target);
  if (namedAppliance && destination && (targetFirst !== topic || procedure.test(destination[2]))) return true;
  return identifier || explicitDevice || Boolean(sourceDevice && (target.endsWith(` ${sourceDevice}`) ||
    (namedAppliance && /^(?:장치|기기|제품|모델|설명서)$/u.test(sourceDevice))));
}

export function scopedCompatibilityReference(question: string, selectedAlias: string, modelNames: readonly string[]) {
  if (catalogComparison(question) || !/호환|그대로|함께\s*(?:사용|연결|수신)|같이\s*(?:사용|연결|수신)|\b(?:compatible|compatibility|reuse|work(?:s)? with|use with)\b/iu.test(question)) return undefined;
  const selected = numberedModelParts(modelKey(selectedAlias));
  const unmatched = unregisteredNumberedFamilyRequests(question, modelNames);
  if (!selected || unmatched.length !== 1 || unmatched[0].identifiers.length !== 1) return undefined;
  const { family, identifiers: [reference] } = unmatched[0];
  const selectedFamily = selected.family.replace(/\s+v$/u, "");
  if (selectedFamily !== family && !selectedFamily.endsWith(` ${family}`)) return undefined;
  const text = modelKey(question);
  if (!identifiersInFamily(text, family, true).includes(selected.identifier)) return undefined;
  return { family, primary: selected.identifier, reference, topic: text.replace(numberedFamilyPattern(family, true), " ") };
}

export function hasCompatibilityReferenceEvidence(reference: NonNullable<ReturnType<typeof scopedCompatibilityReference>>, content: string) {
  const ids = identifiersInFamily(modelKey(content), reference.family, true, true);
  return ids.includes(reference.primary) && ids.includes(reference.reference);
}

export function hasGroundedModelIdentifiers(
  answer: string,
  question: string,
  cited: readonly { modelName: string | null; content: string }[],
  resolvedAlias?: string
) {
  if (catalogComparison(question)) return true;
  const modelNames = new Set(cited.flatMap(({ modelName }) => modelName ? [modelKey(modelName)] : []));
  if (modelNames.size !== 1) return true;
  const model = numberedModelParts([...modelNames][0]);
  if (!model) return true;

  const alias = resolvedAlias ? numberedModelParts(modelKey(resolvedAlias)) : undefined;
  const excerpts = cited.map(({ content }) => modelKey(content));
  const allowed = new Set([model.identifier, ...excerpts.flatMap((excerpt) => identifiersInFamily(excerpt, model.family))]);
  if (alias?.family === model.family) allowed.add(alias.identifier);
  const normalizedAnswer = modelKey(answer);
  if (identifiersInFamily(normalizedAnswer, model.family).some((identifier) => !allowed.has(identifier))) return false;

  // Only infer a translated family when the question opens with a Korean name and the cited model's exact number.
  const alternate = alias ?? modelMentions(modelKey(question), false, true)
    .filter(({ start }) => start === 0)
    .map(({ key }) => numberedModelParts(key))
    .find((parts) => parts?.identifier === model.identifier && /^[가-힣]{2,}$/.test(parts.family));
  if (!alternate || alternate.family === model.family) return true;
  const alternateIdentifiers = alternate.identifier === model.identifier ? allowed : [alternate.identifier];
  const excerptIdentifiers = excerpts.flatMap((excerpt) => identifiersInFamily(excerpt, alternate.family));
  const allowedAlternates = new Set([...alternateIdentifiers, ...excerptIdentifiers]);
  return identifiersInFamily(normalizedAnswer, alternate.family).every((identifier) => allowedAlternates.has(identifier));
}

export function catalogModelKeys(question: string): string[] {
  const text = normalizeModelPunctuation(question);
  return comparison.test(text) ? [] : [...new Set(catalogMentions(text).map((mention) => mention.key))];
}

export function catalogLookupKeys(question: string, previousQuestions: readonly string[]) {
  const mentions = [...[question, ...previousQuestions].flatMap(catalogModelKeys), ...(catalogComparison(question)?.models ?? [])];
  return [...new Set(mentions.flatMap((key) => {
    const match = key.match(/^(.+) (\d+) ?w$/);
    const wordNumber = key.match(wordNumberedModel);
    if (wordNumber) return wordModelNumbers.map((number) => `${wordNumber[1]} ${number}`);
    return match ? [key, `${match[1]} ${match[2]} w`, `${match[1]} w`] : [key];
  }))];
}

export function mayRequestNumberedWattModel(question: string) {
  return wattModelSuffix.test(normalizeModelPunctuation(question));
}

export function catalogComparison(question: string) {
  const text = normalizeModelPunctuation(question);
  const versions = new Set(versionMentions(text).map((mention) => mention.key));
  if (!comparison.test(text) && versions.size < 2) return undefined;
  const models = new Set(catalogMentions(text).map((mention) => mention.key));
  const numberedModelGroups = text.split(comparisonJoin)
    .map((part) => new Set(modelMentions(part).map(({ key }) => key).filter((key) => !adjacentMeasurement.test(key))))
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
    const suffix = question.slice(mention.end);
    const particleLength = (suffix.match(catalogParticle) ?? suffix.match(/^['’]s\b/i))?.[0].length ?? 0;
    end = Math.max(end, mention.end + particleLength);
  }
  pieces.push(question.slice(end));
  return pieces.join(" ").trim().replace(/\s+/g, " ");
}

const attachedModelQualifier = /^(?:\+|[-_][\p{L}\p{N}]|[./]\d)/u;
const numberedModelQualifier = /^\s*(?:(?:v(?:er(?:sion)?)?|rev(?:ision)?|gen(?:eration)?|mk)\.?\s*|버전\s*)?\d/iu;
const namedModelQualifier = /^\s+(?:classic|mini|pro|max|lite|plus|ultra|se|클래식|미니|프로|맥스|라이트|플러스|울트라)/iu;
const hyphenatedModelQualifier = /^\s+([a-z]{1,3}-)\d[a-z0-9]*(?:-[a-z0-9]+)*/i;
const adjacentMeasurement = /^\s*\d+(?:[.,]\d+)?\s*(?:(?:seconds?|minutes?|hours?|times?|volts?|watts?|v|mv|ma|a|w|mm|cm|gb|tb)(?![a-z0-9])|%|초|분|시간|개|번|회|대|단계|쪽|장|칸|자리|볼트|와트|밀리미터|센티미터|기가바이트|퍼센트)/iu;

function hasUnmatchedModelQualifier(text: string, mention: Mention, byAlias: ReadonlyMap<string, CatalogModelCandidate[]>) {
  const suffix = text.slice(mention.end);
  if (attachedModelQualifier.test(suffix)) return true;
  if (numberedModelQualifier.test(suffix)) {
    // A known W model sibling makes a directly attached number and W ambiguous with watts.
    return !adjacentMeasurement.test(suffix) || (wattModelSuffix.exec(suffix.trimStart())?.index === 0 && byAlias.has(`${mention.key} w`));
  }
  const codePrefix = suffix.match(hyphenatedModelQualifier)?.[1].toLowerCase();
  if (codePrefix && byAlias.get(mention.key)?.some(({ product }) =>
    product.slice(product.lastIndexOf(":") + 1).startsWith(`${mention.key} ${codePrefix}`)
  )) return true;
  // A lone suffix with a model-position particle or possessive is a variant, unlike GPIO, HAT or a measurement.
  const letter = suffix.match(/^\s+([a-z])/iu);
  if (letter) {
    const afterLetter = suffix.slice(letter[0].length);
    const numberedBase = /\d$/u.test(mention.key);
    const measurementUnit = /^(?:a|v|w|m|k|f|c)$/iu.test(letter[1]) && numberedBase;
    const specificationTopic = numberedBase && /^\s+(?:GPIO|SRAM|DRAM|RAM|FLASH|LED|SWD|USB)(?![a-z0-9])/iu.test(afterLetter);
    if (!measurementUnit && (catalogParticle.test(afterLetter) || /^['’]s\b/iu.test(afterLetter) || /^\s*[?!.,]*\s*$/u.test(afterLetter) || specificationTopic)) return true;
  }
  const label = suffix.match(namedModelQualifier);
  if (!label) return false;
  const afterLabel = suffix.slice(label[0].length);
  return !/^[\p{L}\p{N}]/u.test(afterLabel) || catalogParticle.test(afterLabel);
}

function matchCatalogModels(text: string, byAlias: ReadonlyMap<string, CatalogModelCandidate[]>) {
  const matches = catalogMentions(text)
    .map((mention) => byAlias.has(mention.key) ? mention : { ...mention, key: mention.key.replace(/^(.* \d+)w$/, "$1 w") })
    .filter((mention) => byAlias.has(mention.key))
    .sort((left, right) => left.start - right.start || right.end - left.end);
  let widestEnd = 0;
  return matches.filter((mention) => {
    if (mention.end <= widestEnd) return false;
    widestEnd = mention.end;
    return true;
  });
}

function hasUnknownWordNumberModel(text: string, models: Mention[], byAlias: ReadonlyMap<string, CatalogModelCandidate[]>) {
  return catalogMentions(text).some(({ key, start, end }) => {
    const match = key.match(wordNumberedModel);
    if (!match || models.some((model) => model.start <= start && model.end >= end)) return false;
    if (adjacentMeasurement.test(`1${text.slice(end)}`)) return false;
    // Recognize a distinct named family only if this catalog contains another model with a spelled-out number.
    return wordModelNumbers.some((number) => byAlias.has(`${match[1]} ${number}`));
  });
}

function resolveEditionComparison(
  text: string, models: Mention[], byAlias: ReadonlyMap<string, CatalogModelCandidate[]>, versions: Mention[]
): CatalogRagScope | undefined {
  const requested = new Set(versions.map(({ key }) => key));
  if (requested.size < 2 || (!comparison.test(text) && !separateAnswers.test(text) &&
    ![...requested].some((key) => key.startsWith("pcb ")))) return undefined;
  const candidates = models.flatMap(({ key }) => byAlias.get(key)!);
  if (new Set(candidates.map(({ product }) => product)).size !== 1) return undefined;

  const comparisonRevisions = [...requested].map((version) => {
    const match = new Set([version]);
    return [...new Set(candidates.flatMap(({ revisionId, versions: labels }) =>
      revisionId && labels.some((label) => matchesCatalogVersion(label, match)) ? [revisionId] : []))];
  });
  if (comparisonRevisions.some((revisions) => !revisions.length)) return { revisionIds: [], topic: text };
  return {
    revisionIds: [...new Set(comparisonRevisions.flat())],
    comparisonRevisions,
    topic: topicWithoutMentions(text, [...models, ...versions])
  };
}

function resolveProductComparison(
  text: string,
  byAlias: ReadonlyMap<string, CatalogModelCandidate[]>,
  models = matchCatalogModels(text, byAlias)
): CatalogRagScope | undefined {
  if (hasUnknownWordNumberModel(text, models, byAlias) || models.some((mention) => hasUnmatchedModelQualifier(text, mention, byAlias))) return { revisionIds: [], topic: text, unmatchedModel: true };

  const lastModel = models.at(-1);
  const particle = lastModel && text.slice(lastModel.end).match(catalogParticle)?.[0];
  const operandEnd = lastModel && particle && /^(?:의|에서(?:는|의|부터)?|은|는|이|가)$/u.test(particle) ? lastModel.end : text.length;
  const joins = [...text.matchAll(new RegExp(comparisonJoin.source, "giu"))]
    .filter(({ index }) => index < operandEnd && !models.some(({ start, end }) => index > start && index < end));
  if (joins.length) {
    const edges = [...joins.map(({ index }) => index), text.length];
    const sides = edges.map((end, index) => text.slice(index ? joins[index - 1].index + joins[index - 1][0].length : 0, end).trim());
    const sideModels = sides.map((side) => matchCatalogModels(side, byAlias));
    const namesAnOperand = sideModels.some((mentions, index) => mentions.some(({ start, end }) =>
      (index > 0 && start === 0) || (index < sides.length - 1 && end === sides[index].length)));
    if (namesAnOperand && sideModels.some((mentions) => !mentions.length)) return { revisionIds: [], topic: text };
  }

  const versions = versionMentions(text);
  const requestedVersions = new Set(versions.map(({ key }) => key));
  if (requestedVersions.size > 1) return resolveEditionComparison(text, models, byAlias, versions);

  const comparedProducts = new Map<string, { revisions: Set<string>; aliases: Set<string> }>();
  for (const { key } of models) {
    const candidates = byAlias.get(key)!;
    const products = new Set(candidates.map(({ product }) => product));
    if (products.size !== 1) return undefined;
    const product = candidates[0].product;
    const group = comparedProducts.get(product) ?? { revisions: new Set<string>(), aliases: new Set<string>() };
    group.aliases.add(key);
    for (const { revisionId, versions: labels } of candidates) {
      if (revisionId && (!requestedVersions.size || labels.some((label) => matchesCatalogVersion(label, requestedVersions)))) group.revisions.add(revisionId);
    }
    comparedProducts.set(product, group);
  }
  const groups = [...comparedProducts.values()];
  const comparisonRevisions = groups.map(({ revisions }) => [...revisions]);
  const topic = topicWithoutMentions(text, [...models, ...versions]);
  if (models.length === 1) return { revisionIds: comparisonRevisions.flat(), topic };
  if (groups.length === 1 && models.length === 2 && joins.length) {
    const [left, right] = models.map(({ key }) => key);
    if (left === right || left.endsWith(` ${right}`) || right.endsWith(` ${left}`)) return { revisionIds: [], topic: text };
    const forModel = (alias: string) => byAlias.get(alias)!.flatMap(({ revisionId, versions: labels }) =>
      revisionId && (!requestedVersions.size || labels.some((label) => matchesCatalogVersion(label, requestedVersions))) ? [revisionId] : []);
    const leftRevisions = [...new Set(forModel(left))];
    const rightRevisions = [...new Set(forModel(right))];
    if (!leftRevisions.length || !rightRevisions.length) return { revisionIds: [], topic: text };
    const revisionIds = leftRevisions.filter((id) => rightRevisions.includes(id));
    if (!revisionIds.length) return {
      revisionIds: [...leftRevisions, ...rightRevisions], topic,
      comparisonRevisions: [leftRevisions, rightRevisions], comparisonAliases: [[left], [right]]
    };
    return { revisionIds, topic, sharedModelAliases: [left, right] };
  }
  if (comparisonRevisions.length < 2) return undefined;
  if (comparisonRevisions.some((revisions) => !revisions.length)) return { revisionIds: [], topic: text };
  return { revisionIds: comparisonRevisions.flat(), comparisonRevisions, comparisonAliases: groups.map(({ aliases }) => [...aliases]), topic };
}

function resolveScope(
  text: string,
  byAlias: Map<string, CatalogModelCandidate[]>,
  followUpVersions: Mention[] = []
): CatalogRagScope | undefined {
  if (comparison.test(text)) return undefined;
  const models = matchCatalogModels(text, byAlias);
  if (hasUnknownWordNumberModel(text, models, byAlias) || models.some((mention) => hasUnmatchedModelQualifier(text, mention, byAlias))) return { revisionIds: [], topic: text, unmatchedModel: true };
  if (separateAnswers.test(text) && [...text.matchAll(new RegExp(comparisonJoin.source, "giu"))].some(({ index, 0: join }) =>
    models.some(({ start, end }) => (end <= index && !text.slice(end, index).trim()) ||
      (index + join.length <= start && !text.slice(index + join.length, start).trim()))
  )) return resolveProductComparison(text, byAlias, models);
  const candidates = models.flatMap((mention) => byAlias.get(mention.key) ?? []);
  const products = new Set(candidates.map((record) => record.product));
  if (products.size !== 1) {
    if (products.size > 1 && procedureTransfer.test(text)) return { revisionIds: [], topic: text, unmatchedModel: true };
    return undefined;
  }

  const versions = versionMentions(text);
  const requested = followUpVersions.length ? followUpVersions : versions;
  if (!followUpVersions.length) {
    const editionComparison = resolveEditionComparison(text, models, byAlias, requested);
    if (editionComparison) return editionComparison;
  }
  const version = new Set(requested.map((mention) => mention.key));
  const revisionIds = new Set<string>();
  for (const record of candidates) {
    if (!record.revisionId) continue;
    if (version.size !== 1 || record.versions.some((label) => matchesCatalogVersion(label, version))) {
      revisionIds.add(record.revisionId);
    }
  }

  const aliases = new Set(models.map(({ key }) => key));
  return {
    revisionIds: [...revisionIds],
    topic: topicWithoutMentions(text, version.size === 1 ? [...models, ...versions] : models),
    ...(aliases.size === 1 && { modelAlias: [...aliases][0] })
  };
}

function localizedModelFamily(key: string) {
  const number = key.search(/\d/);
  if (number < 0) return undefined;
  const family = key.slice(0, number).trimEnd();
  return /[가-힣]/.test(family) ? family : undefined;
}

const followUpPrefix = /^(?:그럼|그러면|그렇다면)(?:\s*,\s*|\s+)/u;

function componentCategory(text: string, labels: RegExp | undefined) {
  if (!labels) return undefined;
  const matches = [...text.matchAll(labels)];
  const component = matches.find(({ index, 0: label }) =>
    /^\s+(?:문|도어|손잡이|뚜껑|덮개|필터|버튼|전원선|물통|내벽)(?=$|\s|[?!.,]|[은는이가을를에도의])/u.test(text.slice(index + label.length)));
  if (!component) return undefined;
  const prefix = text.slice(0, component.index);
  return { name: component[0], qualified: prefix.replace(followUpPrefix, "") !== "" || matches.length > 1 };
}

function startsIndependentScope(
  text: string,
  catalogLabels: RegExp | undefined,
  aliases: ReadonlyMap<string, CatalogModelCandidate[]>,
  localizedFamilies: ReadonlySet<string>
) {
  if (text.length > 1500 || comparison.test(text) || productSwitch.test(text)) return true;
  if (new Set(versionMentions(text).map((mention) => mention.key)).size > 1) return true;
  const topic = text.replace(technicalCode, " ");
  if (modelMentions(topic).length > 0) return true;
  if (catalogMentions(topic).some(({ key }) => aliases.has(key) || localizedFamilies.has(localizedModelFamily(key) ?? ""))) return true;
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
): CatalogRagScope | undefined {
  const text = normalizeModelPunctuation(question);
  const byAlias = new Map<string, CatalogModelCandidate[]>();
  for (const record of records) {
    const group = byAlias.get(record.alias) ?? [];
    group.push(record);
    byAlias.set(record.alias, group);
  }

  if (comparison.test(text)) return resolveProductComparison(text, byAlias);
  const explicit = resolveScope(text, byAlias);
  // A manufacturer followed by a model code cannot be matched by a generic feature alone.
  if (!explicit && !records.length && /^[가-힣]{2,}\s+[a-z]{2,6}\d{2,}[a-z]?(?:의|에서|은|는|\s|$)/iu.test(text)) {
    return { revisionIds: [], topic: text, unmatchedModel: true };
  }
  if (explicit || !previousQuestions.length) return explicit;

  const localizedFamilies = new Set<string>();
  for (const alias of byAlias.keys()) {
    const family = localizedModelFamily(alias);
    if (family) localizedFamilies.add(family);
  }
  const labels = catalogLabels.map((label) => label.normalize("NFKC").trim())
    .filter((label) => label.length > 1)
    .sort((left, right) => right.length - left.length)
    .map((label) => label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const catalogLabel = labels.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${labels.join("|")})`, "giu") : undefined;
  const component = componentCategory(text, catalogLabel);
  if (startsIndependentScope(text, component ? undefined : catalogLabel, byAlias, localizedFamilies)) return undefined;

  const currentVersions = versionMentions(text);
  let followUpVersions = currentVersions;
  const components = component ? [component] : [];
  for (const previous of previousQuestions) {
    const earlier = normalizeModelPunctuation(previous);
    const inherited = resolveScope(earlier, byAlias, followUpVersions);
    if (inherited?.comparisonRevisions || inherited?.sharedModelAliases) return undefined;
    if (inherited) {
      if (components.length) {
        const candidates = records.filter((record) => record.revisionId && inherited.revisionIds.includes(record.revisionId));
        if (!candidates.length || candidates.some((record) => !record.categoryName)) return undefined;
        if (components.some(({ name, qualified }) => qualified || candidates.some(({ categoryName }) => !categoryName?.endsWith(name)))) {
          return { revisionIds: [], topic: text, unmatchedModel: true };
        }
      }
      return {
        revisionIds: inherited.revisionIds,
        topic: topicWithoutMentions(text, currentVersions).replace(followUpPrefix, ""),
        ...(inherited.modelAlias && { modelAlias: inherited.modelAlias, inheritedModel: true }),
        ...(followUpVersions.length === 0 && { previousQuestion: previousQuestions[0] })
      };
    }
    const earlierComponent = componentCategory(earlier, catalogLabel);
    if (earlierComponent?.qualified || startsIndependentScope(earlier, earlierComponent ? undefined : catalogLabel, byAlias, localizedFamilies)) return undefined;
    if (earlierComponent) components.push(earlierComponent);
    if (!followUpVersions.length) followUpVersions = versionMentions(earlier);
  }
  return undefined;
}
