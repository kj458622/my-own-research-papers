"use client";

import { useEffect, useRef, useState } from "react";

let counter = 0;
let ready: Promise<typeof import("mermaid").default> | null = null;

function loadMermaid() {
  if (!ready) {
    ready = import("mermaid").then((m) => {
      m.default.initialize({ startOnLoad: false, securityLevel: "strict", theme: "neutral", fontFamily: "inherit", flowchart: { htmlLabels: false } });
      return m.default;
    });
  }
  return ready;
}

/** Mermaid 글자를 그림으로 그린다. 문법이 틀리면 그림 대신 고칠 곳을 알려 준다. */
export default function Mermaid({ code, onError }: { code: string; onError?: (message: string | null) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const text = code.trim();
    if (!text) {
      if (box.current) box.current.innerHTML = "";
      return;
    }
    loadMermaid()
      .then(async (mermaid) => {
        await mermaid.parse(text);
        const { svg } = await mermaid.render(`mmd-${++counter}`, text);
        if (!alive || !box.current) return;
        box.current.innerHTML = svg; // securityLevel strict: 라벨의 HTML·스크립트는 지워진다
        setError(null);
        onError?.(null);
      })
      .catch((e: unknown) => {
        if (!alive) return;
        const message = e instanceof Error ? e.message : String(e);
        setError(message);
        onError?.(message);
        document.querySelectorAll('[id^="dmmd-"]').forEach((n) => n.remove()); // mermaid가 남기는 오류 그림 치우기
      });
    return () => {
      alive = false;
    };
  }, [code, onError]);

  return (
    <div className="mermaid-wrap">
      {error && (
        <p className="status warn" role="alert">
          그림으로 그리지 못했습니다. Mermaid 문법을 확인해 주세요. <small>({error.split("\n")[0].slice(0, 160)})</small>
        </p>
      )}
      <div ref={box} className="mermaid-box" aria-label="다이어그램" />
    </div>
  );
}
