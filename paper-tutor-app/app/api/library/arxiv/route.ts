import { NextRequest, NextResponse } from "next/server";
import { listPapers } from "@/lib/library";

export const dynamic = "force-dynamic";

type ArxivHit = { id: string; title: string; summary: string; authors: string[]; published: string; updated: string; categories: string[]; inLibrary: string | null };

function decode(text: string) {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}
const tag = (block: string, name: string) => decode(block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`))?.[1] || "");

/**
 * 관심 분야 논문 찾기. 바깥(arXiv)으로 나가는 것은 검색어뿐이다.
 * ?q=검색어&sort=relevance|submittedDate
 */
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") || "").trim().slice(0, 200);
  const sort = request.nextUrl.searchParams.get("sort") === "submittedDate" ? "submittedDate" : "relevance";
  if (!q) return NextResponse.json({ ok: false, error: "검색어를 입력해 주세요." }, { status: 400 });
  try {
    const terms = q.split(/\s+/).filter(Boolean).map((w) => `all:${w.replace(/[^\p{L}\p{N}\-]/gu, "")}`).filter((w) => w.length > 4);
    const query = terms.join("+AND+");
    const url = `https://export.arxiv.org/api/query?search_query=${encodeURI(query)}&start=0&max_results=20&sortBy=${sort}&sortOrder=descending`;
    const res = await fetch(url, { headers: { "User-Agent": "paper-tutor/0.1 (local study app)" }, cache: "no-store" });
    if (!res.ok) throw new Error(`arXiv 검색 실패 (${res.status})`);
    const xml = await res.text();
    const owned = new Map<string, string>();
    for (const p of listPapers()) if (p.arxiv_id) owned.set(p.arxiv_id.replace(/v\d+$/, ""), p.slug);
    const hits: ArxivHit[] = [];
    for (const block of xml.split("<entry>").slice(1)) {
      const rawId = tag(block, "id");
      const id = (rawId.match(/abs\/([^\s]+)$/)?.[1] || rawId).replace(/v\d+$/, "");
      hits.push({
        id,
        title: tag(block, "title"),
        summary: tag(block, "summary"),
        authors: Array.from(block.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/g)).map((m) => decode(m[1])),
        published: tag(block, "published").slice(0, 10),
        updated: tag(block, "updated").slice(0, 10),
        categories: Array.from(block.matchAll(/<category[^>]*term="([^"]+)"/g)).map((m) => m[1]),
        inLibrary: owned.get(id) || null
      });
    }
    return NextResponse.json({ ok: true, q, sort, hits });
  } catch (error) {
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "Unknown error" }, { status: 502 });
  }
}
