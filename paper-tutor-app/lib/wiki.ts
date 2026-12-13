/**
 * 나만의 도서관 — LLM Wiki 방식의 도서관 층 (2026-11-30)
 *
 * 세 층
 *   1) 원문: papers/<slug>/ — 고치지 않는다. 새 파일(card.json, diagrams/)만 더한다.
 *   2) 도서관 위키: library/ — 개념·비교·저장한 답 페이지, index.md, log.md
 *   3) 규칙 문서: library/LIBRARY.md — 사용자와 AI가 함께 고친다.
 *
 * 개념 페이지는 각 논문 용어집(analysis/overview.json glossary)에서 결정적으로 만든다.
 * 정의는 논문마다 나란히 보여 주고 하나로 합치지 않는다. 합친 글(종합)은 AI 초안으로 따로 표시한다.
 */
import fs from "node:fs";
import path from "node:path";
import { ROOT, PAPERS_DIR, paperDir, readJson, writeJson, readQa, readMeta, readOverview, readSections, readSectionText, readStatus, listPapers, slugify, overviewPath } from "./library";
import type { LibraryEntry, Overview } from "./types";

export const LIB_DIR = path.join(ROOT, "library");
export const WIKI_DIR = path.join(LIB_DIR, "wiki");
const STATE_FILE = path.join(LIB_DIR, "library.json");
const CONCEPTS_FILE = path.join(LIB_DIR, "concepts.json");
const RULES_FILE = path.join(LIB_DIR, "LIBRARY.md");
const INDEX_FILE = path.join(LIB_DIR, "index.md");
const LOG_FILE = path.join(LIB_DIR, "log.md");
const QA_FILE = path.join(LIB_DIR, "qa", "history.json");
const LINT_FILE = path.join(LIB_DIR, "lint", "latest.json");
export const CONCEPT_DIR = path.join(WIKI_DIR, "concepts");
export const COMPARE_DIR = path.join(WIKI_DIR, "comparisons");
export const ANSWER_DIR = path.join(WIKI_DIR, "answers");
export const CONTRA_FILE = path.join(WIKI_DIR, "contradictions.md");
const RELATIONS_FILE = path.join(WIKI_DIR, "diagrams", "relations.mmd");

/** 개념 페이지가 되려면 가져온 논문 몇 편의 용어집에 나와야 하는가 */
export const CONCEPT_MIN_PAPERS = 2;
/** 가져오기 승인 화면에 보여 줄 바뀌는 페이지 수 상한 */
export const INGEST_PREVIEW_MAX = 15;

// ── 타입 ────────────────────────────────────────────────────────────────
export type ReadStatus = "읽을 것" | "읽는 중" | "끝";
export const READ_STATUSES: ReadStatus[] = ["읽을 것", "읽는 중", "끝"];
export const NO_SHELF = "미분류";

/** status_by: "나" = 내가 고른 상태, "자동" = 질문 기록·메모를 보고 앱이 '읽는 중'으로 본 것(파일에는 쓰지 않음) */
export type Card = { shelf: string; tags: string[]; status: ReadStatus; memo: string; review: string; updated_at: string; status_by?: "나" | "자동" };
export type PaperLink = { id: string; a: string; b: string; note: string; by: "나" | "제안"; approved: boolean; created_at: string };
export type SavedQuery = { id: string; q: string; created_at: string };
export type SynonymMerge = { id: string; into: string; terms: string[]; approved_at: string };
export type ComparisonMeta = { slug: string; title: string; papers: string[]; generated_at: string; model?: string; checked: boolean };
export type AnswerMeta = { slug: string; question: string; saved_at: string; papers: string[] };

export type LibraryState = {
  version: 1;
  created_at: string;
  shelves: string[];
  links: PaperLink[];
  savedQueries: SavedQuery[];
  synonyms: SynonymMerge[];
  ingested: Record<string, string>;
  ignoredDuplicates: string[];
  comparisons: ComparisonMeta[];
  answers: AnswerMeta[];
};

export type Synthesis = { text: string; generated_at: string; model?: string; basis: string[]; checked: boolean };
export type ConceptStore = Record<string, { synthesis?: Synthesis }>;

export type ConceptDef = { slug: string; title: string; added_at: string; term: string; ko: string; definition: string };
export type Concept = {
  slug: string;
  term: string;
  aliases: string[];
  ko: string[];
  papers: ConceptDef[];
  synthesis?: Synthesis;
  /** 종합을 쓴 뒤 논문이 더해지거나 빠졌으면 true */
  stale: boolean;
};

export type LibPaper = LibraryEntry & { card: Card; ingested: string | null; duplicateOf: string | null; one_line?: string };

export type QaEntry = { id: string; ts: string; question: string; answer: string; model?: string; durationMs?: number; saved?: string };

export type LintIssue = { kind: string; level: "높음" | "중간" | "낮음"; text: string; targets?: string[]; action?: { type: string; payload: unknown } };
export type LintReport = { ran_at: string; issues: LintIssue[]; ai?: { ran_at: string; found: number; model?: string } };

// ── 유틸 ────────────────────────────────────────────────────────────────
export const today = () => new Date().toISOString().slice(0, 10);
export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

function writeText(file: string, text: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, "utf8");
}
function readText(file: string): string {
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
}
/** 용어 비교용: 소문자, 공백 정리 */
export function normTerm(term: string) {
  return term.toLowerCase().replace(/\s+/g, " ").trim();
}
/** 동의어 후보용: 괄호·하이픈·복수형을 떼어 낸 모양 */
export function looseTerm(term: string) {
  return normTerm(term)
    .replace(/\([^)]*\)/g, " ")
    .replace(/[-_/]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w))
    .join(" ");
}
function normTitle(title: string) {
  return title.toLowerCase().replace(/[^a-z0-9가-힣]+/g, " ").trim();
}
function mdEscape(text: string) {
  return text.replace(/\|/g, "\\|").replace(/\n+/g, " ");
}

