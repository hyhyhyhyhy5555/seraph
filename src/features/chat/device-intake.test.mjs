import assert from "node:assert/strict";
import { createRequire, Module } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const intakePath = require.resolve("./DeviceIntake.tsx");
const tick = () => new Promise((resolve) => setImmediate(resolve));
const categories = [
  { id: "washers", name: "세탁기", slugPath: "appliances/washer", manualCount: 8, children: [] },
  {
    id: "devices", name: "디지털 기기", slugPath: "digital-mobile", manualCount: 1,
    children: [{ id: "tablets", name: "태블릿", slugPath: "digital-mobile/tablet", manualCount: 8, children: [] }]
  }
];

function manual(modelName) {
  return { id: `id-${modelName}`, modelName, title: `${modelName} 설명서`, manufacturer: null };
}

function fixture(t, platform = "android", catalog = categories, initialProps = {}) {
  let width = 390;
  let extraProps = initialProps;
  const slots = [];
  const effects = [];
  const requests = [];
  const selected = [];
  let cursor;
  let dirty;

  const react = {
    useState(initial) {
      const index = cursor++;
      slots[index] ??= { value: typeof initial === "function" ? initial() : initial };
      return [slots[index].value, (update) => {
        const previous = slots[index].value;
        const value = typeof update === "function" ? update(previous) : update;
        if (Object.is(previous, value)) return;
        slots[index].value = value;
        dirty = true;
      }];
    },
    useEffect(run, deps) {
      const index = cursor++;
      const previous = slots[index];
      if (previous && deps.every((dep, offset) => Object.is(dep, previous.deps[offset]))) return;
      const effect = { deps };
      slots[index] = effect;
      effects.push(() => {
        previous?.cleanup?.();
        effect.cleanup = run();
      });
    }
  };
  const element = (type, props) => typeof type === "function" ? type(props) : { type, props };
  const dismissKeyboard = t.mock.fn();
  const load = Module._load;
  t.mock.method(Module, "_load", function (name, ...args) {
    if (name === "react") return react;
    if (name === "react/jsx-runtime") return { Fragment: "Fragment", jsx: element, jsxs: element };
    if (name === "react-native") return {
      Pressable: "Pressable", ScrollView: "ScrollView", View: "View",
      Keyboard: { dismiss: dismissKeyboard },
      Platform: { OS: platform, select: (options) => options[platform] ?? options.default },
      StyleSheet: { create: (styles) => styles }
    };
    if (name === "@/components/ui") return new Proxy({}, { get: (_, key) => key });
    if (name === "@/theme/ThemeProvider") return { createThemedStyles: (create) => () => create({}) };
    if (name === "@/theme/responsive") return { useResponsiveLayout: () => ({ width, isCompact: width < 480 }) };
    if (name === "@/lib/api") return {
      getCategories: async () => catalog,
      searchDbManuals: (params, signal) => new Promise((resolve, reject) => requests.push({ params, signal, resolve, reject }))
    };
    return load.call(this, name, ...args);
  });

  delete require.cache[intakePath];
  t.after(() => {
    for (const slot of slots) slot.cleanup?.();
    delete require.cache[intakePath];
  });
  const { DeviceIntake } = require(intakePath);
  t.mock.timers.enable({ apis: ["setTimeout"] });

  function view() {
    let tree;
    do {
      dirty = false;
      cursor = 0;
      const [filter, setFilter] = react.useState({ query: "", offset: 0 });
      tree = DeviceIntake({ filter, setFilter, short: false, onManualSelect: (item) => selected.push(item), onIssueSelect() {}, ...extraProps });
      for (const effect of effects.splice(0)) effect();
    } while (dirty);
    return tree;
  }

  return {
    requests, selected, view, dismissKeyboard,
    resize(nextWidth) { width = nextWidth; },
    updateProps(nextProps) { extraProps = { ...extraProps, ...nextProps }; },
    async start() { view(); await tick(); return view(); },
    advance() { view(); t.mock.timers.tick(1000); }
  };
}

