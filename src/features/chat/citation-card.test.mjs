import assert from "node:assert/strict";
import { createRequire, Module } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const listPath = require.resolve("./ChatMessageList.tsx");
const linkPath = require.resolve("../../lib/useManualLink.ts");
const buttonPath = require.resolve("../../components/ui/Button.tsx");
const excerpt = "전원 버튼을 3초간 누르세요.\n\n표시등이 켜지면 손을 떼세요.";
const attribution = {
  creator: "Fixture Author",
  licenseName: "CC BY-SA 4.0",
  licenseUrl: "https://example.test/license"
};
const citation = {
  chunkId: "chunk-id",
  manualId: "manual-id",
  title: "Fixture 설명서",
  manufacturerName: "Fixture",
  modelName: "QA-101",
  categoryName: "가전",
  categorySlugPath: "appliances",
  pageStart: 7,
  pageEnd: 8,
  sectionTitle: "전원 켜기",
  sectionUrl: null,
  sourceUrl: "https://example.test/manual",
  pdfUrl: "https://example.test/manual.pdf?lang=ko",
  pdfPageUrl: "https://example.test/manual.pdf?lang=ko#page=7",
  score: 20,
  excerpt,
  attribution
};

function assistantMessage(citations, answerStatus = "answered") {
  return { id: "answer", role: "assistant", text: "질문에 대한 답변", answerStatus, citations };
}

function fixture(t) {
  const state = [];
  const opened = [];
  const scrolls = [];
  let focus;
  let cursor = 0;

  function element(type, props) {
    if (typeof type === "function") return type(props);
    if (type === "ScrollView") props.ref.current = {
      scrollTo: (options) => scrolls.push(options),
      scrollToEnd: (options) => scrolls.push(options)
    };
    return { type, props };
  }

  const load = Module._load;
  t.mock.method(Module, "_load", function (name, ...args) {
    if (name === "expo-router") return { useFocusEffect(callback) { focus = callback; } };
    if (name === "react") return {
      useCallback: (callback) => callback,
      useRef(initial) {
        return state[cursor++] ??= { current: initial };
      },
      useState(initial) {
        const index = cursor++;
        if (index >= state.length) state[index] = initial;
        return [state[index], (update) => {
          state[index] = typeof update === "function" ? update(state[index]) : update;
        }];
      }
    };
    if (name === "react/jsx-runtime") return { jsx: element, jsxs: element };
    if (name === "react-native") return {
      ActivityIndicator: "ActivityIndicator",
      Linking: { openURL: async (url) => opened.push(url) },
      Platform: { select: (options) => options.default },
      Pressable: "Pressable",
      ScrollView: "ScrollView",
      StyleSheet: { create: (style) => style },
      View: "View"
    };
    if (name === "@/components/ui") return { Button: require(buttonPath).Button, Card: "Card", Icon: "Icon", Text: "Text" };
    if (name === "@/components/ManualSourceCredit") return { ManualSourceCredit: "ManualSourceCredit" };
    if (name === "./AnswerReport") return { AnswerReport: "AnswerReport" };
    if (name === "@/theme/ThemeProvider") return {
      createThemedStyles: (create) => () => create({}),
      useThemeColors: () => ({})
    };
    if (args[0]?.filename === buttonPath && name === "./Text") return { Text: "Text" };
    if (args[0]?.filename === buttonPath && name === "./Icon") return { Icon: "Icon" };
    return load.call(this, name, ...args);
  });

  delete require.cache[listPath];
  delete require.cache[linkPath];
  delete require.cache[buttonPath];
  t.after(() => {
    delete require.cache[listPath];
    delete require.cache[linkPath];
    delete require.cache[buttonPath];
  });
  const { ChatMessageList } = require(listPath);

  return {
    opened,
    scrolls,
    focus: () => focus(),
    render(messages, isSending = false, header, editionAction, onReportAnswer, onOpenManual) {
      cursor = 0;
      return ChatMessageList({ header, messages, isSending, editionAction, onReportAnswer, onOpenManual });
    }
  };
}

