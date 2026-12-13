# 논문 튜터 하네스 워크플로우

이 문서는 Claude Code 에이전트가 논문 한 편을 "추가 → 핵심 분석 → 번역 → 챕터 분석 → 질의응답"으로 공부시키는 절차다. 뉴스 브리핑 하네스(`2026/harness engineering_news`)의 구조를 논문 학습에 맞게 옮겼다.

## 하네스 엔지니어링 적용 방식

| 개념 | 논문 튜터 적용 |
| --- | --- |
| PM 브레인스토밍 | 대상 논문·작업 종류·범위(전체/챕터) 확정 |
| 실행 계획 | 어떤 파일을 만들고 유지할지, 예상 소요 |
| 서브 에이전트 | 전체 번역을 병렬로 요청했을 때만 섹션 묶음별 translator |
| TDD 대신 품질 체크리스트 | 근거 위치·무근거 주장·용어 일관성·파일 경로·JSON 유효성 |
| 리뷰 | 산출물 자체 검토 후 수정 |
| 머지 | `papers/<slug>/` 아래 정해진 경로에 저장 → 앱이 바로 읽음 |
| Compound Engineering | `docs/compound-log.md`에 반복 실수·개선 누적 |

## Phase 0: 요청 유형 판별

| 유형 | 예시 | 담당 | 산출물 |
| --- | --- | --- | --- |
| 추가 | "이 PDF 넣어줘", "1706.03762" | paper-ingestor → analyst → translator → analyst | 추출 + `overview.json` + `ko/*.md` + `chapters/*.md` (기본값: 끝까지) |
| 핵심 분석 | "핵심 정리", "요약" | paper-analyst | `analysis/overview.json` |
| 번역 | "3장 번역", "전체 번역" | paper-translator | `ko/NN.md` |
| 챕터 분석 | "3.2절 깊이", "수식 풀이" | paper-analyst | `analysis/chapters/NN.md` |
| 질문 | "왜 √d_k?", "이 문장 설명" | paper-tutor | `qa/history.json` |
| 현황 | "어떤 논문 있어" | 오케스트레이터 | 진행 상황 표 |

## Phase 1: 계획

- 대상 slug, 작업 종류, 섹션 범위, 기존 산출물 재사용 여부, 예상 소요(핵심 분석 2~5분, 섹션 번역 1~4분, 챕터 분석 1~4분, 질문 30초~3분)를 정한다.
- 긴 작업은 섹션 단위로 끊어 진행 상황을 알린다.

## Phase 2: 실행 기준

- 핵심 분석: `docs/analysis-schema.md`
- 번역: `docs/translation-style.md`
- 챕터 분석: `docs/chapter-analysis-format.md`
- 그림·표 설명: `docs/figure-explanation-format.md` (PNG를 Read로 직접 본다)
- 질의응답: `docs/tutor-rules.md`

앱(`paper-tutor-app/lib/prompts.ts`)은 이 문서들을 그대로 프롬프트에 넣는다. 기준을 바꾸려면 문서만 고치면 앱과 세션이 함께 바뀐다.

## Phase 3: 리뷰 체크리스트

- [ ] 근거 위치 `(N절, p.M)`가 붙었다
- [ ] 원문에 없는 수치·주장이 없다 (저자/분석 구분)
- [ ] 용어 표기가 overview.glossary ↔ 번역 ↔ 분석에서 일치한다
- [ ] 파일이 정해진 경로에 있고 JSON은 파싱된다
- [ ] 번역은 생략 없이 원문 길이와 비슷하다

## Phase 4: Compound 기록

템플릿별 섹션 오탐, 자주 깨지는 수식, 좋은 프롬프트 수정 등 다음 실행에 도움이 되는 것만 `docs/compound-log.md`에 남긴다.

## 앱과의 관계

```
Claude Code 세션 ──┐
                   ├──▶ papers/<slug>/ (같은 파일) ◀──┐
paper-tutor-app ───┘                                  │
  (localhost:3003, 버튼 → claude -p 호출)             └── docs/*.md (같은 기준)
```

앱은 `claude -p --output-format json --allowedTools Read,Grep,Glob` 로 이 컴퓨터에 로그인된 Claude Code를 호출한다. 질의응답은 `--resume <session_id>`로 같은 논문의 대화를 잇는다.

## 자동 파이프라인 (앱)

논문을 넣으면 `lib/pipeline.ts`가 백그라운드로 하나의 작업 큐(핵심 분석 → 섹션 순서대로 [번역, 챕터 분석] → 그림)를 **동시 실행 풀**(서버 전체 `PIPELINE_CONCURRENCY`, 기본 4)로 처리한다. 핵심 분석을 기다리지 않는다. 섹션 원문은 프롬프트에 직접 넣어(stdin) Claude가 파일을 다시 읽는 왕복을 없앴다. 모델은 `claude-opus-5-5`, `--effort medium`. 그림·표는 추가 시 `scripts/extract_figures.py`가 캡션 기준으로 잘라 둔다. 진행률은 `status.json`의 `pipeline`에 기록되고 화면 상단에 표시된다. 서버가 재시작돼 끊기면 "남은 작업 이어서 하기"로 재개하며, 이미 만든 파일은 건너뛴다. 환경 변수 `AUTO_PIPELINE`(기본 `overview,translate,chapters`)과 `AUTO_CHAPTER_MIN_WORDS`(기본 120)로 조정한다.

실측(Transformer 15쪽, 기본 모델): 핵심 분석 약 5분, 짧은 섹션 번역 11~20초, 질문 답변 약 40초.
