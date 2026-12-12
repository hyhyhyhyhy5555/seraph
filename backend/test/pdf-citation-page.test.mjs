import assert from "node:assert/strict";
import { test } from "node:test";

import { findEvidencePage, maxEvidencePageSpan, maxEvidencePageTextLength } from "../src/pdfCitationPage.ts";

const chargingText = "It will turn off again when the phone is fully charged.";
const startupText = "Hold the power button down until the status indicator turns green.";
const pages = [
  { pageNumber: 3, text: "Included with the device: one charging cable." },
  { pageNumber: 4, text: "" },
  { pageNumber: 5, text: chargingText },
  { pageNumber: 6, text: startupText },
  { pageNumber: 7, text: "Setup instructions for the operating system." }
];

const citation = {
  answer: "The indicator light turns off again when the phone is fully charged.",
  excerpt: pages.map(({ text }) => text).filter(Boolean).join("\n\n"),
  pageStart: 3,
  pageEnd: 7,
  pages
};

test("localizes the exact expression embedded in a longer paraphrase", () => {
  assert.equal(findEvidencePage(citation), 5);
});

test("accepts a verified quote from a translated answer and normalizes PDF artifacts", () => {
  const quote = "The indicator enters quiet storage mode after the screen turns off.";
  const exactPage = "ＴＨＥ INDICATOR ENTERS QUIET STOR\u00ad\n  AGE MODE AFTER THE SCREEN TURNS OFF.";
  const range = [{ pageNumber: 11, text: exactPage }, { pageNumber: 10, text: "General device information." }];
  assert.equal(findEvidencePage({
    answer: "화면이 꺼지면 표시등이 조용한 저장 모드에 들어갑니다.",
    excerpt: quote,
    pageStart: 10,
    pageEnd: 11,
    quote,
    pages: range
  }), 11);
});

test("localizes contiguous Korean instructions across a wrapped PDF line", () => {
  const instructions = "전원 표시등이 녹색으로 바뀔 때까지 시작 버튼을 길게 누르세요.";
  assert.equal(findEvidencePage({
    answer: "처음 사용한다면 전원 표시등이 녹색으로 바뀔 때까지 시작 버튼을 길게 누르세요.",
    excerpt: instructions,
    pageStart: 1,
    pageEnd: 2,
    pages: [
      { pageNumber: 1, text: "표시등이 주황색으로 바뀌면 충전기를 연결하세요." },
      { pageNumber: 2, text: "전원 표시등이 녹색으로 바뀔 때까지\n시작 버튼을 길게 누르세요." }
    ]
  }), 2);
});

test("requires a unique page and ignores a repeated running heading", () => {
  const heading = "Instructions for using your device safely and effectively";
  const repeated = pages.map(({ pageNumber, text }) => ({ pageNumber, text: heading + "\n\n" + text }));
  assert.equal(findEvidencePage({ ...citation, answer: heading, excerpt: heading, pages: repeated, quote: heading }), undefined);
  assert.equal(findEvidencePage({
    ...citation,
    answer: heading + "\n\n" + citation.answer,
    excerpt: heading + "\n\n" + citation.excerpt,
    pages: repeated
  }), 5);
});

test("retains the range when the answer is supported by more than one page", () => {
  assert.equal(findEvidencePage({ ...citation, answer: chargingText + "\n\n" + startupText }), undefined);
  assert.equal(findEvidencePage({ ...citation, quote: startupText }), undefined);
});

test("will not use short, guessed, or page-only phrases", () => {
  assert.equal(findEvidencePage({ ...citation, answer: "Turns off.", quote: "off again" }), undefined);
  assert.equal(findEvidencePage({ ...citation, answer: "꺼집니다.", quote: "The camera shows a solid blue readiness indicator." }), undefined);
  assert.equal(findEvidencePage({
    ...citation,
    answer: "초록색으로 바뀝니다.",
    excerpt: chargingText,
    quote: startupText
  }), undefined);
});

test("cannot localize outside the range or when its pages cannot prove uniqueness", () => {
  const outside = [...pages, { pageNumber: 8, text: citation.answer }];
  assert.equal(findEvidencePage({ ...citation, answer: chargingText, excerpt: chargingText, pages: outside }), 5);
  assert.equal(findEvidencePage({ ...citation, pages: outside, pageEnd: 4 }), undefined);
  assert.equal(findEvidencePage({ ...citation, pages: pages.filter(({ pageNumber }) => pageNumber !== 4) }), undefined);
  assert.equal(findEvidencePage({
    ...citation, pages: [...pages.slice(0, 4), { pageNumber: 3, text: "Duplicate page number." }]
  }), undefined);
  assert.equal(findEvidencePage({ ...citation, pageEnd: 3 + maxEvidencePageSpan }), undefined);
  const overlong = [{ pageNumber: 3, text: "x".repeat(maxEvidencePageTextLength + 1) }, ...pages.slice(1)];
  assert.equal(findEvidencePage({ ...citation, pages: overlong }), undefined);
});

test("uses whole words without broadening electrical identifiers or decimal values", () => {
  const excerpt = "The recommended 5.5 V power supply should have a grounded connection.";
  const incorrectPage = "The recommended 55 V power supply should have a grounded connector.";
  assert.equal(findEvidencePage({
    answer: "전원을 연결하세요.",
    excerpt,
    quote: excerpt,
    pageStart: 1,
    pageEnd: 2,
    pages: [{ pageNumber: 1, text: incorrectPage }, { pageNumber: 2, text: excerpt }]
  }), 2);
});
