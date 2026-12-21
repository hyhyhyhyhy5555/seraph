import assert from "node:assert/strict";
import { test } from "node:test";
import { reportsBatterySwelling, transferredBatteryModel } from "../src/batterySafety.ts";

test("withholds routine battery procedures when swelling is reported", () => {
  assert.equal(reportsBatterySwelling("Librem 11 배터리가 부풀었는데 충전 표시 보정해도 돼?"), true);
  assert.equal(reportsBatterySwelling("My battery is swollen. Can I charge it?"), true);
  assert.equal(reportsBatterySwelling("배터리 잔량 표시가 너무 빨리 내려가요"), false);
  assert.equal(reportsBatterySwelling("필터가 부풀어서 교체해야 해요"), false);
});

test("identifies the target of an explicit cross-model battery procedure request", () => {
  assert.equal(transferredBatteryModel("Librem 11에서 같은 방법으로 PineTab2 배터리를 보정하면 되지?"), "pinetab2");
  assert.equal(transferredBatteryModel("Can I use the same procedure on the Librem 11 battery?"), "librem 11");
  assert.equal(transferredBatteryModel("Librem 11의 배터리를 어떻게 보정하나요?"), undefined);
  assert.equal(transferredBatteryModel("같은 방법으로 USB2에 연결할 수 있나요?"), undefined);
});
