/**
 * 내 메모·질문 기록·논문 개요를 Notion 블록(JSON)으로 바꾼다 (2026-12-07). 파일·네트워크를 쓰지 않는다.
 *
 * Notion API 제한 (developers.notion.com/reference/request-limits)
 *   - 글자 조각(rich text) 하나는 2000자, 수식은 1000자까지
 *   - 블록 하나의 글자 조각 배열, 블록의 자식 배열은 100개까지
 * 마크다운은 앱에서 쓰는 만큼만 읽는다: 제목, 목록, 인용, 코드, 수식($, $$), 표, 굵게·기울임·코드·링크.
 */

export type RichText =
  | { type: "text"; text: { content: string; link?: { url: string } }; annotations?: { bold?: boolean; italic?: boolean; code?: boolean } }
  | { type: "equation"; equation: { expression: string } };

/** Notion 블록 하나. 자식은 block[type].children 에 둔다 (보낼 때 그대로 쓰는 모양) */
export type NBlock = { object: "block"; type: string } & Record<string, any>;

const TEXT_MAX = 2000;
const EQ_MAX = 1000;
const ARRAY_MAX = 100;
export const TABLE_ROWS_MAX = 100;

type Ann = { bold?: boolean; italic?: boolean; code?: boolean };

/** 글자를 2000자 조각으로 나눈다 */
export function text(content: string, ann?: Ann, url?: string): RichText[] {
  const out: RichText[] = [];
  const link = url && /^https?:\/\//.test(url) && url.length <= TEXT_MAX ? { url } : undefined;
  for (let i = 0; i < content.length; i += TEXT_MAX) {
    const piece: RichText = { type: "text", text: { content: content.slice(i, i + TEXT_MAX), ...(link ? { link } : {}) } };
    if (ann && (ann.bold || ann.italic || ann.code)) piece.annotations = { ...ann };
    out.push(piece);
  }
  return out;
}

