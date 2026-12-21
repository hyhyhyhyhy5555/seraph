import { modelKey } from "./modelIdentity";

const battery = /배터리|전지|\bbatter(?:y|ies)\b/iu;
const swelling = /부풀|부푼|팽창|볼록|\b(?:swollen|swelling|bulging|bulged)\b/iu;

export function reportsBatterySwelling(question: string) {
  return battery.test(question) && swelling.test(question);
}

// A routine calibration cannot establish that it is suitable for another device.
export function transferredBatteryModel(question: string) {
  const text = modelKey(question);
  const model = String.raw`([a-z][a-z\d-]*(?:\s+)?\d+[a-z\d+-]*)`;
  const korean = new RegExp(String.raw`(?:같은|동일한)\s*(?:방법|절차)(?:으로|로)\s*${model}\s*(?:의\s*)?배터리`, "iu");
  const english = new RegExp(String.raw`\bsame\s+(?:method|procedure)\s+(?:on|for)\s+(?:the\s+)?${model}(?:['’]s)?\s+battery\b`, "iu");
  return (korean.exec(text) ?? english.exec(text))?.[1];
}
