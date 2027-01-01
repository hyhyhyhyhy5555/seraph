import assert from "node:assert/strict";
import { createRequire, Module } from "node:module";
import { test } from "node:test";

import AsyncStorage from "@react-native-async-storage/async-storage";
import { deleteManualRequest, getManualRequestPrefill, getManualRequestStatus, listManualRequestReceipts, manualRequestParams, removeManualRequestReceipt, saveManualRequestReceipt, submitManualRequest, updateManualRequestDetails } from "../../lib/manualRequests.ts";

const require = createRequire(import.meta.url);
const screenPath = require.resolve("../../../app/manual-request.tsx");
const tick = () => new Promise((resolve) => setImmediate(resolve));
const asyncStorage = AsyncStorage.default ?? AsyncStorage;
const receipt = {
  id: "2b5bdda8-3345-431f-a4f0-fc7361b804b3",
  requestToken: "A".repeat(43),
  productName: "설명서가 필요한 제품",
  createdAt: "2026-12-13T10:00:00.000Z"
};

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

test("retains an explicit category and manufacturer for a single model identifier", (t) => {
  const params = manualRequestParams("  500+ ", "컴퓨터", "  제조사 ");
  assert.deepEqual(params, { productName: "컴퓨터", manufacturerName: "제조사", modelName: "500+" });
  assert.deepEqual(manualRequestParams("어떤 제품 42"), { productName: "어떤 제품 42" });
  assert.deepEqual(manualRequestParams("12345"), { productName: "12345" });
  assert.deepEqual(manualRequestParams("모델 X1"), { productName: "모델 X1" });
  assert.deepEqual(manualRequestParams("X".repeat(120) + "1"), { productName: "X".repeat(120) + "1" });
  const { render } = fixture(t, params);
  const screen = render();
  assert.equal(find(screen, "TextField", "제품명 (필수)").value, "컴퓨터");
  assert.equal(find(screen, "TextField", "제조사 (선택)").value, "제조사");
  assert.equal(find(screen, "TextField", "모델명 (선택)").value, "500+");
  find(screen, "TextField", "모델명 (선택)").onChangeText("500");
  assert.equal(find(render(), "TextField", "모델명 (선택)").value, "500");
});

test("rejects repeated prefill parameters and bounds optional fields", (t) => {
  const { render } = fixture(t, { manufacturerName: ["A", "B"], modelName: "X\u202e" + "Z".repeat(120) });
  const screen = render();
  assert.equal(find(screen, "TextField", "제조사 (선택)").value, "");
  assert.equal(find(screen, "TextField", "모델명 (선택)").value, "X " + "Z".repeat(118));
});

test("keeps receipt access scoped to this device and sends the token only in the status header", async (t) => {
  const storage = new Map([[`@seraph/manual-request/${encodeURIComponent("https://other.example.test")}/${receipt.id}`, JSON.stringify(receipt)]]);
  t.mock.method(asyncStorage, "setItem", async (key, value) => { storage.set(key, value); });
  t.mock.method(asyncStorage, "getAllKeys", async () => [...storage.keys()]);
  t.mock.method(asyncStorage, "multiGet", async (keys) => keys.map((key) => [key, storage.get(key)]));
  const target = { manualId: "36fa3eea-41d9-4097-adc6-0858301adc42", revisionId: "ada43823-30d5-4e1e-b22a-4df4cc559077", modelAlias: "500+" };
  let status = "open";
  const fetch = t.mock.method(globalThis, "fetch", async (_url, options) => options.method === "POST"
    ? Response.json({ data: { ...receipt, note: "접수 메모", requesterEmail: "receipt@example.test" } }, { status: 201 })
    : Response.json({ data: { id: receipt.id, manufacturerName: "제조사", modelName: "500+", status, manual: target } }));
  assert.deepEqual(await listManualRequestReceipts(), []);
  const accepted = await submitManualRequest({ productName: receipt.productName, manufacturerName: "제조사", modelName: "500+" });
  assert.deepEqual(accepted, receipt);
  await saveManualRequestReceipt(accepted);
  assert.deepEqual(await listManualRequestReceipts(), [receipt]);
  assert.equal(JSON.stringify([...storage]).includes("receipt@example.test"), false);

  assert.deepEqual(await getManualRequestStatus(accepted), { status: "open", manufacturerName: "제조사", modelName: "500+", manual: null });
  status = "added";
  assert.deepEqual(await getManualRequestStatus(accepted), { status: "added", manufacturerName: "제조사", modelName: "500+", manual: target });
  const [url, options] = fetch.mock.calls[2].arguments;
  assert.equal(new URL(url).pathname, `/api/manual-requests/${receipt.id}`);
  assert.equal(new URL(url).search, "");
  assert.deepEqual(options.headers, { Authorization: `Bearer ${receipt.requestToken}` });
});

