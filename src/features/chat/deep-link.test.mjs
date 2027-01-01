import assert from "node:assert/strict";
import { createRequire, Module } from "node:module";
import { test } from "node:test";

import { modelIdentity, parseManualModelAlias } from "../../lib/api.ts";

const require = createRequire(import.meta.url);
const chatPath = require.resolve("../../../app/(tabs)/chat.tsx");
const detailPath = require.resolve("../../../app/manual.tsx");
const tick = () => new Promise((resolve) => setImmediate(resolve));

function fixture(t, initialParams, answerQuestion, screenPath = chatPath, initialRecents = [], externalAi = false, platform = "web") {
  const dismissKeyboard = t.mock.fn();
  let params = initialParams;
  let cursor;
  let dirty;
  const slots = new Map();
  const effects = [];
  const lookups = [];
  const questions = [];
  const reports = [];
  const deletions = [];
  const routes = [];
  const rememberedManuals = [];
  let recents = initialRecents;

  function remember(value, deps) {
    const index = cursor++;
    const previous = slots.get(index);
    if (previous && deps.every((dependency, offset) => Object.is(dependency, previous.deps[offset]))) return previous;
    const slot = { value, deps };
    slots.set(index, slot);
    return slot;
  }

  function useEffect(run, deps) {
    const previous = slots.get(cursor);
    const current = remember(run, deps);
    if (previous !== current) effects.push(() => {
      previous?.cleanup?.();
      current.cleanup = run();
    });
  }

  const react = {
    useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
    useCallback: (callback, deps) => remember(callback, deps).value,
    useRef: (initial) => remember({ current: initial }, []).value,
    useEffect,
    useLayoutEffect: useEffect,
    useState(initial) {
      const index = cursor++;
      if (!slots.has(index)) slots.set(index, initial);
      return [slots.get(index), (update) => {
        const previous = slots.get(index);
        const value = typeof update === "function" ? update(previous) : update;
        if (!Object.is(previous, value)) {
          slots.set(index, value);
          dirty = true;
        }
      }];
    }
  };

  class ApiError extends Error {
    constructor(status, retryAfterSeconds) {
      super();
      this.status = status;
      this.retryAfterSeconds = retryAfterSeconds;
    }
  }

  const load = Module._load;
  t.mock.method(Module, "_load", function (name, ...args) {
    if (name === "react") return react;
    if (name === "react/jsx-runtime") {
      const element = (type, props) => ({ type, props });
      return { Fragment: "Fragment", jsx: element, jsxs: element };
    }
    if (name === "expo-router") {
      return {
        useLocalSearchParams: () => params,
        useRouter: () => ({
          canGoBack: () => false,
          setParams: (update) => { params = { ...params, ...update }; },
          replace: (route) => routes.push(route),
          push: (route) => routes.push(route)
        })
      };
    }
    if (name === "react-native") return {
      Keyboard: { dismiss: dismissKeyboard },
      KeyboardAvoidingView: "KeyboardAvoidingView",
      Platform: { OS: platform, select: (settings) => settings[platform] ?? settings.default },
      StyleSheet: { create: (style) => style },
      useWindowDimensions: () => ({ width: 390, height: 844 }),
      View: "View"
    };
    if (name === "@/theme/ThemeProvider") return { createThemedStyles: (create) => () => create({}) };
    if (name === "@/features/search/ManualSaveButton") return { ManualSaveButton: "ManualSaveButton" };
    if (name === "@/components/ui" || name === "@/features/chat") return new Proxy({}, { get: (_, key) => key });
    if (name === "@/lib/recentManuals") return {
      listRecentManuals: async () => recents,
      rememberRecentManual: async (manual) => {
        rememberedManuals.push(manual);
        recents = [manual, ...recents];
        return recents;
      },
      clearRecentManuals: async () => { recents = []; }
    };
    if (name === "@/lib/api") return {
      ApiError,
      modelIdentity,
      parseManualModelAlias,
      getLibraryStats: async () => ({ embeddedChunkCount: 1 }),
      getChatProcessing: async () => ({ externalAi }),
      deleteChatSession: (id, token) => new Promise((resolve, reject) => deletions.push({ id, token, resolve, reject })),
      getManualOverview: (id, signal, modelAlias) => new Promise((resolve, reject) => lookups.push({ id, signal, modelAlias, resolve, reject })),
      askManualQuestion: async (request) => {
        questions.push(request);
        if (answerQuestion) return answerQuestion(request, questions.length, ApiError);
        return { sessionId: "session", answer: "답변", citations: [] };
      },
      reportChatAnswer: async (request) => { reports.push(request); }
    };
    return load.call(this, name, ...args);
  });

  delete require.cache[screenPath];
  const { default: Screen } = require(screenPath);
  function expandDetail(tree) {
    if (Array.isArray(tree)) return tree.map(expandDetail);
    if (!tree?.props) return tree;
    if (["ManualDetail", "ManualContent"].includes(tree.type?.name)) return expandDetail(tree.type(tree.props));
    return { ...tree, props: { ...tree.props, children: expandDetail(tree.props.children) } };
  }
  function view() {
    let tree;
    do {
      dirty = false;
      cursor = 0;
      tree = Screen();
      if (screenPath === detailPath) tree = expandDetail(tree);
      for (const run of effects.splice(0)) run();
    } while (dirty);
    return tree;
  }

  return { ApiError, lookups, questions, reports, deletions, routes, rememberedManuals, dismissKeyboard, view, navigate: (next) => { params = next; } };
}

function find(tree, type, predicate = () => true) {
  if (Array.isArray(tree)) return tree.map((child) => find(child, type, predicate)).find(Boolean);
  if (!tree?.props) return undefined;
  if (tree.type === type && predicate(tree.props)) return tree.props;
  return find(tree.props.children, type, predicate) ?? find(tree.props.action, type, predicate);
}

function overview(id, title, revisions = [], aiStatus = "ready") {
  return { id, title, modelName: null, revisions, aiStatus };
}

function startNewConversation(view, controls = view) {
  find(controls(), "Button", (props) => props.label === "새 대화").onPress();
  find(view(), "Button", (props) => props.label === "새 대화 시작").onPress();
}

function compose(view, question = "사용 방법") {
  find(view(), "ChatComposer").onChangeText(question);
  find(view(), "ChatComposer").onSend();
}

test("sending a question clears the native keyboard without changing web focus", async (t) => {
  for (const platform of ["ios", "android", "web"]) {
    await t.test(platform, async (t) => {
      const { view, dismissKeyboard, questions } = fixture(t, {}, undefined, chatPath, [], false, platform);
      compose(view, "   ");
      assert.equal(dismissKeyboard.mock.callCount(), 0);
      compose(view);
      await tick();
      assert.equal(questions.length, 1);
      assert.equal(dismissKeyboard.mock.callCount(), platform === "web" ? 0 : 1);
    });
  }
});

test("only a persisted assistant answer from the owned conversation is reportable; reset invalidates callback", async (t) => {
  const id = "3912e9c8-2f72-4248-9b8c-7627b9f28c69";
  const { view, reports } = fixture(t, {}, (_request, number) => ({
    sessionId: "session", sessionToken: number === 1 ? "capability" : undefined,
    answer: "답변", citations: [], assistantMessageId: number === 1 ? id : undefined
  }));
  assert.equal(find(view(), "ChatMessageList").onReportAnswer, undefined);
  compose(view);
  await tick();
  let list = find(view(), "ChatMessageList");
  assert.equal(list.messages.at(-1).serverMessageId, id);
  assert.equal(list.messages[0].serverMessageId, undefined);
  const signal = new AbortController().signal;
  await list.onReportAnswer(id, "incorrect", "설명", signal);
  assert.deepEqual(reports[0], { sessionId: "session", sessionToken: "capability", messageId: id, reason: "incorrect", detail: "설명", signal });
  compose(view, "후속 질문");
  await tick();
  list = find(view(), "ChatMessageList");
  assert.equal(list.messages.at(-1).serverMessageId, undefined);
  const stale = list.onReportAnswer;
  startNewConversation(view);
  assert.equal(find(view(), "ChatMessageList").onReportAnswer, undefined);
  await assert.rejects(stale(id, "other", undefined, signal));
  assert.equal(reports.length, 1);
});

