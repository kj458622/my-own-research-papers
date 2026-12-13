/**
 * 개요 문장마다 "어느 섹션에서 나온 말인지" 찾는다 (2026-12-07 F5). AI를 새로 부르지 않는다.
 *  1) 문장에 "(4.6절)" "(1장)"처럼 절 번호가 적혀 있으면 그 섹션 → how: "cited"
 *  2) 없으면 문장과 섹션(번역 + 원문)이 함께 쓰는 낱말·숫자가 얼마나 겹치는지(BM25 점수)로 가장 가까운 섹션 → how: "guess"
 *     어림이므로 점수가 낮거나 1등과 2등이 비슷하면 고르지 않는다.
 */

export type MatchSection = { id: string; kind: string; number?: string; text: string; ko?: string };
export type SourceHit = { id: string; how: "cited" | "guess" };

// 괄호 맨 앞의 절 번호만 본다: "(4.6절)" "(1장, 3.2~3.5장)". "이미지 2장"처럼 장수를 세는 말은 피한다
const CITED_RE = /\((\d+(?:\.\d+)*)\s*(?:장|절)/;

const STOP = new Set("the and for with that this from are was were our its their which into than then these those have has been also can not but using used use based such each both more most other only over under while when where what how all any one two new via per may".split(" "));

/** 한글은 두 글자씩(조사가 붙어도 겹치게), 영어는 3자 이상 낱말, 숫자는 그대로 */
export function tokens(text: string): string[] {
  const out: string[] = [];
  const lower = text.toLowerCase();
  for (const run of lower.match(/[가-힣]+/g) || []) {
    if (run.length === 1) continue;
    for (let i = 0; i < run.length - 1; i += 1) out.push(run.slice(i, i + 2));
  }
  for (const w of lower.match(/[a-z][a-z0-9-]{2,}/g) || []) if (!STOP.has(w)) out.push(w);
  for (const n of lower.match(/\d+(?:\.\d+)?%?/g) || []) if (n.length >= 2) out.push(n);
  return out;
}

const K1 = 1.2;
const B = 0.75;

export function sourceMatcher(sections: MatchSection[]) {
  const byNumber = new Map(sections.filter((s) => s.number).map((s) => [s.number as string, s.id]));
  const docs = sections
    .filter((s) => s.kind === "body" || s.kind === "abstract" || s.kind === "appendix")
    .map((s) => {
      const tf = new Map<string, number>();
      const toks = tokens(`${s.ko || ""}\n${s.text}`);
      for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
      return { id: s.id, tf, len: toks.length };
    })
    .filter((d) => d.len > 0);
  const avg = docs.reduce((a, d) => a + d.len, 0) / Math.max(1, docs.length);
  const df = new Map<string, number>();
  for (const d of docs) for (const t of d.tf.keys()) df.set(t, (df.get(t) || 0) + 1);
  const idf = (t: string) => Math.log(1 + (docs.length - (df.get(t) || 0) + 0.5) / ((df.get(t) || 0) + 0.5));

  /** 문장 하나 → 섹션 (자신 없으면 null) */
  return (sentence: string): SourceHit | null => {
    const cited = sentence.match(CITED_RE);
    if (cited && byNumber.has(cited[1])) return { id: byNumber.get(cited[1]) as string, how: "cited" };
    const q = [...new Set(tokens(sentence))].filter((t) => df.has(t));
    if (q.length < 3 || docs.length < 2) return null;
    const scored = docs
      .map((d) => {
        let score = 0;
        for (const t of q) {
          const f = d.tf.get(t);
          if (f) score += idf(t) * ((f * (K1 + 1)) / (f + K1 * (1 - B + (B * d.len) / avg)));
        }
        return { id: d.id, score };
      })
      .sort((a, b) => b.score - a.score);
    const [first, second] = scored;
    if (!first || first.score < 4) return null;
    if (second && first.score < second.score * 1.15) return null;
    return { id: first.id, how: "guess" };
  };
}
