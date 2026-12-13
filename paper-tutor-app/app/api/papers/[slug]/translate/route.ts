import { NextRequest, NextResponse } from "next/server";
import { translateSection } from "@/lib/tasks";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ slug: string }> };

/** 섹션 하나 번역 → ko/NN.md. 이미 있으면 force=true 일 때만 다시. */
export async function POST(request: NextRequest, { params }: Params) {
  const { slug } = await params;
  try {
    const { sectionId, force, model } = await request.json();
    const result = await translateSection(slug, String(sectionId || ""), { force: Boolean(force), model });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error(`[translate:${slug}] 실패`, error);
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "Unknown error" }, { status: 500 });
  }
}
