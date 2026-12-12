export const maxEvidencePageSpan = 12;
export const maxEvidencePageTextLength = 32_000;

const maxAnswerWords = 240;
const maxExcerptLength = 16_000;

function wordParagraphs(text: string) {
  return text
    .replace(/\u00ad[ \t]*(?:\r\n?|\n)[ \t]*/g, "")
    .replace(/\u00ad/g, "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u2010\u2011]/g, "-")
    .replace(/\u2019/g, "'")
    .split(/\r?\n[ \t]*\r?\n/)
    .map((paragraph) => paragraph.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[\p{L}\p{N}\p{M}]+(?:[.,'-][\p{L}\p{N}\p{M}]+)*/gu) ?? []);
}

function searchableText(paragraphs: string[][]) {
  return paragraphs.map((words) => " " + words.join(" ") + " ").join("\n");
}

export function findEvidencePage({ answer, excerpt, pageStart, pageEnd, pages, quote }: {
  answer: string;
  excerpt: string;
  pageStart: number;
  pageEnd: number;
  pages: readonly { pageNumber: number; text: string }[];
  quote?: string;
}): number | undefined {
  const pageCount = pageEnd - pageStart + 1;
  if (!Number.isSafeInteger(pageStart) || !Number.isSafeInteger(pageEnd) || pageStart < 1 ||
    pageCount < 2 || pageCount > maxEvidencePageSpan ||
    answer.length > maxExcerptLength || excerpt.length > maxExcerptLength) return undefined;

  const range = pages.filter(({ pageNumber }) => pageNumber >= pageStart && pageNumber <= pageEnd);
  if (range.length !== pageCount || new Set(range.map(({ pageNumber }) => pageNumber)).size !== pageCount ||
    range.some(({ pageNumber, text }) => !Number.isSafeInteger(pageNumber) || text.length > maxEvidencePageTextLength)) {
    return undefined;
  }

  const answerParagraphs = wordParagraphs(answer);
  if (answerParagraphs.reduce((count, words) => count + words.length, 0) > maxAnswerWords) return undefined;

  const source = searchableText(wordParagraphs(excerpt));
  const physicalPages = range.map(({ pageNumber, text }) => ({
    pageNumber,
    text: searchableText(wordParagraphs(text))
  }));
  const matchingPages = new Set<number>();
  const checked = new Set<string>();

  function checkPhrase(words: string[]) {
    if (new Set(words).size < 4) return;
    const phrase = " " + words.join(" ") + " ";
    if (checked.has(phrase)) return;
    checked.add(phrase);
    if (!source.includes(phrase)) return;
    const hits = physicalPages.filter(({ text }) => text.includes(phrase));
    if (hits.length === 1) matchingPages.add(hits[0].pageNumber);
  }

  if (quote && quote.length <= 512) {
    const [words, ...otherParagraphs] = wordParagraphs(quote);
    if (otherParagraphs.every((paragraph) => paragraph.length === 0) &&
      words.length >= 5 && words.join("").length >= 22) checkPhrase(words);
  }

  for (const words of answerParagraphs) {
    for (let start = 0; start + 7 <= words.length; start++) {
      let length = 0;
      for (let end = start; end < words.length && end < start + 24; end++) {
        length += words[end].length;
        if (end - start < 6 || length < 24) continue;
        checkPhrase(words.slice(start, end + 1));
        if (matchingPages.size > 1) return undefined;
        break;
      }
    }
  }

  return matchingPages.values().next().value;
}
