import fs from "fs";
import os from "os";
import path from "path";
import { spawn, spawnSync } from "child_process";
import { normTitle, parseReferences, RefEntry } from "./references";
import { FigureEntry, LibraryEntry, Overview, PaperBundle, PaperMeta, PaperStatus, QaTurn, Section } from "./types";

/** 프로젝트 루트 = paper-tutor-app의 부모. 논문 라이브러리와 docs/, scripts/는 루트에 있다. */
export const ROOT = path.resolve(process.cwd(), "..");
export const PAPERS_DIR = path.join(ROOT, "papers");
export const DOCS_DIR = path.join(ROOT, "docs");
export const EXTRACT_SCRIPT = path.join(ROOT, "scripts", "extract_pdf.py");
export const FIGURES_SCRIPT = path.join(ROOT, "scripts", "extract_figures.py");
export const PAGE_SCRIPT = path.join(ROOT, "scripts", "render_page.py");

const IS_WIN = process.platform === "win32";
const HOME = os.homedir();

/** pdfplumber가 깔린 파이썬을 찾는다. 윈도우는 Miniconda 기본 설치 위치를 먼저 본다. */
const PYTHON_CANDIDATES = [
  process.env.PYTHON_BIN || "",
  ...(IS_WIN
    ? [
        path.join(HOME, "miniconda3", "python.exe"),
        path.join(HOME, "AppData", "Local", "miniconda3", "python.exe"),
        "C:\\miniconda3\\python.exe", // 사용자 이름이 한글이면 Miniconda를 여기에 깐다
        "C:\\ProgramData\\miniconda3\\python.exe",
        "python",
        "py"
      ]
    : [path.join(HOME, "miniconda3", "bin", "python3"), "python3"])
].filter(Boolean);

/**
 * 파이썬 실행 환경. 한글 윈도우는 기본 글자 코드가 cp949라 UTF-8을 강제한다.
 * 윈도우 conda는 활성화하지 않고 부르면 pdftotext·DLL이 든 Library\bin 이 PATH에 없어서 붙여 준다.
 */
function pythonEnv(python: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" };
  if (IS_WIN && path.isAbsolute(python)) {
    const base = path.dirname(python);
    const key = Object.keys(env).find((k) => k.toUpperCase() === "PATH") || "PATH";
    const extra = [base, path.join(base, "Library", "bin"), path.join(base, "Library", "mingw-w64", "bin"), path.join(base, "Scripts")];
    env[key] = [...extra, env[key] || ""].join(path.delimiter);
  }
  return env;
}

let cachedPython = "";

export function pythonBin(): string {
  if (cachedPython) return cachedPython;
  for (const candidate of PYTHON_CANDIDATES) {
    if (path.isAbsolute(candidate) && !fs.existsSync(candidate)) continue;
    const probe = spawnSync(candidate, ["-c", "import pdfplumber"], { encoding: "utf8", timeout: 20000, env: pythonEnv(candidate) });
    if (probe.status === 0) return (cachedPython = candidate);
  }
  return PYTHON_CANDIDATES[PYTHON_CANDIDATES.length - 1];
}

export function paperDir(slug: string) {
  return path.join(PAPERS_DIR, slug);
}

export function readJson<T>(file: string, fallback: T): T {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch {
    return fallback;
  }
}

export function writeJson(file: string, data: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf8");
}

export function readDoc(name: string): string {
  const file = path.join(DOCS_DIR, name);
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
}

export function slugify(input: string, limit = 60): string {
  const ascii = input.normalize("NFKD").replace(/[^\x00-\x7F]/g, "");
  const slug = ascii.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase().slice(0, limit).replace(/-+$/g, "");
  return slug || "paper";
}

export function uniqueSlug(base: string): string {
  let slug = base;
  let n = 2;
  while (fs.existsSync(paperDir(slug))) {
    slug = `${base}-${n++}`;
  }
  return slug;
}

export function sectionTextPath(slug: string, section: Section) {
  return path.join(paperDir(slug), section.file);
}

export function koPath(slug: string, sectionId: string) {
  return path.join(paperDir(slug), "ko", `${sectionId}.md`);
}

