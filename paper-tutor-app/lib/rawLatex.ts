/**
 * 영어 원문에 $ 표시 없이 섞여 있는 LaTeX 수식을 찾아낸다 (2026-12-07).
 *
 * 원문 텍스트는 PDF에서 뽑아 온 것이라, 큰 수식이 "defined as: \mathcal {L}_{\text {BA}} = \sum ..., \label {eq:BA} (1) where ..."
 * 처럼 문장 속에 LaTeX 글자 그대로 들어 있다. 여기서는 그 구간만 골라 수식으로 표시하고 나머지는 글로 둔다.
 *
 * - 찾는 법: "\mathbf" 같은 명령어(\ + 영문 2자 이상)를 기준으로, 앞뒤의 "수식처럼 생긴 낱말"을 붙여 나간다.
 *   where, is 같은 영어 낱말(글자 2개 이상이 이어진 낱말)이나 "as:" 처럼 쌍점으로 끝나는 낱말에서 멈춘다. 중괄호 안은 끝까지 함께 묶는다.
 * - 바로 뒤의 "(9)" 같은 식 번호는 그 수식의 번호로 붙인다. \label, \vspace, \nonumber 는 화면에 필요 없어 뺀다.
 * - 글자는 바꾸지 않는다. 나눈 조각의 raw 를 이어 붙이면 원래 글과 같다. 수식으로 그리지 못하면 쓰는 쪽에서 raw 를 그대로 보여 준다.
 */

import katex from "katex";

export type RawPart =
  | { kind: "text"; raw: string }
  | { kind: "math"; raw: string; tex: string; tag?: string; display: boolean };
export type MathPart = Extract<RawPart, { kind: "math" }>;

const ANCHOR = /\\[a-zA-Z]{2,}/g;
const TOKEN = /\S+/g;
const TAG = /^\((\d{1,3}|[IVX]{1,6})\)$/;
const MATH_SIGN = /[\\_^{}=&|]/;
const MATHY_CORE = /[=_^]|\\(?:frac|sum|prod|int|mathbb|mathbf|mathcal|mathrm|left|begin|arg|min|max|exp|log)\b/;
const LEFT_STOP = new Set(["a", "A", "an"]);
/** 수식에 끌어들이지 않을 글: 인용 번호 [14, 40], 쪽 표시 (p.3) */
const KEEP_TEXT = /\[\d{1,3}(?:\s*[,–-]\s*\d{1,3})*\]|\(p\.\d+\)/g;

type Tok = { start: number; end: number; text: string; keep: boolean };

/** 수식 조각처럼 생긴 낱말인가: 수식 기호가 있거나, 명령어를 빼고 나면 글자가 두 개 이상 이어지지 않는다 */
function mathy(text: string): boolean {
  if (MATH_SIGN.test(text)) return true;
  return !/\p{L}{2,}/u.test(text.replace(/\\[a-zA-Z]+/g, ""));
}

/** 중괄호 깊이 변화. \{ \} 는 글자 그대로의 괄호라 세지 않는다 */
function braceDelta(text: string): number {
  let d = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if ((c === "{" || c === "}") && text[i - 1] === "\\") continue;
    if (c === "{") d++;
    else if (c === "}") d--;
  }
  return d;
}

/** KaTeX 에 넘길 모양으로: 화면에 필요 없는 명령만 뺀다 */
function cleanTex(raw: string): string {
  return raw
    .replace(/\\label\s*\{[^{}]*\}/g, "")
    .replace(/\\vspace\s*\{[^{}]*\}/g, "")
    .replace(/\\(?:nonumber|notag)\b/g, "")
    .trim();
}

export function splitRawLatex(text: string): RawPart[] {
  if (!text.includes("\\")) return [{ kind: "text", raw: text }];
  const keep = [...text.matchAll(KEEP_TEXT)].map((m) => [m.index ?? 0, (m.index ?? 0) + m[0].length]);
  const toks: Tok[] = [...text.matchAll(TOKEN)].map((m) => {
    const start = m.index ?? 0;
    const end = start + m[0].length;
    return { start, end, text: m[0], keep: keep.some(([a, b]) => start < b && a < end) };
  });
  const ok = (t: Tok) => !t.keep && mathy(t.text);
  const parts: RawPart[] = [];
  let cursor = 0; // 이미 나눈 글자 위치
  let floor = 0; // 다음 수식이 왼쪽으로 넓힐 수 있는 첫 낱말
  for (const a of text.matchAll(ANCHOR)) {
    const at = a.index ?? 0;
    if (at < cursor) continue;
    const ai = toks.findIndex((t) => t.start <= at && at < t.end);
    if (ai < floor) continue;
    // 왼쪽으로 넓히기
    let j = ai;
    while (j - 1 >= floor) {
      const t = toks[j - 1];
      if (t.text.endsWith(":") || LEFT_STOP.has(t.text) || !ok(t)) break;
      j--;
    }
    // 오른쪽으로 넓히기 (중괄호 안은 함께)
    let depth = 0;
    let k = j;
    while (k < toks.length) {
      const t = toks[k];
      if (depth <= 0 && k > ai && !ok(t)) break;
      depth += braceDelta(t.text);
      k++;
    }
    // 끝의 식 번호
    let tag: string | undefined;
    let last = k - 1;
    const tm = toks[last].text.match(TAG);
    if (tm && last > j) {
      tag = tm[1];
      last--;
    }
    const s = toks[j].start;
    const e = toks[last].end;
    const tex = cleanTex(text.slice(s, e));
    if (tex.length < 3 || !MATHY_CORE.test(tex) || depth !== 0) {
      floor = k;
      continue;
    }
    if (s > cursor) parts.push({ kind: "text", raw: text.slice(cursor, s) });
    const end = toks[k - 1].end;
    // 식 번호나 \label 이 있거나, 문단 끝에 오거나, 여러 줄이거나 길면 가운데 한 줄로 크게 보인다
    const rest = text.slice(end).trim();
    const display = Boolean(tag) || /\\label\b/.test(text.slice(s, end)) || !rest || /&|\\\\/.test(tex) || tex.length > 80;
    parts.push({ kind: "math", raw: text.slice(s, end), tex, tag, display });
    cursor = end;
    floor = k;
  }
  if (cursor < text.length) parts.push({ kind: "text", raw: text.slice(cursor) });
  return parts.length ? parts : [{ kind: "text", raw: text }];
}

const CACHE = new Map<string, string | null>();

/**
 * 찾은 수식을 KaTeX 로 그린 HTML. 그대로 한 번, 안 되면 aligned 로 감싸 한 번 더 그려 보고, 둘 다 안 되면 null.
 * (trust 를 켜지 않은 KaTeX 출력이라 화면에 넣어도 안전하다)
 */
export function renderRawMath(p: MathPart): string | null {
  const key = `${p.display ? "D" : "i"}|${p.tag ?? ""}|${p.tex}`;
  const hit = CACHE.get(key);
  if (hit !== undefined) return hit;
  const tag = p.tag ? `\\tag{${p.tag}}` : "";
  const tries: [string, boolean][] = [
    [p.tex + tag, p.display],
    [`\\begin{aligned}${p.tex}\\end{aligned}${tag}`, true],
  ];
  let html: string | null = null;
  for (const [tex, displayMode] of tries) {
    try {
      html = katex.renderToString(tex, { displayMode, throwOnError: true, strict: "ignore" });
      break;
    } catch {
      // 다음 모양으로 다시 그려 본다
    }
  }
  if (CACHE.size > 500) CACHE.clear();
  CACHE.set(key, html);
  return html;
}
