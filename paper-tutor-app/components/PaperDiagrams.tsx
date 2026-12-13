"use client";

import { useCallback, useEffect, useState } from "react";
import Mermaid from "@/components/Mermaid";
import { SHOWCASE } from "@/lib/showcase";

type Kind = "method" | "concepts";
const KINDS: [Kind, string, string][] = [
  ["method", "방법 흐름도", "논문의 방법이 입력에서 출력까지 어떤 단계로 흐르는지"],
  ["concepts", "개념 지도", "논문에 나오는 주요 개념이 서로 어떻게 이어지는지"]
];

/** 논문 한 편의 다이어그램. AI가 초안을 그리고, 나는 글자(Mermaid)를 고쳐 저장한다. */
export default function PaperDiagrams({ slug, canAct }: { slug: string; canAct: boolean }) {
  const [kind, setKind] = useState<Kind>("method");
  const [saved, setSaved] = useState<Record<Kind, string | null>>({ method: null, concepts: null });
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; warn?: boolean }>({ text: "" });
  const [parseError, setParseError] = useState<string | null>(null);
  const onError = useCallback((m: string | null) => setParseError(m), []);

  useEffect(() => {
    let alive = true;
    fetch(`/api/papers/${slug}/diagrams`).then((r) => r.json()).then((d) => {
      if (!alive || !d.ok) return;
      setSaved(d.diagrams);
    });
    return () => { alive = false; };
  }, [slug]);

  useEffect(() => { setText(saved[kind] || ""); setNote({ text: "" }); }, [kind, saved]);

  async function generate(force: boolean) {
    if (force && !confirm("지금 그림을 버리고 AI가 새로 그립니다. 내가 고친 내용도 사라집니다. 진행할까요?")) return;
    setBusy(true);
    setNote({ text: "AI가 원문을 읽고 그리는 중입니다. 1~2분 걸릴 수 있습니다." });
    try {
      const r = await fetch(`/api/papers/${slug}/diagrams`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, force }) });
      const d = await r.json();
      if (!d.ok) return setNote({ text: d.error || "그리지 못했습니다.", warn: true });
      setSaved((o) => ({ ...o, [kind]: d.text }));
      setNote({ text: d.cached ? "저장된 그림을 불러왔습니다." : "AI 초안을 그렸습니다. 원문과 맞는지 확인하고 고쳐 주세요." });
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    const r = await fetch(`/api/papers/${slug}/diagrams`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, text }) });
    const d = await r.json();
    if (!d.ok) return setNote({ text: d.error || "저장하지 못했습니다.", warn: true });
    setSaved((o) => ({ ...o, [kind]: text }));
    setNote({ text: "저장했습니다." });
  }

  const current = saved[kind];
  const dirty = text !== (current || "");
  const desc = KINDS.find(([k]) => k === kind)?.[2];

  return (
    <section className="panel">
      <div className="section-head">
        <div>
          <h3>다이어그램</h3>
          <p className="hint">{desc}. AI 초안이니 원문과 대조해 고쳐 쓰세요.</p>
        </div>
        <div className="view-toggle">
          {KINDS.map(([k, label]) => <button key={k} className={kind === k ? "active" : ""} onClick={() => setKind(k)}>{label}</button>)}
        </div>
      </div>

      {!current && !busy && (
        <div className="empty-cta">
          <h3>아직 {KINDS.find(([k]) => k === kind)?.[1]}가 없습니다.</h3>
          <p>핵심 분석과 섹션 원문을 바탕으로 AI가 초안을 그립니다.</p>
          {!SHOWCASE && <button className="small" disabled={!canAct} onClick={() => generate(false)}>AI로 초안 그리기</button>}
        </div>
      )}

      {(current || busy) && (
        <>
          {!SHOWCASE && <div className="section-actions">
            <button className="small" disabled={!dirty || Boolean(parseError) || busy} onClick={save}>고친 글자 저장</button>
            {dirty && <button className="small ghost" onClick={() => setText(current || "")}>고치기 전으로</button>}
            <button className="small ghost" disabled={!canAct || busy} onClick={() => generate(true)}>{busy ? "그리는 중" : "다시 만들기"}</button>
            {note.text && <span className={`status ${note.warn ? "warn" : busy ? "busy" : "ready"}`}>{note.text}</span>}
          </div>}
          <div className="diagram-editor">
            <label>
              <span className="section-label">Mermaid 글자</span>
              <textarea value={text} readOnly={SHOWCASE} onChange={(e) => setText(e.target.value)} spellCheck={false} aria-label="Mermaid 글자" />
            </label>
            <Mermaid code={text} onError={onError} />
          </div>
        </>
      )}
    </section>
  );
}