// ── 상태 읽기·쓰기 ──────────────────────────────────────────────────────
function emptyState(): LibraryState {
  return { version: 1, created_at: new Date().toISOString(), shelves: [], links: [], savedQueries: [], synonyms: [], ingested: {}, ignoredDuplicates: [], comparisons: [], answers: [] };
}
export function readState(): LibraryState {
  return { ...emptyState(), ...readJson<Partial<LibraryState>>(STATE_FILE, {}) } as LibraryState;
}
export function writeState(state: LibraryState) {
  writeJson(STATE_FILE, state);
}
export function readConceptStore(): ConceptStore {
  return readJson<ConceptStore>(CONCEPTS_FILE, {});
}
export function writeConceptStore(store: ConceptStore) {
  writeJson(CONCEPTS_FILE, store);
}

const cardPath = (slug: string) => path.join(paperDir(slug), "card.json");
export function defaultCard(): Card {
  return { shelf: NO_SHELF, tags: [], status: "읽을 것", memo: "", review: "", updated_at: "" };
}
function readStoredCard(slug: string): Card {
  return { ...defaultCard(), ...readJson<Partial<Card>>(cardPath(slug), {}) };
}
/**
 * 읽기 상태 자동 반영 (2026-12-07)
 * 내가 상태를 고른 적이 없고(status_by !== "나") 아직 '읽을 것'인데,
 * 이 논문에 질문한 기록이 있거나 메모·한 줄 평을 썼으면 '읽는 중'으로 본다.
 * 파일은 고치지 않고 읽을 때만 계산한다. '끝'은 내가 정한다.
 */
export function readCard(slug: string): Card {
  const card = readStoredCard(slug);
  if (card.status === "읽을 것" && card.status_by !== "나") {
    const touched = readQa(slug).length > 0 || card.memo.trim() !== "" || card.review.trim() !== "";
    if (touched) return { ...card, status: "읽는 중", status_by: "자동" };
  }
  return card;
}
export function writeCard(slug: string, patch: Partial<Card>): Card {
  const { status_by: _ignored, ...rest } = patch;
  const shown = readCard(slug);
  const card: Card = { ...readStoredCard(slug), ...rest, updated_at: new Date().toISOString() };
  // 화면에 보이던 상태와 다르게 골랐을 때만 '내가 정한 상태'로 적는다. 메모만 저장할 때는 자동 판단을 그대로 둔다.
  if ("status" in rest && rest.status !== shown.status) card.status_by = "나";
  else if (shown.status_by === "자동" && rest.status === shown.status) { card.status = "읽을 것"; delete card.status_by; }
  if (!READ_STATUSES.includes(card.status)) card.status = "읽을 것";
  card.tags = Array.from(new Set((card.tags || []).map((t) => String(t).trim()).filter(Boolean))).slice(0, 20);
  card.shelf = String(card.shelf || NO_SHELF).trim() || NO_SHELF;
  card.memo = String(card.memo || "").slice(0, 20000);
  card.review = String(card.review || "").slice(0, 300);
  writeJson(cardPath(slug), card);
  return card;
}

export function appendLog(kind: string, text: string) {
  const line = `## [${today()}] ${kind} | ${text.replace(/\n+/g, " ").slice(0, 160)}\n`;
  if (!fs.existsSync(LOG_FILE)) writeText(LOG_FILE, "# 도서관 기록 (log.md)\n\n가져오기·묻기·점검을 날짜순으로 한 줄씩 적습니다. 새 줄은 맨 아래에 붙습니다.\n\n");
  fs.appendFileSync(LOG_FILE, line, "utf8");
}
export function readLog(): string {
  return readText(LOG_FILE);
}

