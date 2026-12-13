import type { CSSProperties } from "react";

/**
 * 논문마다 정해지는 책 표지(클로스) 색.
 * slug에서 계산하므로 개요의 책장, 논문 읽기의 목록, 도서관의 표에서 같은 논문은 늘 같은 색이다.
 * 글자색(fg)은 표지 위 12px 굵은 글씨가 4.5:1 이상 대비가 나오도록 짝지었다.
 */
export type Cloth = { bg: string; fg: string };

const CLOTHS: Cloth[] = [
  { bg: "#7A2E2E", fg: "#F6EFE2" }, // 적갈색
  { bg: "#2F5D4A", fg: "#F2F1E6" }, // 병 초록
  { bg: "#283A6B", fg: "#EEF0F7" }, // 남색
  { bg: "#C99A2E", fg: "#1D2440" }, // 겨자색
  { bg: "#3F7677", fg: "#F1F5F2" }, // 청록
  { bg: "#5E3B5C", fg: "#F5EEF3" }, // 자두색
  { bg: "#A5502A", fg: "#FBF1E8" }, // 녹슨 주황
  { bg: "#59636E", fg: "#F1F3F5" }, // 석판 회색
  { bg: "#6B6B2F", fg: "#F6F4E4" }, // 올리브
  { bg: "#5470B0", fg: "#F3F5FB" } // 수레국화
];

function hash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h;
}

export function paperCloth(slug: string): Cloth {
  return CLOTHS[hash(slug) % CLOTHS.length];
}

/** 책 두께(px). 쪽수가 같아도 두께가 조금씩 달라 실제 서가처럼 보이게 한다. */
export function spineWidth(slug: string) {
  return 32 + ((hash(slug) >>> 5) % 13);
}

/** CSS 변수 --cloth, --cloth-fg 로 넘긴다. */
export function clothStyle(slug: string, extra: CSSProperties = {}): CSSProperties {
  const c = paperCloth(slug);
  return { ...extra, ["--cloth" as string]: c.bg, ["--cloth-fg" as string]: c.fg } as CSSProperties;
}
