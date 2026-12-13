import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pythonBin } from "@/lib/library";

/**
 * '나만의 에이전트 플랫폼'(acp-starter)의 엔진을 질문 탭에서 쓰기 위한 연결 (2026-12-07 ACP).
 * scripts/acp_bridge.py 를 python -I 로 불러, 엔진의 답 조각을 한 줄짜리 JSON으로 받는다.
 * - 엔진은 논문 폴더 안에서 읽고 찾기만 한다. 쓰기·명령·인터넷은 다리가 거절한다.
 * - 일괄 처리(번역·분석)는 그대로 claude -p 를 쓴다. 이 연결은 질문 탭에서만 쓴다.
 * - acp-starter 폴더는 ACP_STARTER_DIR 로 바꿀 수 있다. 없으면 엔진 목록이 비고, 질문은 Claude(기본)로만 한다.
 */
export const ACP_DIR = process.env.ACP_STARTER_DIR
  || path.resolve(process.cwd(), "../../AI 활용 및 고급실습/gist_deployment/나만의_에이전트_플랫폼/acp-starter");
const BRIDGE = path.join(process.cwd(), "scripts", "acp_bridge.py");

export type AcpEngineInfo = { name: string; installed: boolean };
export type AcpStreamEvent = { kind: "text"; text: string } | { kind: "tool"; name: string };
export type AcpResult = { text: string; engine: string; stop: string; refused: number; durationMs: number };

function bridgeReady() {
  return fs.existsSync(path.join(ACP_DIR, "engines")) && fs.existsSync(BRIDGE);
}

function bridgeEnv(): NodeJS.ProcessEnv {
  return { ...process.env, ACP_STARTER_DIR: ACP_DIR, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" };
}

function bridgePython() {
  return process.env.ACP_PYTHON || pythonBin();
}

let cachedEngines: AcpEngineInfo[] | null = null;

/** 플랫폼 엔진 목록. 처음 한 번만 묻고 기억한다. 폴더가 없거나 실패하면 빈 목록 */
export function listEngines(): AcpEngineInfo[] {
  if (cachedEngines) return cachedEngines;
  if (!bridgeReady()) return (cachedEngines = []);
  const run = spawnSync(bridgePython(), ["-I", "-B", BRIDGE, "list"], { encoding: "utf8", timeout: 20000, env: bridgeEnv() });
  try {
    const data = JSON.parse(String(run.stdout || "").trim().split("\n").pop() || "{}");
    const list = Array.isArray(data.engines) ? data.engines : [];
    cachedEngines = list
      .filter((e: unknown): e is AcpEngineInfo => Boolean(e) && typeof (e as AcpEngineInfo).name === "string")
      .map((e: AcpEngineInfo) => ({ name: e.name, installed: Boolean(e.installed) }));
  } catch {
    cachedEngines = [];
  }
  return cachedEngines as AcpEngineInfo[];
}

/** 질문 하나를 플랫폼 엔진에 보내고 답 조각을 onEvent 로 넘긴다. 멈추면 "멈춤"으로 끝난다 */
export function runAcpStream(
  options: { engine: string; cwd: string; preamble: string; prompt: string; timeoutMs: number; signal?: AbortSignal; label?: string },
  onEvent: (event: AcpStreamEvent) => void
): Promise<AcpResult> {
  const { engine, cwd, preamble, prompt, timeoutMs, signal, label = "acp" } = options;
  const started = Date.now();
  console.info(`[${label}] 플랫폼 엔진 ${engine} 시작 (cwd=${cwd})`);

  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error("멈춤"));
    if (!bridgeReady()) return reject(new Error("플랫폼(acp-starter) 폴더를 찾지 못했습니다. ACP_STARTER_DIR 을 확인하세요."));
    const child = spawn(bridgePython(), ["-I", "-B", BRIDGE, "ask"], { cwd, env: bridgeEnv(), stdio: ["pipe", "pipe", "pipe"] });
    child.stdin.on("error", () => { /* 프로세스가 먼저 끝난 경우 무시 */ });
    child.stdin.end(JSON.stringify({ engine, cwd, preamble, prompt }), "utf8");
    let buffer = "";
    let stderr = "";
    let done: { text?: string; stop?: string; refused?: number } | null = null;
    let failure = "";
    let timedOut = false;
    let aborted = false;
    // 먼저 SIGTERM 으로 다리가 엔진을 닫게 하고, 5초 안에 안 끝나면 강제로 끝낸다
    const stop = () => {
      child.kill("SIGTERM");
      setTimeout(() => { if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL"); }, 5000).unref();
    };
    const timer = setTimeout(() => { timedOut = true; stop(); }, timeoutMs);
    const onAbort = () => { aborted = true; stop(); };
    signal?.addEventListener("abort", onAbort, { once: true });

    function handle(line: string) {
      const trimmed = line.trim();
      if (!trimmed) return;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let msg: Record<string, any>;
      try { msg = JSON.parse(trimmed); } catch { return; }
      if (msg.type === "text" && typeof msg.text === "string") onEvent({ kind: "text", text: msg.text });
      else if (msg.type === "tool") onEvent({ kind: "tool", name: String(msg.name || "") });
      else if (msg.type === "done") done = msg;
      else if (msg.type === "error") failure = String(msg.error || "엔진 오류");
    }

    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      buffer += chunk;
      let nl = buffer.indexOf("\n");
      while (nl >= 0) {
        handle(buffer.slice(0, nl));
        buffer = buffer.slice(nl + 1);
        nl = buffer.indexOf("\n");
      }
    });
    child.stderr.on("data", (chunk) => { stderr = (stderr + chunk).slice(-2000); });
    child.on("error", (error) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      reject(new Error(`플랫폼 다리 실행 실패: ${error.message} (python 확인)`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      if (buffer) handle(buffer);
      const durationMs = Date.now() - started;
      if (aborted) return reject(new Error("멈춤"));
      if (timedOut) return reject(new Error(`시간 초과 (${Math.round(timeoutMs / 60000)}분)`));
      const result = done as { text?: string; stop?: string; refused?: number } | null;
      if (!result) return reject(new Error(failure || `플랫폼 엔진 종료 코드 ${code}: ${stderr.slice(-400)}`));
      console.info(`[${label}] 플랫폼 엔진 ${engine} 완료 ${Math.round(durationMs / 1000)}초 (끝난 까닭: ${result.stop})`);
      resolve({ text: String(result.text || "").trim(), engine, stop: String(result.stop || ""), refused: Number(result.refused || 0), durationMs });
    });
  });
}
