import { readDoc, readMeta, readOverview, readSections, sectionIndexText } from "./library";

/** 원문을 프롬프트에 직접 넣는다. 도구 호출 왕복이 사라져 호출당 수십 초가 줄어든다. */
function embed(label: string, text: string) {
  return `<<<원문: ${label}>>>\n${text.trim()}\n<<<끝: ${label}>>>`;
}

const NO_TOOLS = "원문은 아래에 모두 들어 있다. 파일을 다시 읽지 말고 바로 작성하라 (꼭 필요한 다른 섹션만 Read 로 확인).";
import { FigureEntry, PaperMeta, QaTurn, Section } from "./types";

/**
 * 프롬프트는 docs/*.md 기준 문서를 그대로 포함한다.
 * 그래서 앱 버튼과 Claude Code 세션(.claude/skills)이 같은 기준으로 움직인다.
 */

export function overviewPrompt(meta: PaperMeta, sections: Section[], texts: Record<string, string>) {
  const body = sections.filter((s) => s.kind !== "references").map((s) => embed(`id=${s.id} ${s.label}`, texts[s.id] || "")).join("\n\n");
  return [
    "너는 논문 핵심 분석가다. 논문 한 편의 섹션별 원문이 아래에 있다.",
    `논문 제목(추출): ${meta.title || "(미확인)"} · ${meta.pages}쪽 · ${meta.words} 단어`,
    "",
    "섹션 목록 (sections.json):",
    sectionIndexText(sections),
    "",
    "절차:",
    `1. ${NO_TOOLS}`,
    "2. 아래 규격대로 overview JSON을 만든다. chapters[].id 는 위 목록의 id 를 그대로 쓰고, kind 가 body/abstract/appendix 인 섹션만 넣는다.",
    "3. JSON 객체 하나만 출력한다. 코드 펜스·설명·인사말 금지.",
    "4. 결과를 한 번의 메시지로 출력한다. 나눠 쓰지 않는다 (마지막 조각만 저장된다).",
    "",
    "=== 출력 규격 (docs/analysis-schema.md) ===",
    readDoc("analysis-schema.md"),
    "",
    "=== 논문 원문 ===",
    body
  ].join("\n");
}

export function translatePrompt(section: Section, text: string, glossaryHint: string) {
  return [
    "너는 영어 논문을 한국어 교재처럼 번역하는 전문 번역가다.",
    `번역할 섹션: ${section.label} (파일: ${section.file}, 약 ${section.words} 단어)`,
    "",
    "절차:",
    `1. ${NO_TOOLS}`,
    "2. 아래 번역 기준에 맞춰 전체를 빠짐없이 번역한다.",
    "3. 번역 마크다운만 출력한다. 코드 펜스로 감싸지 않는다.",
    "4. 번역 전체를 한 번의 메시지로 출력한다. 나눠 쓰지 않는다 (마지막 조각만 저장된다).",
    glossaryHint ? `\n이 논문의 용어 표기(일관성 유지):\n${glossaryHint}` : "",
    "",
    "=== 번역 기준 (docs/translation-style.md) ===",
    readDoc("translation-style.md"),
    "",
    embed(section.label, text)
  ].join("\n");
}

export function chapterPrompt(section: Section, sections: Section[], text: string, prevText: string, overviewHint: string) {
  return [
    "너는 논문을 챕터별로 해설하는 튜터다.",
    `분석할 섹션: ${section.label} (파일: ${section.file}, 약 ${section.words} 단어)`,
    "",
    "논문 전체 섹션 목록:",
    sectionIndexText(sections),
    overviewHint ? `\n논문 개요(참고):\n${overviewHint}` : "",
    "",
    "절차:",
    `1. ${NO_TOOLS} 바로 앞 섹션 원문도 연결 설명용으로 함께 넣었다.`,
    "2. 아래 형식대로 챕터 분석 마크다운을 쓴다.",
    "3. 마크다운만 출력한다. 코드 펜스로 감싸지 않는다.",
    "4. 분석 전체를 한 번의 메시지로 출력한다. 나눠 쓰지 않는다 (마지막 조각만 저장된다).",
    "",
    "=== 챕터 분석 형식 (docs/chapter-analysis-format.md) ===",
    readDoc("chapter-analysis-format.md"),
    "",
    prevText ? embed("앞 섹션 (참고)", prevText.slice(0, 6000)) : "",
    embed(`분석 대상 ${section.label}`, text)
  ].join("\n");
}

export function tutorSystemPrompt(meta: PaperMeta, sections: Section[]) {
  return [
    `지금 다루는 논문: ${meta.title || "(제목 미확인)"} (${meta.pages}쪽). 작업 폴더에 섹션별 원문(sections/), 한국어 번역(ko/), 분석(analysis/)이 있다.`,
    "섹션 목록:",
    sectionIndexText(sections),
    "",
    "=== 튜터 규칙 (docs/tutor-rules.md) ===",
    readDoc("tutor-rules.md")
  ].join("\n");
}

/**
 * 질문에 `@`로 불러온 내 서재의 다른 논문 (2026-12-07).
 * 튜터가 그 논문 폴더를 직접 읽지 않도록(작업 폴더는 지금 논문 하나) 개요와 섹션 목록만 요약해 프롬프트에 넣는다.
 */
