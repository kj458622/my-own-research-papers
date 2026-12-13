"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import AddPaperBox from "@/components/AddPaperBox";
import AppBar from "@/components/AppBar";
import Meta from "@/components/Meta";
import { clothStyle, spineWidth } from "@/components/cloth";
import { readRecent, type RecentRead } from "@/lib/recent";
import { SHOWCASE } from "@/lib/showcase";

type Status = "읽을 것" | "읽는 중" | "끝";
type Paper = {
  slug: string;
  title: string;
  title_ko?: string;
  pages?: number;
  analyzed?: boolean;
  one_line?: string;
  added_at?: string;
  card?: { shelf: string; status: Status; updated_at?: string };
};
type Snapshot = {
  papers: Paper[];
  concepts: { slug: string }[];
  shelves: string[];
  next: { slug: string; title: string; reasons: string[] }[];
  suggestions: { a: string; b: string; aTitle: string; bTitle: string; shared: string[] }[];
  lint: { ran_at?: string; issues: { kind: string }[] } | null;
  log: string;
};

const STATUS_CLASS: Record<Status, string> = { "읽을 것": "todo", "읽는 중": "doing", 끝: "done" };

const STEPS = [
  {
    title: "찾기",
    body: "관심 분야 검색어로 arXiv에서 논문을 찾고, 고른 논문만 받습니다. 가진 PDF는 끌어다 놓으면 됩니다.",
    href: "/library?tab=find",
    go: "논문 찾기"
  },
  {
    title: "이해하기",
    body: "섹션을 나누고 한국어로 번역한 뒤, 핵심 정리·챕터 분석·그림 설명을 붙입니다. 질문에는 원문 근거와 함께 답합니다.",
    href: "/read",
    go: "논문 읽기"
  },
  {
    title: "그리기",
    body: "방법 흐름도와 개념 지도를 AI가 초안으로 그리고, 나는 Mermaid 글자를 고쳐 바로잡습니다.",
    href: "/read",
    go: "다이어그램 보기"
  },
  {
    title: "쌓기",
    body: "서가·태그·읽기 상태로 정리하고, 여러 논문에 걸친 개념·비교 페이지를 만들어 도서관 전체에 묻습니다.",
    href: "/library",
    go: "도서관 열기"
  }
];

const PROMISES = [
  ["근거는 원문에서", "답과 개념 페이지는 섹션 원문을 인용하고, 원문에 없는 인용은 경고로 표시합니다."],
  ["AI가 쓴 것은 초안", "개념·비교 페이지에는 'AI 초안' 표시가 붙고, 내가 확인해야 '확인함'으로 바뀝니다."],
  ["메모는 내가 씁니다", "메모와 한 줄 평은 내 칸입니다. AI는 쓰거나 고치지 않습니다."],
  ["원문은 그대로", "도서관 작업은 원문과 분석 파일을 고치지 않고, 카드와 다이어그램 파일만 더합니다."]
];

/** 네 단계 그림: 돋보기, 펼친 책, 흐름 상자, 쌓인 책 */
function StepIcon({ i }: { i: number }) {
  const line = { fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <svg className="step-icon" viewBox="0 0 30 30" aria-hidden="true" focusable="false">
      {i === 0 && (<><circle cx="13" cy="13" r="7.5" {...line} /><path d="M18.6 18.6L26 26" {...line} strokeWidth={3} /></>)}
      {i === 1 && (<><path d="M15 8.5c-3-2.2-7-2.8-11-2.2v16.4c4-.6 8 0 11 2.2 3-2.2 7-2.8 11-2.2V6.3c-4-.6-8 0-11 2.2z" {...line} /><path d="M15 8.5v16.4" {...line} /></>)}
      {i === 2 && (<><rect x="3" y="4" width="11" height="8" rx="1.5" {...line} /><rect x="16" y="18" width="11" height="8" rx="1.5" {...line} /><path d="M8.5 12v10H16" {...line} /><path d="M13.5 19l2.6 3-2.6 3" {...line} /></>)}
      {i === 3 && (<><rect x="4" y="20" width="22" height="5.5" rx="1" {...line} /><rect x="6.5" y="13.5" width="18" height="5.5" rx="1" {...line} /><rect x="5" y="7" width="15" height="5.5" rx="1" transform="rotate(-7 12.5 9.75)" {...line} /></>)}
    </svg>
  );
}

const LEAD = (
  <p className="home-lead">
    논문을 찾고, 한국어로 이해하고, 구조를 그림으로 그려, 내 서가에 쌓아 둡니다.
    읽은 논문이 늘수록 개념과 연결이 함께 자라는 나만의 연구 도서관입니다.
  </p>
);

