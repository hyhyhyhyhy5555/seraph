type SpecificationKind = "memory" | "flash" | "clock" | "wireless" | "battery";

export type SpecificationIntent = {
  kind: SpecificationKind;
  terms: string[];
};

const memory = /\b(?:sram|dram|ram|memory)\b|메모리/i;
const flash = /\bflash\b|플래시|내장\s*저장\s*(?:공간|용량|장치)/i;
const clock = /\bclock\b|클록|클럭/i;
const wireless = /\b(?:wi[\s-]?fi|wireless)\b|무선/i;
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
  battery: ["battery", "batteries", "배터리", "mah"]
};

function withoutFlashMemory(topic: string) {
  return topic.replace(/\bflash\s+memory\b|플래시\s*메모리/gi, "");
}

export function getSpecificationIntent(topic: string): SpecificationIntent | undefined {
  const question = topic.normalize("NFKC").trim();
  if (otherTopic.test(question)) return undefined;

  const concepts: Record<SpecificationKind, boolean> = {
    memory: memory.test(withoutFlashMemory(question)),
    flash: flash.test(question),
    clock: clock.test(question),
    wireless: wireless.test(question),
    battery: battery.test(question)
  };
  const kinds = (Object.keys(concepts) as SpecificationKind[]).filter((kind) => concepts[kind]);
  if (kinds.length !== 1) return undefined;
  const kind = kinds[0];
  const focused = {
    memory: capacityQuestion.test(question) || /\b(?:sram|dram|ram)\s*[?？]?$/i.test(question),
    flash: capacityQuestion.test(question) || /내장\s*저장\s*공간/.test(question),
    clock: clockQuestion.test(question),
    wireless: frequencyQuestion.test(question),
    battery: capacityQuestion.test(question)
  };
  return focused[kind] ? { kind, terms: terms[kind] } : undefined;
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
  }
}

export function hasGroundedSpecificationAnswer(question: string, answer: string, excerpts: readonly string[]): boolean {
  const intent = getSpecificationIntent(question);
  if (!intent) return true;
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
