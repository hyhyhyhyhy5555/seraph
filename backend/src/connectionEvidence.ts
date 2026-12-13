import { modelKey } from "./modelIdentity";

const directConnection = /\b(?:(?:how|where) (?:i|we|you) (?:can|should|would)|(?:can|could|do|should|would) (?:i|we|you)) (?:safely )?(?:connect|plug|attach) (.+)/u;
const indirectConnection = /\b(?:can|do|does|should|would) (.+?) (?:connect|plug|go|attach)\b(?: (?:in|into|on|to|as) (.+))?/u;
const portQuestion = /^(?:how|where|(?:which|what) (?:[a-z0-9-]+ ){0,2}(?:connector|port|socket|jack))$/u;
const locationPrefix = /\b(?:where|(?:which|what) (?:[a-z0-9-]+ ){0,2}(?:connector|port|socket|jack)) (?:in|of|on|to) (.+)$/u;
const referenceWords = new Set([
  "a", "an", "the", "my", "our", "your", "its", "this", "that", "it", "them", "in", "into", "to", "on", "and", "or", "please"
]);
const sentenceBoundary = /[?!;]|\.(?=\s|$)/u;
const connectorTerm = /포트|단자|\b(?:port|connector)\b/iu;
const pinTerm = /(?<!\d)핀|신호선|\b(?:pins?|signals?)\b/iu;
const hardwareInterface = /\b(?:UART|SWD)\b/gu;

function words(text: string) {
  return modelKey(text).replace(/['’]s\b/gu, "").replace(/\bwi[ -]fi\b/gu, "wifi").match(/[\p{L}\p{N}]+/gu) ?? [];
}

function mentionedParts(text: string) {
  return text.split(/ (?:when|after|before) /u, 1)[0].split(/ (?:to|into|in|on|with|as|using|via) /u);
}

function connectionPhrases(clause: string) {
  const direct = clause.match(directConnection);
  if (!direct) {
    const indirect = clause.match(indirectConnection);
    if (!indirect) return [];

    const prefix = clause.slice(0, indirect.index).trimEnd();
    const location = prefix.match(locationPrefix)?.[1];
    if (prefix && !location && !portQuestion.test(prefix)) return [];
    return [indirect[1], ...mentionedParts(indirect[2] ?? ""), location ?? ""].filter(Boolean);
  }

  const tail = direct[1].replace(/^(?:to|into|in|on) /u, "");
  const location = clause.slice(0, direct.index).trimEnd().match(locationPrefix)?.[1];
  return [...mentionedParts(tail), location ?? ""].filter(Boolean);
}

function hasWord(excerpt: ReadonlySet<string>, word: string) {
  if (excerpt.has(word) || excerpt.has(`${word}s`) || excerpt.has(`${word}es`)) return true;
  if (word.endsWith("ies")) return excerpt.has(`${word.slice(0, -3)}y`);
  if (/(?:s|x|z|ch|sh)es$/u.test(word)) return excerpt.has(word.slice(0, -2));
  return word.length > 3 && word.endsWith("s") && !word.endsWith("ss") && excerpt.has(word.slice(0, -1));
}

function partDefinitions(text: string) {
  return text.split(/[,?!.;](?!\d)/u).flatMap((clause) => {
    const parts = modelKey(clause).match(/^(.+?) is (?:a|an|the) (.+)$/u);
    if (!parts) return [];

    const label = words(parts[1]).filter((word) => !referenceWords.has(word));
    const definition = words(parts[2]).filter((word) => !referenceWords.has(word));
    return label.length > 1 && label.at(-1) === definition.at(-1) ? [{ label, definition: new Set(definition) }] : [];
  });
}

export function connectionTargets(question: string) {
  return modelKey(question).split(sentenceBoundary).flatMap((clause) => connectionPhrases(clause.trim()))
    .map((part) => words(part).filter((word) => !referenceWords.has(word))).filter((target) => target.length > 0);
}

function labeledPorts(text: string) {
  const plain = text.normalize("NFKC").replace(/[`'"‘’“”]|\*\*/gu, "");
  return [...plain.matchAll(/\b([A-Z])\s*(?:포트|단자|[Pp]ort\b|[Cc]onnector\b)|\b(?:[Pp]ort|[Cc]onnector)\s+([A-Z])\b/gu)]
    .map(([, before, after]) => before ?? after);
}

export function hasGroundedConnectorLabel(question: string, answer: string, excerpts: readonly string[]) {
  if (!connectorTerm.test(question) || !pinTerm.test(question)) return true;
  const interfaces = new Set(question.toUpperCase().match(hardwareInterface));
  if (interfaces.size !== 1) return true;
  const [requested] = interfaces;

  // Only check a port explicitly labeled in the same sentence as the requested interface.
  const expected = new Set(excerpts.flatMap((excerpt) => excerpt.split(sentenceBoundary))
    .filter((sentence) => sentence.toUpperCase().match(hardwareInterface)?.includes(requested))
    .flatMap(labeledPorts));
  return expected.size !== 1 || labeledPorts(answer).includes([...expected][0]);
}

export function filterConnectionEvidence<T extends {
  revisionId: string; content: string; modelName: string | null; manufacturerName: string | null; contentType: string;
}>(
  targets: string[][], evidence: T[], applicability: ReadonlyMap<string, string[]>
) {
  if (!targets.length) return evidence;

  // Model labels choose the manual. The remaining words identify the part the procedure must cover.
  const supported = evidence.filter((item) => {
    const aliases = applicability.get(item.revisionId) ?? [];
    const names = [item.modelName ?? "", ...aliases, ...aliases.map((alias) => `${item.manufacturerName ?? ""} ${alias}`)];
    const modelWords = names.map(words).sort((left, right) => right.length - left.length);
    const partNames = targets.map((target) => {
      const prefix = modelWords.find((model) => model.length <= target.length && model.every((word, i) => word === target[i]));
      return target.slice(prefix?.length ?? 0);
    });
    const definitions = partDefinitions(item.content);
    return item.content.split(sentenceBoundary).some((sentence) => {
      const excerpt = new Set(words(sentence));
      return partNames.every((target) => target.every((word) => hasWord(excerpt, word)) || definitions.some(({ label, definition }) =>
        target.every((word) => hasWord(definition, word)) && label.every((word) => hasWord(excerpt, word))));
    });
  });

  if (evidence[0]?.contentType === "warning" && supported[0] !== evidence[0]) return [];
  return supported;
}
