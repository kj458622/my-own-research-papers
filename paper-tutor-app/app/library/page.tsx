"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MouseEvent } from "react";
import AppBar, { type AppScreen } from "@/components/AppBar";
import Markdown from "@/components/Markdown";
import Mermaid from "@/components/Mermaid";
import Meta from "@/components/Meta";
import MoreMenu from "@/components/MoreMenu";
import Growth, { growthStage } from "@/components/Growth";
import { clothStyle } from "@/components/cloth";
import { SHOWCASE } from "@/lib/showcase";

type Status = "읽을 것" | "읽는 중" | "끝";
const STATUSES: Status[] = ["읽을 것", "읽는 중", "끝"];
type Card = { shelf: string; tags: string[]; status: Status; memo: string; review: string; updated_at: string; status_by?: "나" | "자동" };
type Paper = { slug: string; title: string; title_ko?: string; pages: number; arxiv_id: string; added_at: string; analyzed: boolean; card: Card; ingested: string | null; duplicateOf: string | null; one_line?: string };
type Synthesis = { text: string; generated_at: string; model?: string; basis: string[]; checked: boolean };
type Concept = { slug: string; term: string; aliases: string[]; ko: string[]; papers: { slug: string; title: string; ko: string; definition: string }[]; synthesis?: Synthesis; stale: boolean };
type LinkT = { id: string; a: string; b: string; note: string; by: "나" | "제안"; approved: boolean; created_at: string };
type State = {
  shelves: string[]; links: LinkT[]; savedQueries: { id: string; q: string }[]; synonyms: { id: string; into: string; terms: string[] }[];
  comparisons: { slug: string; title: string; papers: string[]; generated_at: string; checked: boolean }[]; answers: { slug: string; question: string }[];
};
type Issue = { kind: string; level: "높음" | "중간" | "낮음"; text: string; targets?: string[]; action?: { type: string; payload: Record<string, unknown> } };
type Snapshot = {
  state: State; papers: Paper[]; concepts: Concept[]; shelves: string[];
  next: { slug: string; title: string; score: number; reasons: string[] }[];
  suggestions: { a: string; b: string; aTitle: string; bTitle: string; shared: string[] }[];
  relations: string; lint: { ran_at: string; issues: Issue[]; ai?: { ran_at: string; found: number } } | null;
  qa: { id: string; ts: string; question: string; answer: string; model?: string; durationMs?: number; saved?: string }[];
  log: string; rules: string;
};
type Hit = { type: "논문" | "개념"; slug: string; title: string; where: string[]; snippet: string };
type Plan = { slug: string; title: string; ok: boolean; reason?: string; duplicateOf: string | null; changes: { kind: string; page: string; note: string }[]; more: number };
type ArxivHit = { id: string; title: string; summary: string; authors: string[]; published: string; categories: string[]; inLibrary: string | null };
type Tab = "shelf" | "concepts" | "compare" | "ask" | "lint" | "map" | "find" | "log";
const ALL_TABS: [Tab, string][] = [["shelf", "서가"], ["concepts", "개념"], ["compare", "비교"], ["ask", "묻기"], ["lint", "점검"], ["map", "관계도"], ["find", "논문 찾기"], ["log", "기록·규칙"]];
// 공개 보기판은 읽기만 하는 탭만 둔다 (묻기·점검·논문 찾기·비교 쓰기·기록은 내 컴퓨터에서만).
const TABS = SHOWCASE ? ALL_TABS.filter(([key]) => key === "shelf" || key === "concepts" || key === "map") : ALL_TABS;
// 탭 줄 정리 (2026-12-07 D5): 자주 쓰는 다섯 개만 줄에 두고, 점검·기록·규칙은 메뉴로 접는다.
// '논문 찾기'는 맨 위 메뉴에 있으므로 탭 줄에서 뺀다. 주소(?tab=find·lint·log)로 여는 길은 그대로다.
const MORE_KEYS: Tab[] = ["lint", "log"];
const ROW_TABS = TABS.filter(([key]) => key !== "find" && !MORE_KEYS.includes(key));
const MORE_TABS = TABS.filter(([key]) => MORE_KEYS.includes(key));
const LEVEL_CLASS = { 높음: "warn", 중간: "kind", 낮음: "" } as const;

/** 개념·비교 페이지의 상태. 새싹 = AI 초안, 나무 = 확인함, 시든 잎 = 다시 볼 것. */
function draftLabel(checked: boolean, stale?: boolean) {
  return stale ? "다시 볼 것" : checked ? "확인함" : "AI 초안";
}

function DraftBadge({ checked, stale }: { checked: boolean; stale?: boolean }) {
  const stage = growthStage(checked, stale);
  return <span className={`badge grow ${stage}`}><Growth stage={stage} size={12} />{draftLabel(checked, stale)}</span>;
}