test("passes ownership in the header and only removes the matching receipt key", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 204 }));
  const remove = t.mock.method(asyncStorage, "removeItem", async () => {});
  const signal = new AbortController().signal;
  await deleteManualRequest(receipt, signal);
  const [url, request] = fetch.mock.calls[0].arguments;
  assert.equal(new URL(url).pathname, `/api/manual-requests/${receipt.id}`);
  assert.equal(request.method, "DELETE");
  assert.equal(request.headers.Authorization, `Bearer ${receipt.requestToken}`);
  assert.equal(request.signal, signal);
  await removeManualRequestReceipt(receipt);
  assert.equal(remove.mock.callCount(), 1);
  assert.ok(remove.mock.calls[0].arguments[0].endsWith("/" + receipt.id));
  fetch.mock.mockImplementation(async () => new Response(null, { status: 404 }));
  await assert.rejects(deleteManualRequest(receipt, signal), { status: 404 });
});

test("detail updates reuse the receipt token, omit empty fields, and validate the response scope", async (t) => {
  const controller = new AbortController();
  let data = { id: receipt.id, manufacturerName: "Maker", modelName: "X-42", status: "searching" };
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ data }));
  assert.deepEqual(await updateManualRequestDetails(receipt, { manufacturerName: " ", modelName: " X-42 " }, controller.signal), {
    status: "searching", manufacturerName: "Maker", modelName: "X-42", manual: null
  });
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(new URL(url).pathname, `/api/manual-requests/${receipt.id}`);
  assert.equal(new URL(url).search, "");
  assert.equal(options.method, "PATCH");
  assert.equal(options.headers.Authorization, `Bearer ${receipt.requestToken}`);
  assert.equal(options.signal, controller.signal);
  assert.deepEqual(JSON.parse(options.body), { modelName: "X-42" });

  await assert.rejects(updateManualRequestDetails(receipt, {}));
  await assert.rejects(updateManualRequestDetails(receipt, { modelName: " ", manufacturerName: " " }));
  await assert.rejects(updateManualRequestDetails(receipt, { modelName: "a".repeat(121) }));
  assert.equal(fetch.mock.callCount(), 1);

  data = { ...data, id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa" };
  await assert.rejects(updateManualRequestDetails(receipt, { manufacturerName: "Maker" }), /Invalid manual request status/);
});

test("opens a saved receipt from confirmation using only its ID", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ data: receipt }, { status: 201 }));
  t.mock.method(asyncStorage, "setItem", async () => {});
  const { render, routes } = fixture(t, { returnTo: "chat" });
  find(render(), "TextField", "제품명 (필수)").onChangeText(receipt.productName);
  find(render(), "Button", "요청 보내기").onPress();
  await tick();
  find(render(), "Button", "요청 내역 보기").onPress();
  assert.deepEqual(routes, [{ pathname: "/manual-requests", params: { id: receipt.id } }]);
});

test("keeps a successful submission confirmed if saving its receipt fails", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ data: receipt }, { status: 201 }));
  t.mock.method(asyncStorage, "setItem", async () => { throw new Error("Storage unavailable"); });
  const { render } = fixture(t, {});
  find(render(), "TextField", "제품명 (필수)").onChangeText(receipt.productName);
  find(render(), "Button", "요청 보내기").onPress();
  await tick();

  const view = render();
  assert.ok(find(view, "Text", "설명서 요청을 접수했어요"));
  assert.ok(find(view, "Text", "이 기기에 요청 내역을 저장하지 못했어요."));
  assert.equal(find(view, "Button", "요청 내역 보기"), undefined);
  assert.equal(find(view, "Button", "요청 보내기"), undefined);
  assert.equal(fetch.mock.callCount(), 1);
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
        dismissTo: (href) => routes.push(href),
        push: (href) => routes.push(href)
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
