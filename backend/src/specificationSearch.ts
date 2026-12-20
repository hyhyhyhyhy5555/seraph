type SpecificationKind = "memory" | "flash" | "clock" | "wireless" | "battery" | "card";
type CapacityBound = "minimum" | "maximum";

export type SpecificationIntent = {
  kind: SpecificationKind;
  terms: string[];
  bound?: CapacityBound;
};

const memory = /\b(?:sram|dram|ram|memory)\b|메모리/i;
const flash = /\bflash\b|플래시|내장\s*저장\s*(?:공간|용량|장치)/i;
const clock = /\bclock\b|클록|클럭/i;
const wireless = /\b(?:wi[\s-]?fi|wireless)\b|무선/i;
const card = /\b(?:micro\s*sd|sd(?:hc|xc)?|memory\s+card)\b|메모리\s*카드/i;
const maximum = /최대|상한|\b(?:max(?:imum)?|up to|no more than)\b/i;
const minimum = /최소|하한|\b(?:min(?:imum)?|at least|no less than)\b/i;
const battery = /\b(?:battery|batteries)\b|배터리/i;
const capacityQuestion = /용량|크기|얼마|몇\s*(?:gb|mb|kb)|\b(?:capacity|size|how much)\b/i;
const frequencyQuestion = /주파수|대역|\b(?:frequency|band)\b/i;
const clockQuestion = /최대|속도|주파수|\b(?:speed|frequency|maximum|max)\b/i;
const otherTopic = /충전|복사|수리|설정|설치|교체|연결|비교|차이|블루투스|\b(?:charging|charge|copy|repair|setup|configure|install|replace|connect|compare|comparison|difference|vs|versus|bluetooth)\b/i;
const byteCapacity = /(?<![a-z0-9_.,])\d+(?:[.,]\d+)?\s*(?:[kmgt]i?b|킬로바이트|메가바이트|기가바이트|테라바이트)(?![a-z0-9_])/i;
const frequency = /(?<![a-z0-9_.,])\d+(?:[.,]\d+)?\s*(?:[kmg]?hz|킬로헤르츠|메가헤르츠|기가헤르츠|헤르츠)(?![a-z0-9_])/i;
const batteryCapacity = /(?<![a-z0-9_.,])\d+(?:[.,]\d+)?\s*(?:m?ah|m?wh|밀리암페어시|암페어시|와트시)(?![a-z0-9_])/i;

const terms: Record<SpecificationKind, string[]> = {
  memory: ["sram", "ram", "dram", "메모리", "memory"],
  flash: ["flash", "플래시", "내장", "저장"],
  clock: ["clock", "클록", "클럭"],
  wireless: ["wi", "fi", "wifi", "wireless", "무선", "주파수"],
  battery: ["battery", "batteries", "배터리", "mah"],
  card: ["microsd", "sd", "메모리", "카드", "memory", "card"]
};

function withoutFlashMemory(topic: string) {
  return topic.replace(/\bflash\s+memory\b|플래시\s*메모리/gi, "");
}

export function getSpecificationIntent(topic: string): SpecificationIntent | undefined {
  const question = topic.normalize("NFKC").trim();
  if (otherTopic.test(question)) return undefined;

  const concepts: Record<SpecificationKind, boolean> = {
    memory: memory.test(withoutFlashMemory(question).replace(new RegExp(card.source, "gi"), "")),
    flash: flash.test(question),
    clock: clock.test(question),
    wireless: wireless.test(question),
    battery: battery.test(question),
    card: card.test(question)
  };
  const kinds = (Object.keys(concepts) as SpecificationKind[]).filter((kind) => concepts[kind]);
  if (kinds.length !== 1) return undefined;
  const kind = kinds[0];
  const focused = {
    memory: capacityQuestion.test(question) || /\b(?:sram|dram|ram)\s*[?？]?$/i.test(question),
    flash: capacityQuestion.test(question) || /내장\s*저장\s*공간/.test(question),
    clock: clockQuestion.test(question),
    wireless: frequencyQuestion.test(question),
    battery: capacityQuestion.test(question),
    card: capacityQuestion.test(question) && !/속도|성능|등급|\b(?:speed|performance|class)\b/i.test(question)
  };
  if (!focused[kind]) return undefined;
  if (kind === "card") {
    const max = maximum.test(question);
    const min = minimum.test(question);
    if (max && min) return undefined;
    return { kind, terms: terms[kind], bound: max ? "maximum" : min ? "minimum" : undefined };
  }
  return { kind, terms: terms[kind] };
}