function find(tree, type, predicate = () => true) {
  if (Array.isArray(tree)) return tree.map((child) => find(child, type, predicate)).find(Boolean);
  if (!tree?.props) return undefined;
  if (tree.type === type && predicate(tree.props)) return tree.props;
  return find(tree.props.children, type, predicate);
}

function findAll(tree, type) {
  if (Array.isArray(tree)) return tree.flatMap((child) => findAll(child, type));
  if (!tree?.props) return [];
  return [
    ...(tree.type === type ? [tree] : []),
    ...findAll(tree.props.children, type)
  ];
}

function button(tree, label) {
  return find(tree, "Pressable", (props) => props.accessibilityLabel === label);
}

test("opens the cited edition with its own model alias without opening an external link", (t) => {
  const { render, opened } = fixture(t);
  const edition = { ...citation, revisionId: "edition", versionLabel: "v2" };
  const messages = [
    { ...assistantMessage([edition]), resolvedModelAlias: "QA-102" },
    { ...assistantMessage([citation]), id: "later-answer" }
  ];
  const details = [];
  const view = render(messages, false, undefined, undefined, undefined, (...args) => details.push(args));
  button(view, "Fixture 설명서, v2, 설명서 상세 보기").onPress();
  assert.deepEqual(details, [[edition, "QA-102"]]);
  assert.deepEqual(opened, []);
  assert.equal(button(view, "Fixture 설명서, 설명서 상세 보기"), undefined);
});

test("report actions appear on persisted assistant answers with a session callback, including older turns", (t) => {
  const { render } = fixture(t);
  const messages = [
    { ...assistantMessage([]), id: "persisted", serverMessageId: "assistant-id" },
    { ...assistantMessage([]), id: "user", role: "user", serverMessageId: "user-id" },
    { ...assistantMessage([]), id: "local-error" }
  ];
  assert.equal(findAll(render(messages), "AnswerReport").length, 0);
  const onSubmit = () => {};
  const reports = findAll(render(messages, false, undefined, undefined, onSubmit), "AnswerReport");
  assert.equal(reports.length, 1);
  assert.equal(reports[0].props.messageId, "assistant-id");
  assert.equal(reports[0].props.onSubmit, onSubmit);
});

test("the cited edition action is offered once on the latest answer with accessible loading and retry states", (t) => {
  const { render } = fixture(t);
  const messages = [assistantMessage([citation]), { ...assistantMessage([citation]), id: "later-answer" }];
  let pressed = 0;
  const action = { onPress: () => pressed++, loading: false };
  let view = render(messages, false, undefined, action);
  assert.equal(findAll(view, "Pressable").filter(({ props }) => props.accessibilityLabel === "이 설명서로 계속 질문").length, 1);
  const latestText = findAll(render([messages[1]], false, undefined, action), "Text").map(({ props }) => props.children);
  assert.ok(latestText.indexOf("질문에 대한 답변") < latestText.indexOf("이 설명서로 계속 질문"));
  assert.ok(latestText.indexOf("이 설명서로 계속 질문") < latestText.indexOf("참고한 설명서"));
  button(view, "이 설명서로 계속 질문").onPress();
  assert.equal(pressed, 1);

  view = render(messages, false, undefined, { ...action, loading: true });
  assert.equal(button(view, "이 설명서로 계속 질문").accessibilityState.busy, true);
  assert.equal(button(view, "이 설명서로 계속 질문").disabled, true);
  assert.ok(find(view, "Text", (props) => props.accessibilityLiveRegion === "polite" && /판본을 확인 중/.test(props.children)));

  view = render(messages, false, undefined, { ...action, error: "판본을 확인하지 못했어요." });
  assert.ok(find(view, "Text", (props) => props.accessibilityLiveRegion === "polite" && props.children === "판본을 확인하지 못했어요."));
  button(view, "판본 다시 확인").onPress();
  assert.equal(pressed, 2);
  assert.equal(button(render(messages), "이 설명서로 계속 질문"), undefined);
});