const INLINE_RE = /(`[^`\n]+`)|(\$[^$\n]+\$)|(\*\*[^*\n]+\*\*)|(\[[^\]\n]+\]\((?:[^()\s]|\([^()\s]*\))+\))|(\*[^*\s][^*\n]*\*)/g;

/** 한 줄짜리 마크다운 → 글자 조각. 조각이 100개를 넘으면 꾸밈을 빼고 글자만 보낸다 */
export function inline(md: string): RichText[] {
  const out: RichText[] = [];
  let last = 0;
  for (const m of md.matchAll(INLINE_RE)) {
    const at = m.index ?? 0;
    if (at > last) out.push(...text(md.slice(last, at)));
    const tok = m[0];
    if (m[1]) out.push(...text(tok.slice(1, -1), { code: true }));
    else if (m[2]) {
      const expr = tok.slice(1, -1).trim();
      out.push(...(expr.length <= EQ_MAX ? [{ type: "equation", equation: { expression: expr } } as RichText] : text(expr, { code: true })));
    } else if (m[3]) out.push(...text(tok.slice(2, -2), { bold: true }));
    else if (m[4]) {
      const [, label, url] = tok.match(/^\[([^\]]+)\]\((.+)\)$/) || [];
      out.push(...text(label || tok, undefined, url));
    } else out.push(...text(tok.slice(1, -1), { italic: true }));
    last = at + tok.length;
  }
  if (last < md.length) out.push(...text(md.slice(last)));
  if (out.length <= ARRAY_MAX) return out;
  const plain = text(md);
  return plain.length <= ARRAY_MAX ? plain : plain.slice(0, ARRAY_MAX);
}

function block(type: string, body: Record<string, unknown>): NBlock {
  return { object: "block", type, [type]: body };
}

export const paragraph = (rich: RichText[]) => block("paragraph", { rich_text: rich });
export const heading = (level: 2 | 3, rich: RichText[], children?: NBlock[]) =>
  block(`heading_${level}`, { rich_text: rich, ...(children ? { is_toggleable: true, children } : {}) });
export const bullet = (rich: RichText[]) => block("bulleted_list_item", { rich_text: rich });
export const numbered = (rich: RichText[]) => block("numbered_list_item", { rich_text: rich });
export const quote = (rich: RichText[]) => block("quote", { rich_text: rich });
export const code = (src: string) => block("code", { rich_text: text(src).slice(0, ARRAY_MAX), language: "plain text" });
export const divider = () => block("divider", {});
export const toggle = (rich: RichText[], children: NBlock[]) => block("toggle", { rich_text: rich, children });
export const callout = (rich: RichText[], emoji: string) => block("callout", { rich_text: rich, icon: { type: "emoji", emoji } });
export const equation = (expr: string) => (expr.length <= EQ_MAX ? block("equation", { expression: expr }) : code(expr));

function splitRow(line: string): string[] {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
}

function table(rows: string[][]): NBlock[] {
  const kept = rows.slice(0, TABLE_ROWS_MAX);
  const width = Math.max(1, ...kept.map((r) => r.length));
  const out: NBlock[] = [
    block("table", {
      table_width: width,
      has_column_header: true,
      has_row_header: false,
      children: kept.map((r) => block("table_row", { cells: Array.from({ length: width }, (_, i) => inline(r[i] || "")) }))
    })
  ];
  if (rows.length > kept.length) out.push(paragraph(text(`(표가 길어 앞 ${TABLE_ROWS_MAX}줄만 보냈습니다.)`, { italic: true })));
  return out;
}

const SEP_RE = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;

/** 여러 줄 마크다운 → 블록 목록 (자식 없는 평평한 목록. 표만 줄을 자식으로 갖는다) */
export function mdToBlocks(md: string): NBlock[] {
  const lines = (md || "").replace(/\r\n?/g, "\n").split("\n");
  const out: NBlock[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push(paragraph(inline(para.join("\n"))));
    para = [];
  };
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const t = line.trim();
    if (/^```/.test(t)) {
      flush();
      const body: string[] = [];
      for (i += 1; i < lines.length && !/^```/.test(lines[i].trim()); i += 1) body.push(lines[i]);
      out.push(code(body.join("\n")));
      continue;
    }
    if (t.startsWith("$$")) {
      flush();
      if (t.length > 4 && t.endsWith("$$")) {
        out.push(equation(t.slice(2, -2).trim()));
        continue;
      }
      const body: string[] = [t.slice(2)];
      for (i += 1; i < lines.length && !lines[i].trim().endsWith("$$"); i += 1) body.push(lines[i]);
      if (i < lines.length) body.push(lines[i].trim().slice(0, -2));
      out.push(equation(body.join("\n").trim()));
      continue;
    }
    if (!t) { flush(); continue; }
    const h = t.match(/^#{1,6}\s+(.*)$/);
    if (h) { flush(); out.push(heading(3, inline(h[1]))); continue; }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)) { flush(); out.push(divider()); continue; }
    const b = t.match(/^[-*+]\s+(.*)$/);
    if (b) { flush(); out.push(bullet(inline(b[1]))); continue; }
    const n = t.match(/^\d+[.)]\s+(.*)$/);
    if (n) { flush(); out.push(numbered(inline(n[1]))); continue; }
    if (t.startsWith(">")) {
      flush();
      const body: string[] = [];
      for (; i < lines.length && lines[i].trim().startsWith(">"); i += 1) body.push(lines[i].trim().replace(/^>\s?/, ""));
      i -= 1;
      out.push(quote(inline(body.join("\n"))));
      continue;
    }
    if (t.startsWith("|") && i + 1 < lines.length && SEP_RE.test(lines[i + 1])) {
      flush();
      const rows = [splitRow(t)];
      for (i += 2; i < lines.length && lines[i].trim().startsWith("|"); i += 1) rows.push(splitRow(lines[i]));
      i -= 1;
      out.push(...table(rows));
      continue;
    }
    para.push(t);
  }
  flush();
  return out;
}

// ── 세 묶음 만들기 ─────────────────────────────────────────────────────
export type OverviewLike = {
  title?: string;
  title_ko?: string;
  one_line?: string;
  tldr?: string[];
  problem?: string;
  method?: string;
  results?: string;
  why_it_matters?: string;
  contributions?: string[];
  limitations?: string[];
};
export type QaLike = { ts: string; question: string; answer?: string; sectionId?: string; selection?: string };
export type NotionInput = {
  title: string;
  arxivId?: string;
  overview: OverviewLike | null;
  card: { memo?: string; review?: string };
  qa: QaLike[];
  sectionLabel?: (id: string) => string | undefined;
};

export const SECTION_NAMES = ["논문 개요", "내 메모·감상", "질문 기록"] as const;

export const ANCHOR_TEXT =
  "My Own Research Papers 앱에서 보낸 내용입니다. 다시 보내면 이 아래의 세 묶음(논문 개요, 내 메모·감상, 질문 기록)이 새것으로 바뀝니다. 내 생각은 이 묶음 밖에 적어 주세요.";

export function anchorBlock(): NBlock {
  return callout(text(ANCHOR_TEXT), "📌");
}

const day = (ts: string) => (ts || "").slice(0, 10);

function overviewBlocks(input: NotionInput): NBlock[] {
  const ov = input.overview;
  const out: NBlock[] = [];
  const orig = input.title;
  const arxiv = input.arxivId ? `https://arxiv.org/abs/${input.arxivId}` : "";
  out.push(paragraph([...text("원제: "), ...text(orig, { italic: true }), ...(arxiv ? [...text("  "), ...text(`arXiv ${input.arxivId}`, undefined, arxiv)] : [])]));
  if (!ov) {
    out.push(paragraph(text("아직 핵심 분석이 없습니다. 앱에서 핵심 분석을 만든 뒤 다시 보내면 채워집니다.")));
    return out;
  }
  if (ov.one_line) out.push(paragraph(inline(`**${ov.one_line.replace(/\*\*/g, "")}**`)));
  const list = (label: string, items: string[] | undefined, make: (r: RichText[]) => NBlock) => {
    const kept = (items || []).filter((t) => t && t.trim());
    if (!kept.length) return;
    out.push(heading(3, text(label)));
    for (const t of kept) out.push(make(inline(t.replace(/\n+/g, " "))));
  };
  const prose = (label: string, md: string | undefined) => {
    if (!md || !md.trim()) return;
    out.push(heading(3, text(label)));
    out.push(...mdToBlocks(md));
  };
  list("핵심 포인트", ov.tldr, numbered);
  prose("풀려는 문제", ov.problem);
  prose("제안 방법", ov.method);
  prose("주요 결과", ov.results);
  prose("왜 중요한가", ov.why_it_matters);
  list("기여", ov.contributions, bullet);
  list("한계·열린 문제", ov.limitations, bullet);
  return out;
}

function notesBlocks(input: NotionInput): NBlock[] {
  const review = (input.card.review || "").trim();
  const memo = (input.card.memo || "").trim();
  if (!review && !memo) return [paragraph(text("아직 적은 메모가 없습니다."))];
  const out: NBlock[] = [];
  if (review) out.push(heading(3, text("한 줄 평")), paragraph(inline(review)));
  if (memo) out.push(heading(3, text("메모")), ...mdToBlocks(memo));
  return out;
}

function qaBlocks(input: NotionInput): NBlock[] {
  const turns = [...input.qa].filter((q) => q && q.question).sort((a, b) => (a.ts || "").localeCompare(b.ts || ""));
  if (!turns.length) return [paragraph(text("아직 질문 기록이 없습니다."))];
  return turns.map((q) => {
    const title = q.question.replace(/\s+/g, " ").trim();
    const short = title.length > 300 ? `${title.slice(0, 300)}…` : title;
    const inside: NBlock[] = [];
    if (q.selection && q.selection.trim()) inside.push(quote(text(q.selection.trim().slice(0, 4000))));
    if (title.length > 300) inside.push(paragraph([...text("질문: ", { bold: true }), ...text(title)]));
    const answer = mdToBlocks(q.answer || "");
    inside.push(...(answer.length ? answer : [paragraph(text("(답이 없습니다)", { italic: true }))]));
    const where = q.sectionId && input.sectionLabel ? input.sectionLabel(q.sectionId) : undefined;
    inside.push(paragraph(text(`${day(q.ts)}${where ? `, ${where}에서 물음` : ""}`, { italic: true })));
    return toggle([...text(short), ...(q.ts ? text(`  (${day(q.ts)})`, { italic: true }) : [])], inside);
  });
}

/** 페이지에 넣을 세 묶음. 각 묶음은 접히는 제목(heading_2)이고 내용은 그 안에 들어간다 */
export function buildSections(input: NotionInput): NBlock[] {
  return [
    heading(2, text(SECTION_NAMES[0]), overviewBlocks(input)),
    heading(2, text(SECTION_NAMES[1]), notesBlocks(input)),
    heading(2, text(`${SECTION_NAMES[2]} (${input.qa.filter((q) => q && q.question).length})`), qaBlocks(input))
  ];
}

// ── 표(데이터베이스) 한 줄의 칸 (2026-12-07 Literature Database 템플릿 맞추기) ──
/** 표의 칸에 넣을 앱 내용. 빈 값이면 그 칸은 건드리지 않는다 */
export type RowValues = { title: string; problem: string; method: string; results: string; limitations: string; link: string; date: string };
export type RowKey = keyof RowValues;
export type ColumnMap = Partial<Record<RowKey, { name: string; type: string }>>;

/** 칸에는 글자만 넣는다: 마크다운 꾸밈 기호(굵게, 코드, 링크, 수식 $)를 빼고 글자는 그대로 둔다 */
export function plainMd(md: string): string {
  return (md || "")
    .replace(/\r\n?/g, "\n")
    .replace(/^\s*\$\$\s*$/gm, "")
    .replace(/\$\$([^$]+)\$\$/g, "$1")
    .replace(/\[([^\]\n]+)\]\((?:[^()\s]|\([^()\s]*\))+\)/g, "$1")
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/\$([^$\n]+)\$/g, "$1")
    .replace(/(^|[^*])\*([^*\s][^*\n]*)\*/g, "$1$2")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** ISO 시각 → 이 컴퓨터 시간대의 날짜(YYYY-MM-DD) */
