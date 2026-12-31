import assert from "node:assert/strict";
import { createRequire, Module } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const screenPath = require.resolve("../../../app/search.tsx");
const tick = () => new Promise((resolve) => setImmediate(resolve));
const rows = (from, count) => Array.from({ length: count }, (_, i) => ({ id: `${from + i}` }));

test("catalogue shows a page at a time, retains earlier results on failure, and retries the same offset", async (t) => {
  const { screen, mount, requests } = fixture(t, { q: "Apple" });
  const render = mount(find(screen(), "ManualResults"));
  assert.equal(find(render(), "ManualList").props.loading, true);
  assert.deepEqual(requests[0].params, { q: "Apple", categoryId: undefined, manufacturerId: undefined, offset: 0, limit: 21 });

  requests[0].resolve(rows(1, 21));
  await tick();
  assert.deepEqual(find(render(), "ManualList").props.manuals, rows(1, 20));
  const showMore = find(render(), "Button", "설명서 더 보기").props.onPress;
  showMore();
  showMore();
  assert.equal(find(render(), "Button", "설명서 더 보기").props.loading, true);
  assert.deepEqual(requests.map(({ params }) => params.offset), [0, 20]);

  requests[1].reject(new Error("temporary fixture failure"));
  await tick();
  assert.deepEqual(find(render(), "ManualList").props.manuals, rows(1, 20));
  find(render(), "Button", "다시 시도").props.onPress();
  render();
  assert.deepEqual(requests.map(({ params }) => params.offset), [0, 20, 20]);

  requests[2].resolve([{ id: "20" }, ...rows(21, 5)]);
  await tick();
  assert.deepEqual(find(render(), "ManualList").props.manuals, rows(1, 25));
  assert.equal(find(render(), "Button", "설명서 더 보기"), undefined);
});

test("typed searches offer a prefilled request even when the returned products do not match", async (t) => {
  const { screen, mount, requests, routes } = fixture(t, { q: "MODEL 42" });
  const render = mount(find(screen(), "ManualResults"));
  assert.equal(find(render(), "Button", "설명서 요청하기"), undefined);
  requests[0].resolve(rows(1, 1));
  await tick();
  find(render(), "Button", "설명서 요청하기").props.onPress();
  assert.deepEqual(routes, [{ pathname: "/manual-request", params: { productName: "MODEL 42" } }]);
});

test("category facets keep full counts and apply a late-page manufacturer from offset zero", async (t) => {
  const child = { id: "child", name: "노트북", slugPath: "computer/laptop", manualCount: 135, children: [] };
  const major = { id: "major", name: "컴퓨터", slugPath: "computer", manualCount: 0, children: [child] };
  const { screen, mount, requests, facetRequests, routes } = fixture(t, {}, [major]);
  screen();
  await tick();
  find(screen(), "CategoryGrid", "전체 제품").props.onPress(major);
  find(screen(), "CategoryGrid", "컴퓨터 제품군").props.onPress(child);
  assert.ok(find(screen(), "ManualResults"));
  assert.equal(facetRequests[0].categoryId, "child");
  facetRequests[0].resolve({ total: 135, manufacturers: [
    { id: "main", name: "주 제조사", count: 132 }, { id: "late", name: "다른 제조사", count: 2 }
  ] });
  await tick();
  assert.ok(find(screen(), "Chip", "전체 제조사 135"));
  const unfiltered = find(screen(), "ManualResults");
  find(screen(), "Chip", "다른 제조사 2").props.onPress();
  const filtered = find(screen(), "ManualResults");
  assert.notEqual(filtered.key, unfiltered.key);
  mount(filtered)();
  assert.deepEqual(requests[0].params, { q: undefined, categoryId: "child", manufacturerId: "late", offset: 0, limit: 21 });
  assert.equal(facetRequests.length, 1);
  assert.ok(find(screen(), "Chip", "전체 제조사 135"));

  find(screen(), "TextField").props.onChangeText("  X1  ");
  const pending = find(screen(), "ManualResults");
  assert.equal(pending.key, filtered.key);
  assert.equal(pending.props.pendingQuery, true);
  find(screen(), "TextField").props.onSubmitEditing();
  const matches = find(screen(), "ManualResults");
  assert.notEqual(matches.key, filtered.key);
  assert.equal(find(screen(), "Chip", "다른 제조사").props.active, true);
  mount(matches)();
  assert.deepEqual(requests[1].params, { q: "X1", categoryId: "child", manufacturerId: "late", offset: 0, limit: 21 });
  assert.equal(facetRequests.length, 1);
  matches.props.emptyAction.props.onPress();
  assert.deepEqual(routes[0], {
    pathname: "/manual-request", params: { productName: "노트북", manufacturerName: "다른 제조사", modelName: "X1" }
  });

  find(screen(), "Button", "제품 분류").props.onPress();
  find(screen(), "CategoryGrid", "컴퓨터 제품군").props.onPress(child);
  assert.equal(find(screen(), "ManualResults").key, matches.key);

  find(screen(), "TextField").props.endAdornment.props.onPress();
  const cleared = find(screen(), "ManualResults");
  assert.equal(cleared.key, filtered.key);
  assert.equal(find(screen(), "Chip", "다른 제조사 2").props.active, true);
});

