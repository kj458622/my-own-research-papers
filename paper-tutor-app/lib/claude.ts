import fs from "fs";
import os from "os";
import path from "path";
import { spawn, spawnSync } from "child_process";

/**
 * Claude Code CLI(구독 로그인) 호출 래퍼. API 키가 필요 없다.
 * 뉴스 브리핑 앱(harness engineering_news)과 같은 방식이다.
 *
 * - `-p` 비대화 모드 + `--output-format json` 으로 결과 봉투를 받는다.
 * - `--allowedTools` 로 쓸 수 있는 도구를 제한한다 (논문 폴더 안의 Read/Grep/Glob만).
 * - `--resume <session_id>` 로 같은 논문에 대한 대화를 이어간다 (질의응답).
 */
/**
 * 가장 최신 claude CLI 를 고른다. 터미널용 CLI(~/.local/share/claude/versions)는 오래되면 새 모델 이름(claude-opus-5-5)을
 * 모른다 (2026-11-05 실제: 2.1.270 → unrecognized_model). 데스크톱 앱이 받아 둔 CLI(~/.config/Claude/claude-code)가 더 새것인 경우가 많다.
 */
function versionKey(v: string) {
  return v.split(".").map((n) => n.padStart(5, "0")).join(".");
}

const IS_WIN = process.platform === "win32";
const EXE = IS_WIN ? "claude.exe" : "claude";
const VERSION_RE = /^\d+\.\d+\.\d+$/;

/**
 * 리눅스: ~/.config/Claude/claude-code/<버전>/<하위>/claude, ~/.local/share/claude/versions/<버전>
 * 윈도우: %APPDATA%\Claude\claude-code\<버전>\<하위>\claude.exe, %USERPROFILE%\.local\share\claude\versions\<버전>(.exe)
 *        (윈도우 쪽 위치는 리눅스와 같은 구조라고 가정했다. 못 찾으면 PATH의 claude를 쓴다)
 */
function newestCli(): string {
  const home = os.homedir();
  const found: { version: string; file: string }[] = [];
  const configDir = IS_WIN ? process.env.APPDATA || path.join(home, "AppData", "Roaming") : path.join(home, ".config");
  const desktop = path.join(configDir, "Claude", "claude-code");
  try {
    for (const version of fs.readdirSync(desktop)) {
      if (!VERSION_RE.test(version)) continue;
      const dir = path.join(desktop, version);
      for (const sub of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
        const file = path.join(dir, sub, EXE);
        if (fs.existsSync(file)) found.push({ version, file });
      }
    }
  } catch { /* 데스크톱 앱 없음 */ }
  const local = path.join(home, ".local", "share", "claude", "versions");
  try {
    for (const name of fs.readdirSync(local)) {
      const version = name.replace(/\.exe$/i, "");
      if (VERSION_RE.test(version) && fs.statSync(path.join(local, name)).isFile()) found.push({ version, file: path.join(local, name) });
    }
  } catch { /* 없음 */ }
  found.sort((a, b) => versionKey(b.version).localeCompare(versionKey(a.version)));
  if (found[0]) return found[0].file;
  // 윈도우 기본 설치 위치 (PATH에 아직 안 잡혀 있을 때를 대비)
  const winDefault = path.join(home, ".local", "bin", "claude.exe");
  if (IS_WIN && fs.existsSync(winDefault)) return winDefault;
  return "claude";
}

let cliCache = { bin: "", at: 0 };
export function claudeBin(): string {
  if (process.env.CLAUDE_BIN) return process.env.CLAUDE_BIN;
  if (!cliCache.bin || Date.now() - cliCache.at > 10 * 60 * 1000) cliCache = { bin: newestCli(), at: Date.now() };
  return cliCache.bin;
}
export const CLAUDE_BIN = "claude"; // (호환용 — 실제 실행은 claudeBin())
/** 분석·번역·질문 모델. 기본 Opus 5.5 + 추론 노력 medium (속도와 품질의 균형). */
export const CLAUDE_MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";
export const CLAUDE_EFFORT = process.env.CLAUDE_EFFORT || "medium";

export type ClaudeOptions = {
  prompt: string;
  cwd: string;
  allowedTools?: string;
  timeoutMs?: number;
  model?: string;
  effort?: string;
  resume?: string;
  appendSystemPrompt?: string;
  maxTurns?: number;
  label?: string;
};

export type ClaudeResult = {
  text: string;
  sessionId: string;
  durationMs: number;
  model: string;
  costUsd?: number;
};

