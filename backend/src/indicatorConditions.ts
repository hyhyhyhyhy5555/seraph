const indicator = /\b(?:leds?|(?:status |indicator )lights?|indicators?)\b|표시등|램프|(?:빨간|초록|노란|주황|파란|흰)\s*불/iu;
const dark = /\b(?:unlit|no light)\b|\b(?:led|light|indicator)\s+(?:is |stays |remains )?off\b|(?:표시등|led|램프)(?:이|가|은|는)?\s*(?:완전히\s*)?꺼(?:져|지)/iu;
const colors = {
  red: /\bred\b|빨간색|빨간\s*불|붉은색|적색/iu,
  green: /\bgreen\b|녹색|초록색|초록\s*불/iu,
  yellow: /\byellow\b|노란색|노란\s*불|황색/iu,
  amber: /\bamber\b|호박색/iu,
  orange: /\borange\b|주황색|주황\s*불/iu,
  blue: /\bblue\b|파란색|파란\s*불|청색/iu,
  white: /\bwhite\b|흰색|흰\s*불|백색/iu,
  purple: /\b(?:purple|violet)\b|보라색|자주색/iu
};
const blinking = /\b(?:blink|flash)(?:s|ed|ing)?\b|깜빡|점멸/iu;
const steady = /\b(?:solid|steady|continuously lit)\b|계속\s*켜|지속\s*점등|고정\s*점등/iu;

const notCharging = /(?:\bnot|n['’]t)\s+(?:(?:currently|being)\s+)?charg(?:ing|ed)\b|충전\s*(?:중이?\s*(?:아니|아닙)|(?:하지|되지|되고\s*있지)\s*않)/iu;
const charging = /\b(?:charging(?!\s+(?:indicator|light|led|state|status|port|cable)\b)|being charged)\b|충전\s*(?:중|됩니|된다|되고|되는|합니다|하고)/iu;
const sleeping = /\b(?:sleep|asleep|suspend(?:ed|ing)?|standby)\b|절전\s*(?:상태|모드)|대기\s*(?:상태|모드)/iu;
const off = /(?:전원|노트북|컴퓨터|기기|장치|본체)(?:이|가|은|는|을|를)?\s*(?:완전히\s*)?(?:꺼진|꺼졌|꺼져(?!\s*있지)|끈)|\b(?:(?:the\s+)?(?:device|laptop|computer|system|power|unit|phone)\s+(?:(?:is|being)\s+)?(?:(?:powered|switched|turned)\s+)?off|(?:while|when|with)\s+(?:it\s+)?(?:is\s+)?powered\s+off)\b/iu;
const on = /(?:전원|노트북|컴퓨터|기기|장치|본체)(?:이|가|은|는|을|를)?\s*(?:켜진|켜졌|켜져(?!\s*있지)|켠)|\b(?:(?:the\s+)?(?:device|laptop|computer|system|power|unit|phone)\s+(?:(?:is|being)\s+)?(?:(?:powered|switched|turned)\s+)?on|(?:while|when|with)\s+(?:it\s+)?(?:is\s+)?powered\s+on)\b/iu;
const exception = /\b(?:unless|except|(?:regardless|irrespective)\s+of|not\s+(?:required|necessary|needed))\b|제외|무관하게|상관없이|관계없이|아닌\s*경우|상태(?:가|는)?\s*아니|필요(?:가|는)?\s*없/iu;
const conditionalPrefix = /^(?:if|when|while|with)\b|(?:상태에서|동안|일\s*때|때는?|있으면)$/iu;
const trailingCondition = /^(?:but\s+)?only\s+(?:when|while|with)\b/iu;

function normalize(text: string) {
  return text.normalize("NFKC").replace(/[*`]/g, "").replace(/\s+/g, " ").trim();
}

function readSignal(text: string) {
  const cues = Object.entries(colors).filter(([, pattern]) => pattern.test(text)).map(([color]) => color);
  if (!cues.length && dark.test(text)) cues.push("dark");
  const motion = blinking.test(text) ? "blink" : steady.test(text) ? "steady" : undefined;
  return { cues, motion };
}

function readOutcome(text: string) {
  if (notCharging.test(text)) return "notCharging";
  if (charging.test(text)) return "charging";
  if (sleeping.test(text)) return "sleeping";
  return undefined;
}

function readPower(text: string) {
  const isOff = off.test(text);
  const isOn = on.test(text);
  return isOff === isOn ? undefined : isOff ? "off" : "on";
}

function splitSignalClaims(text: string) {
  const parts: string[] = [];
  let start = 0;
  for (const join of text.matchAll(/(?:이고|이며|고)\s+|\b(?:and|whereas|while)\s+/giu)) {
    const next = join.index + join[0].length;
    const left = text.slice(start, join.index);
    const opening = text.slice(next).split(/\s+/u, 3).join(" ");
    if ((!readSignal(left).cues.length && !readPower(left)) || !readSignal(opening).cues.length) continue;
    parts.push(left);
    start = next;
  }
  parts.push(text.slice(start));
  return parts;
}

function statements(text: string) {
  return text.split(/(?<=[.!?。])\s+|[;；\n]+/u).flatMap((sentence) => {
    const parts = normalize(sentence).split(/[,，]\s*|(?<=지만|으나)\s+/u).flatMap(splitSignalClaims);
    return parts.map((part, index) => {
      const previous = parts[index - 1];
      const following = parts[index + 1];
      if (following && readOutcome(part) && trailingCondition.test(following) && readPower(following)) return `${part}, ${following}`;
      if (!previous || readOutcome(previous)) return part;
      if ((readPower(previous) && conditionalPrefix.test(previous)) ||
        (readSignal(previous).cues.length && !readSignal(part).cues.length && readOutcome(part))) return `${previous}, ${part}`;
      return part;
    });
  });
}

export function hasGroundedIndicatorConditions(question: string, answer: string, excerpts: readonly string[]) {
  const rules = excerpts.filter((text) => indicator.test(text)).flatMap((text) => statements(text).flatMap((statement) => {
    const { cues, motion } = readSignal(statement);
    const outcome = readOutcome(statement);
    const power = readPower(statement);
    return cues.length === 1 && outcome && power && !exception.test(statement) ? [{ cue: cues[0], motion, outcome, power }] : [];
  }));
  if (!rules.length) return true;

  const asked = readSignal(normalize(question));
  return statements(answer).every((statement) => {
    const outcome = readOutcome(statement);
    if (!outcome) return true;
    const described = readSignal(statement);
    const cues = described.cues.length ? described.cues : asked.cues;
    const matching = rules.filter((rule) => cues.includes(rule.cue) &&
      (rule.outcome === outcome || (rule.outcome !== "sleeping" && outcome !== "sleeping")));
    if (!matching.length) return true;
    if (cues.length !== 1) return false;

    const motion = described.motion ?? (asked.cues.includes(cues[0]) ? asked.motion : undefined);
    const applicable = matching.filter((rule) => !rule.motion || !motion || rule.motion === motion);
    const power = readPower(statement);
    return applicable.length > 0 && !exception.test(statement) &&
      applicable.every((rule) => rule.outcome === outcome && rule.power === power);
  });
}
