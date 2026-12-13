/**
 * 내가 직접 남기는 표시(형광펜·그림 메모)의 모양과 검사 규칙.
 * 화면과 서버가 함께 쓰므로 여기에는 fs 같은 서버 전용 모듈을 넣지 않는다.
 * 저장 파일: papers/<slug>/highlights.json, papers/<slug>/sketches.json (원래 논문 파일은 건드리지 않는다)
 */

export const HL_COLORS = ["yellow", "green", "pink"] as const;
export type HlColor = (typeof HL_COLORS)[number];
export type HlSide = "orig" | "ko";

export const HL_COLOR_LABEL: Record<HlColor, string> = { yellow: "노랑", green: "초록", pink: "분홍" };

/** 형광펜 한 줄. text 앞뒤의 글자(prefix/suffix)로 화면이 다시 그려져도 같은 자리를 찾는다. */
export type UserHighlight = {
  id: string;
  section: string;
  side: HlSide;
  color: HlColor;
  text: string;
  prefix: string;
  suffix: string;
  created: string;
};

export const SKETCH_COLORS = {
  ink: "#1d2440",
  blue: "#2b4fa8",
  green: "#2f7650",
  amber: "#965705",
  red: "#b42318",
  purple: "#6b3fa0"
} as const;
export type SketchColor = keyof typeof SKETCH_COLORS;
export const SKETCH_COLOR_LABEL: Record<SketchColor, string> = {
  ink: "먹색",
  blue: "파랑",
  green: "초록",
  amber: "황토",
  red: "빨강",
  purple: "보라"
};

export type BoxShape = { id: string; t: "box"; x: number; y: number; w: number; h: number; color: SketchColor; text: string };
export type ArrowShape = {
  id: string;
  t: "arrow";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  from?: string;
  to?: string;
  color: SketchColor;
};
export type PenShape = { id: string; t: "pen"; pts: number[]; color: SketchColor };
export type TextShape = { id: string; t: "text"; x: number; y: number; color: SketchColor; text: string; size?: number };
export type Shape = BoxShape | ArrowShape | PenShape | TextShape;
export type Sketch = { id: string; title: string; updated: string; shapes: Shape[] };

export const LIMITS = {
  hlText: 2000,
  hlAround: 64,
  hlItems: 2000,
  shapeText: 500,
  title: 80,
  shapes: 500,
  penPts: 4000,
  sketches: 50,
  fileBytes: 1_500_000
};

const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
const SECTION_RE = /^[A-Za-z0-9_.-]{1,40}$/;

export function newId(prefix = ""): string {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function cleanId(v: unknown): string | null {
  return typeof v === "string" && ID_RE.test(v) ? v : null;
}

export function cleanSection(v: unknown): string | null {
  return typeof v === "string" && SECTION_RE.test(v) ? v : null;
}

function str(v: unknown, max: number): string {
  return typeof v === "string" ? v.slice(0, max) : "";
}

function num(v: unknown): number | null {
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  return Math.round(Math.min(10000, Math.max(-5000, v)) * 10) / 10;
}

function color(v: unknown): SketchColor {
  return typeof v === "string" && v in SKETCH_COLORS ? (v as SketchColor) : "ink";
}

export function isHlColor(v: unknown): v is HlColor {
  return typeof v === "string" && (HL_COLORS as readonly string[]).includes(v);
}

export function cleanHighlight(raw: unknown): UserHighlight | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = cleanId(r.id);
  const section = cleanSection(r.section);
  const side = r.side === "orig" || r.side === "ko" ? r.side : null;
  const text = str(r.text, LIMITS.hlText).trim();
  if (!id || !section || !side || !text) return null;
  return {
    id,
    section,
    side,
    color: isHlColor(r.color) ? r.color : "yellow",
    text,
    prefix: str(r.prefix, LIMITS.hlAround),
    suffix: str(r.suffix, LIMITS.hlAround),
    created: str(r.created, 40)
  };
}

export function cleanShape(raw: unknown): Shape | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = cleanId(r.id);
  if (!id) return null;
  const c = color(r.color);
  if (r.t === "box") {
    const x = num(r.x), y = num(r.y), w = num(r.w), h = num(r.h);
    if (x === null || y === null || w === null || h === null) return null;
    return { id, t: "box", x, y, w: Math.max(20, w), h: Math.max(16, h), color: c, text: str(r.text, LIMITS.shapeText) };
  }
  if (r.t === "arrow") {
    const x1 = num(r.x1), y1 = num(r.y1), x2 = num(r.x2), y2 = num(r.y2);
    if (x1 === null || y1 === null || x2 === null || y2 === null) return null;
    const a: ArrowShape = { id, t: "arrow", x1, y1, x2, y2, color: c };
    const from = cleanId(r.from), to = cleanId(r.to);
    if (from) a.from = from;
    if (to) a.to = to;
    return a;
  }
  if (r.t === "pen") {
    if (!Array.isArray(r.pts)) return null;
    const pts: number[] = [];
    for (const p of r.pts.slice(0, LIMITS.penPts)) {
      const n = num(p);
      if (n === null) return null;
      pts.push(n);
    }
    if (pts.length < 4 || pts.length % 2) return null;
    return { id, t: "pen", pts, color: c };
  }
  if (r.t === "text") {
    const x = num(r.x), y = num(r.y);
    const text = str(r.text, LIMITS.shapeText);
    if (x === null || y === null || !text.trim()) return null;
    const t: TextShape = { id, t: "text", x, y, color: c, text };
    const size = num(r.size);
    if (size !== null) t.size = Math.min(48, Math.max(10, size));
    return t;
  }
  return null;
}

export function cleanSketch(raw: unknown): Sketch | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = cleanId(r.id);
  if (!id) return null;
  const shapes = (Array.isArray(r.shapes) ? r.shapes : [])
    .slice(0, LIMITS.shapes)
    .map(cleanShape)
    .filter((s): s is Shape => !!s);
  return { id, title: str(r.title, LIMITS.title).trim() || "그림 메모", updated: str(r.updated, 40), shapes };
}