function cardCapacityValues(text: string, bound?: CapacityBound): string[] {
  const normalized = text.normalize("NFKC").replaceAll("**", "");
  return normalized.split(/[.!?]\s+|[;\n]/).flatMap((statement) => {
    const capacities = [...statement.matchAll(new RegExp(byteCapacity.source, "gi"))];
    return capacities.filter((match, index) => {
      if (!bound) return true;
      // Limit the qualifier to the text surrounding this specific measurement.
      const start = match.index!;
      const end = start + match[0].length;
      const previous = capacities[index - 1];
      const next = capacities[index + 1];
      const before = statement.slice(previous ? previous.index! + previous[0].length : 0, start).slice(-40);
      const after = statement.slice(end, next?.index).slice(0, 20);
      const qualifiers = [...before.matchAll(new RegExp(maximum.source + "|" + minimum.source, "gi"))];
      const qualifier = qualifiers.at(-1);
      const suffix = bound === "maximum" ? /^\s*(?:까지|이하|or less\b|maximum\b|max\b)/i : /^\s*(?:이상|or more\b|minimum\b|min\b)/i;
      const expected = bound === "maximum" ? maximum : minimum;
      const qualified = qualifier && expected.test(qualifier[0]) &&
        !/명시되지|기재되지|확인되지|알 수 없|없습니다|\b(?:unknown|unspecified|not (?:stated|specified|listed|provided))\b/i.test(before.slice(qualifier.index));
      return suffix.test(after) || Boolean(qualified);
    }).map(([value]) => value.toLowerCase().replace(/\s+/g, ""));
  });
}

export function matchesSpecificationEvidence(intent: SpecificationIntent, content: string): boolean {
  const text = content.normalize("NFKC");
  switch (intent.kind) {
    case "memory":
      return memory.test(withoutFlashMemory(text)) && byteCapacity.test(text);
    case "flash":
      return flash.test(text) && byteCapacity.test(text);
    case "clock":
      return clock.test(text) && frequency.test(text);
    case "wireless":
      return text.split(/[.!?]\s+|[;,\n]/).some((statement) =>
        wireless.test(statement) && frequency.test(statement) && !clock.test(statement));
    case "battery":
      return battery.test(text) && batteryCapacity.test(text);
    case "card":
      return card.test(text) && cardCapacityValues(text, intent.bound).length > 0;
  }
}

export function hasGroundedSpecificationAnswer(question: string, answer: string, excerpts: readonly string[]): boolean {
  const intent = getSpecificationIntent(question);
  if (!intent) return true;
  if (intent.kind === "card") {
    const stated = cardCapacityValues(answer);
    const supported = new Set(excerpts.filter((excerpt) => card.test(excerpt)).flatMap((excerpt) => cardCapacityValues(excerpt, intent.bound)));
    const opposite = intent.bound === "maximum" ? "minimum" : "maximum";
    return stated.length > 0 && stated.every((value) => supported.has(value)) &&
      (!intent.bound || cardCapacityValues(answer, opposite).length === 0);
  }
  const quantity = intent.kind === "memory" || intent.kind === "flash" ? byteCapacity : intent.kind === "battery" ? batteryCapacity : frequency;
  const values = (text: string) => [...text.normalize("NFKC").replaceAll("**", "").matchAll(new RegExp(quantity.source, "gi"))]
    .map(([value]) => value.toLowerCase().replace(/\s+/g, ""));
  const stated = values(answer);
  const supported = new Set(excerpts.flatMap(values));
  if (!stated.length || !stated.every((value) => supported.has(value))) return false;

  const genericMemory = intent.kind === "memory" && !/\b(?:sram|dram|ram)\b/i.test(question);
  const includesBoth = (text: string) => memory.test(withoutFlashMemory(text)) && flash.test(text) && new Set(values(text)).size > 1;
  return !genericMemory || !excerpts.some(includesBoth) || includesBoth(answer);
}
