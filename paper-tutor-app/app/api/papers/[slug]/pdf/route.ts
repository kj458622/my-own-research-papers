import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { paperDir } from "@/lib/library";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

/**
 * 원본 PDF를 브라우저 내장 뷰어로 보여준다 (iframe src).
 * PDF와 번역을 나란히 보는 화면은 섹션을 옮길 때마다 PDF를 새로 연다 (2026-12-07).
 * 그때마다 다시 받지 않도록 ETag(파일 크기와 고친 시각)로 "바뀌지 않았음(304)"을 돌려준다.
 */
export async function GET(request: NextRequest, { params }: Params) {
  const { slug } = await params;
  const file = path.join(paperDir(slug), "paper.pdf");
  if (!fs.existsSync(file)) return NextResponse.json({ ok: false, error: "PDF가 없습니다." }, { status: 404 });
  const stat = fs.statSync(file);
  const etag = `"${stat.size}-${Math.round(stat.mtimeMs)}"`;
  const cacheHeaders = { ETag: etag, "Cache-Control": "private, no-cache" };
  if (request.headers.get("if-none-match") === etag) return new NextResponse(null, { status: 304, headers: cacheHeaders });
  const bytes = fs.readFileSync(file);
  return new NextResponse(bytes, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(bytes.length),
      "Content-Disposition": `inline; filename="${slug}.pdf"`,
      ...cacheHeaders
    }
  });
}