function localDay(iso: string): string {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 논문 하나 → 칸에 넣을 값. 제목은 한국어 제목(없으면 원제), 날짜는 앱에 논문을 넣은 날 */
export function rowValues(input: NotionInput, addedAt: string): RowValues {
  const ov = input.overview;
  return {
    title: (ov?.title_ko || input.title || "").trim(),
    problem: plainMd(ov?.problem || ""),
    method: plainMd(ov?.method || ""),
    results: plainMd(ov?.results || ""),
    limitations: (ov?.limitations || [])
      .map((t) => plainMd(t).replace(/\s*\n\s*/g, " "))
      .filter(Boolean)
      .map((t) => `• ${t}`)
      .join("\n"),
    link: input.arxivId ? `https://arxiv.org/abs/${input.arxivId}` : "",
    date: localDay(addedAt)
  };
}

/** 앱 내용별로 찾을 칸 이름과 받을 수 있는 칸 종류. 이름은 대소문자·띄어쓰기·기호를 무시하고 비교한다 */
const COLUMN_NAMES: Record<Exclude<RowKey, "title">, { names: string[]; types: string[] }> = {
  problem: { names: ["Research Topic/Question", "Research Question", "Research Topic", "풀려는 문제"], types: ["rich_text"] },
  method: { names: ["Methodology", "Method", "Methods", "제안 방법"], types: ["rich_text"] },
  results: { names: ["Key findings", "Findings", "Results", "주요 결과"], types: ["rich_text"] },
  limitations: { names: ["Limitations", "Limitation", "한계", "한계·열린 문제"], types: ["rich_text"] },
  link: { names: ["Link", "URL", "arXiv"], types: ["rich_text", "url"] },
  date: { names: ["Date", "날짜"], types: ["date"] }
};
const normName = (s: string) => s.toLowerCase().replace(/[^a-z0-9가-힣]/g, "");

/** 표의 칸 목록에서 앱 내용을 넣을 칸을 고른다. 제목 칸은 이름과 상관없이 표의 제목 칸 */
export function matchColumns(properties: Record<string, { type?: string } | undefined>): ColumnMap {
  const out: ColumnMap = {};
  const entries = Object.entries(properties || {}).filter(([, p]) => p && p.type) as [string, { type: string }][];
  const t = entries.find(([, p]) => p.type === "title");
  if (t) out.title = { name: t[0], type: "title" };
  for (const key of Object.keys(COLUMN_NAMES) as Exclude<RowKey, "title">[]) {
    const { names, types } = COLUMN_NAMES[key];
    for (const want of names) {
      const hit = entries.find(([name, p]) => normName(name) === normName(want) && types.includes(p.type));
      if (hit) {
        out[key] = { name: hit[0], type: hit[1].type };
        break;
      }
    }
  }
  return out;
}

/** 칸 하나에 보낼 값. 글자 칸은 2000자 조각 100개(20만 자)까지, 링크 칸은 누르면 열리게 */
export function propertyValue(key: RowKey, type: string, value: string): Record<string, unknown> | null {
  if (type === "title") return { title: text(value.slice(0, TEXT_MAX)) };
  if (type === "rich_text") return { rich_text: (key === "link" ? text(value, undefined, value) : text(value)).slice(0, ARRAY_MAX) };
  if (type === "url") return { url: value.slice(0, TEXT_MAX) || null };
  if (type === "date") return { date: value ? { start: value } : null };
  return null;
}

/** Notion에서 읽은 칸 값 → 글자 (사용자가 직접 고쳤는지 비교할 때 쓴다) */
export function propertyPlain(p: any): string {
  if (!p || !p.type) return "";
  if (p.type === "title" || p.type === "rich_text") return (Array.isArray(p[p.type]) ? p[p.type] : []).map((r: any) => r?.plain_text ?? r?.text?.content ?? "").join("");
  if (p.type === "url") return p.url || "";
  if (p.type === "date") return p.date?.start || "";
  return "";
}

/** 블록과 그 아래 블록 수 */
export function kids(b: NBlock): NBlock[] | undefined {
  return b[b.type]?.children;
}
export function countBlocks(b: NBlock): number {
  return 1 + (kids(b) || []).reduce((a, c) => a + countBlocks(c), 0);
}
