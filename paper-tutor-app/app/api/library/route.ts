import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { ROOT, paperDir, readMeta } from "@/lib/library";
import {
  NO_SHELF, applyIngest, bootstrap, buildConcepts, libraryPapers, newId, nextToRead, pairKey, planIngest, readLibQa, readLint, readLog,
  readRelations, readRules, readState, rebuildWiki, relationPairs, removeFromLibrary, runLint, search, appendLog, writeCard, writeRules, writeState
} from "@/lib/wiki";
import { readConceptStore, writeConceptStore } from "@/lib/wiki";

export const dynamic = "force-dynamic";

function snapshot() {
  const state = readState();
  const { papers, concepts } = rebuildWiki(state);
  const titleOf = (s: string) => papers.find((p) => p.slug === s)?.title_ko || papers.find((p) => p.slug === s)?.title || s;
  const linkedKeys = new Set(state.links.map((l) => pairKey(l.a, l.b)));
  const suggestions = relationPairs(concepts, state)
    .filter((p) => !linkedKeys.has(pairKey(p.a, p.b)))
    .sort((a, b) => b.shared.length - a.shared.length)
    .slice(0, 12)
    .map((p) => ({ a: p.a, b: p.b, aTitle: titleOf(p.a), bTitle: titleOf(p.b), shared: p.shared }));
  return {
    ok: true,
    state,
    papers,
    concepts,
    shelves: Array.from(new Set([NO_SHELF, ...state.shelves, ...papers.map((p) => p.card.shelf)])),
    next: nextToRead(papers, concepts, state),
    suggestions,
    relations: readRelations(),
    lint: readLint(),
    qa: readLibQa().slice(-30).reverse(),
    log: readLog(),
    rules: readRules()
  };
}

export async function GET() {
  try {
    const boot = bootstrap();
    return NextResponse.json({ ...snapshot(), boot });
  } catch (error) {
    console.error("[library] GET 실패", error);
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "Unknown error" }, { status: 500 });
  }
}

/** 결정적인 도서관 작업 (AI를 쓰지 않음). body.action 으로 고른다. */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const action = String(body.action || "");
    const state = readState();
    const str = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max);
    const needPaper = (s: string) => {
      if (!readMeta(s)) throw new Error(`논문을 찾지 못했습니다: ${s}`);
      return s;
    };
    let extra: Record<string, unknown> = {};

    switch (action) {
      case "addShelf": {
        const name = str(body.name, 40);
        if (!name) throw new Error("서가 이름을 입력해 주세요.");
        if (!state.shelves.includes(name)) state.shelves.push(name);
        writeState(state);
        break;
      }
      case "removeShelf": {
        const name = str(body.name, 40);
        state.shelves = state.shelves.filter((s) => s !== name);
        writeState(state);
        for (const p of libraryPapers(state).filter((p) => p.card.shelf === name)) writeCard(p.slug, { shelf: NO_SHELF });
        break;
      }
      case "card": {
        const slug = needPaper(str(body.slug, 120));
        writeCard(slug, body.patch || {});
        break;
      }
      case "addLink": {
        const a = needPaper(str(body.a, 120));
        const b = needPaper(str(body.b, 120));
        if (a === b) throw new Error("서로 다른 두 논문을 골라 주세요.");
        state.links = state.links.filter((l) => pairKey(l.a, l.b) !== pairKey(a, b));
        state.links.push({ id: newId(), a, b, note: str(body.note, 80), by: body.suggested ? "제안" : "나", approved: true, created_at: new Date().toISOString() });
        writeState(state);
        break;
      }
      case "removeLink": {
        state.links = state.links.filter((l) => l.id !== body.id);
        writeState(state);
        break;
      }
      case "saveQuery": {
        const q = str(body.q, 120);
        if (q && !state.savedQueries.some((s) => s.q === q)) state.savedQueries.push({ id: newId(), q, created_at: new Date().toISOString() });
        writeState(state);
        break;
      }
      case "removeQuery": {
        state.savedQueries = state.savedQueries.filter((s) => s.id !== body.id);
        writeState(state);
        break;
      }
      case "search": {
        extra = { hits: search(str(body.q, 200), state) };
        return NextResponse.json({ ok: true, ...extra });
      }
      case "planIngest": {
        return NextResponse.json({ ok: true, plan: planIngest(needPaper(str(body.slug, 120))) });
      }
      case "applyIngest": {
        extra = { plan: applyIngest(needPaper(str(body.slug, 120))) };
        break;
      }
      case "removeFromLibrary": {
        removeFromLibrary(needPaper(str(body.slug, 120)));
        break;
      }
      case "lint": {
        extra = { report: runLint() };
        break;
      }
      case "ignoreDuplicate": {
        const k = pairKey(str(body.a, 120), str(body.b, 120));
        if (!state.ignoredDuplicates.includes(k)) state.ignoredDuplicates.push(k);
        writeState(state);
        appendLog("중복 아님", k.replace("|", " / "));
        break;
      }
      case "trashPaper": {
        // 지우지 않고 paper_tutor/trash/ 로 옮긴다 (되돌릴 수 있음).
        const slug = needPaper(str(body.slug, 120));
        if (!body.confirm) throw new Error("확인이 필요합니다.");
        const dest = path.join(ROOT, "trash", `${slug}-${Date.now()}`);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.renameSync(paperDir(slug), dest);
        delete state.ingested[slug];
        writeState(state);
        appendLog("휴지통으로", `${slug} → trash/${path.basename(dest)}`);
        extra = { movedTo: path.relative(ROOT, dest).split(path.sep).join("/") };
        break;
      }
      case "mergeSynonyms": {
        const terms: string[] = Array.isArray(body.terms) ? body.terms.map((t: unknown) => str(t, 120)).filter(Boolean) : [];
        const into = str(body.into, 120) || terms[0];
        if (terms.length < 2) throw new Error("합칠 용어가 둘 이상 필요합니다.");
        state.synonyms.push({ id: newId(), into, terms, approved_at: new Date().toISOString() });
        writeState(state);
        appendLog("동의어 합치기", `${terms.join(", ")} → ${into}`);
        break;
      }
      case "removeSynonym": {
        state.synonyms = state.synonyms.filter((s) => s.id !== body.id);
        writeState(state);
        break;
      }
      case "checkSynthesis": {
        const slug = str(body.slug, 120);
        const store = readConceptStore();
        const concept = buildConcepts(state).find((c) => c.slug === slug);
        if (!store[slug]?.synthesis || !concept) throw new Error("종합 초안이 없습니다.");
        store[slug].synthesis = { ...store[slug].synthesis!, checked: Boolean(body.checked), basis: concept.papers.map((p) => p.slug).sort() };
        writeConceptStore(store);
        break;
      }
      case "checkComparison": {
        state.comparisons = state.comparisons.map((c) => (c.slug === body.slug ? { ...c, checked: Boolean(body.checked) } : c));
        writeState(state);
        break;
      }
      case "saveRules": {
        writeRules(String(body.text || ""));
        appendLog("규칙 고침", "LIBRARY.md");
        break;
      }
      default:
        throw new Error(`알 수 없는 작업: ${action}`);
    }
    return NextResponse.json({ ...snapshot(), ...extra });
  } catch (error) {
    console.error("[library] POST 실패", error);
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "Unknown error" }, { status: 400 });
  }
}
