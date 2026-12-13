"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Markdown from "@/components/Markdown";
import ParallelView from "@/components/ParallelView";
import FigText from "@/components/FigText";
import PaperDiagrams from "@/components/PaperDiagrams";
import PaperCard from "@/components/PaperCard";
import Briefing from "@/components/Briefing";
import Meta from "@/components/Meta";
import MoreMenu from "@/components/MoreMenu";
import Popover from "@/components/Popover";
import PdfPages from "@/components/PdfPages";
import CiteCard from "@/components/CiteCard";
import AppBar from "@/components/AppBar";
import SketchPad from "@/components/SketchPad";
import { useUserHighlights, MyHighlights } from "@/components/UserHighlights";
import { clothStyle } from "@/components/cloth";
import { SHOWCASE, pdfHref } from "@/lib/showcase";
import { sourceMatcher, type SourceHit } from "@/lib/sourceMatch";
import { arxivUrl, citeBibtex, citeText } from "@/lib/cite";
import { rememberRecent } from "@/lib/recent";
import { READ_STATUSES, announceCardSaved, onCardSaved, type ReadStatus, type SavedCardStatus } from "@/lib/cardEvents";
import { HL_KINDS, HL_LABEL, countKinds, pickHighlights, type HlMap } from "@/lib/highlight";
import { FigureEntry, LibraryEntry, PaperBundle, QaTurn } from "@/lib/types";
import { HL_COLORS, HL_COLOR_LABEL, type HlColor, type HlSide, type UserHighlight } from "@/lib/userMarks";

type Tab = "overview" | "briefing" | "chapters" | "glossary" | "figures" | "diagram" | "card" | "sketch" | "pdf";
/** 탭을 세 묶음으로 (2026-12-07 D3). 질문은 탭이 아니라 오른쪽 도우미 패널이다 (D2). */
type TabGroup = { label: string; tabs: Tab[] };
const TAB_GROUPS: TabGroup[] = [
  { label: "읽기", tabs: ["chapters", "pdf"] },
  { label: "이해", tabs: ["overview", "briefing", "figures", "diagram"] },
  { label: "내 것", tabs: ["glossary", "card", "sketch"] },
];
const SHOWCASE_HIDDEN: Tab[] = ["figures", "diagram", "card", "sketch"];
/** "pdf": 원본 PDF와 번역을 나란히 (2026-12-07). 처음 여는 사람의 기본 보기다. */
type View = "pdf" | "parallel" | "original" | "ko" | "analysis";
type BundleSection = PaperBundle["sections"][number];

const KIND_LABEL: Record<string, string> = { front: "서두", abstract: "초록", body: "본문", ack: "감사", references: "참고문헌", appendix: "부록" };
const IMPORTANCE_CLASS: Record<string, string> = { 높음: "on", 중간: "kind", 낮음: "" };
/** 튜터가 원문을 찾아볼 때 보이는 말 (질문 답 스트리밍) */
const TOOL_NOTE: Record<string, string> = { Read: "원문 파일을 읽는 중…", Grep: "원문에서 낱말을 찾는 중…", Glob: "논문 폴더를 살피는 중…", 읽기: "원문 파일을 읽는 중…", 찾기: "원문에서 낱말을 찾는 중…" };
// 질문 탭에서 고를 수 있는 '나만의 에이전트 플랫폼' 엔진의 이름 (2026-12-07 ACP)
const ENGINE_LABEL: Record<string, string> = { claude: "Claude", gemini: "Gemini" };

function fmtDate(iso?: string) {
  return iso ? iso.slice(0, 10) : "";
}

function fmtDuration(ms?: number) {
  if (!ms) return "";
  const s = Math.round(ms / 1000);
  return s >= 60 ? `${Math.floor(s / 60)}분 ${s % 60}초` : `${s}초`;
}

function readPref<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

function writePref(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch { /* 저장 못 해도 동작에는 지장 없음 */ }
}

function clearPref(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch { /* 지우지 못해도 동작에는 지장 없음 */ }
}

/** 이 섹션이 걸친 PDF 쪽 번호들. 원문 텍스트의 "[p.N]" 표시에서 모은다. */
/** 본문(번역·원문 칸)이나 PDF 글자 층에서 드래그해 고른 글. 질문 칸 같은 다른 곳에서 고른 것은 무시한다 (2026-12-07) */
function readerSelection(): { text: string; range: Range } | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  const node = range.commonAncestorContainer;
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  if (!el?.closest(".reading-text, .pdf-doc")) return null;
  // PDF 줄 끝에서 하이픈으로 끊긴 단어(de-↵signed)는 이어 붙인다
  const text = sel.toString().replace(/([a-z])-\r?\n\s*([a-z])/g, "$1$2").replace(/\s+/g, " ").trim();
  return text ? { text, range } : null;
}

/** 서버가 한 줄짜리 JSON(NDJSON)으로 흘려 보내는 답을 줄마다 handle에 넘긴다. 질문과 말풍선 설명·번역이 함께 쓴다 */
async function readNdjson<T>(body: ReadableStream<Uint8Array>, handle: (ev: T) => void) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  const line = (s: string) => {
    if (!s.trim()) return;
    let ev: T;
    try { ev = JSON.parse(s); } catch { return; }
    handle(ev);
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let nl = buf.indexOf("\n");
    while (nl >= 0) {
      line(buf.slice(0, nl));
      buf = buf.slice(nl + 1);
      nl = buf.indexOf("\n");
    }
  }
  line(buf + decoder.decode());
}

/** 말풍선에서 고른 글로 바로 하는 일 (F1): 설명·번역은 그 자리에서 답하고, 저장은 내 카드 메모에 붙인다 */
type SelTool = { id: number; text: string; mode: "explain" | "translate" | "saved"; out: string; done: boolean; error?: string };

function mostlyHangul(text: string) {
  return (text.match(/[가-힣]/g)?.length || 0) > (text.match(/[A-Za-z]/g)?.length || 0);
}

function sectionPages(section: { page_start: number; text: string }): number[] {
  const pages = new Set<number>([section.page_start || 1]);
  for (const m of section.text.matchAll(/\[p\.(\d+)\]/g)) pages.add(Number(m[1]));
  return [...pages].sort((a, b) => a - b);
}

/** 고른 보기(pref)로 이 섹션을 열 때 실제로 보이는 보기. 번역·분석·PDF가 없으면 원문 쪽으로 대신한다. */
function effectiveView(pref: View, sec: BundleSection, hasPdf?: boolean): View {
  // 공개 보기판에는 원문·번역이 없으므로 해설이 있으면 해설부터 보여준다.
  if (SHOWCASE) return sec.analysis ? "analysis" : "original";
  if (pref === "pdf" && hasPdf === false) return sec.ko ? "parallel" : "original";
  if ((pref === "parallel" || pref === "ko") && !sec.ko) return "original";
  if (pref === "analysis" && !sec.analysis) return "original";
  return pref;
}

/** 그 보기에서 원문(orig)·번역(ko) 글이 화면에 나오는가. 형광펜 자리로 갈 때 보기를 바꿀지 정한다. */
function viewShows(view: View, side: HlSide, hasKo: boolean): boolean {
  if (side === "ko") return view === "parallel" || view === "ko" || (view === "pdf" && hasKo);
  return view === "parallel" || view === "original" || (view === "pdf" && !hasKo);
}

