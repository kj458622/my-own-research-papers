"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  HL_COLORS,
  HL_COLOR_LABEL,
  LIMITS,
  newId,
  type HlColor,
  type HlSide,
  type UserHighlight
} from "@/lib/userMarks";
import { buildModel, findAnchor, indexToRanges, makeAnchor, pointToIndex, sideContainers, sideOf } from "@/lib/textAnchor";

/**
 * 내 형광펜 (2026-12-08).
 * 본문에서 고른 글자를 노랑·초록·분홍으로 칠하고 papers/<slug>/highlights.json 에 저장한다.
 * 화면의 글자는 바꾸지 않고 CSS Custom Highlight API 로 덧칠만 한다. 그래서 번역이 새로 그려져도 글이 깨지지 않는다.
 */

const SIDES: HlSide[] = ["orig", "ko"];
const SIDE_LABEL: Record<HlSide, string> = { orig: "원문", ko: "번역" };

function supportsHighlights(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof CSS !== "undefined" &&
    typeof (CSS as unknown as { highlights?: unknown }).highlights !== "undefined" &&
    typeof Highlight !== "undefined"
  );
}

/** 고른 범위가 어느 쪽(원문/번역)인지. 두 쪽에 걸치면 null */
export function sideOfRange(range: Range): HlSide | null {
  const a = sideOf(range.startContainer);
  if (a !== "orig" && a !== "ko") return null;
  const b = sideOf(range.endContainer);
  if (b === a) return a;
  // 세 번 눌러 문단을 고르면 끝점이 다음 문단의 맨 앞(0)에 걸린다. 이때는 시작한 쪽으로 본다.
  if (range.endOffset === 0) return a;
  return null;
}

function rangeIndices(side: HlSide, range: Range) {
  const model = buildModel(sideContainers(side));
  const a = pointToIndex(model, range.startContainer, range.startOffset);
  const b = pointToIndex(model, range.endContainer, range.endOffset);
  return { model, s: Math.min(a, b), e: Math.max(a, b) };
}

type Reply = { ok?: boolean; error?: string; item?: UserHighlight; items?: UserHighlight[] } | null;

