"use client";

import { Fragment, type ReactNode } from "react";
import { sentenceKey, splitSentences, type HlKind, type HlMap } from "@/lib/highlight";
import { renderRawMath, splitRawLatex, type RawPart } from "@/lib/rawLatex";

const FIG_RE = /(\b(?:Figure|Fig\.|Figs\.|Table)\s?\d+\b)/g;
const CITE_SPLIT_RE = /(\[\d{1,3}(?:\s*[,–-]\s*\d{1,3})*\])/;

/** "[14, 40]" 같은 인용 번호를 마우스를 올리면 참고문헌 카드가 뜨는 표시로 바꾼다 (2026-12-07 F4). 카드는 CiteCard 가 띄운다 */
function withCites(text: string, keyBase: string): ReactNode[] {
  return text.split(CITE_SPLIT_RE).map((part, i) =>
    i % 2 === 1 ? (
      <span key={`${keyBase}-${i}`} className="cite" data-cite={part.slice(1, -1)} tabIndex={0}>{part}</span>
    ) : (
      <Fragment key={`${keyBase}-${i}`}>{part}</Fragment>
    )
  );
}

function plain(text: string, keyBase: string, onFigure: ((label: string) => void) | undefined, cites: boolean): ReactNode {
  if (!onFigure) return cites ? withCites(text, keyBase) : text;
  return text.split(FIG_RE).map((part, i) =>
    i % 2 === 1 ? (
      <button key={`${keyBase}-f${i}`} type="button" className="fig-link" onClick={() => onFigure(part)} title="그림·표 보기">{part}</button>
    ) : (
      <Fragment key={`${keyBase}-f${i}`}>{cites ? withCites(part, `${keyBase}-${i}`) : part}</Fragment>
    )
  );
}

/** 글 조각은 그림 링크·인용 표시를 붙여 그대로, 수식 조각은 KaTeX 로 그린다. 그리지 못한 수식은 원래 글자 그대로 보인다 */
function renderParts(parts: RawPart[], keyBase: string, onFigure: ((label: string) => void) | undefined, cites: boolean): ReactNode[] {
  return parts.map((p, i) => {
    const key = `${keyBase}-m${i}`;
    if (p.kind === "math") {
      const html = renderRawMath(p);
      if (html) return <span key={key} className={p.display ? "raw-math display" : "raw-math"} dangerouslySetInnerHTML={{ __html: html }} />;
    }
    return <Fragment key={key}>{plain(p.raw, key, onFigure, cites)}</Fragment>;
  });
}

/** 문단 안 [start, end) 구간에 든 조각만. 글 조각은 잘라 내고, 구간에 다 들어가지 않는 수식은 글로 둔다 */
function sliceParts(parts: RawPart[], start: number, end: number): RawPart[] {
  const out: RawPart[] = [];
  let pos = 0;
  for (const p of parts) {
    const a = pos;
    const b = pos + p.raw.length;
    pos = b;
    if (b <= start || a >= end) continue;
    if (p.kind === "math" && a >= start && b <= end) out.push(p);
    else out.push({ kind: "text", raw: p.raw.slice(Math.max(0, start - a), Math.min(p.raw.length, end - a)) });
  }
  return out;
}

/** 문장 나누기가 수식 한가운데("…}. (4)")를 자르면 그 문장들을 한 묶음으로 둔다. 칠할 색은 묶음 안 문장의 색을 쓴다 */
function sentenceGroups(chunk: string, parts: RawPart[], highlights: HlMap) {
  const spans: [number, number][] = [];
  let pos = 0;
  for (const p of parts) {
    if (p.kind === "math") spans.push([pos, pos + p.raw.length]);
    pos += p.raw.length;
  }
  const groups: { start: number; end: number; kind?: HlKind }[] = [];
  let cur: (typeof groups)[number] | null = null;
  pos = 0;
  for (const s of splitSentences(chunk)) {
    const start = pos;
    pos += s.length;
    if (!cur) cur = { start, end: pos };
    cur.end = pos;
    cur.kind ??= highlights.get(sentenceKey(s));
    const end = cur.end;
    if (!spans.some(([a, b]) => end > a && end < b)) {
      groups.push(cur);
      cur = null;
    }
  }
  if (cur) groups.push(cur);
  return groups;
}

/**
 * 본문 속 "Figure 2", "Table 3" 을 누를 수 있게 만든다. 누르면 그림·표 패널의 해당 카드로 이동한다.
 * cites 를 켜면 인용 번호도 참고문헌 카드와 잇는다.
 * highlights 를 주면 고른 문장을 문제·방법·결과 색으로 옅게 칠한다 (2026-12-07 F7). 문단(빈 줄)마다 문장을 나눈다.
 * 원문에 $ 없이 섞인 LaTeX 수식은 문단마다 찾아 수식으로 그린다 (2026-12-07, lib/rawLatex).
 */
export default function FigText({ text, onFigure, cites = false, highlights }: { text: string; onFigure?: (label: string) => void; cites?: boolean; highlights?: HlMap }) {
  return (
    <>
      {text.split(/(\n\s*\n)/).map((chunk, c) => {
        if (c % 2 === 1) return <Fragment key={`g${c}`}>{chunk}</Fragment>;
        const parts = splitRawLatex(chunk);
        if (!highlights?.size) return <Fragment key={`c${c}`}>{renderParts(parts, `c${c}`, onFigure, cites)}</Fragment>;
        return sentenceGroups(chunk, parts, highlights).map((g, i) => {
          const key = `${c}-${i}`;
          if (!g.kind) return <Fragment key={key}>{renderParts(sliceParts(parts, g.start, g.end), key, onFigure, cites)}</Fragment>;
          const core = chunk.slice(g.start, g.end).trimEnd();
          const coreEnd = g.start + core.length;
          return (
            <Fragment key={key}>
              <mark className={`hl hl-${g.kind}`}>{renderParts(sliceParts(parts, g.start, coreEnd), key, onFigure, cites)}</mark>
              {chunk.slice(coreEnd, g.end)}
            </Fragment>
          );
        });
      })}
    </>
  );
}
