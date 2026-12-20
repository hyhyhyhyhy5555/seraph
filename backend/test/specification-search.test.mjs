import assert from "node:assert/strict";
import { test } from "node:test";

import { getSpecificationIntent, hasGroundedSpecificationAnswer, matchesSpecificationEvidence } from "../src/specificationSearch.ts";

test("recognizes focused capacity, processor clock and wireless frequency requests", () => {
  const queries = {
    "Pico W 메모리 용량?": "memory",
    "Pico WH flash capacity?": "flash",
    "Pico 2 W 메모리 용량을 알려줘": "memory",
    "Pico 2 with headers SRAM?": "memory",
    "Pico 2 W RAM 크기?": "memory",
    "Meerkat meer10 RAM 최대 용량?": "memory",
    "Pico 2 W 내장 저장 공간?": "flash",
    "Pico 2 W flash memory capacity?": "flash",
    "Pico 2 W 플래시 메모리 용량은?": "flash",
    "Pico 2 W maximum clock speed?": "clock",
    "Pico 2 W 최대 클록은?": "clock",
    "Nano ESP32 wireless frequency?": "wireless",
    "Nano ESP32 무선 주파수는?": "wireless",
    "Pico 배터리 용량?": "battery",
    "Battery capacity?": "battery"
  };
  for (const [question, kind] of Object.entries(queries)) {
    const intent = getSpecificationIntent(question);
    assert.equal(intent?.kind, kind, question);
    assert.ok(intent.terms.length > 0, question);
  }
});

test("leaves comparisons, unrelated topics and procedures on the general search path", () => {
  for (const question of [
    "Pico 2 W 용량?",
    "Pico 2 W SRAM and flash memory capacity?",
    "Pico 2 W SRAM and clock speed?",
    "Pico W와 Pico 2 W 메모리 용량 비교",
    "Pico SRAM capacity vs Pico 2 SRAM capacity",
    "Pico 배터리와 RAM 용량?",
    "Pico RAM 교체 방법?",
    "Pico flash memory copy?",
    "Pico wireless setup frequency?",
    "Nano ESP32 Bluetooth wireless frequency?",
    "Pico PROGRAM capacity?",
    "Pico Wi-Fi 연결 방법?"
  ]) {
    assert.equal(getSpecificationIntent(question), undefined, question);
  }
});

test("requires the requested specification concept and a numeric measurement", () => {
  const memory = getSpecificationIntent("Pico W 메모리 용량?");
  const flash = getSpecificationIntent("Pico WH flash capacity?");
  const clock = getSpecificationIntent("Pico 2 W maximum clock speed?");
  const wireless = getSpecificationIntent("Nano ESP32 wireless frequency?");
  const battery = getSpecificationIntent("Pico 배터리 용량?");
  const pip = "두 모델의 SRAM은 520 kB, 내장 플래시는 4 MB입니다. 최대 클록은 150 MHz입니다.";
  for (const intent of [memory, flash, clock]) {
    assert.equal(matchesSpecificationEvidence(intent, pip), true);
  }
  assert.equal(matchesSpecificationEvidence(memory, "Meerkat meer10에서 지원하는 메모리는 5600 MHz DDR5 SO-DIMM입니다. 최대 96 GB까지 확장할 수 있습니다."), true);
  assert.equal(matchesSpecificationEvidence(wireless, "Nano ESP32의 내장 Wi-Fi는 2.4 GHz 대역에서 동작합니다."), true);
  assert.equal(matchesSpecificationEvidence(memory, "BOOTSEL은 읽기 전용 메모리에 있습니다."), false);
  assert.equal(matchesSpecificationEvidence(memory, "PROGRAM storage size is 4 MB."), false);
  assert.equal(matchesSpecificationEvidence(memory, "RAM model number AB96GB"), false);
  assert.equal(matchesSpecificationEvidence(memory, "RAM needs 200 mA"), false);
  assert.equal(matchesSpecificationEvidence(flash, "The SRAM capacity is 520 kB."), false);
  assert.equal(matchesSpecificationEvidence(clock, "Maximum clock voltage is 3.3 V."), false);
  assert.equal(matchesSpecificationEvidence(wireless, "The wireless interface supports 1 Mbps."), false);
  assert.equal(matchesSpecificationEvidence(wireless, "The CPU clock is 150 MHz."), false);
  assert.equal(matchesSpecificationEvidence(wireless, "무선 기능이 추가되어도 듀얼 코어 Arm Cortex-M33을 선택할 수 있고 최대 클록은 150 MHz입니다."), false);
  assert.equal(matchesSpecificationEvidence(wireless, "The CPU clock is 150 MHz. Wi-Fi is supported."), false);
  assert.equal(matchesSpecificationEvidence(battery, "The board has 264 kB SRAM and 2 MB flash."), false);
  assert.equal(matchesSpecificationEvidence(battery, "배터리 정격 용량은 3000 mAh입니다."), true);
});

