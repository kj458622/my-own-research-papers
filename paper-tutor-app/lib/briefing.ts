/**
 * 다시 보기 브리핑 (2026-12-07)
 * 이미 만들어 둔 핵심 분석(overview.json)과 챕터 분석(analysis/chapters/*.md)만으로 슬라이드를 만든다.
 * AI를 새로 부르지 않는다. 소리는 브라우저의 읽어 주기 기능(Web Speech API)이 낸다.
 */
import type { PaperBundle } from "./types";

export type BriefScope = "key" | "all";
export type BriefLine = { text: string; say: string; bullet?: boolean };
export type BriefSlide = {
  key: string;
  group: string;
  title: string;
  sub?: string;
  lines: BriefLine[];
  sectionId?: string;
  importance?: string;
  source?: string;
};
export type SpeechItem = { li: number; say: string };

const ABBR = /(?:^|[\s(])(?:Figs?|Tabs?|Eqs?|Sec|al|vs|cf|e\.g|i\.e|No|approx|Ref|etc|Ch|pp?)$/i;

/** 문단을 문장으로 나눈다. "Fig. 3", "Tab. 1" 같은 약어와 $수식$ 안의 마침표에서는 끊지 않는다. */
export function splitSentences(text: string): string[] {
  const src = String(text || "").replace(/\s+/g, " ").trim();
  if (!src) return [];
  const out: string[] = [];
  const re = /[.!?](?=\s)/g;
  let start = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const end = m.index + 1;
    const piece = src.slice(start, end);
    if (((piece.match(/\$/g) || []).length) % 2 === 1) continue;
    if (ABBR.test(src.slice(start, m.index))) continue;
    out.push(piece.trim());
    start = end;
  }
  const rest = src.slice(start).trim();
  if (rest) out.push(rest);
  return out;
}

/** 문장을 한 슬라이드에 들어갈 만큼씩 묶는다. */
function chunk(sentences: string[], maxChars = 340, maxCount = 4): string[][] {
  const groups: string[][] = [];
  let cur: string[] = [];
  let len = 0;
  for (const s of sentences) {
    if (cur.length && (cur.length >= maxCount || len + s.length > maxChars)) {
      groups.push(cur);
      cur = [];
      len = 0;
    }
    cur.push(s);
    len += s.length;
  }
  if (cur.length) groups.push(cur);
  return groups;
}

