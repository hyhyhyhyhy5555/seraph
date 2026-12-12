import assert from "node:assert/strict";
import { createRequire, Module } from "node:module";
import { test } from "node:test";

import { getManualRequestPrefill, submitManualRequest } from "../../lib/manualRequests.ts";

const require = createRequire(import.meta.url);
const screenPath = require.resolve("../../../app/manual-request.tsx");
const tick = () => new Promise((resolve) => setImmediate(resolve));

test("bounds a URL prefill to a single editable product name without splitting a Unicode pair", () => {
  assert.equal(getManualRequestPrefill(["두", "제품"]), "");
  assert.equal(getManualRequestPrefill("  기기\r\n X1\0   "), "기기  X1");
  assert.equal(getManualRequestPrefill(`${"a".repeat(158)}😀`), `${"a".repeat(158)}😀`);
  assert.equal(getManualRequestPrefill(`${"a".repeat(159)}😀`), "a".repeat(159));
});

test("request transport sends only trimmed product fields and omits empty options", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 201 }));
  await submitManualRequest({ productName: " X1 ", manufacturerName: " ", modelName: "", requesterEmail: "fixture@example.test" });
  const [url, request] = fetch.mock.calls[0].arguments;
  assert.equal(new URL(url).pathname, "/api/manual-requests");
  assert.equal(new URL(url).search, "");
  assert.equal(request.method, "POST");
  assert.deepEqual(JSON.parse(request.body), { productName: "X1" });
});

test("keeps the draft on 429, prevents a duplicate submission and provides an explicit return after success", async (t) => {
  const pending = [];
  const fetch = t.mock.method(globalThis, "fetch", () => new Promise((resolve) => pending.push(resolve)));
  const searchRoute = "/search?q=X1";
  const { render, routes } = fixture(t, { productName: " X1 " }, searchRoute);
  let view = render();
  assert.equal(find(view, "TextField", "제품명 (필수)").value, "X1");
  find(view, "TextField", "제조사 (선택)").onChangeText("제조사");
  find(view, "TextField", "모델명 (선택)").onChangeText("모델 A");

  const submit = find(render(), "Button", "요청 보내기").onPress;
  submit();
  submit();
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(find(render(), "Button", "요청 보내는 중").loading, true);
  pending[0](new Response("Too Many Requests", { status: 429, headers: { "Retry-After": "11" } }));
  await tick();

  view = render();
  assert.equal(find(view, "Text", "요청이 많아요. 11초 후에 다시 보내 주세요.").accessibilityRole, "alert");
  assert.equal(find(view, "TextField", "제품명 (필수)").value, "X1");
  assert.equal(find(view, "TextField", "제조사 (선택)").value, "제조사");
  assert.equal(find(view, "TextField", "모델명 (선택)").value, "모델 A");

  find(view, "TextField", "모델명 (선택)").onSubmitEditing();
  assert.equal(fetch.mock.callCount(), 2);
  assert.deepEqual(JSON.parse(fetch.mock.calls[1].arguments[1].body), {
    productName: "X1", manufacturerName: "제조사", modelName: "모델 A"
  });
  pending[1](Response.json({ data: { id: "synthetic" } }, { status: 201 }));
  await tick();

  view = render();
  assert.equal(find(view, "Text", "설명서 요청을 접수했어요").accessibilityLiveRegion, "polite");
  assert.equal(find(view, "Button", "요청 보내기"), undefined);
  find(view, "Button", "검색으로 돌아가기").onPress();
  assert.deepEqual(routes, [searchRoute]);
});

test("cancelling a request returns to its previous search route", (t) => {
  const searchRoute = "/search?product=printer";
  const { render, routes } = fixture(t, { productName: "프린터" }, searchRoute);
  find(render(), "Button", "검색으로 돌아가기").onPress();
  assert.deepEqual(routes, [searchRoute]);
});

test("a direct request with no history falls back to home", (t) => {
  const { render, routes } = fixture(t, {});
  find(render(), "Button", "검색으로 돌아가기").onPress();
  assert.deepEqual(routes, ["/"]);
});

test("a chat request starts with a blank form and returns to chat on cancel", (t) => {
  const { render, routes } = fixture(t, { returnTo: "chat" }, "/search?q=X1");
  const view = render();

  assert.equal(find(view, "TextField", "제품명 (필수)").value, "");
  find(view, "Button", "채팅으로 돌아가기").onPress();
  assert.deepEqual(routes, ["/chat"]);
});

test("a successful chat request returns to chat", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 201 }));
  const { render, routes } = fixture(t, { returnTo: "chat" });
  find(render(), "TextField", "제품명 (필수)").onChangeText("X1");
  find(render(), "Button", "요청 보내기").onPress();
  await tick();

  const view = render();
  assert.ok(find(view, "Text", "설명서 요청을 접수했어요"));
  find(view, "Button", "채팅으로 돌아가기").onPress();
  assert.deepEqual(routes, ["/chat"]);
});

test("an ambiguous return parameter uses the search destination", (t) => {
  const { render, routes } = fixture(t, { returnTo: ["chat", "search"] }, "/chat");
  find(render(), "Button", "검색으로 돌아가기").onPress();
  assert.deepEqual(routes, ["/"]);
});

function fixture(t, params, previousRoute) {
  const state = [];
  const routes = [];
  let cursor = 0;
  const element = (type, props) => ({ type, props });
  const load = Module._load;

  t.mock.method(Module, "_load", function (module, ...args) {
    if (module === "react") return {
      useRef(initial) {
        const index = cursor++;
        return state[index] ??= { current: initial };
      },
      useState(initial) {
        const index = cursor++;
        if (index >= state.length) state[index] = typeof initial === "function" ? initial() : initial;
        return [state[index], (value) => { state[index] = value; }];
      }
    };
    if (module === "react/jsx-runtime") return { jsx: element, jsxs: element };
    if (module === "expo-router") return {
      useLocalSearchParams: () => params,
      useRouter: () => ({
        canGoBack: () => previousRoute !== undefined,
        back: () => routes.push(previousRoute),
        dismissTo: (href) => routes.push(href)
      })
    };
    if (module === "react-native") return {
      Keyboard: { dismiss() {} },
      Platform: { select: (options) => options.default },
      StyleSheet: { create: (styles) => styles },
      View: "View"
    };
    if (module === "@/components/ui") return new Proxy({}, { get: (_, key) => key });
    return load.call(this, module, ...args);
  });

  delete require.cache[screenPath];
  t.after(() => { delete require.cache[screenPath]; });
  const { default: ManualRequestScreen } = require(screenPath);
  return { routes, render() { cursor = 0; return ManualRequestScreen(); } };
}

function find(tree, type, label) {
  if (Array.isArray(tree)) return tree.map((child) => find(child, type, label)).find(Boolean);
  if (!tree?.props) return undefined;
  if (tree.type === type && (tree.props.label === label || tree.props.children === label)) return tree.props;
  return find(tree.props.children, type, label);
}
