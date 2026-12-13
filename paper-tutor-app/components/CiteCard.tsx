"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { citeNumbers, type RefEntry } from "@/lib/references";

type Open = { nums: number[]; left: number; top?: number; bottom?: number };

const SHOW_MAX = 4;
const WIDTH = 360;

/**
 * 본문·번역의 인용 번호(span.cite)에 마우스를 올리거나 키보드로 고르면 참고문헌 카드를 띄운다 (2026-12-07 F4).
 * 내 서재에 있는 논문이면 "내 서재에서 열기", 없으면 "논문 찾기로"(arXiv 검색)로 잇는다.
 * 휴대폰처럼 마우스가 없으면 번호를 눌러 연다.
 */
export default function CiteCard({ refs, onOpenAll }: { refs: RefEntry[]; onOpenAll?: () => void }) {
  const [open, setOpen] = useState<Open | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const byN = useMemo(() => new Map(refs.map((r) => [r.n, r])), [refs]);

  useEffect(() => {
    const citeOf = (t: EventTarget | null) => (t instanceof Element ? (t.closest(".cite[data-cite]") as HTMLElement | null) : null);
    const inCard = (t: EventTarget | null) => t instanceof Element && Boolean(t.closest(".cite-card"));
    const place = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      const w = Math.min(WIDTH, window.innerWidth - 16);
      const left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 8));
      const below = window.innerHeight - r.bottom;
      const nums = citeNumbers(el.dataset.cite || "");
      setOpen(below < 240 && r.top > below ? { nums, left, bottom: window.innerHeight - r.top + 6 } : { nums, left, top: r.bottom + 6 });
    };
    const show = (el: HTMLElement, delay: number) => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => place(el), delay);
    };
    const hideSoon = () => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setOpen(null), 220);
    };
    const onOver = (e: MouseEvent) => {
      const el = citeOf(e.target);
      if (el) show(el, 120);
      else if (inCard(e.target)) window.clearTimeout(timer.current);
    };
    const onOut = (e: MouseEvent) => {
      if ((citeOf(e.target) || inCard(e.target)) && !citeOf(e.relatedTarget) && !inCard(e.relatedTarget)) hideSoon();
    };
    const onFocusIn = (e: FocusEvent) => {
      const el = citeOf(e.target);
      if (el) show(el, 0);
      else if (inCard(e.target)) window.clearTimeout(timer.current);
    };
    const onFocusOut = (e: FocusEvent) => {
      if ((citeOf(e.target) || inCard(e.target)) && !citeOf(e.relatedTarget) && !inCard(e.relatedTarget)) hideSoon();
    };
    const onClick = (e: MouseEvent) => {
      const el = citeOf(e.target);
      if (el) show(el, 0);
      else if (!inCard(e.target)) setOpen(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
    };
    const onScroll = (e: Event) => {
      if (!inCard(e.target)) setOpen(null);
    };
    document.addEventListener("mouseover", onOver);
    document.addEventListener("mouseout", onOut);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      window.clearTimeout(timer.current);
      document.removeEventListener("mouseover", onOver);
      document.removeEventListener("mouseout", onOut);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  if (!open || open.nums.length === 0) return null;
  const found = open.nums.filter((n) => byN.has(n));
  const missing = open.nums.filter((n) => !byN.has(n));
  const shown = found.slice(0, SHOW_MAX);
  const rest = found.length - shown.length;

  return (
    <div className="cite-card" role="dialog" aria-label="참고문헌" style={{ left: open.left, top: open.top, bottom: open.bottom, width: Math.min(WIDTH, typeof window === "undefined" ? WIDTH : window.innerWidth - 16) }}>
      <ul>
        {shown.map((n) => {
          const r = byN.get(n)!;
          return (
            <li key={n}>
              <p><span className="cite-n">[{n}]</span> {r.text}</p>
              {r.slug ? (
                <a className="cite-go mine" href={`/read?paper=${encodeURIComponent(r.slug)}`}>내 서재에서 열기</a>
              ) : (
                <a className="cite-go" href={`/library?tab=find&q=${encodeURIComponent((r.title || r.text).slice(0, 160))}`}>논문 찾기로</a>
              )}
            </li>
          );
        })}
      </ul>
      {(rest > 0 || missing.length > 0) && (
        <p className="cite-more">
          {rest > 0 && <>외 {rest}편. </>}
          {missing.length > 0 && <>[{missing.join(", ")}]은 참고문헌 목록에서 찾지 못했습니다. </>}
          {onOpenAll && <button type="button" className="link" onClick={() => { setOpen(null); onOpenAll(); }}>참고문헌 전체 보기</button>}
        </p>
      )}
    </div>
  );
}