function find(tree, predicate) {
  if (Array.isArray(tree)) return tree.map((child) => find(child, predicate)).find(Boolean);
  if (!tree?.props) return undefined;
  if (predicate(tree)) return tree.props;
  return find(tree.props.children, predicate);
}

function button(tree, label) {
  return find(tree, ({ type, props }) => {
    if (type !== "Button" && type !== "Pressable") return false;
    return [props.label, props.accessibilityLabel].some((name) => typeof name === "string" && label.test(name)) ||
      Boolean(find(props.children, (node) => typeof node.props.children === "string" && label.test(node.props.children)));
  });
}

function searchField(tree) {
  return find(tree, (node) => node.type === "TextField");
}

test("uses edition topics for a selected manual and falls back to general issue choices", async (t) => {
  const onTopicSelect = t.mock.fn();
  const app = fixture(t, "android", categories, {
    selectedManual: manual("MODEL"), questionTopics: ["먼지통 분리", "필터 교체", "충전 시간", "브러시 청소"], onTopicSelect
  });
  await app.start();
  app.resize(320);
  const topics = app.view();
  assert.equal(find(topics, ({ type }) => type === "Cloud"), undefined);
  assert.equal(topics.props.children[1].props.style[1].flexDirection, "column");
  for (const topic of ["먼지통 분리", "필터 교체", "충전 시간", "브러시 청소"]) {
    button(topics, new RegExp(topic)).onPress();
    assert.deepEqual(onTopicSelect.mock.calls.at(-1).arguments, [topic]);
  }
  app.resize(768);
  assert.equal(button(app.view(), /^브러시 청소$/).style({ pressed: false })[2].flexBasis, "49%");
  assert.equal(button(app.view(), /^사용 방법$/), undefined);
  app.updateProps({ questionTopics: undefined });
  assert.ok(button(app.view(), /^사용 방법$/));
});

test("offers a request for settled model results or empty categories, but not during lookup or errors", async (t) => {
  const request = t.mock.fn();
  const app = fixture(t, "android", categories, { onRequestManual: request });
  await app.start();
  const action = () => button(app.view(), /^설명서 요청하기$/);
  assert.equal(action(), undefined);

  searchField(app.view()).onChangeText("  MODEL 42  ");
  app.advance();
  assert.equal(action(), undefined);
  app.requests[0].resolve([manual("MODEL 43")]);
  await tick();
  action().onPress();
  assert.deepEqual(request.mock.calls[0].arguments, ["MODEL 42", undefined]);

  searchField(app.view()).onChangeText("MODEL 99");
  app.advance();
  assert.equal(action(), undefined);
  app.requests[1].reject(new Error("network failure"));
  await tick();
  assert.equal(action(), undefined);
  button(app.view(), /^제품 목록 다시 불러오기$/).onPress();
  app.advance();
  app.requests[2].resolve([]);
  await tick();
  action().onPress();
  assert.deepEqual(request.mock.calls[1].arguments, ["MODEL 99", undefined]);

  searchField(app.view()).onChangeText("");
  button(app.view(), /^세탁기$/).onPress();
  app.advance();
  app.requests[3].resolve([]);
  await tick();
  action().onPress();
  assert.deepEqual(request.mock.calls[2].arguments, ["", "세탁기"]);
  searchField(app.view()).onChangeText("  MW-407X  ");
  app.advance();
  app.requests[4].resolve([]);
  await tick();
  action().onPress();
  assert.deepEqual(request.mock.calls[3].arguments, ["MW-407X", "세탁기"]);
});

