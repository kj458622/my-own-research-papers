import type { Metadata } from "next";
import "katex/dist/katex.min.css";
import "./globals.css";
import ShowcaseShim from "@/components/ShowcaseShim";

export const metadata: Metadata = {
  title: "My Own Research Papers",
  description: "논문을 찾고, 한국어로 이해하고, 구조를 그림으로 그려, 나만의 서가에 쌓아 두는 연구 도서관 (Claude Code 기반)"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <ShowcaseShim />
        {children}
      </body>
    </html>
  );
}
