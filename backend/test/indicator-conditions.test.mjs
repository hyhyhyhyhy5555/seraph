import assert from "node:assert/strict";
import { test } from "node:test";

import { hasGroundedIndicatorConditions } from "../src/indicatorConditions.ts";

const laptopLights = [
  "전원 LED가 녹색으로 계속 켜져 있으면 노트북이 작동 중입니다.",
  "녹색으로 깜빡이면 전원이 켜진 채 절전 상태입니다.",
  "노란색으로 계속 켜져 있으면 전원이 꺼진 상태에서 충전 중입니다.",
  "LED가 꺼져 있으면 전원이 꺼져 있고 충전 중이 아닙니다."
].join(" ");
const controllerLights = "USB 마우스 모드 표시등은 보라색이고 USB 게임패드 모드 표시등은 노란색입니다.";
const sources = [controllerLights, laptopLights];

test("requires the explicit power condition for an indicated charging state", () => {
  const question = "노란불이 계속 켜져 있으면 무슨 뜻인가요?";
  for (const answer of ["충전 중입니다.", "노란색이면 충전 중입니다.", "전원이 켜진 상태로 충전 중입니다.",
    "노란색이면 LED가 꺼진 상태에서 충전 중입니다.", "전원이 꺼진 상태일 필요는 없고 충전 중입니다.",
    "노란색 표시등이면 전원이 꺼진 상태와 상관없이 충전 중입니다.",
    "노란색이 깜빡이면 전원이 꺼진 상태에서 충전 중입니다."]) {
    assert.equal(hasGroundedIndicatorConditions(question, answer, [laptopLights]), false, answer);
  }
  assert.equal(hasGroundedIndicatorConditions(question, "노트북을 끈 상태에서 충전 중입니다.", [laptopLights]), true);
  assert.equal(hasGroundedIndicatorConditions("노란색이 들어오면요?", "충전 중입니다.", [laptopLights]), false);
});

test("keeps the operating condition attached to the same comparison claim", () => {
  const question = "컨트롤러와 노트북의 표시등을 비교해 주세요.";
  const answer = "컨트롤러는 전원이 꺼진 상태에서는 설정할 수 없지만 노트북의 노란색 표시등은 충전 중이라는 뜻입니다.";
  assert.equal(hasGroundedIndicatorConditions(question, answer, sources), false);
  assert.equal(hasGroundedIndicatorConditions(question,
    "컨트롤러의 전원이 꺼진 상태에서는 설정할 수 없고 노트북의 노란색 표시등이 계속 켜져 있으면 충전 중입니다.", sources), false);
  assert.equal(hasGroundedIndicatorConditions(question,
    "컨트롤러는 노란색이 게임패드 모드이고 노트북은 노란색으로 계속 켜져 있으면 전원이 꺼진 상태에서 충전 중입니다.", sources), true);
});

test("does not treat a power condition for one color as qualifying the next color", () => {
  const question = "노트북 표시등 색마다 무슨 뜻인가요?";
  const sleeping = "녹색으로 깜빡이면 전원이 켜진 채 절전 상태이고 노란색으로 계속 켜져 있으면";
  assert.equal(hasGroundedIndicatorConditions(question, `${sleeping} 충전 중입니다.`, [laptopLights]), false);
  assert.equal(hasGroundedIndicatorConditions(question, `${sleeping} 전원이 꺼진 상태에서 충전 중입니다.`, [laptopLights]), true);
  assert.equal(hasGroundedIndicatorConditions(question, "노란색과 녹색 표시등은 모두 충전 중이라는 뜻입니다.", [laptopLights]), false);
  assert.equal(hasGroundedIndicatorConditions(question, "녹색이 계속 켜져 있으면 작동 중입니다.", [laptopLights]), true);
});

test("accepts equivalent English conditions and rejects opposite charging states", () => {
  const question = "What does the solid yellow LED mean?";
  for (const answer of ["A solid yellow LED means the laptop is charging while powered off.",
    "When the laptop is switched off, solid yellow means it is charging.",
    "A solid yellow power LED means the laptop is charging, but only while powered off."]) {
    assert.equal(hasGroundedIndicatorConditions(question, answer, [laptopLights]), true, answer);
  }
  assert.equal(hasGroundedIndicatorConditions(question, "A solid yellow LED means the laptop is off and isn't charging.", [laptopLights]), false);
  assert.equal(hasGroundedIndicatorConditions(question,
    "A solid yellow LED means it is charging regardless of whether the laptop is powered off.", [laptopLights]), false);
  assert.equal(hasGroundedIndicatorConditions(question, "The solid yellow LED means it is charging. The device is off.", [laptopLights]), false);
});

test("checks a dark indicator without borrowing the LED's off state as a device condition", () => {
  const question = "표시등이 꺼져 있으면 무슨 뜻인가요?";
  assert.equal(hasGroundedIndicatorConditions(question, "충전 중이 아닙니다.", [laptopLights]), false);
  assert.equal(hasGroundedIndicatorConditions(question, "전원이 꺼져 있고 충전 중이 아닙니다.", [laptopLights]), true);
  assert.equal(hasGroundedIndicatorConditions(question, "LED가 꺼져 있으면 전원이 꺼져 있고 충전 중입니다.", [laptopLights]), false);
});

test("keeps other supported states and connection instructions generated normally", () => {
  assert.equal(hasGroundedIndicatorConditions("게임패드 모드는 무슨 색인가요?",
    "USB 게임패드 모드 표시등은 노란색입니다.", sources), true);
  assert.equal(hasGroundedIndicatorConditions("조이스틱은 어디에 연결하나요?", "JOY 포트에 꽂습니다.", sources), true);
  assert.equal(hasGroundedIndicatorConditions("충전 표시등은 무슨 색인가요?", "충전 중에는 빨간색입니다.",
    ["충전 중에는 빨간색 표시등이 켜집니다."]), true);
});
