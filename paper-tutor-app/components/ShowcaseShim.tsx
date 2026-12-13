"use client";

import { SHOWCASE, SHOWCASE_OFF, pageDataName } from "@/lib/showcase";

/**
 * 공개 보기판에서만 동작한다. 화면 코드는 그대로 두고, /api/... 요청을 가로채
 * 읽기 요청은 미리 뽑아 둔 /data/*.json 으로 돌리고 쓰기·AI 요청은 "꺼져 있음"으로 답한다.
 * 화면의 useEffect보다 먼저 걸리도록 모듈을 불러오는 순간 바로 설치한다.
 */
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function staticPath(url: URL): string | null {
  const p = url.pathname;
  if (p === "/api/library") return "/data/library.json";
  if (p === "/api/library/page") return `/data/page/${pageDataName(url.searchParams.get("path") || "")}.json`;
  if (p === "/api/papers") return "/data/papers.json";
  const m = p.match(/^\/api\/papers\/([a-z0-9-]+)(?:\/(card|diagrams|figures))?$/);
  if (!m) return null;
  if (m[2] === "figures") return "figures";
  return `/data/papers/${m[1]}${m[2] ? `.${m[2]}` : ""}.json`;
}

type ShimWindow = Window & { __showcaseFetch?: boolean };

if (SHOWCASE && typeof window !== "undefined" && !(window as ShimWindow).__showcaseFetch) {
  (window as ShimWindow).__showcaseFetch = true;
  const real = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, window.location.href);
    if (url.origin !== window.location.origin || !url.pathname.startsWith("/api/")) return real(input, init);
    const method = (init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
    const target = method === "GET" ? staticPath(url) : null;
    if (target === "figures") return json({ ok: true, figures: [] });
    if (!target) return json({ ok: false, error: SHOWCASE_OFF }, 403);
    const res = await real(target);
    if (!res.ok) return json({ ok: false, error: "공개 보기판에 없는 자료입니다." }, 404);
    return res;
  };
}

export default function ShowcaseShim() {
  return null;
}