test("short chat panes scroll the scope while keeping the draft and active manual", async (t) => {
  const { view, lookups, questions } = fixture(t, { manualId: "a" });
  view();
  lookups[0].resolve(overview("a", "MODEL-42"));
  await tick();
  const resize = (height) => find(view(), "View", (props) => props.onLayout)
    .onLayout({ nativeEvent: { layout: { height } } });
  find(view(), "ChatComposer").onChangeText("어떻게 켜나요?");
  resize(205);
  const list = find(view(), "ChatMessageList");
  assert.ok(find(list.header, "Button", (props) => props.label === "MODEL-42"));
  assert.equal(find(list.header, "ChatComposer"), undefined);
  assert.equal(find(view(), "ChatComposer").short, true);
  resize(560);
  assert.ok(find(view(), "Button", (props) => props.label === "MODEL-42"));
  const composer = find(view(), "ChatComposer");
  assert.equal(composer.short, false);
  assert.equal(composer.value, "어떻게 켜나요?");
  composer.onSend();
  assert.equal(questions[0].manualId, "a");
  assert.equal(lookups.length, 1);
});

test("loads an id-only link and discards a stale lookup after navigation", async (t) => {
  const { lookups, questions, view, navigate } = fixture(t, { manualId: "A" });
  assert.equal(find(view(), "ChatComposer"), undefined);
  assert.equal(lookups[0].id, "a");

  navigate({ manualId: "B", manualTitle: "링크가 보낸 이름" });
  assert.equal(find(view(), "ChatComposer"), undefined);
  assert.ok(lookups[0].signal.aborted);
  lookups[1].resolve(overview("b", "서버가 확인한 이름"));
  await tick();
  lookups[0].resolve(overview("a", "이전 설명서"));
  await tick();

  assert.ok(find(view(), "Button", (props) => props.label === "서버가 확인한 이름"));
  assert.equal(find(view(), "Button", (props) => props.label === "링크가 보낸 이름"), undefined);
  compose(view);
  assert.equal(questions[0].manualId, "b");
});

test("pins a ready linked revision across new chat and blocks a different or pending revision", async (t) => {
  const { lookups, questions, view, navigate } = fixture(t, { manualId: "a", revisionId: "ready" });
  assert.equal(find(view(), "ChatComposer"), undefined);
  const a = overview("a", "iPad 2", [
    { id: "ready", softwareVersion: "iOS 7.1", versionLabel: null, aiStatus: "ready" },
    { id: "pending", softwareVersion: "iOS 6.1", versionLabel: null, aiStatus: "pending" }
  ]);
  lookups[0].resolve(a);
  await tick();
  assert.ok(find(view(), "Button", (props) => props.label === "iPad 2 · iOS 7.1"));
  compose(view);
  await tick();
  find(view(), "Button", (props) => props.label === "새 대화").onPress();
  compose(view);
  assert.deepEqual(questions.map(({ manualId, revisionId, sessionId }) => [manualId, revisionId, sessionId]), [
    ["a", "ready", undefined], ["a", "ready", undefined]
  ]);

  navigate({ manualId: "a", revisionId: "pending" });
  assert.equal(find(view(), "ChatComposer"), undefined);
  lookups[1].resolve(a);
  await tick();
  assert.equal(find(view(), "ChatComposer"), undefined);
  assert.ok(find(view(), "Button", (props) => props.label === "다시 시도"));

  navigate({ manualId: "a", revisionId: "other" });
  assert.equal(find(view(), "ChatComposer"), undefined);
  lookups[2].resolve(a);
  await tick();
  assert.equal(find(view(), "ChatComposer"), undefined);
  find(view(), "Button", (props) => props.label === "설명서 선택 해제").onPress();
  compose(view);
  assert.equal(questions[2].manualId, undefined);
  assert.equal(questions[2].revisionId, undefined);
});

test("rejects duplicate IDs and retries a catalog selection that fails to load", async (t) => {
  const { ApiError, lookups, questions, view } = fixture(t, { manualId: ["a", "b"] });
  assert.equal(find(view(), "ChatComposer"), undefined);
  assert.equal(find(view(), "ChatMessageList").header, undefined);
  assert.equal(lookups.length, 0);
  find(view(), "Button", (props) => props.label === "설명서 선택 해제").onPress();
  let screen = view();
  assert.ok(find(screen, "ChatComposer"));
  assert.equal(find(screen, "DeviceIntake"), undefined);
  find(find(screen, "ChatMessageList").header, "DeviceIntake").onManualSelect({ id: "a", title: "목록의 설명서" });
  assert.equal(find(view(), "ChatComposer"), undefined);

  lookups[0].reject(new ApiError(503));
  await tick();
  assert.equal(find(view(), "ChatComposer"), undefined);
  find(view(), "Button", (props) => props.label === "다시 시도").onPress();
  assert.equal(find(view(), "ChatComposer"), undefined);
  assert.ok(lookups[0].signal.aborted);
  lookups[1].resolve(overview("a", "서버가 확인한 설명서"));
  await tick();

  screen = view();
  const picker = find(find(screen, "ChatMessageList").header, "DeviceIntake");
  assert.equal(picker.selectedManual.id, "a");
  picker.onIssueSelect("사용 방법");
  const composer = find(view(), "ChatComposer");
  assert.equal(composer.value, "서버가 확인한 설명서에서 사용 방법");
  composer.onSend();
  assert.equal(questions[0].manualId, "a");
  assert.equal(find(view(), "ChatMessageList").header, undefined);
});

const sessionToken = "fixture-capability";
const manualOption = { manualId: "a", revisionId: "ready", title: "iPad 2" };

function pickRevision(view) {
  const list = find(view(), "ChatMessageList");
  const clarification = list.messages.at(-1);
  list.onClarificationSelect(clarification.id, clarification.clarification.options[0]);
}

test("pins an applicable model alias for new and follow-up questions, and clears it with the selected manual", async (t) => {
  const { lookups, questions, view } = fixture(t, {}, () => ({
    sessionId: "session", sessionToken, answer: "답변", citations: []
  }));
  find(find(view(), "ChatMessageList").header, "DeviceIntake").onManualSelect({ id: "a", title: "설명서", matchedModelName: "alt-08" });
  view();
  assert.equal(lookups[0].modelAlias, "alt-08");
  lookups[0].resolve({ ...overview("a", "서버가 확인한 설명서"), matchedModelName: "ALT-08" });
  await tick();

  find(find(view(), "ChatMessageList").header, "DeviceIntake").onIssueSelect("사용 방법");
  find(view(), "ChatComposer").onSend();
  await tick();
  assert.equal(questions[0].question, "ALT-08에서 사용 방법");
  compose(view, "다음 질문");
  await tick();
  find(view(), "Button", (props) => props.accessibilityLabel === "ALT-08 질문 대상 해제").onPress();
  compose(view, "범위 없는 질문");

  assert.deepEqual(questions.map(({ manualId, revisionId, modelAlias, sessionId }) => [manualId, revisionId, modelAlias, sessionId]), [
    ["a", undefined, "ALT-08", undefined],
    ["a", undefined, "ALT-08", "session"],
    [undefined, undefined, undefined, undefined]
  ]);
});

test("does not treat a blank, repeated, or oversized model alias link as a broader manual selection", (t) => {
  const { lookups, navigate, view } = fixture(t, { manualId: "a", modelAlias: "  " });
  for (const modelAlias of ["  ", ["ALT-08", "ALT-09"], "A".repeat(161)]) {
    navigate({ manualId: "a", modelAlias });
    assert.equal(find(view(), "ChatComposer"), undefined);
    assert.equal(lookups.length, 0);
  }
});

test("an alias link blocks pending, incompatible, or missing editions before showing the composer", async (t) => {
  const { ApiError, lookups, navigate, view } = fixture(t, {});
  const revisions = [{ id: "matching", aiStatus: "pending" }];
  for (const [index, revisionId] of [undefined, "sibling", "matching"].entries()) {
    navigate({ manualId: "a", modelAlias: "ALT-08", revisionId });
    assert.equal(find(view(), "ChatComposer"), undefined);
    assert.equal(lookups[index].modelAlias, "ALT-08");
    lookups[index].resolve({ ...overview("a", "설명서", revisions, "pending"), matchedModelName: "ALT-08" });
    await tick();
    assert.equal(find(view(), "ChatComposer"), undefined);
  }

  navigate({ manualId: "a", modelAlias: "UNKNOWN" });
  view();
  lookups[3].reject(new ApiError(404));
  await tick();
  assert.equal(find(view(), "ChatComposer"), undefined);
  assert.equal(find(view(), "Button", (props) => props.label === "UNKNOWN"), undefined);
});