export function chapterAnalysisPath(slug: string, sectionId: string) {
  return path.join(paperDir(slug), "analysis", "chapters", `${sectionId}.md`);
}

export function overviewPath(slug: string) {
  return path.join(paperDir(slug), "analysis", "overview.json");
}

export function qaHistoryPath(slug: string) {
  return path.join(paperDir(slug), "qa", "history.json");
}

export function qaSessionPath(slug: string) {
  return path.join(paperDir(slug), "qa", "session.json");
}

export function readSections(slug: string): Section[] {
  return readJson<Section[]>(path.join(paperDir(slug), "sections.json"), []);
}

export function readMeta(slug: string): PaperMeta | null {
  return readJson<PaperMeta | null>(path.join(paperDir(slug), "meta.json"), null);
}

export function readStatus(slug: string): PaperStatus {
  return readJson<PaperStatus>(path.join(paperDir(slug), "status.json"), { stage: "extracted", added_at: "", source: "" });
}

export function writeStatus(slug: string, status: PaperStatus) {
  writeJson(path.join(paperDir(slug), "status.json"), status);
}

export function readOverview(slug: string): Overview | null {
  return readJson<Overview | null>(overviewPath(slug), null);
}

export function readQa(slug: string): QaTurn[] {
  return readJson<QaTurn[]>(qaHistoryPath(slug), []);
}

export function figureIndexPath(slug: string) {
  return path.join(paperDir(slug), "figures", "index.json");
}

export function figureExplanationPath(slug: string, figureId: string) {
  return path.join(paperDir(slug), "figures", `${figureId}.md`);
}

export function readFigures(slug: string): FigureEntry[] {
  const entries = readJson<FigureEntry[]>(figureIndexPath(slug), []);
  return entries.map((fig) => {
    const file = figureExplanationPath(slug, fig.id);
    return { ...fig, explanation: fs.existsSync(file) ? fs.readFileSync(file, "utf8") : undefined };
  });
}

/** 파이썬 스크립트를 비동기로 실행한다 (서버 이벤트 루프를 막지 않도록). */
export function runPython(args: string[], timeoutMs = 5 * 60 * 1000): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const python = pythonBin();
    const child = spawn(python, args, { stdio: ["ignore", "pipe", "pipe"], env: pythonEnv(python) });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    child.stdout.on("data", (c) => { stdout += c; });
    child.stderr.on("data", (c) => { stderr += c; });
    child.on("error", (e) => { clearTimeout(timer); resolve({ code: -1, stdout, stderr: String(e) }); });
    child.on("close", (code) => { clearTimeout(timer); resolve({ code: code ?? -1, stdout, stderr }); });
  });
}

/** 그림·표 추출. 실패해도 논문 추가는 계속되도록 예외 대신 null 을 돌려준다. */
export async function runExtractFigures(slug: string) {
  const result = await runPython([FIGURES_SCRIPT, paperDir(slug)]);
  if (result.code !== 0) {
    console.warn(`[figures:${slug}] 추출 실패: ${(result.stderr || result.stdout).slice(0, 300)}`);
    return null;
  }
  try {
    return JSON.parse(result.stdout.trim().split("\n").pop() || "{}") as { ok: boolean; figures: number; tables: number };
  } catch {
    return null;
  }
}

export function isBody(section: Section) {
  return section.kind === "body" || section.kind === "abstract" || section.kind === "appendix" || section.kind === "front";
}

export function listPapers(): LibraryEntry[] {
  if (!fs.existsSync(PAPERS_DIR)) return [];
  const entries: LibraryEntry[] = [];
  for (const slug of fs.readdirSync(PAPERS_DIR)) {
    const dir = paperDir(slug);
    if (!fs.statSync(dir).isDirectory()) continue;
    const meta = readMeta(slug);
    if (!meta) continue;
    const sections = readSections(slug);
    const body = sections.filter(isBody);
    const overview = readOverview(slug);
    const status = readStatus(slug);
    const figures = readFigures(slug);
    entries.push({
      slug,
      title: overview?.title || meta.title || slug,
      title_ko: overview?.title_ko,
      pages: meta.pages,
      arxiv_id: meta.arxiv_id,
      added_at: status.added_at,
      analyzed: Boolean(overview),
      translated: body.filter((s) => fs.existsSync(koPath(slug, s.id))).length,
      bodySections: body.length,
      chaptersAnalyzed: body.filter((s) => fs.existsSync(chapterAnalysisPath(slug, s.id))).length,
      qaCount: readQa(slug).length,
      figures: figures.length,
      figuresExplained: figures.filter((f) => f.explanation).length
    });
  }
  return entries.sort((a, b) => (b.added_at || "").localeCompare(a.added_at || ""));
}

