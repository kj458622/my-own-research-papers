import { NextRequest, NextResponse } from "next/server";
import { readMeta } from "@/lib/library";
import { buildConcepts, readCard, readState, writeCard } from "@/lib/wiki";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ slug: string }> };

/** 논문 카드(서가·태그·읽기 상태·메모·한 줄 평)와 이 논문이 들어간 개념 페이지 */
export async function GET(_request: NextRequest, { params }: Params) {
  const { slug } = await params;
  if (!readMeta(slug)) return NextResponse.json({ ok: false, error: "논문을 찾지 못했습니다." }, { status: 404 });
  const state = readState();
  const concepts = buildConcepts(state)
    .filter((c) => c.papers.some((p) => p.slug === slug))
    .map((c) => ({ slug: c.slug, term: c.term, ko: c.ko[0] || "", papers: c.papers.length }));
  const links = state.links.filter((l) => l.a === slug || l.b === slug);
  return NextResponse.json({ ok: true, card: readCard(slug), ingested: state.ingested[slug] || null, concepts, links, shelves: state.shelves });
}

export async function PUT(request: NextRequest, { params }: Params) {
  const { slug } = await params;
  if (!readMeta(slug)) return NextResponse.json({ ok: false, error: "논문을 찾지 못했습니다." }, { status: 404 });
  const patch = await request.json().catch(() => ({}));
  return NextResponse.json({ ok: true, card: writeCard(slug, patch) });
}