export function refDigest(slug: string): string | null {
  const meta = readMeta(slug);
  if (!meta) return null;
  const ov = readOverview(slug);
  const list = (items: string[] | undefined) => (items || []).filter(Boolean).map((s) => `- ${s}`).join("\n");
  const parts = [
    `제목: ${ov?.title || meta.title || slug}${ov?.title_ko ? ` (${ov.title_ko})` : ""}`,
    ov?.one_line ? `한 줄 요약: ${ov.one_line}` : "",
    ov?.tldr?.length ? `핵심:\n${list(ov.tldr)}` : "",
    ov?.problem ? `문제: ${ov.problem}` : "",
    ov?.method ? `방법: ${ov.method}` : "",
    ov?.results ? `결과: ${ov.results}` : "",
    ov?.limitations?.length ? `한계:\n${list(ov.limitations)}` : "",
    ov ? "" : "(이 논문은 아직 개요 분석이 없다. 섹션 목록만 있다.)",
    `섹션 목록:\n${sectionIndexText(readSections(slug))}`
  ].filter(Boolean);
  return embed(`내 서재의 다른 논문 @${slug}`, parts.join("\n").slice(0, 6000));
}

export function askPrompt(question: string, options: { section?: Section; selection?: string; followUp: boolean; history: QaTurn[]; fresh: boolean; refBlocks?: string[] }) {
  const { section, selection, followUp, history, fresh, refBlocks = [] } = options;
  const lines: string[] = [];
  if (fresh && history.length > 0) {
    lines.push("이전 대화 요약 (최근 순):");
    history.slice(-6).forEach((turn) => {
      lines.push(`Q: ${turn.question.slice(0, 300)}`);
      lines.push(`A: ${turn.answer.slice(0, 500)}`);
    });
    lines.push("");
  }
  if (section) lines.push(`질문 범위: ${section.label} (파일 ${section.file}) — 이 섹션을 먼저 읽고 답하라.`);
  if (selection) lines.push(`사용자가 선택한 문장:\n"""\n${selection.slice(0, 2000)}\n"""`);
  if (refBlocks.length) {
    lines.push("사용자가 비교하려고 불러온 다른 논문 (요약만 있다. 이 요약에 없는 내용은 모른다고 말하라):");
    lines.push(...refBlocks);
  }
  lines.push(`질문: ${question}`);
  lines.push("");
  lines.push(followUp ? "답변 끝에 '확인 질문:' 하나를 붙여라." : "확인 질문을 붙이지 마라.");
  return lines.join("\n");
}

/**
 * 본문에서 고른 글을 그 자리에서 설명하거나 번역한다 (2026-12-07 F1). 질문 기록에는 남기지 않는다.
 * 맥락으로 그 섹션 원문 앞부분과 이 논문의 용어 표기를 넣는다.
 */
export function quickPrompt(mode: "explain" | "translate", picked: string, context: { label?: string; text?: string; glossary?: string }) {
  const head =
    mode === "explain"
      ? [
          "너는 논문 튜터다. 사용자가 논문을 읽다가 아래 글을 골랐다. 이 글이 무슨 뜻인지 한국어로 풀어라.",
          "규칙:",
          "- 3~5문장, 짧은 문단 하나나 둘. 머리말·인사말 없이 바로 설명한다.",
          "- 어려운 용어는 처음 나올 때 괄호로 쉽게 풀어 준다.",
          "- 맥락은 아래 섹션 원문을 참고한다. 원문에 없는 수치나 사실은 만들지 않는다. 모르면 모른다고 쓴다.",
          "- 도구를 쓰지 말고 바로 답한다. 답 전체를 한 번의 메시지로 쓴다."
        ]
      : [
          "너는 영어 논문을 한국어로 옮기는 번역가다. 사용자가 고른 아래 글을 자연스러운 한국어로 번역하라.",
          "규칙:",
          "- 번역문만 출력한다. 설명·머리말·따옴표를 붙이지 않는다.",
          "- 전문 용어는 처음 한 번 원어를 괄호로 함께 쓴다. 수식·기호·인용 번호([12])는 그대로 둔다.",
          "- 도구를 쓰지 말고 바로 답한다. 답 전체를 한 번의 메시지로 쓴다."
        ];
  return [
    ...head,
    context.glossary ? `\n이 논문의 용어 표기(일관성 유지):\n${context.glossary}` : "",
    "",
    mode === "explain" && context.text ? embed(`맥락: ${context.label || "섹션 원문"}`, context.text.slice(0, 6000)) : "",
    embed("사용자가 고른 글", picked.slice(0, 2000))
  ].join("\n");
}

export function figurePrompt(fig: FigureEntry, sections: Section[], texts: Record<string, string>) {
  const related = sections.filter((s) => fig.sections.includes(s.id)).slice(0, 3);
  return [
    "너는 논문의 그림·표를 본문과 연결해 설명하는 튜터다.",
    `대상: ${fig.label} (p.${fig.page}, ${fig.kind === "figure" ? "그림" : "표"}) — 이미지 파일: ${fig.file}`,
    `캡션: ${fig.caption}`,
    related.length > 0 ? `이 ${fig.kind === "figure" ? "그림" : "표"}을 언급하거나 포함하는 섹션:\n${related.map((s) => `- ${s.label} → ${s.file}`).join("\n")}` : "언급 섹션을 찾지 못했다. sections.json 을 보고 관련 섹션을 Grep 으로 찾아라.",
    "",
    "절차:",
    `1. Read 도구로 ${fig.file} 을 열어 이미지를 직접 본다.`,
    "2. 관련 섹션 원문은 아래에 넣어 두었다 (다시 읽지 말 것). 이 그림이 뒷받침하는 문장을 찾는다.",
    "3. 아래 형식대로 설명 마크다운만 출력한다. 코드 펜스로 감싸지 않는다.",
    "4. 이미지를 본 뒤 설명 전체를 한 번의 메시지로 출력한다. 나눠 쓰지 않는다.",
    "",
    "=== 그림·표 설명 형식 (docs/figure-explanation-format.md) ===",
    readDoc("figure-explanation-format.md"),
    "",
    ...related.map((s) => embed(s.label, (texts[s.id] || "").slice(0, 8000)))
  ].join("\n");
}
