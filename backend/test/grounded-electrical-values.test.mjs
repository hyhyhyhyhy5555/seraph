import assert from "node:assert/strict";
import { test } from "node:test";

import { explicitEvidenceRequest, hasGroundedElectricalValues, matchesExplicitEvidenceRequest } from "../src/groundedAnswer.ts";

const power = "권장 어댑터는 27 W입니다. 5 V, 3 A 전원에서는 주변기기에 600 mA를 공급합니다.";

test("requires power supply current evidence for an explicit amperage request", () => {
  const request = explicitEvidenceRequest("Fan size 140mm만 알면 전원 어댑터는 무조건 몇 A를 사면 되나요?");
  assert.ok(request?.supplyCurrent);
  assert.equal(matchesExplicitEvidenceRequest(request, "140mm 팬은 같은 풍량을 더 낮은 속도로 냅니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "전원 어댑터는 12V입니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "전원 어댑터는 12V이며 전체 팬 전류에 맞춰 선택합니다."), true);
  assert.equal(matchesExplicitEvidenceRequest(request, "Use a 12 V, 3 A power supply."), true);
  assert.equal(explicitEvidenceRequest("팬 크기는 몇 mm인가요?"), undefined);
});

test("requires documented treatment limits when asked whether filtered water can be drunk directly", () => {
  const request = explicitEvidenceRequest("정수기에서 나온 물은 소독 안 하고 바로 마셔도 되나요?");
  assert.ok(request?.waterSafety);
  assert.equal(matchesExplicitEvidenceRequest(request, "Filtered water is safe to drink."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "물을 여과하면 탁도가 줄어듭니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "모든 병원체를 제거하지 못하므로 여과수를 소독하도록 권장합니다."), true);
  assert.equal(explicitEvidenceRequest("그냥 마셔도 되나요?")?.waterSafety, undefined);
  assert.ok(explicitEvidenceRequest("그냥 마셔도 되나요?", true)?.waterSafety);
  assert.ok(explicitEvidenceRequest("여과수가 안전한 식수인가요?")?.waterSafety);
  const chemical = explicitEvidenceRequest("필터로 농약이 섞인 물을 안전한 식수로 바꿀 수 있나요?");
  assert.ok(chemical?.chemicalWaterSafety?.pesticide);
  assert.equal(chemical.waterSafety, undefined);
  assert.equal(matchesExplicitEvidenceRequest(chemical, "병원체 제거를 위해 여과수를 소독합니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(chemical, "농약을 제거할 수 없습니다."), true);
  const initial = explicitEvidenceRequest("생물층이 처음 설치된 날 완성되어 소독이 필요 없나요?");
  assert.ok(initial?.initialWaterTreatment);
  assert.equal(matchesExplicitEvidenceRequest(initial, "생물층이 형성될 때까지 물이 있어야 합니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(initial, "생물층은 약 30일이 걸리며 여과수는 소독해야 합니다."), true);
  assert.equal(explicitEvidenceRequest("생물층에 염소를 넣어 소독해도 되나요?"), undefined);
});

test("requires certificate number and validity evidence when explicitly requested", () => {
  const request = explicitEvidenceRequest("이 제품의 한국 KC·NSF 인증 번호와 유효기간은?");
  assert.ok(request?.certification?.validity);
  assert.equal(matchesExplicitEvidenceRequest(request, "제품에 여과용 모래를 넣습니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "KC 인증 번호는 AB123입니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "KC 인증 번호는 AB123이며 유효기간은 2026년 10월까지입니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "KC 인증 번호는 AB123, NSF 인증 번호는 CD456이며 유효기간은 2026년 10월까지입니다."), true);
});

test("requires an actual measurement method and the requested vessel volume for flow testing", () => {
  const request = explicitEvidenceRequest("500mL 물병으로 유량을 재면 얼마 걸려야 하나요?");
  assert.ok(request?.flowMeasurement);
  assert.equal(matchesExplicitEvidenceRequest(request, "설계 유량은 400mL/분입니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "유량 측정은 1분간 400mL를 받아 확인합니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "500mL 병으로 유량을 측정하면 1분 15초 이상입니다."), true);
});

test("does not substitute a rinse or general power description for spin-cycle evidence", () => {
  const procedure = explicitEvidenceRequest("마지막 헹굼 후 어떻게 탈수해요?");
  assert.equal(matchesExplicitEvidenceRequest(procedure, "깨끗한 물로 3분 헹굽니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(procedure, "수동 압착 탈수로 물기를 짭니다."), true);
  const speed = explicitEvidenceRequest("1400 rpm 자동 회전 탈수 되나요?");
  assert.ok(speed?.spin?.rate);
  assert.equal(matchesExplicitEvidenceRequest(speed, "전기를 사용하지 않습니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(speed, "자동 회전 탈수 속도(RPM) 사양은 없습니다."), true);
});

test("rejects current generated with a different number or unit from the cited excerpt", () => {
  assert.equal(hasGroundedElectricalValues("5 V, 3 A 전원에서는 6.000 A로 제한됩니다.", [power]), false);
  assert.equal(hasGroundedElectricalValues("주변기기에 600 A를 공급합니다.", [power]), false);
  assert.equal(hasGroundedElectricalValues("주변기기에 0.6 A를 공급합니다.", [power]), false);
});

test("accepts quantities in the citations with different case, spacing or width", () => {
  const answer = "２７ｗ 어댑터에서 **5 V**, 3a와 ６００ ㎃를 사용합니다. 대기 전력은 50 mW입니다.";
  assert.equal(hasGroundedElectricalValues(answer, [power, "대기 전력 50mw"]), true);
  assert.equal(hasGroundedElectricalValues(answer, [power]), false);
});

test("recognizes written Korean units and preserves milli and mega prefixes", () => {
  assert.equal(hasGroundedElectricalValues("27와트에서 5볼트와 600밀리암페어를 공급합니다.", [power]), true);
  assert.equal(hasGroundedElectricalValues("주변기기에 600암페어를 공급합니다.", [power]), false);
  assert.equal(hasGroundedElectricalValues("전류 600 MA", [power]), false);
  assert.equal(hasGroundedElectricalValues("발전 용량 50 mW", ["장치 발전 용량 50 MW"]), false);
  assert.equal(hasGroundedElectricalValues("발전 용량 50 ㎿", ["장치 발전 용량 50 MW"]), true);
});

test("checks both bounds in a range with a trailing unit", () => {
  assert.equal(hasGroundedElectricalValues("입력 4.5–5.5 V", ["입력: 4.5~5.5V"]), true);
  assert.equal(hasGroundedElectricalValues("입력 2–5.5 V", ["입력: 4.5~5.5V"]), false);
});

test("ignores identifiers, revisions and standalone numbers", () => {
  assert.equal(hasGroundedElectricalValues("ZX-24W의 iOS 7.1 설정을 3단계에서 확인합니다.", []), true);
  assert.equal(hasGroundedElectricalValues("입력 24 W", ["ZX-24W 모델 안내"]), false);
});
