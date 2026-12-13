/**
 * 인용 복사 (2026-12-07 F6).
 * 앱에는 저자 정보가 없어서 저자는 넣지 않는다(지어내지 않는다). 연도는 arXiv 번호(YYMM.NNNNN)의 앞 두 자리에서 읽는다.
 * 파일을 읽지 않으므로 서버와 브라우저, 공개 보기판 어디서나 쓴다.
 */
export type CiteInput = { slug: string; title: string; arxivId?: string };

/** "2406.09756" → "2024". 옛 형식(hep-th/9901001)이나 모르는 형식은 undefined */
export function arxivYear(id?: string): string | undefined {
  const m = id?.trim().match(/^(\d{2})(\d{2})\.\d{4,5}(?:v\d+)?$/);
  if (!m) return undefined;
  const month = Number(m[2]);
  return month >= 1 && month <= 12 ? `20${m[1]}` : undefined;
}

export const arxivUrl = (id: string) => `https://arxiv.org/abs/${encodeURIComponent(id.trim())}`;

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

/** 글로 붙여 넣는 인용: "Title. arXiv:2406.09756, 2024. https://arxiv.org/abs/2406.09756" */
export function citeText({ title, arxivId }: CiteInput): string {
  const t = oneLine(title).replace(/[.。]$/, "");
  if (!arxivId) return `${t}.`;
  const year = arxivYear(arxivId);
  return `${t}. arXiv:${arxivId.trim()}${year ? `, ${year}` : ""}. ${arxivUrl(arxivId)}`;
}

/** LaTeX용 BibTeX(@misc). 제목의 {}\ 는 지우고 & % # _ 는 LaTeX에서 깨지지 않게 앞에 \ 를 붙인다 */
export function citeBibtex({ slug, title, arxivId }: CiteInput): string {
  const year = arxivYear(arxivId);
  const key = `${slug.replace(/[^a-z0-9]+/gi, "").toLowerCase() || "paper"}${year || ""}`;
  const safe = oneLine(title).replace(/[{}\\]/g, "").replace(/([&%#_])/g, "\\$1");
  const fields = [`  title = {${safe}}`];
  if (arxivId) fields.push(`  eprint = {${arxivId.trim()}}`, "  archivePrefix = {arXiv}");
  if (year) fields.push(`  year = {${year}}`);
  if (arxivId) fields.push(`  url = {${arxivUrl(arxivId)}}`);
  return `@misc{${key},\n${fields.join(",\n")}\n}`;
}