test("a compatible edition and its confirmed alias persist across chat turns", async (t) => {
  const { lookups, questions, view } = fixture(t, { manualId: "a", modelAlias: "alt-08", revisionId: "edition" });
  view();
  lookups[0].resolve({
    ...overview("a", "공용 설명서", [{ id: "edition", aiStatus: "ready", versionLabel: "v2" }]),
    matchedModelName: "ALT-08"
  });
  await tick();
  assert.ok(find(view(), "Button", (props) => props.label === "ALT-08 · v2"));
  compose(view);
  await tick();
  compose(view, "다음 질문");
  assert.deepEqual(questions.map(({ manualId, revisionId, modelAlias }) => [manualId, revisionId, modelAlias]), [
    ["a", "edition", "ALT-08"], ["a", "edition", "ALT-08"]
  ]);
});

test("a recent explanation reopens the confirmed model and cited edition as a new conversation", async (t) => {
  const manualId = "11111111-1111-1111-1111-111111111111";
  const revisionId = "22222222-2222-2222-2222-222222222222";
  const catalog = {
    ...overview(manualId, "공용 설명서", [{ id: revisionId, aiStatus: "ready", versionLabel: "v2" }]),
    matchedModelName: "ALT-08"
  };
  const { view, lookups, questions, rememberedManuals } = fixture(t, { manualId, modelAlias: "alt-08" }, () => ({
    sessionId: "session", sessionToken, answer: "답변", answerStatus: "answered",
    citations: [{ manualId, revisionId, title: "공용 설명서", modelName: "ALT", versionLabel: "v2" }]
  }));
  view();
  lookups[0].resolve(catalog);
  await tick();
  compose(view, "제품을 켜는 방법은?");
  await tick();
  assert.deepEqual(rememberedManuals, [{ manualId, revisionId, modelAlias: "ALT-08", label: "ALT-08 · v2" }]);

  find(view(), "Button", (props) => props.accessibilityLabel === "ALT-08 질문 대상 해제").onPress();
  const picker = find(find(view(), "ChatMessageList").header, "DeviceIntake");
  picker.onRecentManualSelect(picker.recentManuals[0]);
  assert.equal(find(view(), "ChatComposer"), undefined);
  assert.equal(lookups[1].modelAlias, "ALT-08");
  lookups[1].resolve(catalog);
  await tick();
  compose(view, "새로운 질문");
  assert.deepEqual(questions.map(({ manualId, revisionId, modelAlias, sessionId }) => [manualId, revisionId, modelAlias, sessionId]), [
    [manualId, undefined, "ALT-08", undefined],
    [manualId, revisionId, "ALT-08", undefined]
  ]);
});

test("remembers a single cited edition after an unscoped question but skips a comparison or unanswered question", async (t) => {
  const citation = { manualId: "11111111-1111-1111-1111-111111111111", revisionId: "22222222-2222-2222-2222-222222222222", title: "제품 설명서", modelName: "MODEL", versionLabel: "Rev. 2" };
  const { view, rememberedManuals } = fixture(t, {}, (_request, number) => ({
    sessionId: "session", answer: "답변", answerStatus: number === 3 ? "insufficient_evidence" : "answered",
    citations: number === 2 ? [citation, { ...citation, revisionId: "33333333-3333-3333-3333-333333333333" }] : [citation]
  }));
  for (const [index, question] of ["MODEL 사용법", "두 판본 비교", "답이 없는 질문"].entries()) {
    compose(view, question);
    await tick();
    assert.equal(Boolean(find(view(), "ChatMessageList").editionAction), index === 0);
  }
  assert.deepEqual(rememberedManuals, [{ manualId: citation.manualId, revisionId: citation.revisionId, modelAlias: undefined, label: "MODEL · Rev. 2" }]);
});

const citedEdition = {
  manualId: "11111111-1111-1111-1111-111111111111", revisionId: "22222222-2222-2222-2222-222222222222",
  title: "공용 설명서", modelName: "대표 모델", versionLabel: "Rev. 2"
};
const citedAnswer = {
  sessionId: "session", sessionToken, answer: "답변", answerStatus: "answered", citations: [citedEdition]
};

test("a shared-edition comparison never creates single-model history or a continue action", async (t) => {
  const excerpts = [citedEdition, { ...citedEdition, sectionTitle: "두 번째 근거" }];
  for (const pinned of [false, true]) {
    const params = pinned ? { manualId: citedEdition.manualId, modelAlias: "Pico 2 W" } : {};
    const { view, lookups, questions, rememberedManuals } = fixture(t, params, (_request, number) => ({
      ...citedAnswer, citations: excerpts, ...(number === 1 ? { isComparison: true } : { resolvedModelAlias: "Pico 2 W" })
    }));
    view();
    if (pinned) {
      lookups[0].resolve({ ...overview(citedEdition.manualId, "공용 설명서"), matchedModelName: "Pico 2 W" });
      await tick();
    }
    compose(view, "Pico 2와 Pico 2 W의 LED 차이는?");
    await tick();
    assert.equal(find(view(), "ChatMessageList").editionAction, undefined);
    assert.deepEqual(rememberedManuals, []);
    compose(view, "Pico 2 W의 LED와 버튼은?");
    await tick();
    assert.equal(questions[1].sessionId, "session");
    assert.equal(questions[1].modelAlias, params.modelAlias);
    assert.equal(rememberedManuals.length, 1);
    assert.equal(rememberedManuals[0].modelAlias, "Pico 2 W");
    assert.ok(find(view(), "ChatMessageList").editionAction);
  }
});
const citedOverview = {
  ...overview(citedEdition.manualId, citedEdition.title, [{
    id: citedEdition.revisionId, aiStatus: "ready", versionLabel: "Rev. 2", languageCode: "en", pageCount: 16
  }]),
  modelName: citedEdition.modelName
};

test("continues with the exact cited edition without clearing the session, transcript or draft", async (t) => {
  const { view, lookups, questions } = fixture(t, {}, () => citedAnswer);
  compose(view, "첫 질문");
  await tick();
  const messages = () => find(view(), "ChatMessageList").messages;
  const action = () => find(view(), "ChatMessageList").editionAction;
  find(view(), "ChatComposer").onChangeText("후속 질문");
  const beforePin = messages();
  const staleSend = find(view(), "ChatComposer").onSend;
  const startCheck = action().onPress;
  startCheck();
  startCheck();
  staleSend();
  assert.equal(lookups.length, 1);
  assert.equal(lookups[0].id, citedEdition.manualId);
  assert.equal(lookups[0].modelAlias, undefined);
  assert.equal(action().loading, true);
  assert.equal(find(view(), "ChatComposer").disabled, true);
  assert.equal(questions.length, 1);

  lookups[0].resolve(citedOverview);
  await tick();
  assert.equal(action(), undefined);
  assert.ok(find(view(), "Button", (props) => props.label === "공용 설명서 · Rev. 2 · 영어 · 16쪽"));
  assert.strictEqual(messages(), beforePin);
  assert.equal(find(view(), "ChatComposer").value, "후속 질문");
  assert.equal(find(view(), "ChatComposer").disabled, false);
  find(view(), "ChatComposer").onSend();
  await tick();
  assert.deepEqual(questions.map(({ question, manualId, revisionId, modelAlias, sessionId, sessionToken }) =>
    [question, manualId, revisionId, modelAlias, sessionId, sessionToken]), [
    ["첫 질문", undefined, undefined, undefined, undefined, undefined],
    ["후속 질문", citedEdition.manualId, citedEdition.revisionId, undefined, "session", citedAnswer.sessionToken]
  ]);
  assert.deepEqual(messages().map(({ role, text }) => [role, text]), [
    ["user", "첫 질문"], ["assistant", "답변"], ["user", "후속 질문"], ["assistant", "답변"]
  ]);
  assert.equal(action(), undefined);
});

test("continues with a cited edition inside the already confirmed alias", async (t) => {
  const catalog = { ...citedOverview, matchedModelName: "ALT-08" };
  const { view, lookups, questions } = fixture(t, { manualId: citedEdition.manualId, modelAlias: "alt-08" }, () => citedAnswer);
  view();
  lookups[0].resolve(catalog);
  await tick();
  compose(view);
  await tick();
  find(view(), "ChatMessageList").editionAction.onPress();
  assert.equal(lookups[1].modelAlias, "ALT-08");
  lookups[1].resolve(catalog);
  await tick();
  assert.ok(find(view(), "Button", (props) => props.label === "ALT-08 · Rev. 2 · 영어 · 16쪽"));
  compose(view, "후속 질문");
  assert.equal(questions[1].modelAlias, "ALT-08");
  assert.equal(questions[1].revisionId, citedEdition.revisionId);
  assert.equal(questions[1].sessionToken, sessionToken);
});

