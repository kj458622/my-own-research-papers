import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { paperDir } from "@/lib/library";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ slug: string }> };

/** 잘라낸 그림·표 PNG. /api/papers/<slug>/figures/image?id=fig-2-p4 */
export async function GET(request: NextRequest, { params }: Params) {
  const { slug } = await params;
  const id = request.nextUrl.searchParams.get("id") || "";
  if (!/^[a-z]+-\d+-p\d+$/.test(id)) return NextResponse.json({ ok: false, error: "잘못된 id" }, { status: 400 });
  const file = path.join(paperDir(slug), "figures", `${id}.png`);
  if (!fs.existsSync(file)) return NextResponse.json({ ok: false, error: "이미지가 없습니다." }, { status: 404 });
  const bytes = fs.readFileSync(file);
  return new NextResponse(bytes, { headers: { "Content-Type": "image/png", "Content-Length": String(bytes.length), "Cache-Control": "private, max-age=3600" } });
}
