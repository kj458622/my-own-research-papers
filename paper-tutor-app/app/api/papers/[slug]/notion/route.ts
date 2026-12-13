import { NextRequest, NextResponse } from "next/server";
import { readMeta, readOverview, readQa, readSections, readStatus } from "@/lib/library";
import { appendLog, readCard } from "@/lib/wiki";
import { buildSections, rowValues, type NotionInput } from "@/lib/notionBlocks";
import { NotionError, notionStatus, readNotionLink, syncToNotion } from "@/lib/notion";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ slug: string }> };

const SLUG_RE = /^[a-z0-9][a-z0-9._-]*$/i;

/** Notion 설정이 되어 있는지(무엇이 빠졌는지만)와 이 논문을 마지막으로 보낸 페이지. 키 값은 돌려주지 않는다 */
export async function GET(_request: NextRequest, { params }: Params) {
  const { slug } = await params;
  if (!SLUG_RE.test(slug) || !readMeta(slug)) return NextResponse.json({ ok: false, error: "논문을 찾지 못했습니다." }, { status: 404 });
  const link = readNotionLink(slug);
  return NextResponse.json({ ok: true, ...notionStatus(), link: link?.synced_at ? { url: link.url, synced_at: link.synced_at } : null });
}

/** 논문 개요, 내 메모·감상, 질문 기록을 Notion 페이지(또는 논문 표의 한 줄)로 보낸다 */
export async function POST(request: NextRequest, { params }: Params) {
  const { slug } = await params;
  // 다른 사이트가 이 앱으로 몰래 보내기를 누르지 못하게 같은 주소에서 온 요청만 받는다
  const origin = request.headers.get("origin");
  if (origin) {
    let same = false;
    try { same = new URL(origin).host === request.headers.get("host"); } catch { same = false; }
    if (!same) return NextResponse.json({ ok: false, error: "이 앱 화면에서만 보낼 수 있습니다." }, { status: 403 });
  }
  const meta = SLUG_RE.test(slug) ? readMeta(slug) : null;
  if (!meta) return NextResponse.json({ ok: false, error: "논문을 찾지 못했습니다." }, { status: 404 });
  const status = notionStatus();
  if (!status.configured) return NextResponse.json({ ok: false, error: "Notion 연결이 아직 설정되지 않았습니다.", ...status }, { status: 400 });

  const overview = readOverview(slug);
  const labels = new Map(readSections(slug).map((s) => [s.id, s.label]));
  const input: NotionInput = {
    title: meta.title,
    arxivId: meta.arxiv_id || undefined,
    overview,
    card: readCard(slug),
    qa: readQa(slug),
    sectionLabel: (id) => labels.get(id)
  };
  const sections = buildSections(input);
  try {
    // 보낼 곳 아래에 논문 표가 있으면 그 표의 한 줄로 보낸다 (칸: 제목, 문제, 방법, 결과, 한계, 링크, 앱에 넣은 날)
    const out = await syncToNotion(slug, overview?.title_ko || meta.title, sections, rowValues(input, readStatus(slug).added_at));
    appendLog("Notion", `${slug} ${out.created ? (out.table ? "표에 새 줄로 보냄" : "새 페이지로 보냄") : "다시 보냄"}`);
    return NextResponse.json({ ok: true, ...out });
  } catch (e) {
    const message = e instanceof NotionError ? e.message : "Notion으로 보내지 못했습니다.";
    const code = e instanceof NotionError && e.status >= 400 ? e.status : 502;
    return NextResponse.json({ ok: false, error: message }, { status: code });
  }
}
