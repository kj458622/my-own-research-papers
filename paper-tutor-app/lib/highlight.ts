/**
 * 핵심 문장 칠하기 (2026-12-07 F7, Moonlight의 자동 하이라이트를 참고).
 * AI를 부르지 않는다. 논문 문장에 자주 나오는 정해진 표현으로 "문제·방법·결과" 문장을 고른다.
 *   예) "we propose", "to this end" → 방법 / "outperforms", "results show" → 결과 / "challenge", "fail to" → 문제
 * 챕터 분석이 괄호로 짚은 영어 용어가 든 문장은 조금 더 높게 친다(분석과 본문을 잇는 몫).
 * 표현만 보고 고르므로 틀릴 수 있다. 화면에도 그렇게 알린다.
 * 원문(영어)과 번역(한국어)을 따로 고른다. 번역이 표현을 대개 살리므로 같은 문장이 함께 칠해지는 경우가 많다.
 */
export type HlKind = "problem" | "method" | "result";
export type HlMap = Map<string, HlKind>;
export const HL_KINDS: HlKind[] = ["problem", "method", "result"];
export const HL_LABEL: Record<HlKind, string> = { problem: "문제", method: "방법", result: "결과" };

// ── 문장 나누기 ───────────────────────────────────────────────

/** 마침표 뒤에 빈칸이 와도 문장이 끝난 게 아닌 줄임말 */
const ABBR_END = /(?:\bet al|\be\.g|\bi\.e|\bcf|\bvs|\betc|\bapprox|\bresp|\bFigs?|\bEqs?|\bSecs?|\bTab|\bNo|\bRef|\bDr|\bMr|\bMs|\bSt|(?:^|[\s(])[A-Z])\.$/;
const BOUNDARY = /[.!?。]["'”’)\]]*\s+/g;

/** 문장으로 나눈다. 나눈 조각을 그대로 이으면 처음 글이 된다(빈칸은 앞 문장 끝에 붙는다) */
export function splitSentences(text: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (const m of text.matchAll(BOUNDARY)) {
    const at = m.index ?? 0;
    if (ABBR_END.test(text.slice(Math.max(start, at - 12), at + 1))) continue;
    const end = at + m[0].length;
    out.push(text.slice(start, end));
    start = end;
  }
  if (start < text.length) out.push(text.slice(start));
  return out;
}

/** 같은 문장인지 견주는 열쇠: 쪽 표시와 기호를 빼고 글자·숫자만 남긴다 */
export function sentenceKey(s: string): string {
  return s
    .replace(/[[(]p\.\s?\d+[\])]/g, " ")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

// ── 문장 분류 ────────────────────────────────────────────────

type Cue = [RegExp, number];

const EN: Record<HlKind, Cue[]> = {
  problem: [
    [/\bchalleng(?:e|es|ing)\b/, 2],
    [/\blimitations?\b/, 2],
    [/\bstruggl(?:e|es|ing)\b/, 2],
    [/\b(?:fails?|failed|failure) to\b/, 2],
    [/\bsuffers? from\b/, 2],
    [/\bbottlenecks?\b/, 2],
    [/\bdrawbacks?\b/, 2],
    [/\bremains? (?:an? )?(?:open|unsolved|unclear|challenging|difficult)\b/, 2],
    [/\bnot (?:well|yet|fully) (?:addressed|explored|understood|studied)\b/, 2],
    [/\b(?:lack|lacks|lacking|scarcity|scarce)\b/, 2],
    [/\b(?:difficult|difficulty|difficulties|hard to|unable to|cannot)\b/, 1],
    [/\b(?:costly|expensive|labor-intensive|time-consuming|brittle|limited)\b/, 1],
    [/\b(?:existing|prior|previous|current) (?:methods|approaches|works?|models|systems)\b/, 1],
    [/\b(?:however|despite|although)\b/, 1],
    [/\bproblems?\b/, 1],
  ],
  method: [
    [/\bwe (?:propose|present|introduce|develop|design|devise)\b/, 2],
    [/\bto (?:this end|address (?:this|these|the)|tackle|overcome|mitigate|alleviate|remedy|resolve)\b/, 2],
    [/\bkey (?:idea|insight|component|contribution)s?\b/, 2],
    [/\bwe (?:train|use|adopt|leverage|employ|build|formulate|call|name|describe)\b/, 1],
    [/\b(?:our|the proposed) (?:method|approach|model|framework|system|architecture|pipeline|algorithm|policy)\b/, 1],
    [/\b(?:consists? of|comprises?|is composed of)\b/, 1],
    [/\bin this (?:paper|work)\b/, 1],
  ],
  result: [
    [/\boutperform(?:s|ed|ing)?\b/, 2],
    [/\bsurpass(?:es|ed|ing)?\b/, 2],
    [/\b(?:results?|experiments?|evaluations?) (?:show|shows|demonstrate|demonstrates|indicate|indicates|suggest|suggests|reveal|reveals|confirm|confirms)\b/, 2],
    [/\bwe (?:show|demonstrate|observe|find|found|report) that\b/, 2],
    [/\b(?:achiev(?:e|es|ed|ing)|improv(?:e|es|ed|ement|ements|ing))\b/, 1],
    [/\bstate[- ]of[- ]the[- ]art\b/, 1],
    [/\d+(?:\.\d+)?\s?%/, 1],
    [/\b(?:success rates?|accuracy|speedup|faster|higher|better)\b/, 1],
    [/\b(?:significant(?:ly)?|consistently|substantially)\b/, 1],
  ],
};

const KO: Record<HlKind, Cue[]> = {
  problem: [
    [/한계/, 2],
    [/어렵|어려(?:운|움|워)/, 2],
    [/부족/, 2],
    [/취약/, 2],
    [/병목/, 2],
    [/(?:해결되지|다뤄지지|탐구되지) 않/, 2],
    [/실패/, 1],
    [/비용이 (?:크|많|높|든)/, 1],
    [/제한(?:적|된|되)/, 1],
    [/기존 (?:방법|연구|접근|모델|시스템)/, 1],
    [/(?:^|[\s,(])(?:그러나|하지만|그럼에도)/, 1],
    [/문제(?:가|를|점|는)/, 1],
  ],
  method: [
    [/제안(?:한다|하였다|했다|합니다|하는|된)/, 2],
    [/소개(?:한다|합니다|하였다|했다)/, 2],
    [/설계(?:한다|했다|하였다|합니다)/, 2],
    [/이를 위해(?!서)|이 목적을 위해|이를 해결하기 위해|(?:완화|해결|극복)하기 위해/, 2],
    [/핵심 (?:아이디어|통찰|구성 요소|기여)/, 2],
    [/(?:사용|활용|채택|도입|학습)(?:한다|했다|하였다|합니다)/, 1],
    [/구성(?:된다|되어|한다)/, 1],
    [/본 논문|이 논문에서는|이 연구에서는/, 1],
    [/우리의 (?:방법|모델|접근|프레임워크|시스템)/, 1],
  ],
  result: [
    [/능가/, 2],
    [/앞선다|앞섰다|웃돈다|웃돌았다|뛰어넘/, 2],
    [/실험 결과|결과는 .*(?:보여|나타)/, 2],
    [/입증/, 2],
    [/(?:우수한|더 (?:높은|나은|좋은)) (?:성능|결과)|성능이 (?:더 |가장 |크게 )?(?:높다|높았|높아|좋다|좋았|좋아|우수하다|우수했)/, 2],
    [/보여 ?준다|보여 ?주었다|보여 ?줍니다|확인(?:한다|했다|하였다|할 수 있다)/, 1],
    [/달성/, 1],
    [/향상|개선/, 1],
    [/최고 성능|최신\s?\(state-of-the-art\)|state-of-the-art/, 1],
    [/성공률|정확도/, 1],
    [/\d+(?:\.\d+)?\s?%/, 1],
    [/크게|상당히|유의미|일관되게/, 1],
  ],
};

/** 그림·표 설명 줄은 고르지 않는다 */
const CAPTION = /^\s*(?:Figure|Fig\.|Table|그림|표)\s?\d+\s*[:.]/;
/** 줄이 문장 중간에서 끊긴 조각은 고르지 않는다: 마침표·물음표나 "~다/~요"로 끝나야 한다 */
const ENDS = /(?:[.!?。]|[다요])["'”’)\]]*$/;

/** 챕터 분석이 괄호로 짚은 영어 용어. "(dual-system architecture)" → "dual-system architecture" */
function analysisTerms(analysis?: string): string[] {
  if (!analysis) return [];
  const terms = new Set<string>();
  for (const m of analysis.matchAll(/\(([A-Za-z][A-Za-z0-9 \-]{3,40})\)/g)) terms.add(m[1].toLowerCase().trim());
  return [...terms];
}

function score(sentence: string, lang: "en" | "ko", terms: string[]): { kind: HlKind; score: number; rank: number } | null {
  const cues = lang === "en" ? EN : KO;
  const s = lang === "en" ? sentence.toLowerCase() : sentence;
  let best: { kind: HlKind; score: number; rank: number } | null = null;
  // 같은 점수면 결과 → 방법 → 문제 순으로 고른다
  for (const kind of ["result", "method", "problem"] as HlKind[]) {
    const total = cues[kind].reduce((sum, [re, w]) => sum + (re.test(s) ? w : 0), 0);
    if (total > 0 && (!best || total > best.score)) best = { kind, score: total, rank: total };
  }
  if (!best) return null;
  const low = sentence.toLowerCase();
  if (terms.some((t) => low.includes(t))) best.rank += 1;
  return best;
}

// ── 글을 문장 단위로 훑기 ─────────────────────────────────────

/** 원문(영어) 섹션: 빈 줄로 문단을 나누고, 화면과 같게 [p.N] 을 (p.N) 으로 바꾼 뒤 문장으로 나눈다 */
export function originalParagraphs(text: string): string[] {
  return text
    .replace(/^# .*\n+/, "")
    .split(/\n\s*\n/)
    .filter((p) => p.trim() && !/^\[p\.\d+\]$/.test(p.trim()));
}
export const originalDisplay = (part: string) => part.replace(/\[p\.(\d+)\]/g, " (p.$1) ");

const SKIP_LINE = /^\s*(?:#|\||```|~~~|\$\$|!\[|<|\[p\.\d+\]\s*$|-{3,}\s*$|\*{3,}\s*$)/;
const LINE_PREFIX = /^\s*(?:>\s?)*(?:(?:[-*+]|\d+[.)])\s+)?/;

/**
 * 번역(마크다운) 글을 줄마다 훑어 문장마다 fn 을 부르고, fn 이 돌려준 글로 바꾼다.
 * 제목, 표, 코드, 수식 블록 줄은 건드리지 않는다. 목록 기호는 떼고 본다.
 */
export function mapMarkdownSentences(md: string, fn: (sentence: string) => string): string {
  let fence = false;
  let math = false;
  return md
    .split("\n")
    .map((line) => {
      const t = line.trim();
      if (/^(?:```|~~~)/.test(t)) { fence = !fence; return line; }
      if (!fence && t.startsWith("$$")) { if (!(t.length > 2 && t.endsWith("$$"))) math = !math; return line; }
      if (fence || math || !t || SKIP_LINE.test(line)) return line;
      const prefix = line.match(LINE_PREFIX)?.[0] || "";
      return prefix + splitSentences(line.slice(prefix.length)).map(fn).join("");
    })
    .join("\n");
}

/** 칠할 문장을 고른다. 돌려주는 값: 문장 열쇠 → 종류 */
export function pickHighlights(text: string, lang: "en" | "ko", analysis?: string): HlMap {
  const sentences: string[] = [];
  if (lang === "en") {
    for (const part of originalParagraphs(text)) sentences.push(...splitSentences(originalDisplay(part)));
  } else {
    mapMarkdownSentences(text, (s) => { sentences.push(s); return s; });
  }
  const terms = analysisTerms(analysis);
  const minLen = lang === "en" ? 30 : 15;
  const scored = sentences
    .map((s, i) => ({ s, i, key: sentenceKey(s), hit: CAPTION.test(s) ? null : score(s, lang, terms) }))
    .filter((x) => x.hit && x.hit.score >= 2 && x.key.length >= minLen && x.s.length <= 700 && ENDS.test(x.s.trim()));
  // 섹션이 길수록 조금 더 칠한다: 종류마다 1~3문장
  const n = sentences.length;
  const cap = n <= 12 ? 1 : n <= 30 ? 2 : 3;
  const taken: Record<HlKind, number> = { problem: 0, method: 0, result: 0 };
  const out: HlMap = new Map();
  for (const x of scored.sort((a, b) => b.hit!.rank - a.hit!.rank || a.i - b.i)) {
    const kind = x.hit!.kind;
    if (taken[kind] >= cap || out.has(x.key)) continue;
    taken[kind] += 1;
    out.set(x.key, kind);
  }
  return out;
}

export function countKinds(map?: HlMap): Record<HlKind, number> {
  const c: Record<HlKind, number> = { problem: 0, method: 0, result: 0 };
  map?.forEach((k) => { c[k] += 1; });
  return c;
}

// ── 번역 마크다운에 칠하기: 문장 앞뒤에 보이지 않는 표시를 넣고, 화면 그리기 단계(rehype)에서 <mark> 로 바꾼다 ──

export const HL_END = "";
export const HL_START: Record<HlKind, string> = { problem: "", method: "", result: "" };
export const HL_START_KIND: Record<string, HlKind> = { "": "problem", "": "method", "": "result" };

export function markMarkdown(md: string, map: HlMap): string {
  return mapMarkdownSentences(md, (s) => {
    const kind = map.get(sentenceKey(s));
    if (!kind) return s;
    const core = s.trimEnd();
    return HL_START[kind] + core + HL_END + s.slice(core.length);
  });
}
