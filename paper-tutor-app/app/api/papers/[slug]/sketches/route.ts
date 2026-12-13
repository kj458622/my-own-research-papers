import { NextRequest, NextResponse } from "next/server";
import { LIMITS, cleanId, cleanSketch } from "@/lib/userMarks";
import { knownPaper, readSketches, writeSketches } from "@/lib/userNotes";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ slug: string }> };

const NOT_FOUND = { ok: false, error: "논문을 찾지 못했습니다." };
const TOO_BIG = { ok: false, error: "그림 메모가 너무 커서 저장하지 못했습니다. 펜 선이나 그림 메모 수를 줄여 주세요." };

/** 이 논문의 그림 메모 목록 */
export async function GET(_request: NextRequest, { params }: Params) {
  const { slug } = await params;
  if (!knownPaper(slug)) return NextResponse.json(NOT_FOUND, { status: 404 });
  return NextResponse.json({ ok: true, items: readSketches(slug) });
}

/** 그림 메모 하나를 새로 넣거나 바꾼다 (body: { sketch }) */
export async function PUT(request: NextRequest, { params }: Params) {
  const { slug } = await params;
  if (!knownPaper(slug)) return NextResponse.json(NOT_FOUND, { status: 404 });
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const sketch = cleanSketch(body.sketch);
  if (!sketch) return NextResponse.json({ ok: false, error: "그림 메모를 알아보지 못했습니다." }, { status: 400 });
  sketch.updated = new Date().toISOString();
  const items = readSketches(slug);
  const at = items.findIndex((s) => s.id === sketch.id);
  if (at < 0 && items.length >= LIMITS.sketches) {
    return NextResponse.json({ ok: false, error: `그림 메모는 논문마다 ${LIMITS.sketches}개까지 저장합니다.` }, { status: 413 });
  }
  const next = at < 0 ? [...items, sketch] : items.map((s, i) => (i === at ? sketch : s));
  if (!writeSketches(slug, next)) return NextResponse.json(TOO_BIG, { status: 413 });
  return NextResponse.json({ ok: true, sketch });
}

/** 그림 메모 하나를 지운다 (?id=) */
export async function DELETE(request: NextRequest, { params }: Params) {
  const { slug } = await params;
  if (!knownPaper(slug)) return NextResponse.json(NOT_FOUND, { status: 404 });
  const id = cleanId(request.nextUrl.searchParams.get("id"));
  if (!id) return NextResponse.json({ ok: false, error: "지울 그림 메모를 알아보지 못했습니다." }, { status: 400 });
  const items = readSketches(slug);
  const next = items.filter((s) => s.id !== id);
  if (next.length !== items.length) writeSketches(slug, next);
  return NextResponse.json({ ok: true, items: next });
}
