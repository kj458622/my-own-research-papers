/**
 * 참고문헌 섹션 원문을 번호별 항목으로 나누고, 본문의 인용 번호([12], [3, 5–7])를 읽는다 (2026-12-07 F4).
 * 파일을 읽지 않고 글자만 다루므로 서버와 브라우저 양쪽에서 쓴다.
 *
 * 다루는 형식
 *   [1] Authors. Title. Venue, year. 2, 6   (CVPR·NeurIPS: 끝의 숫자는 '인용된 쪽'이라 지운다)
 *   1. Abadi, M., ...: Title (2015)          (Springer)
 *   1. P. Anderson, ..., “Title,” in ...     (IEEE)
 * 번호 없는 저자-연도 형식(rt-1 등)은 본문 인용도 번호가 아니므로 다루지 않는다.
 */
export type RefEntry = { n: number; text: string; title?: string; slug?: string };

const BRACKET_RE = /\[(\d{1,3})\]\s+/g;
// "1. Abadi" — 앞이 글 처음이거나 마침표·괄호 뒤, 뒤가 대문자일 때만 번호로 본다 ("kitti 2. arXiv" 같은 제목 속 숫자를 피한다)
const NUMDOT_RE = /(?<=^|[.)\]”"]\s+)(\d{1,3})\.\s+(?=\p{Lu})/gmu;

function clean(text: string) {
  const flat = text.replace(/\[p\.\d+\]/g, " ").replace(/\s+/g, " ").trim();
  // 끝의 '인용된 쪽' 번호(". 2, 6, 7")를 지운다. 단 "vol. 3", "no. 2" 처럼 번호가 항목의 일부인 경우는 둔다
  const tail = flat.match(/^(.*?(\S+)\.)\s+(?:\d{1,3},\s*)*\d{1,3}$/);
  return tail && !/^(vol|no|pp|p|ch|sec|part)$/i.test(tail[2]) ? tail[1] : flat;
}

function splitNumbered(body: string, re: RegExp): RefEntry[] {
  const marks: { n: number; at: number; end: number }[] = [];
  let expect = 1;
  for (const m of body.matchAll(re)) {
    const n = Number(m[1]);
    if (n !== expect) continue;
    marks.push({ n, at: m.index ?? 0, end: (m.index ?? 0) + m[0].length });
    expect += 1;
  }
  return marks
    .map((mk, i) => ({ n: mk.n, text: clean(body.slice(mk.end, i + 1 < marks.length ? marks[i + 1].at : undefined)) }))
    .filter((e) => e.text.length > 10);
}

/** 참고문헌 항목에서 논문 제목을 어림한다. 못 찾으면 undefined */
export function refTitle(text: string): string | undefined {
  const quoted = text.match(/[“"]([^”"]{8,}?)[,.]?[”"]/);
  if (quoted) return quoted[1].replace(/[,.]$/, "").trim();
  const springer = text.match(/^.{3,}?\p{Lu}\.(?:\p{Lu}\.)*:\s+(.+)$/u);
  if (springer) {
    const t = springer[1].split(/\.\s+In:|\s\((?:19|20)\d\d\)|\.\s/)[0].trim();
    return t.length >= 8 ? t : undefined;
  }
  const chunks = text.split(/\.\s+/);
  for (let i = 0; i < chunks.length - 1; i += 1) {
    if (/(?:^|[\s.,-])\p{Lu}$/u.test(chunks[i])) continue; // 이름의 머리글자(J. Smith)
    const t = chunks[i + 1].trim();
    return t.length >= 8 ? t : undefined;
  }
  return undefined;
}

/** 참고문헌 섹션 원문 → 번호별 항목. 번호가 1부터 이어지지 않으면 빈 배열 */
export function parseReferences(sectionText: string): RefEntry[] {
  const body = sectionText.replace(/^#.*\n+/, "");
  let entries = splitNumbered(body, BRACKET_RE);
  if (entries.length < 3) entries = splitNumbered(body, NUMDOT_RE);
  if (entries.length < 3) return [];
  return entries.map((e) => ({ ...e, title: refTitle(e.text) }));
}

/** 본문 속 인용 번호 묶음: "[14, 40, 42]" "[3–5]" */
export const CITE_RE = /\[(\d{1,3}(?:\s*[,–-]\s*\d{1,3})*)\]/g;

/** "14, 40, 3–5" → [14, 40, 3, 4, 5]. 범위는 30개까지만 편다 */
export function citeNumbers(inner: string): number[] {
  const out: number[] = [];
  for (const part of inner.split(",")) {
    const range = part.match(/(\d+)\s*[–-]\s*(\d+)/);
    if (range) {
      const a = Number(range[1]);
      const b = Number(range[2]);
      if (b >= a && b - a <= 30) for (let n = a; n <= b; n += 1) out.push(n);
    } else if (part.trim()) out.push(Number(part.trim()));
  }
  // "[4, 4, 9]"처럼 같은 번호가 두 번 적힌 원문도 있어 한 번만 남긴다
  return [...new Set(out.filter((n) => Number.isFinite(n) && n > 0))];
}

/** 제목 비교용: 소문자, 글자·숫자만 */
export function normTitle(text: string) {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