test("returning from an edition restores the original position only in the same conversation", (t) => {
  const frame = [];
  globalThis.requestAnimationFrame = (callback) => frame.push(callback);
  t.after(() => { delete globalThis.requestAnimationFrame; });
  const { render, scrolls, focus } = fixture(t);
  const messages = [assistantMessage([{ ...citation, revisionId: "edition" }])];
  const view = render(messages, false, undefined, undefined, undefined, () => {});
  view.props.onScroll({ nativeEvent: { contentOffset: { y: 165 } } });
  button(view, "Fixture 설명서, 설명서 상세 보기").onPress();
  view.props.onScroll({ nativeEvent: { contentOffset: { y: 0 } } });
  focus();
  focus();
  assert.equal(frame.length, 1);
  frame.shift()();
  assert.deepEqual(scrolls, [{ y: 165, animated: false }]);
  button(view, "Fixture 설명서, 설명서 상세 보기").onPress();
  render([]);
  focus();
  assert.equal(frame.length, 0);
  assert.equal(scrolls.length, 1);
});

test("keeps the opened citation at the same viewport position after a width change", (t) => {
  const frame = [];
  globalThis.requestAnimationFrame = (callback) => frame.push(callback);
  t.after(() => { delete globalThis.requestAnimationFrame; });
  const { render, scrolls, focus } = fixture(t);
  const first = { ...citation, revisionId: "one", versionLabel: "v1" };
  const second = { ...citation, chunkId: "other", revisionId: "two", versionLabel: "v2" };
  const messages = [assistantMessage([first, second])];
  const opened = [];
  const view = render(messages, false, undefined, undefined, undefined, (item) => opened.push(item.revisionId));
  const content = {};
  view.props.ref.current.getInnerViewRef = () => content;
  const buttons = findAll(view, "Pressable").filter((item) => item.props.ref);
  let top = 900;
  for (const [index, item] of buttons.entries()) {
    item.props.ref.current = { measureLayout(parent, done) {
      assert.equal(parent, content);
      done(0, index === 0 ? 150 : top);
    } };
  }
  view.props.onScroll({ nativeEvent: { contentOffset: { y: 850 } } });
  button(view, "Fixture 설명서, v2, 설명서 상세 보기").onPress();
  assert.deepEqual(opened, ["two"]);
  top = 1200;
  focus();
  frame.shift()();
  frame.shift()();
  assert.deepEqual(scrolls, [{ y: 1150, animated: false }]);
});

test("a new answer scrolls to its first line only once, even when the evidence expands", (t) => {
  const { render, scrolls } = fixture(t);
  const question = { id: "question", role: "user", text: "사용 방법" };
  const messages = [question, assistantMessage([citation])];
  const view = render(messages);
  const answer = find(view, "View", (props) => typeof props.onLayout === "function");
  assert.ok(answer);
  view.props.onContentSizeChange();
  answer.onLayout({ nativeEvent: { layout: { y: 132, height: 770 } } });
  assert.deepEqual(scrolls, [{ y: 132, animated: true }]);
  answer.onLayout({ nativeEvent: { layout: { y: 132, height: 870 } } });
  view.props.onContentSizeChange();
  assert.equal(scrolls.length, 1);
});

test("product picker changes keep the scroll position until a chat turn", (t) => {
  const { render, scrolls } = fixture(t);
  const header = { type: "View", props: { children: "제품 선택" } };
  const firstView = render([], false, header);
  assert.equal(firstView.props.children[0], header);
  firstView.props.onContentSizeChange();
  render([], false, { ...header, props: { children: "검색 결과" } }).props.onContentSizeChange();
  assert.deepEqual(scrolls, []);

  render([{ id: "question", role: "user", text: "사용 방법" }], true).props.onContentSizeChange();
  render([], false, header).props.onContentSizeChange();
  render([], false, header).props.onContentSizeChange();
  assert.deepEqual(scrolls, [{ animated: true }, { y: 0, animated: false }]);
});

