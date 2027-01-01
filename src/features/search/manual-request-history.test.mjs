import assert from "node:assert/strict";
import { createRequire, Module } from "node:module";
import { test } from "node:test";

import { ApiError } from "../../lib/api.ts";
import { manualRequestLimits, parseManualRequestId } from "../../lib/manualRequests.ts";

const require = createRequire(import.meta.url);
const screenPath = require.resolve("../../../app/manual-requests.tsx");
const tick = () => new Promise((resolve) => setImmediate(resolve));
const receipt = {
  id: "2b5bdda8-3345-431f-a4f0-fc7361b804b3",
  requestToken: "A".repeat(43),
  productName: "설명서가 필요한 제품",
  createdAt: "2026-12-13T10:00:00.000Z"
};
const pending = { status: "open", manufacturerName: "Maker", modelName: null, manual: null };
const completed = {
  ...pending,
  status: "added",
  modelName: "X-42",
  manual: { manualId: "36fa3eea-41d9-4097-adc6-0858301adc42", revisionId: "ada43823-30d5-4e1e-b22a-4df4cc559077", modelAlias: "X-42" }
};

function find(tree, type, label) {
  if (Array.isArray(tree)) return tree.map((child) => find(child, type, label)).find(Boolean);
  if (!tree?.props) return undefined;
  if ((tree.type?.name ?? tree.type) === type && (label === undefined || tree.props.label === label || tree.props.children === label)) return tree;
  return find(tree.props.children, type, label);
}

function fixture(t) {
  const lookups = [];
  const updates = [];
  const deletions = [];
  const removals = [];
  const routes = [];
  const defer = (list, fields) => new Promise((resolve, reject) => list.push({ ...fields, resolve, reject }));
  const element = (type, props, key) => ({ type, props, key });
  let hooks;
  let lateWrites = 0;
  const load = Module._load;
  t.mock.method(Module, "_load", function (name, ...args) {
    if (name === "react/jsx-runtime") return { jsx: element, jsxs: element, Fragment: "Fragment" };
    if (name === "react") return {
      useState(initial) {
        const { values } = hooks;
        const owner = hooks;
        const index = hooks.cursor++;
        if (!(index in values)) values[index] = typeof initial === "function" ? initial() : initial;
        return [values[index], (next) => {
          if (!owner.active) lateWrites++;
          values[index] = typeof next === "function" ? next(values[index]) : next;
        }];
      },
      useRef(initial) {
        const index = hooks.cursor++;
        return hooks.values[index] ??= { current: initial };
      },
      useEffect(run, deps) {
        const index = hooks.cursor++;
        const previous = hooks.values[index];
        if (previous && deps.every((dep, i) => Object.is(dep, previous.deps[i]))) return;
        previous?.cleanup?.();
        hooks.values[index] = { deps, cleanup: run() };
      }
    };
    if (name === "expo-router") return {
      useLocalSearchParams: () => ({ id: receipt.id }), useRouter: () => ({ push: (route) => routes.push(route), setParams: (params) => routes.push(params) })
    };
    if (name === "react-native") return { Platform: { select: (options) => options.default }, StyleSheet: { create: (style) => style }, View: "View" };
    if (name === "@/components/ui") return new Proxy({}, { get: (_, key) => key });
    if (name === "@/theme/responsive") return { useHydrated: () => true };
    if (name === "@/lib/api") return { ApiError };
    if (name === "@/lib/manualRequests") return {
      manualRequestLimits, parseManualRequestId,
      listManualRequestReceipts: async () => [receipt],
      deleteManualRequest: (item, signal) => defer(deletions, { item, signal }),
      removeManualRequestReceipt: (item) => defer(removals, { item }),
      getManualRequestStatus: (item, signal) => defer(lookups, { item, signal }),
      updateManualRequestDetails: (item, details, signal) => defer(updates, { item, details, signal })
    };
    return load.call(this, name, ...args);
  });
  delete require.cache[screenPath];
  t.after(() => { delete require.cache[screenPath]; });
  const { default: Screen } = require(screenPath);

  function mount({ type, props }) {
    const state = { cursor: 0, values: [], active: true };
    const unmount = () => {
      if (!state.active) return;
      state.active = false;
      state.values.forEach((value) => value?.cleanup?.());
    };
    t.after(unmount);
    return { render() { state.cursor = 0; hooks = state; return type(props); }, unmount };
  }

  async function start(value = pending) {
    const history = mount(Screen());
    history.render();
    await tick();
    const detail = mount(find(history.render(), "ManualRequestDetail"));
    detail.render();
    lookups.at(-1).resolve(value);
    await tick();
    return detail;
  }
  return { start, lookups, updates, routes, deletions, removals, lateWrites: () => lateWrites };
}

