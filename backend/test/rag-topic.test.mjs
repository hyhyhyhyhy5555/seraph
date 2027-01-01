import assert from "node:assert/strict";
import { test } from "node:test";

import { expandScopedRagTerms, normalizeScopedRagTerm, preferFocusedClauseEvidence } from "../src/ragTopic.ts";

test("keeps a one-syllable component in a short follow-up as a searchable phrase", () => {
  assert.ok(expandScopedRagTerms("오븐 문은요?", ["오븐", "문은요"]).includes("오븐 문"));
  assert.ok(expandScopedRagTerms("냉장고 문에 뭐가 있나요?", ["냉장고", "문에"]).includes("냉장고 문"));
  assert.deepEqual(expandScopedRagTerms("어떻게 문을 여나요?", ["문을"]), ["문을"]);
});

test("a garment press question searches for the fabric or the condition of the padding", () => {
  assert.ok(expandScopedRagTerms("어떤 옷감에 쓰는 프레스인가요?", ["옷감에", "쓰는"]).includes("의류용"));
  assert.ok(expandScopedRagTerms("패딩 덮개를 점검할 때 확인할 것은?", ["패딩", "덮개"]).includes("깨끗"));
  assert.deepEqual(expandScopedRagTerms("패딩 덮개의 재질은?", ["패딩", "덮개"]), ["패딩", "덮개"]);
});

test("scoped retrieval keeps the topic while reducing common Korean particles and question forms", () => {
  assert.deepEqual(expandScopedRagTerms("키보드에도 사용할 수 있나요?", ["키보드에도"]), ["키보드에도", "키보드"]);
  for (const [word, expected] of [
    ["바람이", "바람"], ["반사판을", "반사판"], ["충전기를", "충전기"],
    ["키보드에도", "키보드"], ["필터에도", "필터"],
    ["제작자의", "제작자"], ["시험에서는", "시험"], ["연결했을", "연결"],
    ["조절해요", "조절"], ["납땜해서", "납땜"], ["구동하려면", "구동"], ["led가", "led"], ["어떤", ""],
    ["모드인데", "모드"], ["12시일", "12시"], ["하나만", "하나"], ["주변에", "주변에"], ["설치할", "설치할"],
    ["배치돼요", "배치"], ["방향이고", "방향"], ["작동되나요", "작동"],
    ["송풍구의", "송풍구"], ["먼지는", "먼지"], ["관리하나요", "관리"],
    ["소음", "소음"], ["온도", "온도"], ["버튼", "버튼"], ["usb", "usb"], ["3.7v", "3.7v"]
  ]) assert.equal(normalizeScopedRagTerm(word), expected, word);
});

test("prioritizes co-occurring topic terms in an exact excerpt without mixing editions", () => {
  const excerpt = (content, revisionId = "v1", pageStart = 4) => ({ content, revisionId, quoteVerbatim: true, pageStart });
  const wrong = excerpt("겨울에는 유리를 60도 기울입니다. 여름과 겨울 위치는 반대로 선택합니다.");
  const right = excerpt("여름에는 유리를 30도 기울입니다. 두 위치는 반대로 선택합니다.");
  assert.deepEqual(preferFocusedClauseEvidence([wrong, right], ["여름", "유리", "기울", "위치"]), [right, wrong]);
  const other = excerpt(right.content, "v2");
  const multiple = [wrong, other];
  assert.strictEqual(preferFocusedClauseEvidence(multiple, ["여름", "유리", "기울"]), multiple);
  const procedure = excerpt("설치 시 물을 넣습니다. 자갈과 모래를 채웁니다.", "v1", 5);
  const unrelatedWarning = excerpt("모래와 자갈이 들어간 상태로 이동한 뒤 다시 설치합니다.", "v1", 6);
  const differentPages = [procedure, unrelatedWarning];
  assert.strictEqual(preferFocusedClauseEvidence(differentPages, ["설치", "자갈", "모래"]), differentPages);
  const external = { ...excerpt("연속 생성 모드의 설정을 사용합니다. 외부 클록을 연결합니다."), sectionTitle: "연속 모드의 외부 클록과 생성" };
  const basic = { ...excerpt("연속 생성 모드의 설정을 사용합니다."), sectionTitle: "연속 그레인 생성 모드 설정" };
  assert.deepEqual(preferFocusedClauseEvidence([external, basic], ["연속", "생성", "모드"]), [basic, external]);
});

