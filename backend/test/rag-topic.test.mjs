import assert from "node:assert/strict";
import { test } from "node:test";

import { expandScopedRagTerms, normalizeScopedRagTerm, preferFocusedClauseEvidence } from "../src/ragTopic.ts";

test("scoped retrieval keeps the topic while reducing common Korean particles and question forms", () => {
  for (const [word, expected] of [
    ["바람이", "바람"], ["반사판을", "반사판"], ["충전기를", "충전기"],
    ["제작자의", "제작자"], ["시험에서는", "시험"], ["연결했을", "연결"],
    ["조절해요", "조절"], ["납땜해서", "납땜"], ["구동하려면", "구동"], ["led가", "led"], ["어떤", ""],
    ["모드인데", "모드"], ["12시일", "12시"], ["하나만", "하나"], ["주변에", "주변에"], ["설치할", "설치할"],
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

test("common usage wording finds equivalent manual terminology", () => {
  assert.deepEqual(expandScopedRagTerms("냄비 색을 골라요", ["냄비", "색"]), ["냄비", "색", "용기"]);
  assert.deepEqual(expandScopedRagTerms("해가 안 뜨는 날에도 작동하나요?", ["작동"]), ["작동", "햇빛", "부족", "의존"]);
  assert.deepEqual(expandScopedRagTerms("온기를 유지하나요?", ["온기", "유지"]), ["온기", "유지", "보온"]);
  assert.deepEqual(expandScopedRagTerms("구멍 주변에 남아요", ["구멍", "주변에"]), ["구멍", "주변에", "주위"]);
  assert.deepEqual(expandScopedRagTerms("냉장고의 문을 열어요", ["냉장고", "문"]), ["냉장고", "문"]);
});
