import { NextRequest, NextResponse } from "next/server";
import { readFigures, runExtractFigures } from "@/lib/library";
import { explainFigure } from "@/lib/tasks";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ slug: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  const { slug } = await params;
  return NextResponse.json({ ok: true, figures: readFigures(slug) });
}

/** { action: "extract" } 그림·표 다시 잘라내기 / { action: "explain", id, force } 설명 하나 만들기 */
export async function POST(request: NextRequest, { params }: Params) {
  const { slug } = await params;
  try {
    const body = await request.json().catch(() => ({}));
    if (body.action === "extract") {
      const result = await runExtractFigures(slug);
      return NextResponse.json({ ok: Boolean(result), result, figures: readFigures(slug) });
    }
    if (body.action === "explain") {
      const result = await explainFigure(slug, String(body.id || ""), { force: Boolean(body.force), model: body.model });
      return NextResponse.json({ ok: true, ...result });
    }
    return NextResponse.json({ ok: false, error: "action 은 extract 또는 explain 이어야 합니다." }, { status: 400 });
  } catch (error) {
    console.error(`[figures:${slug}] 실패`, error);
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "Unknown error" }, { status: 500 });
  }
}
