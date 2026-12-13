import fs from "fs";
import os from "os";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { listPapers, paperDir, runExtract, slugify, uniqueSlug, writeStatus } from "@/lib/library";
import { claudeAvailable, CLAUDE_EFFORT, CLAUDE_MODEL } from "@/lib/claude";
import { pipelineRunning, startPipeline } from "@/lib/pipeline";

function withRunning() {
  return listPapers().map((entry) => ({ ...entry, pipelineRunning: pipelineRunning(entry.slug) }));
}

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ ok: true, papers: withRunning(), apiReady: claudeAvailable(), model: `${CLAUDE_MODEL || "Claude Code 기본 모델"} · effort ${CLAUDE_EFFORT}` });
}

type Source = { kind: "upload" | "arxiv" | "url" | "path"; value: string; filename: string };

function arxivIdFrom(input: string): string {
  const trimmed = input.trim();
  const m = trimmed.match(/(\d{4}\.\d{4,5})(v\d+)?/);
  return m ? m[1] + (m[2] || "") : "";
}

async function resolveSource(request: NextRequest): Promise<{ source: Source; bytes: Buffer }> {
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new Error("PDF 파일이 필요합니다.");
    if (!file.name.toLowerCase().endsWith(".pdf")) throw new Error("PDF 파일만 넣을 수 있습니다.");
    return { source: { kind: "upload", value: file.name, filename: file.name }, bytes: Buffer.from(await file.arrayBuffer()) };
  }
  const body = await request.json().catch(() => ({}));
  if (body.path) {
    const local = String(body.path).replace(/^~/, os.homedir());
    if (!fs.existsSync(local)) throw new Error(`파일이 없습니다: ${local}`);
    return { source: { kind: "path", value: local, filename: path.basename(local) }, bytes: fs.readFileSync(local) };
  }
  const raw = String(body.arxiv || body.url || "").trim();
  if (!raw) throw new Error("PDF 파일, arXiv ID/URL, 또는 로컬 경로 중 하나가 필요합니다.");
  const arxivId = arxivIdFrom(raw);
  const url = arxivId ? `https://arxiv.org/pdf/${arxivId}` : raw;
  const response = await fetch(url, { headers: { "User-Agent": "paper-tutor/0.1 (local study app)" } });
  if (!response.ok) throw new Error(`다운로드 실패 (${response.status}): ${url}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.subarray(0, 5).toString("latin1").startsWith("%PDF")) throw new Error("받은 파일이 PDF가 아닙니다. arXiv ID나 PDF 직접 링크를 넣어 주세요.");
  return { source: { kind: arxivId ? "arxiv" : "url", value: arxivId || url, filename: arxivId ? `${arxivId}.pdf` : path.basename(new URL(url).pathname) || "paper.pdf" }, bytes };
}

/** 논문 추가: PDF 저장 → python 추출 → status.json → 자동 파이프라인(핵심 분석·번역·챕터 분석) 시작. */
export async function POST(request: NextRequest) {
  try {
    const { source, bytes } = await resolveSource(request);
    const base = slugify(source.filename.replace(/\.pdf$/i, "")) || "paper";
    const slug = uniqueSlug(base);
    const dir = paperDir(slug);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "paper.pdf"), bytes);
    console.info(`[papers] 추가 ${slug} (${source.kind}: ${source.value}, ${Math.round(bytes.length / 1024)}KB)`);

    let extracted;
    try {
      extracted = await runExtract(path.join(dir, "paper.pdf"), dir);
    } catch (error) {
      fs.rmSync(dir, { recursive: true, force: true });
      throw error;
    }
    if (!extracted.sections) {
      fs.rmSync(dir, { recursive: true, force: true });
      throw new Error("텍스트를 추출하지 못했습니다. 스캔 이미지 PDF라면 OCR을 먼저 해주세요.");
    }
    writeStatus(slug, { stage: "extracted", added_at: new Date().toISOString(), source: `${source.kind}:${source.value}` });

    // 제목을 더 잘 알게 됐으면 폴더 이름을 제목 기준으로 바꾼다 (arXiv ID 폴더명 방지)
    let finalSlug = slug;
    if (extracted.title && /^\d{4}-\d{4,5}/.test(slug)) {
      const better = uniqueSlug(slugify(extracted.title));
      fs.renameSync(dir, paperDir(better));
      finalSlug = better;
    }
    // 버튼을 누르지 않아도 핵심 분석 → 번역 → 챕터 분석이 백그라운드로 이어진다 (AUTO_PIPELINE 로 조정)
    const auto = claudeAvailable() ? startPipeline(finalSlug) : { started: false, reason: "claude CLI 없음" };
    return NextResponse.json({ ok: true, slug: finalSlug, extracted, auto, papers: withRunning() });
  } catch (error) {
    console.error("[papers] 추가 실패", error);
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "Unknown error" }, { status: 500 });
  }
}
