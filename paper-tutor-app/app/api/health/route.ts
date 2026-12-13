import { NextResponse } from "next/server";
import { claudeAvailable, CLAUDE_EFFORT, CLAUDE_MODEL } from "@/lib/claude";
import { pythonBin, PAPERS_DIR } from "@/lib/library";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ok: true,
    claude: claudeAvailable(),
    model: CLAUDE_MODEL || "Claude Code 기본 모델",
    effort: CLAUDE_EFFORT,
    python: pythonBin(),
    papersDir: PAPERS_DIR
  });
}