test("citation expands selectable text without scrolling the chat and collapses it again", (t) => {
  const { render, scrolls } = fixture(t);
  const messages = [assistantMessage([citation])];
  let view = render(messages);
  find(view, "View", (props) => props.onLayout).onLayout({ nativeEvent: { layout: { y: 48 } } });
  view.props.onContentSizeChange();

  assert.equal(button(view, "근거 발췌 보기")["aria-expanded"], false);
  assert.equal(find(view, "Text", (props) => props.children === excerpt), undefined);
  assert.deepEqual(find(view, "ManualSourceCredit").attribution, attribution);
  button(view, "근거 발췌 보기").onPress();

  view = render(messages);
  view.props.onContentSizeChange();
  assert.equal(button(view, "근거 발췌 접기")["aria-expanded"], true);
  assert.equal(find(view, "Text", (props) => props.children === excerpt).selectable, true);
  button(view, "근거 발췌 접기").onPress();

  view = render(messages);
  view.props.onContentSizeChange();
  assert.equal(button(view, "근거 발췌 보기")["aria-expanded"], false);
  assert.equal(find(view, "Text", (props) => props.children === excerpt), undefined);
  assert.deepEqual(scrolls, [{ y: 48, animated: true }]);

  assert.equal(button(view, "근거 발췌 보기").accessibilityActions[0].name, "expand");
  button(view, "근거 발췌 보기").onAccessibilityAction({ nativeEvent: { actionName: "expand" } });
  view = render(messages);
  assert.equal(button(view, "근거 발췌 접기")["aria-expanded"], true);
  assert.equal(button(view, "근거 발췌 접기").accessibilityActions[0].name, "collapse");
  button(view, "근거 발췌 접기").onAccessibilityAction({ nativeEvent: { actionName: "collapse" } });
  assert.equal(button(render(messages), "근거 발췌 보기")["aria-expanded"], false);

  render(messages, true).props.onContentSizeChange();
  render([...messages, { id: "follow-up", role: "user", text: "추가 질문" }], true).props.onContentSizeChange();
  assert.equal(scrolls.length, 3);
});

test("citation opens the positioned PDF and falls back to published PDF, section or source links", (t) => {
  const { opened, render } = fixture(t);
  const sectionUrl = "https://example.test/html#power-on";
  const cases = [
    [citation, "인용 쪽 PDF 열기", citation.pdfPageUrl],
    [{ ...citation, pdfEvidencePage: 8 }, "인용 쪽 PDF 열기", citation.pdfPageUrl],
    [{ ...citation, pdfPageUrl: undefined }, "근거 PDF 열기", citation.pdfUrl],
    [{ ...citation, pageStart: null, pageEnd: null, sectionUrl }, "인용 섹션 열기", sectionUrl],
    [{ ...citation, pdfPageUrl: "file:///manual.pdf", pdfUrl: null }, "설명서 출처 열기", citation.sourceUrl]
  ];

  for (const [item, label] of cases) {
    button(render([assistantMessage([item])]), label).onPress();
  }
  assert.deepEqual(opened, cases.map(([, , url]) => url));
});

test("citation labels the verified PDF page while preserving the full range and excerpt", (t) => {
  const { opened, render } = fixture(t);
  const pdfPageUrl = `${citation.pdfUrl}#page=8`;
  const messages = [assistantMessage([{ ...citation, pdfEvidencePage: 8, pdfPageUrl }])];
  const view = render(messages);

  assert.ok(find(view, "Text", (props) => props.children === "Fixture · QA-101"));
  assert.ok(find(view, "Text", (props) => props.children === "7–8쪽"));
  button(view, "PDF 8쪽 열기").onPress();
  assert.deepEqual(opened, [pdfPageUrl]);
  button(view, "근거 발췌 보기").onPress();
  assert.ok(find(render(messages), "Text", (props) => props.children === excerpt));
});

test("different sections on the same PDF page are identifiable before opening either excerpt", (t) => {
  const { render } = fixture(t);
  const first = { ...citation, revisionId: "edition", pageEnd: 7 };
  const second = { ...first, chunkId: "led", sectionTitle: " 표시등 ", excerpt: "초록색은 작동 중입니다." };
  const messages = [assistantMessage([first, second])];
  const view = render(messages);
  assert.equal(findAll(view, "Card").length, 1);
  const labels = findAll(view, "Text").map(({ props }) => props.children);
  assert.ok(labels.includes("7쪽 · 전원 켜기"));
  assert.ok(labels.includes("7쪽 · 표시등"));
  button(view, "근거 발췌 보기, Fixture 설명서, 근거 2, 7쪽 · 표시등").onPress();
  const expanded = render(messages);
  assert.ok(find(expanded, "Text", ({ children }) => children === second.excerpt));
  assert.equal(find(expanded, "Text", ({ children }) => children === first.excerpt), undefined);
});

