---
name: paper-tutor-orchestrator
description: "논문 튜터 하네스의 오케스트레이터. '논문 넣어줘', '논문 추가', 'arXiv 번호로 가져와', '논문 번역', '챕터 번역', '전체 번역', '핵심 정리', '논문 요약', '한 줄 요약', '용어 정리', '퀴즈', '챕터별 분석', 'N장 분석', '수식 풀이', '논문 질문', '이 부분 모르겠어', '이 문장 설명', '왜 이렇게 했어', '확인 질문', '라이브러리 현황', '어떤 논문 있어', '이어서 공부' 요청 시 반드시 이 스킬을 사용하라. 후속 작업(다시 번역, 재분석, 부분 수정)도 포함."
---

# Paper Tutor Orchestrator

논문 한 편을 추가 → 핵심 분석 → 번역 → 챕터 분석 → 질의응답 순서로 함께 공부하게 해주는 통합 스킬. 로컬 앱(`paper-tutor-app/`)과 같은 파일 구조·기준 문서를 쓴다.

기준 문서:
- 워크플로우: `docs/harness-paper-tutor-workflow.md`
- 핵심 분석 규격: `docs/analysis-schema.md` · 번역: `docs/translation-style.md` · 챕터 분석: `docs/chapter-analysis-format.md` · 튜터: `docs/tutor-rules.md`
- 개선 기록: `docs/compound-log.md`

## 실행 모드

기본은 **순차 실행**(현재 에이전트가 직접 수행). 새 논문 추가는 "추출 → 핵심 분석 → 전체 번역 → 챕터 분석"을 한 번에 끝까지 하는 것이 기본값이다(앱의 자동 파이프라인과 동일). 전체 번역처럼 섹션이 많고 사용자가 병렬을 요청하면 paper-translator 서브 에이전트를 섹션 묶음별로 띄운다.

| 에이전트 | 역할 | 스킬 | 출력 |
|---------|------|------|------|
| paper-ingestor | PDF 추가·섹션 분해 | paper-ingest | `papers/<slug>/sections/*`, `meta.json`, `sections.json` |
| paper-analyst | 핵심 분석·챕터 분석 | paper-study | `analysis/overview.json`, `analysis/chapters/NN.md` |
| paper-translator | 섹션 번역 | paper-study | `ko/NN.md` |
| paper-tutor | 질의응답 | paper-qa | `qa/history.json` |

## Phase 0: 요청 유형 판별

| 유형 | 예시 | 처리 |
|------|------|------|
| 추가 | "이 PDF 넣어줘", "1706.03762 가져와" | paper-ingest(텍스트+그림 추출) → **곧바로** paper-study(overview) → 전체 번역 → 챕터 분석(120단어 이상 섹션) → 그림·표 설명 순서로 끝까지 진행. 사용자가 범위를 줄이면 그만큼만 |
| 그림 설명 | "Figure 2 설명해줘", "이 표 읽는 법" | paper-study(D. 그림·표) — PNG를 Read로 보고 본문과 연결 |
| 핵심 분석 | "핵심 정리해줘", "요약해줘" | paper-study(overview) |
| 번역 | "3장 번역", "전체 번역" | paper-study(translate) 섹션 단위 |
| 챕터 분석 | "3.2절 깊이 설명", "수식 풀어줘" | paper-study(chapter) |
| 질문 | "왜 √d_k로 나눠?", "이 문장 설명" | paper-qa |
| 현황 | "어떤 논문 있어", "이어서" | `papers/*/status.json`·파일 존재로 진행 상황 표 출력 |

대상 논문이 불분명하면 `papers/` 목록을 보여주고 고르게 한다. 논문이 하나뿐이면 그것으로 진행한다.

## Phase 1: 준비

1. `papers/<slug>/sections.json`을 읽어 섹션 목록(id·제목·종류)을 파악한다.
2. 이미 있는 산출물(`analysis/overview.json`, `ko/*.md`, `analysis/chapters/*.md`, `qa/history.json`)을 확인한다. 있으면 재사용한다.
3. 긴 작업(전체 번역, 여러 챕터 분석)은 순서와 예상 소요를 한 줄로 알리고 시작한다.

## Phase 2: 실행

각 스킬의 절차를 따른다. 핵심은:
- **추출**: `python3 scripts/extract_pdf.py <pdf> papers/<slug>` 실행, `status.json` 기록.
- **핵심 분석**: 섹션 전부 Read → `docs/analysis-schema.md` 규격 JSON → `analysis/overview.json` 저장 → 다시 읽어 파싱 확인.
- **번역**: 섹션 하나씩 Read → `docs/translation-style.md` → `ko/NN.md`. references 제외.
- **챕터 분석**: 섹션 Read(+인접 섹션) → `docs/chapter-analysis-format.md` → `analysis/chapters/NN.md`.
- **그림·표**: `figures/index.json`(없으면 `scripts/extract_figures.py`) → PNG Read → `docs/figure-explanation-format.md` → `figures/<id>.md`.
- **질문**: 관련 섹션 Read → `docs/tutor-rules.md` → 답변 → `qa/history.json`에 추가.

## Phase 3: 리뷰 (품질 게이트)

- 근거 위치 `(N절, p.M)`가 붙었는가 / 원문에 없는 수치·주장이 없는가
- 용어 표기가 overview.glossary·번역·분석 사이에서 일치하는가
- 파일이 정해진 경로에 저장됐고 JSON은 파싱되는가
- 번역은 생략 없이 원문 길이와 비슷한가

문제가 있으면 수정 후 다시 검토한다.

## Phase 4: Compound 기록

반복될 수 있는 실수(예: 특정 학회 템플릿의 섹션 오탐, 자주 깨지는 수식 표기)와 개선 방식을 `docs/compound-log.md`에 기록한다. 단발성 메모는 남기지 않는다.

## Phase 5: 최종 보고

1. 만든/갱신한 파일 경로를 나열한다.
2. 핵심 분석이면 한 줄 요약 + 핵심 포인트, 번역이면 섹션 수, 챕터 분석이면 핵심 개념 이름, 질문이면 답을 보여준다.
3. 다음에 할 수 있는 일을 한 줄로 안내한다 (예: "3장 챕터 분석이나 질문을 이어갈 수 있다"). 앱(http://localhost:3003)에서도 같은 결과를 볼 수 있다고 알린다.

## 데이터 흐름

```
PDF ──extract_pdf.py──▶ papers/<slug>/sections/NN.md + sections.json + meta.json
                              │
         ┌────────────────────┼─────────────────────┐
         ▼                    ▼                     ▼
  analysis/overview.json   ko/NN.md        analysis/chapters/NN.md
   (핵심·용어·퀴즈)        (번역)              (챕터 분석)
         └────────────────────┴─────────────────────┘
                              ▼
                      qa/history.json (질의응답, 근거 = sections/)
```

## 에러 핸들링

| 상황 | 전략 |
|------|------|
| PDF에 텍스트 없음 | OCR 필요 안내, 폴더 삭제 |
| 섹션 분해 실패(본문 섹션 <2) | front-matter 전체 텍스트로 overview만 생성, compound-log에 템플릿 기록 |
| overview JSON 파싱 실패 | 1회 재생성, 재실패 시 원문 그대로 `analysis/overview.raw.txt`에 저장 후 사용자에게 알림 |
| 번역 중 일부 섹션 실패 | 실패 섹션 목록을 알리고 나머지는 저장 |
| 질문이 논문 범위 밖 | "원문 밖 설명:"으로 구분해 답하고, 관련 섹션이 없음을 명시 |
