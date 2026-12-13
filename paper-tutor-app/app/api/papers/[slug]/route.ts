import fs from "fs";
import { NextRequest, NextResponse } from "next/server";
import { listPapers, paperDir, readBundle } from "@/lib/library";
import { pipelineRunning, pipelineStatus } from "@/lib/pipeline";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ slug: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  const { slug } = await params;
  const bundle = readBundle(slug);
  if (!bundle) return NextResponse.json({ ok: false, error: "논문을 찾지 못했습니다." }, { status: 404 });
  bundle.status.pipeline = pipelineStatus(slug);
  return NextResponse.json({ ok: true, paper: bundle });
}

/** 라이브러리에서 논문 폴더를 지운다 (PDF·번역·분석·질문 기록 모두). UI에서 확인 후 호출. */
export async function DELETE(_request: NextRequest, { params }: Params) {
  const { slug } = await params;
  const dir = paperDir(slug);
  if (!fs.existsSync(dir)) return NextResponse.json({ ok: false, error: "논문을 찾지 못했습니다." }, { status: 404 });
  if (pipelineRunning(slug)) return NextResponse.json({ ok: false, error: "자동 처리가 끝난 뒤에 삭제할 수 있습니다." }, { status: 409 });
  fs.rmSync(dir, { recursive: true, force: true });
  console.info(`[papers] 삭제 ${slug}`);
  return NextResponse.json({ ok: true, papers: listPapers() });
}
