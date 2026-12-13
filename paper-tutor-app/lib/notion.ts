/**
 * Notion으로 보내기 (2026-12-07). 서버에서만 쓴다.
 *
 * 연결 키(NOTION_TOKEN)와 보낼 곳(NOTION_PARENT_PAGE_ID)은 paper-tutor-app/.env.local 에서 읽는다.
 * 키는 화면·응답·오류 문구·기록 어디에도 내보내지 않는다.
 *
 * 한 논문 = Notion 페이지 하나. papers/<slug>/notion.json 에 그 페이지와 내가 만든 블록 번호를 적어 둔다.
 * 다시 보내면 내가 만든 세 묶음만 지우고 새로 넣는다. 사용자가 그 밖에 적은 내용은 건드리지 않는다.
 *
 * 보낼 곳 바로 아래에 논문 표(데이터베이스)가 있으면 그 표의 한 줄로 만든다 (2026-12-07).
 *   칸: 제목 칸 ← 한국어 제목, Research Topic/Question ← 풀려는 문제, Methodology ← 제안 방법,
 *       Key findings ← 주요 결과, Limitations ← 한계·열린 문제, Link ← arXiv 주소, Date ← 앱에 넣은 날.
 *   다시 보낼 때 사용자가 Notion에서 직접 고친 칸은 그대로 둔다 (지난번에 보낸 값의 지문과 비교).
 *   표가 없으면 전처럼 보낼 곳 아래의 페이지로 만든다.
 *
 * 쓰는 API (Notion-Version 2026-03-11)
 *   GET   /v1/blocks/{id}/children     보낼 곳 아래의 표 찾기
 *   GET   /v1/databases/{id}           표의 데이터 소스
 *   GET   /v1/data_sources/{id}        표의 칸 이름
 *   POST  /v1/pages                    새 페이지 / 표의 새 줄
 *   GET   /v1/pages/{id}               페이지가 아직 있는지
 *   PATCH /v1/pages/{id}               제목 고치기
 *   GET   /v1/blocks/{id}              안내 블록이 아직 있는지
 *   PATCH /v1/blocks/{id}/children     블록 넣기 (position: after_block / start / end)
 *   DELETE /v1/blocks/{id}             지난번 묶음 지우기 (Notion 휴지통으로 감)
 */
import { createHash } from "node:crypto";
import path from "node:path";
import { paperDir, readJson, writeJson } from "./library";
import { anchorBlock, countBlocks, kids, matchColumns, propertyPlain, propertyValue, text, type ColumnMap, type NBlock, type RowKey, type RowValues } from "./notionBlocks";

const API = "https://api.notion.com/v1";
const VERSION = "2026-03-11";
const MAX_TOP = 100; // 한 번에 넣는 블록 수 (API 상한 100)
const MAX_TOTAL = 900; // 한 요청의 전체 블록 수 (API 상한 1000)
const MAX_BYTES = 400_000; // 한 요청의 크기 (API 상한 500KB)

/** parent_id: 페이지면 보낼 곳 페이지 번호, 표의 줄이면 그 표의 데이터 소스 번호. sent: 칸 이름 → 지난번에 보낸 값의 지문 */
export type NotionLink = { page_id: string; url: string; parent_id: string; anchor_id: string; block_ids: string[]; synced_at: string; sent?: Record<string, string> };
type Cfg = { token: string; parent: string };
type Position = { type: "start" } | { type: "end" } | { type: "after_block"; after_block: { id: string } };

