/**
 * 읽기 화면 머리의 '읽기 상태'와 '내 카드' 탭이 같은 상태를 보이게 하는 작은 알림 (2026-12-07 F6).
 * 어느 한쪽이 카드를 저장하면 저장된 카드를 실어 알리고, 다른 쪽은 그 값으로 화면을 맞춘다.
 */
export type ReadStatus = "읽을 것" | "읽는 중" | "끝";
export const READ_STATUSES: ReadStatus[] = ["읽을 것", "읽는 중", "끝"];
export type SavedCardStatus = { status: ReadStatus; status_by?: "나" | "자동"; updated_at?: string };
export type CardSavedDetail = { slug: string; card: SavedCardStatus };

export const CARD_SAVED_EVENT = "pt:card-saved";

export function announceCardSaved(slug: string, card: SavedCardStatus) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<CardSavedDetail>(CARD_SAVED_EVENT, { detail: { slug, card } }));
}

/** 알림을 받는다. 돌려준 함수를 부르면 그만 받는다 */
export function onCardSaved(fn: (detail: CardSavedDetail) => void): () => void {
  const handler = (e: Event) => fn((e as CustomEvent<CardSavedDetail>).detail);
  window.addEventListener(CARD_SAVED_EVENT, handler);
  return () => window.removeEventListener(CARD_SAVED_EVENT, handler);
}
