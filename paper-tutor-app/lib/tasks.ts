import fs from "fs";
import path from "path";
import { extractJson, runClaude, stripOuterFence } from "./claude";
import { chapterAnalysisPath, figureExplanationPath, isBody, koPath, overviewPath, paperDir, readFigures, readMeta, readOverview, readSectionText, readSections, readStatus, writeJson, writeStatus } from "./library";
import { chapterPrompt, figurePrompt, overviewPrompt, translatePrompt } from "./prompts";
import { Overview } from "./types";

/**
 * 핵심 분석 · 번역 · 챕터 분석의 실제 작업. API 라우트(버튼)와 자동 파이프라인이 같은 함수를 쓴다.
 * 이미 산출물이 있으면 force 가 아닌 한 다시 만들지 않는다.
 */

const ANALYZE_TIMEOUT_MS = Number(process.env.CLAUDE_ANALYZE_TIMEOUT_MS || 15 * 60 * 1000);
const TRANSLATE_TIMEOUT_MS = Number(process.env.CLAUDE_TRANSLATE_TIMEOUT_MS || 12 * 60 * 1000);
const CHAPTER_TIMEOUT_MS = Number(process.env.CLAUDE_CHAPTER_TIMEOUT_MS || 12 * 60 * 1000);
const FIGURE_TIMEOUT_MS = Number(process.env.CLAUDE_FIGURE_TIMEOUT_MS || 8 * 60 * 1000);

type Opts = { force?: boolean; model?: string };

function textsOf(slug: string, sections: ReturnType<typeof readSections>) {
  return Object.fromEntries(sections.map((s) => [s.id, readSectionText(slug, s)]));
}

export async function analyzeOverview(slug: string, { force = false, model }: Opts = {}) {
  const meta = readMeta(slug);
  const sections = readSections(slug);
  if (!meta || sections.length === 0) throw new Error("논문을 찾지 못했습니다.");
  const existing = readOverview(slug);
  if (existing && !force) return { overview: existing, cached: true, durationMs: 0 };

  try {
    const result = await runClaude({ prompt: overviewPrompt(meta, sections, textsOf(slug, sections)), cwd: paperDir(slug), allowedTools: "Read,Grep,Glob", timeoutMs: ANALYZE_TIMEOUT_MS, model, label: `analyze:${slug}` });
    const overview = extractJson<Overview>(result.text);
    if (!overview.one_line || !Array.isArray(overview.tldr)) throw new Error("분석 결과 형식이 맞지 않습니다 (one_line/tldr 없음).");
    const bodyIds = new Set(sections.filter(isBody).map((s) => s.id));
    overview.chapters = (overview.chapters || []).filter((c) => bodyIds.has(String(c.id).padStart(2, "0"))).map((c) => ({ ...c, id: String(c.id).padStart(2, "0") }));
    overview.title = overview.title || meta.title;
    overview.generated_at = new Date().toISOString();
    overview.model = result.model;
    writeJson(overviewPath(slug), overview);
    writeStatus(slug, { ...readStatus(slug), stage: "analyzed", last_error: undefined });
    return { overview, cached: false, durationMs: result.durationMs };
  } catch (error) {
    writeStatus(slug, { ...readStatus(slug), last_error: error instanceof Error ? error.message : String(error) });
    throw error;
  }
}

export async function translateSection(slug: string, sectionId: string, { force = false, model }: Opts = {}) {
  const section = readSections(slug).find((s) => s.id === sectionId);
  if (!section) throw new Error("섹션을 찾지 못했습니다.");
  if (section.kind === "references") throw new Error("참고문헌은 번역하지 않습니다.");
  const target = koPath(slug, section.id);
  if (fs.existsSync(target) && !force) return { ko: fs.readFileSync(target, "utf8"), cached: true, durationMs: 0 };
  const text = readSectionText(slug, section);
  const overviewTitle = readOverview(slug)?.chapters.find((c) => c.id === section.id)?.title_ko;
  if (section.words < 5) {
    // 제목만 있는 섹션("6 Results")은 호출 없이 제목만 둔다
    const ko = `# ${section.label}${overviewTitle ? ` ${overviewTitle.replace(/^[\d.\s]+/, "")}` : ""}\n`;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, ko, "utf8");
    return { ko, cached: false, durationMs: 0 };
  }

  const overview = readOverview(slug);
  const glossaryHint = (overview?.glossary || []).slice(0, 40).map((g) => `- ${g.term} → ${g.ko}`).join("\n");
  const result = await runClaude({ prompt: translatePrompt(section, text, glossaryHint), cwd: paperDir(slug), allowedTools: "Read,Grep,Glob", timeoutMs: TRANSLATE_TIMEOUT_MS, model, label: `translate:${slug}:${section.id}` });
  const ko = stripOuterFence(result.text);
  if (ko.length < Math.min(120, section.words)) throw new Error(`번역 결과가 너무 짧습니다: ${ko.slice(0, 120)}`);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, ko + "\n", "utf8");
  return { ko, cached: false, durationMs: result.durationMs };
}

export async function analyzeChapter(slug: string, sectionId: string, { force = false, model }: Opts = {}) {
  const sections = readSections(slug);
  const section = sections.find((s) => s.id === sectionId);
  if (!section) throw new Error("섹션을 찾지 못했습니다.");
  const target = chapterAnalysisPath(slug, section.id);
  if (fs.existsSync(target) && !force) return { analysis: fs.readFileSync(target, "utf8"), cached: true, durationMs: 0 };

  const overview = readOverview(slug);
  const overviewHint = overview ? `${overview.one_line}\n${(overview.tldr || []).map((t) => `- ${t}`).join("\n")}` : "";
  const result = await runClaude({ prompt: chapterPrompt(section, sections, readSectionText(slug, section), (() => { const i = sections.findIndex((x) => x.id === section.id); return i > 0 ? readSectionText(slug, sections[i - 1]) : ""; })(), overviewHint), cwd: paperDir(slug), allowedTools: "Read,Grep,Glob", timeoutMs: CHAPTER_TIMEOUT_MS, model, label: `chapter:${slug}:${section.id}` });
  const analysis = stripOuterFence(result.text);
  if (analysis.length < 300) throw new Error(`분석 결과가 너무 짧습니다: ${analysis.slice(0, 120)}`);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, analysis + "\n", "utf8");
  return { analysis, cached: false, durationMs: result.durationMs };
}

/** 그림·표 하나를 Claude가 이미지로 직접 보고 설명한다 → figures/<id>.md */
export async function explainFigure(slug: string, figureId: string, { force = false, model }: Opts = {}) {
  const fig = readFigures(slug).find((f) => f.id === figureId);
  if (!fig) throw new Error("그림을 찾지 못했습니다.");
  const target = figureExplanationPath(slug, fig.id);
  if (fs.existsSync(target) && !force) return { explanation: fs.readFileSync(target, "utf8"), cached: true, durationMs: 0 };
  const result = await runClaude({ prompt: figurePrompt(fig, readSections(slug), textsOf(slug, readSections(slug))), cwd: paperDir(slug), allowedTools: "Read,Grep,Glob", timeoutMs: FIGURE_TIMEOUT_MS, model, label: `figure:${slug}:${fig.id}` });
  const explanation = stripOuterFence(result.text);
  if (explanation.length < 120) throw new Error(`설명이 너무 짧습니다: ${explanation.slice(0, 120)}`);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, explanation + "\n", "utf8");
  return { explanation, cached: false, durationMs: result.durationMs };
}
