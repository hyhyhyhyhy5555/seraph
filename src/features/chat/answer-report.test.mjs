import assert from "node:assert/strict";
import { createRequire, Module } from "node:module";
import { test } from "node:test";

import { ApiError } from "../../lib/api.ts";

const require = createRequire(import.meta.url);
const path = require.resolve("./AnswerReport.tsx");
const tick = () => new Promise((resolve) => setImmediate(resolve));

function setup(t, onSubmit) {
  const slots = [];
  let cursor = 0;
  let cleanup;
  const load = Module._load;
  t.mock.method(Module, "_load", function (name, ...args) {
    if (name === "react") return {
      useRef(initial) { return slots[cursor++] ??= { current: initial }; },
      useState(initial) {
        const index = cursor++;
        if (index >= slots.length) slots[index] = initial;
        return [slots[index], (value) => { slots[index] = value; }];
      },
      useEffect(effect) { cleanup ??= effect(); }
    };
    if (name === "react/jsx-runtime") {
      const element = (type, props) => ({ type, props });
      return { jsx: element, jsxs: element };
    }
    if (name === "react-native") return { View: "View", Pressable: "Pressable", StyleSheet: { create: (styles) => styles }, Platform: { select: (options) => options.default } };
    if (name === "@/lib/api") return { ApiError };
    if (name === "@/components/ui") return { Button: "Button", Text: "Text", TextField: "TextField" };
    if (name === "@/theme/ThemeProvider") return { createThemedStyles: (create) => () => create({}) };
    return load.call(this, name, ...args);
  });
  delete require.cache[path];
  t.after(() => { delete require.cache[path]; });
  const { AnswerReport } = require(path);
  return {
    view() { cursor = 0; return AnswerReport({ messageId: "assistant", onSubmit }); },
    unmount() { cleanup(); }
  };
}

function find(tree, type, predicate = () => true) {
  if (Array.isArray(tree)) return tree.map((child) => find(child, type, predicate)).find(Boolean);
  if (!tree?.props) return undefined;
  if (tree.type === type && predicate(tree.props)) return tree.props;
  return find(tree.props.children, type, predicate);
}

test("reason is required, cancel clears the form, retry preserves the reason, and receipt removes the action", async (t) => {
  const calls = [];
  let resolve;
  const screen = setup(t, (...args) => {
    calls.push(args);
    if (calls.length === 1) return Promise.reject(new ApiError(429, "rate limited", 9));
    return new Promise((done) => { resolve = done; });
  });
  const button = (label) => find(screen.view(), "Button", (props) => props.label === label);
  const reason = () => find(screen.view(), "Pressable", (props) => props.accessibilityLabel === "위험한 안내");
  button("답변 신고").onPress();
  assert.equal(button("신고 보내기").disabled, true);
  reason().onPress();
  find(screen.view(), "TextField").onChangeText("설명");
  button("취소").onPress();
  button("답변 신고").onPress();
  assert.equal(reason().accessibilityState.checked, false);
  assert.equal(find(screen.view(), "TextField").value, "");
  reason().onPress();
  find(screen.view(), "TextField").onChangeText(" 위험한 지시 ");
  assert.equal(find(screen.view(), "TextField").maxLength, 500);
  button("신고 보내기").onPress();
  await tick();
  assert.match(find(screen.view(), "Text", (props) => props.accessibilityRole === "alert").children, /9초/);
  assert.equal(reason().accessibilityState.checked, true);
  assert.deepEqual(calls[0].slice(0, 3), ["assistant", "unsafe", "위험한 지시"]);
  const retry = button("다시 시도");
  retry.onPress();
  retry.onPress();
  assert.equal(calls.length, 2);
  assert.equal(button("신고 보내기").loading, true);
  resolve();
  await tick();
  assert.equal(find(screen.view(), "Text").children, "신고가 접수됐어요.");
  assert.equal(button("답변 신고"), undefined);
});

test("unmount aborts a pending report and ignores a late success", async (t) => {
  let signal;
  let resolve;
  const screen = setup(t, (_id, _reason, _detail, requestSignal) => {
    signal = requestSignal;
    return new Promise((done) => { resolve = done; });
  });
  const button = (label) => find(screen.view(), "Button", (props) => props.label === label);
  button("답변 신고").onPress();
  find(screen.view(), "Pressable", (props) => props.accessibilityLabel === "기타").onPress();
  button("신고 보내기").onPress();
  screen.unmount();
  assert.ok(signal.aborted);
  resolve();
  await tick();
  assert.equal(find(screen.view(), "Text", (props) => props.children === "신고가 접수됐어요."), undefined);
});