test("recent manuals preserve exact scope and reflow without truncating labels", async (t) => {
  const recent = [
    { manualId: "m1", revisionId: "r1", modelAlias: "MODEL-42W", label: "MODEL-42W · 2026년 사용 설명서" },
    { manualId: "m1", revisionId: "r2", modelAlias: "MODEL-42W", label: "MODEL-42W · 2025년 사용 설명서" }
  ];
  const select = t.mock.fn();
  const clear = t.mock.fn();
  const app = fixture(t, "web", categories, { recentManuals: recent, onRecentManualSelect: select, onClearRecentManuals: clear });
  await app.start();
  const card = () => button(app.view(), /2026년 사용 설명서/);
  const style = () => Object.assign({}, ...card().style({ pressed: false }));
  app.resize(320);
  assert.equal(style().flexBasis, undefined);
  assert.equal(find(card().children, (node) => node.type === "Text").children, recent[0].label);
  assert.equal(card().accessibilityRole, "button");
  app.resize(720);
  assert.equal(style().flexBasis, "49%");
  button(app.view(), /2025년 사용 설명서/).onPress();
  assert.deepEqual(select.mock.calls[0].arguments, [recent[1]]);
  button(app.view(), /기록 지우기/).onPress();
  assert.equal(clear.mock.callCount(), 1);

  app.updateProps({ recentManualError: "기록을 지우지 못했어요." });
  assert.equal(find(app.view(), (node) => node.type === "Text" && node.props.children === "기록을 지우지 못했어요.").accessibilityLiveRegion, "polite");
  app.updateProps({ recentManuals: [] });
  assert.equal(button(app.view(), /기록 지우기/), undefined);
  assert.equal(card(), undefined);
});

test("recent manuals are available only when the intake is unfiltered and unselected", async (t) => {
  const recent = [{ manualId: "m1", revisionId: "r1", label: "최근 설명서" }];
  const app = fixture(t, "android", categories, { recentManuals: recent, onRecentManualSelect() {} });
  await app.start();
  const card = () => button(app.view(), /^최근 설명서$/);
  assert.ok(card());
  searchField(app.view()).onChangeText("   ");
  assert.ok(card());
  searchField(app.view()).onChangeText("모델");
  assert.equal(card(), undefined);
  searchField(app.view()).onChangeText("");
  assert.ok(card());
  button(app.view(), /^세탁기$/).onPress();
  assert.equal(card(), undefined);
  button(app.view(), /^잘 모르겠어요$/).onPress();
  assert.ok(card());
  app.updateProps({ selectedManual: manual("SELECTED") });
  assert.equal(card(), undefined);
  app.updateProps({ selectedManual: undefined });
  assert.ok(card());
});

test("product cards reflow on rotation without clearing the model search", async (t) => {
  const app = fixture(t, "web");
  await app.start();
  app.resize(280);
  searchField(app.view()).onChangeText("MODEL");
  app.advance();
  app.requests[0].resolve([manual("MODEL-A"), manual("MODEL-B")]);
  await tick();
  const cardStyle = () => Object.assign({}, ...button(app.view(), /MODEL-A/).style({ pressed: false }));
  assert.equal(cardStyle().flexBasis, undefined);
  app.resize(768);
  assert.equal(cardStyle().flexBasis, "49%");
  assert.equal(searchField(app.view()).value, "MODEL");
  app.advance();
  assert.equal(app.requests.length, 1);
  button(app.view(), /MODEL-B/).onPress();
  assert.equal(app.selected.at(-1).modelName, "MODEL-B");
});

test("guides selection for restricted products and keeps category questions for mixed results", async (t) => {
  const app = fixture(t, "web", categories, { onRequestManual: t.mock.fn() });
  await app.start();
  const scoped = { ...manual("TM 10-412"), requiresExplicitSelection: true };
  button(app.view(), /^세탁기$/).onPress();
  app.advance();
  app.requests[0].resolve([scoped]);
  await tick();
  const notice = () => find(app.view(), ({ props }) => props.children === "이 분류는 제품을 선택한 뒤 질문해 주세요.");
  assert.ok(notice());
  assert.ok(button(app.view(), /선택 후 질문/));
  assert.ok(button(app.view(), /설명서 요청하기/));
  assert.equal(button(app.view(), /^사용 방법$/), undefined);
  button(app.view(), /TM 10-412/).onPress();
  assert.equal(app.selected[0], scoped);
  button(app.view(), /^태블릿$/).onPress();
  app.advance();
  app.requests[1].resolve([scoped, manual("일반 제품")]);
  await tick();
  assert.equal(notice(), undefined);
  assert.ok(button(app.view(), /^사용 방법$/));
});