/** 소리 내어 읽을 글로 바꾼다. 수식·쪽수·절 번호 같은 괄호 출처는 화면에만 두고 읽지 않는다. */
export function toSpeech(md: string): string {
  let s = String(md || "");
  s = s.replace(/\$\$[\s\S]*?\$\$/g, " 수식");
  s = s.replace(/\$([^$]+)\$/g, (_, m: string) => {
    // 글자 모양만 바꾸는 명령(\mathrm 등) 말고 기호 명령(\in, \tau, \oplus …)이 있으면 읽으면 뜻이 깨지므로 "수식"으로 읽는다
    const symbols = (m.match(/\\[a-zA-Z]+/g) || []).filter((c) => !/^\\(?:mathrm|mathbf|mathcal|mathit|text|textbf|operatorname|boldsymbol)$/.test(c));
    if (symbols.length) return "수식";
    const plain = m
      .replace(/\\(?:mathrm|mathbf|mathcal|mathit|text|textbf|operatorname|boldsymbol)\s*\{([^}]*)\}/g, "$1")
      .replace(/\\[a-zA-Z]+/g, " ")
      .replace(/[{}^_\\]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    return plain && plain.length <= 14 ? plain : "수식";
  });
  // 원문의 조사는 수식 기호 발음에 맞춰져 있어 "수식로", "수식가"처럼 어긋난다. "수식"(받침 있음)에 맞게 고친다
  const PARTICLE: Record<string, string> = { 로: "으로", 가: "이", 와: "과", 는: "은", 를: "을", 라: "이라", 랑: "이랑" };
  s = s.replace(/수식(로|가|와|는|를|라|랑)/g, (_, p: string) => `수식${PARTICLE[p]}`);
  s = s.replace(/\s*\((?:[^()]*?(?:\d+(?:\.\d+)*\s*(?:절|장)|식\s*\d|Tab\.|Fig\.|Table|Figure|p\.\s*\d|부록)[^()]*)\)/g, "");
  s = s
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^\s*(?:[-*>]|#+)\s+/gm, "")
    .replace(/[·/]/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
  return s;
}

const line = (text: string, bullet = false): BriefLine => ({ text, say: toSpeech(text), bullet });

/** 챕터 분석 마크다운에서 "## 한 줄 요약" 부분만 꺼낸다. */
export function analysisSummary(md?: string): string {
  if (!md) return "";
  const m = md.match(/^##\s*한 줄 요약\s*\n([\s\S]*?)(?=\n#{1,2}\s|$)/m);
  return m ? m[1].trim() : "";
}

/** 긴 문단 하나를 여러 장의 슬라이드로 나눈다. 장이 여럿이면 제목 뒤에 (1/3)처럼 붙인다. */
function proseSlides(key: string, group: string, title: string, text: string): BriefSlide[] {
  const parts = chunk(splitSentences(text));
  return parts.map((sentences, i) => ({
    key: `${key}-${i}`,
    group,
    title: parts.length > 1 ? `${title} (${i + 1}/${parts.length})` : title,
    lines: sentences.map((s) => line(s))
  }));
}

export function buildSlides(paper: Pick<PaperBundle, "overview" | "sections" | "meta">, scope: BriefScope): BriefSlide[] {
  const o = paper.overview;
  if (!o) return [];
  const slides: BriefSlide[] = [];
  slides.push({
    key: "cover",
    group: "논문",
    title: o.title_ko || o.title || paper.meta.title,
    sub: o.title_ko ? o.title || paper.meta.title : undefined,
    lines: splitSentences(o.one_line).map((s) => line(s))
  });
  if (o.tldr?.length) slides.push({ key: "tldr", group: "핵심 포인트", title: `핵심 포인트 ${o.tldr.length}가지`, lines: o.tldr.map((t) => line(t, true)) });
  slides.push(...proseSlides("problem", "개요", "풀려는 문제", o.problem));
  slides.push(...proseSlides("method", "개요", "제안 방법", o.method));
  slides.push(...proseSlides("results", "개요", "주요 결과", o.results));

  const chapters = (o.chapters || []).filter((c) => scope === "all" || c.importance === "높음");
  for (const c of chapters) {
    const section = paper.sections.find((s) => s.id === c.id);
    const fromAnalysis = analysisSummary(section?.analysis);
    const summary = fromAnalysis || c.summary;
    slides.push({
      key: `ch-${c.id}`,
      group: section ? `챕터 ${section.label.split(" ")[0]}` : "챕터",
      title: c.title_ko,
      sub: section?.title,
      sectionId: section?.id,
      importance: c.importance,
      source: fromAnalysis ? "챕터 분석의 한 줄 요약" : "개요의 챕터 요약",
      lines: [...splitSentences(summary).map((s) => line(s)), ...(c.key_points || []).map((k) => line(k, true))]
    });
  }

  if (o.limitations?.length) slides.push({ key: "limits", group: "개요", title: "한계와 열린 문제", lines: o.limitations.map((t) => line(t, true)) });
  slides.push(...proseSlides("why", "개요", "왜 중요한가", o.why_it_matters));
  slides.push(...proseSlides("tip", "다음에 읽을 때", "다시 읽을 때 볼 곳", o.reading_tip));
  return slides.filter((s) => s.lines.length > 0 || s.key === "cover");
}

/** 한 슬라이드를 읽을 순서. 제목(li = -1) 다음에 줄마다 문장 단위로 끊어 읽는다 (긴 글을 한 번에 넘기면 브라우저가 중간에 끊는 일이 있다). */
export function speechQueue(slide: BriefSlide): SpeechItem[] {
  const items: SpeechItem[] = [];
  items.push({ li: -1, say: toSpeech(slide.title.replace(/\s*\(\d+\/\d+\)$/, "")) });
  slide.lines.forEach((l, li) => {
    for (const s of splitSentences(l.say)) if (s.trim()) items.push({ li, say: s });
  });
  return items.filter((i) => i.say);
}