test("continues with the server-resolved alias and accepts a verified sibling switch without resetting the edition", async (t) => {
  const { view, lookups, questions, rememberedManuals } = fixture(t, {}, (_request, number) => ({
    ...citedAnswer,
    ...(number <= 2 ? { resolvedModelAlias: "Pico 2 W" } : number === 3 ? { resolvedModelAlias: "Pico 2" } : {})
  }));
  compose(view, "Pico 2 W 메모리 용량을 알려줘");
  await tick();
  assert.equal(rememberedManuals[0].modelAlias, "Pico 2 W");
  assert.equal(rememberedManuals[0].label, "Pico 2 W · Rev. 2");
  compose(view, "추가 설명");
  await tick();

  const list = () => find(view(), "ChatMessageList");
  const composer = () => find(view(), "ChatComposer");
  composer().onChangeText("Pico 2 클록은?");
  const beforePin = list().messages;
  list().editionAction.onPress();
  assert.equal(lookups[0].modelAlias, "Pico 2 W");
  lookups[0].resolve({ ...citedOverview, matchedModelName: "PICO 2 W" });
  await tick();
  assert.ok(find(view(), "Button", (props) => props.label === "PICO 2 W · Rev. 2 · 영어 · 16쪽"));
  assert.strictEqual(list().messages, beforePin);
  assert.equal(composer().value, "Pico 2 클록은?");

  composer().onSend();
  await tick();
  assert.ok(find(view(), "Button", (props) => props.label === "Pico 2 · Rev. 2 · 영어 · 16쪽"));
  assert.equal(rememberedManuals.at(-1).modelAlias, "Pico 2");
  assert.equal(rememberedManuals.at(-1).label, "Pico 2 · Rev. 2");
  compose(view, "다음 질문");
  await tick();
  assert.deepEqual(questions.map(({ manualId, revisionId, modelAlias, sessionId, sessionToken }) =>
    [manualId, revisionId, modelAlias, sessionId, sessionToken]), [
    [undefined, undefined, undefined, undefined, undefined],
    [undefined, undefined, undefined, "session", sessionToken],
    [citedEdition.manualId, citedEdition.revisionId, "PICO 2 W", "session", sessionToken],
    [citedEdition.manualId, citedEdition.revisionId, "Pico 2", "session", sessionToken]
  ]);

  startNewConversation(view);
  compose(view, "범위 없는 새 질문");
  assert.equal(questions.at(-1).manualId, undefined);
  assert.equal(questions.at(-1).modelAlias, undefined);
  assert.equal(questions.at(-1).sessionId, undefined);
});

test("retains a confirmed route alias unless a single answered edition verifies a replacement", async (t) => {
  const invalidAlias = "Model\nUnverified";
  const responses = [
    { ...citedAnswer, resolvedModelAlias: "Pico 2", answerStatus: "insufficient_evidence" },
    { ...citedAnswer, resolvedModelAlias: "Pico 2", citations: [citedEdition, { ...citedEdition, revisionId: "other" }] },
    { ...citedAnswer, resolvedModelAlias: "Pico 2", citations: [{ ...citedEdition, manualId: "other" }] },
    { ...citedAnswer, resolvedModelAlias: invalidAlias },
    { ...citedAnswer, resolvedModelAlias: ["Pico 2"] },
    { ...citedAnswer, resolvedModelAlias: "   " },
    { ...citedAnswer, resolvedModelAlias: "A".repeat(161) },
    citedAnswer,
    { ...citedAnswer, resolvedModelAlias: "Pico 2" },
    citedAnswer,
    citedAnswer
  ];
  const { view, lookups, questions, rememberedManuals } = fixture(t, {
    manualId: citedEdition.manualId, revisionId: citedEdition.revisionId, modelAlias: "pico 2 w"
  }, (_request, number) => responses[number - 1]);
  view();
  lookups[0].resolve({ ...citedOverview, matchedModelName: "Pico 2 W" });
  await tick();

  for (let index = 0; index < 8; index += 1) {
    compose(view, `질문 ${index}`);
    await tick();
    assert.ok(find(view(), "Button", (props) => props.label === "Pico 2 W · Rev. 2"));
    assert.equal(questions.at(-1).modelAlias, "Pico 2 W");
  }
  assert.ok(rememberedManuals.every(({ modelAlias }) => modelAlias === "Pico 2 W"));

  compose(view, "Pico 2로 변경");
  await tick();
  assert.ok(find(view(), "Button", (props) => props.label === "Pico 2 · Rev. 2"));
  assert.equal(rememberedManuals.at(-1).modelAlias, "Pico 2");
  compose(view, "변경된 모델 질문");
  await tick();
  assert.equal(questions.at(-1).modelAlias, "Pico 2");
  assert.equal(questions.at(-1).sessionId, "session");

  startNewConversation(view);
  assert.ok(find(view(), "Button", (props) => props.label === "Pico 2 W · Rev. 2"));
  compose(view, "원래 링크로 새 질문");
  assert.equal(questions.at(-1).modelAlias, "Pico 2 W");
  assert.equal(questions.at(-1).sessionId, undefined);
});

test("an inferred alias is checked when opening a cited edition and cannot silently broaden on failure", async (t) => {
  const { view, lookups, questions } = fixture(t, {}, () => ({ ...citedAnswer, resolvedModelAlias: "Pico 2 W" }));
  compose(view);
  await tick();
  const action = () => find(view(), "ChatMessageList").editionAction;
  action().onPress();
  assert.equal(lookups[0].modelAlias, "Pico 2 W");
  lookups[0].resolve(citedOverview);
  await tick();
  assert.match(action().error, /지금 질문할 수 없어요/);
  compose(view, "추가 질문");
  assert.equal(questions.at(-1).manualId, undefined);
  assert.equal(questions.at(-1).modelAlias, undefined);
});

test("a failed or obsolete cited edition check leaves the conversation intact and can be retried", async (t) => {
  const { view, lookups, questions } = fixture(t, {}, () => citedAnswer);
  compose(view);
  await tick();
  const action = () => find(view(), "ChatMessageList").editionAction;
  action().onPress();
  lookups[0].reject(new Error("network failure"));
  await tick();
  assert.match(action().error, /다시 시도/);
  assert.equal(find(view(), "ChatComposer").disabled, false);
  for (const [index, invalid] of [
    { ...citedOverview, id: "other" },
    { ...citedOverview, revisions: [] },
    { ...citedOverview, revisions: [{ ...citedOverview.revisions[0], aiStatus: "pending" }] },
    { ...citedOverview, aiStatus: "unavailable" }
  ].entries()) {
    action().onPress();
    lookups[index + 1].resolve(invalid);
    await tick();
    assert.match(action().error, /지금 질문할 수 없어요/);
    assert.equal(find(view(), "Button", (props) => props.label === "공용 설명서 · Rev. 2 · 영어 · 16쪽"), undefined);
  }
  const oldAction = action().onPress;
  compose(view, "새 질문");
  await tick();
  oldAction();
  assert.equal(lookups.length, 5);
  assert.equal(questions[1].manualId, undefined);
  assert.equal(questions[1].sessionToken, sessionToken);
  action().onPress();
  lookups[5].resolve(citedOverview);
  await tick();
  assert.equal(action(), undefined);
});

test("reset and linked navigation cancel an outstanding cited edition check", async (t) => {
  const { view, lookups, questions, navigate } = fixture(t, {}, () => citedAnswer);
  compose(view);
  await tick();
  find(view(), "ChatMessageList").editionAction.onPress();
  startNewConversation(view);
  assert.equal(lookups[0].signal.aborted, true);
  lookups[0].resolve(citedOverview);
  await tick();
  assert.equal(find(view(), "ChatMessageList").editionAction, undefined);
  compose(view, "새 대화의 질문");
  await tick();
  assert.equal(questions[1].sessionId, undefined);
  assert.equal(questions[1].revisionId, undefined);

  find(view(), "ChatMessageList").editionAction.onPress();
  navigate({ manualId: "other" });
  view();
  assert.equal(lookups[1].signal.aborted, true);
  lookups[1].resolve(citedOverview);
  lookups[2].resolve(overview("other", "새 설명서"));
  await tick();
  assert.ok(find(view(), "Button", (props) => props.label === "새 설명서"));
  compose(view);
  assert.equal(questions[2].manualId, "other");
  assert.equal(questions[2].revisionId, undefined);
  assert.equal(questions[2].sessionId, undefined);
});

