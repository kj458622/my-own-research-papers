import { NextRequest, NextResponse } from "next/server";
import { askLibrary, comparePapers, findContradictions, saveAnswer, synthesizeConcept } from "@/lib/wikiAi";

export const dynamic = "force-dynamic";

/** 도서관의 AI 작업. 오래 걸릴 수 있다(수 분). */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    switch (String(body.action || "")) {
      case "synthesis":
        return NextResponse.json({ ok: true, synthesis: await synthesizeConcept(String(body.slug || "")) });
      case "compare":
        return NextResponse.json({ ok: true, ...(await comparePapers(Array.isArray(body.slugs) ? body.slugs.map(String) : [])) });
      case "ask":
        return NextResponse.json({ ok: true, ...(await askLibrary(String(body.question || "").slice(0, 2000))) });
      case "saveAnswer":
        return NextResponse.json({ ok: true, saved: saveAnswer(String(body.id || "")) });
      case "contradictions":
        return NextResponse.json({ ok: true, ...(await findContradictions()) });
      default:
        return NextResponse.json({ ok: false, error: "알 수 없는 작업" }, { status: 400 });
    }
  } catch (error) {
    console.error("[library:ai] 실패", error);
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "Unknown error" }, { status: 500 });
  }
}
