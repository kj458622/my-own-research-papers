/**
 * 큰 수식($$ … $$)의 줄 모양을 화면 렌더러(remark-math)가 읽는 모양으로 맞춘다 (2026-12-07).
 *
 * 번역·분석 글에는 "$$ a = b \tag{1}$$" 처럼 한 줄에 붙여 쓰거나, "$$\begin{aligned}" 로 열고
 * "\end{aligned} \tag{9}$$" 로 닫는 수식이 많다. remark-math 는 $$ 만 있는 줄로 열고 닫아야 큰 수식으로 보고,
 * 그렇지 않으면 문장 속 수식으로 읽거나 문서 끝까지 수식으로 삼킨다. 그러면 \tag 같은 것이 KaTeX 오류(빨간 글씨)가 된다.
 * 하이라이트(lib/highlight)와 Notion 보내기(lib/notionBlocks)는 이미 두 모양을 모두 큰 수식으로 읽는다.
 *
 * 바꾸는 것은 줄바꿈과 $$ 의 자리뿐이다. 글자는 바꾸지 않는다. 코드 블록 안은 건드리지 않는다.
 * 두 번 적용해도 결과가 같다.
 */
const FENCE = /^\s*(?:```|~~~)/;

export function normalizeDisplayMath(md: string): string {
  if (!md.includes("$$")) return md;
  const lines = md.split("\n");
  const out: string[] = [];
  const gapBefore = () => { if (out.length && out[out.length - 1].trim()) out.push(""); };
  const gapAfter = (i: number) => { if (i + 1 < lines.length && lines[i + 1].trim()) out.push(""); };
  let fence = false;
  let math = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!math && FENCE.test(line)) { fence = !fence; out.push(line); continue; }
    if (fence) { out.push(line); continue; }
    const ind = line.match(/^\s*/)?.[0] || "";
    const t = line.trim();
    if (!math) {
      if (!t.startsWith("$$")) { out.push(line); continue; }
      const rest = t.slice(2);
      if (!rest) { math = true; out.push(line); continue; } // 이미 바른 여는 줄
      const body = rest.endsWith("$$") ? rest.slice(0, -2) : null;
      if (body !== null && body.trim() && !body.includes("$$")) {
        // 한 줄짜리 $$…$$ 를 세 줄로
        gapBefore();
        out.push(ind + "$$", ind + body.trim(), ind + "$$");
        gapAfter(i);
        continue;
      }
      if (rest.includes("$$")) { out.push(line); continue; } // "$$a$$ 뒤에 글" 같은 줄은 그대로 둔다
      // "$$내용" 으로 여는 줄을 둘로
      gapBefore();
      out.push(ind + "$$", ind + rest.trim());
      math = true;
      continue;
    }
    if (t === "$$") { math = false; out.push(line); continue; } // 이미 바른 닫는 줄
    if (t.endsWith("$$")) {
      // "내용$$" 으로 닫는 줄을 둘로
      out.push(ind + t.slice(0, -2).trimEnd(), ind + "$$");
      gapAfter(i);
      math = false;
      continue;
    }
    out.push(line);
  }
  return out.join("\n");
}
