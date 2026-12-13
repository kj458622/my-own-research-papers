/**
 * 나만의 도서관 — AI가 맡는 일 (2026-11-30)
 * 개념 종합 초안, 비교 페이지, 도서관 묻기, 모순 찾기(검수 역할), 논문별 다이어그램 초안.
 * 모두 내 컴퓨터의 Claude Code(runClaude)로 돌린다. API 키를 쓰지 않는다.
 */
import fs from "node:fs";
import path from "node:path";
import { extractJson, runClaude, stripOuterFence } from "./claude";
import { ROOT, paperDir, readMeta, readOverview, readSections, sectionIndexText, slugify } from "./library";
import {
  ANSWER_DIR, COMPARE_DIR, CONTRA_FILE, LIB_DIR, appendLog, buildConcepts, checkCitations, newId, overviewBrief, readConceptStore,
  readLibQa, readState, rebuildWiki, saveLintAi, today, writeConceptStore, writeLibQa, writeState, type QaEntry
} from "./wiki";

const LONG = Number(process.env.CLAUDE_LIBRARY_TIMEOUT_MS || 12 * 60 * 1000);

const COMMON_RULES = `규칙
- 한국어로 쓴다. 용어는 처음 한 번 한국어(English)로 쓴다.
- 주어진 자료와 원문 파일에 있는 것만 쓴다. 없으면 지어내지 말고 [확인 필요]라고 쓴다.
- 원문을 근거로 쓸 때는 [논문폴더 p.쪽] 모양으로 붙인다. 예: [paper-3 p.4]. 쪽 번호는 섹션 파일 본문 안의 [p.N] 표시에서 가져온다.`;

// ── 개념 종합 초안 ──────────────────────────────────────────────────────
export async function synthesizeConcept(conceptSlug: string) {
  const state = readState();
  const concept = buildConcepts(state).find((c) => c.slug === conceptSlug);
  if (!concept) throw new Error("개념을 찾지 못했습니다.");
  const defs = concept.papers.map((d) => `- 논문 \`${d.slug}\` 「${d.title}」(${d.added_at.slice(0, 10)}): 표기 "${d.term}"${d.ko ? ` / ${d.ko}` : ""} — ${d.definition}`).join("\n");
  const prompt = `너는 논문 도서관의 개념 페이지를 쓰는 사람이다. 아래는 개념 "${concept.term}"을 논문마다 어떻게 정의했는지 모은 것이다.

${defs}

할 일: 이 정의들만 보고 "종합"을 4~7문장으로 쓴다.
- 공통으로 말하는 뜻을 먼저 쓴다.
- 논문마다 다르게 쓰는 곳(범위, 쓰임, 강조점)을 덮지 말고 논문 이름(\`폴더\`)을 붙여 따로 말한다.
- 정의에 없는 사실, 숫자, 다른 논문은 더하지 않는다.
${COMMON_RULES}

출력: 종합 본문만. 제목, 머리말, 코드 블록 없이.`;
  const result = await runClaude({ prompt, cwd: LIB_DIR, allowedTools: "Read", timeoutMs: LONG, maxTurns: 2, label: `wiki:synth:${conceptSlug}` });
  const store = readConceptStore();
  store[conceptSlug] = { ...(store[conceptSlug] || {}), synthesis: { text: stripOuterFence(result.text).trim(), generated_at: new Date().toISOString(), model: result.model, basis: concept.papers.map((p) => p.slug).sort(), checked: false } };
  writeConceptStore(store);
  rebuildWiki(state);
  appendLog("종합 초안", concept.term);
  return store[conceptSlug].synthesis!;
}

