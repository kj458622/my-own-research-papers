"use client";

/**
 * 그림 메모: 상자·화살표·펜·글자로 논문 내용을 그림으로 정리한다.
 * 새 라이브러리 없이 SVG 로만 그리고, 글자는 모두 React 글자 노드로 넣는다(HTML 로 끼워 넣지 않는다).
 * 저장: papers/<slug>/sketches.json (서버 /api/papers/<slug>/sketches)
 */

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent
} from "react";
import {
  LIMITS,
  SKETCH_COLORS,
  SKETCH_COLOR_LABEL,
  newId,
  type ArrowShape,
  type BoxShape,
  type Shape,
  type Sketch,
  type SketchColor,
  type TextShape,
  type UserHighlight
} from "@/lib/userMarks";

type Tool = "select" | "box" | "arrow" | "pen" | "text";
type Pt = { x: number; y: number };
type SayKind = "ready" | "warn" | "busy";

const TOOLS: { id: Tool; label: string; hint: string }[] = [
  { id: "select", label: "고르기", hint: "도형을 눌러 고르고, 끌어서 옮깁니다. 상자·글자를 두 번 누르면 글을 고칩니다. 상자 오른쪽 아래 점을 끌면 크기가 바뀝니다." },
  { id: "box", label: "상자", hint: "빈 곳을 끌거나 눌러 상자를 만듭니다. 만든 뒤 바로 글을 쓸 수 있습니다." },
  { id: "arrow", label: "화살표", hint: "상자에서 다른 상자로 끌면 두 상자가 이어집니다. 상자를 옮겨도 화살표가 따라갑니다." },
  { id: "pen", label: "펜", hint: "자유롭게 그립니다." },
  { id: "text", label: "글자", hint: "빈 곳을 누르면 그 자리에 글을 씁니다." }
];

const W = 1200;
const H = 800;
const BOX_FONT = 22;
const BOX_LINE = 30;
const TEXT_SIZE = 24;
const LINE_K = 1.35;
const HISTORY_MAX = 100;
const SAVE_DELAY = 800;

const EMPTY: Shape[] = [];

const round1 = (n: number) => Math.round(n * 10) / 10;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/* ── 글자 폭 재기와 줄 나누기 ── */

let measureCtx: CanvasRenderingContext2D | null | undefined;
function textWidth(s: string, size: number, fam: string): number {
  if (measureCtx === undefined) {
    measureCtx = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
  }
  if (!measureCtx) {
    let w = 0;
    for (const ch of s) w += ch.charCodeAt(0) > 0x2e80 ? size : size * 0.56;
    return w;
  }
  measureCtx.font = `${size}px ${fam}`;
  return measureCtx.measureText(s).width;
}

const wrapCache = new Map<string, string[]>();
function wrapLines(text: string, maxW: number, size: number, fam: string): string[] {
  const key = `${size}|${Math.round(maxW)}|${fam}|${text}`;
  const hit = wrapCache.get(key);
  if (hit) return hit;
  const out: string[] = [];
  for (const para of text.split("\n")) {
    const tokens = para.match(/\S+\s*/g);
    if (!tokens) {
      out.push("");
      continue;
    }
    let line = "";
    for (const tok of tokens) {
      const trial = line + tok;
      if (textWidth(trial.trimEnd(), size, fam) <= maxW) {
        line = trial;
        continue;
      }
      if (line.trim()) out.push(line.trimEnd());
      line = "";
      // 한 낱말이 한 줄보다 길면 글자 단위로 끊는다
      let piece = "";
      for (const ch of tok) {
        if (piece && textWidth((piece + ch).trimEnd(), size, fam) > maxW) {
          out.push(piece.trimEnd());
          piece = ch.trim() ? ch : "";
        } else piece += ch;
      }
      line = piece;
    }
    out.push(line.trimEnd());
  }
  if (wrapCache.size > 3000) wrapCache.clear();
  wrapCache.set(key, out);
  return out;
}

function fitLines(lines: string[], maxLines: number, maxW: number, size: number, fam: string): string[] {
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, Math.max(1, maxLines));
  let last = kept[kept.length - 1];
  while (last && textWidth(last + "…", size, fam) > maxW) last = last.slice(0, -1);
  kept[kept.length - 1] = last + "…";
  return kept;
}

/* ── 도형 계산 ── */

type Rect = { x: number; y: number; w: number; h: number };

function boxMap(shapes: Shape[]): Map<string, BoxShape> {
  const m = new Map<string, BoxShape>();
  for (const s of shapes) if (s.t === "box") m.set(s.id, s);
  return m;
}

function centerOf(b: BoxShape): Pt {
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}

/** 상자 가운데에서 toward 쪽으로 나간 선이 상자 테두리(조금 바깥)와 만나는 점 */
function edgePoint(b: BoxShape, toward: Pt): Pt {
  const c = centerOf(b);
  const dx = toward.x - c.x;
  const dy = toward.y - c.y;
  if (!dx && !dy) return c;
  const gap = 5;
  const s = Math.min((b.w / 2 + gap) / Math.abs(dx || 1e-9), (b.h / 2 + gap) / Math.abs(dy || 1e-9));
  return { x: round1(c.x + dx * s), y: round1(c.y + dy * s) };
}

