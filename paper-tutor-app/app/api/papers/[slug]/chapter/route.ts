import { NextRequest, NextResponse } from "next/server";
import { analyzeChapter } from "@/lib/tasks";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ slug: string }> };

/** 섹션 하나 챕터 분석 → analysis/chapters/NN.md. 이미 있으면 force=true 일 때만 다시. */
export async function POST(request: NextRequest, { params }: Params) {
  const { slug } = await params;
  try {
    const { sectionId, force, model } = await request.json();
    const result = await analyzeChapter(slug, String(sectionId || ""), { force: Boolean(force), model });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error(`[chapter:${slug}] 실패`, error);
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "Unknown error" }, { status: 500 });
  }
}