export function useUserHighlights({
  slug,
  sectionId,
  enabled,
  onJumpMiss
}: {
  slug: string;
  sectionId: string;
  enabled: boolean;
  onJumpMiss?: () => void;
}) {
  const [items, setItems] = useState<UserHighlight[]>([]);
  const [canPaint, setCanPaint] = useState(false);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const sectionRef = useRef(sectionId);
  sectionRef.current = sectionId;
  const missRef = useRef(onJumpMiss);
  missRef.current = onJumpMiss;
  const jumpRef = useRef<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const flashRef = useRef<number | null>(null);

  useEffect(() => setCanPaint(supportsHighlights()), []);

  const reload = useCallback(async () => {
    if (!enabled || !slug) return;
    try {
      const d = (await fetch(`/api/papers/${slug}/highlights`).then((r) => r.json())) as Reply;
      if (d?.ok && Array.isArray(d.items)) setItems(d.items);
    } catch {
      /* 앱이 꺼져 있으면 빈 목록으로 둔다 */
    }
  }, [enabled, slug]);

  useEffect(() => {
    setItems([]);
    jumpRef.current = null;
    void reload();
  }, [reload]);

  const paintNow = useCallback(() => {
    timerRef.current = null;
    const paint = supportsHighlights();
    const byColor: Record<HlColor, Range[]> = { yellow: [], green: [], pink: [] };
    const sec = sectionRef.current;
    const list = itemsRef.current.filter((h) => h.section === sec);
    const jump = jumpRef.current;
    let jumpRanges: Range[] | null = null;
    for (const side of SIDES) {
      const mine = list.filter((h) => h.side === side);
      if (!mine.length) continue;
      const model = buildModel(sideContainers(side));
      if (!model.text.trim()) continue;
      for (const h of mine) {
        const at = findAnchor(model, h);
        if (!at) continue;
        const ranges = indexToRanges(model, at[0], at[1]);
        byColor[h.color].push(...ranges);
        if (jump && h.id === jump && ranges.length) jumpRanges = ranges;
      }
    }
    if (paint) {
      for (const c of HL_COLORS) {
        if (byColor[c].length) CSS.highlights.set(`user-hl-${c}`, new Highlight(...byColor[c]));
        else CSS.highlights.delete(`user-hl-${c}`);
      }
    }
    if (jumpRanges) {
      jumpRef.current = null;
      const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      jumpRanges[0].startContainer.parentElement?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
      if (paint) {
        const flash = new Highlight(...jumpRanges);
        flash.priority = 1;
        CSS.highlights.set("user-hl-flash", flash);
        if (flashRef.current) window.clearTimeout(flashRef.current);
        flashRef.current = window.setTimeout(() => CSS.highlights.delete("user-hl-flash"), 1800);
      }
    }
  }, []);

  const schedule = useCallback(() => {
    if (timerRef.current !== null) return;
    timerRef.current = window.setTimeout(() => window.requestAnimationFrame(paintNow), 60);
  }, [paintNow]);

  useEffect(() => {
    schedule();
  }, [items, sectionId, schedule]);

  // 본문이 새로 그려지면(보기 전환, 번역 갱신, 섹션 이동) 다시 칠한다. 칠하기는 화면 글자를 바꾸지 않으므로 되풀이되지 않는다.
  useEffect(() => {
    if (!enabled) return;
    const touches = (n: Node) => {
      const el = n.nodeType === Node.ELEMENT_NODE ? (n as Element) : n.parentElement;
      if (!el) return false;
      return !!el.closest(".reading-text") || el.matches(".reading-text, [data-hl-side]") || !!el.querySelector?.(".reading-text, [data-hl-side]");
    };
    const obs = new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.target.nodeType !== Node.ELEMENT_NODE && m.type !== "characterData") continue;
        const tgt = m.target.nodeType === Node.ELEMENT_NODE ? (m.target as Element) : m.target.parentElement;
        if (tgt?.closest(".reading-text")) return schedule();
        for (const n of Array.from(m.addedNodes)) if (touches(n)) return schedule();
        for (const n of Array.from(m.removedNodes)) if (n.nodeType === Node.ELEMENT_NODE && touches(n)) return schedule();
      }
    });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => obs.disconnect();
  }, [enabled, schedule]);

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      if (flashRef.current) window.clearTimeout(flashRef.current);
      timerRef.current = null;
      flashRef.current = null;
      if (supportsHighlights()) {
        for (const c of HL_COLORS) CSS.highlights.delete(`user-hl-${c}`);
        CSS.highlights.delete("user-hl-flash");
      }
    },
    []
  );

  const post = useCallback(
    async (body: unknown): Promise<Reply> => {
      try {
        const r = await fetch(`/api/papers/${slug}/highlights`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body)
        });
        return (await r.json()) as Reply;
      } catch {
        return null;
      }
    },
    [slug]
  );

  /** 고른 범위가 어느 쪽인지, 이미 칠한 형광펜과 겹치는지 */
  const inspect = useCallback((range: Range): { side: HlSide | null; overlap: string[] } => {
    const side = sideOfRange(range);
    if (!side) return { side: null, overlap: [] };
    const mine = itemsRef.current.filter((h) => h.section === sectionRef.current && h.side === side);
    if (!mine.length) return { side, overlap: [] };
    const { model, s, e } = rangeIndices(side, range);
    const overlap = mine
      .filter((h) => {
        const at = findAnchor(model, h);
        return !!at && at[0] < e && s < at[1];
      })
      .map((h) => h.id);
    return { side, overlap };
  }, []);

  /** 칠하기. 실패하면 알릴 말을, 성공하면 빈 글자를 돌려준다. */
  const add = useCallback(
    async (color: HlColor, range: Range): Promise<string> => {
      const side = sideOfRange(range);
      const section = sectionRef.current;
      if (!side || !section) return "원문이나 번역 한쪽 안에서만 골라 주세요.";
      const { model, s, e } = rangeIndices(side, range);
      const a = makeAnchor(model, s, e);
      if (!a) return "칠할 글자를 찾지 못했습니다.";
      if (a.text.length > LIMITS.hlText) return `형광펜은 한 번에 ${LIMITS.hlText}자까지 칠할 수 있습니다.`;
      const temp: UserHighlight = {
        id: newId("tmp"),
        section,
        side,
        color,
        text: a.text,
        prefix: a.prefix,
        suffix: a.suffix,
        created: new Date().toISOString()
      };
      setItems((prev) => [...prev, temp]);
      const d = await post({ op: "add", item: { section, side, color, text: a.text, prefix: a.prefix, suffix: a.suffix } });
      if (!d?.ok || !d.item) {
        setItems((prev) => prev.filter((h) => h.id !== temp.id));
        return d?.error || "형광펜을 저장하지 못했습니다. 앱이 켜져 있는지 확인해 주세요.";
      }
      const saved = d.item;
      setItems((prev) => prev.map((h) => (h.id === temp.id ? saved : h)));
      return "";
    },
    [post]
  );

  const remove = useCallback(
    async (ids: string[]): Promise<string> => {
      setItems((prev) => prev.filter((h) => !ids.includes(h.id)));
      const real = ids.filter((id) => !id.startsWith("tmp"));
      if (!real.length) return "";
      const d = await post({ op: "remove", ids: real });
      if (!d?.ok) {
        void reload();
        return d?.error || "형광펜을 지우지 못했습니다.";
      }
      return "";
    },
    [post, reload]
  );

  const recolor = useCallback(
    async (id: string, color: HlColor): Promise<string> => {
      setItems((prev) => prev.map((h) => (h.id === id ? { ...h, color } : h)));
      if (id.startsWith("tmp")) return "";
      const d = await post({ op: "color", id, color });
      if (!d?.ok) {
        void reload();
        return d?.error || "색을 바꾸지 못했습니다.";
      }
      return "";
    },
    [post, reload]
  );

  /** 그 형광펜 자리로 본문을 굴리고 잠깐 물결 밑줄로 알린다. 섹션을 바꾼 직후라도 본문이 그려지면 찾아간다. */
  const jump = useCallback(
    (id: string) => {
      jumpRef.current = id;
      schedule();
      window.setTimeout(() => {
        if (jumpRef.current === id) {
          jumpRef.current = null;
          missRef.current?.();
        }
      }, 4000);
    },
    [schedule]
  );

  return { items, canPaint, inspect, add, remove, recolor, jump, reload };
}