// ── 규칙 문서 ───────────────────────────────────────────────────────────
const RULES_TEMPLATE = `# 도서관 규칙 (LIBRARY.md)

이 파일은 나만의 도서관이 어떻게 쌓이는지 적은 규칙 문서입니다. 나와 AI가 함께 고칩니다.
LLM Wiki(Karpathy, 2026-04-04)의 세 층·세 작업 방식을 논문 읽기에 맞췄습니다.

## 세 층
1. **원문** \`papers/<논문>/\` — PDF, 섹션 원문, 번역, 분석. 도서관 작업은 원문을 고치지 않습니다. 카드(card.json)와 다이어그램(diagrams/)만 더합니다.
2. **도서관 위키** \`library/\` — 개념 페이지, 비교 페이지, 저장한 답, index.md, log.md.
3. **규칙 문서** — 이 파일.

## 카드 양식 (papers/<논문>/card.json)
- 서가: 한 논문은 서가 하나에 꽂습니다. 없으면 "${NO_SHELF}".
- 태그: 여러 개. 자유롭게.
- 읽기 상태: 읽을 것 / 읽는 중 / 끝. 질문을 했거나 메모·한 줄 평을 쓴 논문은 내가 바꾸기 전까지 '읽는 중'으로 봅니다. '끝'은 내가 정합니다.
- 메모, 한 줄 평: **내가 씁니다.** AI는 쓰지 않습니다.

## 서가 목록
(앱의 서가 탭에서 더하면 library.json에 저장됩니다.)

## 개념 페이지
- 가져온 논문 ${CONCEPT_MIN_PAPERS}편 이상의 용어집에 같은 용어가 나오면 개념 페이지를 만듭니다.
- 논문마다의 정의를 **나란히** 보여 주고 숨기거나 합치지 않습니다. 논문은 추가한 날짜가 늦은 것부터, 같으면 제목 순입니다.
- "종합"은 AI 초안입니다. 읽고 맞으면 "확인함"으로 바꿉니다. 논문이 더해지면 "다시 볼 것"으로 바뀝니다.
- 동의어 합치기는 점검에서 후보를 보여 주고 내가 승인할 때만 합칩니다.

## 세 작업
- **가져오기**: 새 논문을 도서관에 넣습니다. 바뀔 페이지(최대 ${INGEST_PREVIEW_MAX}개)를 먼저 보여 주고, 내가 승인하면 반영합니다.
- **묻기**: index.md → 개념 페이지 → 원문 섹션 순서로 읽고 답합니다. 근거는 [논문이름 p.쪽]으로 붙입니다. 좋은 답은 내가 "저장"을 누를 때만 페이지가 됩니다.
- **점검**: 쓰는 역할과 따로, 검수 역할이 봅니다. 중복 논문, 고립된 페이지, 페이지 없는 용어, 잘못된 쪽 번호, 다시 볼 종합·비교, 동의어 후보, (선택) 논문 사이 모순.

## 지킬 것
- 원문에 없는 내용은 쓰지 않습니다. 모르면 [확인 필요].
- 모순은 덮지 않고 wiki/contradictions.md에 따로 모읍니다.
- 바깥으로 나가는 것은 논문 찾기의 검색어뿐입니다(arXiv 검색).
`;
export function ensureRules() {
  if (!fs.existsSync(RULES_FILE)) writeText(RULES_FILE, RULES_TEMPLATE);
}
export function readRules() {
  ensureRules();
  return readText(RULES_FILE);
}
export function writeRules(text: string) {
  writeText(RULES_FILE, text.slice(0, 200000));
}

// ── 논문 목록 + 중복 ────────────────────────────────────────────────────
/** 같은 arXiv ID 또는 같은 제목. 먼저 들어온 쪽을 원본으로 본다. 결과: 중복본 slug → 원본 slug */
export function findDuplicates(entries: LibraryEntry[], ignored: string[] = []): Record<string, string> {
  const byKey = new Map<string, LibraryEntry[]>();
  for (const e of entries) {
    const keys = new Set<string>();
    const id = (e.arxiv_id || "").replace(/v\d+$/, "").trim();
    if (id) keys.add("arxiv:" + id);
    const t = normTitle(e.title || "");
    if (t.length > 8) keys.add("title:" + t);
    for (const k of keys) byKey.set(k, [...(byKey.get(k) || []), e]);
  }
  const dup: Record<string, string> = {};
  for (const group of byKey.values()) {
    if (group.length < 2) continue;
    const sorted = [...group].sort((a, b) => (a.added_at || "").localeCompare(b.added_at || "") || a.slug.localeCompare(b.slug));
    const original = sorted[0];
    for (const other of sorted.slice(1)) {
      if (ignored.includes(pairKey(original.slug, other.slug))) continue;
      if (!dup[other.slug]) dup[other.slug] = original.slug;
    }
  }
  return dup;
}
export const pairKey = (a: string, b: string) => [a, b].sort().join("|");

export function libraryPapers(state = readState()): LibPaper[] {
  const entries = listPapers();
  const dup = findDuplicates(entries, state.ignoredDuplicates);
  return entries.map((e) => ({
    ...e,
    card: readCard(e.slug),
    ingested: state.ingested[e.slug] || null,
    duplicateOf: dup[e.slug] || null,
    one_line: readOverview(e.slug)?.one_line
  }));
}

// ── 개념 만들기 ─────────────────────────────────────────────────────────
function synonymMap(state: LibraryState): Map<string, string> {
  const map = new Map<string, string>();
  for (const s of state.synonyms) for (const t of s.terms) map.set(normTerm(t), normTerm(s.into));
  return map;
}

/** 가져온 논문(또는 extra 를 더한 가정)의 용어집으로 개념 목록을 만든다. */
export function buildConcepts(state = readState(), extraSlug?: string): Concept[] {
  const store = readConceptStore();
  const syn = synonymMap(state);
  const slugs = Object.keys(state.ingested).filter((s) => fs.existsSync(paperDir(s)));
  if (extraSlug && !slugs.includes(extraSlug)) slugs.push(extraSlug);
  const groups = new Map<string, { terms: Set<string>; defs: ConceptDef[] }>();
  for (const slug of slugs) {
    const ov = readOverview(slug);
    if (!ov) continue;
    const added_at = readStatus(slug).added_at || "";
    const title = ov.title_ko || ov.title || readMeta(slug)?.title || slug;
    const seen = new Set<string>();
    for (const g of ov.glossary || []) {
      if (!g?.term) continue;
      const n = normTerm(g.term);
      const key = syn.get(n) || n;
      if (seen.has(key)) continue;
      seen.add(key);
      const group = groups.get(key) || { terms: new Set<string>(), defs: [] };
      group.terms.add(g.term.trim());
      group.defs.push({ slug, title, added_at, term: g.term.trim(), ko: (g.ko || "").trim(), definition: (g.definition || "").trim() });
      groups.set(key, group);
    }
  }
  const concepts: Concept[] = [];
  const usedSlugs = new Set<string>();
  for (const [key, group] of groups) {
    if (group.defs.length < CONCEPT_MIN_PAPERS) continue;
    const defs = [...group.defs].sort((a, b) => b.added_at.localeCompare(a.added_at) || a.title.localeCompare(b.title));
    const merge = state.synonyms.find((s) => normTerm(s.into) === key);
    const term = merge?.into || defs[defs.length - 1].term; // 가장 먼저 들어온 논문의 표기
    let slug = slugify(term, 50);
    while (usedSlugs.has(slug)) slug += "-x";
    usedSlugs.add(slug);
    const synthesis = store[slug]?.synthesis;
    const basis = defs.map((d) => d.slug).sort();
    const stale = Boolean(synthesis && synthesis.basis.slice().sort().join(",") !== basis.join(","));
    concepts.push({
      slug,
      term,
      aliases: Array.from(group.terms).filter((t) => t !== term),
      ko: Array.from(new Set(defs.map((d) => d.ko).filter(Boolean))),
      papers: defs,
      synthesis,
      stale
    });
  }
  return concepts.sort((a, b) => b.papers.length - a.papers.length || a.term.localeCompare(b.term));
}