test("a stale recent edition is checked before chat and recent records can be cleared", async (t) => {
  const recent = { manualId: "11111111-1111-1111-1111-111111111111", revisionId: "22222222-2222-2222-2222-222222222222", label: "예전 판본" };
  const { view, lookups, questions } = fixture(t, {}, undefined, chatPath, [recent]);
  view();
  await tick();
  const picker = () => find(find(view(), "ChatMessageList").header, "DeviceIntake");
  picker().onRecentManualSelect(picker().recentManuals[0]);
  assert.equal(find(view(), "ChatComposer"), undefined);
  lookups[0].resolve(overview(recent.manualId, "제품 설명서", []));
  await tick();
  assert.equal(find(view(), "ChatComposer"), undefined);
  assert.equal(questions.length, 0);
  find(view(), "Button", (props) => props.label === "설명서 선택 해제").onPress();
  picker().onClearRecentManuals();
  await tick();
  assert.deepEqual(picker().recentManuals, []);
});

const readyEditions = [
  { id: "korean", aiStatus: "ready", versionLabel: "Rev. 2", softwareVersion: "iOS 7.1", languageCode: "ko", pageCount: 12 },
  { id: "english", aiStatus: "ready", versionLabel: "Rev. 2", softwareVersion: "iOS 7.1", languageCode: "en", pageCount: 16 }
];

test("offers only the selected edition's topics and drafts without sending", async (t) => {
  const { view, lookups, questions } = fixture(t, { manualId: "a" });
  const header = () => find(view(), "ChatMessageList").header;
  const picker = () => find(header(), "DeviceIntake");
  view();
  lookups[0].resolve(overview("a", "공용 설명서", [
    { ...readyEditions[0], questionTopics: ["필터 교체"] },
    { ...readyEditions[1], questionTopics: ["전원 연결"] }
  ]));
  await tick();
  assert.equal(picker().questionTopics, undefined);
  find(view(), "Button", (props) => props.label === "판본 선택").onPress();
  find(header(), "Chip", (props) => props.label.includes("한국어")).onPress();
  assert.deepEqual(picker().questionTopics, ["필터 교체"]);
  picker().onTopicSelect("필터 교체");
  assert.equal(find(view(), "ChatComposer").value, "필터 교체에 대해 알려주세요.");
  assert.deepEqual(questions, []);
  find(header(), "Chip", (props) => props.label === "전체 판본").onPress();
  assert.equal(picker().questionTopics, undefined);
  assert.equal(find(view(), "ChatComposer").value, "");
  find(header(), "Chip", (props) => props.label.includes("영어")).onPress();
  picker().onTopicSelect("전원 연결");
  find(view(), "ChatComposer").onChangeText("전원 연결 순서는요?");
  find(header(), "Chip", (props) => props.label.includes("한국어")).onPress();
  assert.equal(find(view(), "ChatComposer").value, "전원 연결 순서는요?");
});

test("recent labels distinguish different language editions of a selected manual", async (t) => {
  const manualId = "11111111-1111-1111-1111-111111111111";
  const revisionId = "22222222-2222-2222-2222-222222222222";
  const { view, lookups, rememberedManuals } = fixture(t, { manualId, revisionId, modelAlias: "ALT-08" }, () => ({
    sessionId: "session", answer: "답변", answerStatus: "answered",
    citations: [{ manualId, revisionId, title: "공용 설명서", modelName: "ALT-08", versionLabel: "Rev. 2", softwareVersion: "iOS 7.1" }]
  }));
  view();
  lookups[0].resolve({ ...overview(manualId, "공용 설명서", [readyEditions[0], { ...readyEditions[1], id: revisionId }]), matchedModelName: "ALT-08" });
  await tick();
  compose(view);
  await tick();
  assert.equal(rememberedManuals[0].label, "ALT-08 · Rev. 2 · iOS 7.1 · 영어 · 16쪽");
});

test("chooses a ready edition before the first send without changing the draft or verified model", async (t) => {
  const { view, lookups, questions } = fixture(t, { manualId: "a", modelAlias: "alt-08" }, () => ({
    sessionId: "session", sessionToken, answer: "답변", citations: []
  }));
  view();
  lookups[0].resolve({ ...overview("a", "공용 설명서", [
    ...readyEditions, { id: "pending", aiStatus: "pending", versionLabel: "Rev. 3" }
  ]), matchedModelName: "ALT-08" });
  await tick();

  const header = () => find(view(), "ChatMessageList").header;
  const choice = (label) => find(header(), "Chip", (props) => props.label === label);
  const composer = () => find(view(), "ChatComposer");
  composer().onChangeText("검색어를 입력했어요");
  find(view(), "View", (props) => props.onLayout).onLayout({ nativeEvent: { layout: { height: 350 } } });
  const disclosure = find(header(), "Button", (props) => props.label === "판본 선택");
  assert.equal(disclosure["aria-expanded"], false);
  disclosure.onPress();
  assert.equal(find(header(), "Button", (props) => props.label === "판본 선택")["aria-expanded"], true);
  assert.ok(choice("전체 판본").active);
  const korean = "Rev. 2 · iOS 7.1 · 한국어 · 12쪽";
  const english = "Rev. 2 · iOS 7.1 · 영어 · 16쪽";
  assert.ok(choice(korean));
  assert.ok(choice(english));
  assert.equal(choice("Rev. 3"), undefined);
  assert.equal(find(header(), "ChatComposer"), undefined);

  choice(korean).onPress();
  assert.ok(choice(korean).active);
  choice("전체 판본").onPress();
  assert.ok(choice("전체 판본").active);
  choice(english).onPress();
  const stalePick = choice(korean).onPress;
  assert.ok(choice(english).active);
  assert.equal(composer().value, "검색어를 입력했어요");
  assert.equal(questions.length, 0);
  assert.equal(lookups.length, 1);

  composer().onSend();
  await tick();
  assert.equal(find(header(), "Button", (props) => props.label === "판본 변경"), undefined);
  stalePick();
  compose(view, "후속 질문");
  await tick();
  startNewConversation(view, header);
  assert.ok(find(header(), "Button", (props) => props.label === "판본 변경"));
  compose(view, "새 질문");
  assert.deepEqual(questions.map(({ question, manualId, modelAlias, revisionId, sessionId }) =>
    [question, manualId, modelAlias, revisionId, sessionId]), [
    ["검색어를 입력했어요", "a", "ALT-08", "english", undefined],
    ["후속 질문", "a", "ALT-08", "english", "session"],
    ["새 질문", "a", "ALT-08", "english", undefined]
  ]);
});

test("keeps all editions as the default and honors single ready editions and pinned links", async (t) => {
  const { view, lookups, questions, navigate } = fixture(t, { manualId: "a" });
  view();
  lookups[0].resolve(overview("a", "공용 설명서", readyEditions));
  await tick();
  assert.ok(find(view(), "Button", (props) => props.label === "판본 선택"));
  compose(view);
  assert.equal(questions[0].revisionId, undefined);

  navigate({ manualId: "b" });
  view();
  lookups[1].resolve(overview("b", "단일 판본", [readyEditions[0]]));
  await tick();
  assert.equal(find(view(), "Button", (props) => props.label === "판본 선택"), undefined);
  compose(view);
  assert.equal(questions[1].manualId, "b");
  assert.equal(questions[1].revisionId, undefined);

  navigate({ manualId: "a", revisionId: "korean" });
  view();
  lookups[2].resolve(overview("a", "공용 설명서", readyEditions));
  await tick();
  assert.equal(find(view(), "Button", (props) => props.label === "판본 선택"), undefined);
  compose(view);
  assert.equal(questions[2].revisionId, "korean");
});

test("a cited detail opens only the requested edition and never substitutes another", async (t) => {
  const { lookups, routes, view, navigate } = fixture(t, { id: "a", revisionId: "english", returnTo: "chat" }, undefined, detailPath);
  view();
  lookups[0].resolve({ ...overview("a", "공용 설명서", readyEditions), category: { name: "프린터" } });
  await tick();
  const screen = view();
  const button = (label) => find(screen, "Button", (props) => props.label === label);
  assert.equal(button("이 설명서로 AI 질문"), undefined);
  assert.deepEqual(find(screen, "ManualSaveButton").manual, {
    manualId: "a", modelAlias: undefined, revisionId: "english", label: "공용 설명서 · Rev. 2 · iOS 7.1 · 영어 · 16쪽"
  });
  button("이 판본으로 AI 질문").onPress();
  assert.equal(routes[0].params.revisionId, "english");
  navigate({ id: "a", revisionId: "missing", returnTo: "chat" });
  assert.equal(find(view(), "ManualSaveButton"), undefined);
  assert.equal(find(view(), "Button", (props) => props.label.includes("AI 질문")), undefined);
  find(view(), "Button", (props) => props.label === "전체 판본 보기").onPress();
  assert.ok(find(view(), "Button", (props) => props.label === "이 설명서로 AI 질문"));
  button("채팅으로 돌아가기").onPress();
  assert.equal(routes[1], "/chat");
  find(view(), "Button", ({ accessibilityLabel }) => accessibilityLabel?.includes("한국어") && accessibilityLabel.endsWith("판본 상세")).onPress();
  assert.equal(find(view(), "ManualSaveButton").manual.revisionId, "korean");
  navigate({ id: "a", revisionId: "korean", returnTo: "saved" });
  find(view(), "Button", ({ label }) => label === "저장 목록으로 돌아가기").onPress();
  assert.equal(routes[2], "/saved-manuals");
});