test("an existing query can be narrowed, and a new incoming search link starts its own scope", async (t) => {
  const child = { id: "child", name: "태블릿", slugPath: "digital-mobile/tablet", manualCount: 2, children: [] };
  const major = { id: "major", name: "디지털/모바일", slugPath: "digital-mobile", manualCount: 0, children: [child] };
  const { screen, changeRoute } = fixture(t, { q: "Apple" }, [major]);
  screen();
  await tick();
  assert.equal(find(screen(), "CategoryGrid"), undefined);
  find(screen(), "Button", "제품 분류").props.onPress();
  find(screen(), "CategoryGrid", "전체 제품").props.onPress(major);
  find(screen(), "CategoryGrid", "디지털/모바일 제품군").props.onPress(child);

  const scoped = find(screen(), "ManualResults");
  assert.equal(scoped.props.query, "Apple");
  assert.equal(scoped.props.categoryId, "child");
  assert.equal(find(screen(), "CategoryGrid"), undefined);

  changeRoute({ q: "LipSync" });
  assert.equal(find(screen(), "TextField").props.value, "LipSync");
  const next = find(screen(), "ManualResults");
  assert.equal(next.props.query, "LipSync");
  assert.equal(next.props.categoryId, undefined);
  assert.equal(next.props.manufacturerId, undefined);
});

function fixture(t, params, categories = []) {
  const requests = [];
  const facetRequests = [];
  const routes = [];
  const request = (list, fields) => new Promise((resolve, reject) => list.push({ ...fields, resolve, reject }));
  const jsx = (type, props, key) => ({ type, props, key });
  const originalLoad = Module._load;
  let hooks;
  let currentParams = params;

  t.mock.method(Module, "_load", function (name, ...args) {
    if (name === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: "Fragment" };
    if (name === "react") return {
      useState(initial) {
        const index = hooks.cursor++;
        const { values } = hooks;
        if (!(index in values)) values[index] = initial;
        return [values[index], (next) => { values[index] = typeof next === "function" ? next(values[index]) : next; }];
      },
      useEffect(run, deps) {
        const index = hooks.cursor++;
        const previous = hooks.values[index];
        if (previous && deps.every((dep, i) => Object.is(dep, previous.deps[i]))) return;
        previous?.cleanup?.();
        hooks.values[index] = { deps, cleanup: run() };
      },
      useMemo: (read) => read()
    };
    if (name === "expo-router") return { useLocalSearchParams: () => currentParams, useRouter: () => ({ navigate: (route) => routes.push(route) }) };
    if (name === "react-native") return {
      Platform: { select: (options) => options.default }, StyleSheet: { create: (styles) => styles }, View: "View"
    };
    if (name === "@/features/search/products") return { findProductCategory: () => undefined };
    if (name === "@/components/ui" || name === "@/features/search") return new Proxy({}, { get: (_, key) => key });
    if (name === "@/theme/ThemeProvider") return { createThemedStyles: (read) => () => read({}) };
    if (name === "@/theme/responsive") return { useHydrated: () => true, useResponsiveLayout: () => ({ width: 375 }) };
    if (name === "@/lib/api") return {
      getCategories: async () => categories,
      getManualManufacturerFacets: (categoryId, signal) => request(facetRequests, { categoryId, signal }),
      searchDbManuals: (params, signal) => request(requests, { params, signal })
    };
    return originalLoad.call(this, name, ...args);
  });

  delete require.cache[screenPath];
  t.after(() => { delete require.cache[screenPath]; });
  const { default: SearchScreen } = require(screenPath);

  function mount({ type, props }) {
    const state = { cursor: 0, values: [] };
    t.after(() => state.values.forEach((value) => value?.cleanup?.()));
    return () => {
      state.cursor = 0;
      hooks = state;
      return type(props);
    };
  }

  let route;
  let render;
  function screen() {
    const next = SearchScreen();
    if (!route || route.key !== next.key) render = mount(next);
    route = next;
    return render();
  }
  return { screen, changeRoute: (next) => { currentParams = next; }, mount, requests, facetRequests, routes };
}

function find(tree, type, label) {
  if (Array.isArray(tree)) return tree.map((item) => find(item, type, label)).find(Boolean);
  if (!tree?.props) return undefined;
  if ((tree.type?.name ?? tree.type) === type && (label === undefined || [tree.props.label, tree.props.title, tree.props.accessibilityLabel].includes(label))) return tree;
  return find(tree.props.children, type, label);
}
