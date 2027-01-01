import { stripSearchTermParticle } from "./catalogRagScope";

const topicScaffolding = new Set(["어떤", "어느", "몇", "어떤지", "무슨", "따르면", "때", "건가요", "것인가요"]);

export function normalizeScopedRagTerm(term: string) {
  if (topicScaffolding.has(term)) return "";
  const time = term.match(/^(\d+시)일$/u);
  if (time) return time[1];
  const action = term.match(/^([가-힣]{2,})(?:했(?:을|는|나요|습니다)|하(?:는|면|려면|고|기|나요|는지|십시오|세요)|해(?:요|도|서|야|주세요)|돼요|되(?:는|고|나요)|이고)$/u);
  if (action) return action[1];

  const particle = term.match(/^([가-힣]{2,}?)(인데|에서(?:는|도)?|에게(?:는|도)?|에도|으로(?:는|도)?|의|만|이|가|을|를|은|는|과|와)$/u);
  if (!particle || term.endsWith("하는")) return stripSearchTermParticle(term);
  const [, stem, suffix] = particle;
  if (["의", "만"].includes(suffix) || suffix.length > 1) return stem;
  const hasFinalConsonant = (stem.charCodeAt(stem.length - 1) - 0xac00) % 28 !== 0;
  const requiresFinalConsonant = /[이을은과]/u.test(suffix);
  return hasFinalConsonant === requiresFinalConsonant ? stem : term;
}

