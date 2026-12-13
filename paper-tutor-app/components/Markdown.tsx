"use client";

import { useMemo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import type { Element, ElementContent, Root, RootContent } from "hast";
import { HL_END, HL_START_KIND, markMarkdown, type HlKind, type HlMap } from "@/lib/highlight";
import { normalizeDisplayMath } from "@/lib/displayMath";

const CITE_SPLIT_RE = /(\[\d{1,3}(?:\s*[,–-]\s*\d{1,3})*\])/;
const SKIP_TAGS = new Set(["code", "pre", "a", "script", "style"]);

/** 번역문 속 인용 번호 "[14, 40]" 을 참고문헌 카드와 잇는 표시(span.cite)로 바꾼다 (2026-12-07 F4). 수식·코드·링크 안은 건드리지 않는다 */
function rehypeCites() {
  const walk = (node: Root | Element) => {
    if (node.type === "element") {
      const cls = node.properties?.className;
      if (SKIP_TAGS.has(node.tagName) || (Array.isArray(cls) && cls.some((c) => String(c).includes("katex")))) return;
    }
    const out: (RootContent | ElementContent)[] = [];
    for (const child of node.children) {
      if (child.type === "text" && CITE_SPLIT_RE.test(child.value)) {
        child.value.split(CITE_SPLIT_RE).forEach((part, i) => {
          if (!part) return;
          if (i % 2 === 1) out.push({ type: "element", tagName: "span", properties: { className: ["cite"], dataCite: part.slice(1, -1), tabIndex: 0 }, children: [{ type: "text", value: part }] });
          else out.push({ type: "text", value: part });
        });
      } else {
        if (child.type === "element") walk(child);
        out.push(child);
      }
    }
    node.children = out as typeof node.children;
  };
  return (tree: Root) => walk(tree);
}

// ── 핵심 문장 칠하기 (2026-12-07 F7) ──
// lib/highlight 의 markMarkdown 이 고른 문장 앞뒤에 보이지 않는 표시(~3 시작,  끝)를 넣는다.
// 여기서는 그 표시 사이를 <mark class="hl hl-종류"> 로 감싸고 표시는 지운다.
// 표시가 굵은 글씨처럼 안쪽 요소에 들어 있으면 그 요소째로 감싼다. 문단 묶음(목록, 표)을 건너 감싸지는 않는다.
const SENT_RE = /[-]/;
const SENT_SPLIT = /([-])/;
const SENT_ALL = /[-]/g;
const BLOCK_GROUPS = new Set(["ul", "ol", "table", "thead", "tbody", "tfoot", "tr", "blockquote", "div", "section"]);

type Parent = Root | Element;
type Item = { node: ElementContent } | { mark: string };

function sentinels(node: ElementContent, out: string[] = []): string[] {
  if (node.type === "text") out.push(...(node.value.match(SENT_ALL) || []));
  else if (node.type === "element") node.children.forEach((c) => sentinels(c, out));
  return out;
}

function strip(node: Root | RootContent | ElementContent) {
  if (node.type === "text") node.value = node.value.replace(SENT_ALL, "");
  else if (node.type === "element" || node.type === "root") (node.children as (RootContent | ElementContent)[]).forEach(strip);
}

const markEl = (kind: HlKind, children: ElementContent[]): Element => ({ type: "element", tagName: "mark", properties: { className: ["hl", `hl-${kind}`] }, children });

function rehypeHighlights() {
  const visit = (node: Parent) => {
    for (const child of node.children) if (child.type === "element") visit(child);
    // 자식들을 [글·요소 | 표시] 한 줄로 편다
    const items: Item[] = [];
    for (const child of node.children as ElementContent[]) {
      if (child.type === "text" && SENT_RE.test(child.value)) {
        for (const part of child.value.split(SENT_SPLIT)) {
          if (!part) continue;
          items.push(part.length === 1 && SENT_RE.test(part) ? { mark: part } : { node: { type: "text", value: part } });
        }
      } else if (child.type === "element") {
        const left = sentinels(child);
        if (left.length === 0) { items.push({ node: child }); continue; }
        strip(child);
        // 안쪽에 남은 끝 표시는 요소 뒤로, 시작 표시는 요소 앞으로 (끝 다음에 온 시작은 뒤로)
        const before: string[] = [];
        const after: string[] = [];
        let seenEnd = false;
        for (const c of left) {
          if (c === HL_END) { after.push(c); seenEnd = true; } else (seenEnd ? after : before).push(c);
        }
        before.forEach((m) => items.push({ mark: m }));
        items.push({ node: child });
        after.forEach((m) => items.push({ mark: m }));
      } else {
        items.push({ node: child });
      }
    }
    if (node.type === "root" || BLOCK_GROUPS.has(node.tagName)) {
      node.children = items.flatMap((i) => ("node" in i ? [i.node] : [])) as typeof node.children;
      return;
    }
    // 시작과 끝을 짝지어 감싼다. 짝이 없는 표시는 부모가 다시 보도록 글자로 남긴다
    const out: ElementContent[] = [];
    let open: { kind: HlKind; at: number; char: string } | null = null;
    for (const it of items) {
      if ("node" in it) { out.push(it.node); continue; }
      if (it.mark === HL_END) {
        if (open) {
          const inner = out.splice(open.at);
          out.push(markEl(open.kind, inner));
          open = null;
        } else out.push({ type: "text", value: HL_END });
      } else {
        if (open) out.splice(open.at, 0, { type: "text", value: open.char });
        open = { kind: HL_START_KIND[it.mark], at: out.length, char: it.mark };
      }
    }
    if (open) out.splice(open.at, 0, { type: "text", value: open.char });
    node.children = out;
  };
  return (tree: Root) => {
    visit(tree);
    strip(tree);
  };
}

/**
 * 수식 안의 "\*" 를 "*" 로 바꾼다 (2026-12-07). 마크다운 기울임을 피하려고 붙인 \ 가 수식 안에 남은 것인데,
 * 수식 안에서는 마크다운이 \ 를 지우지 않고 KaTeX 는 \* 를 몰라 빨간 오류가 된다. 줄바꿈 "\\*" 는 그대로 둔다
 */
function rehypeMathStar() {
  const walk = (node: Root | Element) => {
    for (const child of node.children) {
      if (child.type !== "element") continue;
      const cls = child.properties?.className;
      if (Array.isArray(cls) && cls.includes("language-math")) {
        for (const c of child.children) if (c.type === "text") c.value = c.value.replace(/(?<!\\)\\\*/g, "*");
      } else walk(child);
    }
  };
  return (tree: Root) => walk(tree);
}

const REMARK = [remarkGfm, remarkMath];
const REHYPE = [rehypeMathStar, rehypeKatex];
const REHYPE_CITES = [rehypeMathStar, rehypeKatex, rehypeCites];
const REHYPE_HL = [rehypeMathStar, rehypeKatex, rehypeHighlights];
const REHYPE_HL_CITES = [rehypeMathStar, rehypeKatex, rehypeHighlights, rehypeCites];

/**
 * 번역·분석·답변 마크다운을 수식(KaTeX)·표까지 렌더링한다. cites 를 켜면 인용 번호를 참고문헌 카드와 잇는다.
 * highlights 를 주면 고른 문장을 문제·방법·결과 색으로 옅게 칠한다 (F7).
 */
export default function Markdown({ text, cites = false, highlights }: { text: string; cites?: boolean; highlights?: HlMap }) {
  const hl = Boolean(highlights?.size);
  const src = useMemo(() => {
    const md = normalizeDisplayMath(text);
    return hl && highlights ? markMarkdown(md, highlights) : md;
  }, [hl, highlights, text]);
  const rehype = hl ? (cites ? REHYPE_HL_CITES : REHYPE_HL) : cites ? REHYPE_CITES : REHYPE;
  return (
    <div className="md">
      <ReactMarkdown remarkPlugins={REMARK} rehypePlugins={rehype}>
        {src}
      </ReactMarkdown>
    </div>
  );
}