// ── 비교 페이지 ─────────────────────────────────────────────────────────
export async function comparePapers(slugs: string[]) {
  const list = Array.from(new Set(slugs)).filter((s) => readMeta(s));
  if (list.length < 2 || list.length > 3) throw new Error("논문을 2~3편 골라 주세요.");
  const missing = list.filter((s) => !readOverview(s));
  if (missing.length) throw new Error(`핵심 분석이 없는 논문이 있습니다: ${missing.join(", ")}`);
  const briefs = list.map((s) => overviewBrief(s)).join("\n\n");
  const indexes = list.map((s) => `#### \`${s}\` 섹션 목록\n${sectionIndexText(readSections(s))}`).join("\n\n");
  const prompt = `너는 논문 도서관의 비교 페이지를 쓰는 사람이다. 아래 논문 ${list.length}편을 비교한다.

${briefs}

${indexes}

할 일
1. 필요하면 papers/<폴더>/sections/ 의 원문 파일을 Read로 읽어 근거 쪽 번호를 확인한다. 핵심 분석만 믿지 말고 결과 숫자는 원문에서 확인한다.
2. 아래 모양의 마크다운을 쓴다.

## 한눈에 비교
| | ${list.map((s) => "`" + s + "`").join(" | ")} |
|---|${list.map(() => "---").join("|")}|
| 문제 | … |
| 방법 | … |
| 결과 | … |
| 한계 | … |

## 같은 점
## 다른 점
## 함께 읽을 때 순서 (어느 것을 먼저 읽으면 좋은지와 이유)

${COMMON_RULES}
- 표 칸 안의 근거도 [폴더 p.쪽]으로 붙인다.

출력: 마크다운 본문만. 맨 위 제목(#)은 쓰지 않는다.`;
  const result = await runClaude({ prompt, cwd: ROOT, allowedTools: "Read,Grep,Glob", timeoutMs: LONG, label: `wiki:compare:${list.join("+")}` });
  const titles = list.map((s) => readOverview(s)?.title_ko || readMeta(s)?.title || s);
  const slug = slugify("cmp-" + list.join("-"), 80);
  const title = titles.join(" · ");
  const body = stripOuterFence(result.text).trim();
  const md = `# 비교: ${title}\n\n> AI 초안 · ${today()} · 논문 ${list.map((s) => "`" + s + "`").join(", ")}. 읽고 맞으면 앱에서 "확인함"을 누르세요.\n\n${body}\n`;
  fs.mkdirSync(COMPARE_DIR, { recursive: true });
  fs.writeFileSync(path.join(COMPARE_DIR, slug + ".md"), md, "utf8");
  const state = readState();
  state.comparisons = [...state.comparisons.filter((c) => c.slug !== slug), { slug, title, papers: list, generated_at: new Date().toISOString(), model: result.model, checked: false }];
  writeState(state);
  rebuildWiki(state);
  appendLog("비교", title);
  return { slug, title, text: md, badCitations: checkCitations(md) };
}

// ── 도서관에 묻기 ───────────────────────────────────────────────────────
export async function askLibrary(question: string) {
  const q = question.trim();
  if (!q) throw new Error("질문을 입력해 주세요.");
  rebuildWiki();
  const index = fs.readFileSync(path.join(LIB_DIR, "index.md"), "utf8");
  const prompt = `너는 내 논문 도서관의 사서다. 여러 논문에 걸친 질문에 답한다.

읽는 순서
1. 아래 도서관 목록(index.md)을 먼저 본다.
2. 관련 개념 페이지 library/wiki/concepts/<개념>.md 와 비교 페이지 library/wiki/comparisons/ 를 Read로 읽는다.
3. 답에 쓸 사실은 반드시 원문 papers/<폴더>/sections/*.md 로 돌아가 확인한다. 위키 요약만 보고 답하지 않는다.

=== library/index.md ===
${index}
=== 끝 ===

질문: ${q}

답 모양
- 첫 줄에 질문에 대한 짧은 답.
- 이어서 논문별로 근거를 붙여 설명한다. 논문끼리 말이 다르면 덮지 말고 "서로 다름"이라고 밝힌다.
- 마지막에 "## 근거" 목록: 쓴 [폴더 p.쪽] 마다 한 줄.
${COMMON_RULES}`;
  const result = await runClaude({ prompt, cwd: ROOT, allowedTools: "Read,Grep,Glob", timeoutMs: LONG, label: "wiki:ask" });
  const entry: QaEntry = { id: newId(), ts: new Date().toISOString(), question: q, answer: stripOuterFence(result.text).trim(), model: result.model, durationMs: result.durationMs };
  writeLibQa([...readLibQa(), entry]);
  appendLog("묻기", q);
  return { entry, badCitations: checkCitations(entry.answer) };
}