/** 내 카드 탭의 "내 형광펜" 목록 */
export function MyHighlights({
  items,
  sections,
  onJump,
  onRemove,
  onRecolor
}: {
  items: UserHighlight[];
  sections: { id: string; label: string }[];
  onJump: (h: UserHighlight) => void;
  onRemove: (id: string) => void;
  onRecolor: (id: string, color: HlColor) => void;
}) {
  const [only, setOnly] = useState<HlColor | "all">("all");
  const groups = useMemo(() => {
    const shown = only === "all" ? items : items.filter((h) => h.color === only);
    const order = new Map(sections.map((s, i) => [s.id, i]));
    const bySec = new Map<string, UserHighlight[]>();
    for (const h of shown) {
      const list = bySec.get(h.section) || [];
      list.push(h);
      bySec.set(h.section, list);
    }
    return Array.from(bySec.entries())
      .sort((a, b) => (order.get(a[0]) ?? 1e9) - (order.get(b[0]) ?? 1e9))
      .map(([id, list]) => ({
        id,
        label: sections.find((s) => s.id === id)?.label || `섹션 ${id}`,
        list: list.sort((a, b) => HL_COLORS.indexOf(a.color) - HL_COLORS.indexOf(b.color) || a.created.localeCompare(b.created))
      }));
  }, [items, sections, only]);

  return (
    <section className="panel my-hl">
      <div className="section-head">
        <div>
          <h3>내 형광펜</h3>
          <p className="hint">본문에서 글자를 고르면 뜨는 말풍선의 색 단추로 칠합니다. 글을 누르면 그 자리로 갑니다.</p>
        </div>
        {items.length > 0 && (
          <div className="view-toggle" role="group" aria-label="색으로 거르기">
            <button className={only === "all" ? "active" : ""} onClick={() => setOnly("all")}>
              모두 {items.length}
            </button>
            {HL_COLORS.map((c) => {
              const n = items.filter((h) => h.color === c).length;
              return (
                <button key={c} className={only === c ? "active" : ""} onClick={() => setOnly(c)} disabled={!n}>
                  <span className={`hl-dot hl-${c}`} aria-hidden="true" />
                  {HL_COLOR_LABEL[c]} {n}
                </button>
              );
            })}
          </div>
        )}
      </div>
      {items.length === 0 ? (
        <p className="muted">아직 칠한 곳이 없습니다. 장 읽기에서 문장을 끌어 고른 뒤 색을 눌러 보세요.</p>
      ) : (
        groups.map((g) => (
          <div key={g.id} className="my-hl-group">
            <h4 className="section-label">{g.label}</h4>
            <ul className="my-hl-list">
              {g.list.map((h) => (
                <li key={h.id} className={`my-hl-item hl-${h.color}`}>
                  <button className="my-hl-text" onClick={() => onJump(h)} title="이 자리로 가기">
                    <span className="badge">{SIDE_LABEL[h.side]}</span>
                    <span>{h.text.length > 220 ? `${h.text.slice(0, 220)}…` : h.text}</span>
                  </button>
                  <span className="my-hl-actions">
                    {HL_COLORS.map((c) => (
                      <button
                        key={c}
                        className={`hl-swatch hl-${c}${c === h.color ? " on" : ""}`}
                        aria-label={`${HL_COLOR_LABEL[c]}으로 바꾸기`}
                        aria-pressed={c === h.color}
                        title={HL_COLOR_LABEL[c]}
                        onClick={() => c !== h.color && onRecolor(h.id, c)}
                      />
                    ))}
                    <button className="small ghost" onClick={() => onRemove(h.id)}>
                      지우기
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}