export default function LibraryPage() {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [tab, setTab] = useState<Tab>("shelf");
  /** 읽기 화면의 참고문헌 카드에서 "논문 찾기로"로 넘어올 때 붙는 검색어 (2026-12-07 F4) */
  const [findQ, setFindQ] = useState("");
  const [conceptSlug, setConceptSlug] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState<{ text: string; kind: "ready" | "warn" | "busy" }>({ text: "", kind: "ready" });
  const say = useCallback((text: string, kind: "ready" | "warn" | "busy" = "ready") => setMessage({ text, kind }), []);

  const load = useCallback(async () => {
    const res = await fetch("/api/library");
    const data = await res.json();
    if (!data.ok) return say(data.error || "도서관을 열지 못했습니다.", "warn");
    setSnap(data);
    if (data.boot?.created) say(`도서관을 처음 만들었습니다. 논문 ${data.boot.count}편을 넣었습니다.`);
  }, [say]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get("tab") as Tab | null;
    if (t && TABS.some(([k]) => k === t)) setTab(t);
    if (t === "find") setFindQ((params.get("q") || "").slice(0, 200));
    load();
  }, [load]);

  /** 결정적 작업 (AI 없음). 끝나면 새 상태로 바꾼다. */
  const act = useCallback(async (action: string, body: Record<string, unknown> = {}, done?: string) => {
    setBusy(action);
    try {
      const res = await fetch("/api/library", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...body }) });
      const data = await res.json();
      if (!data.ok) { say(data.error || "실패했습니다.", "warn"); return null; }
      if (data.state) setSnap((old) => ({ ...(old as Snapshot), ...data }));
      if (done) say(done);
      return data;
    } finally {
      setBusy("");
    }
  }, [say]);

  /** AI 작업. 몇 분 걸릴 수 있다. */
  const ai = useCallback(async (action: string, body: Record<string, unknown>, label: string) => {
    setBusy("ai:" + action);
    say(`${label} 중입니다. 1~3분 걸릴 수 있습니다.`, "busy");
    try {
      const res = await fetch("/api/library/ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...body }) });
      const data = await res.json();
      if (!data.ok) { say(data.error || `${label}에 실패했습니다.`, "warn"); return null; }
      await load();
      say(`${label}을(를) 마쳤습니다.`);
      return data;
    } finally {
      setBusy("");
    }
  }, [load, say]);

  const titleOf = useCallback((slug: string) => {
    const p = snap?.papers.find((x) => x.slug === slug);
    return p ? p.title_ko || p.title : slug;
  }, [snap]);

  // ---------- 검색 ----------
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null);
  async function runSearch(text = q) {
    setQ(text);
    if (!text.trim()) return setHits(null);
    const data = await act("search", { q: text });
    if (data) setHits(data.hits);
  }

  // ---------- 가져오기 확인 ----------
  const [plan, setPlan] = useState<Plan | null>(null);
  async function askIngest(slug: string) {
    const data = await act("planIngest", { slug });
    if (data) setPlan(data.plan);
  }

  // 위쪽 막대의 '나만의 도서관'·'논문 찾기'는 이 화면 안의 탭이므로, 페이지를 다시 열지 않고 탭만 바꾼다.
  function goSameScreen(to: AppScreen, href: string, e: MouseEvent<HTMLAnchorElement>) {
    if (to !== "library" && to !== "find") return;
    e.preventDefault();
    setTab(to === "find" ? "find" : "shelf");
    window.history.replaceState(null, "", href);
  }
  const bar = <AppBar current={tab === "find" ? "find" : "library"} onSameScreen={goSameScreen} />;

  if (!snap) {
    return <>{bar}<main className="main"><div className="empty-cta"><h3>도서관을 여는 중입니다.</h3><p>처음 열면 이미 분석한 논문으로 개념 페이지를 만듭니다.</p></div></main></>;
  }
  const inLib = snap.papers.filter((p) => p.ingested);

  return (
    <>
    {bar}
    <div className="app-shell">
      <aside className="sidebar">
        {!SHOWCASE && <section className="add-panel">
          <p className="section-label">검색</p>
          <div className="row">
            <input type="search" placeholder="제목·용어·메모·한 줄 평" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && runSearch()} />
            <button className="small" onClick={() => runSearch()}>찾기</button>
          </div>
          {q.trim() && <button className="small ghost" onClick={() => act("saveQuery", { q }, "검색어를 저장했습니다.")}>이 검색어 저장</button>}
          {snap.state.savedQueries.length > 0 && (
            <div className="chips">
              {snap.state.savedQueries.map((s) => (
                <span key={s.id} className="chip">
                  <button className="link" onClick={() => runSearch(s.q)}>{s.q}</button>
                  <button className="link x" aria-label={`${s.q} 지우기`} onClick={() => act("removeQuery", { id: s.id })}>×</button>
                </span>
              ))}
            </div>
          )}
        </section>}

        <section>
          <p className="section-label">다음에 읽을 논문</p>
          <div className="paper-list">
            {snap.next.slice(0, 5).map((n) => (
              <Link key={n.slug} className="paper-button" style={clothStyle(n.slug)} href={`/read?paper=${encodeURIComponent(n.slug)}`}>
                <strong>{n.title}</strong>
                <small>{n.reasons.length ? <Meta items={n.reasons} /> : "아직 근거가 없습니다. 논문에 질문하거나 메모를 쓰면 '읽는 중'이 되고, 그 논문과 겹치는 개념으로 고릅니다."}</small>
              </Link>
            ))}
            {snap.next.length === 0 && <p className="hint">모두 읽었습니다.</p>}
          </div>
          <p className="hint">고르는 기준: 읽는 중·끝인 논문과 개념이나 연결이 겹칠수록 먼저.</p>
        </section>

        <section>
          <p className="section-label">도서관</p>
          <ul className="shelf-stats side-stats">
            <li>논문 <strong>{inLib.length}</strong>편</li>
            <li>개념 <strong>{snap.concepts.length}</strong>개</li>
            <li>연결 <strong>{snap.state.links.length}</strong>개</li>
            <li>비교 <strong>{snap.state.comparisons.length}</strong>개</li>
          </ul>
        </section>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="topbar-row">
            <div className="title-block">
              <h1>나만의 도서관</h1>
              <span className="sub">개념·비교 페이지는 원문에서 모은 것이고, 메모와 한 줄 평은 내가 씁니다.</span>
            </div>
            {message.text && <span className={`status ${message.kind}`} role="status">{message.text}</span>}
          </div>
          <nav className="tabs" aria-label="도서관 화면">
            {ROW_TABS.map(([key, label]) => (
              <button key={key} className={tab === key ? "active" : ""} aria-current={tab === key ? "page" : undefined} onClick={() => setTab(key)}>{label}</button>
            ))}
            {MORE_TABS.length > 0 && (() => {
              const on = MORE_TABS.find(([key]) => key === tab);
              return (
                <span className={`tab-more ${on ? "active" : ""}`}>
                  <MoreMenu align="left" label={on ? `${on[1]} (점검·기록 메뉴)` : "점검·기록 메뉴"}
                    trigger={<>{on ? on[1] : "점검·기록"}<span aria-hidden="true" className="caret">▾</span></>}
                    items={MORE_TABS.map(([key, label]) => ({ label, checked: tab === key, onClick: () => setTab(key) }))} />
                </span>
              );
            })()}
          </nav>
        </header>

        {hits && (
          <section className="panel accent">
            <div className="section-head">
              <h3>“{q}” 검색 결과 {hits.length}개</h3>
              <button className="small ghost" onClick={() => setHits(null)}>닫기</button>
            </div>
            {hits.length === 0 && <p className="hint">찾지 못했습니다. 다른 낱말로 찾아보세요.</p>}
            <ul className="list-tight">
              {hits.map((h) => (
                <li key={h.type + h.slug}>
                  <span className="badge kind">{h.type}</span>{" "}
                  {h.type === "논문" ? <Link href={`/read?paper=${encodeURIComponent(h.slug)}`}>{h.title}</Link> : <button className="link" onClick={() => { setTab("concepts"); setConceptSlug(h.slug); }}>{h.title}</button>}
                  <small className="muted"> · {h.where.join(", ")}</small>
                  {h.snippet && <div className="muted small-text">{h.snippet}</div>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {plan && (
          <div className="modal-back" role="dialog" aria-modal="true" aria-label="가져오기 확인">
            <div className="panel modal">
              <h3>도서관에 가져올까요?</h3>
              <p><strong>{plan.title}</strong></p>
              {!plan.ok && <p className="status warn">{plan.reason}</p>}
              {plan.duplicateOf && <p className="status warn">이미 있는 {titleOf(plan.duplicateOf)}와 같은 논문으로 보입니다.</p>}
              {plan.ok && (
                <>
                  <p className="hint">가져오면 아래 페이지가 바뀝니다.</p>
                  <ul className="list-tight">
                    {plan.changes.map((c, i) => <li key={i}><span className="badge kind">{c.kind}</span> {c.page} <small className="muted">{c.note}</small></li>)}
                  </ul>
                  {plan.more > 0 && <p className="hint">외 {plan.more}곳</p>}
                </>
              )}
              <div className="section-actions">
                <button className="small" disabled={!plan.ok || Boolean(busy)} onClick={async () => { const d = await act("applyIngest", { slug: plan.slug }, "도서관에 가져왔습니다."); if (d) setPlan(null); }}>가져오기</button>
                <button className="small ghost" onClick={() => setPlan(null)}>그만두기</button>
              </div>
            </div>
          </div>
        )}

        {tab === "shelf" && <ShelfTab snap={snap} act={act} busy={busy} askIngest={askIngest} titleOf={titleOf} />}
        {tab === "concepts" && <ConceptsTab snap={snap} act={act} ai={ai} busy={busy} slug={conceptSlug} titleOf={titleOf} />}
        {tab === "compare" && <CompareTab snap={snap} act={act} ai={ai} busy={busy} titleOf={titleOf} />}
        {tab === "ask" && <AskTab snap={snap} ai={ai} busy={busy} />}
        {tab === "lint" && <LintTab snap={snap} act={act} ai={ai} busy={busy} askIngest={askIngest} />}
        {tab === "map" && (
          <section className="panel">
            <h3>논문 사이 관계도</h3>
            <p className="hint">굵은 선은 내가 이은 연결, 점선은 같은 개념이 나오는 논문입니다. 서가별로 묶여 있습니다.</p>
            {snap.relations ? <Mermaid code={snap.relations} /> : <p className="hint">아직 그릴 관계가 없습니다.</p>}
          </section>
        )}
        {tab === "find" && <FindTab key={findQ} say={say} reload={load} initialQ={findQ} />}
        {tab === "log" && <LogTab snap={snap} act={act} busy={busy} />}
      </main>
    </div>
    </>
  );
}

type Act = (action: string, body?: Record<string, unknown>, done?: string) => Promise<Record<string, unknown> | null>;
type Ai = (action: string, body: Record<string, unknown>, label: string) => Promise<Record<string, unknown> | null>;

// ---------------- 서가 ----------------
function ShelfTab({ snap, act, busy, askIngest, titleOf }: { snap: Snapshot; act: Act; busy: string; askIngest: (s: string) => void; titleOf: (s: string) => string }) {
  const [shelf, setShelf] = useState("전체");
  const [status, setStatus] = useState<"전체" | Status>("전체");
  const [newShelf, setNewShelf] = useState("");
  const [linkA, setLinkA] = useState("");
  const [linkB, setLinkB] = useState("");
  const [linkNote, setLinkNote] = useState("");
  const list = snap.papers.filter((p) => (shelf === "전체" || p.card.shelf === shelf) && (status === "전체" || p.card.status === status));
  const count = (s: string) => snap.papers.filter((p) => p.card.shelf === s).length;

  return (
    <>
      <section className="panel">
        <div className="section-head">
          <h3>서가</h3>
          {!SHOWCASE && <div className="row-inline">
            <input type="text" placeholder="새 서가 이름" value={newShelf} onChange={(e) => setNewShelf(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && newShelf.trim()) { act("addShelf", { name: newShelf }, "서가를 만들었습니다."); setNewShelf(""); } }} />
            <button className="small" disabled={!newShelf.trim()} onClick={() => { act("addShelf", { name: newShelf }, "서가를 만들었습니다."); setNewShelf(""); }}>서가 만들기</button>
          </div>}
        </div>
        <div className="chips">
          {["전체", ...snap.shelves].map((s) => (
            <span key={s} className={`chip ${shelf === s ? "on" : ""}`}>
              <button className="link" onClick={() => setShelf(s)}>{s} ({s === "전체" ? snap.papers.length : count(s)})</button>
              {!SHOWCASE && s !== "전체" && s !== "미분류" && snap.state.shelves.includes(s) && (
                <button className="link x" aria-label={`${s} 서가 지우기`} onClick={() => confirm(`"${s}" 서가를 지울까요? 안의 논문은 미분류로 옮겨집니다.`) && act("removeShelf", { name: s })}>×</button>
              )}
            </span>
          ))}
        </div>
        <div className="view-toggle" style={{ marginTop: 10 }}>
          {(["전체", ...STATUSES] as const).map((s) => <button key={s} className={status === s ? "active" : ""} onClick={() => setStatus(s)}>{s}</button>)}
        </div>
      </section>

      {/* 서가 카드 (2026-12-07 D5): 관리 표 대신 책등 색 띠가 있는 카드. 읽기 상태·서가는 누르면 고르는 메뉴, 빼기는 ⋯ 안에 둔다 */}
      <section className="lib-shelf" aria-label="서가의 논문">
        {list.length > 0 && (
          <ul className="lib-cards">
            {list.map((p) => {
              const dot = <i className={`read-dot s-${STATUSES.indexOf(p.card.status)}`} aria-hidden="true" />;
              return (
                <li key={p.slug} className="lib-card" style={clothStyle(p.slug)}>
                  <Link className="lib-card-title" href={`/read?paper=${encodeURIComponent(p.slug)}`}><strong>{p.title_ko || p.title}</strong></Link>
                  {p.card.review && <p className="review">“{p.card.review}”</p>}
                  {!p.card.review && p.one_line && <p className="lib-card-line muted small-text">{p.one_line}</p>}
                  <span className="badges">
                    {p.ingested ? <span className="badge on">도서관</span> : <span className="badge">밖</span>}
                    {p.duplicateOf && <span className="badge warn">중복: {p.duplicateOf}</span>}
                    {!p.analyzed && <span className="badge warn">분석 전</span>}
                  </span>
                  <div className="lib-card-foot">
                    <div className="lib-card-row">
                      {SHOWCASE ? <span className="lib-state">{dot}{p.card.status}</span> : (
                        <MoreMenu align="left" label={`읽기 상태: ${p.card.status}`} trigger={<>{dot}{p.card.status}</>}
                          items={STATUSES.map((s) => ({ label: s, checked: s === p.card.status, disabled: Boolean(busy), onClick: () => { if (s !== p.card.status) act("card", { slug: p.slug, patch: { status: s } }); } }))} />
                      )}
                      {p.card.status_by === "자동" && <span className="hint auto-status" title="질문 기록이나 메모가 있어 '읽는 중'으로 봤습니다. 직접 고르면 그 상태를 따릅니다.">질문 기록으로 표시</span>}
                      {SHOWCASE ? <span className="lib-state">{p.card.shelf}</span> : (
                        <MoreMenu align="left" label={`서가: ${p.card.shelf}`} trigger={<>{p.card.shelf}<span aria-hidden="true" className="caret">▾</span></>}
                          items={snap.shelves.map((s) => ({ label: s, checked: s === p.card.shelf, disabled: Boolean(busy), onClick: () => { if (s !== p.card.shelf) act("card", { slug: p.slug, patch: { shelf: s } }); } }))} />
                      )}
                    </div>
                    {!SHOWCASE && (
                      <div className="lib-card-row">
                        <input type="text" className="tag-input" aria-label="태그" placeholder="태그 (쉼표로 나눔)" defaultValue={p.card.tags.join(", ")} key={p.card.tags.join(",")}
                          onBlur={(e) => { const tags = e.target.value.split(",").map((t) => t.trim()).filter(Boolean); if (tags.join(",") !== p.card.tags.join(",")) act("card", { slug: p.slug, patch: { tags } }); }} />
                        {p.ingested
                          ? <MoreMenu items={[{ label: "도서관에서 빼기", danger: true, disabled: Boolean(busy), title: "논문 파일은 그대로 남고, 개념 페이지에서만 빠집니다", onClick: () => { if (confirm("도서관에서 뺄까요? 논문 파일은 그대로 남고, 개념 페이지에서만 빠집니다.")) act("removeFromLibrary", { slug: p.slug }, "도서관에서 뺐습니다."); } }]} />
                          : <button className="small" disabled={Boolean(busy) || !p.analyzed} onClick={() => askIngest(p.slug)}>가져오기</button>}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {list.length === 0 && <p className="hint">이 조건에 맞는 논문이 없습니다.</p>}
        {!SHOWCASE && <p className="hint">메모와 한 줄 평은 논문 화면의 “내 카드” 탭에서 씁니다.</p>}
      </section>

      <section className={SHOWCASE ? "" : "grid-2"}>
        {!SHOWCASE && <div className="panel">
          <h3>논문 연결</h3>
          <div className="link-form">
            <select aria-label="첫 논문" value={linkA} onChange={(e) => setLinkA(e.target.value)}><option value="">첫 논문</option>{snap.papers.map((p) => <option key={p.slug} value={p.slug}>{p.title_ko || p.title}</option>)}</select>
            <select aria-label="둘째 논문" value={linkB} onChange={(e) => setLinkB(e.target.value)}><option value="">둘째 논문</option>{snap.papers.map((p) => <option key={p.slug} value={p.slug}>{p.title_ko || p.title}</option>)}</select>
            <input type="text" placeholder="어떤 사이인가요? (예: 후속 연구)" value={linkNote} onChange={(e) => setLinkNote(e.target.value)} />
            <button className="small" disabled={!linkA || !linkB || linkA === linkB} onClick={async () => { if (await act("addLink", { a: linkA, b: linkB, note: linkNote }, "연결했습니다.")) { setLinkA(""); setLinkB(""); setLinkNote(""); } }}>잇기</button>
          </div>
          <ul className="list-tight">
            {snap.state.links.map((l) => (
              <li key={l.id}>{titleOf(l.a)} ↔ {titleOf(l.b)} {l.note && <small className="muted">({l.note})</small>} {l.by === "제안" && <span className="badge">제안에서</span>}
                <button className="link x" aria-label="연결 지우기" onClick={() => act("removeLink", { id: l.id })}>×</button></li>
            ))}
          </ul>
          {snap.state.links.length === 0 && <p className="hint">아직 이은 논문이 없습니다.</p>}
        </div>}
        <div className="panel">
          <h3>이어 볼 만한 쌍</h3>
          <p className="hint">{SHOWCASE ? "같은 개념이 나오는 논문입니다." : "같은 개념이 나오는 논문입니다. 맞으면 “잇기”를 누르세요. 저절로 이어지지는 않습니다."}</p>
          <ul className="list-tight">
            {snap.suggestions.map((s) => (
              <li key={s.a + s.b}>{s.aTitle} ↔ {s.bTitle} <small className="muted">공통: {s.shared.slice(0, 3).join(", ")}</small>{" "}
                {!SHOWCASE && <button className="small ghost" onClick={() => act("addLink", { a: s.a, b: s.b, note: `공통 개념: ${s.shared.slice(0, 2).join(", ")}`, suggested: true }, "연결했습니다.")}>잇기</button>}</li>
            ))}
          </ul>
          {snap.suggestions.length === 0 && <p className="hint">제안할 쌍이 없습니다.</p>}
        </div>
      </section>
    </>
  );
}

// ---------------- 개념 ----------------
function ConceptsTab({ snap, act, ai, busy, slug, titleOf }: { snap: Snapshot; act: Act; ai: Ai; busy: string; slug: string; titleOf: (s: string) => string }) {
  const [sel, setSel] = useState(slug || snap.concepts[0]?.slug || "");
  const [page, setPage] = useState("");
  useEffect(() => { if (slug) setSel(slug); }, [slug]);
  const concept = snap.concepts.find((c) => c.slug === sel);
  const synth = concept?.synthesis;

  useEffect(() => {
    if (!sel) return;
    fetch(`/api/library/page?path=${encodeURIComponent(`wiki/concepts/${sel}.md`)}`).then((r) => r.json()).then((d) => setPage(d.ok ? d.text : ""));
  }, [sel, snap]);

  return (
    <section className="chapters-layout">
      <nav className="section-list" aria-label="개념 목록">
        {snap.concepts.map((c) => (
          <button key={c.slug} className={`section-item ${c.slug === sel ? "active" : ""}`} onClick={() => setSel(c.slug)}>
            {c.term}
            <small>
              <Meta items={[
                c.ko[0],
                `논문 ${c.papers.length}편`,
                c.synthesis && (
                  <span className={`with-growth ${growthStage(c.synthesis.checked, c.stale)}`}>
                    <Growth stage={growthStage(c.synthesis.checked, c.stale)} size={12} />
                    {draftLabel(c.synthesis.checked, c.stale)}
                  </span>
                )
              ]} />
            </small>
          </button>
        ))}
        {snap.concepts.length === 0 && <p className="hint">두 편 이상에 나오는 용어가 생기면 개념 페이지가 만들어집니다.</p>}
      </nav>
      <div className="panel">
        {concept ? (
          <>
            <div className="section-actions">
              {!SHOWCASE && <button className="small" disabled={Boolean(busy)} onClick={() => (!synth || confirm("이미 있는 종합을 새로 씁니다. 진행할까요?")) && ai("synthesis", { slug: concept.slug }, "개념 종합")}>
                {busy === "ai:synthesis" ? "종합 쓰는 중" : synth ? "종합 다시 쓰기" : "AI로 종합 쓰기"}
              </button>}
              {synth && <DraftBadge checked={synth.checked} stale={concept.stale} />}
              {!SHOWCASE && synth && (synth.checked && !concept.stale
                ? <button className="small ghost" onClick={() => act("checkSynthesis", { slug: concept.slug, checked: false })}>확인 취소</button>
                : <button className="small ghost" onClick={() => act("checkSynthesis", { slug: concept.slug, checked: true }, "확인함으로 표시했습니다.")}>읽고 맞음 → 확인함</button>)}
            </div>
            <p className="hint">논문별 정의는 각 논문의 용어집에서 그대로 옮긴 것입니다. 종합은 AI 초안이니 근거 [논문 p.쪽]을 눌러 확인하세요.</p>
            <p className="hint">나오는 논문: {concept.papers.map((p) => <Link key={p.slug} href={`/read?paper=${encodeURIComponent(p.slug)}`} className="chip-link">{titleOf(p.slug)}</Link>)}</p>
            <Markdown text={page} />
          </>
        ) : <p className="hint">왼쪽에서 개념을 고르세요.</p>}
      </div>
    </section>
  );
}

// ---------------- 비교 ----------------
function CompareTab({ snap, act, ai, busy, titleOf }: { snap: Snapshot; act: Act; ai: Ai; busy: string; titleOf: (s: string) => string }) {
  const [pick, setPick] = useState<string[]>([]);
  const [open, setOpen] = useState(snap.state.comparisons.at(-1)?.slug || "");
  const [page, setPage] = useState("");
  const analyzed = snap.papers.filter((p) => p.analyzed && p.ingested);
  useEffect(() => {
    if (!open) return setPage("");
    fetch(`/api/library/page?path=${encodeURIComponent(`wiki/comparisons/${open}.md`)}`).then((r) => r.json()).then((d) => setPage(d.ok ? d.text : ""));
  }, [open, snap]);
  const toggle = (s: string) => setPick((old) => (old.includes(s) ? old.filter((x) => x !== s) : old.length >= 3 ? old : [...old, s]));
  const current = snap.state.comparisons.find((c) => c.slug === open);
  const issueFor = (slug: string) => snap.lint?.issues.some((i) => i.kind === "다시 볼 비교" && i.targets?.includes(slug));

  return (
    <section className="grid-2 compare-layout">
      <div className="panel">
        <h3>논문 2~3편 비교</h3>
        <p className="hint">핵심 분석이 있는 논문만 고를 수 있습니다. 골라 둔 것: {pick.length}편</p>
        <div className="pick-list">
          {analyzed.map((p) => (
            <label key={p.slug} className="pick">
              <input type="checkbox" checked={pick.includes(p.slug)} disabled={!pick.includes(p.slug) && pick.length >= 3} onChange={() => toggle(p.slug)} />
              {p.title_ko || p.title}
            </label>
          ))}
        </div>
        <button className="small" disabled={pick.length < 2 || Boolean(busy)} onClick={async () => { const d = await ai("compare", { slugs: pick }, "비교 페이지 쓰기"); if (d) { setOpen(String(d.slug)); setPick([]); } }}>
          {busy === "ai:compare" ? "비교 쓰는 중" : "AI로 비교 페이지 쓰기"}
        </button>
        <p className="section-label" style={{ marginTop: 18 }}>만든 비교</p>
        <ul className="list-tight">
          {snap.state.comparisons.map((c) => (
            <li key={c.slug}><button className="link" onClick={() => setOpen(c.slug)}>{c.title}</button> <DraftBadge checked={c.checked} stale={issueFor(c.slug)} /></li>
          ))}
        </ul>
        {snap.state.comparisons.length === 0 && <p className="hint">아직 만든 비교가 없습니다.</p>}
      </div>
      <div className="panel">
        {current ? (
          <>
            <div className="section-actions">
              <DraftBadge checked={current.checked} stale={issueFor(current.slug)} />
              {current.checked
                ? <button className="small ghost" onClick={() => act("checkComparison", { slug: current.slug, checked: false })}>확인 취소</button>
                : <button className="small ghost" onClick={() => act("checkComparison", { slug: current.slug, checked: true }, "확인함으로 표시했습니다.")}>읽고 맞음 → 확인함</button>}
              <small className="muted"><Meta items={current.papers.map(titleOf)} /></small>
            </div>
            <Markdown text={page} />
          </>
        ) : <p className="hint">왼쪽에서 비교를 고르거나 새로 만드세요.</p>}
      </div>
    </section>
  );
}

// ---------------- 묻기 ----------------
function AskTab({ snap, ai, busy }: { snap: Snapshot; ai: Ai; busy: string }) {
  const [question, setQuestion] = useState("");
  const [bad, setBad] = useState<Record<string, { cite: string; problem: string }[]>>({});
  async function ask() {
    if (!question.trim()) return;
    const d = await ai("ask", { question }, "도서관에 묻기");
    if (d) {
      const entry = d.entry as { id: string };
      setBad((old) => ({ ...old, [entry.id]: (d.badCitations as { cite: string; problem: string }[]) || [] }));
      setQuestion("");
    }
  }
  return (
    <section className="panel ask-layout">
      <h3>도서관 전체에 묻기</h3>
      <p className="hint">목록(index.md) → 개념 페이지 → 필요한 섹션 원문 순서로 찾아 답합니다. 답은 기록에만 남고, “위키에 저장”을 눌러야 페이지가 됩니다.</p>
      <div className="ask-input">
        <textarea rows={3} placeholder="예: 동적 환경에서 SLAM이 움직이는 물체를 거르는 방법을 비교해 줘" value={question} onChange={(e) => setQuestion(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.metaKey || e.ctrlKey) && ask()} />
        <div className="row"><small>Ctrl+Enter로 보내기</small><button className="small" disabled={!question.trim() || Boolean(busy)} onClick={ask}>{busy === "ai:ask" ? "답을 찾는 중" : "묻기"}</button></div>
      </div>
      <div className="chat">
        {snap.qa.map((e) => (
          <div key={e.id} className="turn">
            <div className="bubble q">{e.question}<small>{e.ts.slice(0, 16).replace("T", " ")}</small></div>
            <div className="bubble a">
              <Markdown text={e.answer} />
              {(bad[e.id] || []).length > 0 && <p className="status warn">근거 확인 필요: {bad[e.id].map((b) => `${b.cite} (${b.problem})`).join(", ")}</p>}
              <div className="meta">
                {e.saved ? <span className="badge on">저장함: {e.saved}</span> : <button className="small ghost" disabled={Boolean(busy)} onClick={() => ai("saveAnswer", { id: e.id }, "답 저장")}>위키에 저장</button>}
              </div>
            </div>
          </div>
        ))}
        {snap.qa.length === 0 && <p className="hint">아직 물은 것이 없습니다.</p>}
      </div>
    </section>
  );
}

// ---------------- 점검 ----------------
function LintTab({ snap, act, ai, busy, askIngest }: { snap: Snapshot; act: Act; ai: Ai; busy: string; askIngest: (s: string) => void }) {
  const [contra, setContra] = useState("");
  const [only, setOnly] = useState("전체");
  useEffect(() => {
    fetch(`/api/library/page?path=${encodeURIComponent("wiki/contradictions.md")}`).then((r) => r.json()).then((d) => setContra(d.ok ? d.text : ""));
  }, [snap]);
  const issues = snap.lint?.issues || [];
  const kinds = Array.from(new Set(issues.map((i) => i.kind)));
  const shown = issues.filter((i) => only === "전체" || i.kind === only);

  function doAction(i: Issue) {
    const p = i.action?.payload || {};
    if (i.action?.type === "ignoreDuplicate") return act("ignoreDuplicate", p, "중복이 아니라고 표시했습니다.");
    if (i.action?.type === "ingest") return askIngest(String(p.slug));
    if (i.action?.type === "mergeSynonyms") {
      const into = prompt(`${(p.terms as string[]).join(", ")}를 어떤 이름으로 합칠까요?`, String(p.into));
      if (into) return act("mergeSynonyms", { terms: p.terms, into }, "동의어를 합쳤습니다.");
    }
  }

  return (
    <>
      <section className="panel">
        <div className="section-head">
          <h3>도서관 점검</h3>
          <div className="row-inline">
            <button className="small" disabled={Boolean(busy)} onClick={() => act("lint", {}, "점검을 마쳤습니다.")}>{busy === "lint" ? "점검 중" : "다시 점검"}</button>
            <button className="small ghost" disabled={Boolean(busy)} onClick={() => ai("contradictions", {}, "논문 사이 모순 찾기")}>{busy === "ai:contradictions" ? "찾는 중" : "AI로 모순 찾기"}</button>
          </div>
        </div>
        <p className="hint">{snap.lint ? `마지막 점검 ${snap.lint.ran_at.slice(0, 16).replace("T", " ")} · ${issues.length}건` : "아직 점검하지 않았습니다."} 고치는 것은 모두 내가 버튼을 눌러야 일어납니다.</p>
        <div className="chips">
          {["전체", ...kinds].map((k) => <span key={k} className={`chip ${only === k ? "on" : ""}`}><button className="link" onClick={() => setOnly(k)}>{k} ({k === "전체" ? issues.length : issues.filter((i) => i.kind === k).length})</button></span>)}
        </div>
        <ul className="issue-list">
          {shown.map((i, n) => (
            <li key={n} className="issue">
              <span className={`badge ${LEVEL_CLASS[i.level]}`}>{i.level}</span> <span className="badge kind">{i.kind}</span>
              <p>{i.text}</p>
              <div className="section-actions">
                {i.action?.type === "ignoreDuplicate" && (
                  <>
                    <button className="small ghost" onClick={() => doAction(i)}>다른 논문이 맞음</button>
                    <button className="small ghost danger" onClick={() => {
                      const slug = String(i.action!.payload.a);
                      if (confirm(`"${slug}"를 휴지통(paper_tutor/trash/)으로 옮길까요? 지우지 않고 옮기기만 하니 나중에 되돌릴 수 있습니다.`)) act("trashPaper", { slug, confirm: true }, "휴지통으로 옮겼습니다.");
                    }}>중복본을 휴지통으로</button>
                  </>
                )}
                {i.action?.type === "ingest" && <button className="small ghost" onClick={() => doAction(i)}>가져오기 확인</button>}
                {i.action?.type === "mergeSynonyms" && <button className="small ghost" onClick={() => doAction(i)}>하나로 합치기</button>}
              </div>
            </li>
          ))}
        </ul>
        {snap.lint && shown.length === 0 && <p className="hint">걸린 것이 없습니다.</p>}
      </section>
      <section className="grid-2">
        <div className="panel">
          <h3>합친 동의어</h3>
          <ul className="list-tight">
            {snap.state.synonyms.map((s) => <li key={s.id}>{s.terms.join(", ")} → <strong>{s.into}</strong> <button className="link x" aria-label="합치기 취소" onClick={() => act("removeSynonym", { id: s.id }, "합치기를 취소했습니다.")}>×</button></li>)}
          </ul>
          {snap.state.synonyms.length === 0 && <p className="hint">합친 것이 없습니다.</p>}
        </div>
        <div className="panel">
          <h3>논문 사이 모순 (AI 초안)</h3>
          {contra ? <Markdown text={contra} /> : <p className="hint">아직 찾지 않았습니다.</p>}
        </div>
      </section>
    </>
  );
}

// ---------------- 논문 찾기 ----------------
function FindTab({ say, reload, initialQ = "" }: { say: (t: string, k?: "ready" | "warn" | "busy") => void; reload: () => Promise<void>; initialQ?: string }) {
  const [q, setQ] = useState(initialQ);
  const [sort, setSort] = useState<"relevance" | "submittedDate">("relevance");
  const [hits, setHits] = useState<ArxivHit[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState<Record<string, "받는 중" | "받음" | "실패">>({});
  const [open, setOpen] = useState("");

  async function find(text = q) {
    if (!text.trim()) return;
    setLoading(true);
    try {
      const r = await fetch(`/api/library/arxiv?q=${encodeURIComponent(text)}&sort=${sort}`);
      const d = await r.json();
      if (!d.ok) return say(d.error || "검색에 실패했습니다.", "warn");
      setHits(d.hits);
    } finally {
      setLoading(false);
    }
  }
  // 참고문헌 카드에서 넘어온 검색어는 바로 찾는다 (사용자가 "논문 찾기로"를 누른 경우만 붙는다)
  const autoRan = useRef(false);
  useEffect(() => {
    if (autoRan.current || !initialQ.trim()) return;
    autoRan.current = true;
    find(initialQ);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function add(h: ArxivHit) {
    setAdding((o) => ({ ...o, [h.id]: "받는 중" }));
    say(`${h.id}를 받는 중입니다. 받은 뒤 번역·핵심 분석이 자동으로 시작됩니다.`, "busy");
    const r = await fetch("/api/papers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ arxiv: h.id }) });
    const d = await r.json();
    if (!d.ok) { setAdding((o) => ({ ...o, [h.id]: "실패" })); return say(d.error || "받지 못했습니다.", "warn"); }
    setAdding((o) => ({ ...o, [h.id]: "받음" }));
    setHits((old) => old?.map((x) => (x.id === h.id ? { ...x, inLibrary: d.slug } : x)) || null);
    say("받았습니다. 핵심 분석이 끝나면 서가에서 “가져오기”를 누르세요.");
    reload();
  }

  return (
    <section className="panel">
      <h3>관심 분야 논문 찾기 (arXiv)</h3>
      <p className="hint">이 컴퓨터 밖으로 나가는 것은 검색어뿐입니다. 결과 중 내가 고른 논문만 받습니다.</p>
      <div className="row-inline">
        <input type="search" placeholder="예: gaussian splatting slam" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && find()} />
        <select aria-label="정렬" value={sort} onChange={(e) => setSort(e.target.value as "relevance" | "submittedDate")}>
          <option value="relevance">관련 높은 순</option>
          <option value="submittedDate">새로 나온 순</option>
        </select>
        <button className="small" disabled={!q.trim() || loading} onClick={() => find()}>{loading ? "찾는 중" : "찾기"}</button>
      </div>
      {hits && hits.length === 0 && <p className="hint">결과가 없습니다. 영어 낱말로 찾아보세요.</p>}
      <ul className="arxiv-list">
        {hits?.map((h) => (
          <li key={h.id} className="arxiv-hit">
            <div className="section-head">
              <div>
                <strong>{h.title}</strong>
                <div className="muted small-text"><Meta items={[`${h.authors.slice(0, 4).join(", ")}${h.authors.length > 4 ? " 외" : ""}`, h.published, h.categories.slice(0, 3).join(", "), `arXiv ${h.id}`]} /></div>
              </div>
              {h.inLibrary
                ? <Link className="button small ghost" href={`/read?paper=${encodeURIComponent(h.inLibrary)}`}>이미 있음 · 열기</Link>
                : <button className="small" disabled={Boolean(adding[h.id])} onClick={() => add(h)}>{adding[h.id] || "받기"}</button>}
            </div>
            <button className="link small-text" onClick={() => setOpen(open === h.id ? "" : h.id)}>{open === h.id ? "초록 접기" : "초록 보기"}</button>
            {open === h.id && <p className="small-text">{h.summary}</p>}
          </li>
        ))}
      </ul>
      <p className="hint">인용 관계로 핵심 연구를 고르는 기능은 아직 없습니다.</p>
    </section>
  );
}

// ---------------- 기록·규칙 ----------------
function LogTab({ snap, act, busy }: { snap: Snapshot; act: Act; busy: string }) {
  const [rules, setRules] = useState(snap.rules);
  const [index, setIndex] = useState("");
  useEffect(() => { setRules(snap.rules); }, [snap.rules]);
  useEffect(() => {
    fetch(`/api/library/page?path=${encodeURIComponent("index.md")}`).then((r) => r.json()).then((d) => setIndex(d.ok ? d.text : ""));
  }, [snap]);
  // log.md의 "## [날짜] 무엇 | 자세히" 줄을 하나씩 떼어 최근 것부터 시간 줄로 보여 준다.
  const recent = useMemo(() => {
    return snap.log.split(/\n(?=## \[)/).filter((c) => c.startsWith("## [")).slice(-40).reverse().map((chunk) => {
      const [first, ...rest] = chunk.split("\n");
      const m = first.match(/^## \[([^\]]+)\]\s*(.*)$/);
      const [what, ...detail] = (m?.[2] ?? first).split(" | ");
      return { date: m?.[1] ?? "", what, detail: detail.join(" | "), body: rest.join("\n").trim() };
    });
  }, [snap.log]);
  return (
    <section className="grid-2">
      <div className="panel">
        <h3>도서관 규칙 (LIBRARY.md)</h3>
        <p className="hint">AI가 개념·비교·묻기를 할 때 이 규칙을 먼저 읽습니다.</p>
        <textarea rows={16} value={rules} onChange={(e) => setRules(e.target.value)} aria-label="도서관 규칙" />
        <div className="section-actions"><button className="small" disabled={rules === snap.rules || Boolean(busy)} onClick={() => act("saveRules", { text: rules }, "규칙을 저장했습니다.")}>규칙 저장</button></div>
        <h3 style={{ marginTop: 18 }}>목록 (index.md)</h3>
        <Markdown text={index} />
      </div>
      <div className="panel">
        <h3>기록 (log.md, 최근 것부터)</h3>
        {recent.length ? (
          <ol className="timeline">
            {recent.map((e, i) => (
              <li key={i}>
                <time>{e.date}</time>
                <span><strong>{e.what}</strong>{e.detail && <span className="muted"> {e.detail}</span>}</span>
                {e.body && <Markdown text={e.body} />}
              </li>
            ))}
          </ol>
        ) : <p className="hint">아직 기록이 없습니다.</p>}
      </div>
    </section>
  );
}