function control(detail, type, label) {
  return find(detail.render(), type, label)?.props;
}

test("deletes a receipt only after server confirmation and retries local cleanup separately", async (t) => {
  const { start, deletions, removals, routes } = fixture(t);
  const detail = await start();
  const press = (label) => control(detail, "Button", label).onPress();
  press("요청 삭제");
  press("취소");
  assert.equal(deletions.length, 0);
  press("요청 삭제");
  press("요청과 내역 삭제");
  press("요청과 내역 삭제");
  assert.equal(deletions.length, 1);
  deletions[0].reject(new ApiError(404));
  await tick();
  assert.equal(removals.length, 0);
  press("요청과 내역 삭제");
  deletions[1].resolve();
  await tick();
  assert.deepEqual(removals[0].item, receipt);
  removals[0].reject(new Error("storage"));
  await tick();
  press("기기 기록 삭제 재시도");
  assert.equal(deletions.length, 2);
  removals[1].resolve();
  await tick();
  assert.deepEqual(routes, [{ id: undefined }]);
});

test("the owner can supply missing product information without erasing another field or replacing the receipt", async (t) => {
  const { start, lookups, updates, routes } = fixture(t);
  const detail = await start();
  const field = (label) => control(detail, "TextField", label);
  const save = () => control(detail, "Button", "제품 정보 저장");
  assert.equal(field("제조사").value, "Maker");
  assert.equal(field("모델명").value, "");
  assert.equal(save().disabled, true);
  field("제조사").onChangeText("  ");
  assert.equal(save().disabled, true);
  field("모델명").onChangeText(" X-42 ");
  assert.equal(save().disabled, false);
  const submit = save().onPress;
  submit();
  submit();
  assert.equal(updates.length, 1);
  assert.deepEqual(updates[0].item, receipt);
  assert.deepEqual(updates[0].details, { manufacturerName: undefined, modelName: "X-42" });
  assert.equal(save().loading, true);
  assert.equal(field("모델명").disabled, true);
  control(detail, "Button", "다시 불러오기").onPress();
  assert.equal(lookups.length, 1);

  updates[0].resolve({ ...pending, status: "searching", modelName: "X-42" });
  await tick();
  assert.equal(field("제조사").value, "Maker");
  assert.equal(field("모델명").value, "X-42");
  assert.equal(save().disabled, true);
  assert.ok(control(detail, "Text", "제품 정보를 저장했어요."));
  assert.doesNotMatch(JSON.stringify(detail.render()), new RegExp(receipt.requestToken));
  control(detail, "Button", "다시 불러오기").onPress();
  detail.render();
  assert.equal(lookups.length, 2);
  lookups[1].resolve(completed);
  await tick();
  assert.equal(field("모델명"), undefined);
  control(detail, "Button", "AI에게 질문하기").onPress();
  assert.deepEqual(routes, [{ pathname: "/chat", params: completed.manual }]);
});

test("saving retains the draft on rate limits and reloads a receipt that closes during editing", async (t) => {
  const { start, lookups, updates } = fixture(t);
  const detail = await start();
  const field = () => control(detail, "TextField", "모델명");
  const save = () => control(detail, "Button", "제품 정보 저장");
  field().onChangeText("a".repeat(121));
  assert.equal(save().disabled, true);
  field().onChangeText("X-42");
  save().onPress();
  updates[0].reject(new ApiError(429, "limited", 12));
  await tick();
  assert.equal(field().value, "X-42");
  assert.equal(control(detail, "Text", "요청이 많아요. 12초 후에 다시 시도해 주세요.").accessibilityRole, "alert");
  assert.equal(save().disabled, false);

  save().onPress();
  updates[1].reject(new ApiError(409, "closed"));
  await tick();
  assert.equal(save(), undefined);
  assert.equal(lookups.length, 2);
  lookups[1].resolve(completed);
  await tick();
  assert.equal(field(), undefined);
  assert.ok(control(detail, "Text", "요청 상태가 바뀌어 저장하지 못했어요."));
  assert.ok(control(detail, "Button", "AI에게 질문하기"));
});

test("leaving the receipt while saving aborts the update and ignores its late response", async (t) => {
  const { start, updates, lateWrites } = fixture(t);
  const detail = await start();
  control(detail, "TextField", "모델명").onChangeText("X-42");
  control(detail, "Button", "제품 정보 저장").onPress();
  detail.unmount();
  assert.equal(updates[0].signal.aborted, true);
  updates[0].resolve({ ...pending, modelName: "X-42" });
  await tick();
  assert.equal(lateWrites(), 0);
});
