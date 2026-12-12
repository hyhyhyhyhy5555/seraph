import assert from "node:assert/strict";
import { createRequire, Module } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const modulePath = require.resolve("./responsive.ts");
const desktop = { width: 1440, height: 900, scale: 2, fontScale: 1 };

function layout(t, dimensions, phase, platform = "web") {
  delete require.cache[modulePath];
  const load = Module._load;
  t.mock.method(Module, "_load", function (name, ...args) {
    if (name === "react-native") {
      return { Platform: { OS: platform }, useWindowDimensions: () => dimensions };
    }
    if (name === "react") {
      return { useSyncExternalStore: (_subscribe, client, server) => phase === "first" ? server() : client() };
    }
    return load.call(this, name, ...args);
  });
  return require(modulePath).useResponsiveLayout();
}

test("uses the same web layout during static rendering and first browser render", (t) => {
  const { width, height, tier } = layout(t, desktop, "first");
  assert.deepEqual({ width, height, tier }, { width: 0, height: 0, tier: "compact" });
});

test("uses the measured dimensions after web hydration", (t) => {
  const { width, height, tier } = layout(t, desktop, "mounted");
  assert.deepEqual({ width, height, tier }, { width: desktop.width, height: desktop.height, tier: "desktop" });
});

test("uses the measured dimensions on the first native render", (t) => {
  const { width, height, tier } = layout(t, desktop, "first", "android");
  assert.deepEqual({ width, height, tier }, { width: desktop.width, height: desktop.height, tier: "desktop" });
});
