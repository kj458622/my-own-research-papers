"use client";

/**
 * 작은 설정 창 (2026-12-07)
 * 버튼을 누르면 아래로 펼쳐지는 칸. 밖을 누르거나 Esc를 누르면 닫힌다.
 * 모양은 ⋯ 더 보기 메뉴(MoreMenu)와 같고, 안에 아무 내용이나 넣을 수 있다.
 */
import { useEffect, useRef, type ReactNode } from "react";

export default function Popover({ label, title, align = "right", className = "", children }: { label: ReactNode; title: string; align?: "left" | "right"; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);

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

  return (
    <details className={`more-menu ${align} ${className}`} ref={ref}>
      <summary className="button small ghost" aria-label={title} title={title}>{label}</summary>
      <div className="more-menu-list popover-body">{children}</div>
    </details>
  );
}