test("saving a confirmed single-model edition has the same identity from chat or an unscoped detail", async (t) => {
  const { view, lookups, navigate } = fixture(t, { id: "a", revisionId: "edition" }, undefined, detailPath);
  const detail = {
    ...overview("a", "프레스 설명서", [{ id: "edition", versionLabel: "1971년 개정판", aiStatus: "ready", singleModel: true }]),
    modelName: "SXCO-56", category: { name: "다림질 시스템" }
  };
  view();
  lookups[0].resolve(detail);
  await tick();
  const saved = () => find(view(), "ManualSaveButton").manual;
  const first = saved();
  navigate({ id: "a", revisionId: "edition", modelAlias: "SXCO-56", returnTo: "chat" });
  view();
  lookups[1].resolve({ ...detail, matchedModelName: "SXCO-56" });
  await tick();
  assert.deepEqual(saved(), first);
  navigate({ id: "a", revisionId: "edition", modelAlias: "SXCO-56", returnTo: "saved" });
  assert.equal(saved().revisionId, "edition");
});

test("distinguishes a shared edition saved for all models from the same edition saved for one model", async (t) => {
  const { lookups, view, navigate } = fixture(t, { id: "a", revisionId: "r1" }, undefined, detailPath);
  const product = {
    ...overview("a", "Pico 2 사용 안내", [{ id: "r1", aiStatus: "ready", versionLabel: "v2" }]),
    category: { name: "확장 보드" }, modelName: "Raspberry Pi Pico 2", modelOptions: ["Pico 2", "Pico 2 W"]
  };
  view();
  lookups[0].resolve(product);
  await tick();
  const all = find(view(), "ManualSaveButton").manual;
  assert.equal(all.label, "Raspberry Pi Pico 2 · 전체 모델 · v2");
  assert.equal(all.modelAlias, undefined);
  navigate({ id: "a", revisionId: "r1", modelAlias: "Raspberry Pi Pico 2" });
  view();
  lookups[1].resolve({ ...product, matchedModelName: "Raspberry Pi Pico 2" });
  await tick();
  const selected = find(view(), "ManualSaveButton").manual;
  assert.equal(selected.label, "Raspberry Pi Pico 2 · v2");
  assert.equal(selected.modelAlias, "Raspberry Pi Pico 2");
});

test("detail distinguishes editions with identical metadata in actions and saved labels", async (t) => {
  const { lookups, view } = fixture(t, { id: "a" }, undefined, detailPath);
  view();
  const editions = [readyEditions[0], { ...readyEditions[0], id: "second" }];
  lookups[0].resolve({ ...overview("a", "공용 설명서", editions), category: { name: "프린터" } });
  await tick();
  const button = (pattern) => find(view(), "Button", ({ accessibilityLabel }) => pattern.test(accessibilityLabel));
  assert.ok(button(/판본 1 판본 상세$/u));
  button(/판본 2 판본 상세$/u).onPress();
  const saved = find(view(), "ManualSaveButton").manual;
  assert.equal(saved.revisionId, "second");
  assert.match(saved.label, /판본 2$/u);
  assert.ok(button(/판본 2 판본으로 AI 질문$/u));
});

test("detail displays the confirmed model and keeps it on both chat links", async (t) => {
  const { lookups, routes, view } = fixture(t, { id: "a", modelAlias: "  alt-08  " }, undefined, detailPath);
  view();
  assert.equal(lookups[0].modelAlias, "alt-08");
  lookups[0].resolve({
    ...overview("a", "공용 설명서", [
      { id: "edition", aiStatus: "ready", versionLabel: "v2" },
      { id: "pending", aiStatus: "pending", versionLabel: "v3" }
    ]),
    modelName: "대표 모델", matchedModelName: "ALT-08", category: { name: "프린터" }
  });
  await tick();

  const screen = view();
  assert.ok(find(screen, "Text", (props) => props.accessibilityRole === "header" && props.children === "ALT-08"));
  assert.equal(find(screen, "Button", (props) => props.label === "적용 모델 변경"), undefined);
  find(screen, "Button", (props) => props.label === "이 설명서로 AI 질문").onPress();
  find(screen, "Button", (props) => props.accessibilityLabel === "v2 판본으로 AI 질문").onPress();
  assert.equal(find(screen, "Button", (props) => props.accessibilityLabel === "v3 판본으로 AI 질문"), undefined);
  assert.deepEqual(routes, [
    { pathname: "/chat", params: { manualId: "a", modelAlias: "ALT-08" } },
    { pathname: "/chat", params: { manualId: "a", revisionId: "edition", modelAlias: "ALT-08" } }
  ]);
});

test("detail selects and clears a model while both chat buttons follow the confirmed scope", async (t) => {
  const { lookups, routes, view } = fixture(t, { id: "a" }, undefined, detailPath);
  const editions = [
    { id: "compact", aiStatus: "ready", versionLabel: "Compact V2" },
    { id: "standard", aiStatus: "ready", versionLabel: "Standard V1" }
  ];
  const detail = {
    ...overview("a", "공용 설명서", editions),
    modelName: "기본 모델", category: { name: "프린터" }, modelOptions: ["ALT-08", "ALT-09"]
  };
  const button = (label) => find(view(), "Button", (props) => props.label === label);
  const editionButton = (label) => find(view(), "Button", (props) => props.accessibilityLabel === `${label} 판본으로 AI 질문`);
  const chip = (label) => find(view(), "Chip", (props) => props.label === label);

  view();
  lookups[0].resolve(detail);
  await tick();
  assert.equal(button("적용 모델 선택")["aria-expanded"], false);
  button("적용 모델 선택").onPress();
  assert.equal(button("적용 모델 선택")["aria-expanded"], true);
  assert.equal(chip("전체 모델").active, true);
  assert.equal(chip("ALT-09").active, false);
  chip("ALT-09").onPress();
  assert.equal(button("이 설명서로 AI 질문"), undefined);
  assert.deepEqual([lookups[1].id, lookups[1].modelAlias], ["a", "ALT-09"]);

  lookups[1].resolve({ ...detail, matchedModelName: "alt-09", revisions: [editions[0]] });
  await tick();
  button("이 설명서로 AI 질문").onPress();
  editionButton("Compact V2").onPress();
  assert.equal(editionButton("Standard V1"), undefined);
  button("적용 모델 변경").onPress();
  assert.equal(chip("ALT-09").active, true);
  assert.equal(chip("ALT-08").active, false);
  chip("전체 모델").onPress();
  assert.equal(editionButton("Compact V2"), undefined);
  assert.deepEqual([lookups[2].id, lookups[2].modelAlias], ["a", undefined]);

  lookups[2].resolve(detail);
  await tick();
  editionButton("Standard V1").onPress();
  assert.deepEqual(routes, [
    { pathname: "/chat", params: { manualId: "a", modelAlias: "alt-09" } },
    { pathname: "/chat", params: { manualId: "a", revisionId: "compact", modelAlias: "alt-09" } },
    { pathname: "/chat", params: { manualId: "a", revisionId: "standard", modelAlias: undefined } }
  ]);
});

test("a failed scoped detail can return to all models without losing the manual id", async (t) => {
  const { ApiError, lookups, view } = fixture(t, { id: "a", modelAlias: "OLD-01" }, undefined, detailPath);
  const button = (label) => find(view(), "Button", (props) => props.label === label);

  view();
  lookups[0].reject(new ApiError(503));
  await tick();
  button("다시 시도").onPress();
  view();
  assert.equal(lookups[1].modelAlias, "OLD-01");
  lookups[1].reject(new ApiError(404));
  await tick();

  assert.equal(button("이 설명서로 AI 질문"), undefined);
  button("전체 모델 보기").onPress();
  view();
  assert.deepEqual([lookups[2].id, lookups[2].modelAlias], ["a", undefined]);
});

test("detail with a duplicate alias stops before loading an overview", (t) => {
  const { lookups, view } = fixture(t, { id: "a", modelAlias: ["ALT-08", "ALT-09"] }, undefined, detailPath);
  assert.ok(find(view(), "EmptyState", (props) => props.title === "설명서를 찾을 수 없어요"));
  assert.equal(lookups.length, 0);
});

