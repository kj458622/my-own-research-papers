import { NextRequest, NextResponse } from "next/server";
import { readWikiPage } from "@/lib/wiki";

export const dynamic = "force-dynamic";

/** library/ 안의 .md 페이지 하나를 읽는다. ?path=wiki/concepts/x.md */
export async function GET(request: NextRequest) {
  const rel = request.nextUrl.searchParams.get("path") || "";
  const text = readWikiPage(rel);
  if (text === null) return NextResponse.json({ ok: false, error: "페이지가 없습니다." }, { status: 404 });
  return NextResponse.json({ ok: true, path: rel, text });
}
