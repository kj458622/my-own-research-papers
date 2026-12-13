import { NextRequest, NextResponse } from "next/server";
import { readMeta } from "@/lib/library";
import { DIAGRAM_KINDS, generateDiagram, readDiagram, saveDiagram, type DiagramKind } from "@/lib/wikiAi";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ slug: string }> };
const kindOf = (v: unknown): DiagramKind => (v === "concepts" ? "concepts" : "method");

/** 저장된 다이어그램 (방법 흐름도·개념 지도) */
export async function GET(_request: NextRequest, { params }: Params) {
  const { slug } = await params;
  if (!readMeta(slug)) return NextResponse.json({ ok: false, error: "논문을 찾지 못했습니다." }, { status: 404 });
  return NextResponse.json({ ok: true, diagrams: { method: readDiagram(slug, "method"), concepts: readDiagram(slug, "concepts") }, kinds: DIAGRAM_KINDS });
}

/** AI 초안 만들기. 이미 있으면 force 없이는 다시 만들지 않는다. */
export async function POST(request: NextRequest, { params }: Params) {
  const { slug } = await params;
  try {
    const body = await request.json().catch(() => ({}));
    const kind = kindOf(body.kind);
    const existing = readDiagram(slug, kind);
    if (existing && !body.force) return NextResponse.json({ ok: true, text: existing, cached: true });
    const result = await generateDiagram(slug, kind);
    return NextResponse.json({ ok: true, ...result, cached: false });
  } catch (error) {
    console.error(`[diagram:${slug}] 실패`, error);
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "Unknown error" }, { status: 500 });
  }
}

/** 내가 고친 글자를 저장 */
export async function PUT(request: NextRequest, { params }: Params) {
  const { slug } = await params;
  if (!readMeta(slug)) return NextResponse.json({ ok: false, error: "논문을 찾지 못했습니다." }, { status: 404 });
  const body = await request.json().catch(() => ({}));
  const text = String(body.text || "");
  if (!text.trim()) return NextResponse.json({ ok: false, error: "빈 다이어그램은 저장하지 않습니다." }, { status: 400 });
  saveDiagram(slug, kindOf(body.kind), text);
  return NextResponse.json({ ok: true });
}
