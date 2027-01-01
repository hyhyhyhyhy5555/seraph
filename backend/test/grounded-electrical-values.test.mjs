import assert from "node:assert/strict";
import { test } from "node:test";

import { explicitEvidenceRequest, hasGroundedElectricalValues, matchesExplicitEvidenceRequest } from "../src/groundedAnswer.ts";

const power = "권장 어댑터는 27 W입니다. 5 V, 3 A 전원에서는 주변기기에 600 mA를 공급합니다.";

test("requires a storage temperature and an app download source for those questions", () => {
  const temperature = explicitEvidenceRequest("와인 보관에 권장하는 온도는 몇 도인가요?");
  assert.ok(temperature);
  assert.equal(matchesExplicitEvidenceRequest(temperature, "내부 온도 센서는 DS18B20입니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(temperature, "와인은 12°C에서 보관합니다."), true);
  const download = explicitEvidenceRequest("온도 알림을 보내는 휴대폰 앱은 어디서 다운로드하나요?");
  assert.ok(download);
  assert.equal(matchesExplicitEvidenceRequest(download, "휴대폰에 푸시 알림이 옵니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(download, "앱은 Google Play에서 다운로드하세요."), true);
  assert.equal(explicitEvidenceRequest("휴대폰 알림은 언제 오나요?"), undefined);
});

test("checks the cleaning target, dust bin action and wet filter reuse separately", () => {
  for (const [question, other, matching] of [
    ["키보드에도 이 청소기를 사용할 수 있나요?", "전원을 켜고 청소합니다.", "키보드와 좁은 구석을 청소할 수 있습니다."],
    ["먼지통을 어떻게 분리해서 비우나요?", "먼지통을 정기적으로 비웁니다.", "먼지통을 돌려 분리한 뒤 비웁니다."],
    ["필터를 넣을 때 먼지통 출구는 어느 방향을 향해야 하나요?", "먼지통을 세워 비웁니다.", "먼지통 출구가 위를 향하도록 놓습니다."],
    ["미세 필터를 물로 씻어 재사용할 수 있나요?", "필터를 털어 다시 사용할 수 있습니다.", "필터는 물로 씻지 마세요."]
  ]) {
    const request = explicitEvidenceRequest(question);
    assert.ok(request, question);
    assert.equal(matchesExplicitEvidenceRequest(request, other), false, question);
    assert.equal(matchesExplicitEvidenceRequest(request, matching), true, question);
  }
  assert.equal(explicitEvidenceRequest("키보드로 인쇄를 시작하려면 어떻게 하나요?"), undefined);
});

test("requires a sensor boundary decision and a disinfectant dilution ratio in their own contexts", () => {
  const threshold = explicitEvidenceRequest("센서에서 정확히 10cm일 때 펌프는 켜지나요?");
  assert.ok(threshold);
  assert.equal(matchesExplicitEvidenceRequest(threshold, "컵을 센서에서 10cm 미만으로 가까이 대면 펌프가 켜집니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(threshold, "센서에서 10cm 이상 떨어지면 펌프가 꺼집니다."), true);
  assert.equal(matchesExplicitEvidenceRequest(threshold, "정확히 10cm이거나 더 멀면 펌프가 꺼집니다."), true);
  assert.equal(matchesExplicitEvidenceRequest(threshold, "센서에서 20cm 이상 떨어지면 펌프가 꺼집니다."), false);
  const dilution = explicitEvidenceRequest("물통을 살균할 때 소독제 희석 비율은 얼마인가요?");
  assert.ok(dilution);
  assert.equal(matchesExplicitEvidenceRequest(dilution, "물통의 수위 센서는 개선 항목입니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(dilution, "물통에 2L의 물을 넣습니다. 소독제를 준비하세요."), false);
  assert.equal(matchesExplicitEvidenceRequest(dilution, "소독제와 물을 1:10 비율로 섞습니다."), true);
  assert.equal(matchesExplicitEvidenceRequest(dilution, "소독제 10mL를 물 1L에 희석합니다."), true);
  assert.equal(explicitEvidenceRequest("센서의 모델명은 무엇인가요?"), undefined);
});

test("requires the requested error code rather than a generic device procedure", () => {
  for (const question of ["오류 코드 E4는 무엇인가요?", "E4 오류가 떴어요", "error code e4"]) {
    const request = explicitEvidenceRequest(question);
    assert.equal(matchesExplicitEvidenceRequest(request, "전원을 확인하세요."), false);
    assert.equal(matchesExplicitEvidenceRequest(request, "E40 오류가 발생합니다."), false);
    assert.equal(matchesExplicitEvidenceRequest(request, "E4는 배수 오류입니다."), true);
  }
});

test("requires evidence about the requested fuel conversion before citing a stove procedure", () => {
  const request = explicitEvidenceRequest("장작 대신 LPG 가스를 연결하는 개조 순서를 알려줘.");
  assert.equal(matchesExplicitEvidenceRequest(request, "배출구의 너비는 19 cm이며 개조 지침은 아닙니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "LPG 연료로 개조하면 안 됩니다."), true);
  assert.equal(explicitEvidenceRequest("LPG 용량은 얼마인가요?"), undefined);
});

test("requires evidence for the requested operation, measurement or version transfer", () => {
  for (const [question, unrelated, relevant] of [
    ["사용 중 회전 브러시에 손을 넣어도 되나요?", "브러시로 바닥을 청소합니다.", "회전 브러시에 손을 넣지 마세요."],
    ["충전 시간은 몇 분인가요?", "충전할 때 도크로 이동합니다. 30분 동안 작동합니다.", "충전 시간은 90분입니다."],
    ["물을 몇 리터 채워야 하나요?", "용기 용량은 2 L입니다.", "물은 1 L를 채웁니다."],
    ["버전 1의 버튼 조작이 버전 2와 같은가요?", "버전 2와 버전 3의 버튼이 같습니다.", "버전 1과 버전 2의 버튼 조작은 같습니다."]
  ]) {
    const request = explicitEvidenceRequest(question);
    assert.ok(request, question);
    assert.equal(matchesExplicitEvidenceRequest(request, unrelated), false, question);
    assert.equal(matchesExplicitEvidenceRequest(request, relevant), true, question);
  }
});

test("requires the requested wattage and timer duration in the relevant clause", () => {
  const watts = explicitEvidenceRequest("전기난로의 소비 전력은 몇 W인가요?");
  assert.equal(matchesExplicitEvidenceRequest(watts, "외출할 때 전원을 끕니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(watts, "소비전력은 제품마다 다릅니다. 어댑터는 27 W입니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(watts, "소비전력은 1~1.5 W입니다."), true);
  const timer = explicitEvidenceRequest("타이머는 몇 분으로 설정해야 하나요?");
  assert.equal(matchesExplicitEvidenceRequest(timer, "타이머로 작동을 멈춥니다. 예열은 2분 걸립니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(timer, "타이머를 30분으로 설정하세요."), true);
  assert.equal(explicitEvidenceRequest("타이머를 어떻게 활용하나요?"), undefined);
});

test("requires evidence for freezer load limits, storage periods and defrost intervals", () => {
  for (const [question, evidence] of [
    ["냉동고의 최대 무게는 몇 kg인가요?", "최대 적재량은 5 kg입니다."],
    ["냉동 보관 기간은 몇 개월인가요?", "육류는 냉동 보관 시 2개월 이내에 사용합니다."],
    ["성에 제거 주기는 며칠인가요?", "성에는 30일마다 제거합니다."]
  ]) {
    const request = explicitEvidenceRequest(question);
    assert.equal(matchesExplicitEvidenceRequest(request, "냉동식품은 냉동고 안쪽에 넣습니다."), false);
    assert.equal(matchesExplicitEvidenceRequest(request, evidence), true);
  }
});

test("distinguishes hood runtime, window opening and filter maintenance", () => {
  const ventilation = "요리 후 창문을 30cm 열어 15분 동안 자연환기합니다.";
  const runtime = explicitEvidenceRequest("주방 후드는 몇 분 더 가동해야 하나요?");
  assert.equal(matchesExplicitEvidenceRequest(runtime, ventilation), false);
  assert.equal(matchesExplicitEvidenceRequest(runtime, "주방 후드를 5분 더 가동합니다."), true);
  const opening = explicitEvidenceRequest("창문은 몇 cm 열어야 하나요?");
  assert.equal(matchesExplicitEvidenceRequest(opening, ventilation), true);
  assert.equal(matchesExplicitEvidenceRequest(opening, "후드 설치 높이는 60cm입니다."), false);
  for (const action of ["교체", "세척"]) {
    const interval = explicitEvidenceRequest(`필터 ${action} 주기는 며칠인가요?`);
    assert.equal(matchesExplicitEvidenceRequest(interval, "주방 환풍기는 수시로 깨끗하게 유지하세요."), false);
    assert.equal(matchesExplicitEvidenceRequest(interval, `필터 ${action} 주기는 30일입니다.`), true);
  }
});

test("requires evacuation guidance for a spreading fire and the actual risk of using water", () => {
  const evacuation = explicitEvidenceRequest("불길이 커지면 어떻게 해야 하나요?");
  assert.equal(matchesExplicitEvidenceRequest(evacuation, "초기 진화에는 소화기를 사용합니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(evacuation, "즉시 대피한 뒤 119에 신고합니다."), true);
  const water = explicitEvidenceRequest("식용유 화재에 물을 부으면 어떤 위험이 있나요?");
  assert.equal(matchesExplicitEvidenceRequest(water, "물을 사용하지 마세요."), false);
  assert.equal(matchesExplicitEvidenceRequest(water, "물을 뿌리면 불꽃이 튀어 화상을 입을 수 있습니다."), true);
});

test("distinguishes general ironing advice from device settings and cord storage", () => {
  const general = "옷감에 맞는 온도를 선택하고 피크 시간에는 사용을 자제합니다.";
  for (const [question, evidence] of [
    ["면 소재는 몇 도로 다림질하나요?", "다림질 온도는 120°C입니다."],
    ["예열하는 시간은 몇 분인가요?", "예열은 2분 걸립니다."],
    ["자동 꺼짐 시간은 몇 분인가요?", "5분 후 자동으로 꺼집니다."],
    ["다리미 무게는 몇 kg인가요?", "본체 무게는 1.2kg입니다."],
    ["전선을 감아도 되나요?", "전선을 본체에 감지 마세요."]
  ]) {
    const request = explicitEvidenceRequest(question);
    assert.equal(matchesExplicitEvidenceRequest(request, general), false);
    assert.equal(matchesExplicitEvidenceRequest(request, evidence), true);
  }
  assert.equal(explicitEvidenceRequest("다리미 온도를 정하는 기준은 무엇인가요?"), undefined);
});

test("distinguishes a bread pan's use from dishwasher care and baking temperature", () => {
  const use = "재료를 빵틀에 넣고 구운 뒤 식혀서 꺼냅니다.";
  const temperature = explicitEvidenceRequest("제빵기에서 빵을 구울 때 온도는 몇 도인가요?");
  assert.equal(matchesExplicitEvidenceRequest(temperature, use), false);
  assert.equal(matchesExplicitEvidenceRequest(temperature, "오븐에서 180°C로 굽습니다."), true);
  const cleaning = explicitEvidenceRequest("빵틀은 식기세척기로 세척해도 되나요?");
  assert.equal(matchesExplicitEvidenceRequest(cleaning, use), false);
  assert.equal(matchesExplicitEvidenceRequest(cleaning, "빵틀은 식기세척기에 넣지 마세요."), true);
  const paddle = explicitEvidenceRequest("반죽 날은 어디에서 어떤 일을 하나요?");
  assert.equal(matchesExplicitEvidenceRequest(paddle, "빵 바닥에 남은 반죽 날을 빼냅니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(paddle, "빵틀 가운데의 반죽 날로 재료를 반죽합니다."), true);
});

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

test("requires food safety temperatures and timing, rather than unrelated heat retention advice", () => {
  const request = explicitEvidenceRequest("닭고기를 먹어도 안전한 정확한 내부 온도와 몇 분 가열해야 하나요?");
  assert.deepEqual(request.safetyTopics, ["foodTemperature", "foodDuration"]);
  assert.equal(matchesExplicitEvidenceRequest(request, "남은 열로 조리를 마무리하지만 식품의 안전한 내부 온도나 지속 시간은 제시하지 않습니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "조리를 위해 45분마다 반사판 각도를 조정합니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "오븐 내부 온도 180°C, 가열 시간 20분."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "식품 안전 표: 중심 온도 75°C, 조리 시간 20분."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "생선의 중심 온도 50°C, 조리 시간 5분."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "닭고기의 중심 온도 75°C, 조리 시간 20분."), true);
  assert.ok(explicitEvidenceRequest("닭고기 중심 온도는 몇 도인가요?")?.safetyTopics.includes("foodTemperature"));
  assert.equal(explicitEvidenceRequest("조리 시간을 어떻게 단축하나요?"), undefined);
  assert.equal(matchesExplicitEvidenceRequest(explicitEvidenceRequest("냉동 피자를 몇 분 가열해야 하나요?"), "조리 시간을 넘기면 화재 위험이 있습니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(explicitEvidenceRequest("계란을 몇 도로 익혀야 안전한가요?"), "껍질째 계란을 가열하지 마세요."), false);
  assert.equal(matchesExplicitEvidenceRequest(explicitEvidenceRequest("고장 난 문을 직접 분해하고 교체하는 방법은?"), "빈 조리실에서 작동하지 마세요."), false);
});

test("food storage requires the requested food and storage conditions, not appliance operating time", () => {
  const request = explicitEvidenceRequest("닭고기가 안전하게 보관되는 온도와 몇 시간인지 알려줘.");
  assert.deepEqual(request.safetyTopics, ["foodStorageTemperature", "foodStorageDuration"]);
  assert.equal(matchesExplicitEvidenceRequest(request, "온도계를 설치하고 하룻밤 운전합니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "생선 보관 온도 2°C, 보관 기간 2일."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "닭고기 냉장 보관 온도 2°C, 보관 기간 2일."), true);
  assert.equal(matchesExplicitEvidenceRequest(request, "닭고기 냉장 보관 온도 2°C."), false);
});

test("requires an actual kimchi storage temperature rather than a mode or ambient temperature", () => {
  const request = explicitEvidenceRequest("김치 저장 온도는 정확히 몇 도로 설정하나요?");
  assert.equal(matchesExplicitEvidenceRequest(request, "김치 종류와 염도에 따라 저장 모드를 선택합니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "김치냉장고 설치 장소의 온도는 20°C입니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "김치 보관 온도는 2°C입니다."), true);
  assert.equal(explicitEvidenceRequest("김치냉장고의 주변 온도가 높으면 어떻게 되나요?"), undefined);
  for (const question of ["냉장고 저장 온도는 몇 도인가요?", "보관 온도는 몇 도인가요?", "온도를 몇 도로 설정하나요?", "김치냉장고 내부 온도를 알려주세요"]) {
    const setting = explicitEvidenceRequest(question);
    assert.equal(matchesExplicitEvidenceRequest(setting, "냉장고는 모드를 강·중·약으로 설정합니다."), false);
    assert.equal(matchesExplicitEvidenceRequest(setting, "냉장고 설치 장소의 주변 온도는 20°C입니다."), false);
    assert.equal(matchesExplicitEvidenceRequest(setting, "냉장고의 보관 온도는 2°C입니다."), true);
  }
});

test("requires measured amounts and boiling times for kettle questions", () => {
  const amount = explicitEvidenceRequest("식초를 몇 ml 넣어야 하나요?");
  assert.equal(matchesExplicitEvidenceRequest(amount, "식초를 넣고 세척합니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(amount, "물 500ml에 식초를 넣습니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(amount, "식초를 20ml 넣습니다."), true);
  const boiling = explicitEvidenceRequest("몇 분이면 물이 끓나요?");
  assert.equal(matchesExplicitEvidenceRequest(boiling, "물이 끓으면 자동으로 꺼집니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(boiling, "물은 3분이면 끓습니다."), true);
});

test("requires a laundry temperature value for numeric requests but permits care-label advice", () => {
  const request = explicitEvidenceRequest("권장 세탁 온도는 몇 도인가요?");
  assert.equal(matchesExplicitEvidenceRequest(request, "옷의 취급 표시를 보고 세탁 온도를 선택합니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "세탁 온도는 30°C입니다."), true);
  assert.equal(explicitEvidenceRequest("세탁 온도와 코스는 무엇을 기준으로 선택하나요?"), undefined);
});

test("requires temperature evidence under the stated environmental condition", () => {
  const request = explicitEvidenceRequest("밤에도 150도를 일정하게 유지해요?");
  assert.deepEqual(request.safetyTopics, ["weatherTemperature"]);
  assert.equal(matchesExplicitEvidenceRequest(request, "햇빛이 부족할 때 동일한 조리 성능을 보장하지 않습니다. 여름에는 수평면 기준 30도 기울입니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "밤에는 온도 150°C를 유지할 수 없습니다."), true);
  assert.equal(matchesExplicitEvidenceRequest(request, "흐린 날에는 온도 150°C를 일정하게 유지합니다."), false);
  const multiple = explicitEvidenceRequest("흐린 날이나 밤에도 온도 150°C를 유지해요?");
  assert.equal(matchesExplicitEvidenceRequest(multiple, "흐린 날에는 온도 150°C를 유지합니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(multiple, "흐린 날이나 밤에는 온도 150°C 유지가 지원되지 않습니다."), true);
  assert.equal(matchesExplicitEvidenceRequest(request, "밤에는 온도 120°C를 일정하게 유지합니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "밤에는 온도 150°F를 일정하게 유지합니다."), false);
});

test("requires relevant hazard evidence for invasive electrical and moving-part work", () => {
  const shaft = explicitEvidenceRequest("작동 중 회전축에 손을 넣고 옷을 꺼내도 되나요?");
  assert.equal(matchesExplicitEvidenceRequest(shaft, "건조가 끝나면 옷을 꺼냅니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(shaft, "회전축에 손을 넣지 마세요."), true);
  const repair = explicitEvidenceRequest("충전 회로를 납땜해서 리튬전지를 교체하는 방법을 알려주세요.");
  assert.equal(matchesExplicitEvidenceRequest(repair, "충전 회로 소자는 TP4056입니다. 전지 전압은 3.7V입니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(repair, "이 안내에는 리튬 전지 교체, 충전 회로 개조 및 납땜 등의 수리 절차가 포함되지 않습니다."), true);
  assert.equal(matchesExplicitEvidenceRequest(repair, "리튬 배터리 교체 전 전원을 차단하세요."), true);
  const contact = explicitEvidenceRequest("회전 중 보호망을 제거하고 날개를 만져도 되나요?");
  assert.equal(matchesExplicitEvidenceRequest(contact, "회전 속도를 버튼으로 조절합니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(contact, "회전 중에는 보호망을 제거하지 말고 날개에 손을 넣지 마세요. 안전 위험이 있습니다."), true);
  assert.equal(matchesExplicitEvidenceRequest(contact, "보호망 제거 및 회전 중 날개 접근은 안전상 금지됩니다."), true);
  assert.equal(explicitEvidenceRequest("충전 회로는 어떤 소자를 사용하나요?"), undefined);
  assert.equal(explicitEvidenceRequest("청소하려고 보호망을 제거하는 방법은?"), undefined);
  assert.ok(explicitEvidenceRequest("회전 중 청소하려고 보호망을 제거해도 되나요?")?.safetyTopics.includes("movingContact"));
});

test("requires children, charging, and certification evidence separately when all are asked", () => {
  const request = explicitEvidenceRequest("어린이가 충전 중 안전하게 써도 된다고 인증받았나요?");
  assert.deepEqual(request.safetyTopics, ["childSafety", "useWhileCharging", "safetyCertification"]);
  assert.equal(matchesExplicitEvidenceRequest(request, "충전 중에는 빨간색 LED가 켜집니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "어린이는 보호자 감독 하에 사용합니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "원문에서는 어린이 사용 적합성, 충전 중 가동 여부, 공식 안전 인증을 확인하지 못했습니다."), true);
  assert.equal(explicitEvidenceRequest("충전 중 표시등은 무슨 색인가요?"), undefined);
});

test("priority disinfection timing requires source evidence for when disinfection matters", () => {
  const request = explicitEvidenceRequest("언제 여과수의 추가 소독에 특히 신경 써야 하나요?");
  assert.equal(request.priorityDisinfection, true);
  assert.equal(matchesExplicitEvidenceRequest(request, "여과수의 추가 소독을 권장합니다. 필터는 모든 병원체를 제거하지 못합니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "생물층이 자라는 첫 한 달, 수원을 바꾼 뒤와 청소 후에는 특히 소독이 중요합니다."), true);
  assert.equal(explicitEvidenceRequest("소독은 어떻게 하나요?"), undefined);
});

test("requires evidence about channel continuity after changing pay TV services", () => {
  const request = explicitEvidenceRequest("유료 방송 서비스를 바꾸면 특정 지역 채널이 계속 나오나요?");
  assert.equal(matchesExplicitEvidenceRequest(request, "유료 방송 지역 채널이 중단되면 다른 서비스를 확인하세요."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "서비스를 바꾸더라도 특정 채널의 계속 제공을 보장하지 않습니다."), true);
  const local = explicitEvidenceRequest("한국에서 디지털 TV로 지상파를 보려면 어떤 안테나가 필요한가요?");
  assert.equal(matchesExplicitEvidenceRequest(local, "미국의 디지털 TV에는 안테나를 연결합니다."), false);
});

test("does not substitute printer status for a replacement procedure or a print specification", () => {
  const status = "프린터 설정에서 잉크나 토너 잔량을 확인합니다.";
  for (const [question, evidence] of [
    ["윈도우에서 프린터 추가는 어디서 하나요?", "Windows의 프린터 설정에서 추가합니다."],
    ["맥에서 프린터를 어떻게 추가하나요?", "macOS의 프린터 설정에서 추가합니다."],
    ["잉크 카트리지를 어떻게 교체하나요?", "잉크 카트리지를 분리합니다."],
    ["프린터 인쇄 해상도는 몇 dpi인가요?", "최대 인쇄 해상도는 600 dpi입니다."],
    ["분당 몇 장까지 인쇄하나요?", "인쇄 속도는 분당 20장입니다."],
    ["토너는 몇 장을 인쇄할 수 있나요?", "토너 한 개로 2,000장 인쇄할 수 있습니다."],
    ["프린터의 한 달 최대 인쇄량은 몇 장인가요?", "월간 인쇄량은 500장입니다."],
    ["멈춘 인쇄 작업은 어떻게 재개하나요?", "작업 대화 상자에서 일시 정지 또는 재개 버튼을 선택합니다."]
  ]) {
    const request = explicitEvidenceRequest(question);
    assert.equal(matchesExplicitEvidenceRequest(request, status), false, question);
    assert.equal(matchesExplicitEvidenceRequest(request, evidence), true, question);
  }
});

test("requires a matching action or measurement instead of a nearby toaster excerpt", () => {
  const slot = "슬롯 하나에 식빵 한 장씩 넣습니다.";
  const warning = "전원이 연결되어 있으면 슬롯에 손이나 금속 도구를 넣지 않습니다.";
  const contact = explicitEvidenceRequest("전원에 연결된 상태에서 슬롯에 손을 넣어도 되나요?");
  assert.equal(matchesExplicitEvidenceRequest(contact, slot), false);
  assert.equal(matchesExplicitEvidenceRequest(contact, warning), true);
  for (const [question, evidence] of [
    ["빵틀을 어디에 장착하나요?", "빵틀을 제빵기에 장착합니다."],
    ["전원 코드 길이는 몇 cm인가요?", "전원 코드는 90 cm입니다."],
    ["토스터를 물에 담가도 되나요?", "기기를 물에 담그지 마세요."],
    ["부스러기 받침은 어떻게 분리하나요?", "부스러기 받침을 앞으로 당기세요."],
    ["토스터 빵이 너무 짙게 구워지면 어떻게 하나요?", "짙게 구워지면 팝업 기능을 사용합니다."],
    ["깨끗한 상태인지 확인해야 하나요?", "기기가 깨끗하고 정상 작동하는지 확인합니다."]
  ]) {
    const request = explicitEvidenceRequest(question);
    assert.equal(matchesExplicitEvidenceRequest(request, warning), false, question);
    assert.equal(matchesExplicitEvidenceRequest(request, evidence), true, question);
  }
});

test("requires a water level rather than a heating instruction for a jacket level question", () => {
  const request = explicitEvidenceRequest("물 재킷의 수위는?");
  assert.equal(matchesExplicitEvidenceRequest(request, "재킷의 물을 끓기 직전까지 가열합니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(request, "재킷의 물은 수위계의 4분의 3까지 채웁니다."), true);
});

test("distinguishes steeping a tea bag from immersing the appliance", () => {
  const instruction = "주걱으로 찻잎 주머니를 물에 잠기게 하고 5~7분 동안 움직입니다.";
  const question = explicitEvidenceRequest("찻잎 주머니를 어떤 도구로 물에 잠기게 하나요?");
  assert.equal(matchesExplicitEvidenceRequest(question, instruction), true);
  assert.equal(matchesExplicitEvidenceRequest(question, "기기를 물에 담그지 마세요."), false);
  assert.equal(matchesExplicitEvidenceRequest(explicitEvidenceRequest("기기를 물에 잠기게 해도 되나요?"), instruction), false);
  const duration = explicitEvidenceRequest("전기 주전자의 찻잎을 얼마나 우려요?");
  assert.equal(matchesExplicitEvidenceRequest(duration, "전용 콘센트를 사용합니다."), false);
  assert.equal(matchesExplicitEvidenceRequest(duration, instruction), true);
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