test("distinguishes thawing methods from the risks of repeated thawing", () => {
  assert.ok(expandScopedRagTerms("냉동 고기는 어떻게 해동하면 좋나요?", ["해동"]).includes("냉장실"));
  assert.deepEqual(expandScopedRagTerms("냉동과 해동을 반복하면 어떻게 되나요?", ["해동"]), ["해동"]);
});

test("common usage wording finds equivalent manual terminology", () => {
  assert.ok(expandScopedRagTerms("고온 사용 시 무엇을 주의하나요?", ["고온", "주의"]).includes("과열"));
  assert.ok(expandScopedRagTerms("만든 목적은?", ["만든", "목적"]).includes("제작"));
  assert.ok(expandScopedRagTerms("팬은 무엇을 식히나요?", ["팬은", "식히나요"]).includes("팬의"));
  assert.ok(expandScopedRagTerms("받침을 사용하는 이유는?", ["받침", "사용", "이유"]).includes("목적"));
  assert.ok(expandScopedRagTerms("재는 언제 제거하나요?", ["재는", "제거"]).includes("재를"));
  assert.ok(expandScopedRagTerms("도움이 필요하면 어디에 문의하나요?", ["도움", "문의"]).includes("지원"));
  assert.deepEqual(expandScopedRagTerms("냄비 색을 골라요", ["냄비", "색"]), ["냄비", "색", "용기"]);
  assert.deepEqual(expandScopedRagTerms("해가 안 뜨는 날에도 작동하나요?", ["작동"]), ["작동", "햇빛", "부족", "의존"]);
  assert.deepEqual(expandScopedRagTerms("온기를 유지하나요?", ["온기", "유지"]), ["온기", "유지", "보온"]);
  assert.deepEqual(expandScopedRagTerms("구멍 주변에 남아요", ["구멍", "주변에"]), ["구멍", "주변에", "주위"]);
  assert.deepEqual(expandScopedRagTerms("냉장고의 문을 열어요", ["냉장고", "문"]), ["냉장고", "문"]);
});

test("keeps small and smallest parts distinct when both measurements appear", () => {
  const smallest = { revisionId: "1", content: "가장 작은 부품의 길이는 5 mm입니다.", quoteVerbatim: true };
  const small = { ...smallest, content: "작은 부품의 길이는 10 mm입니다." };
  assert.equal(preferFocusedClauseEvidence([smallest, small], ["작은", "부품", "길이"])[0], small);
  assert.equal(preferFocusedClauseEvidence([smallest, small], ["가장", "작은", "부품", "길이"])[0], smallest);
});

test("prefers the requested operating detail over related procedures or planned changes", () => {
  const excerpt = (content) => ({ content, revisionId: "v1", quoteVerbatim: true });
  for (const [topic, terms, unrelated, relevant] of [
    ["정기 점검은 어느 계절에 하나요?", ["정기", "점검", "계절에"],
      "정기 점검 때는 전원을 끕니다.", "정기 점검은 초여름에 합니다."],
    ["두 칸의 배치 순서는?", ["상단", "하단", "배치", "순서"],
      "상단과 하단의 폭은 같습니다.", "상단 뒤쪽에 하단 수납함이 있습니다."],
    ["회전축의 방향과 회전 속도는 어떤가요?", ["회전축", "방향", "회전", "속도"],
      "향후 회전축 속도 조절기를 추가할 계획입니다.", "수평으로 놓인 축이 빠르게 회전하는 구조입니다."]
  ]) {
    const items = [excerpt(unrelated), excerpt(relevant)];
    assert.equal(preferFocusedClauseEvidence(items, expandScopedRagTerms(topic, terms))[0], items[1]);
  }
  const controls = ["회전축", "속도", "조절"];
  assert.deepEqual(expandScopedRagTerms("회전축 속도 조절 방법", controls), controls);
});