/** 원문 섹션 텍스트를 문단으로. "[p.N]" 표시는 페이지 배지로 바꾼다. */
function OriginalText({ text, onFigure, cites = false, highlights }: { text: string; onFigure?: (label: string) => void; cites?: boolean; highlights?: HlMap }) {
  const body = text.replace(/^# .*\n+/, "");
  const parts = body.split(/\n\s*\n/).filter((p) => p.trim());
  return (
    <div className="original" data-hl-side="orig">
      {parts.map((part, index) => {
        const page = part.trim().match(/^\[p\.(\d+)\]$/);
        if (page) return <span key={index} className="page-mark">p.{page[1]}</span>;
        return <p key={index}><FigText text={part.replace(/\[p\.(\d+)\]/g, " (p.$1) ")} onFigure={onFigure} cites={cites} highlights={highlights} /></p>;
      })}
    </div>
  );
}

/** 칠한 핵심 문장의 색 안내 (2026-12-07 F7). 문장 속 표현으로 고른 것이라 틀릴 수 있다고 함께 알린다 */
function HlLegend({ map }: { map?: HlMap }) {
  const count = countKinds(map);
  const shown = HL_KINDS.filter((k) => count[k] > 0);
  if (shown.length === 0) return null;
  return (
    <p className="hl-legend">
      {shown.map((k) => (
        <span key={k} className={`hl-key hl-${k}`} aria-label={`${HL_LABEL[k]} 문장 ${count[k]}개`}>{HL_LABEL[k]} {count[k]}</span>
      ))}
      <span className="hl-note">문장 속 표현으로 자동으로 고른 것이라 틀릴 수 있습니다.</span>
    </p>
  );
}

/** 그림·표 카드 하나: 이미지 + 캡션 + 한국어 설명 */
function FigureCard({ slug, fig, active, canAct, busy, onExplain }: { slug: string; fig: FigureEntry; active: boolean; canAct: boolean; busy: boolean; onExplain: (id: string, force: boolean) => void }) {
  const src = `/api/papers/${slug}/figures/image?id=${fig.id}`;
  return (
    <article id={`fig-card-${fig.id}`} className={`figure-card ${active ? "active" : ""}`}>
      <div className="figure-card-head">
        <strong>{fig.label}</strong>
        <span>p.{fig.page}{fig.confidence !== "high" ? " · 자동 잘라내기 불확실" : ""}</span>
        <a href={src} target="_blank" rel="noreferrer" className="button small ghost">크게</a>
      </div>
      <a href={src} target="_blank" rel="noreferrer"><img src={src} alt={fig.caption} loading="lazy" /></a>
      <p className="figure-caption">{fig.caption}</p>
      {fig.explanation ? (
        <div className="figure-explain"><Markdown text={fig.explanation} /></div>
      ) : (
        <div className="figure-explain empty">
          <span>{busy ? "설명을 만드는 중…" : "아직 설명이 없습니다."}</span>
          <button className="small" disabled={!canAct || busy} onClick={() => onExplain(fig.id, false)}>설명 만들기</button>
        </div>
      )}
      {fig.explanation && <button className="small ghost" disabled={!canAct || busy} onClick={() => onExplain(fig.id, true)}>다시 설명</button>}
    </article>
  );
}

export default function Home() {
  const [papers, setPapers] = useState<LibraryEntry[]>([]);
  const [slug, setSlug] = useState("");
  const [paper, setPaper] = useState<PaperBundle | null>(null);
  const [tab, setTab] = useState<Tab>("chapters");
  const [sectionId, setSectionId] = useState("");
  const [viewPref, setViewPref] = useState<View>("pdf");
  const [pdfW, setPdfW] = useState(56); // PDF 칸 너비(%)
  const [pdfJump, setPdfJump] = useState({ page: 0, seq: 0 }); // 쪽 단추로 고른 쪽. page 0이면 섹션 첫 쪽
  const [pdfSeen, setPdfSeen] = useState(0); // PDF 칸에서 지금 보고 있는 쪽
  const [selAsk, setSelAsk] = useState<{ text: string; x: number; y: number; above: boolean } | null>(null); // "이 부분을 질문할까요?" 말풍선
  const [selTool, setSelTool] = useState<SelTool | null>(null); // 말풍선 아래 설명·번역·카드 저장 결과
  const [selHl, setSelHl] = useState<{ side: HlSide | null; overlap: string[] } | null>(null); // 고른 글이 형광펜을 칠할 수 있는 자리인지, 겹치는 형광펜
  const selToolAbort = useRef<AbortController | null>(null);
  const selToolSeq = useRef(0);
  const [splitDrag, setSplitDrag] = useState(false);
  const splitRef = useRef<HTMLDivElement>(null);
  const pdfWRef = useRef(56);
  const [focus, setFocus] = useState(false);
  const [focusPdf, setFocusPdf] = useState(false); // 집중 모드에서 본문 왼쪽에 원본 PDF를 함께 띄울지
  const [rail, setRail] = useState(false);
  const [askOpen, setAskOpen] = useState(false); // 오른쪽 AI 튜터 패널 (D2)
  const [assistW, setAssistW] = useState<number | null>(null); // AI 튜터 칸 너비(px). null이면 화면에 맞춘 기본 너비 (2026-12-08)
  const assistWRef = useRef<number | null>(null);
  const [figOpen, setFigOpen] = useState(false);
  const [hlOn, setHlOn] = useState(true); // 핵심 문장 칠하기 (F7)
  const [activeFig, setActiveFig] = useState("");
  const [status, setStatus] = useState("불러오는 중입니다.");
  const [statusKind, setStatusKind] = useState<"ready" | "warn" | "busy">("ready");
  const [apiReady, setApiReady] = useState(false);
  const [model, setModel] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const [arxivInput, setArxivInput] = useState("");
  const [pathInput, setPathInput] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const [question, setQuestion] = useState("");
  const [scope, setScope] = useState<"paper" | "section">("paper");
  const [followUp, setFollowUp] = useState(true);
  const [engines, setEngines] = useState<{ name: string; installed: boolean }[]>([]); // 플랫폼 엔진 목록 (ACP)
  const [engine, setEngine] = useState(""); // 비면 기본(claude -p)
  const [selection, setSelection] = useState("");
  const [refs, setRefs] = useState<string[]>([]); // `@`로 함께 불러온 내 서재의 다른 논문 (F3)
  const [mention, setMention] = useState<{ query: string; start: number; end: number; active: number } | null>(null); // `@` 입력 중 뜨는 논문 목록
  const askBoxRef = useRef<HTMLTextAreaElement>(null);
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const [draft, setDraft] = useState(""); // 쓰는 중인 답 (스트리밍)
  const [draftNote, setDraftNote] = useState(""); // 원문을 찾아보는 중일 때 알림
  const askAbort = useRef<AbortController | null>(null);
  const [glossaryQuery, setGlossaryQuery] = useState("");
  const chatBoxRef = useRef<HTMLDivElement>(null);
  const stickBottom = useRef(true); // 사용자가 위로 올려 읽는 중이면 새 글자가 와도 끌어내리지 않는다

  const say = useCallback((text: string, kind: "ready" | "warn" | "busy" = "ready") => {
    setStatus(text);
    setStatusKind(kind);
  }, []);

  const loadPapers = useCallback(async () => {
    const response = await fetch("/api/papers");
    const data = await response.json();
    setPapers(data.papers || []);
    setApiReady(Boolean(data.apiReady));
    setModel(data.model || "");
    return (data.papers || []) as LibraryEntry[];
  }, []);

  const loadPaper = useCallback(async (target: string) => {
    if (!target) return;
    const response = await fetch(`/api/papers/${target}`);
    const data = await response.json();
    if (!data.ok) {
      say(data.error || "논문을 불러오지 못했습니다.", "warn");
      return;
    }
    setPaper(data.paper as PaperBundle);
  }, [say]);

  useEffect(() => {
    setFocus(readPref("pt.focus", false));
    setFocusPdf(readPref("pt.focusPdf", false));
    setRail(readPref("pt.rail", false));
    setAskOpen(readPref("pt.ask", false));
    const savedAssistW = readPref<number | null>("pt.assistW", null);
    const assistOk = typeof savedAssistW === "number" && Number.isFinite(savedAssistW) ? savedAssistW : null;
    setAssistW(assistOk);
    assistWRef.current = assistOk;
    // 예전 기본값 "대역"을 저장해 둔 사람도 한 번은 새 기본값(PDF + 번역)으로 연다
    const savedView = readPref<View | null>("pt.view", null);
    const migrated = readPref("pt.view.v", 0) >= 2;
    setViewPref(savedView && (migrated || savedView !== "parallel") ? savedView : "pdf");
    writePref("pt.view.v", 2);
    const w = readPref("pt.pdfw", 56);
    setPdfW(w);
    pdfWRef.current = w;
    setFigOpen(readPref("pt.fig", true));
    setHlOn(readPref("pt.hl", true));
    // 플랫폼 엔진: 목록에 있고 설치된 것만 고른 채로 둔다 (2026-12-07 ACP)
    if (!SHOWCASE) {
      const saved = readPref("pt.engine", "");
      fetch("/api/engines").then((r) => r.json()).then((data) => {
        const list: { name: string; installed: boolean }[] = Array.isArray(data.engines) ? data.engines : [];
        setEngines(list);
        setEngine(list.some((e) => e.name === saved && e.installed) ? saved : "");
      }).catch(() => setEngines([]));
    }
    (async () => {
      const list = await loadPapers();
      const params = new URLSearchParams(window.location.search);
      const wanted = params.get("paper");
      const pick = list.find((p) => p.slug === wanted) || list[0];
      // 첫 화면 '이어 읽기'에서 왔으면 마지막으로 본 섹션을 연다 (2026-12-07 D6)
      if (pick && pick.slug === wanted && params.get("section")) wantSectionRef.current = { slug: pick.slug, section: params.get("section") || "" };
      if (pick) setSlug(pick.slug);
      else say("왼쪽에서 논문을 추가해 주세요.");
    })();
  }, [loadPapers, say]);

  useEffect(() => {
    if (!slug) return;
    setPaper(null);
    setSectionId("");
    setSelection("");
    setRefs([]);
    setMention(null);
    loadPaper(slug);
  }, [slug, loadPaper]);

  // 머리의 '읽기 상태' (2026-12-07 F6). 내 카드 탭에서 저장해도 같은 값이 보이게 알림을 받는다
  const [readState, setReadState] = useState<SavedCardStatus | null>(null);
  useEffect(() => {
    setReadState(null);
    if (!slug || SHOWCASE) return;
    let alive = true;
    fetch(`/api/papers/${slug}/card`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => { if (alive && d.ok) setReadState({ status: d.card.status, status_by: d.card.status_by }); })
      .catch(() => {});
    const off = onCardSaved((d) => { if (d.slug === slug) setReadState(d.card); });
    return () => { alive = false; off(); };
  }, [slug]);

  async function changeReadStatus(next: ReadStatus) {
    if (!slug || !readState || next === readState.status) return;
    try {
      const d = await fetch(`/api/papers/${slug}/card`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: next }) }).then((r) => r.json());
      if (!d.ok) return say(d.error || "읽기 상태를 바꾸지 못했습니다.", "warn");
      announceCardSaved(slug, d.card);
      say(`읽기 상태를 '${d.card.status}'으로 바꿨습니다.`);
    } catch {
      say("읽기 상태를 바꾸지 못했습니다. 앱이 켜져 있는지 확인해 주세요.", "warn");
    }
  }

  async function copyCitation(kind: "text" | "bibtex") {
    if (!paper) return;
    const input = { slug: paper.slug, title: paper.overview?.title || paper.meta.title || paper.slug, arxivId: paper.meta.arxiv_id || undefined };
    try {
      await navigator.clipboard.writeText(kind === "bibtex" ? citeBibtex(input) : citeText(input));
      say(`${kind === "bibtex" ? "BibTeX" : "인용 문구"}를 복사했습니다. 저자는 앱에 없어 넣지 않았습니다. arXiv에서 확인해 채우세요.`);
    } catch {
      say("복사하지 못했습니다. 브라우저가 클립보드 사용을 막았습니다.", "warn");
    }
  }

  const wantSectionRef = useRef<{ slug: string; section: string } | null>(null);
  useEffect(() => {
    if (!paper) return;
    const first = paper.sections.find((s) => s.kind === "abstract" || s.kind === "body") || paper.sections[0];
    const want = wantSectionRef.current?.slug === paper.slug ? wantSectionRef.current.section : "";
    wantSectionRef.current = null;
    const has = (id: string) => Boolean(id) && paper.sections.some((s) => s.id === id);
    setSectionId((current) => (has(current) ? current : has(want) ? want : first?.id || ""));
    // 모델 이름 같은 개발자용 정보는 화면에 내놓지 않고, 질문 패널의 설정에서만 본다 (2026-12-07 D4)
    say(SHOWCASE ? "공개 보기판입니다. 요약·해설·노트를 읽을 수 있고, 원문은 arXiv에서 봅니다." : apiReady ? "AI 튜터 준비됨" : "AI 튜터에 연결하지 못해 읽기만 할 수 있습니다", apiReady ? "ready" : "warn");
  }, [paper, apiReady, say]);

  // 첫 화면 '이어 읽기'용: 지금 연 논문과 섹션을 이 브라우저에만 적어 둔다. 파일은 바꾸지 않는다 (2026-12-07 D6)
  useEffect(() => {
    if (!paper || !sectionId) return;
    const sec = paper.sections.find((s) => s.id === sectionId);
    if (sec) rememberRecent({ slug: paper.slug, section: sec.id, label: sec.label });
  }, [paper, sectionId]);

  // 패널을 열거나 새 답이 오면 대화 맨 아래로. 패널 안에서만 굴리고 본문 쪽은 움직이지 않는다.
  useEffect(() => {
    const box = chatBoxRef.current;
    if (!askOpen || !box || !stickBottom.current) return;
    box.scrollTop = box.scrollHeight;
  }, [askOpen, paper?.slug, paper?.qa.length, pendingQuestion, draft, draftNote]);

  const pipelineRunning = Boolean(paper?.status.pipeline?.running);
  useEffect(() => {
    if (!pipelineRunning || !slug) return;
    const timer = setInterval(async () => {
      const response = await fetch(`/api/papers/${slug}`);
      const data = await response.json();
      if (!data.ok) return;
      const next = data.paper as PaperBundle;
      setPaper((prev) => (prev && prev.slug === next.slug ? { ...next, qa: prev.qa.length > next.qa.length ? prev.qa : next.qa } : next));
      loadPapers();
    }, 8000);
    return () => clearInterval(timer);
  }, [pipelineRunning, slug, loadPapers]);

  const section = useMemo<BundleSection | undefined>(() => paper?.sections.find((s) => s.id === sectionId), [paper, sectionId]);
  // 내가 직접 칠한 형광펜 (2026-12-08). 공개 보기판에서는 끈다
  const marks = useUserHighlights({
    slug: paper?.slug || "",
    sectionId,
    enabled: !SHOWCASE && !!paper,
    onJumpMiss: () => say("형광펜 자리를 본문에서 찾지 못했습니다. 번역이 바뀌었을 수 있습니다.", "warn")
  });
  const marksRef = useRef(marks);
  marksRef.current = marks;
  const hlSections = useMemo(() => (paper?.sections || []).map((s) => ({ id: s.id, label: s.label || s.title })), [paper]);
  /** 인용 번호를 참고문헌 카드와 잇는다 (F4). 참고문헌 섹션 자체에서는 끈다 */
  const citesOn = Boolean(paper?.references?.length) && section?.kind !== "references";
  const sectionIndex = paper ? paper.sections.findIndex((s) => s.id === sectionId) : -1;
  const chapterInfo = useMemo(() => paper?.overview?.chapters.find((c) => c.id === sectionId), [paper, sectionId]);
  // 개요 문장마다 "원문 섹션으로 가기" 칩을 단다 (2026-12-07 F5). 적힌 절 번호를 먼저 보고, 없으면 낱말 겹침으로 어림한다
  const ov = paper?.overview;
  const secs = paper?.sections;
  const overviewSrc = useMemo(() => {
    const out = new Map<string, SourceHit>();
    if (!ov || !secs) return out;
    const find = sourceMatcher(secs);
    for (const t of [...ov.tldr, ov.problem, ov.method, ov.results, ov.why_it_matters, ...ov.contributions, ...ov.limitations]) {
      const hit = t ? find(t) : null;
      if (hit) out.set(t, hit);
    }
    return out;
  }, [ov, secs]);
  const srcChip = (text: string) => {
    const hit = overviewSrc.get(text);
    const s = hit && secs?.find((x) => x.id === hit.id);
    if (!hit || !s) return null;
    return (
      <button
        type="button"
        className={`src-chip ${hit.how}`}
        title={hit.how === "cited" ? "개요에 적힌 절 번호의 원문 섹션을 엽니다." : "같은 낱말과 숫자가 가장 많이 겹치는 섹션을 자동으로 고른 것입니다. 틀릴 수 있습니다."}
        onClick={() => { setSectionId(s.id); setTab("chapters"); }}
      >
        {hit.how === "cited" ? "원문" : "원문(추정)"} {s.label}
      </button>
    );
  };
  const bodySections = useMemo(() => (paper?.sections || []).filter((s) => s.kind === "body" || s.kind === "abstract" || s.kind === "appendix" || s.kind === "front"), [paper]);
  const translatedCount = bodySections.filter((s) => s.ko).length;
  const glossary = useMemo(() => {
    const items = paper?.overview?.glossary || [];
    const q = glossaryQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter((g) => `${g.term} ${g.ko} ${g.definition}`.toLowerCase().includes(q));
  }, [paper, glossaryQuery]);

  /** 현재 섹션이 언급하거나 포함하는 그림·표. 없으면 같은 페이지의 것. */
  const sectionFigures = useMemo<FigureEntry[]>(() => {
    if (!paper || !section) return [];
    const linked = paper.figures.filter((f) => f.sections.includes(section.id));
    if (linked.length > 0) return linked;
    return paper.figures.filter((f) => f.page === section.page_start);
  }, [paper, section]);

  function toggleFig() {
    setFigOpen((prev) => {
      writePref("pt.fig", !prev);
      return !prev;
    });
  }

  // 핵심 문장 칠하기 (2026-12-07 F7): AI 없이 문장 속 표현으로 문제·방법·결과 문장을 고른다. 참고문헌·머리말은 칠하지 않는다
  const hlAble = section?.kind === "body" || section?.kind === "abstract" || section?.kind === "appendix";
  const hlEn = useMemo(() => (hlOn && hlAble && section ? pickHighlights(section.text, "en", section.analysis) : undefined), [hlOn, hlAble, section]);
  const hlKo = useMemo(() => (hlOn && hlAble && section?.ko ? pickHighlights(section.ko, "ko", section.analysis) : undefined), [hlOn, hlAble, section]);

  function toggleHl() {
    setHlOn((prev) => {
      writePref("pt.hl", !prev);
      return !prev;
    });
  }

  /** 본문 속 "Figure 2" 를 눌렀을 때: 패널을 열고 해당 카드로 스크롤 */
  function jumpToFigure(label: string) {
    if (!paper) return;
    const m = label.match(/(Figure|Fig\.|Figs\.|Table)\s?(\d+)/);
    if (!m) return;
    const kind = m[1].startsWith("Table") ? "table" : "figure";
    const number = Number(m[2]);
    const target = paper.figures.find((f) => f.kind === kind && f.number === number);
    if (!target) return say(`${label}은(는) 잘라낸 그림 목록에 없습니다 (그림·표 탭에서 다시 추출 가능).`, "warn");
    setFigOpen(true);
    writePref("pt.fig", true);
    setActiveFig(target.id);
    setTimeout(() => document.getElementById(`fig-card-${target.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  async function explainFigure(id: string, force: boolean) {
    if (!paper || busy) return;
    setBusy("figure");
    say("그림을 보고 설명을 쓰는 중입니다 (30초~2분).", "busy");
    try {
      const response = await fetch(`/api/papers/${paper.slug}/figures`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "explain", id, force }) });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || "설명 실패");
      setPaper((prev) => prev && { ...prev, figures: prev.figures.map((f) => (f.id === id ? { ...f, explanation: data.explanation } : f)) });
      say(data.cached ? "저장된 설명을 불러왔습니다." : `그림 설명 완료 (${fmtDuration(data.durationMs)})`);
    } catch (error) {
      say(error instanceof Error ? error.message : "설명 실패", "warn");
    } finally {
      setBusy(null);
    }
  }

  async function reextractFigures() {
    if (!paper || busy) return;
    setBusy("figure");
    say("PDF에서 그림·표를 다시 잘라내는 중입니다.", "busy");
    try {
      const response = await fetch(`/api/papers/${paper.slug}/figures`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "extract" }) });
      const data = await response.json();
      if (!data.ok) throw new Error("추출 실패 (서버 로그 확인)");
      setPaper((prev) => prev && { ...prev, figures: data.figures });
      say(`그림 ${data.result?.figures ?? 0}개, 표 ${data.result?.tables ?? 0}개를 찾았습니다.`);
    } catch (error) {
      say(error instanceof Error ? error.message : "추출 실패", "warn");
    } finally {
      setBusy(null);
    }
  }

  /** 사용자가 고른 보기 방식. 번역·분석이 아직 없으면 원문으로 대신 보여준다. */
  const view: View = useMemo(() => (section ? effectiveView(viewPref, section, paper?.hasPdf) : "original"), [viewPref, section, paper?.hasPdf]);
  // PDF를 왼쪽에 띄우는가: "PDF + 번역" 보기이거나, 집중 모드에서 "PDF 함께 보기"를 켰을 때 (대역·원문·번역·분석 어느 보기든)
  const pdfBeside = view === "pdf" || (focus && focusPdf && !SHOWCASE && paper?.hasPdf !== false);
  // 색 안내에 셀 문장: 원문만 보일 때는 영어, 그 밖에는 번역 쪽
  const hlShown = view === "original" || !section?.ko ? hlEn : hlKo;

  // 섹션을 옮기면 PDF는 그 섹션의 첫 쪽으로 돌아간다
  useEffect(() => { setPdfJump((j) => ({ page: 0, seq: j.seq })); setSelAsk(null); }, [sectionId, slug, tab]);

  // PDF + 번역 칸이 처음 화면에 꼭 맞게: 칸의 위쪽 위치를 재서 그만큼 높이를 뺀다.
  // 머리 줄이 줄바꿈되거나 진행 막대가 생기면 위치가 바뀌므로 다시 잰다.
  useEffect(() => {
    if (tab !== "chapters" || !pdfBeside) return;
    const box = splitRef.current;
    if (!box) return;
    const fit = () => box.style.setProperty("--split-top", `${Math.round(box.getBoundingClientRect().top + window.scrollY)}px`);
    fit();
    window.addEventListener("resize", fit);
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    const watched = [document.querySelector(".topbar"), ...Array.from(box.parentElement?.querySelectorAll(".section-head, .section-meta") || [])];
    watched.forEach((el) => el && ro?.observe(el));
    return () => { window.removeEventListener("resize", fit); ro?.disconnect(); };
  }, [tab, view, pdfBeside, paper?.slug, sectionId]);

  /** PDF 칸과 번역 칸 사이 손잡이를 끌어 너비를 바꾼다. 30~75% 사이에서, 놓으면 기억한다. */
  function startSplitDrag(e: React.PointerEvent<HTMLDivElement>) {
    const box = splitRef.current;
    if (!box) return;
    e.preventDefault();
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    setSplitDrag(true);
    const rect = box.getBoundingClientRect();
    const move = (ev: PointerEvent) => {
      const pct = Math.min(75, Math.max(30, ((ev.clientX - rect.left) / rect.width) * 100));
      pdfWRef.current = Math.round(pct * 10) / 10;
      setPdfW(pdfWRef.current);
    };
    const up = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", up);
      setSplitDrag(false);
      writePref("pt.pdfw", pdfWRef.current);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", up);
  }

  function nudgeSplit(delta: number | null) {
    const next = delta === null ? 56 : Math.min(75, Math.max(30, pdfWRef.current + delta));
    pdfWRef.current = next;
    setPdfW(next);
    writePref("pt.pdfw", next);
  }

  /** AI 튜터 칸이 가질 수 있는 너비. 옆에 붙어 있으면 본문을 420px은 남기고, 본문 위에 떠 있으면 화면 끝까지 (2026-12-08) */
  function assistLimits(aside: HTMLElement) {
    const shell = aside.closest<HTMLElement>(".app-shell");
    const main = shell?.querySelector<HTMLElement>(":scope > main");
    const vw = document.documentElement.clientWidth;
    const floating = getComputedStyle(aside).position === "fixed";
    const room = floating || !main ? vw - 16 : aside.getBoundingClientRect().width + main.getBoundingClientRect().width - 420;
    return { min: 300, max: Math.max(300, Math.round(room)) };
  }

  function setAssistWidth(next: number | null) {
    assistWRef.current = next;
    setAssistW(next);
    if (next === null) clearPref("pt.assistW");
    else writePref("pt.assistW", next);
  }

  /** AI 튜터 칸 왼쪽 가장자리를 끌어 너비를 바꾼다. 끄는 동안은 화면 변수만 바꾸고, 놓을 때 기억한다 (2026-12-08) */
  function startAssistDrag(e: React.PointerEvent<HTMLDivElement>) {
    const handle = e.currentTarget;
    const aside = handle.parentElement;
    const shell = handle.closest<HTMLElement>(".app-shell");
    if (!aside || !shell || e.button !== 0) return;
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);
    const startX = e.clientX;
    const startW = aside.getBoundingClientRect().width;
    const { min, max } = assistLimits(aside);
    let last: number | null = null;
    document.body.classList.add("col-resizing");
    aside.classList.add("resizing");
    const move = (ev: PointerEvent) => {
      last = Math.round(Math.min(max, Math.max(min, startW + (startX - ev.clientX))));
      shell.style.setProperty("--assist-user", `${last}px`);
    };
    const up = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", up);
      document.body.classList.remove("col-resizing");
      aside.classList.remove("resizing");
      if (last !== null) setAssistWidth(last);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", up);
  }

  /** 화살표 키로 20px씩. 손잡이가 칸의 왼쪽에 있으므로 ←가 넓히기 */
  function nudgeAssist(e: React.KeyboardEvent<HTMLDivElement>) {
    const aside = e.currentTarget.parentElement;
    if (!aside) return;
    const step = e.key === "ArrowLeft" ? 20 : e.key === "ArrowRight" ? -20 : 0;
    if (e.key === "Home") { e.preventDefault(); setAssistWidth(null); return; }
    if (!step) return;
    e.preventDefault();
    const { min, max } = assistLimits(aside);
    setAssistWidth(Math.round(Math.min(max, Math.max(min, aside.getBoundingClientRect().width + step))));
  }

  function chooseView(next: View) {
    setViewPref(next);
    writePref("pt.view", next);
  }

  /** 내 형광펜 목록에서 누르면: 그 섹션의 장 읽기로 가서 칠한 자리로 굴린다. 그 글이 안 보이는 보기면 이번만 보기를 바꾼다(기억하지 않음) */
  function jumpToHighlight(h: UserHighlight) {
    const sec = paper?.sections.find((s) => s.id === h.section);
    if (!sec) return say("그 형광펜이 있던 섹션을 찾지 못했습니다.", "warn");
    setTab("chapters");
    setSectionId(sec.id);
    if (!viewShows(effectiveView(viewPref, sec, paper?.hasPdf), h.side, !!sec.ko)) setViewPref(sec.ko ? "parallel" : "original");
    marks.jump(h.id);
  }

  async function paintSelection(color: HlColor) {
    const live = window.getSelection();
    const range = live && live.rangeCount > 0 && !live.isCollapsed ? live.getRangeAt(0) : selRangeRef.current;
    if (!range) return;
    const err = await marks.add(color, range);
    if (err) return say(err, "warn");
    setSelAsk(null);
    window.getSelection()?.removeAllRanges();
    say(`${HL_COLOR_LABEL[color]} 형광펜으로 칠했습니다. 내 카드 탭에서 모아 볼 수 있습니다.`);
  }

  async function unpaintSelection() {
    const ids = selHl?.overlap || [];
    if (!ids.length) return;
    const err = await marks.remove(ids);
    if (err) return say(err, "warn");
    setSelAsk(null);
    window.getSelection()?.removeAllRanges();
    say(ids.length > 1 ? `형광펜 ${ids.length}개를 지웠습니다.` : "형광펜을 지웠습니다.");
  }

  function toggleFocus() {
    setFocus((prev) => {
      writePref("pt.focus", !prev);
      return !prev;
    });
  }

  /** 집중 모드에서 본문 왼쪽에 원본 PDF를 함께 띄우거나 내린다. 고른 것은 기억한다 (2026-12-07). */
  function toggleFocusPdf() {
    setFocusPdf((prev) => {
      writePref("pt.focusPdf", !prev);
      return !prev;
    });
  }

  /** 왼쪽 열을 얇은 책등 줄로 접거나 편다 (2026-12-07 D1). 읽을 때는 접어 두고, 논문을 고를 때만 편다. */
  function toggleRail(next?: boolean) {
    setRail((prev) => {
      const value = typeof next === "boolean" ? next : !prev;
      writePref("pt.rail", value);
      return value;
    });
  }

  function tabLabel(key: Tab): string {
    if (!paper) return "";
    switch (key) {
      case "chapters": return SHOWCASE ? "해설" : "본문";
      case "overview": return "개요";
      case "briefing": return "브리핑";
      case "figures": return `그림·표 (${paper.figures.length})`;
      case "glossary": return "용어·퀴즈";
      case "diagram": return "다이어그램";
      case "card": return "내 카드";
      case "sketch": return "그림 메모";
      case "pdf": return SHOWCASE ? "원문" : "PDF";
    }
  }

  /** 오른쪽 AI 튜터 패널을 열고 닫는다 (2026-12-07 D2). 본문을 보면서 옆에서 묻는다. */
  function toggleAsk(next?: boolean) {
    setAskOpen((prev) => {
      const value = typeof next === "boolean" ? next : !prev;
      writePref("pt.ask", value);
      if (value) stickBottom.current = true;
      return value;
    });
  }

  function gotoSection(offset: number) {
    if (!paper || sectionIndex < 0) return;
    const next = paper.sections[sectionIndex + offset];
    if (next) setSectionId(next.id);
  }

  // ---------------------------------------------------------------- 논문 추가
  type AddJob = { name: string; init: RequestInit };

  /** 여러 개를 차례로 추가한다. 하나가 실패해도 나머지는 계속. 각 논문은 추가되는 즉시 자동 처리가 시작된다. */
  async function runAddJobs(jobs: AddJob[]) {
    if (jobs.length === 0) return;
    if (busy === "add") return say("이전 추가가 끝난 뒤 다시 넣어 주세요.", "warn");
    setBusy("add");
    const ok: string[] = [];
    const failed: string[] = [];
    let lastSlug = "";
    for (let i = 0; i < jobs.length; i += 1) {
      const job = jobs[i];
      say(`추가 중 ${i + 1}/${jobs.length}: ${job.name} — 섹션 나누는 중 (10~30초)`, "busy");
      setProgress({ done: i, total: jobs.length });
      try {
        const response = await fetch("/api/papers", job.init);
        const data = await response.json();
        if (!response.ok || !data.ok) throw new Error(data.error || "추가 실패");
        setPapers(data.papers || []);
        lastSlug = data.slug;
        ok.push(data.extracted?.title || data.slug);
        if (i === 0) {
          setSlug(data.slug); // 첫 논문은 바로 열어 읽기 시작할 수 있게
          setTab("chapters");
        }
      } catch (error) {
        failed.push(`${job.name} (${error instanceof Error ? error.message : "실패"})`);
      }
    }
    setProgress(null);
    setBusy(null);
    if (fileRef.current) fileRef.current.value = "";
    if (jobs.length > 1 && lastSlug) await loadPapers();
    if (failed.length === 0) say(`${ok.length}편 추가 완료. 번역·분석·그림 설명이 자동으로 진행됩니다.`);
    else say(`${ok.length}편 추가, ${failed.length}편 실패: ${failed.join(" / ")}`, "warn");
  }

  function addFiles(list: FileList | File[] | null | undefined) {
    const files = Array.from(list || []);
    const pdfs = files.filter((f) => f.name.toLowerCase().endsWith(".pdf") || f.type === "application/pdf");
    if (pdfs.length === 0) return say(files.length ? "PDF 파일만 넣을 수 있습니다." : "PDF 파일을 고르세요.", "warn");
    if (pdfs.length < files.length) say(`PDF가 아닌 파일 ${files.length - pdfs.length}개는 건너뜁니다.`, "warn");
    runAddJobs(pdfs.map((file) => {
      const form = new FormData();
      form.append("file", file);
      return { name: file.name, init: { method: "POST", body: form } };
    }));
  }

  /** arXiv ID·주소 또는 로컬 경로. 줄바꿈·쉼표로 여러 개를 한 번에 넣을 수 있다. */
  function addPaper(kind: "arxiv" | "path") {
    const raw = kind === "arxiv" ? arxivInput : pathInput;
    const items = raw.split(kind === "arxiv" ? /[\s,]+/ : /[\n;]+/).map((x) => x.trim()).filter(Boolean);
    if (items.length === 0) return say(kind === "arxiv" ? "arXiv ID 또는 PDF 주소를 넣으세요." : "PDF 파일 경로를 넣으세요.", "warn");
    if (kind === "arxiv") setArxivInput(""); else setPathInput("");
    runAddJobs(items.map((item) => ({
      name: item,
      init: { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(kind === "arxiv" ? { arxiv: item } : { path: item }) }
    })));
  }

  // 창 어디에나 PDF를 끌어다 놓으면 추가
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types || []).includes("Files");
    const onEnter = (e: DragEvent) => { if (!hasFiles(e)) return; e.preventDefault(); depth += 1; setDragging(true); };
    const onOver = (e: DragEvent) => { if (!hasFiles(e)) return; e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = "copy"; };
    const onLeave = (e: DragEvent) => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); if (depth === 0) setDragging(false); };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      addFiles(e.dataTransfer?.files);
    };
    window.addEventListener("dragenter", onEnter);
    window.addEventListener("dragover", onOver);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onEnter);
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("drop", onDrop);
    };
  });

  async function deletePaper() {
    if (!paper || busy) return;
    if (!window.confirm(`"${paper.overview?.title_ko || paper.meta.title}" 논문과 번역·분석·질문 기록을 모두 지울까요?`)) return;
    const response = await fetch(`/api/papers/${paper.slug}`, { method: "DELETE" });
    const data = await response.json();
    if (!data.ok) return say(data.error || "삭제 실패", "warn");
    setPapers(data.papers || []);
    setPaper(null);
    setSlug(data.papers?.[0]?.slug || "");
    say("삭제했습니다.");
  }

  async function resumePipeline() {
    if (!paper || busy) return;
    const response = await fetch(`/api/papers/${paper.slug}/pipeline`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    const data = await response.json();
    if (!data.ok) return say(data.error || "자동 처리 시작 실패", "warn");
    say(data.started ? "자동 처리를 시작했습니다. 남은 번역·분석만 이어서 합니다." : data.reason || "이미 처리 중입니다.");
    await loadPaper(paper.slug);
  }

  // ---------------------------------------------------------------- Claude 작업
  async function analyze(force = false) {
    if (!paper || busy) return;
    setBusy("analyze");
    say("논문 전체를 읽고 핵심을 정리하는 중입니다 (보통 2~5분).", "busy");
    try {
      const response = await fetch(`/api/papers/${paper.slug}/analyze`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ force }) });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || "분석 실패");
      await loadPaper(paper.slug);
      await loadPapers();
      say(data.cached ? "저장된 분석을 불러왔습니다." : `핵심 분석 완료 (${fmtDuration(data.durationMs)})`);
    } catch (error) {
      say(error instanceof Error ? error.message : "분석 실패", "warn");
    } finally {
      setBusy(null);
    }
  }

  async function translate(target: string, force = false) {
    if (!paper || busy) return;
    const s = paper.sections.find((x) => x.id === target);
    if (!s) return;
    setBusy("translate");
    say(`"${s.label}" 번역 중입니다 (${s.words} 단어, 1~4분).`, "busy");
    try {
      const response = await fetch(`/api/papers/${paper.slug}/translate`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sectionId: target, force }) });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || "번역 실패");
      setPaper((prev) => prev && { ...prev, sections: prev.sections.map((x) => (x.id === target ? { ...x, ko: data.ko } : x)) });
      chooseView("parallel");
      await loadPapers();
      say(data.cached ? "저장된 번역을 불러왔습니다." : `번역 완료 (${fmtDuration(data.durationMs)})`);
    } catch (error) {
      say(error instanceof Error ? error.message : "번역 실패", "warn");
    } finally {
      setBusy(null);
    }
  }

  async function translateAll() {
    if (!paper || busy) return;
    const targets = bodySections.filter((s) => !s.ko);
    if (targets.length === 0) return say("모든 본문 섹션이 이미 번역되어 있습니다.");
    if (!window.confirm(`번역되지 않은 ${targets.length}개 섹션을 차례로 번역합니다. 섹션당 1~4분 걸립니다. 계속할까요?`)) return;
    setBusy("translate-all");
    setProgress({ done: 0, total: targets.length });
    let done = 0;
    for (const s of targets) {
      say(`전체 번역 ${done + 1}/${targets.length}: "${s.label}"`, "busy");
      try {
        const response = await fetch(`/api/papers/${paper.slug}/translate`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sectionId: s.id }) });
        const data = await response.json();
        if (data.ok) setPaper((prev) => prev && { ...prev, sections: prev.sections.map((x) => (x.id === s.id ? { ...x, ko: data.ko } : x)) });
      } catch { /* 다음 섹션 진행 */ }
      done += 1;
      setProgress({ done, total: targets.length });
    }
    setProgress(null);
    setBusy(null);
    await loadPapers();
    say(`전체 번역 완료 (${done}개 섹션).`);
  }

  async function analyzeChapter(target: string, force = false) {
    if (!paper || busy) return;
    const s = paper.sections.find((x) => x.id === target);
    if (!s) return;
    setBusy("chapter");
    say(`"${s.label}" 챕터 분석 중입니다 (1~4분).`, "busy");
    try {
      const response = await fetch(`/api/papers/${paper.slug}/chapter`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sectionId: target, force }) });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || "분석 실패");
      setPaper((prev) => prev && { ...prev, sections: prev.sections.map((x) => (x.id === target ? { ...x, analysis: data.analysis } : x)) });
      chooseView("analysis");
      await loadPapers();
      say(data.cached ? "저장된 챕터 분석을 불러왔습니다." : `챕터 분석 완료 (${fmtDuration(data.durationMs)})`);
    } catch (error) {
      say(error instanceof Error ? error.message : "분석 실패", "warn");
    } finally {
      setBusy(null);
    }
  }

  /**
   * 질문하기. 답을 쓰는 대로 받아 화면에 보인다 (스트리밍, 2026-12-07).
   * 서버가 한 줄짜리 JSON을 보낸다: text(글자 조각) / reset(원문을 찾아본 뒤 다시 쓰기) / tool(찾아보는 중) / done / error.
   * 멈추기를 누르면 연결을 끊고, 서버는 claude를 끝내며 기록에 남기지 않는다.
   */
  async function ask(text?: string, opts: { scope?: "paper" | "section" } = {}) {
    if (!paper || busy) return;
    const q = (text ?? question).trim();
    if (!q) return;
    const slug = paper.slug;
    const useScope = opts.scope ?? scope;
    if (opts.scope) setScope(opts.scope);
    setMention(null);
    setBusy("ask");
    setPendingQuestion(q);
    setDraft("");
    setDraftNote("");
    setQuestion("");
    say("튜터가 원문을 확인하며 답을 쓰는 중입니다. 쓰는 대로 아래에 보입니다.", "busy");
    const controller = new AbortController();
    askAbort.current = controller;
    try {
      const response = await fetch(`/api/papers/${slug}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, sectionId: useScope === "section" ? sectionId : undefined, selection: selection || undefined, refs: refs.length ? refs : undefined, followUp, engine: engine || undefined, stream: true }),
        signal: controller.signal
      });
      if (!response.ok || !response.body || !(response.headers.get("content-type") || "").includes("ndjson")) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "질문 실패");
      }
      const got: { turn?: QaTurn; error?: string } = {};
      await readNdjson<{ type?: string; text?: string; name?: string; turn?: QaTurn; error?: string }>(response.body, (ev) => {
        if (ev.type === "text") { setDraft((d) => d + (ev.text || "")); setDraftNote(""); }
        else if (ev.type === "reset") setDraft("");
        else if (ev.type === "tool") setDraftNote(TOOL_NOTE[ev.name || ""] || "원문을 확인하는 중…");
        else if (ev.type === "done") got.turn = ev.turn;
        else if (ev.type === "error") got.error = ev.error;
      });
      const turn = got.turn;
      if (!turn) throw new Error(got.error || "답을 받지 못했습니다.");
      setPaper((prev) => (prev && prev.slug === slug ? { ...prev, qa: [...prev.qa, turn] } : prev));
      setSelection("");
      setRefs([]);
      say(`답변 완료 (${fmtDuration(turn.durationMs)})`);
    } catch (error) {
      setQuestion(q);
      if (controller.signal.aborted) say("답변을 멈췄습니다. 질문은 입력칸에 돌려놓았습니다.", "warn");
      else say(error instanceof Error ? error.message : "질문 실패", "warn");
    } finally {
      askAbort.current = null;
      setPendingQuestion(null);
      setDraft("");
      setDraftNote("");
      setBusy(null);
    }
  }

  function stopAsk() {
    askAbort.current?.abort();
  }

  // `@`로 내 서재의 다른 논문을 질문에 함께 불러온다 (2026-12-07 F3). 많아야 3편.
  const mentionHits = useMemo(() => {
    if (!mention || !paper) return [];
    const q = mention.query.toLowerCase();
    return papers
      .filter((p) => p.slug !== paper.slug && !refs.includes(p.slug))
      .filter((p) => !q || [p.title, p.title_ko, p.slug].some((t) => (t || "").toLowerCase().includes(q)))
      .slice(0, 6);
  }, [mention, papers, paper, refs]);

  const refTitle = (s: string) => {
    const p = papers.find((x) => x.slug === s);
    return p?.title_ko || p?.title || s;
  };

  function onAskInput(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const value = e.target.value;
    setQuestion(value);
    const caret = e.target.selectionStart ?? value.length;
    const m = /(^|\s)@([^\s@]{0,40})$/.exec(value.slice(0, caret));
    if (m && refs.length < 3) setMention({ query: m[2], start: caret - m[2].length - 1, end: caret, active: 0 });
    else setMention(null);
  }

  function pickRef(add: string) {
    if (!mention) return;
    const before = question.slice(0, mention.start);
    const next = before + question.slice(mention.end);
    setRefs((r) => (r.includes(add) || r.length >= 3 ? r : [...r, add]));
    setMention(null);
    setQuestion(next);
    window.setTimeout(() => {
      const box = askBoxRef.current;
      if (!box) return;
      box.focus();
      box.setSelectionRange(before.length, before.length);
    }, 0);
  }

  /** "+ 다른 논문": 커서 자리에 @를 넣고 목록을 연다 */
  function startMention() {
    const box = askBoxRef.current;
    if (!box || refs.length >= 3) return;
    const caret = box.selectionStart ?? question.length;
    const before = question.slice(0, caret);
    const insert = before && !/\s$/.test(before) ? " @" : "@";
    const pos = caret + insert.length;
    setQuestion(before + insert + question.slice(caret));
    setMention({ query: "", start: pos - 1, end: pos, active: 0 });
    window.setTimeout(() => {
      box.focus();
      box.setSelectionRange(pos, pos);
    }, 0);
  }

  function onAskKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.nativeEvent.isComposing) return;
    const n = mentionHits.length;
    if (mention && n > 0) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const step = e.key === "ArrowDown" ? 1 : -1;
        setMention({ ...mention, active: (Math.min(mention.active, n - 1) + step + n) % n });
        return;
      }
      if ((e.key === "Enter" && !e.ctrlKey && !e.metaKey) || e.key === "Tab") {
        e.preventDefault();
        pickRef(mentionHits[Math.min(mention.active, n - 1)].slug);
        return;
      }
    }
    if (mention && e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setMention(null);
      return;
    }
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) ask();
  }

  async function clearQa() {
    if (!paper || busy) return;
    if (!window.confirm("이 논문의 질문 기록을 지우고 새 대화를 시작할까요?")) return;
    await fetch(`/api/papers/${paper.slug}/ask`, { method: "DELETE" });
    setPaper((prev) => prev && { ...prev, qa: [] });
    say("새 대화를 시작합니다.");
  }

  /** '질문' 버튼 하나로: 본문에서 고른 문장이 있으면 그 문장을, 없으면 이 섹션을 묻는다 (2026-12-07) */
  function askHere() {
    const picked = readerSelection();
    if (picked) return captureSelection(picked.text);
    setScope("section");
    toggleAsk(true);
  }

  /** 고른 문장을 질문에 붙이고 질문 칸을 연다. 말풍선의 "질문하기"와 섹션 머리의 "질문"이 함께 쓴다 */
  function captureSelection(text: string) {
    if (!text) return say("원문에서 먼저 문장을 드래그해 선택하세요.", "warn");
    setSelection(text.slice(0, 2000));
    setScope("section");
    toggleAsk(true);
    setSelAsk(null);
    window.getSelection()?.removeAllRanges();
    window.setTimeout(() => document.querySelector<HTMLTextAreaElement>(".assist textarea")?.focus(), 60);
    say("선택한 문장을 질문에 붙였습니다. 궁금한 점을 적고 질문하세요 (비워두면 문장 설명을 요청합니다).");
  }

  // PDF나 본문에서 문장을 드래그하면 그 끝에 "이 부분을 질문할까요?" 말풍선을 띄운다 (2026-12-07)
  const selAskRef = useRef(selAsk);
  selAskRef.current = selAsk;
  const selToolRef = useRef(selTool);
  selToolRef.current = selTool;
  const placeRef = useRef<() => void>(() => {});
  const dismissedRef = useRef(""); // "아니요"나 Esc로 닫은 문장. 다른 문장을 고를 때까지 다시 띄우지 않는다
  const selRangeRef = useRef<Range | null>(null); // 말풍선을 띄운 고른 범위. 색 단추를 누르는 사이 선택이 풀려도 칠할 수 있게
  const lastHlTextRef = useRef("");
  function dismissSelAsk() {
    dismissedRef.current = selAskRef.current?.text || "";
    setSelAsk(null);
  }

  // 말풍선이 닫히거나 다른 문장을 고르면 쓰던 설명·번역을 멈추고 결과를 지운다
  useEffect(() => {
    if (!selTool || selAsk?.text === selTool.text) return;
    selToolAbort.current?.abort();
    selToolAbort.current = null;
    setSelTool(null);
  }, [selAsk?.text, selTool]);
  useEffect(() => () => selToolAbort.current?.abort(), []);

  /** 말풍선의 "설명"·"번역": 고른 글을 그 자리에서 풀어 준다. 질문 기록에는 남지 않는다 (2026-12-07 F1) */
  async function runSelTool(mode: "explain" | "translate") {
    const target = selAskRef.current;
    if (!paper || !target) return;
    selToolAbort.current?.abort();
    const controller = new AbortController();
    selToolAbort.current = controller;
    const id = ++selToolSeq.current;
    const text = target.text;
    const mine = (fn: (t: SelTool) => SelTool) => setSelTool((t) => (t && t.id === id ? fn(t) : t));
    setSelTool({ id, text, mode, out: "", done: false });
    requestAnimationFrame(() => placeRef.current());
    try {
      const response = await fetch(`/api/papers/${paper.slug}/explain`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, mode, sectionId: sectionId || undefined }),
        signal: controller.signal
      });
      if (!response.ok || !response.body || !(response.headers.get("content-type") || "").includes("ndjson")) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "답을 받지 못했습니다.");
      }
      const got = { text: "", error: "" };
      await readNdjson<{ type?: string; text?: string; error?: string }>(response.body, (ev) => {
        if (ev.type === "text") mine((t) => ({ ...t, out: t.out + (ev.text || "") }));
        else if (ev.type === "reset") mine((t) => ({ ...t, out: "" }));
        else if (ev.type === "done") got.text = ev.text || "";
        else if (ev.type === "error") got.error = ev.error || "";
      });
      if (!got.text) throw new Error(got.error || "답을 받지 못했습니다.");
      mine((t) => ({ ...t, out: got.text, done: true }));
    } catch (error) {
      if (controller.signal.aborted) return;
      mine((t) => ({ ...t, done: true, error: error instanceof Error ? error.message : "답을 받지 못했습니다." }));
    } finally {
      if (selToolAbort.current === controller) selToolAbort.current = null;
    }
  }

  /** 말풍선의 "카드에 저장": 고른 글을 인용으로 내 카드 메모 끝에 붙인다. 메모의 원래 내용은 그대로 둔다 */
  async function saveSelToCard() {
    const target = selAskRef.current;
    if (!paper || !target) return;
    selToolAbort.current?.abort();
    const id = ++selToolSeq.current;
    const text = target.text;
    const mine = (fn: (t: SelTool) => SelTool) => setSelTool((t) => (t && t.id === id ? fn(t) : t));
    setSelTool({ id, text, mode: "saved", out: "", done: false });
    requestAnimationFrame(() => placeRef.current());
    try {
      const cardUrl = `/api/papers/${paper.slug}/card`;
      const got = await fetch(cardUrl).then((r) => r.json());
      if (!got.ok) throw new Error(got.error || "내 카드를 읽지 못했습니다.");
      const memo = String(got.card?.memo || "").replace(/\s+$/, "");
      const quote = `> ${text.slice(0, 1200)}\n> — ${section?.label || "본문"}에서, ${new Date().toISOString().slice(0, 10)}`;
      const next = memo ? `${memo}\n\n${quote}` : quote;
      if (next.length > 20000) throw new Error("내 카드 메모가 가득 찼습니다 (2만 자). 메모를 줄인 뒤 다시 저장하세요.");
      const put = await fetch(cardUrl, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ memo: next }) }).then((r) => r.json());
      if (!put.ok) throw new Error(put.error || "저장하지 못했습니다.");
      if (slug && put.card) announceCardSaved(slug, put.card); // 메모가 생기면 읽기 상태가 '읽는 중'으로 바뀔 수 있다
      mine((t) => ({ ...t, done: true }));
    } catch (error) {
      mine((t) => ({ ...t, done: true, error: error instanceof Error ? error.message : "저장하지 못했습니다." }));
    }
  }

  async function copySelTool() {
    const out = selToolRef.current?.out;
    if (!out) return;
    try {
      await navigator.clipboard.writeText(out);
      say("복사했습니다.");
    } catch {
      say("복사하지 못했습니다. 글을 직접 골라 복사하세요.", "warn");
    }
  }

  useEffect(() => {
    if (SHOWCASE) return;
    let pointerDown = false;
    let timer = 0;
    let frame = 0;
    function place() {
      const picked = readerSelection();
      if (!picked || picked.text === dismissedRef.current) return setSelAsk(null);
      // 고른 글 가운데 지금 보이는 마지막 줄 끝에 띄운다 (PDF 칸·번역 칸은 따로 굴러가므로 그 칸 안에서 보이는 줄)
      const node = picked.range.commonAncestorContainer;
      const host = (node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement)?.closest(".pdf-doc, .ko-pane");
      const box = host?.getBoundingClientRect();
      const top = Math.max(0, box?.top ?? 0);
      const bottom = Math.min(window.innerHeight, box?.bottom ?? window.innerHeight);
      const rects = [...picked.range.getClientRects()].filter((r) => r.width > 0 && r.bottom > top + 2 && r.top < bottom - 2);
      const last = rects[rects.length - 1];
      if (!last) return setSelAsk(null);
      // 설명·번역 결과가 붙으면 말풍선이 길어지므로 아래 자리가 모자라면 위로 띄운다
      const tall = Boolean(selToolRef.current);
      const roomBelow = window.innerHeight - last.bottom;
      const above = roomBelow < (tall ? 320 : 96) && last.top > roomBelow;
      const half = Math.min(tall ? 190 : 170, window.innerWidth / 2 - 8);
      const x = Math.min(Math.max(last.right, half + 8), window.innerWidth - half - 8);
      selRangeRef.current = picked.range.cloneRange();
      if (picked.text !== lastHlTextRef.current) {
        lastHlTextRef.current = picked.text;
        setSelHl(marksRef.current.inspect(picked.range));
      }
      setSelAsk({ text: picked.text, x, y: above ? last.top - 10 : last.bottom + 10, above });
    }
    const onDown = (e: PointerEvent) => { if (!(e.target as Element | null)?.closest?.(".sel-ask")) pointerDown = true; };
    const onUp = (e: PointerEvent) => {
      if (!pointerDown) return;
      pointerDown = false;
      if ((e.target as Element | null)?.closest?.(".sel-ask")) return;
      window.setTimeout(place, 0);
    };
    // 키보드(Shift+화살표)나 휴대폰 길게 누르기로 고르면 손을 뗀 뒤 잠시 기다렸다가 띄운다
    const onSelChange = () => {
      window.clearTimeout(timer);
      if (window.getSelection()?.isCollapsed) {
        dismissedRef.current = "";
        lastHlTextRef.current = "";
        return setSelAsk(null);
      }
      if (!pointerDown) timer = window.setTimeout(place, 350);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && selAskRef.current) dismissSelAsk(); };
    // 화면을 굴리면 말풍선도 고른 문장을 따라간다. 문장이 화면 밖으로 나가면 닫는다 (말풍선 안 결과를 굴리는 것은 제외)
    const onScroll = (e: Event) => {
      if (!selAskRef.current || frame || (e.target as Element | null)?.closest?.(".sel-ask")) return;
      frame = requestAnimationFrame(() => { frame = 0; place(); });
    };
    placeRef.current = place;
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("pointerup", onUp);
    document.addEventListener("selectionchange", onSelChange);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("selectionchange", onSelChange);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
      window.clearTimeout(timer);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const canAct = apiReady && !busy;
  const pipe = paper?.status.pipeline;
  const pipeTotal = pipe ? pipe.translate.total + pipe.chapters.total + (pipe.figures?.total || 0) + (pipe.overview === "skipped" ? 0 : 1) : 0;
  const pipeDone = pipe ? pipe.translate.done + pipe.chapters.done + (pipe.figures?.done || 0) + (pipe.overview === "done" || pipe.overview === "error" ? 1 : 0) : 0;
  const pipeVisible = Boolean(pipe && (pipe.running || pipe.interrupted || pipe.errors.length > 0));

  // ---------------------------------------------------------------- 렌더링
  return (
    <>
    <AppBar current="read" />
    <div className={`app-shell ${focus ? "focus" : ""} ${rail ? "rail" : ""} ${paper && askOpen && !SHOWCASE ? "assist-open" : ""}`} style={assistW === null ? undefined : ({ "--assist-user": `${assistW}px` } as CSSProperties)}>
      {dragging && (
        <div className="drop-overlay">
          <div><strong>PDF를 놓으면 추가합니다</strong><span>여러 개를 한 번에 놓아도 됩니다</span></div>
        </div>
      )}
      {rail ? (
      <aside className="sidebar rail" aria-label="내 논문 (접힘)">
        <button className="rail-btn" onClick={() => toggleRail(false)} title="논문 목록 펼치기" aria-label="논문 목록 펼치기">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 4l6 6-6 6" /></svg>
        </button>
        {!SHOWCASE && (
          <button className="rail-btn" onClick={() => toggleRail(false)} title="논문 추가 (목록을 펼칩니다)" aria-label="논문 추가">
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M4 10h12" /></svg>
          </button>
        )}
        <a className="rail-btn" href="/library" title="나만의 도서관" aria-label="나만의 도서관">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 3v14M8 3v14M12 4l3.5 13" /></svg>
        </a>
        <div className="rail-spines">
          {papers.map((entry, i) => {
            const title = entry.title_ko || entry.title;
            const active = entry.slug === slug;
            return (
              <button key={entry.slug} className={`rail-spine ${active ? "active" : ""} ${entry.analyzed ? "done" : ""}`} style={clothStyle(entry.slug, { "--i": i } as CSSProperties)} onClick={() => { setSlug(entry.slug); setTab("chapters"); }} title={title} aria-label={title} aria-current={active ? "true" : undefined}>
                <span>{title}</span>
              </button>
            );
          })}
        </div>
      </aside>
      ) : (
      <aside className="sidebar">
        <button className="small ghost rail-close" onClick={() => toggleRail(true)} title="왼쪽 열을 책등 줄로 접습니다">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M13 4l-6 6 6 6" /></svg>
          목록 접기
        </button>
        {!SHOWCASE && <section>
          <p className="section-label">논문 추가</p>
          <div className="add-panel">
            <input ref={fileRef} type="file" accept="application/pdf,.pdf" multiple hidden onChange={(e) => addFiles(e.target.files)} />
            <div className={`drop-zone ${dragging ? "over" : ""}`} onClick={() => fileRef.current?.click()} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") fileRef.current?.click(); }}>
              <strong>{busy === "add" ? "추가 중…" : "PDF를 여기로 끌어다 놓기"}</strong>
              <span>또는 눌러서 파일 선택 · 여러 개 가능</span>
            </div>
            <div className="row">
              <input type="text" placeholder="arXiv ID·PDF 주소 (여러 개는 쉼표로)" value={arxivInput} disabled={Boolean(busy)} onChange={(e) => setArxivInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addPaper("arxiv")} />
              <button className="small" disabled={Boolean(busy)} onClick={() => addPaper("arxiv")}>받기</button>
            </div>
            <div className="row">
              <input type="text" placeholder="이 컴퓨터의 PDF 경로 (여러 개는 ; 로)" value={pathInput} disabled={Boolean(busy)} onChange={(e) => setPathInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addPaper("path")} />
              <button className="small" disabled={Boolean(busy)} onClick={() => addPaper("path")}>열기</button>
            </div>
            <p className="hint">창 어디에 끌어다 놓아도 됩니다. 넣는 즉시 번역·핵심 분석·챕터 분석·그림 설명이 동시에 진행되고, 앞 섹션부터 차례로 채워집니다.</p>
          </div>
        </section>}

        <a className="button small library-link" href="/library"><span>나만의 도서관</span><small>서가·개념·검색</small></a>

        <section>
          <p className="section-label">내 논문 ({papers.length})</p>
          <div className="paper-list">
            {papers.map((entry) => (
              <button key={entry.slug} className={`paper-button ${entry.slug === slug ? "active" : ""}`} style={clothStyle(entry.slug)} onClick={() => { setSlug(entry.slug); setTab("chapters"); }}>
                <strong>{entry.title_ko || entry.title}</strong>
                <small>{entry.title_ko ? entry.title : <Meta items={[`${entry.pages}쪽`, fmtDate(entry.added_at)]} />}</small>
                <span className="badges">
                  {entry.pipelineRunning && <span className="badge warn">자동 처리 중</span>}
                  <span className={`badge ${entry.analyzed ? "on" : "warn"}`}>{entry.analyzed ? "분석 완료" : "분석 전"}</span>
                  {!SHOWCASE && <span className={`badge ${entry.translated > 0 ? "on" : ""}`}>번역 {entry.translated}/{entry.bodySections}</span>}
                  <span className={`badge ${entry.chaptersAnalyzed > 0 ? "on" : ""}`}>챕터 {entry.chaptersAnalyzed}</span>
                  {!SHOWCASE && <span className={`badge ${entry.qaCount > 0 ? "on" : ""}`}>질문 {entry.qaCount}</span>}
                </span>
              </button>
            ))}
            {papers.length === 0 && <p className="hint" style={{ color: "var(--muted)", fontSize: 14 }}>아직 논문이 없습니다.</p>}
          </div>
        </section>
      </aside>
      )}

      <main className="main">
        {!paper && (
          <div className="empty-cta">
            <h3>{slug ? "논문을 불러오는 중입니다." : "논문을 추가해 시작하세요."}</h3>
            <p>PDF를 올리거나 arXiv ID를 넣으면 섹션별 원문 → 한국어 번역 → 핵심 정리 → 챕터 분석 → 질의응답 순서로 공부할 수 있습니다.</p>
            {focus && <button className="small" onClick={toggleFocus}>사이드바 보이기</button>}
          </div>
        )}

        {paper && (
          <>
            <header className="topbar">
              <div className="topbar-row">
                <div className="title-block">
                  <span className="cloth-chip" style={clothStyle(paper.slug)} aria-hidden="true" />
                  <h1 title={paper.meta.title}>{paper.overview?.title_ko || paper.meta.title || paper.slug}</h1>
                  {paper.overview?.title_ko && <span className="sub sub-title">{paper.overview.title || paper.meta.title}</span>}
                  <Meta className="sub" items={[
                    `${paper.meta.pages}쪽`,
                    `${paper.sections.length}개 섹션`,
                    paper.meta.arxiv_id && <a href={arxivUrl(paper.meta.arxiv_id)} target="_blank" rel="noopener noreferrer" title="arXiv에서 원문 보기 (새 창)">arXiv {paper.meta.arxiv_id}</a>,
                  ]} />
                </div>
                <div className="top-actions">
                  {/* 논문 머리의 동작 (2026-12-07 F6): 읽기 상태와 인용 복사. 원문은 위 arXiv 번호를 누른다 */}
                  {!focus && !SHOWCASE && readState && (
                    <MoreMenu
                      align="left"
                      label={`읽기 상태: ${readState.status}${readState.status_by === "자동" ? " (질문 기록이나 메모가 있어 앱이 정함)" : ""}`}
                      trigger={<><i className={`read-dot s-${READ_STATUSES.indexOf(readState.status)}`} aria-hidden="true" />{readState.status}</>}
                      items={READ_STATUSES.map((s) => ({ label: s, checked: s === readState.status, onClick: () => void changeReadStatus(s) }))}
                    />
                  )}
                  {!focus && (
                    <MoreMenu
                      align="left"
                      label="인용 복사"
                      trigger="인용 복사"
                      items={[
                        { label: "BibTeX 복사", onClick: () => void copyCitation("bibtex"), title: "LaTeX에 붙여 넣는 형식. 저자는 앱에 없어 비워 둡니다" },
                        { label: "글로 복사", onClick: () => void copyCitation("text"), title: "제목, arXiv 번호, 연도, 주소. 저자는 앱에 없어 비워 둡니다" },
                      ]}
                    />
                  )}
                  <button className="small ghost" onClick={toggleFocus} title="사이드바와 목록을 접고 본문만 크게 봅니다">{focus ? "전체 보기" : "집중 모드"}</button>
                  {focus && !SHOWCASE && tab === "chapters" && paper.hasPdf !== false && (
                    <button
                      className={`small ${pdfBeside ? "teal" : "ghost"}`}
                      aria-pressed={pdfBeside}
                      disabled={view === "pdf"}
                      onClick={toggleFocusPdf}
                      title={view === "pdf" ? "'PDF + 번역' 보기는 늘 PDF를 함께 띄웁니다" : focusPdf ? "왼쪽 PDF를 내리고 본문만 봅니다" : "본문 왼쪽에 원본 PDF를 함께 띄웁니다. 대역·원문·번역·분석 어느 보기에서나 됩니다"}
                    >
                      PDF 함께 보기
                    </button>
                  )}
                  {/* 버튼 정리 (2026-12-07): 아직 안 한 일만 버튼으로 두고, 다시 하기와 삭제는 ⋯ 메뉴로. PDF는 'PDF' 탭과 섹션별 'PDF p.N'으로 연다. */}
                  {!focus && !SHOWCASE && (
                    <>
                      {(!paper.overview || busy === "analyze") && <button className="small" disabled={!canAct} onClick={() => analyze(false)}>{busy === "analyze" ? "분석 중" : "핵심 분석"}</button>}
                      {(translatedCount < bodySections.length || busy === "translate-all") && <button className="small" disabled={!canAct} onClick={translateAll}>{busy === "translate-all" ? `번역 ${progress?.done ?? 0}/${progress?.total ?? 0}` : `전체 번역 ${translatedCount}/${bodySections.length}`}</button>}
                      <MoreMenu label="이 논문 더 보기" items={[
                        paper.overview && { label: "핵심 다시 분석", onClick: () => analyze(true), disabled: !canAct },
                        { label: "Notion으로 보내기", onClick: () => { setTab("card"); window.setTimeout(() => document.getElementById("notion")?.scrollIntoView({ behavior: "smooth", block: "start" }), 300); }, title: "논문 개요, 내 메모·감상, 질문 기록을 Notion으로 보냅니다" },
                        { label: "논문 삭제", onClick: deletePaper, disabled: Boolean(busy), danger: true, title: "번역·분석·질문 기록까지 모두 지웁니다" },
                      ]} />
                    </>
                  )}
                </div>
              </div>
              <div className="topbar-row tabs-row">
                <nav className="tabs" aria-label="보기 전환">
                  {TAB_GROUPS.map((group) => {
                    const tabs = group.tabs.filter((key) => !SHOWCASE || !SHOWCASE_HIDDEN.includes(key));
                    if (tabs.length === 0) return null;
                    return (
                      <div key={group.label} className="tab-group" role="group" aria-label={group.label}>
                        <span className="tab-group-label" aria-hidden="true">{group.label}</span>
                        {tabs.map((key) => (
                          <button key={key} className={tab === key ? "active" : ""} onClick={() => setTab(key)}>{tabLabel(key)}</button>
                        ))}
                      </div>
                    );
                  })}
                </nav>
                {!SHOWCASE && (
                  <button className={`small ask-toggle ${askOpen ? "on" : ""}`} aria-pressed={askOpen} onClick={() => toggleAsk()} title="본문을 보면서 오른쪽에서 AI 튜터에게 묻습니다">질문 ({paper.qa.length})</button>
                )}
                <div className="topbar-right">
                  {pipe && pipeVisible && (
                    <span className={`pipeline-mini ${pipe.running ? "running" : "warn"}`} title={pipe.errors.join("\n") || (pipe.translate.current ? `번역: ${pipe.translate.current}` : "") + (pipe.chapters.current ? ` · 분석: ${pipe.chapters.current}` : "")}>
                      <span className="pipeline-bar"><span style={{ width: `${pipeTotal ? Math.round((pipeDone / pipeTotal) * 100) : 100}%` }} /></span>
                      {pipe.running ? "자동 처리" : pipe.interrupted ? "중단됨" : "오류 " + pipe.errors.length}
                      <Meta items={[`번역 ${pipe.translate.done}/${pipe.translate.total}`, `분석 ${pipe.chapters.done}/${pipe.chapters.total}`, pipe.figures && `그림 ${pipe.figures.done}/${pipe.figures.total}`]} />
                      {!pipe.running && <button className="small ghost" disabled={!canAct} onClick={resumePipeline}>이어서</button>}
                    </span>
                  )}
                  {(statusKind !== "ready" || !pipeVisible) && <span className={`status ${statusKind}`}>{status}</span>}
                </div>
              </div>
              {progress && <div className="progress"><span style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }} /></div>}
            </header>
            {/* 시작이 무겁다(8-3의 10번): 처리가 다 끝나기를 기다리지 않아도 된다는 점을 본문 위에서 알린다 (2026-12-07 D8) */}
            {pipe?.running && (
              <p className="pipeline-note" role="status">
                자동 처리 중입니다 (번역 {pipe.translate.done}/{pipe.translate.total}). 번역이 끝난 섹션부터 바로 읽을 수 있고, 나머지는 끝나는 대로 채워집니다.
              </p>
            )}

            {tab === "overview" && (
              !paper.overview ? (
                <section className="panel">
                  <div className="empty-cta">
                    <h3>{pipelineRunning ? "핵심 분석을 만드는 중입니다." : "아직 핵심 분석이 없습니다."}</h3>
                    <p>{pipelineRunning ? "보통 2~5분 걸리며 끝나면 자동으로 나타납니다. 그동안 본문을 읽거나 질문할 수 있습니다." : "논문을 넣으면 자동으로 만들어집니다. 만들어지지 않았다면 \"이어서\" 또는 \"핵심 분석\"을 누르세요."}</p>
                    {paper.status.last_error && <p style={{ color: "var(--red)" }}>마지막 오류: {paper.status.last_error}</p>}
                    {!pipelineRunning && <button className="primary" disabled={!canAct} onClick={() => analyze()}>{busy === "analyze" ? "분석 중" : "핵심 분석 시작"}</button>}
                  </div>
                </section>
              ) : (
                <>
                  <section className="panel accent">
                    <p className="eyebrow">한 줄 요약</p>
                    <p className="one-line">{paper.overview.one_line}</p>
                  </section>
                  <section className="panel">
                    <h3>핵심 포인트</h3>
                    <ol className="list-tight">{paper.overview.tldr.map((t, i) => <li key={i}><Markdown text={t} />{srcChip(t)}</li>)}</ol>
                  </section>
                  <div className="grid-2">
                    <section className="panel"><h3>풀려는 문제</h3><Markdown text={paper.overview.problem} />{srcChip(paper.overview.problem)}</section>
                    <section className="panel"><h3>제안 방법</h3><Markdown text={paper.overview.method} />{srcChip(paper.overview.method)}</section>
                    <section className="panel"><h3>주요 결과</h3><Markdown text={paper.overview.results} />{srcChip(paper.overview.results)}</section>
                    <section className="panel"><h3>왜 중요한가</h3><Markdown text={paper.overview.why_it_matters} />{srcChip(paper.overview.why_it_matters)}</section>
                    <section className="panel"><h3>기여</h3><ul className="list-tight">{paper.overview.contributions.map((t, i) => <li key={i}>{t} {srcChip(t)}</li>)}</ul></section>
                    <section className="panel"><h3>한계·열린 문제</h3><ul className="list-tight">{paper.overview.limitations.map((t, i) => <li key={i}>{t} {srcChip(t)}</li>)}</ul></section>
                    <section className="panel"><h3>읽기 전에 알아둘 것</h3><ul className="list-tight">{paper.overview.prerequisites.map((t, i) => <li key={i}>{t}</li>)}</ul></section>
                    <section className="panel"><h3>읽는 순서 팁</h3><p>{paper.overview.reading_tip}</p></section>
                  </div>
                  <section className="panel">
                    <h3>챕터별 요약 — 누르면 본문 탭으로 이동</h3>
                    <div className="chapter-cards">
                      {paper.overview.chapters.map((c) => {
                        const s = paper.sections.find((x) => x.id === c.id);
                        return (
                          <div key={c.id} className="chapter-card" onClick={() => { setSectionId(c.id); setTab("chapters"); }}>
                            <span className="num">{s?.label.split(" ")[0] || c.id}</span>
                            <div>
                              <strong>{c.title_ko}</strong>{s && <span style={{ color: "var(--muted)", fontSize: 14 }}> · {s.title}</span>}
                              <p>{c.summary}</p>
                            </div>
                            <span className={`badge ${IMPORTANCE_CLASS[c.importance] || ""}`}>{c.importance}</span>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                </>
              )
            )}

            {tab === "briefing" && (
              !paper.overview ? (
                <section className="panel">
                  <div className="empty-cta">
                    <h3>브리핑은 핵심 분석으로 만듭니다.</h3>
                    <p>{pipelineRunning ? "핵심 분석이 끝나면 여기서 슬라이드로 넘겨 보거나 소리로 들을 수 있습니다." : "개요 탭에서 핵심 분석을 먼저 만들어 주세요. 브리핑은 AI를 새로 부르지 않습니다."}</p>
                  </div>
                </section>
              ) : (
                <Briefing key={paper.slug} paper={paper} onOpenSection={(id) => { setSectionId(id); setTab("chapters"); }} />
              )
            )}

            {tab === "chapters" && (
              <div className={`chapters-layout ${focus ? "focus" : ""} ${pdfBeside ? "pdf-mode" : ""}`}>
                {!focus && !pdfBeside && (
                  <div className="section-list">
                    {paper.sections.map((s) => {
                      const info = paper.overview?.chapters.find((c) => c.id === s.id);
                      return (
                        <button key={s.id} className={`section-item l${Math.min(s.level, 3)} ${s.id === sectionId ? "active" : ""}`} onClick={() => setSectionId(s.id)}>
                          <span>{s.label}</span>
                          {info && <span className="ko-title">{info.title_ko}</span>}
                          <small><Meta items={[KIND_LABEL[s.kind] || s.kind, `p.${s.page_start}`, `${s.words}단어`, s.ko && "번역", s.analysis && "분석"]} /></small>
                        </button>
                      );
                    })}
                  </div>
                )}
                <section className="panel reading">
                  {section && (
                    <>
                      <div className="section-head">
                        <div className="section-nav">
                          <button className="small ghost" disabled={sectionIndex <= 0} onClick={() => gotoSection(-1)} title="이전 섹션">◀</button>
                          <select value={sectionId} onChange={(e) => setSectionId(e.target.value)} aria-label="섹션 선택">
                            {paper.sections.map((s) => {
                              const info = paper.overview?.chapters.find((c) => c.id === s.id);
                              return <option key={s.id} value={s.id}>{" ".repeat(Math.max(0, (s.level - 1) * 2))}{s.label}{info ? ` — ${info.title_ko}` : ""}</option>;
                            })}
                          </select>
                          <button className="small ghost" disabled={sectionIndex < 0 || sectionIndex >= paper.sections.length - 1} onClick={() => gotoSection(1)} title="다음 섹션">▶</button>
                        </div>
                        <div className="view-toggle">
                          {!SHOWCASE && paper.hasPdf !== false && <button className={view === "pdf" ? "active" : ""} onClick={() => chooseView("pdf")} title="원본 PDF와 번역을 나란히">PDF + 번역</button>}
                          {!SHOWCASE && <button className={view === "parallel" ? "active" : ""} disabled={!section.ko} onClick={() => chooseView("parallel")} title={section.ko ? "원문과 번역을 나란히" : "번역이 아직 없습니다"}>대역</button>}
                          {!SHOWCASE && <button className={view === "original" ? "active" : ""} onClick={() => chooseView("original")}>원문</button>}
                          {!SHOWCASE && <button className={view === "ko" ? "active" : ""} disabled={!section.ko} onClick={() => chooseView("ko")}>번역</button>}
                          <button className={view === "analysis" ? "active" : ""} disabled={!section.analysis} onClick={() => chooseView("analysis")}>분석</button>
                        </div>
                      </div>
                      <div className="section-meta">
                        <Meta items={[section.label, chapterInfo?.title_ko, chapterInfo && `중요도 ${chapterInfo.importance}`, KIND_LABEL[section.kind] || section.kind, `p.${section.page_start}`]} />
                        <span className="section-actions">
                          {!SHOWCASE && section.kind !== "references" && (!section.ko || busy === "translate") && <button className="small ghost" disabled={!canAct} onClick={() => translate(section.id, false)}>{busy === "translate" ? "번역 중" : "번역"}</button>}
                          {!SHOWCASE && (!section.analysis || busy === "chapter") && <button className="small ghost" disabled={!canAct} onClick={() => analyzeChapter(section.id, false)}>{busy === "chapter" ? "분석 중" : "분석"}</button>}
                          {!SHOWCASE && sectionFigures.length > 0 && <button className={`small ${figOpen ? "teal" : "ghost"}`} onClick={toggleFig} title="이 절의 그림·표와 설명을 본문 옆에 보여줍니다">그림·표 {sectionFigures.length}</button>}
                          {hlAble && view !== "analysis" && <button className={`small ${hlOn ? "teal" : "ghost"}`} aria-pressed={hlOn} onClick={toggleHl} title={hlOn ? "칠한 핵심 문장(문제·방법·결과)을 지웁니다" : "핵심 문장(문제·방법·결과)을 색으로 옅게 칠합니다"}>핵심 문장</button>}
                          {!SHOWCASE && <button className="small ghost" onMouseDown={(e) => e.preventDefault()} onClick={askHere} title="문장을 드래그해 고른 뒤 누르면 그 문장을, 고르지 않으면 이 섹션을 묻습니다">질문</button>}
                          {pdfHref(paper.slug, paper.meta.arxiv_id) && <a className="button small ghost" href={pdfHref(paper.slug, paper.meta.arxiv_id, section.page_start)} target="_blank" rel="noreferrer">PDF p.{section.page_start}</a>}
                          {!SHOWCASE && <MoreMenu label="이 섹션 더 보기" items={[
                            section.kind !== "references" && section.ko && { label: "이 섹션 다시 번역", onClick: () => translate(section.id, true), disabled: !canAct },
                            section.analysis && { label: "이 섹션 다시 분석", onClick: () => analyzeChapter(section.id, true), disabled: !canAct },
                          ]} />}
                        </span>
                      </div>
                      {chapterInfo?.summary && view !== "analysis" && !pdfBeside && <p className="section-summary">{chapterInfo.summary}</p>}
                      {hlOn && view !== "analysis" && !pdfBeside && <HlLegend map={hlShown} />}
                      {(() => {
                        // 대역·원문·번역·분석 본문. PDF를 함께 띄울 때는 오른쪽 칸에, 아니면 넓게 보여준다.
                        const textViews = (
                          <>
                            {view === "parallel" && section.ko && <ParallelView original={section.text} ko={section.ko} onFigure={jumpToFigure} cites={citesOn} hlEn={hlEn} hlKo={hlKo} />}
                            {view === "original" && (
                              <>
                                {!SHOWCASE && !section.ko && section.kind !== "references" && <p className="inline-note">{pipelineRunning ? "번역이 자동으로 진행 중입니다. 완료되면 대역 보기로 바뀝니다." : "아직 번역이 없습니다. \"번역\"을 누르면 1~4분 뒤 대역으로 볼 수 있습니다."}</p>}
                                <OriginalText text={section.text} onFigure={jumpToFigure} cites={citesOn} highlights={hlEn} />
                              </>
                            )}
                            {view === "ko" && section.ko && <div data-hl-side="ko"><Markdown text={section.ko} cites={citesOn} highlights={hlKo} /></div>}
                            {view === "analysis" && section.analysis && <Markdown text={section.analysis} />}
                          </>
                        );
                        if (!pdfBeside) return (
                          <div className={`reading-body ${figOpen && sectionFigures.length > 0 ? "with-figures" : ""}`}>
                            <div className="reading-text">{textViews}</div>
                            {figOpen && sectionFigures.length > 0 && (
                              <aside className="figure-panel">
                                <div className="figure-panel-head">
                                  <strong>이 절의 그림·표 ({sectionFigures.length})</strong>
                                  <button className="small ghost" onClick={toggleFig}>닫기</button>
                                </div>
                                {sectionFigures.map((fig) => (
                                  <FigureCard key={fig.id} slug={paper.slug} fig={fig} active={fig.id === activeFig} canAct={canAct} busy={busy === "figure"} onExplain={explainFigure} />
                                ))}
                              </aside>
                            )}
                          </div>
                        );
                        const pages = sectionPages(section);
                        const shownPage = pdfSeen || pdfJump.page || section.page_start || 1;
                        return (
                          <div className={`pdf-split ${splitDrag ? "dragging" : ""}`} ref={splitRef} style={{ "--pdf-w": `${pdfW}%` } as CSSProperties}>
                            <div className="pdf-pane">
                              {pages.length > 1 && (
                                <div className="pdf-pages" role="group" aria-label="이 섹션의 PDF 쪽">
                                  {pages.map((n) => (
                                    <button key={n} className={`small ${n === shownPage ? "teal" : "ghost"}`} aria-pressed={n === shownPage} onClick={() => setPdfJump((j) => ({ page: n, seq: j.seq + 1 }))}>p.{n}</button>
                                  ))}
                                </div>
                              )}
                              <PdfPages slug={paper.slug} jumpTo={pdfJump.page || section.page_start || 1} jumpKey={`${section.id}:${pdfJump.seq}`} onPage={setPdfSeen} />
                            </div>
                            <div
                              className="split-handle"
                              role="separator"
                              aria-orientation="vertical"
                              aria-label="PDF와 본문 칸 너비 조절"
                              aria-valuemin={30}
                              aria-valuemax={75}
                              aria-valuenow={Math.round(pdfW)}
                              tabIndex={0}
                              title="끌어서 너비 조절 · 두 번 누르면 처음 너비"
                              onPointerDown={startSplitDrag}
                              onDoubleClick={() => nudgeSplit(null)}
                              onKeyDown={(e) => {
                                if (e.key === "ArrowLeft") { e.preventDefault(); nudgeSplit(-2); }
                                else if (e.key === "ArrowRight") { e.preventDefault(); nudgeSplit(2); }
                              }}
                            />
                            <div className="ko-pane reading-text" key={`${section.id}:${view}`}>
                              {chapterInfo?.summary && view !== "analysis" && <p className="section-summary">{chapterInfo.summary}</p>}
                              {hlOn && view !== "analysis" && <HlLegend map={hlShown} />}
                              {view !== "pdf" ? textViews : section.ko ? (
                                <div data-hl-side="ko"><Markdown text={section.ko} cites={citesOn} highlights={hlKo} /></div>
                              ) : (
                                <>
                                  {section.kind !== "references" && <p className="inline-note">{pipelineRunning ? "번역이 자동으로 진행 중입니다. 끝나면 이 칸에 번역이 나옵니다." : "아직 번역이 없습니다. \"번역\"을 누르면 1~4분 뒤 이 칸에 나옵니다."}</p>}
                                  <OriginalText text={section.text} onFigure={jumpToFigure} cites={citesOn} highlights={hlEn} />
                                </>
                              )}
                              {figOpen && sectionFigures.length > 0 && (
                                <div className="figure-panel inline">
                                  <div className="figure-panel-head">
                                    <strong>이 절의 그림·표 ({sectionFigures.length})</strong>
                                    <button className="small ghost" onClick={toggleFig}>닫기</button>
                                  </div>
                                  {sectionFigures.map((fig) => (
                                    <FigureCard key={fig.id} slug={paper.slug} fig={fig} active={fig.id === activeFig} canAct={canAct} busy={busy === "figure"} onExplain={explainFigure} />
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </>
                  )}
                </section>
              </div>
            )}

            {tab === "figures" && (
              <section className="panel">
                <div className="section-head">
                  <h3 style={{ margin: 0 }}>그림·표 {paper.figures.length}개</h3>
                  <span className="section-actions">
                    <button className="small ghost" disabled={Boolean(busy)} onClick={reextractFigures}>다시 잘라내기</button>
                  </span>
                </div>
                {paper.figures.length === 0 ? (
                  <div className="empty-cta"><p>캡션("Figure 1:", "Table 2:")을 찾지 못했습니다. 그림이 없는 논문이거나 캡션 양식이 다른 경우입니다. "다시 잘라내기"를 눌러볼 수 있습니다.</p></div>
                ) : (
                  <div className="figure-gallery">
                    {paper.figures.map((fig) => (
                      <div key={fig.id}>
                        <FigureCard slug={paper.slug} fig={fig} active={fig.id === activeFig} canAct={canAct} busy={busy === "figure"} onExplain={explainFigure} />
                        <p className="figure-sections">
                          관련 섹션: {fig.sections.length === 0 ? "없음" : fig.sections.map((id) => {
                            const sec = paper.sections.find((x) => x.id === id);
                            return sec ? <button key={id} className="fig-link" onClick={() => { setSectionId(id); setTab("chapters"); setFigOpen(true); writePref("pt.fig", true); setActiveFig(fig.id); }}>{sec.label}</button> : null;
                          })}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {tab === "glossary" && (
              !paper.overview ? (
                <section className="panel"><div className="empty-cta"><p>용어와 퀴즈는 핵심 분석 뒤에 생깁니다.</p></div></section>
              ) : (
                <div className="grid-2">
                  <section className="panel">
                    <h3>용어 사전 ({paper.overview.glossary.length})</h3>
                    <input type="text" placeholder="용어 검색" value={glossaryQuery} onChange={(e) => setGlossaryQuery(e.target.value)} style={{ marginBottom: 10 }} />
                    <table className="glossary-table">
                      <thead><tr><th>용어</th><th>한국어</th><th>이 논문에서의 뜻</th></tr></thead>
                      <tbody>
                        {glossary.map((g, i) => <tr key={i}><td><strong>{g.term}</strong></td><td>{g.ko}</td><td>{g.definition}</td></tr>)}
                      </tbody>
                    </table>
                  </section>
                  <section className="panel">
                    <h3>이해 확인 퀴즈 ({paper.overview.quiz.length})</h3>
                    <div className="quiz-list">
                      {paper.overview.quiz.map((q, i) => (
                        <details key={i} className="quiz-item">
                          <summary>Q{i + 1}. {q.q}</summary>
                          <p>{q.a}</p>
                        </details>
                      ))}
                    </div>
                  </section>
                </div>
              )
            )}

            {tab === "diagram" && <PaperDiagrams key={paper.slug} slug={paper.slug} canAct={canAct} />}
            {tab === "card" && (
              <div className="card-stack">
                <PaperCard key={paper.slug} slug={paper.slug} />
                <MyHighlights
                  items={marks.items}
                  sections={hlSections}
                  onJump={jumpToHighlight}
                  onRemove={async (id) => { const err = await marks.remove([id]); if (err) say(err, "warn"); }}
                  onRecolor={async (id, c) => { const err = await marks.recolor(id, c); if (err) say(err, "warn"); }}
                />
              </div>
            )}
            {tab === "sketch" && <SketchPad key={paper.slug} slug={paper.slug} highlights={marks.items} sections={hlSections} say={say} />}

            {tab === "pdf" && !SHOWCASE && (
              <iframe className="pdf-frame" title="원본 PDF" src={`/api/papers/${paper.slug}/pdf#page=${section?.page_start || 1}`} />
            )}
            {tab === "pdf" && SHOWCASE && (
              <p className="inline-note">
                공개 보기판에는 PDF를 싣지 않았습니다.{" "}
                {paper.meta.arxiv_id ? <a href={pdfHref(paper.slug, paper.meta.arxiv_id, section?.page_start || 1)} target="_blank" rel="noreferrer">arXiv에서 원문 PDF 열기</a> : "원문은 출판처에서 확인해 주세요."}
              </p>
            )}
          </>
        )}
      </main>
      {paper && !SHOWCASE && askOpen && (
        <aside className="assist" aria-label="AI 튜터">
          <div
            className="assist-resize"
            role="separator"
            aria-orientation="vertical"
            aria-label="AI 튜터 칸 너비 조절"
            aria-valuenow={assistW ?? undefined}
            tabIndex={0}
            title="끌어서 너비 조절 · 두 번 누르면 처음 너비"
            onPointerDown={startAssistDrag}
            onDoubleClick={() => setAssistWidth(null)}
            onKeyDown={nudgeAssist}
          />
          <div className="assist-head">
            <strong>AI 튜터</strong>
            <div className="assist-tools">
              <button className="ghost small" disabled={Boolean(busy) || paper.qa.length === 0} onClick={clearQa}>새 대화</button>
              <Popover label="설정" title="AI 튜터 설정">
                <label className="popover-check"><input type="checkbox" checked={followUp} onChange={(e) => setFollowUp(e.target.checked)} /> 답변 끝에 확인 질문 받기</label>
                {model && <p className="popover-note">기본 모델: {model}</p>}
                {engines.length > 0 && (
                  <label className="popover-field">
                    답할 엔진
                    <select value={engine} disabled={Boolean(busy)} onChange={(e) => { setEngine(e.target.value); writePref("pt.engine", e.target.value); }}>
                      <option value="">Claude (기본)</option>
                      {engines.map((e) => (
                        <option key={e.name} value={e.name} disabled={!e.installed}>{ENGINE_LABEL[e.name] || e.name} (플랫폼){e.installed ? "" : " — 설치 안 됨"}</option>
                      ))}
                    </select>
                  </label>
                )}
                {engine && <p className="popover-note">나만의 에이전트 플랫폼의 엔진이 답합니다. 논문 폴더 안에서 읽고 찾기만 하며, 매번 새 대화로 시작해 최근 대화 요약을 함께 보냅니다.{engine === "gemini" ? " 사용량은 Gemini API 키의 계정에 잡힙니다." : ""}</p>}
              </Popover>
              <button className="ghost small assist-close" onClick={() => toggleAsk(false)} aria-label="AI 튜터 닫기" title="닫기">×</button>
            </div>
          </div>
          <div
            className="chat assist-chat"
            ref={chatBoxRef}
            onScroll={(e) => {
              const el = e.currentTarget;
              stickBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
            }}
          >
            {paper.qa.length === 0 && !pendingQuestion && (
              <div className="starter">
                <p className="starter-lead">이렇게 시작해 보세요. 누르면 바로 묻습니다.</p>
                <div className="starter-cards">
                  {[
                    { label: "한 문단으로 요약", q: "이 논문이 무엇을 했는지 한 문단으로 쉽게 요약해 줘.", scope: "paper" as const },
                    { label: "이 섹션 쉽게 풀기", q: `"${section?.label || "지금 섹션"}" 섹션을 처음 읽는 사람에게 설명하듯 풀어 줘.`, scope: "section" as const, off: !section },
                    { label: "핵심 방법 단계별로", q: "핵심 방법을 입력부터 출력까지 단계별로 설명해 줘.", scope: "paper" as const },
                    { label: "가정과 한계", q: "이 논문의 가정 중 현실에서 깨지기 쉬운 건?", scope: "paper" as const }
                  ].map((card) => (
                    <button key={card.label} className="starter-card" disabled={!canAct || card.off} onClick={() => ask(card.q, { scope: card.scope })}>
                      <strong>{card.label}</strong>
                      <span>{card.q}</span>
                    </button>
                  ))}
                </div>
                <p className="starter-note">튜터는 원문을 다시 읽고 근거 위치를 붙여 답합니다. 같은 논문에서는 이전 대화를 기억합니다. 입력칸에 @를 쓰면 내 서재의 다른 논문과 비교해 물을 수 있습니다.</p>
              </div>
            )}
            {paper.qa.map((turn) => (
              <div key={turn.id} className="turn">
                <div className="bubble q">
                  {turn.selection && <em style={{ display: "block", fontWeight: 500, color: "#4c5a73", marginBottom: 6 }}>"{turn.selection.slice(0, 200)}{turn.selection.length > 200 ? "…" : ""}"</em>}
                  {turn.question}
                  {turn.sectionId && <small>범위: {paper.sections.find((s) => s.id === turn.sectionId)?.label || turn.sectionId}</small>}
                  {turn.refs?.length ? <small>함께 본 논문: {turn.refs.map((r) => `@${refTitle(r)}`).join(", ")}</small> : null}
                </div>
                <div className="bubble a">
                  <Markdown text={turn.answer} />
                  <div className="meta" title={turn.model ? `답한 모델: ${turn.model}` : undefined}><Meta items={[fmtDate(turn.ts), fmtDuration(turn.durationMs), turn.model?.endsWith("(플랫폼)") && `${ENGINE_LABEL[turn.model.split(" ")[0]] || turn.model.split(" ")[0]} (플랫폼)`]} /></div>
                </div>
              </div>
            ))}
            {pendingQuestion && (
              <div className="turn">
                <div className="bubble q">{pendingQuestion}</div>
                {draft ? (
                  <div className="bubble a streaming" aria-live="polite">
                    <Markdown text={draft} />
                    <div className="meta">{draftNote || "쓰는 중…"}</div>
                  </div>
                ) : (
                  <div className="bubble a thinking">{draftNote || "원문을 확인하며 답을 쓰는 중…"}</div>
                )}
              </div>
            )}
          </div>
          {selection && (
            <div className="quote-box">
              <span><strong>선택한 문장:</strong> {selection}</span>
              <button className="ghost small" onClick={() => setSelection("")}>지우기</button>
            </div>
          )}
          <div className="ask-input">
            <select value={scope} onChange={(e) => setScope(e.target.value as "paper" | "section")}>
              <option value="paper">범위: 논문 전체</option>
              <option value="section">범위: {section ? section.label : "현재 섹션"}</option>
            </select>
            {(refs.length > 0 || papers.length > 1) && (
              <div className="ref-chips">
                {refs.map((r) => (
                  <span key={r} className="ref-chip" title={refTitle(r)}>
                    <span>@{refTitle(r)}</span>
                    <button className="ref-chip-x" onClick={() => setRefs((all) => all.filter((x) => x !== r))} aria-label={`${refTitle(r)} 빼기`}>×</button>
                  </span>
                ))}
                {refs.length < 3 && papers.length > 1 && (
                  <button className="ghost small ref-add" disabled={Boolean(busy)} onMouseDown={(e) => e.preventDefault()} onClick={startMention} title="내 서재의 다른 논문을 불러와 비교해 묻습니다 (많아야 3편)">+ 다른 논문</button>
                )}
              </div>
            )}
            <div className="ask-box">
              <textarea
                ref={askBoxRef}
                rows={3}
                placeholder={selection ? "선택한 문장에 대해 궁금한 점 (비워두고 보내면 문장 설명을 요청합니다)" : "질문을 입력하세요. @로 다른 논문 불러오기, Ctrl+Enter로 보내기"}
                value={question}
                disabled={Boolean(busy)}
                onChange={onAskInput}
                onKeyDown={onAskKey}
                onBlur={() => setMention(null)}
                role="combobox"
                aria-expanded={Boolean(mention && mentionHits.length)}
                aria-controls="mention-list"
                aria-autocomplete="list"
              />
              {mention && (
                <ul className="mention-list" id="mention-list" role="listbox" aria-label="내 서재의 다른 논문">
                  {mentionHits.length === 0 ? (
                    <li className="mention-empty">맞는 논문이 없습니다</li>
                  ) : (
                    mentionHits.map((p, i) => (
                      <li
                        key={p.slug}
                        role="option"
                        aria-selected={i === Math.min(mention.active, mentionHits.length - 1)}
                        className={i === Math.min(mention.active, mentionHits.length - 1) ? "active" : ""}
                        onMouseDown={(e) => e.preventDefault()}
                        onMouseEnter={() => setMention({ ...mention, active: i })}
                        onClick={() => pickRef(p.slug)}
                      >
                        <strong>{p.title_ko || p.title || p.slug}</strong>
                        {p.title_ko && p.title && <small>{p.title}</small>}
                      </li>
                    ))
                  )}
                </ul>
              )}
            </div>
            <div className="row">
              <small>{apiReady ? "같은 논문의 앞선 대화를 이어서 답합니다" : "AI 튜터에 연결되지 않아 질문할 수 없습니다"}</small>
              {busy === "ask" ? (
                <button className="ghost" onClick={stopAsk} title="답 쓰기를 멈춥니다. 멈춘 답은 기록에 남지 않습니다.">멈추기</button>
              ) : (
                <button className="primary" disabled={!canAct || (!question.trim() && !selection)} onClick={() => ask(question.trim() || "이 문장을 쉽게 설명해줘. 각 용어도 풀어줘.")}>질문</button>
              )}
            </div>
          </div>
        </aside>
      )}
    </div>
    {paper?.references?.length ? (
      <CiteCard
        refs={paper.references}
        onOpenAll={() => {
          const refSec = paper.sections.find((s) => s.kind === "references");
          if (refSec) { setSectionId(refSec.id); setTab("chapters"); }
        }}
      />
    ) : null}
    {selAsk && (
      <div
        className={`sel-ask ${selAsk.above ? "above" : ""} ${selTool ? "has-out" : ""}`}
        role="dialog"
        aria-label="고른 문장으로 질문하기"
        style={{ left: selAsk.x, top: selAsk.y }}
        onMouseDown={(e) => e.preventDefault()}
      >
        <div className="sel-ask-row">
          <span>이 부분을 질문할까요?</span>
          <button className="small primary" onClick={() => captureSelection(selAsk.text)}>질문하기</button>
          <button className="small ghost" onClick={dismissSelAsk}>아니요</button>
        </div>
        <div className="sel-tools" role="group" aria-label="고른 글로 바로 하기">
          <button className={`small ghost ${selTool?.mode === "explain" ? "on" : ""}`} disabled={!apiReady} title={apiReady ? "고른 글을 그 자리에서 쉽게 풀어 줍니다" : "AI 튜터에 연결되지 않았습니다"} onClick={() => runSelTool("explain")}>설명</button>
          {!mostlyHangul(selAsk.text) && (
            <button className={`small ghost ${selTool?.mode === "translate" ? "on" : ""}`} disabled={!apiReady} title={apiReady ? "고른 글만 한국어로 옮깁니다" : "AI 튜터에 연결되지 않았습니다"} onClick={() => runSelTool("translate")}>번역</button>
          )}
          <button className={`small ghost ${selTool?.mode === "saved" ? "on" : ""}`} title="고른 글을 내 카드 메모 끝에 인용으로 붙입니다" onClick={saveSelToCard}>카드에 저장</button>
        </div>
        <div className="sel-hl" role="group" aria-label="형광펜">
          <span className="sel-hl-label">형광펜</span>
          {HL_COLORS.map((c) => (
            <button
              key={c}
              className={`hl-swatch hl-${c}`}
              aria-label={`${HL_COLOR_LABEL[c]} 형광펜으로 칠하기`}
              title={`${HL_COLOR_LABEL[c]} 형광펜`}
              disabled={!selHl?.side || !marks.canPaint}
              onClick={() => paintSelection(c)}
            />
          ))}
          {!!selHl?.overlap.length && (
            <button className="small ghost" onClick={unpaintSelection}>형광펜 지우기</button>
          )}
          {!marks.canPaint ? (
            <small className="sel-hl-note">이 브라우저는 형광펜을 보여 주지 못합니다. 최신 Chrome·Edge에서 써 주세요.</small>
          ) : !selHl?.side ? (
            <small className="sel-hl-note">원문·번역 칸 한쪽 안에서 고르면 칠할 수 있습니다.</small>
          ) : null}
        </div>
        {selTool && (
          <div className="sel-tool-out" aria-live="polite">
            {selTool.error ? (
              <p className="sel-tool-err">{selTool.error}</p>
            ) : selTool.mode === "saved" ? (
              selTool.done ? (
                <p className="sel-tool-saved">
                  내 카드 메모 끝에 붙였습니다.
                  <button className="small ghost" onClick={() => { window.getSelection()?.removeAllRanges(); setTab("card"); }}>내 카드 열기</button>
                </p>
              ) : (
                <p className="sel-tool-wait">저장하는 중…</p>
              )
            ) : selTool.out ? (
              <Markdown text={selTool.out} />
            ) : (
              <p className="sel-tool-wait">{selTool.mode === "explain" ? "설명을 쓰는 중…" : "번역하는 중…"}</p>
            )}
            {selTool.mode !== "saved" && selTool.done && !selTool.error && (
              <div className="sel-tool-foot">
                <small>질문 기록에는 남지 않습니다.</small>
                <button className="small ghost" onClick={copySelTool}>복사</button>
              </div>
            )}
          </div>
        )}
      </div>
    )}
    </>
  );
}