test("a detail link with no back history opens the catalogue search", (t) => {
  const { routes, view } = fixture(t, { id: "a" }, undefined, detailPath);
  find(view(), "Button", (props) => props.label === "검색으로").onPress();
  assert.deepEqual(routes, ["/search"]);
});

test("retains the first capability across clarification and follow-up, and clears it on reset or navigation", async (t) => {
  const { lookups, questions, view, navigate } = fixture(t, {}, (_request, turn) => ({
    sessionId: "session",
    ...(turn === 1 && { sessionToken, clarification: { options: [manualOption] } }),
    ...(turn === 4 && { sessionToken: "new-capability" }),
    answer: "답변",
    citations: []
  }));

  compose(view);
  await tick();
  pickRevision(view);
  await tick();
  compose(view, "다른 질문");
  await tick();
  assert.deepEqual(questions.map(({ sessionId, sessionToken, revisionId }) => [sessionId, sessionToken, revisionId]), [
    [undefined, undefined, undefined], ["session", sessionToken, "ready"], ["session", sessionToken, "ready"]
  ]);
  assert.doesNotMatch(JSON.stringify(find(view(), "ChatMessageList").messages), /fixture-capability/);

  startNewConversation(view);
  compose(view);
  await tick();
  navigate({ manualId: "b" });
  view();
  lookups[0].resolve(overview("b", "새 설명서"));
  await tick();
  compose(view);
  assert.deepEqual(questions.slice(3).map(({ sessionId, sessionToken, manualId }) => [sessionId, sessionToken, manualId]), [
    [undefined, undefined, undefined], [undefined, undefined, "b"]
  ]);
});

test("a denied clarification removes retry controls and requires an explicit new conversation", async (t) => {
  const { questions, view } = fixture(t, {}, (_request, turn, ApiError) => {
    if (turn === 2) throw new ApiError(503);
    if (turn === 3) throw new ApiError(404);
    return { sessionId: "session", sessionToken, answer: "답변", citations: [], clarification: { options: [manualOption] } };
  });

  compose(view);
  await tick();
  pickRevision(view);
  await tick();
  assert.equal(find(view(), "ChatMessageList").messages.at(-1).clarificationFailed, true);
  const list = find(view(), "ChatMessageList");
  const clarification = list.messages.at(-1);
  find(view(), "ChatComposer").onChangeText("보내지 않을 질문");
  const staleSend = find(view(), "ChatComposer").onSend;
  pickRevision(view);
  await tick();
  const denied = find(view(), "ChatMessageList").messages.at(-1);
  assert.match(denied.text, /새 대화/);
  assert.equal(denied.clarification, undefined);
  assert.equal(denied.clarificationFailed, undefined);
  assert.equal(find(view(), "ChatComposer"), undefined);
  assert.deepEqual(questions.slice(1).map((question) => question.sessionToken), [sessionToken, sessionToken]);

  list.onClarificationSelect(clarification.id, manualOption);
  staleSend();
  assert.equal(questions.length, 3);
  find(view(), "Button", (props) => props.label === "새 대화").onPress();
  compose(view);
  assert.equal(questions.length, 4);
  assert.equal(questions[3].sessionId, undefined);
  assert.equal(questions[3].sessionToken, undefined);
});

test("a denied follow-up on a legacy conversation shows new chat guidance", async (t) => {
  const { questions, view } = fixture(t, {}, (_request, turn, ApiError) => {
    if (turn === 3) throw new ApiError(404);
    return { sessionId: "legacy", answer: "답변", citations: [] };
  });

  compose(view);
  await tick();
  compose(view, "이전 서버의 후속 질문");
  await tick();
  assert.equal(find(view(), "ChatMessageList").messages.at(-1).text, "답변");
  compose(view, "업데이트 후 후속 질문");
  await tick();
  assert.equal(questions[2].sessionId, "legacy");
  assert.equal(questions[2].sessionToken, undefined);
  assert.match(find(view(), "ChatMessageList").messages.at(-1).text, /새 대화/);
  assert.equal(find(view(), "ChatComposer"), undefined);
});

test("rate-limited initial questions wait for an explicit retry and keep one user message", async (t) => {
  const { questions, view } = fixture(t, {}, (_request, turn, ApiError) => {
    if (turn < 3) throw new ApiError(429, turn === 1 ? 12 : 3);
    return { sessionId: "session", sessionToken, answer: "답변", citations: [] };
  });

  compose(view, "설명서에서 찾을 질문");
  await tick();
  const retry = () => find(view(), "Button", (props) => props.label === "다시 시도");
  const waitNotice = () => find(view(), "Text", (props) => props.accessibilityLiveRegion === "polite");
  assert.match(waitNotice().children, /12초/);
  assert.equal(questions.length, 1);
  assert.equal(find(view(), "ChatComposer"), undefined);

  retry().onPress();
  await tick();
  assert.match(waitNotice().children, /3초/);
  retry().onPress();
  await tick();
  assert.equal(retry(), undefined);
  assert.ok(find(view(), "ChatComposer"));
  assert.deepEqual(questions.map(({ question, sessionId }) => [question, sessionId]), [
    ["설명서에서 찾을 질문", undefined], ["설명서에서 찾을 질문", undefined], ["설명서에서 찾을 질문", undefined]
  ]);
  const messages = find(view(), "ChatMessageList").messages;
  assert.deepEqual(messages.map(({ role, text }) => [role, text]), [["user", "설명서에서 찾을 질문"], ["assistant", "답변"]]);
});

test("rate-limited clarification and follow-up retries keep the original scope and capability", async (t) => {
  const { questions, view } = fixture(t, {}, (_request, turn, ApiError) => {
    if (turn === 2 || turn === 4) throw new ApiError(429);
    return {
      sessionId: "session",
      ...(turn === 1 && { sessionToken, clarification: { options: [manualOption] } }),
      answer: "답변",
      citations: []
    };
  });

  compose(view, "처음 질문");
  await tick();
  pickRevision(view);
  await tick();
  assert.equal(questions.length, 2);
  assert.match(find(view(), "Text", (props) => props.accessibilityLiveRegion === "polite").children, /잠시 후/);
  assert.equal(find(view(), "ChatMessageList").onClarificationSelect, undefined);
  find(view(), "Button", (props) => props.label === "선택한 판본으로 다시 시도").onPress();
  await tick();

  compose(view, "후속 질문");
  await tick();
  assert.equal(questions.length, 4);
  find(view(), "Button", (props) => props.label === "다시 시도").onPress();
  await tick();

  assert.deepEqual(questions.slice(1).map(({ question, sessionId, sessionToken, revisionId }) => [question, sessionId, sessionToken, revisionId]), [
    ["처음 질문", "session", sessionToken, "ready"], ["처음 질문", "session", sessionToken, "ready"],
    ["후속 질문", "session", sessionToken, "ready"], ["후속 질문", "session", sessionToken, "ready"]
  ]);
  assert.deepEqual(find(view(), "ChatMessageList").messages.filter(({ role }) => role === "user").map(({ text }) => text), ["처음 질문", "후속 질문"]);
});

const noEvidence = { sessionId: "session", answer: "설명서에서 근거를 찾지 못했어요.", citations: [], answerStatus: "insufficient_evidence" };

test("offers manual intake from unscoped misses and clarification choices without sending the question or session to the form", async (t) => {
  const { view, questions, routes } = fixture(t, {}, (_request, turn, ApiError) => {
    if (turn === 2) return { ...noEvidence, clarification: { options: [manualOption] } };
    if (turn === 3) throw new ApiError(429);
    return { ...noEvidence, sessionToken };
  });
  const requestAction = () => find(view(), "ChatMessageList").onRequestManual;

  assert.equal(requestAction(), undefined);
  compose(view, "접수 양식에 전달하지 않을 질문");
  assert.equal(requestAction(), undefined);
  await tick();
  requestAction()();
  assert.deepEqual(routes, [{ pathname: "/manual-request", params: { returnTo: "chat" } }]);

  compose(view, "판본을 확인해 주세요");
  await tick();
  requestAction()();
  assert.deepEqual(routes, [
    { pathname: "/manual-request", params: { returnTo: "chat" } },
    { pathname: "/manual-request", params: { returnTo: "chat" } }
  ]);
  pickRevision(view);
  await tick();
  assert.equal(requestAction(), undefined);
  find(view(), "Button", (props) => props.label === "선택한 판본으로 다시 시도").onPress();
  await tick();
  assert.equal(requestAction(), undefined);
  assert.equal(questions.at(-1).revisionId, "ready");
  assert.equal(questions.at(-1).sessionToken, sessionToken);
});

