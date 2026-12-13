import fs from "fs";
import { chapterAnalysisPath, figureExplanationPath, figureIndexPath, isBody, koPath, readFigures, readOverview, readSections, readStatus, runExtractFigures, writeStatus } from "./library";
import { analyzeChapter, analyzeOverview, explainFigure, translateSection } from "./tasks";
import { PipelineState, Section } from "./types";

/**
 * 자동 파이프라인: 논문을 넣으면 버튼 없이 핵심 분석·번역·챕터 분석·그림 설명을 돌린다.
 *
 * 속도를 위해 (2026-11-05):
 * - 모든 작업을 하나의 큐에 넣고 동시 실행한다. 핵심 분석을 기다리지 않는다.
 *   큐 순서 = 핵심 분석 → 섹션 순서대로 번역 전부 → 섹션 순서대로 챕터 분석 전부 → 그림 (번역부터 다 읽을 수 있게, 2026-12-08).
 * - Claude 동시 호출 수는 서버 전체에서 PIPELINE_CONCURRENCY(기본 4)로 제한한다. 여러 논문을 한꺼번에 넣어도 같은 한도를 나눠 쓴다.
 * - 그림 잘라내기는 백그라운드로 돌리고, 끝나면 그림 작업을 큐에 더한다.
 * - 이미 있는 산출물은 건너뛰므로 중단 뒤 "이어서"하면 남은 것만 한다.
 */

const AUTO_STEPS = new Set((process.env.AUTO_PIPELINE || "overview,translate,chapters,figures").split(",").map((s) => s.trim()));
export const AUTO_CHAPTER_MIN_WORDS = Number(process.env.AUTO_CHAPTER_MIN_WORDS || 120);
const CONCURRENCY = Math.max(1, Number(process.env.PIPELINE_CONCURRENCY || 4));

type Globals = { __paperTutorJobs?: Map<string, Promise<void>>; __paperTutorSlots?: { active: number; waiters: (() => void)[] } };
const g = globalThis as unknown as Globals;
// Next dev 의 모듈 재로딩에도 살아남도록 전역에 둔다
const jobs: Map<string, Promise<void>> = (g.__paperTutorJobs ||= new Map());
const slots = (g.__paperTutorSlots ||= { active: 0, waiters: [] });

async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (slots.active >= CONCURRENCY) await new Promise<void>((resolve) => slots.waiters.push(resolve));
  slots.active += 1;
  try {
    return await fn();
  } finally {
    slots.active -= 1;
    slots.waiters.shift()?.();
  }
}

export function pipelineRunning(slug: string) {
  return jobs.has(slug);
}

export function translatableSections(sections: Section[]) {
  return sections.filter(isBody);
}

export function chapterSections(sections: Section[]) {
  return sections.filter((s) => (s.kind === "body" || s.kind === "abstract" || s.kind === "appendix") && s.words >= AUTO_CHAPTER_MIN_WORDS);
}

/** 상태 파일의 pipeline 을 읽되, 서버 메모리의 실행 여부로 running 을 보정해 돌려준다. */
export function pipelineStatus(slug: string): PipelineState | undefined {
  const state = readStatus(slug).pipeline;
  if (!state) return undefined;
  const running = jobs.has(slug);
  return { ...state, running, interrupted: state.running && !running };
}

export function startPipeline(slug: string, options: { steps?: string[] } = {}): { started: boolean; reason?: string } {
  if (jobs.has(slug)) return { started: false, reason: "이미 자동 처리 중입니다." };
  const steps = new Set(options.steps || Array.from(AUTO_STEPS));
  const job = runPipeline(slug, steps)
    .catch((error) => console.error(`[pipeline:${slug}] 실패`, error))
    .finally(() => jobs.delete(slug));
  jobs.set(slug, job);
  return { started: true };
}

function save(slug: string, state: PipelineState) {
  writeStatus(slug, { ...readStatus(slug), pipeline: state });
}

type Task = { lane: "overview" | "translate" | "chapters" | "figures"; label: string; run: () => Promise<unknown> };

