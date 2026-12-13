"use client";

/**
 * 원본 PDF 보기 (2026-12-07)
 * 쪽마다 그림을 놓고 그 위에 투명한 글자 층을 얹는다. 그래서 PDF 문장을 드래그해 고를 수 있고,
 * 고른 글은 읽기 화면의 "이 부분을 질문할까요?" 말풍선으로 이어진다.
 * 그림과 글자 위치는 서버가 pdfplumber로 만든다 (/api/papers/<논문>/page). 화면 가까이 온 쪽만 불러온다.
 * 서버가 쪽을 그리지 못하면 브라우저 내장 PDF 뷰어로 대신 보여 준다 (이때는 문장 고르기로 질문을 못 한다).
 */
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";

type PageSize = { w: number; h: number };
type Run = [number, number, number, number, string, number];

let measureCtx: CanvasRenderingContext2D | null = null;
function textWidth(text: string, fontPx: number) {
  if (!measureCtx) measureCtx = document.createElement("canvas").getContext("2d");
  if (!measureCtx) return 0;
  measureCtx.font = `${fontPx}px sans-serif`;
  return measureCtx.measureText(text).width;
}

function TextLayer({ slug, n, size }: { slug: string; n: number; size: PageSize }) {
  const [runs, setRuns] = useState<Run[] | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/papers/${encodeURIComponent(slug)}/page?kind=words&n=${n}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive && d?.runs) setRuns(d.runs as Run[]); })
      .catch(() => {});
    return () => { alive = false; };
  }, [slug, n]);

  // 투명 글자의 폭을 PDF 글자 폭에 맞춘다. 글자 크기와 상자 폭이 쪽 너비에 함께 비례하므로 비율은 한 번만 재면 된다.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !runs) return;
    const boxW = el.getBoundingClientRect().width;
    if (!boxW) return;
    el.querySelectorAll<HTMLSpanElement>("span[data-i]").forEach((span) => {
      const r = runs[Number(span.dataset.i)];
      if (!r) return;
      const fontPx = ((r[3] - r[1]) / size.w) * boxW;
      const natural = textWidth(r[4], fontPx);
      const target = ((r[2] - r[0]) / size.w) * boxW;
      if (natural > 0) span.style.transform = `scaleX(${target / natural})`;
    });
  }, [runs, size.w]);

  // 글자 사이 빈 곳으로 마우스가 지나가도 고른 범위가 쪽 맨 위로 튀지 않게 한다 (PDF.js와 같은 방법)
  function startSelect() {
    endRef.current?.classList.add("active");
    const stop = () => {
      endRef.current?.classList.remove("active");
      document.removeEventListener("pointerup", stop);
    };
    document.addEventListener("pointerup", stop);
  }

  return (
    <div className="pdf-text-layer" ref={ref} onPointerDown={startSelect}>
      {runs?.map((r, i) => (
        <Fragment key={i}>
          <span
            data-i={i}
            style={{
              left: `${(r[0] / size.w) * 100}%`,
              top: `${(r[1] / size.h) * 100}%`,
              fontSize: `${((r[3] - r[1]) / size.w) * 100}cqw`
            }}
          >
            {r[5] ? r[4] : `${r[4]} `}
          </span>
          {r[5] ? <br /> : null}
        </Fragment>
      ))}
      <div className="pdf-text-end" ref={endRef} />
    </div>
  );
}

export default function PdfPages({ slug, jumpTo, jumpKey, onPage }: { slug: string; jumpTo: number; jumpKey: string; onPage?: (n: number) => void }) {
  const [pages, setPages] = useState<PageSize[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [near, setNear] = useState<Set<number>>(() => new Set());
  const [current, setCurrent] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const onPageRef = useRef(onPage);
  onPageRef.current = onPage;

  useEffect(() => {
    let alive = true;
    setPages(null);
    setFailed(false);
    setNear(new Set());
    fetch(`/api/papers/${encodeURIComponent(slug)}/page?kind=info`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => { if (alive) Array.isArray(d?.pages) && d.pages.length ? setPages(d.pages) : setFailed(true); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [slug]);

  // 화면에서 800px 안으로 들어온 쪽만 그림과 글자를 불러온다. 한 번 불러온 쪽은 그대로 둔다.
  useEffect(() => {
    const root = scroller.current;
    if (!pages || !root) return;
    const io = new IntersectionObserver((entries) => {
      const seen = entries.filter((e) => e.isIntersecting).map((e) => Number((e.target as HTMLElement).dataset.page));
      if (seen.length) setNear((prev) => (seen.every((n) => prev.has(n)) ? prev : new Set([...prev, ...seen])));
    }, { root, rootMargin: "800px 0px" });
    root.querySelectorAll("[data-page]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [pages]);

  // 섹션을 옮기거나 쪽 버튼을 누르면 그 쪽으로 간다
  useEffect(() => {
    const root = scroller.current;
    if (!pages || !root) return;
    const n = Math.min(Math.max(jumpTo, 1), pages.length);
    // 옮겨 간 쪽과 그 앞뒤 쪽은 화면 감시를 기다리지 않고 바로 불러온다
    setNear((prev) => [n - 1, n, n + 1].every((k) => k < 1 || k > pages.length || prev.has(k)) ? prev : new Set([...prev, ...[n - 1, n, n + 1].filter((k) => k >= 1 && k <= pages.length)]));
    const target = root.querySelector<HTMLElement>(`[data-page="${n}"]`);
    if (target) root.scrollTop = target.offsetTop - 8;
  }, [jumpKey, pages]); // eslint-disable-line react-hooks/exhaustive-deps

  // 지금 보고 있는 쪽 (화면 위쪽 1/3 선에 걸친 쪽)
  useEffect(() => {
    const root = scroller.current;
    if (!pages || !root) return;
    let frame = 0;
    let last = 0;
    const update = () => {
      frame = 0;
      const line = root.scrollTop + root.clientHeight / 3;
      let found = 1;
      root.querySelectorAll<HTMLElement>("[data-page]").forEach((el) => {
        if (el.offsetTop <= line) found = Number(el.dataset.page);
      });
      if (found === last) return;
      last = found;
      setCurrent(found);
      onPageRef.current?.(found);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    root.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      root.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [pages]);

  if (failed) {
    return (
      <div className="pdf-viewer fallback">
        <p className="pdf-note">PDF 쪽 그림을 만들지 못해 기본 PDF 뷰어로 보여 줍니다. 이 보기에서는 문장을 골라 질문할 수 없습니다.</p>
        <iframe title="원본 PDF" src={`/api/papers/${encodeURIComponent(slug)}/pdf#page=${jumpTo}&view=FitH&navpanes=0`} />
      </div>
    );
  }

  return (
    <div className="pdf-viewer">
    <div className="pdf-doc" ref={scroller} aria-label="원본 PDF">
      {!pages && <p className="pdf-note">PDF를 여는 중입니다…</p>}
      {pages?.map((p, i) => {
        const n = i + 1;
        return (
          <div key={n} className="pdf-page" data-page={n} style={{ aspectRatio: `${p.w} / ${p.h}` }}>
            {near.has(n) && (
              <>
                <img src={`/api/papers/${encodeURIComponent(slug)}/page?kind=img&n=${n}`} alt="" draggable={false} decoding="async" />
                <TextLayer slug={slug} n={n} size={p} />
              </>
            )}
          </div>
        );
      })}
    </div>
    {pages && current > 0 && <span className="pdf-page-badge">{current} / {pages.length}쪽</span>}
    </div>
  );
}
