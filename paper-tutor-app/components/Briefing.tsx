"use client";

/**
 * 다시 보기 브리핑 (2026-12-07)
 * 핵심 분석과 챕터 분석을 슬라이드로 넘겨 보고, 브라우저의 한국어 읽어 주기로 듣는다.
 * AI를 새로 부르지 않으므로 비용과 기다림이 없다. 슬라이드 내용은 lib/briefing.ts 에서 만든다.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Markdown from "@/components/Markdown";
import { BriefScope, buildSlides, speechQueue } from "@/lib/briefing";
import type { PaperBundle } from "@/lib/types";

const RATES = [0.8, 0.9, 1, 1.1, 1.25, 1.5];

function load<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}
function save(key: string, value: unknown) {
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* 저장 못 해도 동작에는 지장 없음 */ }
}

/** 한국어 음성 가운데 자연스러운 것을 먼저 고른다. */
function pickVoice(voices: SpeechSynthesisVoice[], saved: string) {
  return voices.find((v) => v.name === saved) || voices.find((v) => /natural|google/i.test(v.name)) || voices[0];
}

export default function Briefing({ paper, onOpenSection }: { paper: PaperBundle; onOpenSection: (sectionId: string) => void }) {
  const [scope, setScope] = useState<BriefScope>("key");
  const slides = useMemo(() => buildSlides(paper, scope), [paper, scope]);
  const [idx, setIdx] = useState(0);
  const [line, setLine] = useState(-2); // -2 읽는 줄 없음, -1 제목, 0.. 본문 줄
  const [playing, setPlaying] = useState(false);
  const [auto, setAuto] = useState(true);
  const [rate, setRate] = useState(1);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceName, setVoiceName] = useState("");
  const [supported, setSupported] = useState(true);
  const [note, setNote] = useState("");
  const [resumeAt, setResumeAt] = useState<number | null>(null); // 잠시 멈춘 줄

  const run = useRef(0);
  const at = useRef(0); // 지금 장 번호. 키를 빠르게 여러 번 눌러도 화면이 다시 그려지기 전에 바로 쓸 수 있게 따로 둔다
  const utter = useRef<SpeechSynthesisUtterance | null>(null);
  const latest = useRef({ slides, rate, auto, voice: undefined as SpeechSynthesisVoice | undefined });
  const voice = useMemo(() => pickVoice(voices, voiceName), [voices, voiceName]);
  latest.current = { slides, rate, auto, voice };

  useEffect(() => {
    setScope(load<BriefScope>("pt.brief.scope", "key"));
    setRate(load("pt.brief.rate", 1));
    setAuto(load("pt.brief.auto", true));
    setVoiceName(load("pt.brief.voice", ""));
    if (!("speechSynthesis" in window)) {
      setSupported(false);
      return;
    }
    const synth = window.speechSynthesis;
    const refresh = () => setVoices(synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith("ko")));
    refresh();
    synth.addEventListener("voiceschanged", refresh);
    return () => {
      synth.removeEventListener("voiceschanged", refresh);
      run.current++;
      synth.cancel();
    };
  }, []);

  const stop = useCallback(() => {
    run.current++;
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setPlaying(false);
    setLine(-2);
  }, []);

  /** slideIdx 장의 lineIdx 줄부터 읽는다. 장이 끝나면 자동 넘김일 때 다음 장으로 간다. */
  const speakFrom = useCallback((slideIdx: number, lineIdx: number) => {
    if (!("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    const token = ++run.current;
    synth.cancel();
    const slide = latest.current.slides[slideIdx];
    if (!slide) return;
    const queue = speechQueue(slide);
    let qi = Math.max(0, queue.findIndex((q) => q.li >= lineIdx));
    setPlaying(true);
    setNote("");

    const next = () => {
      if (token !== run.current) return;
      if (qi >= queue.length) {
        const { slides: all, auto: keepGoing } = latest.current;
        if (keepGoing && slideIdx + 1 < all.length) {
          setLine(-2);
          window.setTimeout(() => {
            if (token !== run.current) return;
            at.current = slideIdx + 1;
            setIdx(slideIdx + 1);
            speakFrom(slideIdx + 1, -1);
          }, 450);
        } else {
          setPlaying(false);
          setLine(-2);
        }
        return;
      }
      const item = queue[qi++];
      setLine(item.li);
      const u = new SpeechSynthesisUtterance(item.say);
      u.lang = "ko-KR";
      u.rate = latest.current.rate;
      if (latest.current.voice) u.voice = latest.current.voice;
      u.onend = next;
      u.onerror = (e) => {
        if (token !== run.current || e.error === "interrupted" || e.error === "canceled") return;
        run.current++;
        setPlaying(false);
        setLine(-2);
        setNote(latest.current.voice
          ? `읽어 주기가 멈췄습니다. 다시 듣기를 누르거나 화면만 넘겨 보세요. (오류: ${e.error})`
          : "이 브라우저에는 한국어로 읽어 줄 목소리가 없어 소리를 낼 수 없습니다. 화면은 이전·다음 버튼이나 ← → 키로 넘겨 볼 수 있습니다.");
      };
      utter.current = u; // 크롬에서 읽는 도중 정리되어 onend가 안 오는 일을 막는다
      synth.speak(u);
    };
    window.setTimeout(next, 60);
  }, []);

  const go = useCallback((target: number) => {
    const to = Math.min(Math.max(target, 0), latest.current.slides.length - 1);
    at.current = to;
    setIdx(to);
    setResumeAt(null);
    if (playing) speakFrom(to, -1);
    else setLine(-2);
  }, [playing, speakFrom]);

  function toggle() {
    if (playing) {
      // 브라우저마다 일시정지(pause)가 불안정해서, 끊고 지금 읽던 줄을 기억했다가 그 줄부터 다시 읽는다
      const at = line;
      stop();
      setResumeAt(at >= -1 ? at : null);
    } else {
      const from = resumeAt ?? -1;
      setResumeAt(null);
      speakFrom(idx, from);
    }
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A", "SUMMARY"].includes(t.tagName))) return;
      if (e.key === "ArrowRight") { e.preventDefault(); go(at.current + 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); go(at.current - 1); }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [go]);

  function changeScope(next: BriefScope) {
    stop();
    setResumeAt(null);
    setScope(next);
    save("pt.brief.scope", next);
    at.current = 0;
    setIdx(0);
  }

  const slide = slides[Math.min(idx, slides.length - 1)];
  if (!slide) return null;
  const paused = !playing && resumeAt !== null;

  return (
    <div className="briefing">
      <section className={`brief-stage ${slide.key.startsWith("ch-") ? "chapter" : ""}`} aria-live="off">
        <div className="brief-top">
          <span className="brief-group">{slide.group}</span>
          {slide.importance && <span className={`badge ${slide.importance === "높음" ? "warn" : ""}`}>중요도 {slide.importance}</span>}
          <span className="brief-count">{idx + 1} / {slides.length}</span>
        </div>
        <h2 className={`brief-title ${line === -1 ? "speaking" : ""}`}><span>{slide.title}</span></h2>
        {slide.sub && <p className="brief-sub">{slide.sub}</p>}
        <div className="brief-lines">
          {slide.lines.map((l, i) => (
            <div key={i} className={`brief-line ${l.bullet ? "bullet" : ""} ${line === i ? "speaking" : ""}`}>
              <Markdown text={l.text} />
            </div>
          ))}
        </div>
        {(slide.source || slide.sectionId) && (
          <div className="brief-foot">
            {slide.source && <span>{slide.source}에서 가져왔습니다.</span>}
            {slide.sectionId && <button className="small ghost" onClick={() => { stop(); onOpenSection(slide.sectionId!); }}>본문에서 이 챕터 열기</button>}
          </div>
        )}
      </section>

      <div className="brief-controls">
        <div className="brief-buttons">
          <button onClick={() => go(idx - 1)} disabled={idx === 0}>이전</button>
          <button className="primary brief-play" onClick={toggle} disabled={!supported} title={supported ? "" : "이 브라우저는 읽어 주기를 지원하지 않습니다."}>
            {playing ? "잠시 멈춤" : paused ? "이어 듣기" : "듣기"}
          </button>
          <button onClick={() => go(idx + 1)} disabled={idx >= slides.length - 1}>다음</button>
        </div>
        <nav className="brief-track" aria-label="슬라이드 목록">
          {slides.map((s, i) => (
            <button key={s.key} className={`${i === idx ? "on" : ""} ${s.key.startsWith("ch-") ? "ch" : ""} ${i < idx ? "seen" : ""}`} onClick={() => go(i)} aria-label={`${i + 1}. ${s.title}`} title={`${i + 1}. ${s.title}`} />
          ))}
        </nav>
        <div className="brief-settings">
          <label>범위
            <select value={scope} onChange={(e) => changeScope(e.target.value as BriefScope)}>
              <option value="key">중요도 높은 챕터만</option>
              <option value="all">모든 챕터</option>
            </select>
          </label>
          <label>속도
            <select value={rate} onChange={(e) => { const r = Number(e.target.value); setRate(r); save("pt.brief.rate", r); }}>
              {RATES.map((r) => <option key={r} value={r}>{r === 1 ? "보통" : `${r}배`}</option>)}
            </select>
          </label>
          {voices.length > 1 && (
            <label>목소리
              <select value={voice?.name || ""} onChange={(e) => { setVoiceName(e.target.value); save("pt.brief.voice", e.target.value); }}>
                {voices.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
              </select>
            </label>
          )}
          <label className="check">
            <input type="checkbox" checked={auto} onChange={(e) => { setAuto(e.target.checked); save("pt.brief.auto", e.target.checked); }} />
            다 읽으면 다음 장으로
          </label>
        </div>
        <p className="brief-note">
          {note || (!supported
            ? "이 브라우저는 읽어 주기를 지원하지 않습니다. 이전·다음 버튼이나 ← → 키로 넘겨 보세요."
            : voices.length === 0
              ? "이 브라우저에서 한국어 목소리를 찾지 못했습니다. 듣기를 누르면 기본 목소리로 읽거나 소리가 나지 않을 수 있습니다. ← → 키로도 넘길 수 있습니다."
              : "← → 키로 넘길 수 있습니다. 수식과 쪽수 표시는 화면에만 두고 읽지 않습니다.")}
        </p>
      </div>
    </div>
  );
}
