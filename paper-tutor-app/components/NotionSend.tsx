"use client";

import { useCallback, useEffect, useState } from "react";

type State = { configured: boolean; missing: string[]; badParent: boolean; link: { url: string; synced_at: string } | null };

const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("ko-KR", { dateStyle: "medium", timeStyle: "short" });
};
const safeUrl = (url: string) => (/^https:\/\//.test(url) ? url : "");

/**
 * 논문 개요, 내 메모·감상, 질문 기록을 Notion 페이지 하나로 보낸다 (2026-12-07).
 * 연결 키는 앱 서버만 읽는다. 이 화면은 "설정되었는지"와 "빠진 이름"만 받는다.
 */
export default function NotionSend({ slug, dirty }: { slug: string; dirty?: boolean }) {
  const [st, setSt] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ kind: "ready" | "warn"; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const d = await fetch(`/api/papers/${slug}/notion`, { cache: "no-store" }).then((r) => r.json());
      if (!d.ok) return setNote({ kind: "warn", text: d.error || "Notion 설정을 확인하지 못했습니다." });
      setSt(d);
    } catch {
      setNote({ kind: "warn", text: "Notion 설정을 확인하지 못했습니다. 앱이 켜져 있는지 확인해 주세요." });
    }
  }, [slug]);

  useEffect(() => {
    setSt(null);
    setNote(null);
    void load();
  }, [load]);

  async function send() {
    setBusy(true);
    setNote(null);
    try {
      const d = await fetch(`/api/papers/${slug}/notion`, { method: "POST" }).then((r) => r.json());
      if (!d.ok) return setNote({ kind: "warn", text: d.error || "Notion으로 보내지 못했습니다." });
      setSt((o) => (o ? { ...o, link: { url: d.url, synced_at: d.synced_at } } : o));
      setNote({
        kind: "ready",
        text: `${
          d.table
            ? d.created ? `Notion 표 "${d.table}"에 새 줄을 더했습니다.` : `Notion 표 "${d.table}"의 줄을 새 내용으로 바꿨습니다.`
            : d.created ? "Notion에 새 페이지를 만들어 보냈습니다." : "Notion 페이지를 새 내용으로 바꿨습니다."
        }${Array.isArray(d.kept) && d.kept.length ? ` Notion에서 직접 고친 칸(${d.kept.join(", ")})은 그대로 두었습니다.` : ""}${d.placedAtEnd ? " Notion이 자리 지정을 받지 않아 페이지 맨 아래에 붙였습니다." : ""}`
      });
    } catch {
      setNote({ kind: "warn", text: "Notion으로 보내지 못했습니다. 앱이 켜져 있는지 확인해 주세요." });
    } finally {
      setBusy(false);
    }
  }

  const url = st?.link ? safeUrl(st.link.url) : "";

  return (
    <section className="panel notion-send" id="notion">
      <h3>Notion으로 보내기</h3>
      {!st ? (
        <p className={note ? "status warn" : "hint"}>{note?.text || "Notion 설정을 확인하는 중입니다."}</p>
      ) : !st.configured ? (
        <>
          <p>논문 개요, 내 메모·감상, 질문 기록을 Notion 페이지 하나로 모아 둘 수 있습니다. 처음 한 번만 연결하면 됩니다.</p>
          <ol className="notion-steps">
            <li>
              Notion 개발자 포털(<a href="https://app.notion.com/developers/connections" target="_blank" rel="noopener noreferrer">app.notion.com/developers/connections</a>)에서 New connection을 누르고, 인증 방식은 API token으로 만듭니다. 워크스페이스 소유자만 만들 수 있습니다.
            </li>
            <li>Notion에서 논문을 모아 둘 페이지를 하나 만들고, 그 페이지의 ••• → Connections → + Add connection에서 방금 만든 연결을 고릅니다.</li>
            <li>
              <code>paper-tutor-app/.env.local</code> 파일에 아래 두 줄을 넣고 저장합니다.
              <pre>{"NOTION_TOKEN=연결의 Configuration 탭에서 복사한 키\nNOTION_PARENT_PAGE_ID=모아 둘 페이지의 주소"}</pre>
            </li>
            <li>아래 &quot;다시 확인&quot;을 누릅니다. 그래도 잡히지 않으면 앱을 껐다 켭니다.</li>
          </ol>
          {(st.missing.length > 0 || st.badParent) && (
            <p className="status warn">
              {st.missing.length > 0 && <>아직 없는 설정: {st.missing.join(", ")}. </>}
              {st.badParent && <>NOTION_PARENT_PAGE_ID에서 페이지 번호(32자리)를 찾지 못했습니다. Notion 페이지 주소를 그대로 붙여 넣어 주세요.</>}
            </p>
          )}
          <div className="section-actions">
            <button className="small" onClick={() => { setNote(null); void load(); }}>다시 확인</button>
          </div>
          <p className="hint">키는 이 컴퓨터의 앱 서버만 읽습니다. 화면이나 공개 보기판에는 나가지 않습니다. 키가 드러났다면 Configuration 탭에서 새로 발급하세요.</p>
        </>
      ) : (
        <>
          <p>
            {st.link ? <>마지막으로 보낸 때: {when(st.link.synced_at)}. </> : <>아직 보내지 않았습니다. </>}
            {url && <a href={url} target="_blank" rel="noopener noreferrer">Notion에서 열기</a>}
          </p>
          {dirty && <p className="status warn">저장하지 않은 카드 내용은 보내지 않습니다. 먼저 카드 저장을 누르세요.</p>}
          <div className="section-actions">
            <button className="small primary" disabled={busy} onClick={send}>{busy ? "보내는 중" : st.link ? "다시 보내기" : "Notion에 보내기"}</button>
            {note && <span className={`status ${note.kind}`} role="status">{note.text}</span>}
          </div>
          <p className="hint">보내는 것: 논문 개요, 내 메모·감상, 질문 기록. 보낼 곳 아래에 논문 표가 있으면 그 표의 한 줄로 만들고 제목·문제·방법·결과·한계·링크·날짜 칸을 채웁니다. 다시 보내면 이 세 묶음과 앱이 채운 칸만 새것으로 바뀌고, Notion에서 직접 고친 칸과 그 밖에 적은 내용은 그대로 둡니다.</p>
        </>
      )}
    </section>
  );
}