test("keeps selection guidance across pages only when every available product requires selection", async (t) => {
  const catalog = [
    { id: "only", name: "오븐", manualCount: 1, aiReadyCount: 1, selectionOnlyCount: 1, children: [
      { id: "nested", name: "야전 오븐", manualCount: 6, aiReadyCount: 6, selectionOnlyCount: 6, children: [] }
    ] },
    { id: "mixed", name: "세탁기", manualCount: 7, aiReadyCount: 7, selectionOnlyCount: 6, children: [] }
  ];
  const app = fixture(t, "web", catalog);
  await app.start();
  const products = Array.from({ length: 7 }, (_, index) => ({ ...manual(`제품 ${index}`), requiresExplicitSelection: true }));
  const notice = () => find(app.view(), ({ props }) => props.children === "이 분류는 제품을 선택한 뒤 질문해 주세요.");
  button(app.view(), /^오븐/).onPress();
  app.advance();
  app.requests[0].resolve(products);
  await tick();
  assert.ok(notice());
  assert.equal(button(app.view(), /^사용 방법$/), undefined);
  button(app.view(), /^다음 제품$/).onPress();
  app.advance();
  app.requests[1].resolve(products.slice(6));
  await tick();
  assert.ok(notice());
  assert.equal(button(app.view(), /^사용 방법$/), undefined);
  button(app.view(), /^세탁기/).onPress();
  app.advance();
  app.requests[2].resolve([...products.slice(0, 6), manual("일반 제품")]);
  await tick();
  assert.equal(notice(), undefined);
  assert.ok(button(app.view(), /^사용 방법$/));
});

test("a product selected from the full list stays visible when the choices collapse", async (t) => {
  const catalog = Array.from({ length: 8 }, (_, index) => ({
    id: String(index), name: `제품 ${index}`, manualCount: 1, children: []
  }));
  const app = fixture(t, "web", catalog);
  await app.start();
  assert.equal(button(app.view(), /^제품 7$/), undefined);
  button(app.view(), /^전체 보기$/).onPress();
  button(app.view(), /^제품 7$/).onPress();
  app.advance();
  assert.equal(button(app.view(), /^전체 보기$/)["aria-expanded"], false);
  assert.equal(button(app.view(), /^제품 7$/).accessibilityState.selected, true);
  assert.equal(app.requests[0].params.categoryId, "7");
});

test("prioritizes ready categories, sums direct and nested counts, and leaves zero-ready categories selectable", async (t) => {
  const catalog = [
    ...Array.from({ length: 6 }, (_, index) => ({ id: `empty-${index}`, name: `대기 ${index}`, manualCount: 1, aiReadyCount: 0, children: [] })),
    { id: "parent", name: "기기", manualCount: 2, aiReadyCount: 1, children: [
      { id: "child", name: "측정기", manualCount: 2, aiReadyCount: 1, children: [
        { id: "nested", name: "에너지 모니터", manualCount: 3, aiReadyCount: 2, children: [] }
      ] }
    ] },
    { id: "legacy", name: "기존", manualCount: 1, children: [] }
  ];
  const request = t.mock.fn();
  const app = fixture(t, "android", catalog, { onRequestManual: request });
  await app.start();
  const parent = button(app.view(), /^기기$/);
  assert.equal(parent.accessibilityLabel, "기기, 질문 가능 4개");
  assert.equal(parent.accessibilityHint, undefined);
  assert.ok(find(parent.children, (node) => node.type === "Text" && node.props.children === "질문 가능 4개"));
  assert.equal(button(app.view(), /^측정기$/).accessibilityLabel, "측정기, 질문 가능 3개");
  assert.equal(button(app.view(), /^대기 5$/), undefined);
  button(app.view(), /^전체 보기$/).onPress();
  assert.equal(button(app.view(), /^기존$/).accessibilityLabel, undefined);
  const empty = button(app.view(), /^대기 5$/);
  assert.equal(empty.accessibilityLabel, "대기 5, 질문 가능 0개");
  assert.equal(empty.accessibilityHint, undefined);
  empty.onPress();
  app.advance();
  assert.equal(button(app.view(), /^대기 5, 질문 가능 0개$/).accessibilityState.selected, true);
  assert.equal(app.requests[0].params.categoryId, "empty-5");
  assert.equal(app.requests[0].params.aiReady, true);
  app.requests[0].resolve([]);
  await tick();
  button(app.view(), /^설명서 요청하기$/).onPress();
  assert.deepEqual(request.mock.calls[0].arguments, ["", "대기 5"]);
});