export function readBundle(slug: string): PaperBundle | null {
  const meta = readMeta(slug);
  if (!meta) return null;
  const sections = readSections(slug).map((section) => {
    const textFile = sectionTextPath(slug, section);
    const ko = koPath(slug, section.id);
    const analysis = chapterAnalysisPath(slug, section.id);
    return {
      ...section,
      text: fs.existsSync(textFile) ? fs.readFileSync(textFile, "utf8") : "",
      ko: fs.existsSync(ko) ? fs.readFileSync(ko, "utf8") : undefined,
      analysis: fs.existsSync(analysis) ? fs.readFileSync(analysis, "utf8") : undefined
    };
  });
  const refSection = sections.find((s) => s.kind === "references");
  const references = refSection ? linkReferences(slug, parseReferences(refSection.text)) : [];
  return { slug, meta, status: readStatus(slug), sections, overview: readOverview(slug), qa: readQa(slug), figures: readFigures(slug), hasPdf: fs.existsSync(path.join(paperDir(slug), "paper.pdf")), references };
}

/**
 * 참고문헌 항목 중 내 서재에 이미 있는 논문에 slug 를 붙인다 (2026-12-07 F4).
 * arXiv 번호가 같거나, 서재 논문의 제목(12자 이상)이 항목 글에 그대로 들어 있으면 같은 논문으로 본다.
 */
function linkReferences(self: string, entries: RefEntry[]): RefEntry[] {
  if (!entries.length || !fs.existsSync(PAPERS_DIR)) return entries;
  const shelf: { slug: string; title: string; arxiv: string }[] = [];
  for (const slug of fs.readdirSync(PAPERS_DIR)) {
    if (slug === self) continue;
    const meta = readMeta(slug);
    if (!meta) continue;
    const title = normTitle(readOverview(slug)?.title || meta.title || "");
    shelf.push({ slug, title: title.length >= 12 ? title : "", arxiv: (meta.arxiv_id || "").replace(/v\d+$/, "") });
  }
  return entries.map((e) => {
    const text = normTitle(e.text);
    const hit = shelf.find((p) => (p.arxiv && e.text.includes(p.arxiv)) || (p.title && (` ${text} `).includes(` ${p.title} `)));
    return hit ? { ...e, slug: hit.slug } : e;
  });
}

/** 섹션 본문을 프롬프트에 넣을 때 쓰는 요약 목록 (id·제목·단어 수) */
export function sectionIndexText(sections: Section[]): string {
  return sections
    .map((s) => `- id=${s.id} | ${s.label} | kind=${s.kind} | p.${s.page_start} | ${s.words} words | ${s.file}`)
    .join("\n");
}

/** python 텍스트 추출 스크립트를 비동기 실행한다. 실패하면 예외. */
export async function runExtract(pdfPath: string, outDir: string) {
  const result = await runPython([EXTRACT_SCRIPT, pdfPath, outDir]);
  if (result.code !== 0) {
    throw new Error(`PDF 추출 실패 (${pythonBin()}): ${(result.stderr || result.stdout).slice(0, 500)}`);
  }
  const lastLine = result.stdout.trim().split("\n").pop() || "{}";
  try {
    return JSON.parse(lastLine) as { ok: boolean; title: string; pages: number; sections: number; body_sections: number; words: number };
  } catch {
    return { ok: true, title: "", pages: 0, sections: 0, body_sections: 0, words: 0 };
  }
}

/** 섹션 원문 텍스트 (프롬프트에 직접 넣어 Read 왕복을 없앤다) */
export function readSectionText(slug: string, section: Section): string {
  const file = sectionTextPath(slug, section);
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
}