function logLines(log: string) {
  return log
    .split("\n")
    .filter((l) => l.startsWith("## ["))
    .map((l) => {
      const m = l.match(/^## \[(.+?)\]\s*(.*)$/);
      return m ? { date: m[1], text: m[2] } : { date: "", text: l };
    })
    .reverse()
    .slice(0, 4);
}

function spineHeight(pages?: number) {
  const p = Math.max(6, Math.min(40, pages || 12));
  return 128 + Math.round(((p - 6) / 34) * 84);
}

export default function Home() {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState("");
  const [recent, setRecent] = useState<RecentRead[]>([]);

  // 이어 읽기: 이 브라우저에서 최근에 연 논문 (읽기 화면이 적어 둔다)
  useEffect(() => {
    setRecent(readRecent());
  }, []);

  useEffect(() => {
    fetch("/api/library")
      .then((r) => r.json())
      .then((d) => (d.ok ? setSnap(d) : setError(d.error || "도서관을 불러오지 못했습니다.")))
      .catch(() => setError("도서관을 불러오지 못했습니다. 앱이 켜져 있는지 확인해 주세요."));
  }, []);

  const papers = snap?.papers || [];
  const count = (s: Status) => papers.filter((p) => (p.card?.status || "읽을 것") === s).length;
  const shelves = Array.from(new Set(papers.map((p) => p.card?.shelf || "미분류")));
  const issues = snap?.lint?.issues || [];
  const issueKinds = Array.from(new Set(issues.map((i) => i.kind))).map((k) => [k, issues.filter((i) => i.kind === k).length] as const);
  const card = papers.find((p) => p.slug === picked);
  // 최근에 연 논문을 먼저, 모자라면 '읽는 중'인 논문을 최근에 손댄 순서로 채운다
  const bySlug = new Map(papers.map((p) => [p.slug, p]));
  const fromRecent = recent.flatMap((r) => {
    const p = bySlug.get(r.slug);
    return p ? [{ p, r: r as RecentRead | null }] : [];
  });
  const reading = papers
    .filter((p) => p.card?.status === "읽는 중" && !recent.some((r) => r.slug === p.slug))
    .sort((a, b) => (b.card?.updated_at || "").localeCompare(a.card?.updated_at || "") || (b.added_at || "").localeCompare(a.added_at || ""))
    .map((p) => ({ p, r: null as RecentRead | null }));
  const continueList = [...fromRecent, ...reading].slice(0, 4);

  return (
    <div className="home">
      <AppBar current="home" />

      <main className="home-main">
        {/* 앱 이름은 맨 위 막대에 보이므로 제목은 화면 읽기 도구용으로만 둔다 */}
        <h1 className="sr-only">My Own Research Papers</h1>

        {/* 다시 온 사람이 바로 하는 두 가지를 맨 위에 (2026-12-07 D6): 읽던 논문 이어 읽기, 새 논문 넣기 */}
        <div className="home-top">
          <section className="home-continue" aria-labelledby="continue-title">
            <h2 id="continue-title">이어 읽기</h2>
            {error && <p className="status warn">{error}</p>}
            {!snap && !error && <p className="hint">서가를 불러오는 중입니다.</p>}
            {snap && (continueList.length > 0 ? (
              <ul className="continue-list">
                {continueList.map(({ p, r }) => (
                  <li key={p.slug}>
                    <Link className="continue-item" href={`/read?paper=${encodeURIComponent(p.slug)}${r ? `&section=${encodeURIComponent(r.section)}` : ""}`}>
                      <span className="swatch" style={clothStyle(p.slug)} aria-hidden="true" />
                      <span className="continue-text">
                        <strong>{p.title_ko || p.title}</strong>
                        <small><Meta items={[r ? `마지막으로 본 곳 ${r.label}` : null, p.card?.status || "읽을 것", p.card?.shelf && p.card.shelf !== "미분류" ? `서가 ${p.card.shelf}` : null]} /></small>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="hint">{SHOWCASE ? "아래 서가에서 책 한 권을 골라 보세요." : "아직 이어 읽을 논문이 없습니다. 논문을 추가하거나 아래 서가에서 한 권을 골라 보세요."}</p>
            ))}
          </section>
          {SHOWCASE ? (
            <section className="home-intro" aria-label="이 도서관">
              {LEAD}
              <div className="home-actions">
                <Link className="button primary" href="/read">논문 읽기 시작</Link>
                <Link className="button" href="/library">나만의 도서관 열기</Link>
              </div>
            </section>
          ) : (
            <section className="home-add" aria-labelledby="add-title">
              <h2 id="add-title">논문 추가</h2>
              <AddPaperBox />
            </section>
          )}
        </div>

        <section className="home-shelf" aria-label="내 서가">
          {!snap && !error && <p className="hint">서가를 불러오는 중입니다.</p>}
          {snap && (
            <>
              <div className="shelf-head">
                <h2>내 서가</h2>
                <ul className="shelf-stats">
                  <li><strong>{papers.length}</strong>편</li>
                  <li><i className="mini-book" aria-hidden="true" />읽을 것 <strong>{count("읽을 것")}</strong></li>
                  <li><i className="mini-book ribbon" aria-hidden="true" />읽는 중 <strong>{count("읽는 중")}</strong></li>
                  <li><i className="mini-book gilt" aria-hidden="true" />끝 <strong>{count("끝")}</strong></li>
                  <li>개념 페이지 <strong>{snap.concepts.length}</strong></li>
                </ul>
              </div>
              {papers.length === 0 ? (
                <div className="empty-cta">
                  <h3>서가가 비어 있습니다.</h3>
                  <p>논문 읽기 화면에 PDF를 끌어다 놓거나, 논문 찾기에서 관심 분야를 검색해 첫 논문을 들여 보세요.</p>
                </div>
              ) : (
                <>
                  <div className="bookcase">
                    {shelves.map((shelf) => (
                      <div className="shelf-row" key={shelf}>
                        <div className="spines">
                          {papers.filter((p) => (p.card?.shelf || "미분류") === shelf).map((p, i) => {
                            const status = p.card?.status || "읽을 것";
                            const name = p.title_ko || p.title;
                            return (
                              <Link
                                key={p.slug}
                                href={`/read?paper=${encodeURIComponent(p.slug)}`}
                                className={`spine ${STATUS_CLASS[status]}`}
                                style={clothStyle(p.slug, { height: spineHeight(p.pages), ["--w" as string]: `${spineWidth(p.slug)}px`, ["--i" as string]: i } as CSSProperties)}
                                aria-label={`${name}, ${status}`}
                                onMouseEnter={() => setPicked(p.slug)}
                                onFocus={() => setPicked(p.slug)}
                              >
                                {status === "읽는 중" && <i className="ribbon" aria-hidden="true" />}
                                <span>{name}</span>
                              </Link>
                            );
                          })}
                          <i className="bookend" aria-hidden="true" />
                        </div>
                        <div className="shelf-board"><p className="shelf-label">{shelf}</p></div>
                      </div>
                    ))}
                  </div>
                  <div className="shelf-foot">
                    {card ? (
                      <article className="catalog-card" key={card.slug}>
                        <p className="card-call"><span>{card.slug}</span>{card.pages ? <span>{card.pages}쪽</span> : null}</p>
                        <h3>{card.title_ko || card.title}</h3>
                        {card.title_ko && <p className="card-en">{card.title}</p>}
                        {card.one_line && <p className="card-line">{card.one_line}</p>}
                        <p className="card-meta"><Meta items={[`서가 ${card.card?.shelf || "미분류"}`, card.card?.status || "읽을 것", card.analyzed ? "분석함" : "분석 전"]} /></p>
                      </article>
                    ) : (
                      <article className="catalog-card">
                        <p className="card-call"><span>목록 카드</span></p>
                        <h3>책 한 권을 골라 보세요</h3>
                        <p className="card-line">책등에 마우스를 올리거나 Tab 키로 옮겨 가면, 그 논문의 카드가 여기에 꽂힙니다.</p>
                      </article>
                    )}
                    <div className="shelf-legend">
                      <h3>책장 읽는 법</h3>
                      <ul>
                        <li><span className="key" aria-hidden="true"><i className="mini-book short" /><i className="mini-book" /></span>책등 높이는 논문 쪽수입니다.</li>
                        <li><span className="key" aria-hidden="true"><i className="mini-book ribbon" /></span>빨간 책갈피는 읽는 중인 논문입니다.</li>
                        <li><span className="key" aria-hidden="true"><i className="mini-book gilt" /></span>금색 띠는 다 읽은 논문입니다.</li>
                        <li><span className="key" aria-hidden="true"><i className="mini-book c1" /><i className="mini-book c2" /><i className="mini-book c3" /></span>책 색은 논문마다 정해져 있어, 논문 읽기와 도서관 화면에서도 같은 색으로 보입니다.</li>
                        <li><span className="key" aria-hidden="true"><i className="mini-book c3" /><i className="mini-book c1 lift" /></span>누르면 그 논문을 엽니다.</li>
                      </ul>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </section>

        {snap && (
          <section className="home-today" aria-labelledby="today-title">
            <h2 id="today-title">이어서 할 것</h2>
            <div className="today-grid">
              <div className="panel">
                <h3>다음에 읽을 논문</h3>
                {snap.next.length ? (
                  <ul className="today-list">
                    {snap.next.slice(0, 3).map((n) => (
                      <li key={n.slug} className="with-swatch">
                        <span className="swatch" style={clothStyle(n.slug)} aria-hidden="true" />
                        <Link href={`/read?paper=${encodeURIComponent(n.slug)}`}>{n.title}</Link>
                        <small>{n.reasons[0]}</small>
                      </li>
                    ))}
                  </ul>
                ) : <p className="hint">'읽을 것' 상태인 논문이 없습니다.</p>}
              </div>
              <div className="panel">
                <h3>이어 볼 만한 연결</h3>
                {snap.suggestions.length ? (
                  <ul className="today-list">
                    {snap.suggestions.slice(0, 3).map((s) => (
                      <li key={`${s.a}-${s.b}`} className="with-swatch">
                        <span className="swatch-pair" aria-hidden="true"><span className="swatch" style={clothStyle(s.a)} /><span className="swatch" style={clothStyle(s.b)} /></span>
                        <span>{s.aTitle.split(":")[0]} ↔ {s.bTitle.split(":")[0]}</span>
                        <small>같은 개념: {s.shared.slice(0, 3).join(", ")}</small>
                      </li>
                    ))}
                  </ul>
                ) : <p className="hint">겹치는 개념이 있는 논문 쌍이 아직 없습니다.</p>}
                <Link className="hint" href="/library">서가 탭에서 잇기</Link>
              </div>
              <div className="panel">
                <h3>도서관 점검</h3>
                {snap.lint ? (
                  <>
                    <p className="today-big"><strong>{issues.length}</strong>건 살펴볼 것</p>
                    <ul className="chips">
                      {issueKinds.map(([k, n]) => <li key={k} className="chip">{k} {n}</li>)}
                    </ul>
                    <small className="muted">마지막 점검 {snap.lint.ran_at?.slice(0, 10)}</small>
                  </>
                ) : <p className="hint">아직 점검하지 않았습니다.</p>}
                <Link className="hint" href="/library?tab=lint">점검 열기</Link>
              </div>
              <div className="panel">
                <h3>최근 기록</h3>
                {logLines(snap.log).length ? (
                  <ol className="timeline">
                    {logLines(snap.log).map((l, i) => (
                      <li key={i}><time>{l.date}</time><span>{l.text}</span></li>
                    ))}
                  </ol>
                ) : <p className="hint">아직 기록이 없습니다.</p>}
                <Link className="hint" href="/library?tab=log">기록 전체 보기</Link>
              </div>
            </div>
          </section>
        )}

        <section className="home-steps" aria-labelledby="steps-title">
          <h2 id="steps-title">네 단계로 쌓입니다</h2>
          {!SHOWCASE && LEAD}
          <p className="hint">앞 단계의 결과가 다음 단계의 재료가 됩니다. 파일은 모두 이 컴퓨터의 paper_tutor 폴더에 저장되고, 분석은 이 컴퓨터의 Claude Code를 불러서 합니다.</p>
          <ol>
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <div className="step-head"><span className="step-num" aria-hidden="true">{i + 1}</span><StepIcon i={i} /></div>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
                <Link className="button small" href={s.href}>{s.go}</Link>
              </li>
            ))}
          </ol>
        </section>

        <section className="home-promises" aria-labelledby="promises-title">
          <h2 id="promises-title">이렇게 지킵니다</h2>
          <dl>
            {PROMISES.map(([t, d]) => (
              <div key={t}>
                <dt>{t}</dt>
                <dd>{d}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>

      <footer className="home-foot">
        <ul className="foot-layers">
          <li>원문 층 <code>papers/</code></li>
          <li>도서관 위키 층 <code>library/</code></li>
          <li>규칙 문서 <code>library/LIBRARY.md</code></li>
        </ul>
        <p>도서관 방식은 Karpathy의 LLM Wiki(원문·위키·규칙 세 층)를 논문 읽기에 맞춘 것입니다.</p>
        {SHOWCASE && (
          <div className="foot-credit">
            <p>출처: 논문 제목, 저자, 초록은 각 논문 PDF에서 뽑았습니다. 원문은 논문마다 arXiv로 연결해 두었습니다.</p>
            <p>만든 사람 양(gist-yang). 만든 날짜 2026-11-30. Claude와 함께 만들었습니다.</p>
          </div>
        )}
      </footer>
    </div>
  );
}
