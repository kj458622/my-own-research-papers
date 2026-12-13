import type { RefEntry } from "./references";

export type SectionKind = "front" | "abstract" | "body" | "ack" | "references" | "appendix";

export type Section = {
  id: string;
  number: string;
  title: string;
  label: string;
  level: number;
  kind: SectionKind;
  page_start: number;
  words: number;
  file: string;
};

export type PaperMeta = {
  title: string;
  pages: number;
  arxiv_id: string;
  abstract: string;
  words: number;
  section_count: number;
  body_section_count: number;
  extractor?: string;
};

export type GlossaryItem = { term: string; ko: string; definition: string };
export type ChapterSummary = { id: string; title_ko: string; summary: string; importance: string; key_points?: string[] };
export type QuizItem = { q: string; a: string };

export type Overview = {
  title: string;
  title_ko: string;
  one_line: string;
  tldr: string[];
  problem: string;
  method: string;
  results: string;
  contributions: string[];
  limitations: string[];
  why_it_matters: string;
  prerequisites: string[];
  reading_tip: string;
  glossary: GlossaryItem[];
  chapters: ChapterSummary[];
  quiz: QuizItem[];
  generated_at?: string;
  model?: string;
};

export type QaTurn = {
  id: string;
  ts: string;
  question: string;
  answer: string;
  sectionId?: string;
  selection?: string;
  /** `@`로 함께 불러온 내 서재의 다른 논문 (2026-12-07) */
  refs?: string[];
  model?: string;
  durationMs?: number;
};

/** 그림·표 하나 (figures/index.json) */
export type FigureEntry = {
  id: string;
  kind: "figure" | "table";
  number: number;
  label: string;
  caption: string;
  page: number;
  bbox: number[];
  file: string;
  confidence: "high" | "medium" | "low";
  /** 이 그림을 언급하거나 그림이 놓인 섹션 id (앞이 우선) */
  sections: string[];
  mentions: string[];
  /** figures/<id>.md 가 있으면 그 내용 */
  explanation?: string;
};

/** 자동 파이프라인 진행 상황 (status.json 의 pipeline) */
export type PipelineState = {
  running: boolean;
  /** 서버가 재시작돼 작업이 끊긴 경우 true (status 는 running 인데 메모리에 작업이 없음) */
  interrupted?: boolean;
  stage: "overview" | "sections" | "done" | "done_with_errors";
  started_at: string;
  finished_at?: string;
  overview: "pending" | "done" | "skipped" | "error";
  translate: { done: number; total: number; current?: string };
  chapters: { done: number; total: number; current?: string };
  figures?: { done: number; total: number; current?: string };
  errors: string[];
};

export type PaperStatus = {
  stage: "extracted" | "analyzed";
  added_at: string;
  source: string;
  last_error?: string;
  pipeline?: PipelineState;
};

/** 사이드바 목록용 */
export type LibraryEntry = {
  slug: string;
  title: string;
  title_ko?: string;
  pages: number;
  arxiv_id: string;
  added_at: string;
  analyzed: boolean;
  translated: number;
  bodySections: number;
  chaptersAnalyzed: number;
  qaCount: number;
  figures: number;
  figuresExplained: number;
  pipelineRunning?: boolean;
};

/** 논문 상세 화면용 번들 */
export type PaperBundle = {
  slug: string;
  meta: PaperMeta;
  status: PaperStatus;
  sections: (Section & { text: string; ko?: string; analysis?: string })[];
  overview: Overview | null;
  qa: QaTurn[];
  figures: FigureEntry[];
  /** 원본 PDF(paper.pdf)가 있는지. PDF와 번역을 나란히 보는 화면에 쓴다 (2026-12-07) */
  hasPdf?: boolean;
  /** 번호 붙은 참고문헌. 내 서재에 있는 논문이면 slug 가 붙는다 (2026-12-07 F4) */
  references?: RefEntry[];
};