export function claudeAvailable(): boolean {
  try {
    const probe = spawnSync(claudeBin(), ["--version"], { encoding: "utf8", timeout: 8000 });
    return probe.status === 0;
  } catch {
    return false;
  }
}

function cleanEnv() {
  const env = { ...process.env };
  delete env.CLAUDECODE; // 중첩 세션 감지 방지
  delete env.CLAUDE_CODE_ENTRYPOINT;
  return env;
}

/** CLI 인자를 만든다. 프롬프트는 stdin 으로 넘긴다. 원문을 통째로 넣으면 인자 한도(128KB)를 넘을 수 있다. */
function buildArgs(options: ClaudeOptions, format: "json" | "stream-json") {
  const { allowedTools = "Read,Grep,Glob", model = CLAUDE_MODEL, effort = CLAUDE_EFFORT, resume, appendSystemPrompt, maxTurns } = options;
  const args = ["-p", "--output-format", format, "--allowedTools", allowedTools];
  // stream-json 은 --verbose 가 있어야 한다 (2026-12-07 CLI 2.1.317 확인). 부분 메시지를 받아야 글자 단위로 흘려 보낼 수 있다.
  if (format === "stream-json") args.push("--verbose", "--include-partial-messages");
  if (model) args.push("--model", model);
  if (effort) args.push("--effort", effort);
  if (resume) args.push("--resume", resume);
  if (appendSystemPrompt) args.push("--append-system-prompt", appendSystemPrompt);
  if (maxTurns) args.push("--max-turns", String(maxTurns));
  return args;
}

export function runClaude(options: ClaudeOptions): Promise<ClaudeResult> {
  const {
    prompt,
    cwd,
    timeoutMs = 10 * 60 * 1000,
    model = CLAUDE_MODEL,
    effort = CLAUDE_EFFORT,
    resume,
    label = "claude"
  } = options;

  const args = buildArgs(options, "json");

  const started = Date.now();
  console.info(`[${label}] claude 호출 시작 (cwd=${cwd}, resume=${resume ? "yes" : "no"}, model=${model || "default"}, effort=${effort || "default"})`);

  return new Promise((resolve, reject) => {
    const child = spawn(claudeBin(), args, { cwd, env: cleanEnv(), stdio: ["pipe", "pipe", "pipe"] });
    child.stdin.on("error", () => { /* 프로세스가 먼저 끝난 경우 무시 */ });
    child.stdin.end(prompt, "utf8");
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);

    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(new Error(`Claude CLI 실행 실패: ${error.message} (claude 설치·로그인 확인)`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      const durationMs = Date.now() - started;
      if (timedOut) return reject(new Error(`시간 초과 (${Math.round(timeoutMs / 60000)}분)`));
      if (code !== 0) {
        let detail = (stderr || stdout).slice(0, 400);
        try {
          const failed = JSON.parse(stdout);
          if (failed?.result) detail = String(failed.result).slice(0, 400);
        } catch { /* stdout이 JSON이 아니면 원본 유지 */ }
        return reject(new Error(`Claude CLI 종료 코드 ${code}: ${detail}`));
      }
      try {
        const envelope = JSON.parse(stdout);
        if (envelope.is_error) return reject(new Error(`Claude 오류: ${String(envelope.result || "").slice(0, 400)}`));
        console.info(`[${label}] 완료 ${Math.round(durationMs / 1000)}초`);
        resolve({
          text: String(envelope.result || "").trim(),
          sessionId: String(envelope.session_id || ""),
          durationMs,
          model: String(envelope.model || model || ""),
          costUsd: typeof envelope.total_cost_usd === "number" ? envelope.total_cost_usd : undefined
        });
      } catch {
        reject(new Error(`CLI 출력 파싱 실패: ${stdout.slice(0, 300)}`));
      }
    });
  });
}

/** 흘려 보내는 중에 알리는 일. text=답의 글자 조각, turn=새 메시지 시작(도구를 쓴 뒤 다시 쓰기 시작), tool=원문을 찾아보는 중 */
export type ClaudeStreamEvent = { kind: "text"; text: string } | { kind: "turn" } | { kind: "tool"; name: string };