async function runPipeline(slug: string, steps: Set<string>) {
  const sections = readSections(slug);
  const translate = steps.has("translate") ? translatableSections(sections).filter((s) => !fs.existsSync(koPath(slug, s.id))) : [];
  const chapters = steps.has("chapters") ? chapterSections(sections).filter((s) => !fs.existsSync(chapterAnalysisPath(slug, s.id))) : [];
  const translateAll = steps.has("translate") ? translatableSections(sections).length : 0;
  const chaptersAll = steps.has("chapters") ? chapterSections(sections).length : 0;
  const existingFigures = steps.has("figures") ? readFigures(slug) : [];

  const state: PipelineState = {
    running: true,
    stage: "sections",
    started_at: new Date().toISOString(),
    overview: steps.has("overview") ? (readOverview(slug) ? "done" : "pending") : "skipped",
    translate: { done: translateAll - translate.length, total: translateAll },
    chapters: { done: chaptersAll - chapters.length, total: chaptersAll },
    figures: { done: existingFigures.filter((f) => fs.existsSync(figureExplanationPath(slug, f.id))).length, total: existingFigures.length },
    errors: []
  };
  save(slug, state);

  const queue: Task[] = [];
  if (state.overview === "pending") queue.push({ lane: "overview", label: "핵심 분석", run: () => analyzeOverview(slug) });
  // 번역을 모두 먼저 줄 세우고 챕터 분석은 그 뒤에 둔다 (2026-12-08). 챕터 분석은 번역을 읽지 않으므로 결과는 같고, 번역이 더 빨리 끝난다
  for (const s of sections) {
    if (translate.includes(s)) queue.push({ lane: "translate", label: s.label, run: () => translateSection(slug, s.id) });
  }
  for (const s of sections) {
    if (chapters.includes(s)) queue.push({ lane: "chapters", label: s.label, run: () => analyzeChapter(slug, s.id) });
  }
  const enqueueFigures = () => {
    const figures = readFigures(slug);
    state.figures = { done: figures.filter((f) => fs.existsSync(figureExplanationPath(slug, f.id))).length, total: figures.length };
    for (const f of figures) {
      if (!fs.existsSync(figureExplanationPath(slug, f.id))) queue.push({ lane: "figures", label: f.label, run: () => explainFigure(slug, f.id) });
    }
    save(slug, state);
  };

  let producing = 0;
  if (steps.has("figures")) {
    if (fs.existsSync(figureIndexPath(slug))) enqueueFigures();
    else {
      producing += 1;
      runExtractFigures(slug).then(enqueueFigures).finally(() => { producing -= 1; });
    }
  }
  console.info(`[pipeline:${slug}] 시작 — 작업 ${queue.length}개 (+그림 ${producing ? "추출 중" : state.figures?.total ?? 0}), 동시 ${CONCURRENCY}`);

  const current: Record<string, Set<string>> = { translate: new Set(), chapters: new Set(), figures: new Set() };
  const showCurrent = () => {
    state.translate.current = Array.from(current.translate).join(", ") || undefined;
    state.chapters.current = Array.from(current.chapters).join(", ") || undefined;
    if (state.figures) state.figures.current = Array.from(current.figures).join(", ") || undefined;
  };

  const worker = async () => {
    for (;;) {
      const task = queue.shift();
      if (!task) {
        if (producing === 0) return;
        await new Promise((r) => setTimeout(r, 500));
        continue;
      }
      await withSlot(async () => {
        if (task.lane !== "overview") current[task.lane].add(task.label);
        showCurrent();
        save(slug, state);
        try {
          await task.run();
          if (task.lane === "overview") state.overview = "done";
        } catch (error) {
          if (task.lane === "overview") state.overview = "error";
          const name = { overview: "핵심 분석", translate: "번역", chapters: "챕터 분석", figures: "그림" }[task.lane];
          state.errors.push(`${name} ${task.lane === "overview" ? "" : task.label}: ${error instanceof Error ? error.message : String(error)}`);
        }
        if (task.lane === "translate") state.translate.done += 1;
        if (task.lane === "chapters") state.chapters.done += 1;
        if (task.lane === "figures" && state.figures) state.figures.done += 1;
        if (task.lane !== "overview") current[task.lane].delete(task.label);
        showCurrent();
        save(slug, state);
      });
    }
  };

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  state.running = false;
  state.stage = state.errors.length > 0 ? "done_with_errors" : "done";
  state.finished_at = new Date().toISOString();
  showCurrent();
  save(slug, state);
  console.info(`[pipeline:${slug}] 완료 — 오류 ${state.errors.length}건`);
}