test("opens saved manuals from the initial chat without submitting a question", (t) => {
  const { view, questions, routes } = fixture(t, {});
  const picker = find(find(view(), "ChatMessageList").header, "DeviceIntake");
  picker.onOpenSavedManuals();
  assert.deepEqual(routes, ["/saved-manuals"]);
  assert.deepEqual(questions, []);
});

test("offers deletion before a new conversation discards the current session token", async (t) => {
  const { view, deletions, questions } = fixture(t, {}, () => ({ ...noEvidence, sessionToken }));
  const button = (label) => find(view(), "Button", (props) => props.label === label);
  compose(view);
  await tick();
  button("새 대화").onPress();
  assert.ok(button("새 대화 시작"));
  button("취소").onPress();
  compose(view, "기존 대화의 후속 질문");
  await tick();
  assert.equal(questions.at(-1).sessionToken, sessionToken);
  button("새 대화").onPress();
  button("대화 삭제").onPress();
  assert.ok(button("서버에서 삭제"));
  button("취소").onPress();
  button("새 대화").onPress();
  button("새 대화 시작").onPress();
  assert.equal(deletions.length, 0);
  compose(view, "새 대화의 질문");
  assert.equal(questions.at(-1).sessionId, undefined);
  assert.equal(questions.at(-1).sessionToken, undefined);
  await tick();
});

test("deletes a conversation only after confirmation and preserves it on failure", async (t) => {
  const { view, deletions, questions } = fixture(t, {}, () => ({ ...noEvidence, sessionToken }));
  const button = (label) => find(view(), "Button", (props) => props.label === label);
  assert.equal(button("대화 삭제"), undefined);
  compose(view);
  await tick();
  button("대화 삭제").onPress();
  button("취소").onPress();
  assert.equal(deletions.length, 0);
  assert.equal(find(view(), "ChatMessageList").messages.length, 2);
  button("대화 삭제").onPress();
  const confirm = button("서버에서 삭제").onPress;
  confirm();
  confirm();
  assert.equal(deletions.length, 1);
  assert.equal(deletions[0].id, "session");
  assert.equal(deletions[0].token, sessionToken);
  assert.equal(button("취소").disabled, true);
  deletions[0].reject(new Error("network"));
  await tick();
  button("취소").onPress();
  assert.equal(find(view(), "ChatMessageList").messages.length, 2);
  button("대화 삭제").onPress();
  button("서버에서 삭제").onPress();
  deletions[1].resolve();
  await tick();
  assert.equal(find(view(), "ChatMessageList").messages.length, 0);
  assert.equal(button("대화 삭제"), undefined);
  compose(view);
  assert.equal(questions.at(-1).sessionId, undefined);
});

test("external AI is opt-in per conversation and withdrawal applies to the next question", async (t) => {
  const { view, questions } = fixture(t, {}, undefined, chatPath, [], true);
  const action = (label) => find(find(view(), "ChatMessageList").header, "Button", (props) => props.label === label);
  view();
  await tick();
  compose(view);
  await tick();
  assert.equal(questions[0].externalAiConsent, undefined);
  action("Gemini 전송에 동의").onPress();
  compose(view);
  await tick();
  assert.equal(questions[1].externalAiConsent, true);
  action("동의 철회").onPress();
  compose(view);
  await tick();
  assert.equal(questions[2].externalAiConsent, undefined);
  action("Gemini 전송에 동의").onPress();
  action("새 대화").onPress();
  compose(view);
  assert.equal(questions[3].externalAiConsent, undefined);
});

test("waits for a product in selection-only categories and preserves the draft across selection", async (t) => {
  const { view, questions, lookups } = fixture(t, {});
  const picker = () => find(find(view(), "ChatMessageList").header, "DeviceIntake");
  const composer = () => find(view(), "ChatComposer");
  const category = { id: "water", name: "워터 디스펜서", aiReadyCount: 1, selectionOnlyCount: 1, children: [] };
  picker().setFilter({ category, query: "", offset: 0 });
  compose(view, "센서에서 정확히 10cm일 때 펌프는 켜지나요?");
  assert.equal(questions.length, 0);
  assert.equal(composer().disabled, true);
  assert.equal(composer().busyLabel, "제품을 선택한 뒤 질문해 주세요.");
  picker().onManualSelect({ id: "a", modelName: "급수기" });
  view();
  lookups[0].resolve(overview("a", "급수기"));
  await tick();
  assert.equal(composer().value, "센서에서 정확히 10cm일 때 펌프는 켜지나요?");
  assert.equal(composer().disabled, false);
  composer().onSend();
  assert.equal(questions[0].manualId, "a");
  assert.equal(questions[0].categoryId, undefined);
});

test("keeps a typed question when choosing a model and edition from a mixed category", async (t) => {
  const { view, questions, lookups } = fixture(t, {});
  const picker = () => find(find(view(), "ChatMessageList").header, "DeviceIntake");
  const composer = () => find(view(), "ChatComposer");
  const category = { id: "vacuum", name: "진공 청소기", aiReadyCount: 2, selectionOnlyCount: 1, children: [] };
  picker().setFilter({ category, query: "", offset: 0 });
  const question = "필터를 어떻게 교체하나요?";
  composer().onChangeText(question);
  assert.equal(composer().disabled, false);
  picker().onManualSelect({ id: "b", matchedModelName: "alt-08", requiresExplicitSelection: true });
  view();
  lookups[0].resolve({
    ...overview("b", "공용 설명서", [
      { id: "r1", aiStatus: "ready", versionLabel: "v1" },
      { id: "r2", aiStatus: "ready", versionLabel: "v2" }
    ]),
    matchedModelName: "ALT-08"
  });
  await tick();
  assert.equal(composer().value, question);
  find(view(), "View", (props) => props.onLayout).onLayout({ nativeEvent: { layout: { height: 350 } } });
  find(find(view(), "ChatMessageList").header, "Button", (props) => props.label === "판본 선택").onPress();
  find(find(view(), "ChatMessageList").header, "Chip", (props) => props.label === "v2").onPress();
  assert.equal(questions.length, 0);
  composer().onSend();
  const [request] = questions;
  assert.equal(request.question, question);
  assert.equal(request.manualId, "b");
  assert.equal(request.modelAlias, "ALT-08");
  assert.equal(request.revisionId, "r2");
  assert.equal(request.categoryId, undefined);
});

test("keeps the selected category for questions and requests until the user clears it", async (t) => {
  const { view, questions, routes } = fixture(t, {}, () => noEvidence);
  const picker = () => find(find(view(), "ChatMessageList").header, "DeviceIntake");
  const category = { id: "freezer", name: "냉동고" };
  picker().setFilter({ query: "MODEL-A1", category, offset: 0 });
  picker().onIssueSelect("사용 방법");
  assert.equal(find(view(), "ChatComposer").value, "냉동고에서 사용 방법");
  compose(view, "어디에 보관하나요?");
  await tick();
  compose(view, "해동은 어떻게 하나요?");
  await tick();
  assert.deepEqual(questions.map((request) => request.categoryId), ["freezer", "freezer"]);
  find(view(), "ChatMessageList").onRequestManual();
  assert.deepEqual(routes[0].params, { returnTo: "chat", productName: "냉동고", modelName: "MODEL-A1" });
  find(view(), "Button", (props) => props.accessibilityLabel === "냉동고 질문 대상 해제").onPress();
  assert.equal(picker().filter.category, undefined);
  compose(view, "사용 방법");
  assert.equal(questions.at(-1).categoryId, undefined);
});

test("starts a request from the device lookup with only its safe editable search text", (t) => {
  const { view, questions, routes } = fixture(t, {});
  const picker = find(find(view(), "ChatMessageList").header, "DeviceIntake");
  picker.onRequestManual("  MODEL\n42  ");
  assert.deepEqual(routes, [{ pathname: "/manual-request", params: { returnTo: "chat", productName: "MODEL 42" } }]);
  picker.onRequestManual("MW-407X", "전자렌지");
  assert.deepEqual(routes[1], {
    pathname: "/manual-request", params: { returnTo: "chat", productName: "전자렌지", modelName: "MW-407X" }
  });
  assert.deepEqual(questions, []);
});

test("does not offer manual intake for a known manual even with insufficient evidence", async (t) => {
  const { lookups, view } = fixture(t, { manualId: "a" }, () => noEvidence);
  view();
  lookups[0].resolve(overview("a", "등록된 설명서"));
  await tick();
  compose(view);
  await tick();
  assert.equal(find(view(), "ChatMessageList").onRequestManual, undefined);
});