/** 화살표 두 끝. 상자에 이어진 끝은 상자가 움직이면 따라간다 */
function arrowEnds(a: ArrowShape, boxes: Map<string, BoxShape>): { x1: number; y1: number; x2: number; y2: number } {
  const fb = a.from ? boxes.get(a.from) : undefined;
  const tb = a.to ? boxes.get(a.to) : undefined;
  const c1 = fb ? centerOf(fb) : { x: a.x1, y: a.y1 };
  const c2 = tb ? centerOf(tb) : { x: a.x2, y: a.y2 };
  const p1 = fb ? edgePoint(fb, c2) : c1;
  const p2 = tb ? edgePoint(tb, c1) : c2;
  return { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
}

function textBox(t: TextShape, fam: string): Rect {
  const size = t.size || TEXT_SIZE;
  const lines = t.text.split("\n");
  const w = Math.max(20, ...lines.map((l) => textWidth(l, size, fam)));
  return { x: t.x, y: t.y, w, h: lines.length * size * LINE_K };
}

function shapeRect(s: Shape, boxes: Map<string, BoxShape>, fam: string): Rect {
  if (s.t === "box") return { x: s.x, y: s.y, w: s.w, h: s.h };
  if (s.t === "text") return textBox(s, fam);
  let xs: number[];
  let ys: number[];
  if (s.t === "pen") {
    xs = s.pts.filter((_, i) => i % 2 === 0);
    ys = s.pts.filter((_, i) => i % 2 === 1);
  } else {
    const e = arrowEnds(s, boxes);
    xs = [e.x1, e.x2];
    ys = [e.y1, e.y2];
  }
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

function boxAt(shapes: Shape[], p: Pt, except?: string): BoxShape | null {
  for (let i = shapes.length - 1; i >= 0; i--) {
    const s = shapes[i];
    if (s.t === "box" && s.id !== except && p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h) return s;
  }
  return null;
}

function moveShape(s: Shape, dx: number, dy: number): Shape {
  if (s.t === "box") return { ...s, x: round1(clamp(s.x + dx, 0, W - s.w)), y: round1(clamp(s.y + dy, 0, H - s.h)) };
  if (s.t === "text") return { ...s, x: round1(s.x + dx), y: round1(s.y + dy) };
  if (s.t === "pen") return { ...s, pts: s.pts.map((v, i) => round1(v + (i % 2 ? dy : dx))) };
  if (s.from || s.to) return s; // 상자에 이어진 화살표는 상자를 따라간다
  return { ...s, x1: round1(s.x1 + dx), y1: round1(s.y1 + dy), x2: round1(s.x2 + dx), y2: round1(s.y2 + dy) };
}

function arrowHead(x1: number, y1: number, x2: number, y2: number): { line: Pt; head: string } {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const L = 13;
  const Wd = 6.5;
  const bx = x2 - L * Math.cos(ang);
  const by = y2 - L * Math.sin(ang);
  const nx = -Math.sin(ang) * Wd;
  const ny = Math.cos(ang) * Wd;
  return {
    line: { x: x2 - L * 0.6 * Math.cos(ang), y: y2 - L * 0.6 * Math.sin(ang) },
    head: `${round1(x2)},${round1(y2)} ${round1(bx + nx)},${round1(by + ny)} ${round1(bx - nx)},${round1(by - ny)}`
  };
}

function fileName(title: string) {
  const base = title.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_").trim().slice(0, 60) || "그림메모";
  return `${base}.png`;
}

/* ── 화면 ── */

type Editing = { id: string; kind: "box" | "text"; isNew: boolean; value: string; x: number; y: number; w: number; h: number; size: number };
type Drag =
  | { kind: "move"; id: string; start: Pt; before: Shape[]; orig: Shape; moved: boolean }
  | { kind: "resize"; id: string; start: Pt; before: Shape[]; orig: BoxShape; moved: boolean }
  | { kind: "box"; start: Pt; cur: Pt }
  | { kind: "arrow"; start: Pt; cur: Pt; from: string | null }
  | { kind: "pen"; pts: number[] };
type SaveState = { state: "idle" | "dirty" | "saving" | "saved" | "error"; msg?: string };

export default function SketchPad({
  slug,
  highlights,
  sections,
  say
}: {
  slug: string;
  highlights: UserHighlight[];
  sections: { id: string; label: string }[];
  say?: (text: string, kind?: SayKind) => void;
}) {
  const api = `/api/papers/${encodeURIComponent(slug)}/sketches`;
  const [load, setLoad] = useState<{ state: "loading" | "ready" | "error"; msg?: string }>({ state: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const [list, setList] = useState<Sketch[]>([]);
  const [curId, setCurId] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>("select");
  const [color, setColor] = useState<SketchColor>("ink");
  const [sel, setSel] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [editing, setEditingState] = useState<Editing | null>(null);
  const [save, setSave] = useState<SaveState>({ state: "idle" });
  const [histLen, setHistLen] = useState(0);
  const [fam, setFam] = useState("sans-serif");
  const [hlFilter, setHlFilter] = useState("");

  const svgRef = useRef<SVGSVGElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const cur = list.find((s) => s.id === curId) || null;
  const shapes = cur?.shapes || EMPTY;
  const curRef = useRef<Sketch | null>(cur);
  curRef.current = cur;
  const shapesRef = useRef<Shape[]>(shapes);
  shapesRef.current = shapes;
  const dragRef = useRef<Drag | null>(null);
  const editingRef = useRef<Editing | null>(null);
  const historyRef = useRef<Shape[][]>([]);
  const pendingRef = useRef<Sketch | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const chainRef = useRef<Promise<void>>(Promise.resolve());
  const sayRef = useRef(say);
  sayRef.current = say;

  const tell = (text: string, kind: SayKind = "ready") => sayRef.current?.(text, kind);
  const setEditing = (e: Editing | null) => {
    editingRef.current = e;
    setEditingState(e);
  };
  const setDragBoth = (d: Drag | null) => {
    dragRef.current = d;
    setDrag(d);
  };

  /* 불러오기 */
  useEffect(() => {
    let alive = true;
    setLoad({ state: "loading" });
    fetch(api)
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) throw new Error(j.error || "그림 메모를 불러오지 못했습니다.");
        if (!alive) return;
        const items = (Array.isArray(j.items) ? j.items : []) as Sketch[];
        setList(items);
        const latest = [...items].sort((a, b) => (b.updated || "").localeCompare(a.updated || ""))[0];
        setCurId(latest?.id || null);
        setLoad({ state: "ready" });
      })
      .catch((e: unknown) => {
        if (alive) setLoad({ state: "error", msg: e instanceof Error ? e.message : "그림 메모를 불러오지 못했습니다." });
      });
    return () => {
      alive = false;
    };
  }, [api, reloadKey]);

  /* 글꼴: 폭을 재고 PNG 로 내보낼 때 화면과 같은 글꼴을 쓴다 */
  useEffect(() => {
    if (!svgRef.current) return;
    const f = getComputedStyle(svgRef.current).fontFamily;
    if (f) setFam(f);
  }, [load.state]);

  /* 저장: 고친 뒤 잠깐 기다렸다가 보낸다. 요청은 차례대로 하나씩 */
  const send = (doc: Sketch, keepalive = false) => {
    const run = async () => {
      setSave({ state: "saving" });
      try {
        const body = JSON.stringify({ sketch: doc });
        const r = await fetch(api, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body,
          keepalive: keepalive && body.length < 60000
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) throw new Error(j.error || `그림 메모를 저장하지 못했습니다 (${r.status}).`);
        const updated = typeof j.sketch?.updated === "string" ? j.sketch.updated : "";
        setList((l) => l.map((s) => (s.id === doc.id ? { ...s, updated } : s)));
        setSave(pendingRef.current ? { state: "dirty" } : { state: "saved" });
      } catch (e) {
        setSave({ state: "error", msg: e instanceof Error ? e.message : "그림 메모를 저장하지 못했습니다." });
      }
    };
    chainRef.current = chainRef.current.then(run, run);
    return chainRef.current;
  };
  const flushNow = (keepalive = false) => {
    window.clearTimeout(timerRef.current);
    const doc = pendingRef.current;
    pendingRef.current = null;
    if (doc) void send(doc, keepalive);
  };
  const scheduleSave = (doc: Sketch, delay = SAVE_DELAY) => {
    if (pendingRef.current && pendingRef.current.id !== doc.id) flushNow();
    pendingRef.current = doc;
    setSave({ state: "dirty" });
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => flushNow(), delay);
  };
  const flushRef = useRef(flushNow);
  flushRef.current = flushNow;
  useEffect(() => {
    const onHide = () => flushRef.current(true);
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      flushRef.current(false); // 다른 탭으로 옮겨 가도 고친 것을 남긴다
    };
  }, []);

  /* 도형 바꾸기 */
  const putShapes = (next: Shape[], before: Shape[] | null) => {
    const c = curRef.current;
    if (!c) return;
    const doc: Sketch = { ...c, shapes: next };
    curRef.current = doc;
    shapesRef.current = next;
    setList((l) => l.map((s) => (s.id === doc.id ? doc : s)));
    if (before) {
      historyRef.current.push(before);
      if (historyRef.current.length > HISTORY_MAX) historyRef.current.shift();
      setHistLen(historyRef.current.length);
    }
    scheduleSave(doc);
  };
  const commit = (next: Shape[]) => putShapes(next, shapesRef.current);
  const liveShapes = (next: Shape[]) => {
    const c = curRef.current;
    if (!c) return;
    const doc: Sketch = { ...c, shapes: next };
    curRef.current = doc;
    shapesRef.current = next;
    setList((l) => l.map((s) => (s.id === doc.id ? doc : s)));
  };
  const roomFor = (n = 1) => {
    if (shapesRef.current.length + n > LIMITS.shapes) {
      tell(`도형은 그림 메모 하나에 ${LIMITS.shapes}개까지 넣을 수 있습니다.`, "warn");
      return false;
    }
    return true;
  };

  const undo = () => {
    const prev = historyRef.current.pop();
    setHistLen(historyRef.current.length);
    if (!prev) return tell("되돌릴 것이 없습니다.");
    setSel(null);
    putShapes(prev, null);
  };

  const removeSelected = () => {
    if (!sel) return;
    const all = shapesRef.current;
    const target = all.find((s) => s.id === sel);
    if (!target) return;
    const boxes = boxMap(all);
    let next = all.filter((s) => s.id !== sel);
    if (target.t === "box") {
      // 지운 상자에 이어진 화살표는 지금 자리에 그대로 남긴다
      next = next.map((s) => {
        if (s.t !== "arrow" || (s.from !== sel && s.to !== sel)) return s;
        const e = arrowEnds(s, boxes);
        const a: ArrowShape = { ...s, ...e };
        if (a.from === sel) delete a.from;
        if (a.to === sel) delete a.to;
        return a;
      });
    }
    commit(next);
    setSel(null);
  };

  const recolorSelected = (c: SketchColor) => {
    setColor(c);
    if (!sel) return;
    const all = shapesRef.current;
    const target = all.find((s) => s.id === sel);
    if (!target || target.color === c) return;
    commit(all.map((s) => (s.id === sel ? { ...s, color: c } : s)));
  };

  /* 글 고치기 */
  const openEditor = (s: BoxShape | TextShape) => {
    if (s.t === "box") {
      setEditing({ id: s.id, kind: "box", isNew: false, value: s.text, x: s.x, y: s.y, w: Math.max(s.w, 160), h: Math.max(s.h, 72), size: BOX_FONT });
    } else {
      const r = textBox(s, fam);
      const size = s.size || TEXT_SIZE;
      setEditing({ id: s.id, kind: "text", isNew: false, value: s.text, x: s.x, y: s.y, w: Math.max(260, r.w + 40), h: Math.max(size * 3, r.h + size * 1.5), size });
    }
    setSel(s.id);
  };
  const commitEdit = () => {
    const ed = editingRef.current;
    if (!ed) return;
    setEditing(null);
    const value = ed.value.slice(0, LIMITS.shapeText);
    const all = shapesRef.current;
    if (ed.kind === "text") {
      if (ed.isNew) {
        if (!value.trim()) return;
        if (!roomFor()) return;
        const t: TextShape = { id: ed.id, t: "text", x: ed.x, y: ed.y, color, text: value, size: ed.size };
        commit([...all, t]);
        setSel(t.id);
        return;
      }
      const old = all.find((s) => s.id === ed.id);
      if (!old || old.t !== "text") return;
      if (!value.trim()) {
        commit(all.filter((s) => s.id !== ed.id));
        setSel(null);
      } else if (value !== old.text) commit(all.map((s) => (s.id === ed.id ? { ...old, text: value } : s)));
      return;
    }
    const old = all.find((s) => s.id === ed.id);
    if (!old || old.t !== "box" || value === old.text) return;
    commit(all.map((s) => (s.id === ed.id ? { ...old, text: value } : s)));
  };

  /* 그림판 누르기·끌기 */
  const toSvg = (e: { clientX: number; clientY: number }): Pt => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return { x: 0, y: 0 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    return { x: round1(clamp(p.x, 0, W)), y: round1(clamp(p.y, 0, H)) };
  };

  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!cur || e.button > 0) return;
    e.preventDefault();
    canvasRef.current?.focus({ preventScroll: true });
    if (editingRef.current) {
      commitEdit(); // 글을 고치던 중이면 먼저 마치고, 이번 누름은 거기서 끝낸다
      return;
    }
    const p = toSvg(e);
    const target = e.target as Element;
    const hitId = target.closest("[data-sid]")?.getAttribute("data-sid") || null;
    const hit = hitId ? shapesRef.current.find((s) => s.id === hitId) || null : null;
    const handle = target.closest("[data-handle]")?.getAttribute("data-handle");
    e.currentTarget.setPointerCapture(e.pointerId);

    if (handle === "resize" && sel) {
      const b = shapesRef.current.find((s) => s.id === sel);
      if (b && b.t === "box") return setDragBoth({ kind: "resize", id: b.id, start: p, before: shapesRef.current, orig: b, moved: false });
    }
    if (tool === "pen") {
      if (!roomFor()) return;
      setSel(null);
      return setDragBoth({ kind: "pen", pts: [p.x, p.y] });
    }
    if (tool === "arrow") {
      if (!roomFor()) return;
      setSel(null);
      const from = hit?.t === "box" ? hit.id : boxAt(shapesRef.current, p)?.id || null;
      return setDragBoth({ kind: "arrow", start: p, cur: p, from });
    }
    if (hit) {
      // 고르기·상자·글자 도구에서 도형을 누르면 고르고 옮긴다
      setSel(hit.id);
      return setDragBoth({ kind: "move", id: hit.id, start: p, before: shapesRef.current, orig: hit, moved: false });
    }
    setSel(null);
    if (tool === "box") {
      if (!roomFor()) return;
      return setDragBoth({ kind: "box", start: p, cur: p });
    }
    if (tool === "text") {
      if (!roomFor()) return;
      setEditing({ id: newId("t"), kind: "text", isNew: true, value: "", x: p.x, y: p.y, w: 300, h: TEXT_SIZE * 4, size: TEXT_SIZE });
    }
  };

  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const p = toSvg(e);
    if (d.kind === "move" || d.kind === "resize") {
      const dx = p.x - d.start.x;
      const dy = p.y - d.start.y;
      if (!d.moved && Math.hypot(dx, dy) < 3) return;
      d.moved = true;
      const changed: Shape =
        d.kind === "move"
          ? moveShape(d.orig, dx, dy)
          : { ...d.orig, w: round1(clamp(d.orig.w + dx, 40, W - d.orig.x)), h: round1(clamp(d.orig.h + dy, 28, H - d.orig.y)) };
      liveShapes(d.before.map((s) => (s.id === d.id ? changed : s)));
      return;
    }
    if (d.kind === "pen") {
      const n = d.pts.length;
      if (n >= LIMITS.penPts) return;
      if (Math.hypot(p.x - d.pts[n - 2], p.y - d.pts[n - 1]) < 2.5) return;
      return setDragBoth({ kind: "pen", pts: [...d.pts, p.x, p.y] });
    }
    setDragBoth({ ...d, cur: p });
  };

  const onPointerUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d) return;
    setDragBoth(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    const all = shapesRef.current;
    if (d.kind === "move" || d.kind === "resize") {
      if (!d.moved) return;
      putShapes(all, d.before);
      return;
    }
    if (d.kind === "pen") {
      if (d.pts.length < 4) return;
      const s: Shape = { id: newId("p"), t: "pen", pts: d.pts, color };
      commit([...all, s]);
      return;
    }
    if (d.kind === "box") {
      let x = Math.min(d.start.x, d.cur.x);
      let y = Math.min(d.start.y, d.cur.y);
      let w = Math.abs(d.cur.x - d.start.x);
      let h = Math.abs(d.cur.y - d.start.y);
      if (w < 24 && h < 24) {
        w = 240;
        h = 84;
        x = d.start.x - w / 2;
        y = d.start.y - h / 2;
      }
      w = Math.max(40, w);
      h = Math.max(28, h);
      x = clamp(x, 0, W - w);
      y = clamp(y, 0, H - h);
      const b: BoxShape = { id: newId("b"), t: "box", x: round1(x), y: round1(y), w: round1(w), h: round1(h), color, text: "" };
      commit([...all, b]);
      setSel(b.id);
      setEditing({ id: b.id, kind: "box", isNew: true, value: "", x: b.x, y: b.y, w: Math.max(b.w, 160), h: Math.max(b.h, 72), size: BOX_FONT });
      return;
    }
    // 화살표
    const toBox = boxAt(all, d.cur, d.from || undefined);
    const from = d.from;
    const to = toBox?.id || null;
    if (from && to && from === to) return;
    if (!from && !to && Math.hypot(d.cur.x - d.start.x, d.cur.y - d.start.y) < 12) return;
    if (from && !to && Math.hypot(d.cur.x - d.start.x, d.cur.y - d.start.y) < 12) return;
    const raw: ArrowShape = { id: newId("a"), t: "arrow", x1: d.start.x, y1: d.start.y, x2: d.cur.x, y2: d.cur.y, color };
    if (from) raw.from = from;
    if (to) raw.to = to;
    const ends = arrowEnds(raw, boxMap(all));
    const a: ArrowShape = { ...raw, ...ends };
    commit([...all, a]);
  };

  const onDoubleClick = (e: ReactMouseEvent<SVGSVGElement>) => {
    if (tool === "pen" || tool === "arrow") return;
    const hitId = (e.target as Element).closest("[data-sid]")?.getAttribute("data-sid");
    const s = hitId ? shapesRef.current.find((x) => x.id === hitId) : null;
    if (s && (s.t === "box" || s.t === "text")) openEditor(s);
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLElement>) => {
    const t = e.target as HTMLElement;
    if (t.closest("input, textarea, select, [contenteditable='true']")) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && !e.shiftKey && (e.key === "z" || e.key === "Z")) {
      e.preventDefault();
      undo();
    } else if ((e.key === "Delete" || e.key === "Backspace") && sel) {
      e.preventDefault();
      removeSelected();
    } else if (e.key === "Escape") {
      setSel(null);
    }
  };

  /* 그림 메모 목록 */
  const openSketch = (id: string | null) => {
    flushNow();
    if (editingRef.current) setEditing(null);
    historyRef.current = [];
    setHistLen(0);
    setSel(null);
    setCurId(id);
  };
  const newSketch = () => {
    if (list.length >= LIMITS.sketches) return tell(`그림 메모는 논문마다 ${LIMITS.sketches}개까지 만들 수 있습니다.`, "warn");
    const used = new Set(list.map((s) => s.title));
    let n = list.length + 1;
    while (used.has(`그림 메모 ${n}`)) n++;
    const s: Sketch = { id: newId("s"), title: `그림 메모 ${n}`, updated: "", shapes: [] };
    openSketch(s.id);
    setList((l) => [...l, s]);
    curRef.current = s;
    shapesRef.current = s.shapes;
    scheduleSave(s, 0);
    setTool("box");
  };
  const renameSketch = (title: string) => {
    const c = curRef.current;
    if (!c) return;
    const doc: Sketch = { ...c, title: title.slice(0, LIMITS.title) };
    curRef.current = doc;
    setList((l) => l.map((s) => (s.id === doc.id ? doc : s)));
    scheduleSave(doc);
  };
  const deleteSketch = async () => {
    const c = curRef.current;
    if (!c) return;
    if (!window.confirm(`'${c.title || "그림 메모"}'를 지울까요? 지우면 되돌릴 수 없습니다.`)) return;
    if (pendingRef.current?.id === c.id) {
      window.clearTimeout(timerRef.current);
      pendingRef.current = null;
    }
    await chainRef.current; // 보내던 저장이 끝난 뒤에 지워야 다시 살아나지 않는다
    try {
      const r = await fetch(`${api}?id=${encodeURIComponent(c.id)}`, { method: "DELETE" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || "그림 메모를 지우지 못했습니다.");
      const rest = list.filter((s) => s.id !== c.id);
      setList(rest);
      openSketch(rest[rest.length - 1]?.id || null);
      setSave({ state: "idle" });
      tell("그림 메모를 지웠습니다.");
    } catch (e) {
      tell(e instanceof Error ? e.message : "그림 메모를 지우지 못했습니다.", "warn");
    }
  };

  /* 형광펜을 상자로 */
  const sectionLabel = useMemo(() => new Map(sections.map((s) => [s.id, s.label])), [sections]);
  const addFromHighlight = (h: UserHighlight) => {
    if (!curRef.current) return;
    if (!roomFor()) return;
    const text = h.text.replace(/\s+/g, " ").trim().slice(0, LIMITS.shapeText);
    const w = 320;
    const lines = wrapLines(text, w - 24, BOX_FONT, fam);
    const bh = clamp(lines.length * BOX_LINE + 26, 72, 400);
    // 이미 그린 것과 겹치지 않는 첫 빈자리(위→아래, 왼쪽→오른쪽)에 놓는다. 빈자리가 없으면 계단식으로 비켜 놓는다.
    const boxes = boxMap(shapesRef.current);
    const taken = shapesRef.current.map((s) => shapeRect(s, boxes, fam));
    const GAP = 16;
    const free = (x: number, y: number) =>
      taken.every((r) => x + w + GAP <= r.x || r.x + r.w + GAP <= x || y + bh + GAP <= r.y || r.y + r.h + GAP <= y);
    let spot: Pt | null = null;
    for (let y = 40; !spot && y + bh <= H - 20; y += 40) {
      for (let x = 40; x + w <= W - 20; x += 40) {
        if (free(x, y)) {
          spot = { x, y };
          break;
        }
      }
    }
    const n = shapesRef.current.filter((s) => s.t === "box").length;
    const x = spot ? spot.x : clamp(40 + ((n * 36) % 640), 0, W - w);
    const y = spot ? spot.y : clamp(40 + ((n * 28) % 420), 0, H - bh);
    const b: BoxShape = { id: newId("b"), t: "box", x, y, w, h: round1(bh), color, text };
    commit([...shapesRef.current, b]);
    setSel(b.id);
    setTool("select");
    tell("형광펜 글을 상자로 넣었습니다. 끌어서 자리를 옮기세요.");
  };
  const shownHighlights = useMemo(() => {
    const q = hlFilter.trim().toLowerCase();
    return q ? highlights.filter((h) => h.text.toLowerCase().includes(q)) : highlights;
  }, [highlights, hlFilter]);

  /* PNG 로 내려받기 */
  const exportPng = async () => {
    const svg = svgRef.current;
    const c = curRef.current;
    if (!svg || !c) return;
    if (!c.shapes.length) return tell("그린 것이 없어 내려받을 그림이 없습니다.", "warn");
    try {
      const boxes = boxMap(c.shapes);
      const rects = c.shapes.map((s) => shapeRect(s, boxes, fam));
      const pad = 24;
      const x0 = Math.max(0, Math.min(...rects.map((r) => r.x)) - pad);
      const y0 = Math.max(0, Math.min(...rects.map((r) => r.y)) - pad);
      const x1 = Math.min(W, Math.max(...rects.map((r) => r.x + r.w)) + pad);
      const y1 = Math.min(H, Math.max(...rects.map((r) => r.y + r.h)) + pad);
      const vw = Math.max(160, x1 - x0);
      const vh = Math.max(120, y1 - y0);
      const clone = svg.cloneNode(true) as SVGSVGElement;
      clone.querySelectorAll("[data-ui]").forEach((n) => n.remove());
      clone.removeAttribute("class");
      clone.removeAttribute("style");
      clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      clone.setAttribute("viewBox", `${x0} ${y0} ${vw} ${vh}`);
      clone.setAttribute("width", String(vw));
      clone.setAttribute("height", String(vh));
      clone.setAttribute("font-family", fam);
      const xml = new XMLSerializer().serializeToString(clone);
      const img = new Image();
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = () => rej(new Error("그림을 만들지 못했습니다."));
        img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
      });
      const scale = 2;
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(vw * scale);
      canvas.height = Math.round(vh * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("그림을 만들지 못했습니다.");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
      if (!blob) throw new Error("그림을 만들지 못했습니다.");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName(c.title);
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      tell("PNG 그림으로 내려받았습니다.");
    } catch (e) {
      tell(e instanceof Error ? e.message : "그림을 만들지 못했습니다.", "warn");
    }
  };

  /* ── 그리기 ── */
  const boxes = useMemo(() => boxMap(shapes), [shapes]);
  const selected = sel ? shapes.find((s) => s.id === sel) || null : null;
  const hint = TOOLS.find((t) => t.id === tool)?.hint || "";
  const arrowTarget = drag?.kind === "arrow" ? boxAt(shapes, drag.cur, drag.from || undefined) : null;
  const arrowSource = drag?.kind === "arrow" && drag.from ? boxes.get(drag.from) || null : null;

  const renderShape = (s: Shape) => {
    const stroke = SKETCH_COLORS[s.color];
    if (s.t === "box") {
      const hidden = editing?.id === s.id;
      const maxW = s.w - 20;
      const lines = hidden || !s.text ? [] : fitLines(wrapLines(s.text, maxW, BOX_FONT, fam), Math.max(1, Math.floor((s.h - 10) / BOX_LINE)), maxW, BOX_FONT, fam);
      const top = s.y + s.h / 2 - (lines.length * BOX_LINE) / 2 + BOX_LINE * 0.72;
      return (
        <g key={s.id} data-sid={s.id}>
          <rect x={s.x} y={s.y} width={s.w} height={s.h} rx={8} fill="#ffffff" />
          <rect x={s.x} y={s.y} width={s.w} height={s.h} rx={8} fill={stroke} fillOpacity={0.07} stroke={stroke} strokeWidth={2} />
          {lines.length > 0 && (
            <text x={s.x + s.w / 2} y={top} fontSize={BOX_FONT} fill="#1d2440" textAnchor="middle">
              {lines.map((l, i) => (
                <tspan key={i} x={s.x + s.w / 2} dy={i === 0 ? 0 : BOX_LINE}>
                  {l || " "}
                </tspan>
              ))}
            </text>
          )}
        </g>
      );
    }
    if (s.t === "text") {
      const size = s.size || TEXT_SIZE;
      const r = textBox(s, fam);
      const hidden = editing?.id === s.id;
      return (
        <g key={s.id} data-sid={s.id} opacity={hidden ? 0 : 1}>
          <rect data-ui="1" x={r.x - 4} y={r.y - 2} width={r.w + 8} height={r.h + 4} fill="transparent" />
          <text x={s.x} y={s.y + size} fontSize={size} fill={stroke} fontWeight={600}>
            {s.text.split("\n").map((l, i) => (
              <tspan key={i} x={s.x} dy={i === 0 ? 0 : size * LINE_K}>
                {l || " "}
              </tspan>
            ))}
          </text>
        </g>
      );
    }
    if (s.t === "pen") {
      const pts = s.pts.reduce<string[]>((acc, v, i) => (i % 2 ? (acc[acc.length - 1] += `,${v}`, acc) : (acc.push(String(v)), acc)), []).join(" ");
      return (
        <g key={s.id} data-sid={s.id}>
          <polyline data-ui="1" points={pts} fill="none" stroke="transparent" strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" />
          <polyline points={pts} fill="none" stroke={stroke} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );
    }
    const e = arrowEnds(s, boxes);
    const ah = arrowHead(e.x1, e.y1, e.x2, e.y2);
    return (
      <g key={s.id} data-sid={s.id}>
        <line data-ui="1" x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} stroke="transparent" strokeWidth={14} />
        <line x1={e.x1} y1={e.y1} x2={round1(ah.line.x)} y2={round1(ah.line.y)} stroke={stroke} strokeWidth={2.5} strokeLinecap="round" />
        <polygon points={ah.head} fill={stroke} />
      </g>
    );
  };

  const renderDraft = () => {
    if (!drag) return null;
    const stroke = SKETCH_COLORS[color];
    if (drag.kind === "box") {
      const x = Math.min(drag.start.x, drag.cur.x);
      const y = Math.min(drag.start.y, drag.cur.y);
      return <rect data-ui="1" x={x} y={y} width={Math.abs(drag.cur.x - drag.start.x)} height={Math.abs(drag.cur.y - drag.start.y)} rx={8} fill="none" stroke={stroke} strokeWidth={2} strokeDasharray="6 4" />;
    }
    if (drag.kind === "pen") {
      const pts: string[] = [];
      for (let i = 0; i + 1 < drag.pts.length; i += 2) pts.push(`${drag.pts[i]},${drag.pts[i + 1]}`);
      return <polyline data-ui="1" points={pts.join(" ")} fill="none" stroke={stroke} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />;
    }
    if (drag.kind === "arrow") {
      const raw: ArrowShape = { id: "draft", t: "arrow", x1: drag.start.x, y1: drag.start.y, x2: drag.cur.x, y2: drag.cur.y, color };
      if (drag.from) raw.from = drag.from;
      if (arrowTarget) raw.to = arrowTarget.id;
      const e = arrowEnds(raw, boxes);
      const ah = arrowHead(e.x1, e.y1, e.x2, e.y2);
      return (
        <g data-ui="1" opacity={0.75}>
          {[arrowSource, arrowTarget].filter((b): b is BoxShape => !!b).map((b) => (
            <rect key={b.id} x={b.x - 4} y={b.y - 4} width={b.w + 8} height={b.h + 8} rx={10} fill="none" stroke="#2b4fa8" strokeWidth={2} strokeDasharray="5 4" />
          ))}
          <line x1={e.x1} y1={e.y1} x2={ah.line.x} y2={ah.line.y} stroke={stroke} strokeWidth={2.5} strokeDasharray="7 5" />
          <polygon points={ah.head} fill={stroke} />
        </g>
      );
    }
    return null;
  };

  const renderSelection = () => {
    if (!selected || editing?.id === selected.id) return null;
    const r = shapeRect(selected, boxes, fam);
    return (
      <g data-ui="1" pointerEvents={selected.t === "box" ? undefined : "none"}>
        <rect x={r.x - 6} y={r.y - 6} width={r.w + 12} height={r.h + 12} rx={10} fill="none" stroke="#2b4fa8" strokeWidth={1.5} strokeDasharray="5 4" pointerEvents="none" />
        {selected.t === "box" && (
          <rect data-handle="resize" x={r.x + r.w - 2} y={r.y + r.h - 2} width={12} height={12} rx={2} fill="#ffffff" stroke="#2b4fa8" strokeWidth={1.5} style={{ cursor: "nwse-resize" }} />
        )}
      </g>
    );
  };

  /* ── 화면 틀 ── */
  const saveText =
    save.state === "saving" ? "저장 중…" : save.state === "dirty" ? "저장 기다리는 중" : save.state === "saved" ? "저장됨" : save.state === "error" ? save.msg || "저장하지 못했습니다." : "";

  return (
    <section className="panel sketch" onKeyDown={onKeyDown}>
      <div className="section-head">
        <div>
          <h3>그림 메모</h3>
          <p className="hint">상자와 화살표로 논문의 흐름을 내 손으로 그려 봅니다. 오른쪽 내 형광펜을 누르면 그 문장이 상자로 들어갑니다.</p>
        </div>
      </div>

      {load.state === "loading" && <p className="muted">그림 메모를 불러오는 중입니다.</p>}
      {load.state === "error" && (
        <div className="sketch-empty">
          <p>{load.msg}</p>
          <button type="button" className="small" onClick={() => setReloadKey((k) => k + 1)}>
            다시 불러오기
          </button>
        </div>
      )}

      {load.state === "ready" && (
        <>
          <div className="sketch-top">
            {list.length > 0 && (
              <select className="sketch-pick" aria-label="그림 메모 고르기" value={curId || ""} onChange={(e) => openSketch(e.target.value || null)}>
                {list.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title || "그림 메모"}
                  </option>
                ))}
              </select>
            )}
            {cur && (
              <input
                type="text"
                className="sketch-title"
                aria-label="그림 메모 제목"
                value={cur.title}
                maxLength={LIMITS.title}
                onChange={(e) => renameSketch(e.target.value)}
                onBlur={() => flushNow()}
              />
            )}
            <button type="button" className="small" onClick={newSketch}>
              새 그림 메모
            </button>
            {cur && (
              <>
                <button type="button" className="small" onClick={exportPng}>
                  PNG로 내려받기
                </button>
                <button type="button" className="small ghost danger" onClick={deleteSketch}>
                  이 그림 메모 지우기
                </button>
              </>
            )}
            <small className={`sketch-save${save.state === "error" ? " error" : ""}`} role="status">
              {saveText}
            </small>
          </div>

          {!cur ? (
            <div className="sketch-empty">
              <p>아직 그림 메모가 없습니다. 새 그림 메모를 만들어 상자와 화살표로 논문을 정리해 보세요.</p>
              <button type="button" className="teal" onClick={newSketch}>
                새 그림 메모 만들기
              </button>
            </div>
          ) : (
            <div className="sketch-body">
              <div className="sketch-work">
                <div className="sketch-tools">
                  <div className="view-toggle" role="group" aria-label="그리기 도구">
                    {TOOLS.map((t) => (
                      <button key={t.id} type="button" className={tool === t.id ? "active" : ""} aria-pressed={tool === t.id} onClick={() => setTool(t.id)}>
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <div className="sketch-colors" role="group" aria-label="색">
                    {(Object.keys(SKETCH_COLORS) as SketchColor[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        className={`sketch-color${color === c ? " on" : ""}`}
                        style={{ background: SKETCH_COLORS[c] }}
                        aria-label={`${SKETCH_COLOR_LABEL[c]}${sel ? " (고른 도형 색 바꾸기)" : ""}`}
                        aria-pressed={color === c}
                        title={SKETCH_COLOR_LABEL[c]}
                        onClick={() => recolorSelected(c)}
                      />
                    ))}
                  </div>
                  <button type="button" className="small" onClick={undo} disabled={!histLen} title="Ctrl+Z">
                    되돌리기
                  </button>
                  <button type="button" className="small" onClick={removeSelected} disabled={!sel} title="Delete">
                    고른 것 지우기
                  </button>
                </div>
                <div className="sketch-canvas" ref={canvasRef} tabIndex={0} data-tool={tool} aria-label="그림판. Ctrl+Z 되돌리기, Delete 고른 도형 지우기">
                  <svg
                    ref={svgRef}
                    viewBox={`0 0 ${W} ${H}`}
                    role="img"
                    aria-label={cur.title || "그림 메모"}
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerCancel={onPointerUp}
                    onDoubleClick={onDoubleClick}
                  >
                    <defs data-ui="1">
                      <pattern id="sketch-dots" width="24" height="24" patternUnits="userSpaceOnUse">
                        <circle cx="1.5" cy="1.5" r="1.2" fill="#cfd6ca" />
                      </pattern>
                    </defs>
                    <rect data-ui="1" x={0} y={0} width={W} height={H} fill="url(#sketch-dots)" />
                    {shapes.map(renderShape)}
                    {renderSelection()}
                    {renderDraft()}
                    {editing && (
                      <foreignObject data-ui="1" x={editing.x} y={editing.y} width={Math.min(editing.w, W - editing.x)} height={Math.min(editing.h, H - editing.y)}>
                        <textarea
                          className={`sketch-edit${editing.kind === "box" ? " box" : ""}`}
                          autoFocus
                          aria-label={editing.kind === "box" ? "상자 글" : "글자"}
                          placeholder={editing.kind === "box" ? "상자에 쓸 글" : "글을 쓰세요"}
                          value={editing.value}
                          maxLength={LIMITS.shapeText}
                          style={{ fontSize: editing.size, color: editing.kind === "text" ? SKETCH_COLORS[color] : undefined }}
                          onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                          onBlur={commitEdit}
                          onPointerDown={(e) => e.stopPropagation()}
                          onKeyDown={(e) => {
                            if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) {
                              e.preventDefault();
                              commitEdit();
                              canvasRef.current?.focus({ preventScroll: true });
                            }
                          }}
                        />
                      </foreignObject>
                    )}
                  </svg>
                </div>
                <p className="sketch-hint">
                  {hint} 글을 다 쓰면 빈 곳을 누르거나 Esc 를 누르세요.
                </p>
              </div>

              <aside className="sketch-side" aria-label="내 형광펜">
                <h4 className="section-label">내 형광펜</h4>
                {highlights.length === 0 ? (
                  <p className="muted">아직 칠한 형광펜이 없습니다. 목차 탭 본문에서 글을 고르고 색을 누르면 여기에 모입니다.</p>
                ) : (
                  <>
                    <input type="search" className="sketch-hl-find" placeholder="형광펜 찾기" aria-label="형광펜 찾기" value={hlFilter} onChange={(e) => setHlFilter(e.target.value)} />
                    <p className="muted sketch-side-hint">누르면 그림에 상자로 들어갑니다.</p>
                    <ul className="sketch-hl-list">
                      {shownHighlights.map((h) => (
                        <li key={h.id}>
                          <button type="button" className={`sketch-hl hl-${h.color}`} onClick={() => addFromHighlight(h)}>
                            <span className="sketch-hl-sec">
                              {sectionLabel.get(h.section) || h.section} · {h.side === "ko" ? "번역" : "원문"}
                            </span>
                            <span className="sketch-hl-text">{h.text.length > 160 ? `${h.text.slice(0, 160)}…` : h.text}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                    {shownHighlights.length === 0 && <p className="muted">찾는 글이 든 형광펜이 없습니다.</p>}
                  </>
                )}
              </aside>
            </div>
          )}
        </>
      )}
    </section>
  );
}
