"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SHOWCASE } from "@/lib/showcase";
import NotionSend from "@/components/NotionSend";
import { announceCardSaved, onCardSaved } from "@/lib/cardEvents";

type Status = "읽을 것" | "읽는 중" | "끝";
type Card = { shelf: string; tags: string[]; status: Status; memo: string; review: string; updated_at: string; status_by?: "나" | "자동" };
type Data = {
  card: Card;
  ingested: string | null;
  concepts: { slug: string; term: string; ko: string; papers: number }[];
  links: { id: string; a: string; b: string; note: string }[];
  shelves: string[];
};

/** 내 카드: 서가·태그·읽기 상태·메모·한 줄 평. 메모와 평은 내가 쓰고 AI는 건드리지 않는다. */
export default function PaperCard({ slug }: { slug: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [draft, setDraft] = useState<Card | null>(null);
  const [tags, setTags] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    let alive = true;
    setData(null);
    setNote("");
    fetch(`/api/papers/${slug}/card`).then((r) => r.json()).then((d) => {
      if (!alive) return;
      if (!d.ok) return setNote(d.error || "카드를 불러오지 못했습니다.");
      setData(d);
      setDraft(d.card);
      setTags(d.card.tags.join(", "));
    }).catch(() => alive && setNote("카드를 불러오지 못했습니다. 앱이 켜져 있는지 확인해 주세요."));
    return () => { alive = false; };
  }, [slug]);

  // 논문 머리의 '읽기 상태'나 본문 메모처럼 다른 곳에서 카드를 저장하면 그 값으로 맞춘다 (2026-12-07 F6).
  // 내가 이 카드에서 고치는 중인 칸은 그대로 두고, 손대지 않은 칸만 새 값으로 바꾼다.
  const dataRef = useRef(data);
  dataRef.current = data;
  const tagsRef = useRef(tags);
  tagsRef.current = tags;
  useEffect(() => onCardSaved(({ slug: s, card }) => {
    const old = dataRef.current;
    if (s !== slug || !old) return;
    const merged = { ...old.card, ...(card as Partial<Card>) };
    setData({ ...old, card: merged });
    setDraft((dr) => {
      if (!dr) return merged;
      const out: Card = { ...merged };
      for (const k of Object.keys(dr) as (keyof Card)[]) {
        if (JSON.stringify(dr[k]) !== JSON.stringify(old.card[k])) (out as Record<string, unknown>)[k] = dr[k];
      }
      return out;
    });
    if (tagsRef.current === old.card.tags.join(", ")) setTags(merged.tags.join(", "));
  }), [slug]);

  if (!data || !draft) return <section className="panel"><p className={note ? "status warn" : "hint"}>{note || "카드를 불러오는 중입니다."}</p></section>;

  const nextTags = tags.split(",").map((t) => t.trim()).filter(Boolean);
  const dirty = JSON.stringify({ ...draft, tags: nextTags }) !== JSON.stringify({ ...data.card, tags: data.card.tags });
  const shelves = Array.from(new Set(["미분류", ...data.shelves, draft.shelf]));

  async function save() {
    const patch = { shelf: draft!.shelf, status: draft!.status, memo: draft!.memo, review: draft!.review, tags: nextTags };
    const r = await fetch(`/api/papers/${slug}/card`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
    const d = await r.json();
    if (!d.ok) return setNote(d.error || "저장하지 못했습니다.");
    setData((o) => (o ? { ...o, card: d.card } : o));
    setDraft(d.card);
    setTags(d.card.tags.join(", "));
    announceCardSaved(slug, d.card);
    setNote("저장했습니다.");
  }

  return (
    <>
    <section className="grid-2">
      <div className="panel">
        <h3>내 카드</h3>
        <div className="card-form">
          <fieldset className="plain-fieldset" disabled={SHOWCASE}>
          <label>읽기 상태
            <div className="view-toggle">
              {(["읽을 것", "읽는 중", "끝"] as Status[]).map((s) => <button key={s} className={draft.status === s ? "active" : ""} onClick={() => setDraft({ ...draft, status: s })}>{s}</button>)}
            </div>
          </label>
          <label>서가
            <select value={draft.shelf} onChange={(e) => setDraft({ ...draft, shelf: e.target.value })}>
              {shelves.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label>태그 (쉼표로 나눕니다)
            <input type="text" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="예: SLAM, 읽기 모임" />
          </label>
          <label>한 줄 평
            <input type="text" maxLength={200} value={draft.review} onChange={(e) => setDraft({ ...draft, review: e.target.value })} placeholder="이 논문을 한 줄로 평하면" />
          </label>
          <label>메모
            <textarea rows={8} value={draft.memo} onChange={(e) => setDraft({ ...draft, memo: e.target.value })} placeholder="읽으며 든 생각, 내 연구에 쓸 점" />
          </label>
          </fieldset>
          {!SHOWCASE && <div className="section-actions">
            <button className="small" disabled={!dirty} onClick={save}>카드 저장</button>
            {note && <span className="status ready">{note}</span>}
          </div>}
          <p className="hint">메모와 한 줄 평은 내가 쓰는 칸입니다. AI는 쓰거나 고치지 않습니다.{draft.updated_at ? ` 마지막 저장 ${draft.updated_at.slice(0, 10)}.` : ""}</p>
        </div>
      </div>
      <div className="panel">
        <h3>도서관에서</h3>
        <p>
          {data.ingested ? <span className="badge on">도서관에 있음 · {data.ingested.slice(0, 10)}</span> : <span className="badge">아직 도서관 밖</span>}{" "}
          <Link href="/library" className="hint">도서관 열기</Link>
        </p>
        <p className="section-label">이 논문이 나오는 개념 페이지</p>
        {data.concepts.length ? (
          <ul className="list-tight">
            {data.concepts.map((c) => <li key={c.slug}><strong>{c.term}</strong>{c.ko ? ` (${c.ko})` : ""} <small className="muted">논문 {c.papers}편</small></li>)}
          </ul>
        ) : <p className="hint">다른 논문과 겹치는 개념이 아직 없습니다.</p>}
        <p className="section-label">내가 이은 논문</p>
        {data.links.length ? (
          <ul className="list-tight">
            {data.links.map((l) => { const other = l.a === slug ? l.b : l.a; return <li key={l.id}><a href={`/read?paper=${encodeURIComponent(other)}`}>{other}</a>{l.note ? <small className="muted"> ({l.note})</small> : null}</li>; })}
          </ul>
        ) : <p className="hint">도서관의 서가 탭에서 논문을 이을 수 있습니다.</p>}
      </div>
    </section>
    {!SHOWCASE && <NotionSend slug={slug} dirty={dirty} />}
    </>
  );
}
