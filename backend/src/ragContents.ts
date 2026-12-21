// Require a complete contents list; a heading followed by normal prose stays eligible.
const heading = String.raw`^\s*(?:table[ \t]+of[ \t]+contents|contents|목차|차례)[ \t]*[:：]?[ \t]*[\r\n]+\s*`;
const sectionNumber = String.raw`\d+(?:[.]\d+)*[.]?[ \t]+`;
const entry = String.raw`(?:[^.!?;·…\r\n]|[.](?=\d)){1,100}?(?:[.·…][ \t]*){2,}[ \t]*\d{1,5}`;

export const contentsListPattern = `${heading}(?:` +
  String.raw`(?:${sectionNumber}${entry}(?:\s+|$)){2,}|` +
  String.raw`(?:(?:${sectionNumber})?${entry}[ \t]*(?:[\r\n]+[ \t]*|$)){2,})\s*$`;

export function contentsNavigationQuestion(question: string) {
  return /목차|차례(?:를|가|는|의)?(?=\s|[?.!]|$)|(?:몇|어느)\s*(?:쪽|페이지)|\btable\s+of\s+contents\b|\b(?:show|list|display)\s+(?:the\s+)?contents\b|\b(?:what|which)\s+page\b|^\s*contents\s*[?!]?\s*$/iu.test(question);
}