test("includes unregistered leaf categories in the full list and lets users request their manuals", async (t) => {
  const catalog = [{
    id: "appliances", name: "가전", manualCount: 0, aiReadyCount: 0, children: [
      { id: "fridge", name: "냉장고", manualCount: 0, aiReadyCount: 0, children: [] },
      { id: "heaters", name: "난방", manualCount: 0, aiReadyCount: 0, children: [
        { id: "heater", name: "히터", manualCount: 0, aiReadyCount: 0, children: [] }
      ] }
    ]
  }, ...Array.from({ length: 5 }, (_, index) => ({
    id: `ready-${index}`, name: `등록 ${index}`, manualCount: 1, aiReadyCount: 1, children: []
  })), { id: "pending", name: "등록 대기", manualCount: 1, aiReadyCount: 0, children: [] }];
  const request = t.mock.fn();
  const app = fixture(t, "android", catalog, { onRequestManual: request });
  await app.start();
  assert.ok(button(app.view(), /^등록 대기, 질문 가능 0개$/));
  assert.equal(button(app.view(), /^냉장고/), undefined);
  button(app.view(), /^전체 보기$/).onPress();
  assert.ok(button(app.view(), /^냉장고, 질문 가능 0개$/));
  button(app.view(), /^히터, 질문 가능 0개$/).onPress();
  app.advance();
  assert.equal(button(app.view(), /^히터, 질문 가능 0개$/).accessibilityState.selected, true);
  assert.equal(app.requests[0].params.categoryId, "heater");
  assert.equal(app.requests[0].params.aiReady, true);
  app.requests[0].resolve([]);
  await tick();
  button(app.view(), /^설명서 요청하기$/).onPress();
  assert.deepEqual(request.mock.calls[0].arguments, ["", "히터"]);
});

test("web category buttons include their count in the accessible name and retain pressed state", async (t) => {
  const catalog = [{ id: "device", name: "기기", manualCount: 1, aiReadyCount: 1, children: [] }];
  const app = fixture(t, "web", catalog);
  await app.start();
  const category = () => button(app.view(), /^기기, 질문 가능 1개$/);
  assert.equal(category().accessibilityRole, "button");
  assert.equal(category()["aria-pressed"], false);
  category().onPress();
  app.advance();
  assert.equal(category()["aria-pressed"], true);
  assert.equal(category().accessibilityState.selected, true);
});

test("aborts a category lookup and ignores a late result after switching categories", async (t) => {
  const app = fixture(t);
  await app.start();
  assert.ok(button(app.view(), /^디지털 기기$/));
  button(app.view(), /^세탁기$/).onPress();
  app.advance();
  const first = app.requests[0];
  assert.equal(first.params.categoryId, "washers");

  button(app.view(), /^태블릿$/).onPress();
  app.advance();
  const second = app.requests[1];
  assert.equal(second.params.categoryId, "tablets");
  assert.equal(first.signal.aborted, true);
  assert.equal(button(app.view(), /^태블릿$/).accessibilityState.selected, true);
  assert.equal(button(app.view(), /^세탁기$/).accessibilityState.selected, false);
  second.resolve([manual("TABLET-42")]);
  await tick();
  first.resolve([manual("WASHER-42")]);
  await tick();

  assert.ok(button(app.view(), /TABLET-42/));
  assert.equal(button(app.view(), /WASHER-42/), undefined);
});

