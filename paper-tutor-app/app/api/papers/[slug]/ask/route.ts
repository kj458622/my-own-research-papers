import { NextRequest, NextResponse } from "next/server";
import { AcpStreamEvent, listEngines, runAcpStream } from "@/lib/acp";
import { ClaudeOptions, ClaudeResult, ClaudeStreamEvent, runClaude, runClaudeStream } from "@/lib/claude";
import { paperDir, qaHistoryPath, qaSessionPath, readJson, readMeta, readQa, readSections, writeJson } from "@/lib/library";
import { askPrompt, refDigest, tutorSystemPrompt } from "@/lib/prompts";
import { QaTurn } from "@/lib/types";

export const dynamic = "force-dynamic";
const TIMEOUT_MS = Number(process.env.CLAUDE_ASK_TIMEOUT_MS || 8 * 60 * 1000);
const SLUG_OK = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/;

type Params = { params: Promise<{ slug: string }> };

/**
 * 튜터 질의응답. 같은 논문의 대화는 Claude 세션(--resume)으로 이어진다.
 * 세션 재개가 실패하면(오래됐거나 지워짐) 최근 대화 요약을 넣어 새 세션으로 시작한다.
 *
 * body.stream 이 true 면 답을 쓰는 대로 한 줄짜리 JSON(NDJSON)으로 흘려 보낸다 (2026-12-07).
 *   {"type":"text","text":"..."}  답의 글자 조각
 *   {"type":"reset"}               도구를 쓴 뒤 다시 쓰기 시작 — 지금까지의 초안을 지운다 (최종 답은 마지막 메시지)
 *   {"type":"tool","name":"Read"}  원문을 찾아보는 중
 *   {"type":"done","turn":{...},"fresh":bool}  저장까지 끝남
 *   {"type":"error","error":"..."}
 * 사용자가 멈추면(연결이 끊기면) claude 프로세스를 끝내고 기록에 남기지 않는다.
 *
 * body.engine 에 플랫폼 엔진 이름(claude, gemini)을 주면 acp-starter 엔진이 답한다 (2026-12-07 ACP).
 *   매번 새 대화로 시작하고 최근 대화 요약을 넣는다. 엔진은 논문 폴더 안에서 읽고 찾기만 한다 (lib/acp.ts).
 *   플랫폼 엔진이 답한 뒤에는 Claude 세션을 비워, 다음 기본 질문도 요약을 넣은 새 세션으로 시작한다.
 */
