import assert from "node:assert/strict";
import { createRequire, Module } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const path = require.resolve("./ManualList.tsx");
const jsx = (type, props) => ({ type, props });
const manual = { id: "manual", title: "Fixture manual", modelName: "Fixture model", matchedModelName: "Fixture variant",
  category: { name: "노트북" } };

test("manual cards show readiness and only open chat when the API confirms it", async (t) => {
  let width = 320;
  let error = false;
  const opened = [];
  const load = Module._load;
  t.mock.method(Module, "_load", function (name, ...args) {
    if (name === "react") return { useState: () => [error, (value) => { error = value; }] };
    if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
    if (name === "expo-router") return { Link: "Link" };
    if (name === "react-native") return { ActivityIndicator: "ActivityIndicator", Image: "Image", Pressable: "Pressable", View: "View",
      Linking: { async openURL(url) {
        opened.push(url);
        if (url.endsWith(".pdf")) throw new Error("Cannot open");
      } }, Platform: { select: (options) => options.default }, StyleSheet: { create: (styles) => styles } };
    if (name === "@/components/ui") return new Proxy({}, { get: (_, key) => key });
    if (name === "@/theme/ThemeProvider") return { createThemedStyles: (read) => () => read({}) };
    if (name === "@/theme/responsive") return { useResponsiveLayout: () => ({ width }) };
    if (name === "./products") return { getProductImage: () => undefined };
    return load.call(this, name, ...args);
  });
  delete require.cache[path];
  t.after(() => { delete require.cache[path]; });
  const { ManualList } = require(path);
  const asked = [];

  for (width of [320, 1024]) {
    for (const [aiStatus, label] of [["ready", undefined], ["pending", "AI 질문 준비 중"], ["unavailable", "AI 질문 이용 불가"], [undefined, undefined]]) {
      const row = { ...manual, aiStatus };
      const view = ManualList({ manuals: [row], onAskManual: (entry) => asked.push(entry) });
      const card = find(view, "ManualCard");
      const rendered = card.type(card.props);
      const ask = find(rendered, "Button", ({ label }) => label === "AI 질문");
      assert.equal(Boolean(ask), aiStatus === "ready");
      assert.equal(find(rendered, "Link").props.href.params.modelAlias, row.matchedModelName);
      if (label) assert.ok(find(rendered, "Text", ({ children }) => children === label));
      ask?.props.onPress();
    }
  }
  assert.deepEqual(asked, [{ ...manual, aiStatus: "ready" }, { ...manual, aiStatus: "ready" }]);
  const sourceUrl = "https://example.test/guide";
  const pdfUrl = "https://example.test/guide.pdf";
  const view = ManualList({ manuals: [{ ...manual, sourceUrl, pdfUrl }] });
  const card = find(view, "ManualCard");
  const render = () => card.type(card.props);
  await find(render(), "Button", ({ label }) => label === "PDF").props.onPress();
  assert.ok(find(render(), "Text", ({ accessibilityRole }) => accessibilityRole === "alert"));
  await find(render(), "Button", ({ label }) => label === "원문").props.onPress();
  assert.equal(find(render(), "Text", ({ accessibilityRole }) => accessibilityRole === "alert"), undefined);
  assert.deepEqual(opened, [pdfUrl, sourceUrl]);
});

function find(tree, type, predicate = () => true) {
  if (Array.isArray(tree)) return tree.map((child) => find(child, type, predicate)).find(Boolean);
  if (!tree?.props) return undefined;
  if ((tree.type?.name ?? tree.type) === type && predicate(tree.props)) return tree;
  return find(tree.props.children, type, predicate);
}