/** 사용자가 "저장"을 누른 답만 위키 페이지가 된다. */
export function saveAnswer(id: string) {
  const list = readLibQa();
  const entry = list.find((e) => e.id === id);
  if (!entry) throw new Error("답을 찾지 못했습니다.");
  const slug = slugify(`${today()}-${entry.question}`, 70) || `answer-${entry.id}`;
  const papers = Array.from(new Set(Array.from(entry.answer.matchAll(/\[([a-z0-9][a-z0-9-]*)\s+p\.?\s*\d+/gi)).map((m) => m[1].toLowerCase()))).filter((s) => readMeta(s));
  const md = `# 질문: ${entry.question}\n\n> 도서관 묻기의 답 · ${entry.ts.slice(0, 10)} · 내가 저장함. 근거 논문: ${papers.map((s) => "`" + s + "`").join(", ") || "없음"}\n\n${entry.answer}\n`;
  fs.mkdirSync(ANSWER_DIR, { recursive: true });
  fs.writeFileSync(path.join(ANSWER_DIR, slug + ".md"), md, "utf8");
  entry.saved = `wiki/answers/${slug}.md`;
  writeLibQa(list);
  const state = readState();
  state.answers = [...state.answers.filter((a) => a.slug !== slug), { slug, question: entry.question, saved_at: new Date().toISOString(), papers }];
  writeState(state);
  rebuildWiki(state);
  appendLog("답 저장", entry.question);
  return entry.saved;
}

// ── 모순 찾기 (검수 역할) ───────────────────────────────────────────────
type Contradiction = { topic: string; claims: { slug: string; claim: string; cite?: string }[]; note: string };
export async function findContradictions() {
  const state = readState();
  const concepts = buildConcepts(state);
  const defs = concepts
    .map((c) => `### ${c.term}\n` + c.papers.map((d) => `- \`${d.slug}\`: ${d.definition}`).join("\n"))
    .join("\n\n");
  const briefs = Object.keys(state.ingested).filter((s) => readOverview(s)).map((s) => overviewBrief(s)).join("\n\n");
  const prompt = `너는 논문 도서관의 검수자다. 글을 쓴 역할과 따로, 논문끼리 서로 어긋나게 말하는 곳만 찾는다.

=== 개념별 정의 ===
${defs}

=== 논문 요약 ===
${briefs}

할 일
- 같은 대상(개념, 데이터셋, 지표, 방법)에 대해 두 논문 이상이 서로 맞지 않게 말하는 곳을 찾는다. 단순히 강조점이 다른 것은 빼고, 같이 참일 수 없는 주장만 고른다.
- 의심되는 곳은 papers/<폴더>/sections/ 원문을 Read로 확인하고 쪽 번호를 붙인다. 원문에서 확인되지 않으면 뺀다.
- 많아야 10개.

출력: JSON 하나만.
{"items":[{"topic":"무엇에 대해","claims":[{"slug":"폴더","claim":"그 논문의 주장 한 문장","cite":"[폴더 p.쪽]"}],"note":"왜 어긋나는지 한 문장, 같이 참일 수 있는 조건이 있으면 함께"}]}
${COMMON_RULES}`;
  const result = await runClaude({ prompt, cwd: ROOT, allowedTools: "Read,Grep,Glob", timeoutMs: LONG, label: "wiki:contradictions" });
  const parsed = extractJson<{ items: Contradiction[] }>(result.text);
  const items = Array.isArray(parsed.items) ? parsed.items : [];
  const lines = ["# 모순 모음", "", `> 검수 역할의 AI 초안 · ${today()} · ${items.length}건. 덮지 않고 모아 둡니다. 원문으로 다시 확인하세요.`, ""];
  if (!items.length) lines.push("찾은 모순이 없습니다. 없다고 해서 모순이 없다는 뜻은 아닙니다.");
  for (const it of items) {
    lines.push(`## ${it.topic}`, "");
    for (const c of it.claims || []) lines.push(`- \`${c.slug}\`: ${c.claim} ${c.cite || "[확인 필요]"}`);
    lines.push("", `왜 어긋나는가: ${it.note}`, "");
  }
  fs.writeFileSync(CONTRA_FILE, lines.join("\n"), "utf8");
  saveLintAi(items.length, result.model);
  appendLog("모순 찾기", `${items.length}건`);
  return { count: items.length, text: lines.join("\n") };
}

// ── 논문별 다이어그램 ───────────────────────────────────────────────────
export type DiagramKind = "method" | "concepts";
export const DIAGRAM_KINDS: Record<DiagramKind, string> = { method: "방법 흐름도", concepts: "개념 지도" };
export const diagramPath = (slug: string, kind: DiagramKind) => path.join(paperDir(slug), "diagrams", `${kind}.mmd`);

export function readDiagram(slug: string, kind: DiagramKind): string | null {
  const file = diagramPath(slug, kind);
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
}
export function saveDiagram(slug: string, kind: DiagramKind, text: string) {
  const file = diagramPath(slug, kind);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text.slice(0, 50000), "utf8");
}

