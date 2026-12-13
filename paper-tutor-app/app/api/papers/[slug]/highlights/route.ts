import { NextRequest, NextResponse } from "next/server";
import { LIMITS, cleanHighlight, cleanId, isHlColor, newId } from "@/lib/userMarks";
import { knownPaper, readHighlights, sectionIds, writeHighlights } from "@/lib/userNotes";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ slug: string }> };

const NOT_FOUND = { ok: false, error: "논문을 찾지 못했습니다." };
const TOO_BIG = { ok: false, error: "형광펜이 너무 많아 더 저장할 수 없습니다. 안 쓰는 형광펜을 지워 주세요." };

/** 이 논문에 내가 칠한 형광펜 목록 */
export async function GET(_request: NextRequest, { params }: Params) {
  const { slug } = await params;
  if (!knownPaper(slug)) return NextResponse.json(NOT_FOUND, { status: 404 });
  return NextResponse.json({ ok: true, items: readHighlights(slug) });
}

/** op: "add"(새로 칠하기) · "remove"(지우기, ids) · "color"(색 바꾸기, id·color) */
export async function POST(request: NextRequest, { params }: Params) {
  const { slug } = await params;
  if (!knownPaper(slug)) return NextResponse.json(NOT_FOUND, { status: 404 });
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const items = readHighlights(slug);

  if (body.op === "add") {
    const item = cleanHighlight({ ...(body.item as object), id: newId("h"), created: new Date().toISOString() });
    if (!item || !sectionIds(slug).has(item.section)) {
      return NextResponse.json({ ok: false, error: "칠할 자리를 알아보지 못했습니다." }, { status: 400 });
    }
    if (items.length >= LIMITS.hlItems) return NextResponse.json(TOO_BIG, { status: 413 });
    const next = [...items, item];
    if (!writeHighlights(slug, next)) return NextResponse.json(TOO_BIG, { status: 413 });
    return NextResponse.json({ ok: true, item, items: next });
  }

  if (body.op === "remove") {
    const ids = new Set((Array.isArray(body.ids) ? body.ids : []).map(cleanId).filter(Boolean));
    const next = items.filter((h) => !ids.has(h.id));
    if (next.length !== items.length) writeHighlights(slug, next);
    return NextResponse.json({ ok: true, items: next });
  }

  if (body.op === "color") {
    const id = cleanId(body.id);
    if (!id || !isHlColor(body.color)) return NextResponse.json({ ok: false, error: "색을 알아보지 못했습니다." }, { status: 400 });
    const color = body.color;
    const next = items.map((h) => (h.id === id ? { ...h, color } : h));
    writeHighlights(slug, next);
    return NextResponse.json({ ok: true, items: next });
  }

  return NextResponse.json({ ok: false, error: "알 수 없는 요청입니다." }, { status: 400 });
}
