import fs from "fs";
import { NextRequest, NextResponse } from "next/server";
import { paperDir } from "@/lib/library";
import { pipelineStatus, startPipeline } from "@/lib/pipeline";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ slug: string }> };

/** 자동 파이프라인(핵심 분석 → 번역 ‖ 챕터 분석) 시작/재개. 이미 있는 산출물은 건너뛴다. */
export async function POST(request: NextRequest, { params }: Params) {
  const { slug } = await params;
  if (!fs.existsSync(paperDir(slug))) return NextResponse.json({ ok: false, error: "논문을 찾지 못했습니다." }, { status: 404 });
  const body = await request.json().catch(() => ({}));
  const result = startPipeline(slug, { steps: Array.isArray(body.steps) ? body.steps : undefined });
  return NextResponse.json({ ok: true, ...result, pipeline: pipelineStatus(slug) });
}

export async function GET(_request: NextRequest, { params }: Params) {
  const { slug } = await params;
  return NextResponse.json({ ok: true, pipeline: pipelineStatus(slug) || null });
}