function cleanMermaid(text: string) {
  let t = stripOuterFence(text).trim();
  const fence = t.match(/```(?:mermaid)?\s*\n([\s\S]*?)```/);
  if (fence) t = fence[1].trim();
  const start = t.search(/^(flowchart|graph|mindmap)\b/m);
  if (start > 0) t = t.slice(start);
  if (!/^(flowchart|graph|mindmap)\b/.test(t)) throw new Error("AI가 다이어그램 글자(mermaid)를 돌려주지 않았습니다. 다시 만들어 보세요.");
  return t;
}

export async function generateDiagram(slug: string, kind: DiagramKind) {
  const meta = readMeta(slug);
  const ov = readOverview(slug);
  if (!meta) throw new Error("논문을 찾지 못했습니다.");
  if (!ov) throw new Error("핵심 분석이 끝난 뒤에 만들 수 있습니다.");
  const glossary = (ov.glossary || []).map((g) => `- ${g.term} (${g.ko}): ${g.definition}`).join("\n");
  const task =
    kind === "method"
      ? `"방법 흐름도"를 그린다: 이 논문의 방법이 입력에서 출력까지 어떤 단계로 흘러가는지.
- flowchart TD 로 시작한다. 단계 6~14개. 학습과 추론이 다르면 subgraph 두 개로 나눈다.
- 각 단계 이름은 한국어로 짧게, 필요하면 영어 용어를 괄호로.`
      : `"개념 지도"를 그린다: 이 논문을 이해하는 데 필요한 개념들과 그 관계.
- flowchart LR 로 시작한다. 개념 8~16개. 화살표 위에 관계를 짧게 쓴다(예: |입력으로 씀|, |개선함|, |의 한 종류|).
- 논문이 새로 제안한 것은 classDef new fill:#fde9d6 로 표시하고 :::new 를 붙인다.`;
  const prompt = `너는 논문을 그림으로 정리하는 사람이다.

${overviewBrief(slug, ov)}

용어집
${glossary}

섹션 목록 (필요하면 sections/ 의 파일을 Read로 읽는다)
${sectionIndexText(readSections(slug))}

할 일: ${task}

mermaid 문법 규칙 (지키지 않으면 그림이 깨진다)
- 노드는 A1["이름"] 처럼 영문 id + 큰따옴표 이름으로 쓴다. 이름 안에 큰따옴표, 대괄호, 세미콜론을 쓰지 않는다.
- 화살표 글자는 -->|짧은 말| 로 쓴다.
- 원문에 없는 단계나 개념은 넣지 않는다.

출력: mermaid 코드만. 설명, 코드 블록 표시 없이.`;
  const result = await runClaude({ prompt, cwd: paperDir(slug), allowedTools: "Read,Grep,Glob", timeoutMs: LONG, label: `diagram:${kind}:${slug}` });
  const code = cleanMermaid(result.text);
  const text = `%% AI 초안 · ${DIAGRAM_KINDS[kind]} · ${today()} · 고쳐서 저장할 수 있습니다\n${code}\n`;
  saveDiagram(slug, kind, text);
  return { text, model: result.model, durationMs: result.durationMs };
}
