"use client";

/**
 * 자주 쓰지 않는 버튼을 접어 두는 "더 보기" 메뉴 (2026-12-07)
 * 읽기 화면의 버튼 수를 줄이려고 만들었다. 다시 번역·다시 분석·삭제처럼 가끔 쓰는 것만 넣는다.
 * 밖을 누르거나 Esc를 누르면 닫힌다.
 */
import { useEffect, useRef, type ReactNode } from "react";

/** checked가 있으면 하나를 고르는 메뉴(읽기 상태 등)로 보고 고른 줄에 ✓를 단다 */
export type MoreItem = { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; title?: string; checked?: boolean };

/** trigger를 주면 ⋯ 대신 그 글자를 단추에 보인다 (2026-12-07 F6: 읽기 상태, 인용 복사) */
export default function MoreMenu({ items, label = "더 보기", align = "right", trigger }: { items: (MoreItem | null | false | "" | undefined)[]; label?: string; align?: "left" | "right"; trigger?: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const shown = items.filter(Boolean) as MoreItem[];

  useEffect(() => {
    function close(e: MouseEvent | KeyboardEvent) {
      const el = ref.current;
      if (!el || !el.open) return;
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !el.contains(e.target as Node)) el.open = false;
    }
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);

  if (shown.length === 0) return null;
  const safe = shown.filter((i) => !i.danger);
  const danger = shown.filter((i) => i.danger);
  const row = (i: MoreItem): ReactNode => (
    <button
      key={i.label}
      type="button"
      role={i.checked === undefined ? "menuitem" : "menuitemradio"}
      aria-checked={i.checked === undefined ? undefined : i.checked}
      className={[i.danger ? "danger" : "", i.checked ? "checked" : ""].filter(Boolean).join(" ")}
      disabled={i.disabled}
      title={i.title}
      onClick={() => {
        if (ref.current) ref.current.open = false;
        i.onClick();
      }}
    >
      {i.label}
    </button>
  );

  return (
    <details className={`more-menu ${align}`} ref={ref}>
      <summary className={`button small ghost${trigger ? " text" : ""}`} aria-label={label} title={label}>{trigger ?? "⋯"}</summary>
      <div className="more-menu-list" role="menu">
        {safe.map(row)}
        {safe.length > 0 && danger.length > 0 && <hr />}
        {danger.map(row)}
      </div>
    </details>
  );
}
