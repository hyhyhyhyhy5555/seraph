import assert from "node:assert/strict";
import { createRequire, Module } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const screenPath = require.resolve("../../../app/saved-manuals.tsx");
const buttonPath = require.resolve("./ManualSaveButton.tsx");
const saved = { manualId: "abcdef00-1111-2222-3333-000000000001", modelAlias: "Pico 2 W", label: "Pico 2 W" };
const jsx = (type, props) => ({ type, props });

function fixture(t) {
  let current = { phase: "ready", manuals: [saved] };
  let saving = false;
  let writeError = false;
  const routes = [];
  const changes = [];
  let retries = 0;
  const hook = () => ({ state: current, saving, writeError,
    update: (manual, value) => changes.push([manual, value]), retry: () => { retries++; } });
  const load = Module._load;
  t.mock.method(Module, "_load", function (name, ...args) {
    if (name === "react/jsx-runtime") return { Fragment: "Fragment", jsx, jsxs: jsx };
    if (name === "expo-router") return { useRouter: () => ({ canGoBack: () => false, replace: (route) => routes.push(route), push: (route) => routes.push(route) }) };
    if (name === "react-native") return {
      View: "View",
      Platform: { select: (options) => options.default },
      StyleSheet: { create: (styles) => styles }
    };
    if (name === "@/components/ui") return new Proxy({}, { get: (_, name) => name });
    if (name === "@/theme/responsive") return { useHydrated: () => true, useResponsiveLayout: () => ({ width: 375 }) };
    if (name === "@/lib/savedManuals") return {
      savedManualKey: (manual) => JSON.stringify([manual.manualId, manual.modelAlias]),
      matchesSavedManual: (manual, item) => manual.manualId === item.manualId && manual.modelAlias === item.modelAlias
    };
    if (name === "./useSavedManuals" || name === "@/features/search/useSavedManuals") return { useSavedManuals: hook };
    return load.call(this, name, ...args);
  });
  delete require.cache[screenPath];
  delete require.cache[buttonPath];
  t.after(() => { delete require.cache[screenPath]; delete require.cache[buttonPath]; });
  const Screen = require(screenPath).default;
  const { ManualSaveButton } = require(buttonPath);
  return {
    view: () => { const tree = Screen(); return tree.type(tree.props); },
    button: () => ManualSaveButton({ manual: saved }),
    routes, changes, setState: (state) => { current = state; }, setSaving: (value) => { saving = value; },
    setWriteError: (value) => { writeError = value; }, retryCount: () => retries
  };
}

function find(tree, type, predicate = () => true) {
  if (Array.isArray(tree)) return tree.map((child) => find(child, type, predicate)).find(Boolean);
  if (!tree?.props) return undefined;
  if (tree.type === type && predicate(tree.props)) return tree.props;
  return find(tree.props.children, type, predicate);
}

test("saved list sends the exact manual and model scope through existing detail and chat routes", (t) => {
  const screen = fixture(t);
  const control = (label) => find(screen.view(), "Button", (props) => props.label === label);
  control("AI 질문").onPress();
  control("설명서 보기").onPress();
  assert.deepEqual(screen.routes, [
    { pathname: "/chat", params: { manualId: saved.manualId, modelAlias: saved.modelAlias } },
    { pathname: "/manual", params: { id: saved.manualId, modelAlias: saved.modelAlias } }
  ]);
  control("삭제").onPress();
  assert.deepEqual(screen.changes, [[saved, false]]);
  screen.setSaving(true);
  assert.equal(control("삭제").disabled, true);
  screen.setState({ phase: "ready", manuals: [] });
  assert.ok(find(screen.view(), "EmptyState", (props) => props.title === "저장한 설명서가 없어요"));
  control("설명서 찾기").onPress();
  assert.equal(screen.routes.at(-1), "/search");
});

test("saved editions keep their scope when reopened for reading and questions", (t) => {
  const screen = fixture(t);
  const revisionId = "abcdef00-1111-2222-3333-000000000002";
  screen.setState({ phase: "ready", manuals: [{ ...saved, revisionId }] });
  for (const label of ["AI 질문", "설명서 보기"]) {
    find(screen.view(), "Button", (props) => props.label === label).onPress();
  }
  const scope = { modelAlias: saved.modelAlias, revisionId };
  assert.deepEqual(screen.routes, [
    { pathname: "/chat", params: { manualId: saved.manualId, ...scope } },
    { pathname: "/manual", params: { id: saved.manualId, ...scope, returnTo: "saved" } }
  ]);
});

test("detail save action reflects local state and allows recovery from storage errors", (t) => {
  const screen = fixture(t);
  const button = () => find(screen.button(), "Button");
  assert.equal(button().label, "내 설명서에서 삭제");
  button().onPress();
  screen.setState({ phase: "ready", manuals: [] });
  assert.equal(button().label, "내 설명서에 저장");
  button().onPress();
  assert.deepEqual(screen.changes, [[saved, false], [saved, true]]);
  screen.setWriteError(true);
  assert.ok(find(screen.button(), "Text", ({ accessibilityRole }) => accessibilityRole === "alert"));
  screen.setState({ phase: "failed" });
  assert.equal(button().label, "저장 상태 다시 확인");
  button().onPress();
  assert.equal(screen.retryCount(), 1);
});