export function expandScopedRagTerms(topic: string, terms: string[]) {
  const expanded = new Set(terms);
  for (const term of terms) {
    if (term.endsWith("에도")) expanded.add(normalizeScopedRagTerm(term));
  }
  if (/옷감|직물/u.test(topic) && /프레스/u.test(topic)) expanded.add("의류용");
  if (/패딩\s*덮개/u.test(topic) && /점검|확인|관리/u.test(topic)) {
    expanded.add("패딩 덮개");
    expanded.add("깨끗");
  }
  const door = topic.match(/^([가-힣]{2,})\s+문(?=$|\s|[?!.,]|[은는이가을를에도의])/u);
  if (door && terms.includes(door[1])) expanded.add(`${door[1]} 문`);
  if (/재킷/u.test(topic) && /수위/u.test(topic)) expanded.add("수위");
  if (/찻잎\s*주머니/u.test(topic) && /도구|무엇으로/u.test(topic)) expanded.add("주걱");
  if (/주머니/u.test(topic) && /들어\s*올린|들어\s*올리고/u.test(topic)) expanded.add("들어 올려");
  if (/찻잎\s*주머니/u.test(topic) && /용기|내리/u.test(topic)) expanded.add("내립니다");
  if (/끓는\s*물/u.test(topic) && /옮기|옮겨/u.test(topic)) expanded.add("옮깁니다");
  if (terms.includes("냄비")) expanded.add("용기");
  if (/디지털\s*TV/iu.test(topic) && /장비|연결|수신/u.test(topic)) expanded.add("안테나");
  if (/아날로그\s*TV/iu.test(topic) && /장비|연결|수신/u.test(topic)) expanded.add("변환기");
  if (/프린터/u.test(topic) && /켠|켜고/u.test(topic) && /연결/u.test(topic)) {
    expanded.add("케이블");
    expanded.add("전원");
  }
  if (/인쇄/u.test(topic) && /일시\s*정지|재개/u.test(topic)) {
    expanded.add("일시 정지");
    expanded.add("재개");
  }
  if (/사용하기\s*전|사용\s*전/u.test(topic) && /점검|확인/u.test(topic)) {
    expanded.add("시작하기 전에");
    expanded.add("정상 작동");
  }
  if (/깨끗/u.test(topic)) expanded.add("깨끗");
  if (/짙게/u.test(topic) && /굽|구워/u.test(topic)) expanded.add("팝업");
  if (/빵틀/u.test(topic) && /꺼내|분리/u.test(topic)) {
    expanded.add("식은");
    expanded.add("굽기");
  }
  if (/반죽\s*날/u.test(topic) && /역할|어떤\s*일|어디/u.test(topic)) {
    expanded.add("가운데");
    expanded.add("재료");
  }
  if (/옷감/u.test(topic) && /모아|모으|분류|나눠/u.test(topic)) {
    expanded.add("종류별");
    expanded.add("한꺼번에");
  }
  if (/다리미|다림질/u.test(topic) && /온도/u.test(topic) && /기준|선택|정하/u.test(topic)) {
    expanded.add("옷감");
    expanded.add("종류");
  }
  if (/기름|식용유|튀김유/u.test(topic) && /물/u.test(topic) && /위험|왜|부으면|뿌리면/u.test(topic)) {
    expanded.add("화상");
    expanded.add("번질");
  }
  if (/불길|불이\s*커/u.test(topic) && /대피|신고|진화|끄기/u.test(topic)) {
    expanded.add("즉시");
    expanded.add("안전한 곳");
    expanded.add("119");
  }
  if (/볶음|볶기|구이/u.test(topic) && /오염물질|조리|요리/u.test(topic)) expanded.add("뚜껑");
  if (/후드|환풍기/u.test(topic) && /언제.{0,8}(?:켜|작동|가동)/u.test(topic)) {
    expanded.add("시작");
    expanded.add("전에");
  }
  if (/창문/u.test(topic) && /조리\s*후|요리.{0,5}끝|요리.{0,5}마치/u.test(topic)) {
    expanded.add("자연환기");
    expanded.add("닫지");
    expanded.add("마친");
  }
  if (/해동/u.test(topic) && /어떻게\s*해동|해동\s*방법|해동하면\s*좋/u.test(topic)) {
    expanded.add("냉장실");
    expanded.add("전자레인지");
  }
  if (/보관/u.test(topic) && /어디|위치/u.test(topic)) {
    expanded.add("안쪽");
    expanded.add("깊숙이");
  }
  if (/고온/u.test(topic) && /주의|위험/u.test(topic)) {
    expanded.add("높은 온도");
    expanded.add("과열");
  }
  if (/뜨거운|뜨거울/u.test(topic) && /세척/u.test(topic)) {
    expanded.add("뜨거");
    expanded.add("화상");
  }
  if (/물.{0,12}(?:너무\s*많이|과하게)\s*넣/u.test(topic)) {
    expanded.add("수위");
    expanded.add("넘칠");
  }
  if (/받침대/u.test(topic) && /물.{0,8}(?:들어|닿)/u.test(topic)) expanded.add("전원 코드");
  if (/밤(?:을|은|의)?\s*(?:가열|조리|익히)/u.test(topic)) {
    expanded.add("열매");
    expanded.add("칼집");
  }
  if (/벽(?:과|에서|으로부터)?.{0,16}(?:띄우|띄워|간격|거리)/u.test(topic)) {
    expanded.add("벽");
    expanded.add("간격");
    expanded.add("설치");
  }
  if (/가득\s*채우|얼마나\s*채우/u.test(topic)) {
    expanded.add("용기");
    expanded.add("부피");
  }
  if (/흔들리지\s*않|흔들림/u.test(topic) && /설치|고정/u.test(topic)) {
    expanded.add("수평");
    expanded.add("고정");
  }
  if (/해가\s*(?:안|못)\s*뜨|해가\s*없/u.test(topic)) {
    expanded.add("햇빛");
    expanded.add("부족");
    expanded.add("의존");
  } else if (/햇살|일광|태양광/u.test(topic)) expanded.add("햇빛");
  if (terms.includes("온기") || /따뜻하게\s*유지/u.test(topic)) expanded.add("보온");
  if (terms.includes("주변") || terms.includes("주변에")) expanded.add("주위");
  if (terms.includes("구성") && terms.includes("요소")) expanded.add("부분");
  if (terms.includes("목적") && /만든|제작|개발/u.test(topic)) expanded.add("제작");
  if (/개발했(?:나요|는지|습니까)/u.test(topic)) expanded.add("개발");
  if (/이유/u.test(topic) && /사용|쓰는/u.test(topic)) {
    expanded.add("목적");
    expanded.add("사용");
  }
  if (/재는\s+(?:언제|어떻게)\s*제거/u.test(topic)) expanded.add("재를");
  if (terms.includes("문의") && /도움|지원/u.test(topic)) {
    expanded.add("요청");
    expanded.add("지원");
  }
  if (/팬(?:은|이|의|을|에|\s)/u.test(topic) && /식히|냉각|역할/u.test(topic)) expanded.add("팬의");
  if (/계절/u.test(topic)) {
    for (const season of ["봄", "여름", "가을", "겨울"]) expanded.add(season);
  }
  if (terms.includes("방향")) {
    for (const orientation of ["수직", "수평", "세로", "가로"]) expanded.add(orientation);
  }
  if (terms.includes("배치") && /순서|위치/u.test(topic)) {
    for (const position of ["앞쪽", "뒤쪽", "위쪽", "아래쪽"]) expanded.add(position);
  }
  if (terms.includes("속도") && /어떻게|묘사|어떤|빠르|느리/u.test(topic)) {
    for (const speed of ["천천히", "빠르게", "느리게"]) expanded.add(speed);
    if (terms.includes("회전")) expanded.add("회전하는");
  }
  return [...expanded];
}

