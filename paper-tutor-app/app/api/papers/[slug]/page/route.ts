import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { PAGE_SCRIPT, paperDir, runPython } from "@/lib/library";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };
type PageInfo = { pages: { w: number; h: number }[] };

/**
 * PDF 한 쪽을 그림(PNG)과 글자 위치(JSON)로 돌려준다 (2026-12-07).
 * "PDF + 번역" 보기는 쪽 그림 위에 투명한 글자 층을 얹어서, PDF 문장을 드래그해 질문에 붙일 수 있게 한다.
 *   ?kind=info          쪽 수와 쪽마다 크기
 *   ?kind=img&n=3       3쪽 그림
 *   ?kind=words&n=3     3쪽 글자 위치
 * 만든 것은 papers/<논문>/pages/ 에 두고 다시 쓴다. paper.pdf 가 더 새것이면 다시 만든다.
 */
const SLUG_OK = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/;
const inflight = new Map<string, Promise<boolean>>();

/** 같은 쪽을 그림 요청과 글자 요청이 동시에 부르면 파이썬을 한 번만 돌린다. */
function render(slug: string, what: string): Promise<boolean> {
  const key = `${slug}:${what}`;
  let job = inflight.get(key);
  if (!job) {
    job = runPython([PAGE_SCRIPT, paperDir(slug), what], 90_000)
      .then((r) => {
        if (r.code !== 0) console.warn(`[page:${slug}:${what}] 실패: ${(r.stderr || r.stdout).slice(0, 300)}`);
        return r.code === 0;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, job);
  }
  return job;
}

function fresh(file: string, pdfMtime: number) {
  return fs.existsSync(file) && fs.statSync(file).mtimeMs >= pdfMtime;
}

function fail(message: string, status: number) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

export async function GET(request: NextRequest, { params }: Params) {
  const { slug } = await params;
  if (!SLUG_OK.test(slug) || slug.includes("..")) return fail("논문 이름이 맞지 않습니다.", 400);
  const dir = paperDir(slug);
  const pdf = path.join(dir, "paper.pdf");
  if (!fs.existsSync(pdf)) return fail("PDF가 없습니다.", 404);
  const pdfMtime = fs.statSync(pdf).mtimeMs;
  const pagesDir = path.join(dir, "pages");

  const infoFile = path.join(pagesDir, "info.json");
  if (!fresh(infoFile, pdfMtime) && !(await render(slug, "info"))) return fail("PDF 쪽 정보를 읽지 못했습니다.", 500);
  const info = JSON.parse(fs.readFileSync(infoFile, "utf8")) as PageInfo;

  const kind = request.nextUrl.searchParams.get("kind") || "info";
  if (kind === "info") return NextResponse.json({ ok: true, ...info }, { headers: { "Cache-Control": "private, no-cache" } });
  if (kind !== "img" && kind !== "words") return fail("kind 는 info, img, words 중 하나입니다.", 400);

  const n = Number(request.nextUrl.searchParams.get("n"));
  if (!Number.isInteger(n) || n < 1 || n > info.pages.length) return fail("쪽 번호가 맞지 않습니다.", 400);
  const img = path.join(pagesDir, `p-${n}.png`);
  const words = path.join(pagesDir, `p-${n}.json`);
  if ((!fresh(img, pdfMtime) || !fresh(words, pdfMtime)) && !(await render(slug, String(n)))) return fail(`${n}쪽을 그리지 못했습니다.`, 500);

  const file = kind === "img" ? img : words;
  const stat = fs.statSync(file);
  const etag = `"${stat.size}-${Math.round(stat.mtimeMs)}"`;
  const headers: Record<string, string> = { ETag: etag, "Cache-Control": "private, no-cache" };
  if (request.headers.get("if-none-match") === etag) return new NextResponse(null, { status: 304, headers });
  const bytes = fs.readFileSync(file);
  headers["Content-Type"] = kind === "img" ? "image/png" : "application/json; charset=utf-8";
  headers["Content-Length"] = String(bytes.length);
  return new NextResponse(bytes, { headers });
}
