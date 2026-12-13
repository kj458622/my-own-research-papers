---
name: paper-study
description: "논문 라이브러리(papers/<slug>/)의 섹션 원문으로 ① 핵심 분석 overview.json ② 섹션 한국어 번역 ko/NN.md ③ 챕터 분석 analysis/chapters/NN.md ④ 그림·표 설명 figures/<id>.md 를 만드는 스킬. '핵심 정리', '요약', '용어', '퀴즈', '번역', '전체 번역', '챕터 분석', 'N장 설명', '수식 풀이', '그림 설명', 'Figure N 설명', '표 읽는 법' 요청 시 사용."
---

# Paper Study — 핵심 분석 · 번역 · 챕터 분석

네 작업 모두 **원문(`sections/NN_*.md`)을 Read로 읽고** 기준 문서대로 쓴 뒤 **파일로 저장**한다. 이미 파일이 있으면 읽어서 재사용하고, "다시"일 때만 덮어쓴다.

## A. 핵심 분석 → `analysis/overview.json`

1. `sections.json`으로 목록 파악 → `sections/` 전부 Read (references는 훑기만).
2. `docs/analysis-schema.md`를 읽고 그 규격의 JSON을 만든다.
   - `chapters[].id`는 sections.json의 id 그대로, kind가 body/abstract/appendix인 것만.
   - glossary 8~20개, quiz 5~8개, tldr 3~5개.
3. `analysis/overview.json`에 저장하고 다시 Read해 유효한 JSON인지 확인한다.
4. `status.json`의 stage를 `analyzed`로 바꾼다.
5. 보고: 한 줄 요약 + 핵심 포인트 + 챕터 수.

## B. 번역 → `ko/NN.md`

1. 대상 섹션 결정. "전체"면 kind ∈ front/abstract/body/appendix 를 번호순으로. references 제외.
2. `docs/translation-style.md`를 읽는다. `analysis/overview.json`이 있으면 glossary 표기를 따른다.
3. 섹션 하나씩: Read → 번역 → `ko/NN.md` 저장(첫 줄 `# 번호 한국어제목 (원문 제목)`) → "N/M 완료" 알림.
4. 4,000단어가 넘는 섹션은 문단 묶음으로 나눠 번역한 뒤 이어 붙인다. 생략·요약 금지.

## C. 챕터 분석 → `analysis/chapters/NN.md`

1. 대상 섹션 Read. 앞 섹션과의 연결을 쓰려면 인접 섹션도 Read.
2. `docs/chapter-analysis-format.md` 형식으로 쓴다: 한 줄 요약 / 역할 / 핵심 개념 / 수식·그림 풀이 / 왜 이렇게 설계했나 / 흔한 오해 / 자가 점검 질문 3개.
3. 저장 후 보고: 한 줄 요약 + 핵심 개념 이름들.

## D. 그림·표 설명 → `figures/<id>.md`

1. `figures/index.json`이 없으면 `python3 scripts/extract_figures.py papers/<slug>` 를 실행한다 (캡션 "Figure N:"/"Table N:" 기준으로 잘라 `figures/<id>.png` 저장, 언급 섹션 연결).
2. 대상 그림의 PNG를 **Read로 직접 본다** (이미지 읽기). 잘려 있으면 그 사실을 적고 캡션·본문으로 설명한다.
3. `sections` 에 적힌 관련 섹션을 Read 하고 `docs/figure-explanation-format.md` 형식으로 쓴다: 무엇을 보여주나 / 읽는 법 / 본문과의 연결 / 핵심 관찰 / 자주 하는 오해.
4. `figures/<id>.md`에 저장한다. 전체 요청이면 index 순서대로 하나씩 하고 "N/M 완료"를 알린다.

## 공통 품질 기준

- 근거 위치 `(3.2절, p.4)` 표기. 원문에 없는 수치·주장 금지. 저자 주장과 분석 구분 `(저자)`/`(분석)`.
- 한국어. 처음 나오는 용어 `한국어(English)`. 수식 LaTeX `$...$`.
- 앱(`paper-tutor-app`)이 같은 파일을 읽으므로 경로·파일명·JSON 키를 바꾸지 않는다.