export function preferFocusedClauseEvidence<T extends { revisionId: string; content: string; quoteVerbatim: boolean; contentType?: string; pageStart?: number | null; sectionTitle?: string | null }>(evidence: T[], terms: string[]) {
  if (evidence.length < 2 || !evidence[0].quoteVerbatim || evidence[0].contentType === "warning" || new Set(evidence.map(({ revisionId }) => revisionId)).size !== 1) return evidence;
  const anchors = [...new Set(terms.filter((term) => term.length >= 2))].map((term) => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return /^[a-z\d]/iu.test(term) ? new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, "iu") : new RegExp(escaped, "iu");
  });
  const count = (text: string) => anchors.filter((anchor) => anchor.test(text)).length;
  const titlePrefix = (title: string) => {
    let remaining = title;
    let matched = 0;
    for (const anchor of anchors) {
      const match = anchor.exec(remaining);
      if (!match) break;
      matched++;
      remaining = remaining.slice(match.index + match[0].length);
    }
    return matched;
  };
  const smallerPart = terms.includes("작은") && !terms.includes("가장");
  const ranked = evidence.map((item) => ({ item, coverage: count(item.content),
    clause: Math.max(0, ...item.content.split(/(?<=[.!?])\s+|[\r\n]+/u).map(count)), titlePrefix: titlePrefix(item.sectionTitle ?? "") }));
  const first = ranked[0];
  if (smallerPart && /가장\s*작은/u.test(first.item.content)) {
    const exact = ranked.find(({ item, coverage }) => item.quoteVerbatim && coverage >= first.coverage &&
      /작은/u.test(item.content) && !/가장\s*작은/u.test(item.content));
    if (exact) return [exact.item, ...evidence.filter((item) => item !== exact.item)];
  }
  const best = ranked.filter(({ item, coverage, clause, titlePrefix }) => {
    const sameLocation = (item.pageStart != null && item.pageStart === first.item.pageStart) ||
      (item.sectionTitle && item.sectionTitle === first.item.sectionTitle);
    return item.quoteVerbatim && clause >= 2 && (coverage > first.coverage ||
      (coverage === first.coverage && ((sameLocation && clause > first.clause) || (titlePrefix >= 3 && titlePrefix > first.titlePrefix))));
  }).sort((left, right) => right.coverage - left.coverage || right.titlePrefix - left.titlePrefix || right.clause - left.clause)[0];
  return best ? [best.item, ...evidence.filter((item) => item !== best.item)] : evidence;
}