test("uses the excerpt when a generic memory answer omits a capacity or states an unsupported quantity", () => {
  const excerpts = ["Pico W has 264 kB SRAM and 2 MB flash."];
  assert.equal(hasGroundedSpecificationAnswer("Pico W 메모리 용량?", "Pico W의 내장 플래시는 2 MB입니다.", excerpts), false);
  assert.equal(hasGroundedSpecificationAnswer("Pico W 메모리 용량?", "SRAM 264 kB, 플래시 2 MB", excerpts), true);
  assert.equal(hasGroundedSpecificationAnswer("Pico W RAM 용량?", "264 **kB**", excerpts), true);
  assert.equal(hasGroundedSpecificationAnswer("Pico W RAM 용량?", "256 kB", excerpts), false);
});

test("requires the explicit requested bound for memory card capacity", () => {
  const minOnly = "OpenFlexure Microscope의 소프트웨어와 촬영 이미지는 microSD 카드에 저장됩니다. 권장 용량은 최소 16 GB이며 최소 A1, 가능하면 V30 또는 U3 성능의 카드를 사용합니다.";
  const maximum = getSpecificationIntent("최대 지원 microSD 용량은 얼마야?");
  const minimum = getSpecificationIntent("minimum SD card capacity?");
  const generic = getSpecificationIntent("메모리 카드 용량은 얼마야?");
  assert.equal(maximum.kind, "card");
  assert.equal(maximum.bound, "maximum");
  assert.equal(minimum.bound, "minimum");
  assert.equal(generic.kind, "card");
  assert.equal(matchesSpecificationEvidence(maximum, minOnly), false);
  assert.equal(matchesSpecificationEvidence(maximum, "microSD 최대 지원 용량은 명시되지 않았으며 권장 용량은 16 GB입니다."), false);
  assert.equal(matchesSpecificationEvidence(minimum, minOnly), true);
  assert.equal(matchesSpecificationEvidence(generic, minOnly), true);
  assert.equal(matchesSpecificationEvidence(maximum, "최대 지원 microSD 카드 용량은 128 GB입니다."), true);
  assert.equal(matchesSpecificationEvidence(maximum, "microSD cards up to 256 GB are supported."), true);
  assert.equal(matchesSpecificationEvidence(maximum, "microSD 최소 16 GB, 최대 128 GB를 지원합니다."), true);
  assert.equal(matchesSpecificationEvidence(minimum, "microSD 카드 16 GB 이상을 사용하세요."), true);
  assert.equal(hasGroundedSpecificationAnswer("최대 지원 microSD 용량은 얼마야?", "최대 16 GB입니다.", [minOnly]), false);
  assert.equal(hasGroundedSpecificationAnswer("최대 지원 microSD 용량은 얼마야?", "최대 128 GB입니다.", ["microSD 최소 16 GB, 최대 128 GB를 지원합니다."]), true);
  assert.equal(hasGroundedSpecificationAnswer("최대 지원 microSD 용량은 얼마야?", "최대 16 GB입니다.", ["microSD 최소 16 GB, 최대 128 GB를 지원합니다."]), false);
  assert.equal(hasGroundedSpecificationAnswer("최대 지원 microSD 용량은 얼마야?", "최소 128 GB입니다.", ["microSD 최대 128 GB를 지원합니다."]), false);
  assert.equal(getSpecificationIntent("microSD 권장 용량과 속도?"), undefined);
  assert.equal(getSpecificationIntent("microSD 카드 설치 방법?"), undefined);
  assert.equal(getSpecificationIntent("RAM과 메모리 카드 용량?"), undefined);
});
