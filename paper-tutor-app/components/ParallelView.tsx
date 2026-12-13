"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Markdown from "@/components/Markdown";
import FigText from "@/components/FigText";
import type { HlMap } from "@/lib/highlight";

/**
 * 원문(왼쪽)과 번역(오른쪽)을 문단 단위로 나란히 보여준다.
 * 번역 기준(docs/translation-style.md)이 문단을 합치거나 빼지 않고 [p.N] 표시를 같은 자리에 남기라고 하므로,
 * [p.N]을 동기 지점으로 삼아 그 사이 문단을 순서대로 짝짓는다. 개수가 다른 구간은 통째로 두 열에 둔다.
 */

type Segment = { page?: string; blocks: string[] };
type Row = { key: string; page?: string; left?: string; right?: string; wide?: boolean };

const PAGE_RE = /^\[p\.(\d+)\]$/;

function splitBlocks(text: string): string[] {
  const body = text.replace(/^# .*\n+/, "");
  return body.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
}

function segment(blocks: string[]): Segment[] {
  const out: Segment[] = [{ blocks: [] }];
  for (const block of blocks) {
    const page = block.match(PAGE_RE);
    if (page) out.push({ page: page[1], blocks: [] });
    else out[out.length - 1].blocks.push(block);
  }
  return out.filter((s, i) => s.blocks.length > 0 || (s.page && i > 0));
}

export function alignParallel(original: string, ko: string): Row[] {
  const so = segment(splitBlocks(original));
  const sk = segment(splitBlocks(ko));
  const rows: Row[] = [];
  const pagesMatch = so.length === sk.length && so.every((s, i) => s.page === sk[i].page);
  const pairsO = pagesMatch ? so : [{ blocks: so.flatMap((s) => (s.page ? [`[p.${s.page}]`, ...s.blocks] : s.blocks)) }];
  const pairsK = pagesMatch ? sk : [{ blocks: sk.flatMap((s) => (s.page ? [`[p.${s.page}]`, ...s.blocks] : s.blocks)) }];

  pairsO.forEach((o, i) => {
    const k = pairsK[i] || { blocks: [] };
    if (o.page) rows.push({ key: `p${i}`, page: o.page });
    const left = o.blocks.filter((b) => !PAGE_RE.test(b));
    const right = k.blocks.filter((b) => !PAGE_RE.test(b));
    if (left.length === right.length) {
      left.forEach((l, j) => rows.push({ key: `${i}-${j}`, left: l, right: right[j] }));
      return;
    }
    // 개수가 다르면 겹치는 만큼만 짝짓고 나머지는 한 줄에 몰아 둔다
    const n = Math.min(left.length, right.length);
    const slack = Math.abs(left.length - right.length);
    if (n >= 2 && slack <= 2) {
      for (let j = 0; j < n - 1; j += 1) rows.push({ key: `${i}-${j}`, left: left[j], right: right[j] });
      rows.push({ key: `${i}-tail`, left: left.slice(n - 1).join("\n\n"), right: right.slice(n - 1).join("\n\n") });
    } else {
      rows.push({ key: `${i}-all`, left: left.join("\n\n"), right: right.join("\n\n"), wide: true });
    }
  });
  return rows;
}

function cleanLeft(text: string) {
  return text.replace(/\[p\.(\d+)\]/g, " (p.$1) ");
}

/** 원문 칸이 차지하는 비율. 0.25~0.75 사이에서 사용자가 끌어 정하고, 이 브라우저에 기억한다 (2026-12-08) */
const RATIO_KEY = "pt.origR";
const RATIO_MIN = 0.25;
const RATIO_MAX = 0.75;
const clampRatio = (r: number) => Math.round(Math.min(RATIO_MAX, Math.max(RATIO_MIN, r)) * 1000) / 1000;

function saveRatio(r: number | null) {
  try {
    if (r === null) window.localStorage.removeItem(RATIO_KEY);
    else window.localStorage.setItem(RATIO_KEY, JSON.stringify(r));
  } catch { /* 저장 못 해도 동작에는 지장 없음 */ }
}

/** hlEn·hlKo: 원문·번역에서 칠할 문장 (2026-12-07 F7) */
export default function ParallelView({ original, ko, onFigure, cites = false, hlEn, hlKo }: { original: string; ko: string; onFigure?: (label: string) => void; cites?: boolean; hlEn?: HlMap; hlKo?: HlMap }) {
  const rows = alignParallel(original, ko);
  const [ratio, setRatio] = useState(0.5);
  const ratioRef = useRef(0.5);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(RATIO_KEY) || "null");
      if (typeof saved === "number" && Number.isFinite(saved)) {
        ratioRef.current = clampRatio(saved);
        setRatio(ratioRef.current);
      }
    } catch { /* 저장값이 깨졌으면 반반으로 */ }
  }, []);

  function commit(next: number | null) {
    const value = next === null ? 0.5 : clampRatio(next);
    ratioRef.current = value;
    setRatio(value);
    saveRatio(next === null ? null : value);
  }

  /** 원문과 번역 사이를 끌어 비율을 바꾼다. 끄는 동안은 화면 변수만 바꿔 긴 본문을 다시 그리지 않는다 */
  function startDrag(e: React.PointerEvent<HTMLDivElement>) {
    const box = boxRef.current;
    if (!box || e.button !== 0) return;
    e.preventDefault();
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    const rect = box.getBoundingClientRect();
    const gap = parseFloat(getComputedStyle(box).getPropertyValue("--pv-gap")) || 22;
    let last: number | null = null;
    document.body.classList.add("col-resizing");
    box.classList.add("dragging");
    const move = (ev: PointerEvent) => {
      last = clampRatio((ev.clientX - rect.left - gap / 2) / Math.max(1, rect.width - gap));
      box.style.setProperty("--orig-r", String(last));
    };
    const up = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", up);
      document.body.classList.remove("col-resizing");
      box.classList.remove("dragging");
      if (last !== null) commit(last);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", up);
  }

  return (
    <div className="parallel" ref={boxRef} style={{ "--orig-r": ratio } as CSSProperties}>
      <div
        className="pv-handle"
        role="separator"
        aria-orientation="vertical"
        aria-label="원문과 번역 칸 너비 조절"
        aria-valuemin={RATIO_MIN * 100}
        aria-valuemax={RATIO_MAX * 100}
        aria-valuenow={Math.round(ratio * 100)}
        tabIndex={0}
        title="끌어서 원문·번역 너비 조절 · 두 번 누르면 반반"
        onPointerDown={startDrag}
        onDoubleClick={() => commit(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") { e.preventDefault(); commit(ratioRef.current - 0.02); }
          else if (e.key === "ArrowRight") { e.preventDefault(); commit(ratioRef.current + 0.02); }
          else if (e.key === "Home") { e.preventDefault(); commit(null); }
        }}
      />
      <div className="parallel-row head"><span>원문</span><span>번역</span></div>
      {rows.map((row) =>
        row.page ? (
          <div key={row.key} className="parallel-page"><span className="page-mark">p.{row.page}</span></div>
        ) : (
          <div key={row.key} className={`parallel-row ${row.wide ? "wide" : ""}`}>
            <div className="orig" data-hl-side="orig"><FigText text={cleanLeft(row.left || "")} onFigure={onFigure} cites={cites} highlights={hlEn} /></div>
            <div className="ko" data-hl-side="ko"><Markdown text={row.right || ""} cites={cites} highlights={hlKo} /></div>
          </div>
        )
      )}
    </div>
  );
}
