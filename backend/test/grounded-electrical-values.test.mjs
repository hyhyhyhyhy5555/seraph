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
