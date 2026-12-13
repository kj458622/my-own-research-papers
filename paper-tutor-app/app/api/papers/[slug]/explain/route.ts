import { NextRequest, NextResponse } from "next/server";
import { ClaudeStreamEvent, runClaudeStream } from "@/lib/claude";
import { paperDir, readMeta, readOverview, readSections, readSectionText } from "@/lib/library";
import { quickPrompt } from "@/lib/prompts";

export const dynamic = "force-dynamic";
const TIMEOUT_MS = Number(process.env.CLAUDE_QUICK_TIMEOUT_MS || 3 * 60 * 1000);

type Params = { params: Promise<{ slug: string }> };

/**
 * 본문에서 고른 글을 그 자리에서 설명하거나 번역한다 (2026-12-07 F1).
 * 질문(ask)과 달리 대화 세션을 잇지 않고 기록에도 남기지 않는다. 답은 한 줄짜리 JSON(NDJSON)으로 흘려 보낸다.
 *   {"type":"text","text":"..."} / {"type":"reset"} / {"type":"done","text":"..."} / {"type":"error","error":"..."}
 * 사용자가 말풍선을 닫으면(연결이 끊기면) claude 프로세스를 끝낸다.
 */
export async function POST(request: NextRequest, { params }: Params) {
  const { slug } = await params;
  let body: { text?: string; mode?: string; sectionId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "요청 형식이 잘못됐습니다." }, { status: 400 });
  }
  const picked = String(body.text || "").replace(/\s+/g, " ").trim().slice(0, 2000);
  if (!picked) return NextResponse.json({ ok: false, error: "고른 글이 없습니다." }, { status: 400 });
  const mode = body.mode === "translate" ? "translate" : "explain";
  const meta = readMeta(slug);
  if (!meta) return NextResponse.json({ ok: false, error: "논문을 찾지 못했습니다." }, { status: 404 });
  const section = body.sectionId ? readSections(slug).find((s) => s.id === body.sectionId) : undefined;
  const glossary = (readOverview(slug)?.glossary || []).slice(0, 30).map((g) => `- ${g.term} → ${g.ko}`).join("\n");
  const prompt = quickPrompt(mode, picked, { label: section?.label, text: section && mode === "explain" ? readSectionText(slug, section) : undefined, glossary });

  const abort = new AbortController();
  const encoder = new TextEncoder();
  const output = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (obj: unknown) => {
        if (closed) return;
        try { controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n")); } catch { closed = true; }
      };
      const onEvent = (event: ClaudeStreamEvent) => {
        if (event.kind === "text") send({ type: "text", text: event.text });
        else if (event.kind === "turn") send({ type: "reset" });
      };
      try {
        const result = await runClaudeStream({ prompt, cwd: paperDir(slug), allowedTools: "Read,Grep,Glob", maxTurns: 3, effort: "low", timeoutMs: TIMEOUT_MS, label: `${mode}:${slug}`, signal: abort.signal }, onEvent);
        send({ type: "done", text: result.text });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown error";
        if (message !== "멈춤") console.error(`[${mode}:${slug}] 실패`, error);
        send({ type: "error", error: message === "멈춤" ? "멈췄습니다." : message });
      } finally {
        closed = true;
        try { controller.close(); } catch { /* 이미 닫힘 */ }
      }
    },
    cancel() {
      abort.abort();
    }
  });
  request.signal?.addEventListener("abort", () => abort.abort(), { once: true });
  return new Response(output, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" } });
}
