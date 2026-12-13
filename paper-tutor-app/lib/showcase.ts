/**
 * 공개 보기판(읽기 전용 정적 사이트) 설정.
 * NEXT_PUBLIC_SHOWCASE=1 로 빌드할 때만 켜진다. 평소 `npm run dev`에서는 꺼져 있어 아무것도 바뀌지 않는다.
 * 공개판에서는 서버(API)가 없으므로 화면이 부르는 /api/... 읽기 요청을 미리 뽑아 둔 /data/*.json 으로 돌린다
 * (components/ShowcaseShim.tsx, 자료 뽑기는 scripts/export-showcase.mjs).
 */
export const SHOWCASE = process.env.NEXT_PUBLIC_SHOWCASE === "1";

export const SHOWCASE_OFF = "공개 보기판이라 이 기능은 꺼져 있습니다. AI 분석·번역·저장은 내 컴퓨터에서 실행할 때만 됩니다.";

/** 위키 페이지 경로(wiki/concepts/x.md)를 정적 자료 파일 이름으로. export-showcase.mjs 와 같은 규칙. */
export function pageDataName(rel: string) {
  return rel.replace(/[^A-Za-z0-9._-]/g, "_");
}

/** 원본 PDF 주소. 공개판에는 PDF를 싣지 않으므로 arXiv 원문으로 보낸다(arXiv 번호가 없으면 빈 문자열). */
export function pdfHref(slug: string, arxivId: string | undefined, page?: number) {
  const hash = page ? `#page=${page}` : "";
  if (!SHOWCASE) return `/api/papers/${slug}/pdf${hash}`;
  return arxivId ? `https://arxiv.org/pdf/${arxivId}${hash}` : "";
}