test("interleaved citations share an edition card without losing individual destinations or edition labels", (t) => {
  const { opened, render } = fixture(t);
  const firstEdition = { ...citation, revisionId: "revision-first", versionLabel: "Rev. 01", pdfEvidencePage: 7 };
  const secondExcerpt = {
    ...firstEdition,
    chunkId: "first-section",
    pageStart: null,
    pageEnd: null,
    sectionTitle: "표시등",
    sectionUrl: "https://example.test/first#leds",
    excerpt: "초록 표시등은 작동 중임을 뜻합니다."
  };
  const otherManual = {
    ...secondExcerpt,
    manualId: "other-manual",
    chunkId: "other-section",
    title: "Other 설명서",
    sectionUrl: "https://example.test/other#leds",
    attribution: { ...attribution, creator: "Other Author" }
  };
  const otherEdition = {
    ...secondExcerpt,
    chunkId: "second-edition",
    revisionId: "revision-second",
    versionLabel: "Rev. 02",
    sectionUrl: "https://example.test/second#leds"
  };
  const messages = [assistantMessage([firstEdition, otherManual, secondExcerpt, otherEdition])];
  const tree = render(messages);
  const cards = findAll(tree, "Card");
  assert.deepEqual(cards.map((card) => find(card, "Text", (props) => props.accessibilityRole === "header").children),
    ["Fixture 설명서", "Other 설명서", "Fixture 설명서"]);
  assert.deepEqual(cards.map((card) => find(card, "ManualSourceCredit").attribution.creator),
    ["Fixture Author", "Other Author", "Fixture Author"]);
  assert.equal(findAll(tree, "ManualSourceCredit").length, 3);
  assert.ok(find(cards[0], "Text", (props) => props.children === "Fixture · QA-101 · Rev. 01"));
  assert.ok(find(cards[2], "Text", (props) => props.children === "Fixture · QA-101 · Rev. 02"));

  button(cards[0], "PDF 7쪽 열기, Fixture 설명서, Rev. 01, 근거 1, 7–8쪽 · 전원 켜기").onPress();
  button(cards[0], "인용 섹션 열기, Fixture 설명서, Rev. 01, 근거 3, 섹션 표시등").onPress();
  button(cards[1], "인용 섹션 열기, Other 설명서, Rev. 01, 근거 2, 섹션 표시등").onPress();
  button(cards[2], "인용 섹션 열기, Fixture 설명서, Rev. 02, 근거 4, 섹션 표시등").onPress();
  assert.deepEqual(opened, [firstEdition.pdfPageUrl, secondExcerpt.sectionUrl, otherManual.sectionUrl, otherEdition.sectionUrl]);

  button(cards[0], "근거 발췌 보기, Fixture 설명서, Rev. 01, 근거 3, 섹션 표시등").onPress();
  const updatedCards = findAll(render(messages), "Card");
  assert.ok(find(updatedCards[0], "Text", (props) => props.children === secondExcerpt.excerpt && props.selectable));
  assert.equal(find(updatedCards[1], "Text", (props) => props.children === secondExcerpt.excerpt), undefined);
});

test("older citations without an edition ID retain separate cards", (t) => {
  const { render } = fixture(t);
  const messages = [assistantMessage([citation, { ...citation, chunkId: "another-edition", versionLabel: "Rev. 02" }])];
  assert.equal(findAll(render(messages), "Card").length, 2);
});

test("empty excerpts and unavailable links hide their actions while credit remains", (t) => {
  const { opened, render } = fixture(t);
  const view = render([assistantMessage([{
    ...citation,
    excerpt: " \n\t ",
    pdfPageUrl: null,
    pdfUrl: null,
    sourceUrl: null
  }])]);

  assert.equal(find(view, "Pressable"), undefined);
  assert.deepEqual(find(view, "ManualSourceCredit").attribution, attribution);
  assert.deepEqual(opened, []);

  const noEvidence = render([assistantMessage([citation], "insufficient_evidence")]);
  assert.equal(find(noEvidence, "Card"), undefined);
});