/**
 * runClaude 와 같지만 답을 글자 조각 단위로 onEvent 에 넘긴다 (질문 답 스트리밍, 2026-12-07).
 * `--output-format stream-json` 의 한 줄 한 줄을 읽어, 맨 위 대화의 text_delta 만 넘긴다 (생각 과정과 하위 작업은 넘기지 않는다).
 * 끝나면 마지막 result 줄의 답과 세션 id 를 돌려준다. signal 이 끊기면(사용자가 멈춤) 프로세스를 끝낸다.
 */
export function runClaudeStream(options: ClaudeOptions & { signal?: AbortSignal }, onEvent: (event: ClaudeStreamEvent) => void): Promise<ClaudeResult> {
  const { prompt, cwd, timeoutMs = 10 * 60 * 1000, model = CLAUDE_MODEL, effort = CLAUDE_EFFORT, resume, label = "claude", signal } = options;
  const args = buildArgs(options, "stream-json");
  const started = Date.now();
  console.info(`[${label}] claude 스트리밍 시작 (cwd=${cwd}, resume=${resume ? "yes" : "no"}, model=${model || "default"}, effort=${effort || "default"})`);

  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error("멈춤"));
    const child = spawn(claudeBin(), args, { cwd, env: cleanEnv(), stdio: ["pipe", "pipe", "pipe"] });
    child.stdin.on("error", () => { /* 프로세스가 먼저 끝난 경우 무시 */ });
    child.stdin.end(prompt, "utf8");
    let buffer = "";
    let stderr = "";
    let lastLines = "";
    let final: Record<string, unknown> | null = null;
    let seenModel = "";
    let timedOut = false;
    let aborted = false;
    const timer = setTimeout(() => { timedOut = true; child.kill("SIGKILL"); }, timeoutMs);
    const onAbort = () => { aborted = true; child.kill("SIGKILL"); };
    signal?.addEventListener("abort", onAbort, { once: true });

    function handle(line: string) {
      const trimmed = line.trim();
      if (!trimmed) return;
      lastLines = (lastLines + "\n" + trimmed).slice(-600);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let msg: Record<string, any>;
      try { msg = JSON.parse(trimmed); } catch { return; }
      if (msg.type === "result") { final = msg; return; }
      if (msg.type !== "stream_event" || msg.parent_tool_use_id) return;
      const ev = msg.event || {};
      if (ev.type === "message_start") {
        if (ev.message?.model) seenModel = String(ev.message.model);
        onEvent({ kind: "turn" });
      } else if (ev.type === "content_block_start" && ev.content_block?.type === "tool_use") {
        onEvent({ kind: "tool", name: String(ev.content_block.name || "") });
      } else if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta" && ev.delta.text) {
        onEvent({ kind: "text", text: String(ev.delta.text) });
      }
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
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", (error) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      reject(new Error(`Claude CLI 실행 실패: ${error.message} (claude 설치·로그인 확인)`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      if (buffer) handle(buffer);
      const durationMs = Date.now() - started;
      if (aborted) return reject(new Error("멈춤"));
      if (timedOut) return reject(new Error(`시간 초과 (${Math.round(timeoutMs / 60000)}분)`));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = final as Record<string, any> | null;
      if (code !== 0 || !result || result.is_error) {
        const detail = result?.result ? String(result.result) : stderr || lastLines;
        return reject(new Error(`Claude CLI 종료 코드 ${code}: ${detail.slice(0, 400)}`));
      }
      console.info(`[${label}] 스트리밍 완료 ${Math.round(durationMs / 1000)}초`);
      resolve({
        text: String(result.result || "").trim(),
        sessionId: String(result.session_id || ""),
        durationMs,
        model: seenModel || model || "",
        costUsd: typeof result.total_cost_usd === "number" ? result.total_cost_usd : undefined
      });
    });
  });
}

/** 모델 출력에서 JSON 객체 하나를 뽑는다 (코드 펜스·앞뒤 설명 허용). */
export function extractJson<T = unknown>(text: string): T {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidates = [trimmed, fenced?.[1] || ""];
  const first = trimmed.indexOf("{");
  const last = trimmed.lastIndexOf("}");
  if (first >= 0 && last > first) candidates.push(trimmed.slice(first, last + 1));
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      return JSON.parse(candidate) as T;
    } catch { /* 다음 후보 */ }
  }
  throw new Error(`JSON을 찾지 못했습니다: ${trimmed.slice(0, 200)}`);
}

/** 마크다운 전체가 코드 펜스로 감싸져 나오면 벗긴다. */
export function stripOuterFence(text: string): string {
  const m = text.trim().match(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```\s*$/);
  return m ? m[1].trim() : text.trim();
}
