import assert from "node:assert/strict";
import { createRequire, Module } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);

test("support keeps the draft on failure, guards repeated taps and confirms a successful request", async (t) => {
  const state = [];
  let cursor = 0;
  const load = Module._load;
  const element = (type, props) => ({ type, props });
  t.mock.method(Module, "_load", function (name, ...args) {
    if (name === "react") return {
      useState(initial) {
        const index = cursor++;
        return [state[index] ??= initial, (value) => { state[index] = value; }];
      },
      useRef(initial) { return state[cursor++] ??= { current: initial }; }
    };
    if (name === "react/jsx-runtime") return { jsx: element, jsxs: element };
    if (name === "expo-router") return { useRouter: () => ({}) };
    if (name === "react-native") return {
      Keyboard: { dismiss() {} },
      Platform: { select: (options) => options.default },
      StyleSheet: { create: (styles) => styles }
    };
    if (name === "@/components/ui") return new Proxy({}, { get: (_, key) => key });
    if (name === "@/theme/responsive") return { useHydrated: () => true };
    return load.call(this, name, ...args);
  });
  const { default: SupportScreen } = require("../../../app/support.tsx");
  function find(label) {
    cursor = 0;
    function visit(node) {
      if (Array.isArray(node)) return node.map(visit).find(Boolean);
      if (!node?.props) return undefined;
      if (node.props.label === label || node.props.children === label) return node.props;
      return visit(node.props.children);
    }
    return visit(SupportScreen());
  }
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 429 }));
  const send = () => find("문의 보내기");
  assert.equal(send().disabled, true);
  find("제목 (필수)").onChangeText("  사용 문의  ");
  find("내용 (필수)").onChangeText("  검색 방법  ");
  find("이메일 (선택)").onChangeText("wrong");
  assert.equal(send().disabled, true);
  find("이메일 (선택)").onChangeText(" ");
  const submit = send().onPress;
  await Promise.all([submit(), submit()]);
  assert.equal(fetch.mock.callCount(), 1);
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(new URL(url).pathname, "/api/contact-requests");
  assert.equal(options.method, "POST");
  assert.deepEqual(JSON.parse(options.body), { subject: "사용 문의", message: "검색 방법" });
  assert.equal(find("내용 (필수)").value, "  검색 방법  ");
  assert.equal(find("요청이 많아요. 잠시 후 다시 시도해 주세요.").accessibilityRole, "alert");
  find("이메일 (선택)").onChangeText(" reader@example.test ");
  fetch.mock.mockImplementation(async () => new Response(null, { status: 201 }));
  await send().onPress();
  assert.equal(JSON.parse(fetch.mock.calls[1].arguments[1].body).email, "reader@example.test");
  assert.equal(send(), undefined);
  assert.equal(find("문의를 접수했어요.").accessibilityLiveRegion, "polite");
});