export function renderConceptPage(c: Concept, all: Concept[]): string {
  const lines: string[] = [];
  lines.push(`# ${c.term}${c.ko.length ? ` (${c.ko.join(" / ")})` : ""}`, "");
  lines.push(`> 논문 ${c.papers.length}편의 용어집에서 자동으로 모은 페이지입니다. 정의는 논문마다 따로 보여 줍니다.`);
  if (c.aliases.length) lines.push(`> 같은 개념으로 묶은 다른 표기: ${c.aliases.join(", ")}`);
  lines.push("", "## 논문마다의 정의", "");
  for (const d of c.papers) {
    lines.push(`### ${d.title}`, "");
    lines.push(`- 논문: \`${d.slug}\` · 추가 ${d.added_at.slice(0, 10) || "[확인 필요]"}`);
    if (d.term !== c.term) lines.push(`- 이 논문의 표기: ${d.term}`);
    if (d.ko) lines.push(`- 한국어: ${d.ko}`);
    lines.push(`- 정의: ${d.definition || "[확인 필요]"}`);
    lines.push(`- 근거: papers/${d.slug}/analysis/overview.json (용어집)`, "");
  }
  lines.push("## 종합", "");
  if (c.synthesis) {
    const label = c.stale ? "AI 초안 · 다시 볼 것 (논문이 바뀜)" : c.synthesis.checked ? "확인함" : "AI 초안";
    lines.push(`> ${label} · ${c.synthesis.generated_at.slice(0, 10)}`, "", c.synthesis.text, "");
  } else {
    lines.push("아직 없습니다. 앱의 개념 탭에서 \"종합 초안 만들기\"를 누르면 AI가 위 정의만 보고 씁니다.", "");
  }
  const related = all
    .filter((o) => o.slug !== c.slug)
    .map((o) => ({ o, n: o.papers.filter((p) => c.papers.some((q) => q.slug === p.slug)).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, 8);
  if (related.length) {
    lines.push("## 같은 논문에 함께 나오는 개념", "");
    for (const { o, n } of related) lines.push(`- [${o.term}](${o.slug}.md) — 논문 ${n}편에서 함께`);
    lines.push("");
  }
  return lines.join("\n");
}

// ── 관계도 (결정적) ─────────────────────────────────────────────────────
function mmLabel(text: string, max = 38) {
  const t = text.replace(/["\[\]{}()<>|#;`]/g, " ").replace(/\s+/g, " ").trim();
  return t.length > max ? t.slice(0, max - 1) + "…" : t;
}
export function relationPairs(concepts: Concept[], state: LibraryState) {
  const pairs = new Map<string, { a: string; b: string; shared: string[] }>();
  for (const c of concepts) {
    const ps = c.papers.map((p) => p.slug);
    for (let i = 0; i < ps.length; i++)
      for (let j = i + 1; j < ps.length; j++) {
        const k = pairKey(ps[i], ps[j]);
        const [a, b] = k.split("|");
        const cur = pairs.get(k) || { a, b, shared: [] };
        cur.shared.push(c.term);
        pairs.set(k, cur);
      }
  }
  const linked = new Set(state.links.filter((l) => l.approved).map((l) => pairKey(l.a, l.b)));
  return Array.from(pairs.values()).map((p) => ({ ...p, linked: linked.has(pairKey(p.a, p.b)) }));
}
export function renderRelations(papers: LibPaper[], concepts: Concept[], state: LibraryState): string {
  const inLib = papers.filter((p) => p.ingested);
  const id = new Map(inLib.map((p, i) => [p.slug, `p${i}`]));
  const lines = ["%% 논문 사이 관계도 — 내가 이은 연결(굵은 선)과 같은 개념(점선)으로 자동으로 그립니다.", "graph LR"];
  const shelves = new Map<string, LibPaper[]>();
  for (const p of inLib) shelves.set(p.card.shelf, [...(shelves.get(p.card.shelf) || []), p]);
  let si = 0;
  for (const [shelf, list] of shelves) {
    lines.push(`  subgraph s${si++}["${mmLabel(shelf, 30)}"]`);
    for (const p of list) lines.push(`    ${id.get(p.slug)}["${mmLabel(p.title_ko || p.title)}"]`);
    lines.push("  end");
  }
  for (const l of state.links.filter((l) => l.approved)) {
    if (!id.has(l.a) || !id.has(l.b)) continue;
    lines.push(`  ${id.get(l.a)} ==>|${mmLabel(l.note || "연결", 24) || "연결"}| ${id.get(l.b)}`);
  }
  for (const pr of relationPairs(concepts, state)) {
    if (pr.linked || !id.has(pr.a) || !id.has(pr.b)) continue;
    lines.push(`  ${id.get(pr.a)} -.-|${mmLabel(pr.shared.slice(0, 2).join(", "), 30)}| ${id.get(pr.b)}`);
  }
  return lines.join("\n") + "\n";
}

// ── index.md ────────────────────────────────────────────────────────────
export function renderIndex(papers: LibPaper[], concepts: Concept[], state: LibraryState): string {
  const L: string[] = [];
  L.push("# 도서관 목록 (index.md)", "", `> 질문에 답할 때 가장 먼저 읽는 입구입니다. 자동으로 다시 만들어집니다. 마지막 갱신 ${today()}.`, "");
  const inLib = papers.filter((p) => p.ingested);
  L.push(`## 논문 (${inLib.length}편)`, "");
  const shelves = new Map<string, LibPaper[]>();
  for (const p of inLib) shelves.set(p.card.shelf, [...(shelves.get(p.card.shelf) || []), p]);
  for (const [shelf, list] of shelves) {
    L.push(`### 서가: ${shelf}`, "", "| 논문(폴더) | 제목 | 한 줄 요약 | 상태 | 태그 |", "|---|---|---|---|---|");
    for (const p of list) L.push(`| \`${p.slug}\` | ${mdEscape(p.title_ko || p.title)} | ${mdEscape(p.one_line || "")} | ${p.card.status} | ${mdEscape(p.card.tags.join(", "))} |`);
    L.push("");
  }
  L.push(`## 개념 (${concepts.length}개)`, "", "| 개념 | 한국어 | 논문 | 종합 |", "|---|---|---|---|");
  for (const c of concepts)
    L.push(`| [${mdEscape(c.term)}](wiki/concepts/${c.slug}.md) | ${mdEscape(c.ko.join(" / "))} | ${c.papers.map((p) => "`" + p.slug + "`").join(", ")} | ${c.synthesis ? (c.stale ? "다시 볼 것" : c.synthesis.checked ? "확인함" : "AI 초안") : "없음"} |`);
  L.push("");
  if (state.comparisons.length) {
    L.push("## 비교 페이지", "");
    for (const cmp of state.comparisons) L.push(`- [${cmp.title}](wiki/comparisons/${cmp.slug}.md) — ${cmp.papers.map((s) => "`" + s + "`").join(", ")}`);
    L.push("");
  }
  if (state.answers.length) {
    L.push("## 저장한 답", "");
    for (const a of state.answers) L.push(`- [${mdEscape(a.question.slice(0, 80))}](wiki/answers/${a.slug}.md) — ${a.saved_at.slice(0, 10)}`);
    L.push("");
  }
  L.push("## 다른 파일", "", "- 규칙: LIBRARY.md", "- 기록: log.md", "- 관계도: wiki/diagrams/relations.mmd", "- 모순 모음: wiki/contradictions.md", "- 원문: papers/<논문>/sections/*.md (본문 안의 [p.N]이 쪽 번호)", "");
  return L.join("\n");
}

/** 개념 페이지·index.md·관계도를 지금 상태로 다시 쓴다. */
export function rebuildWiki(state = readState()) {
  ensureRules();
  const papers = libraryPapers(state);
  const concepts = buildConcepts(state);
  fs.mkdirSync(CONCEPT_DIR, { recursive: true });
  const keep = new Set(concepts.map((c) => c.slug + ".md"));
  for (const c of concepts) writeText(path.join(CONCEPT_DIR, c.slug + ".md"), renderConceptPage(c, concepts));
  // 더는 개념이 아닌 옛 페이지는 지우지 않고 점검에서 "고립된 페이지"로 알린다.
  void keep;
  writeText(INDEX_FILE, renderIndex(papers, concepts, state));
  writeText(RELATIONS_FILE, renderRelations(papers, concepts, state));
  return { papers, concepts };
}

// ── 처음 만들기 ─────────────────────────────────────────────────────────
/** library.json 이 없으면 분석된 논문 전부(중복본 제외)를 가져오고 기록한다. */
export function bootstrap(): { created: boolean; count: number } {
  if (fs.existsSync(STATE_FILE)) return { created: false, count: 0 };
  const state = emptyState();
  const entries = listPapers();
  const dup = findDuplicates(entries);
  let n = 0;
  for (const e of entries) {
    if (dup[e.slug] || !e.analyzed) continue;
    state.ingested[e.slug] = today();
    n++;
  }
  writeState(state);
  ensureRules();
  if (!fs.existsSync(CONTRA_FILE)) writeText(CONTRA_FILE, "# 모순 모음\n\n논문끼리 서로 다르게 말하는 곳을 덮지 않고 모아 둡니다. 점검의 \"모순 찾기\"를 누르면 채워집니다.\n");
  appendLog("처음 만들기", `논문 ${n}편` + (Object.keys(dup).length ? ` (중복본 ${Object.keys(dup).length}편 제외: ${Object.keys(dup).join(", ")})` : ""));
  rebuildWiki(state);
  return { created: true, count: n };
}

// ── 가져오기 ────────────────────────────────────────────────────────────
export type IngestPlan = {
  slug: string;
  title: string;
  ok: boolean;
  reason?: string;
  duplicateOf: string | null;
  changes: { kind: "새 개념" | "개념 갱신" | "목록" | "기록" | "관계도"; page: string; note: string }[];
  more: number;
};
export function planIngest(slug: string): IngestPlan {
  const state = readState();
  const ov = readOverview(slug);
  const meta = readMeta(slug);
  const title = ov?.title_ko || ov?.title || meta?.title || slug;
  const dup = findDuplicates(listPapers(), state.ignoredDuplicates)[slug] || null;
  const base: IngestPlan = { slug, title, ok: false, duplicateOf: dup, changes: [], more: 0 };
  if (!meta) return { ...base, reason: "논문을 찾지 못했습니다." };
  if (state.ingested[slug]) return { ...base, reason: "이미 도서관에 있습니다." };
  if (!ov) return { ...base, reason: "핵심 분석(용어집)이 끝난 뒤에 가져올 수 있습니다." };
  const before = new Map(buildConcepts(state).map((c) => [c.slug, c]));
  const after = buildConcepts(state, slug);
  const changes: IngestPlan["changes"] = [];
  for (const c of after) {
    if (!c.papers.some((p) => p.slug === slug)) continue;
    const old = before.get(c.slug);
    if (!old) changes.push({ kind: "새 개념", page: `wiki/concepts/${c.slug}.md`, note: `${c.term} — 논문 ${c.papers.length}편이 함께 씀` });
    else changes.push({ kind: "개념 갱신", page: `wiki/concepts/${c.slug}.md`, note: `${c.term} — 정의 하나 더함 (${old.papers.length}→${c.papers.length}편)${old.synthesis ? ", 종합은 \"다시 볼 것\"으로" : ""}` });
  }
  const fixed: IngestPlan["changes"] = [
    { kind: "목록", page: "index.md", note: "논문 목록에 한 줄 더함" },
    { kind: "기록", page: "log.md", note: `## [${today()}] 가져오기 | ${title}` },
    { kind: "관계도", page: "wiki/diagrams/relations.mmd", note: "관계도에 논문을 더함" }
  ];
  const shown = changes.slice(0, INGEST_PREVIEW_MAX - fixed.length);
  return { ...base, ok: true, changes: [...shown, ...fixed], more: changes.length - shown.length };
}
export function applyIngest(slug: string) {
  const plan = planIngest(slug);
  if (!plan.ok) throw new Error(plan.reason || "가져올 수 없습니다.");
  const state = readState();
  state.ingested[slug] = today();
  writeState(state);
  rebuildWiki(state);
  appendLog("가져오기", plan.title);
  return plan;
}
export function removeFromLibrary(slug: string) {
  const state = readState();
  if (!state.ingested[slug]) return;
  delete state.ingested[slug];
  writeState(state);
  rebuildWiki(state);
  appendLog("빼기", readOverview(slug)?.title_ko || slug);
}

// ── 검색 ────────────────────────────────────────────────────────────────
export type SearchHit = { type: "논문" | "개념"; slug: string; title: string; where: string[]; snippet: string };
export function search(q: string, state = readState()): SearchHit[] {
  const query = q.trim().toLowerCase();
  if (!query) return [];
  const words = query.split(/\s+/).filter(Boolean);
  const match = (text?: string) => Boolean(text) && words.every((w) => text!.toLowerCase().includes(w));
  const some = (text?: string) => Boolean(text) && words.some((w) => text!.toLowerCase().includes(w));
  const snip = (text: string) => {
    const lower = text.toLowerCase();
    const i = Math.max(0, lower.indexOf(words.find((w) => lower.includes(w)) || ""));
    return (i > 30 ? "…" : "") + text.slice(Math.max(0, i - 30), i + 90).replace(/\n+/g, " ") + (text.length > i + 90 ? "…" : "");
  };
  const hits: SearchHit[] = [];
  for (const p of libraryPapers(state)) {
    const ov = readOverview(p.slug);
    const fields: [string, string | undefined][] = [
      ["제목", `${p.title} ${p.title_ko || ""}`],
      ["한 줄 요약", ov?.one_line],
      ["태그", p.card.tags.join(" ")],
      ["서가", p.card.shelf],
      ["메모", p.card.memo],
      ["한 줄 평", p.card.review],
      ["용어집", (ov?.glossary || []).map((g) => `${g.term} ${g.ko} ${g.definition}`).join(" \n ")]
    ];
    const all = fields.map((f) => f[1] || "").join(" \n ");
    if (!match(all)) continue;
    const where = fields.filter(([, t]) => some(t)).map(([k]) => k);
    const first = fields.find(([, t]) => some(t));
    hits.push({ type: "논문", slug: p.slug, title: p.title_ko || p.title, where, snippet: first ? snip(first[1] || "") : "" });
  }
  for (const c of buildConcepts(state)) {
    const text = [c.term, ...c.aliases, ...c.ko, ...c.papers.map((d) => d.definition)].join(" \n ");
    if (!match(text)) continue;
    hits.push({ type: "개념", slug: c.slug, title: c.term + (c.ko.length ? ` (${c.ko[0]})` : ""), where: ["개념 페이지"], snippet: snip(text) });
  }
  return hits.slice(0, 60);
}

// ── 다음에 읽을 논문 ────────────────────────────────────────────────────
export type NextPick = { slug: string; title: string; score: number; reasons: string[] };
export function nextToRead(papers: LibPaper[], concepts: Concept[], state: LibraryState): NextPick[] {
  const inLib = papers.filter((p) => p.ingested && !p.duplicateOf);
  const readSet = new Set(inLib.filter((p) => p.card.status !== "읽을 것").map((p) => p.slug));
  const titleOf = new Map(inLib.map((p) => [p.slug, p.title_ko || p.title]));
  const picks: NextPick[] = [];
  for (const p of inLib.filter((x) => x.card.status === "읽을 것")) {
    let score = 0;
    const reasons: string[] = [];
    const sharedBy = new Map<string, string[]>();
    for (const c of concepts) {
      if (!c.papers.some((d) => d.slug === p.slug)) continue;
      for (const d of c.papers) if (d.slug !== p.slug && readSet.has(d.slug)) sharedBy.set(d.slug, [...(sharedBy.get(d.slug) || []), c.term]);
    }
    for (const [other, terms] of sharedBy) {
      score += terms.length;
      reasons.push(`읽은 논문 「${titleOf.get(other)}」와 개념 ${terms.slice(0, 3).join(", ")}${terms.length > 3 ? ` 외 ${terms.length - 3}개` : ""}를 함께 씀`);
    }
    for (const l of state.links.filter((l) => l.approved && (l.a === p.slug || l.b === p.slug))) {
      const other = l.a === p.slug ? l.b : l.a;
      if (!readSet.has(other)) continue;
      score += 2;
      reasons.push(`읽은 논문 「${titleOf.get(other)}」와 내가 이은 연결${l.note ? `: ${l.note}` : ""}`);
    }
    picks.push({ slug: p.slug, title: titleOf.get(p.slug) || p.slug, score, reasons: reasons.length ? reasons : ["아직 읽은 논문과 겹치는 개념이 없음 (최근에 넣은 순)"] });
  }
  const addedAt = new Map(inLib.map((p) => [p.slug, p.added_at || ""]));
  return picks.sort((a, b) => b.score - a.score || (addedAt.get(b.slug) || "").localeCompare(addedAt.get(a.slug) || "")).slice(0, 6);
}

// ── 묻기 기록 ───────────────────────────────────────────────────────────
export function readLibQa(): QaEntry[] {
  return readJson<QaEntry[]>(QA_FILE, []);
}
export function writeLibQa(list: QaEntry[]) {
  writeJson(QA_FILE, list.slice(-200));
}

// ── 페이지 파일 ─────────────────────────────────────────────────────────
export function readWikiPage(rel: string): string | null {
  const file = path.resolve(LIB_DIR, rel);
  if (!file.startsWith(LIB_DIR + path.sep) || !file.endsWith(".md")) return null;
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
}
export function writeWikiPage(rel: string, text: string) {
  const file = path.resolve(LIB_DIR, rel);
  if (!file.startsWith(WIKI_DIR + path.sep)) throw new Error("wiki 폴더 밖에는 쓸 수 없습니다.");
  writeText(file, text);
}
export function readRelations(): string {
  return readText(RELATIONS_FILE);
}

// ── 점검 (결정적) ───────────────────────────────────────────────────────
const CITE_RE = /\[([a-z0-9][a-z0-9-]*)\s+p\.?\s*(\d+)(?:\s*[-–]\s*(\d+))?\]/gi;
export function checkCitations(text: string): { cite: string; problem: string }[] {
  const out: { cite: string; problem: string }[] = [];
  for (const m of text.matchAll(CITE_RE)) {
    const [cite, slug, p1, p2] = m;
    const meta = readMeta(slug.toLowerCase());
    if (!meta) out.push({ cite, problem: "없는 논문 이름" });
    else if (Number(p1) < 1 || Number(p1) > meta.pages || (p2 && Number(p2) > meta.pages)) out.push({ cite, problem: `쪽 번호가 범위 밖 (전체 ${meta.pages}쪽)` });
  }
  return out;
}

export function runLint(): LintReport {
  const state = readState();
  const papers = libraryPapers(state);
  const concepts = buildConcepts(state);
  const issues: LintIssue[] = [];
  const titleOf = (s: string) => papers.find((p) => p.slug === s)?.title_ko || papers.find((p) => p.slug === s)?.title || s;

  // 1. 중복 논문
  for (const p of papers.filter((x) => x.duplicateOf))
    issues.push({ kind: "중복 논문", level: "중간", text: `「${titleOf(p.slug)}」(${p.slug})가 ${p.duplicateOf}와 같은 논문으로 보입니다 (같은 arXiv ID 또는 제목).`, targets: [p.slug, p.duplicateOf!], action: { type: "ignoreDuplicate", payload: { a: p.slug, b: p.duplicateOf } } });

  // 2. 가져오기 대기
  const waiting = papers.filter((p) => !p.ingested && !p.duplicateOf);
  for (const p of waiting)
    issues.push({ kind: "가져오기 대기", level: "낮음", text: `「${titleOf(p.slug)}」가 아직 도서관에 들어오지 않았습니다${p.analyzed ? "" : " (핵심 분석 전)"}.`, targets: [p.slug], action: p.analyzed ? { type: "ingest", payload: { slug: p.slug } } : undefined });

  // 3. 고립된 페이지·논문
  const live = new Set(concepts.map((c) => c.slug + ".md"));
  if (fs.existsSync(CONCEPT_DIR))
    for (const f of fs.readdirSync(CONCEPT_DIR).filter((f) => f.endsWith(".md") && !live.has(f)))
      issues.push({ kind: "고립된 페이지", level: "낮음", text: `wiki/concepts/${f}는 이제 어느 목록에도 걸리지 않습니다 (논문이 빠졌거나 용어가 합쳐짐).`, targets: [f] });
  const linkedPapers = new Set(state.links.filter((l) => l.approved).flatMap((l) => [l.a, l.b]));
  for (const p of papers.filter((x) => x.ingested)) {
    const inConcept = concepts.some((c) => c.papers.some((d) => d.slug === p.slug));
    if (!inConcept && !linkedPapers.has(p.slug)) issues.push({ kind: "고립된 논문", level: "낮음", text: `「${titleOf(p.slug)}」는 다른 논문과 겹치는 개념도, 내가 이은 연결도 없습니다.`, targets: [p.slug] });
  }

  // 4. 페이지 없는 용어: 용어집엔 한 편뿐이지만 원문에는 2편 이상에 나오는 용어
  const ingested = papers.filter((p) => p.ingested).map((p) => p.slug);
  const texts = new Map<string, string>();
  for (const s of ingested) texts.set(s, readSections(s).map((sec) => readSectionText(s, sec)).join("\n").toLowerCase());
  const conceptKeys = new Set(concepts.flatMap((c) => [normTerm(c.term), ...c.aliases.map(normTerm)]));
  const singles = new Map<string, { term: string; slug: string }>();
  for (const s of ingested)
    for (const g of readOverview(s)?.glossary || []) {
      const key = normTerm(g.term || "");
      if (key && !conceptKeys.has(key) && !singles.has(key)) singles.set(key, { term: g.term, slug: s });
    }
  const missing: { term: string; in: string[] }[] = [];
  for (const [key, { term }] of singles) {
    const probe = key.replace(/\s*\([^)]*\)\s*/g, " ").trim();
    if (probe.length < 5) continue;
    const found = ingested.filter((s) => texts.get(s)!.includes(probe));
    if (found.length >= CONCEPT_MIN_PAPERS) missing.push({ term, in: found });
  }
  missing.sort((a, b) => b.in.length - a.in.length);
  for (const m of missing.slice(0, 20))
    issues.push({ kind: "페이지 없는 용어", level: "낮음", text: `"${m.term}"은 원문 ${m.in.length}편(${m.in.slice(0, 4).join(", ")}${m.in.length > 4 ? " …" : ""})에 나오지만 개념 페이지가 없습니다. 용어집에는 한 편에만 있습니다.`, targets: m.in });

  // 5. 잘못된 쪽 번호 (저장한 답·비교·종합)
  const pages: [string, string][] = [];
  for (const dir of [ANSWER_DIR, COMPARE_DIR]) if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".md"))) pages.push([path.relative(LIB_DIR, path.join(dir, f)).split(path.sep).join("/"), readText(path.join(dir, f))]);
  for (const c of concepts) if (c.synthesis) pages.push([`wiki/concepts/${c.slug}.md (종합)`, c.synthesis.text]);
  if (fs.existsSync(CONTRA_FILE)) pages.push(["wiki/contradictions.md", readText(CONTRA_FILE)]);
  for (const [rel, text] of pages)
    for (const bad of checkCitations(text)) issues.push({ kind: "잘못된 쪽 번호", level: "높음", text: `${rel}의 근거 ${bad.cite}: ${bad.problem}.`, targets: [rel] });

  // 6. 다시 볼 종합·비교
  for (const c of concepts.filter((c) => c.stale))
    issues.push({ kind: "다시 볼 종합", level: "중간", text: `개념 "${c.term}"의 종합을 쓴 뒤 논문이 바뀌었습니다. 다시 읽어 보세요.`, targets: [c.slug] });
  for (const cmp of state.comparisons) {
    const gone = cmp.papers.filter((s) => !fs.existsSync(paperDir(s)));
    const changed = cmp.papers.filter((s) => fs.existsSync(overviewPath(s)) && fs.statSync(overviewPath(s)).mtime.toISOString() > cmp.generated_at);
    if (gone.length || changed.length)
      issues.push({ kind: "다시 볼 비교", level: "중간", text: `비교 "${cmp.title}"를 쓴 뒤 ${gone.length ? `없어진 논문(${gone.join(", ")})` : ""}${gone.length && changed.length ? ", " : ""}${changed.length ? `분석이 바뀐 논문(${changed.join(", ")})` : ""}이 있습니다.`, targets: [cmp.slug] });
  }

  // 7. 동의어 후보
  const allTerms = new Map<string, Set<string>>();
  for (const s of ingested) for (const g of readOverview(s)?.glossary || []) if (g.term) {
    const loose = looseTerm(g.term);
    if (loose.length < 3) continue;
    allTerms.set(loose, (allTerms.get(loose) || new Set()).add(g.term.trim()));
  }
  const synMap = synonymMap(state);
  for (const [, variants] of allTerms) {
    const keys = new Set(Array.from(variants).map((v) => synMap.get(normTerm(v)) || normTerm(v)));
    if (keys.size < 2) continue;
    const list = Array.from(variants);
    issues.push({ kind: "동의어 후보", level: "낮음", text: `${list.map((t) => `"${t}"`).join(", ")}는 같은 개념일 수 있습니다. 합치면 개념 페이지 하나로 모입니다.`, targets: list, action: { type: "mergeSynonyms", payload: { terms: list, into: list.sort((a, b) => b.length - a.length)[0] } } });
  }

  const report: LintReport = { ran_at: new Date().toISOString(), issues, ai: readLint()?.ai };
  writeJson(LINT_FILE, report);
  appendLog("점검", issues.length ? `문제 ${issues.length}건 (${Array.from(new Set(issues.map((i) => i.kind))).join(", ")})` : `문제 없음 (${today()})`);
  return report;
}
export function readLint(): LintReport | null {
  return readJson<LintReport | null>(LINT_FILE, null);
}
export function saveLintAi(found: number, model?: string) {
  const cur = readLint() || { ran_at: new Date().toISOString(), issues: [] };
  cur.ai = { ran_at: new Date().toISOString(), found, model };
  writeJson(LINT_FILE, cur);
}

// ── AI 프롬프트에 넣을 자료 ─────────────────────────────────────────────
export function overviewBrief(slug: string, ov: Overview | null = readOverview(slug)): string {
  const meta = readMeta(slug);
  if (!ov) return `논문 \`${slug}\` (${meta?.title || ""}): 핵심 분석 없음`;
  return [
    `### 논문 \`${slug}\` — ${ov.title} (${ov.title_ko}) · 전체 ${meta?.pages ?? "?"}쪽`,
    `- 한 줄: ${ov.one_line}`,
    `- 문제: ${ov.problem}`,
    `- 방법: ${ov.method}`,
    `- 결과: ${ov.results}`,
    `- 한계: ${(ov.limitations || []).join(" / ")}`,
    `- 섹션 파일: papers/${slug}/sections/ (본문 안의 [p.N]이 쪽 번호)`
  ].join("\n");
}
export { PAPERS_DIR };
