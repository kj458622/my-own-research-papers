"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Job = { name: string; init: RequestInit };
type Msg = { text: string; kind: "busy" | "warn" };

/**
 * 첫 화면의 논문 추가 칸 (2026-12-07 D6).
 * 읽기 화면의 추가 칸과 같은 /api/papers 를 부른다. 서버가 받는 즉시 번역·분석을 시작하므로,
 * 모두 들어가면 첫 논문을 읽기 화면에서 바로 연다. 하나라도 실패하면 이 자리에 남아 무엇이 안 됐는지 보여 준다.
 */
export default function AddPaperBox() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);
  const [arxiv, setArxiv] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg | null>(null);
  const [added, setAdded] = useState("");
  const [dragging, setDragging] = useState(false);

  async function run(jobs: Job[]) {
    if (jobs.length === 0) return;
    if (busyRef.current) return setMsg({ text: "이전 추가가 끝난 뒤 다시 넣어 주세요.", kind: "warn" });
    busyRef.current = true;
    setBusy(true);
    setAdded("");
    let first = "";
    const failed: string[] = [];
    for (let i = 0; i < jobs.length; i += 1) {
      setMsg({ text: `추가 중 ${i + 1}/${jobs.length}: ${jobs[i].name} — 섹션 나누는 중 (10~30초)`, kind: "busy" });
      try {
        const response = await fetch("/api/papers", jobs[i].init);
        const data = await response.json();
        if (!response.ok || !data.ok) throw new Error(data.error || "추가 실패");
        if (!first) first = data.slug;
      } catch (error) {
        failed.push(`${jobs[i].name} (${error instanceof Error ? error.message : "실패"})`);
      }
    }
    busyRef.current = false;
    setBusy(false);
    if (fileRef.current) fileRef.current.value = "";
    if (first && failed.length === 0) {
      router.push(`/read?paper=${encodeURIComponent(first)}`);
      return;
    }
    setAdded(first);
    setMsg({ text: `${jobs.length - failed.length}편 추가, ${failed.length}편 실패: ${failed.join(" / ")}`, kind: "warn" });
  }

  function addFiles(list: FileList | File[] | null | undefined) {
    const files = Array.from(list || []);
    const pdfs = files.filter((f) => f.name.toLowerCase().endsWith(".pdf") || f.type === "application/pdf");
    if (pdfs.length === 0) return setMsg({ text: files.length ? "PDF 파일만 넣을 수 있습니다." : "PDF 파일을 고르세요.", kind: "warn" });
    run(pdfs.map((file) => {
      const form = new FormData();
      form.append("file", file);
      return { name: file.name, init: { method: "POST", body: form } };
    }));
  }

  function addArxiv() {
    const items = arxiv.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);
    if (items.length === 0) return setMsg({ text: "arXiv ID 또는 PDF 주소를 넣으세요.", kind: "warn" });
    setArxiv("");
    run(items.map((item) => ({ name: item, init: { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ arxiv: item }) } })));
  }

  // 창 어디에 PDF를 끌어다 놓아도 추가한다. 막지 않으면 브라우저가 PDF를 열어 이 화면을 떠난다
  const addFilesRef = useRef(addFiles);
  addFilesRef.current = addFiles;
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
      addFilesRef.current(e.dataTransfer?.files);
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
  }, []);

  return (
    <div className="add-panel home-add-panel">
      <input ref={fileRef} type="file" accept="application/pdf,.pdf" multiple hidden onChange={(e) => addFiles(e.target.files)} />
      <div className={`drop-zone ${dragging ? "over" : ""}`} onClick={() => !busy && fileRef.current?.click()} role="button" tabIndex={0} aria-disabled={busy}
        onKeyDown={(e) => { if (!busy && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); fileRef.current?.click(); } }}>
        <strong>{busy ? "추가 중…" : "PDF를 여기로 끌어다 놓기"}</strong>
        <span>또는 눌러서 파일 선택 · 여러 개 가능</span>
      </div>
      <div className="row">
        <input type="text" aria-label="arXiv ID 또는 PDF 주소" placeholder="arXiv ID·PDF 주소 (여러 개는 쉼표로)" value={arxiv} disabled={busy}
          onChange={(e) => setArxiv(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addArxiv()} />
        <button className="small" disabled={busy} onClick={addArxiv}>받기</button>
      </div>
      {msg && <p className={`status ${msg.kind}`} role="status">{msg.text}</p>}
      {added && <Link className="button small" href={`/read?paper=${encodeURIComponent(added)}`}>추가한 논문 열기</Link>}
      <p className="hint">창 어디에 끌어다 놓아도 됩니다. 넣는 즉시 번역·핵심 분석·챕터 분석·그림 설명이 동시에 진행되고, 앞 섹션부터 차례로 채워집니다.</p>
    </div>
  );
}
