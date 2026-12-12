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

test("guide layout stacks portrait devices and splits wider panes after rotation", (t) => {
  layout(t, desktop, "mounted");
  const { getGuideLayout, getLayoutTier } = require(modulePath);
  for (const [width, height, tier, split] of [
    [280, 653, "compact", false], [390, 844, "compact", false],
    [480, 800, "foldable", false], [568, 320, "foldable", true],
    [720, 1024, "tablet", false], [844, 390, "tablet", true],
    [1024, 768, "desktop", true], [2560, 1440, "desktop", true]
  ]) {
    const guide = getGuideLayout(width, height);
    assert.equal(guide.split, split);
    assert.equal(getLayoutTier(width), tier);
    assert.ok(guide.tileSize >= 56 && guide.tileSize <= 158);
    assert.ok(guide.tileSize * 3 <= width * (split ? 0.56 * 0.78 : 0.9));
  }
  assert.ok(getGuideLayout(390, 640).tileSize < getGuideLayout(390, 844).tileSize);
  assert.equal(getGuideLayout(844, 390).dense, true);
  assert.equal(getGuideLayout(1440, 900).large, true);
});
