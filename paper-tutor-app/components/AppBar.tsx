"use client";

import Link from "next/link";
import type { MouseEvent } from "react";
import { SHOWCASE } from "@/lib/showcase";

export type AppScreen = "home" | "read" | "library" | "find";

const LINKS: [AppScreen, string, string][] = [
  ["home", "/", "개요"],
  ["read", "/read", "논문 읽기"],
  ["library", "/library", "나만의 도서관"],
  ["find", "/library?tab=find", "논문 찾기"]
];

/**
 * 세 화면(개요·논문 읽기·나만의 도서관)이 함께 쓰는 위쪽 막대.
 * onSameScreen을 주면, 그 화면 안에서 처리할 링크(예: 도서관 안의 탭)를 페이지 이동 없이 넘겨받는다.
 */
export default function AppBar({ current, onSameScreen }: { current: AppScreen; onSameScreen?: (to: AppScreen, href: string, e: MouseEvent<HTMLAnchorElement>) => void }) {
  return (
    <>
    <header className="home-bar app-bar">
      <Link href="/" className="home-brand">
        <svg className="brand-mark" viewBox="0 0 40 32" aria-hidden="true" focusable="false">
          <rect x="4" y="5" width="7" height="22" rx="1" fill="#283A6B" />
          <rect x="12" y="2" width="8" height="25" rx="1" fill="#7A2E2E" />
          <rect x="13" y="6" width="6" height="1.6" fill="#C9A646" />
          <rect x="13" y="22" width="6" height="1.6" fill="#C9A646" />
          <rect x="25" y="5" width="7" height="22" rx="1" fill="#C99A2E" transform="rotate(14 25 27)" />
          <rect x="1" y="27" width="38" height="4" rx="1" fill="#8B5E3C" />
        </svg>
        <span className="brand-name">My Own Research Papers</span>
      </Link>
      <nav aria-label="화면">
        {LINKS.filter(([key]) => !(SHOWCASE && key === "find")).map(([key, href, label]) => (
          <Link key={key} href={href} aria-current={current === key ? "page" : undefined} onClick={onSameScreen ? (e) => onSameScreen(key, href, e) : undefined}>
            {label}
          </Link>
        ))}
      </nav>
    </header>
    {SHOWCASE && <p className="showcase-note">공개 보기판입니다. 요약, 해설, 개념 위키, 노트만 읽을 수 있습니다. 논문 원문·번역·그림은 싣지 않았고, AI 분석과 저장은 내 컴퓨터에서 실행할 때만 됩니다.</p>}
    </>
  );
}
