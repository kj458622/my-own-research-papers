import { NextResponse } from "next/server";
import { listEngines } from "@/lib/acp";

export const dynamic = "force-dynamic";

/** 질문 탭에서 고를 수 있는 플랫폼 엔진 (2026-12-07 ACP). 기본 엔진(claude -p)은 목록에 없고 늘 쓸 수 있다 */
export async function GET() {
  return NextResponse.json({ ok: true, engines: listEngines() });
}