export async function POST(request: NextRequest, { params }: Params) {
  const { slug } = await params;
  let body: { question?: string; sectionId?: string; selection?: string; refs?: unknown; followUp?: boolean; model?: string; stream?: boolean; engine?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "요청 형식이 잘못됐습니다." }, { status: 400 });
  }
  const { question, sectionId, selection, followUp = true, model, stream = false } = body;
  // `@`로 불러온 다른 논문: 서재에 실제로 있는 폴더 이름만, 많아야 3편 (2026-12-07)
  const refs = (Array.isArray(body.refs) ? body.refs : [])
    .filter((r): r is string => typeof r === "string" && SLUG_OK.test(r) && !r.includes("..") && r !== slug)
    .filter((r, i, all) => all.indexOf(r) === i)
    .slice(0, 3);
  const found = refs.flatMap((r) => {
    const block = refDigest(r);
    return block ? [{ slug: r, block }] : [];
  });
  const refBlocks = found.map((f) => f.block);
  const text = String(question || "").trim();
  if (!text) return NextResponse.json({ ok: false, error: "질문을 입력해 주세요." }, { status: 400 });
  const meta = readMeta(slug);
  if (!meta) return NextResponse.json({ ok: false, error: "논문을 찾지 못했습니다." }, { status: 404 });
  // 플랫폼 엔진: 목록에 있는 이름만 받는다. 비어 있으면 기본(claude -p)
  const engine = typeof body.engine === "string" ? body.engine.trim() : "";
  if (engine && !listEngines().some((e) => e.name === engine)) {
    return NextResponse.json({ ok: false, error: `엔진 '${engine.slice(0, 40)}'을 쓸 수 없습니다.` }, { status: 400 });
  }
  const sections = readSections(slug);
  const section = sectionId ? sections.find((s) => s.id === sectionId) : undefined;
  const history = readQa(slug);
  const session = readJson<{ sessionId?: string }>(qaSessionPath(slug), {});
  const base: ClaudeOptions = { prompt: "", cwd: paperDir(slug), allowedTools: "Read,Grep,Glob", timeoutMs: TIMEOUT_MS, model, appendSystemPrompt: tutorSystemPrompt(meta, sections), label: `ask:${slug}` };
  const promptFor = (fresh: boolean) => askPrompt(text, { section, selection, followUp, history, fresh, refBlocks });

  /** 세션 재개 → 실패하면 새 세션. call 은 한 번 호출(일반 또는 스트리밍), onRetry 는 새 세션으로 다시 시작할 때 */
  async function answer(call: (opts: ClaudeOptions) => Promise<ClaudeResult>, onRetry?: () => void) {
    if (session.sessionId) {
      try {
        return { result: await call({ ...base, prompt: promptFor(false), resume: session.sessionId }), fresh: false };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (message === "멈춤") throw error;
        console.warn(`[ask:${slug}] 세션 재개 실패, 새 세션으로 시작: ${message}`);
        onRetry?.();
      }
    }
    return { result: await call({ ...base, prompt: promptFor(true) }), fresh: true };
  }

  /** 플랫폼 엔진으로 답한다. 늘 새 대화라 최근 대화 요약을 넣은 질문(promptFor(true))을 보낸다 */
  async function answerAcp(onEvent: (event: AcpStreamEvent) => void, signal?: AbortSignal) {
    const reply = await runAcpStream({ engine, cwd: paperDir(slug), preamble: tutorSystemPrompt(meta!, sections), prompt: promptFor(true), timeoutMs: TIMEOUT_MS, signal, label: `ask:${slug}` }, onEvent);
    if (!reply.text) throw new Error(reply.stop === "refusal" ? "엔진이 답하지 않기로 했습니다." : "엔진이 빈 답을 보냈습니다.");
    const result: ClaudeResult = { text: reply.text, sessionId: "", durationMs: reply.durationMs, model: `${engine} (플랫폼)` };
    return { result, fresh: true };
  }

  function save(result: ClaudeResult): QaTurn {
    if (result.sessionId) writeJson(qaSessionPath(slug), { sessionId: result.sessionId, updated_at: new Date().toISOString() });
    else if (engine) writeJson(qaSessionPath(slug), {}); // Claude 세션은 이 답을 모른다. 다음 기본 질문은 요약을 넣어 새로 시작
    const turn: QaTurn = {
      id: `${Date.now().toString(36)}`,
      ts: new Date().toISOString(),
      question: text,
      answer: result.text,
      sectionId: section?.id,
      selection: selection ? String(selection).slice(0, 2000) : undefined,
      refs: found.length ? found.map((f) => f.slug) : undefined,
      model: result.model,
      durationMs: result.durationMs
    };
    writeJson(qaHistoryPath(slug), [...history, turn]);
    return turn;
  }

  if (!stream) {
    try {
      const { result, fresh } = engine ? await answerAcp(() => {}) : await answer((opts) => runClaude(opts));
      return NextResponse.json({ ok: true, turn: save(result), fresh });
    } catch (error) {
      console.error(`[ask:${slug}] 실패`, error);
      return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "Unknown error" }, { status: 500 });
    }
  }

  const abort = new AbortController();
  const encoder = new TextEncoder();
  const output = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (obj: unknown) => {
        if (closed) return;
        try { controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n")); } catch { closed = true; }
      };
      const onEvent = (event: ClaudeStreamEvent | AcpStreamEvent) => {
        if (event.kind === "text") send({ type: "text", text: event.text });
        else if (event.kind === "turn") send({ type: "reset" });
        else send({ type: "tool", name: event.name });
      };
      try {
        const { result, fresh } = engine
          ? await answerAcp(onEvent, abort.signal)
          : await answer((opts) => runClaudeStream({ ...opts, signal: abort.signal }, onEvent), () => send({ type: "reset" }));
        send({ type: "done", turn: save(result), fresh });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown error";
        if (message === "멈춤") console.info(`[ask:${slug}] 사용자가 멈춤 — 기록하지 않음`);
        else console.error(`[ask:${slug}] 실패`, error);
        send({ type: "error", error: message === "멈춤" ? "답변을 멈췄습니다." : message });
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

/** 대화 기록과 세션을 비운다 (새로 시작). */
export async function DELETE(_request: NextRequest, { params }: Params) {
  const { slug } = await params;
  writeJson(qaHistoryPath(slug), []);
  writeJson(qaSessionPath(slug), {});
  return NextResponse.json({ ok: true });
}
