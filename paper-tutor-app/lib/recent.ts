/**
 * 첫 화면 '이어 읽기'에 쓰는 최근에 연 논문 (2026-12-07 D6).
 * 이 브라우저의 localStorage 에만 적는다. 논문 폴더나 카드 파일은 바꾸지 않는다.
 */
export const RECENT_KEY = "pt.recent";
const MAX = 6;

export type RecentRead = { slug: string; section: string; label: string; at: string };

function valid(x: unknown): x is RecentRead {
  const r = x as RecentRead;
  return Boolean(r) && typeof r.slug === "string" && typeof r.section === "string" && typeof r.label === "string" && typeof r.at === "string";
}

export function readRecent(): RecentRead[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(list) ? list.filter(valid) : [];
  } catch {
    return [];
  }
}

/** 읽기 화면에서 논문과 섹션을 열 때마다 맨 앞에 적는다. 같은 논문은 한 줄만 남긴다 */
export function rememberRecent(entry: Omit<RecentRead, "at">) {
  try {
    const rest = readRecent().filter((r) => r.slug !== entry.slug);
    window.localStorage.setItem(RECENT_KEY, JSON.stringify([{ ...entry, at: new Date().toISOString() }, ...rest].slice(0, MAX)));
  } catch { /* 저장 못 해도 읽기에는 지장 없음 */ }
}