/** "https://www.notion.so/제목-1a2b…(32자)?pvs=4" 나 32자 번호 → 8-4-4-4-12 꼴 */
export function pageIdFrom(raw: string): string | null {
  const hex = raw.trim().split(/[?#]/)[0].replace(/-/g, "").match(/([0-9a-f]{32})$/i);
  if (!hex) return null;
  const h = hex[1].toLowerCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** 설정 상태. 값은 돌려주지 않고 무엇이 빠졌는지만 알린다 */
export function notionStatus() {
  const token = (process.env.NOTION_TOKEN || "").trim();
  const parentRaw = (process.env.NOTION_PARENT_PAGE_ID || "").trim();
  const missing: string[] = [];
  if (!token) missing.push("NOTION_TOKEN");
  if (!parentRaw) missing.push("NOTION_PARENT_PAGE_ID");
  const badParent = Boolean(parentRaw) && !pageIdFrom(parentRaw);
  return { configured: missing.length === 0 && !badParent, missing, badParent };
}

function config(): Cfg | null {
  const token = (process.env.NOTION_TOKEN || "").trim();
  const parent = pageIdFrom(process.env.NOTION_PARENT_PAGE_ID || "");
  return token && parent ? { token, parent } : null;
}

export class NotionError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

function friendly(status: number, code: string, detail: string): string {
  if (status === 401) return "Notion 연결 키(NOTION_TOKEN)가 맞지 않습니다. Notion 개발자 포털의 연결 → Configuration 탭에서 키를 다시 복사해 .env.local에 넣어 주세요.";
  if (status === 403) return "이 연결에 권한이 없습니다. 보낼 페이지의 ••• → Connections에 이 연결을 추가했는지 확인해 주세요.";
  if (status === 404) return "보낼 페이지를 찾지 못했습니다. NOTION_PARENT_PAGE_ID가 맞는지, 그 페이지의 ••• → Connections에 이 연결을 추가했는지 확인해 주세요.";
  if (status === 409) return "Notion에서 같은 페이지를 동시에 고치고 있습니다. 잠시 뒤 다시 보내 주세요.";
  if (status === 429 || status === 529) return "Notion에 요청이 너무 많습니다. 1분쯤 뒤에 다시 보내 주세요.";
  if (status === 400) return `Notion이 보낸 내용을 받지 않았습니다${detail ? `: ${detail.slice(0, 200)}` : "."}`;
  if (status >= 500) return "Notion 서버가 잠시 응답하지 않습니다. 잠시 뒤 다시 보내 주세요. 일부만 보내졌을 수 있으니 Notion에서 확인해 주세요.";
  return `Notion 요청이 실패했습니다 (${status}${code ? ` ${code}` : ""}).`;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Notion API 한 번 부르기. 429는 Retry-After만큼 기다려 3번까지, 읽기(GET)만 서버 오류에 한 번 더 시도한다 */
async function call<T = any>(cfg: Cfg, method: string, pathname: string, body?: unknown): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    let res: Response;
    try {
      res = await fetch(`${API}${pathname}`, {
        method,
        headers: { Authorization: `Bearer ${cfg.token}`, "Notion-Version": VERSION, "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: "no-store",
        signal: AbortSignal.timeout(30_000)
      });
    } catch {
      if (method === "GET" && attempt < 1) { await sleep(1000); continue; }
      throw new NotionError(0, "network", "Notion에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.");
    }
    if ((res.status === 429 || res.status === 529) && attempt < 3) {
      const wait = Math.min(30, Math.max(1, Number(res.headers.get("retry-after")) || 1));
      await sleep(wait * 1000);
      continue;
    }
    if (res.status >= 500 && method === "GET" && attempt < 1) { await sleep(1000); continue; }
    const data = (await res.json().catch(() => ({}))) as any;
    if (!res.ok) throw new NotionError(res.status, String(data?.code || ""), friendly(res.status, String(data?.code || ""), String(data?.message || "")));
    return data as T;
  }
}

/** 한 요청에 자식까지 넣어도 되는지: 자식은 한 단계만, 100개까지 (표는 줄을 꼭 함께 보내야 하는데 줄은 자식이 없다) */
function fitsOneLevel(b: NBlock): boolean {
  const k = kids(b);
  if (!k || !k.length) return true;
  return k.length <= MAX_TOP && k.every((c) => !(kids(c) || []).length);
}

function shallow(b: NBlock): NBlock {
  const { children: _c, ...rest } = b[b.type];
  return { ...b, [b.type]: rest };
}

/** 응답에서 방금 만든 블록 번호를 고른다. 문서대로면 results가 곧 새 블록이지만, 아니면 종류 순서로 찾는다 */
function pickCreated(results: { id: string; type: string }[], types: string[], afterId?: string): string[] {
  if (results.length === types.length) return results.map((r) => r.id);
  const match = (j: number) => j >= 0 && types.every((t, k) => results[j + k]?.type === t);
  if (afterId) {
    const a = results.findIndex((r) => r.id === afterId);
    if (a >= 0 && match(a + 1)) return results.slice(a + 1, a + 1 + types.length).map((r) => r.id);
  }
  for (let j = results.length - types.length; j >= 0; j -= 1) if (match(j)) return results.slice(j, j + types.length).map((r) => r.id);
  throw new NotionError(0, "unexpected", "Notion의 응답을 이해하지 못했습니다. Notion에서 페이지를 열어 확인해 주세요.");
}

/** 블록 목록을 parent 아래에 넣는다. 한 요청에 다 못 넣는 자식은 만든 블록 번호로 이어서 넣는다 */
async function appendTree(cfg: Cfg, parentId: string, blocks: NBlock[], position?: Position, onCreated?: (ids: string[]) => void, state = { placedAtEnd: false }): Promise<string[]> {
  const ids: string[] = [];
  let pos = position;
  let i = 0;
  while (i < blocks.length) {
    const batch: { send: NBlock; later: NBlock[] }[] = [];
    let total = 0;
    let bytes = 0;
    while (i < blocks.length && batch.length < MAX_TOP) {
      const b = blocks[i];
      const send = fitsOneLevel(b) ? b : shallow(b);
      const n = countBlocks(send);
      const size = JSON.stringify(send).length;
      if (batch.length && (total + n > MAX_TOTAL || bytes + size > MAX_BYTES)) break;
      batch.push({ send, later: send === b ? [] : kids(b) || [] });
      total += n;
      bytes += size;
      i += 1;
    }
    const children = batch.map((x) => x.send);
    let res: { results: { id: string; type: string }[] };
    try {
      res = await call(cfg, "PATCH", `/blocks/${parentId}/children`, pos ? { children, position: pos } : { children });
    } catch (e) {
      // 자리 지정을 받지 않는 경우에만 맨 아래에 붙인다 (내용 형식 문제라면 다시 실패해 그대로 오류를 알린다)
      if (!(e instanceof NotionError && e.status === 400 && pos && pos.type !== "end")) throw e;
      res = await call(cfg, "PATCH", `/blocks/${parentId}/children`, { children });
      state.placedAtEnd = true;
      pos = undefined;
    }
    const created = pickCreated(res.results || [], children.map((c) => c.type), pos?.type === "after_block" ? pos.after_block.id : undefined);
    ids.push(...created);
    onCreated?.(ids.slice());
    for (let k = 0; k < batch.length; k += 1) if (batch[k].later.length) await appendTree(cfg, created[k], batch[k].later, undefined, undefined, state);
    if (pos && created.length) pos = { type: "after_block", after_block: { id: created[created.length - 1] } };
  }
  return ids;
}

const linkFile = (slug: string) => path.join(paperDir(slug), "notion.json");
export function readNotionLink(slug: string): NotionLink | null {
  return readJson<NotionLink | null>(linkFile(slug), null);
}

async function alive(cfg: Cfg, kind: "pages" | "blocks", id: string): Promise<any | null> {
  try {
    const obj = await call(cfg, "GET", `/${kind}/${id}`);
    return obj && !obj.in_trash && !obj.archived ? obj : null;
  } catch (e) {
    if (e instanceof NotionError && (e.status === 404 || e.status === 400)) return null;
    throw e;
  }
}

const plain = (rich: any[] | undefined) => (Array.isArray(rich) ? rich.map((r) => r?.plain_text || "").join("") : "");
const skippable = (e: unknown) => e instanceof NotionError && (e.status === 400 || e.status === 403 || e.status === 404);

type Target = { dataSourceId: string; table: string; cols: ColumnMap };

/**
 * 보낼 곳 바로 아래에서 논문 표를 찾는다. 제목 칸이 있고 앱 내용과 맞는 칸이 둘 이상인 표 중 가장 잘 맞는 것.
 * 읽기만 한다. 표가 없으면 null (전처럼 페이지로 보낸다).
 */
async function findTable(cfg: Cfg): Promise<Target | null> {
  const blocks: any[] = [];
  let cursor: string | undefined;
  for (let n = 0; n < 5; n += 1) {
    const res = await call(cfg, "GET", `/blocks/${cfg.parent}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ""}`);
    blocks.push(...(res.results || []));
    if (!res.has_more || !res.next_cursor) break;
    cursor = res.next_cursor;
  }
  let best: (Target & { score: number }) | null = null;
  for (const b of blocks.filter((x) => x.type === "child_database").slice(0, 5)) {
    let db: any;
    try {
      db = await call(cfg, "GET", `/databases/${b.id}`);
    } catch (e) {
      if (skippable(e)) continue;
      throw e;
    }
    if (db.in_trash || db.archived) continue;
    for (const ds of (db.data_sources || []).slice(0, 3)) {
      let d: any;
      try {
        d = await call(cfg, "GET", `/data_sources/${ds.id}`);
      } catch (e) {
        if (skippable(e)) continue;
        throw e;
      }
      const cols = matchColumns(d.properties || {});
      const score = Object.keys(cols).filter((k) => k !== "title").length;
      if (cols.title && score >= 2 && (!best || score > best.score)) {
        best = { dataSourceId: ds.id, table: plain(db.title) || b.child_database?.title || ds.name || "", cols, score };
      }
    }
  }
  return best;
}

const fingerprint = (s: string) => createHash("sha256").update(s.replace(/\r\n?/g, "\n").trim()).digest("hex").slice(0, 16);

/**
 * 표의 한 줄에 넣을 칸 값. 다시 보낼 때는 지금 Notion의 값이 지난번에 보낸 값과 같거나 비어 있을 때만 바꾼다.
 * 다르면 사용자가 직접 고친 것이라 그대로 두고 kept에 칸 이름을 적는다.
 */
function rowProperties(target: Target, values: RowValues, page: any | null, prev: NotionLink | null) {
  const props: Record<string, unknown> = {};
  const sent: Record<string, string> = {};
  const kept: string[] = [];
  for (const [key, col] of Object.entries(target.cols) as [RowKey, { name: string; type: string }][]) {
    const value = (values[key] || "").trim();
    const before = prev?.sent?.[col.name];
    if (!value) {
      if (before) sent[col.name] = before;
      continue;
    }
    const mark = fingerprint(value);
    if (page) {
      const now = propertyPlain(page.properties?.[col.name]);
      const nowMark = now.trim() ? fingerprint(now) : "";
      if (nowMark && nowMark !== before && nowMark !== mark) {
        kept.push(col.name);
        if (before) sent[col.name] = before;
        continue;
      }
    }
    const v = propertyValue(key, col.type, value);
    if (!v) continue;
    props[col.name] = v;
    sent[col.name] = mark;
  }
  return { props, sent, kept };
}

const running = new Set<string>();

/**
 * 한 논문을 Notion으로 보낸다. 보낼 곳 아래에 논문 표가 있으면 그 표의 새 줄로, 없으면 보낼 곳 아래의 새 페이지로 만든다.
 * 다음부터는 같은 줄(페이지)의 세 묶음과 앱이 채운 칸만 바꾼다.
 * 중간에 실패해도 다음에 보낼 때 같은 줄(페이지)을 다시 쓰도록 단계마다 notion.json을 적는다.
 */
export async function syncToNotion(
  slug: string,
  title: string,
  sections: NBlock[],
  values?: RowValues
): Promise<{ url: string; synced_at: string; created: boolean; placedAtEnd: boolean; table: string; kept: string[] }> {
  const cfg = config();
  if (!cfg) throw new NotionError(0, "not_configured", "Notion 연결이 아직 설정되지 않았습니다.");
  if (running.has(slug)) throw new NotionError(409, "busy", "이 논문을 이미 보내는 중입니다. 끝난 뒤 다시 눌러 주세요.");
  running.add(slug);
  const state = { placedAtEnd: false };
  try {
    const pageTitle = text(title.slice(0, 2000) || slug);
    const target = values ? await findTable(cfg) : null;
    const parentKey = target ? target.dataSourceId : cfg.parent;
    const prev = readNotionLink(slug);
    const page = prev && prev.parent_id === parentKey ? await alive(cfg, "pages", prev.page_id) : null;
    const row = target && values ? rowProperties(target, { ...values, title: values.title || slug }, page, page ? prev : null) : null;
    let link: NotionLink;
    let created = false;

    if (page && prev) {
      link = { ...prev, url: page.url || prev.url };
      for (const id of prev.block_ids) {
        try {
          await call(cfg, "DELETE", `/blocks/${id}`);
        } catch (e) {
          if (!(e instanceof NotionError && (e.status === 404 || e.status === 400))) throw e; // 이미 지운 블록
        }
      }
      link.block_ids = [];
      writeJson(linkFile(slug), link);
      if (row) {
        if (Object.keys(row.props).length) await call(cfg, "PATCH", `/pages/${link.page_id}`, { properties: row.props });
        link.sent = row.sent;
      } else {
        await call(cfg, "PATCH", `/pages/${link.page_id}`, { properties: { title: { title: pageTitle } } });
      }
      writeJson(linkFile(slug), link);
      if (!(await alive(cfg, "blocks", link.anchor_id))) {
        [link.anchor_id] = await appendTree(cfg, link.page_id, [anchorBlock()], { type: "start" }, undefined, state);
        writeJson(linkFile(slug), link);
      }
    } else {
      const made = await call(
        cfg,
        "POST",
        "/pages",
        target && row
          ? { parent: { type: "data_source_id", data_source_id: target.dataSourceId }, properties: row.props }
          : { parent: { page_id: cfg.parent }, properties: { title: { title: pageTitle } } }
      );
      created = true;
      link = { page_id: made.id, url: made.url || "", parent_id: parentKey, anchor_id: "", block_ids: [], synced_at: "", ...(row ? { sent: row.sent } : {}) };
      writeJson(linkFile(slug), link);
      [link.anchor_id] = await appendTree(cfg, link.page_id, [anchorBlock()], undefined, undefined, state);
      writeJson(linkFile(slug), link);
    }

    await appendTree(cfg, link.page_id, sections, { type: "after_block", after_block: { id: link.anchor_id } }, (ids) => {
      link.block_ids = ids;
      writeJson(linkFile(slug), link);
    }, state);
    link.synced_at = new Date().toISOString();
    writeJson(linkFile(slug), link);
    return { url: link.url, synced_at: link.synced_at, created, placedAtEnd: state.placedAtEnd, table: target?.table || "", kept: row?.kept || [] };
  } finally {
    running.delete(slug);
  }
}
