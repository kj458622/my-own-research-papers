import { NextRequest, NextResponse } from "next/server";
import { analyzeOverview } from "@/lib/tasks";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ slug: string }> };

/** 핵심 분석(overview.json). 이미 있으면 force=true 일 때만 다시 만든다. 자동 파이프라인과 같은 함수를 쓴다. */
export async function POST(request: NextRequest, { params }: Params) {
  const { slug } = await params;
  try {
    const body = await request.json().catch(() => ({}));
    const result = await analyzeOverview(slug, { force: Boolean(body.force), model: body.model });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error(`[analyze:${slug}] 실패`, error);
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "Unknown error" }, { status: 500 });
  }
}