test("searches model names across categories and fetches the next page of six results", async (t) => {
  const app = fixture(t, "web");
  await app.start();
  searchField(app.view()).onChangeText("MO");
  searchField(app.view()).onChangeText("  MODEL  ");
  searchField(app.view()).onSubmitEditing();
  assert.equal(app.dismissKeyboard.mock.callCount(), 1);
  app.view();
  assert.equal(app.requests.length, 0);
  app.advance();
  const first = app.requests[0];
  assert.equal(app.requests.length, 1);
  assert.deepEqual(first.params, { q: "MODEL", categoryId: undefined, offset: 0, limit: 7, aiReady: true });

  first.resolve(Array.from({ length: 7 }, (_, index) => manual(`MODEL-${index + 1}`)));
  await tick();
  for (let index = 1; index <= 6; index++) assert.ok(button(app.view(), new RegExp(`^MODEL-${index}$`)));
  assert.equal(button(app.view(), /MODEL-7/), undefined);
  button(app.view(), /^다음 제품$/).onPress();
  app.advance();
  const second = app.requests[1];
  assert.equal(second.params.offset, 6);
  assert.equal(second.params.q, "MODEL");
  second.resolve([manual("MODEL-7")]);
  await tick();
  assert.equal(button(app.view(), /^다음 제품$/).disabled, true);
  button(app.view(), /MODEL-7/).onPress();
  assert.equal(app.selected.at(-1).id, "id-MODEL-7");

  button(app.view(), /^태블릿$/).onPress();
  assert.equal(button(app.view(), /^태블릿$/)["aria-pressed"], true);
  assert.equal(button(app.view(), /MODEL-7/), undefined);
  app.advance();
  assert.equal(app.requests[2].params.categoryId, "tablets");
  assert.equal(app.requests[2].params.offset, 0);
  assert.equal(app.requests[2].params.q, "MODEL");
});

test("retries within the category and keeps model text when only the category is cleared", async (t) => {
  const app = fixture(t);
  await app.start();
  button(app.view(), /^태블릿$/).onPress();
  app.advance();
  app.requests[0].reject(new Error("offline"));
  await tick();

  button(app.view(), /^제품 목록 다시 불러오기$/).onPress();
  app.advance();
  assert.equal(app.requests[1].params.categoryId, "tablets");
  app.requests[1].resolve([]);
  await tick();
  assert.ok(find(app.view(), ({ type, props }) => type === "Text" &&
    props.children === "질문할 수 있는 제품을 찾지 못했어요. 모델명이나 분류를 바꿔 보세요."));

  searchField(app.view()).onChangeText("두 번째 모델");
  app.advance();
  const abandoned = app.requests[2];
  assert.deepEqual(abandoned.params, { q: "두 번째 모델", categoryId: "tablets", offset: 0, limit: 7, aiReady: true });
  searchField(app.view()).onChangeText("");
  app.advance();
  assert.equal(abandoned.signal.aborted, true);
  assert.deepEqual(app.requests[3].params, { q: undefined, categoryId: "tablets", offset: 0, limit: 7, aiReady: true });
  assert.equal(button(app.view(), /^태블릿$/).accessibilityState.selected, true);

  searchField(app.view()).onChangeText("두 번째 모델");
  app.advance();
  const scoped = app.requests[4];
  button(app.view(), /^잘 모르겠어요$/).onPress();
  app.advance();
  assert.equal(scoped.signal.aborted, true);
  assert.equal(searchField(app.view()).value, "두 번째 모델");
  assert.deepEqual(app.requests[5].params, { q: "두 번째 모델", categoryId: undefined, offset: 0, limit: 7, aiReady: true });
  app.requests[5].resolve([manual("GLOBAL-42")]);
  abandoned.resolve([manual("ABANDONED-42")]);
  scoped.resolve([manual("SCOPED-42")]);
  await tick();
  assert.ok(button(app.view(), /GLOBAL-42/));
  assert.equal(button(app.view(), /ABANDONED-42/), undefined);
  assert.equal(button(app.view(), /SCOPED-42/), undefined);

  searchField(app.view()).onChangeText("");
  app.advance();
  assert.equal(app.requests.length, 6);
  assert.equal(button(app.view(), /GLOBAL-42/), undefined);
  assert.equal(app.selected.filter(Boolean).length, 0);
});
