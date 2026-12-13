# 하네스: My Own Research Papers (예전 이름: 논문 튜터)

## 목표

새 논문(PDF)을 넣으면 ① 섹션별 원문 분해 → ② 한국어 번역 → ③ 핵심 정리(한 줄 요약·핵심 포인트·문제/방법/결과·용어·퀴즈) → ④ 챕터별 분석 → ⑤ 그림·표 설명(이미지를 직접 보고 본문과 연결) → ⑥ 근거 기반 질의응답까지, 대학원생이 논문 한 편을 함께 공부하듯 도와주는 하네스다.

같은 결과를 두 곳에서 쓴다:
- **로컬 앱** `paper-tutor-app/` (Next.js, http://localhost:3003, 화면 이름 "My Own Research Papers": `/` 개요, `/read` 논문 읽기, `/library` 도서관) — 버튼으로 실행. 바탕화면 "My Own Research Papers 실행" 아이콘.
- **Claude Code 세션** (이 폴더에서) — 아래 트리거로 `paper-tutor-orchestrator` 스킬 실행.

두 경로 모두 `docs/*.md` 기준 문서를 프롬프트로 쓰고, 산출물을 `papers/<slug>/`에 같은 구조로 저장한다. 그래서 세션에서 만든 번역이 앱에 바로 보이고, 앱에서 한 질문이 세션에서도 이어진다.

## 트리거

논문 관련 요청이면 `paper-tutor-orchestrator` 스킬을 사용하라. 아래 표현이 들어오면 반드시 스킬을 통해 실행한다.

- 논문 넣어줘, 논문 추가, 이 PDF 분석, arXiv 번호로 논문 가져와
- 논문 번역, 챕터 번역, 섹션 번역, 전체 번역, 한국어로 옮겨줘
- 핵심 정리, 논문 요약, 한 줄 요약, 기여/한계 정리, 용어 정리, 퀴즈
- 챕터별 분석, N장 분석, 이 섹션 깊이 설명, 수식 풀이
- 그림 설명, Figure N 설명해줘, 표 읽는 법, 이 그래프 뭐야
- 논문 질문, 이 부분 모르겠어, 이 문장 설명, 왜 이렇게 했어, 확인 질문 내줘
- 라이브러리 현황, 어떤 논문 있어, 이어서 공부

논문과 무관한 일반 질문은 직접 응답해도 된다.

## 기본 원칙

- **근거는 원문이다.** 번역·분석·답변은 `papers/<slug>/sections/*.md`를 Read로 읽고 쓴다. 원문에 없는 수치나 주장을 만들지 않고, 모르면 모른다고 한다.
- **한국어로 쓴다.** 용어는 처음 나올 때 `한국어(English)` 병기. 수식·변수·고유명사는 원문 그대로.
- **파일로 남긴다.** 모든 산출물은 `papers/<slug>/` 아래 정해진 경로에 저장한다. 대화창에만 출력하고 끝내지 않는다.
- **넣으면 끝까지 한다.** 논문을 추가하면 사용자가 따로 요청하지 않아도 핵심 분석 → 전체 번역 → 챕터 분석(120단어 이상 섹션) → 그림·표 설명까지 기본으로 진행한다. 앱은 서버 파이프라인이, 세션은 오케스트레이터가 같은 순서로 한다. 사용자가 "추출만", "번역은 빼고"라고 하면 그 범위만 한다.
- **이미 있으면 다시 만들지 않는다.** 번역·분석 파일이 있으면 읽어서 쓰고, 사용자가 "다시"라고 할 때만 덮어쓴다.
- **단계별로 짧게.** 전체 번역처럼 긴 작업은 섹션 단위로 끊어 진행하고 진행 상황을 알린다.
- 반복 실수와 개선점은 `docs/compound-log.md`에 기록한다.

## 작업 파일

```
papers/<slug>/
├── paper.pdf                 원본
├── meta.json                 제목·페이지·arXiv ID·초록
├── sections.json             섹션 목록 (id·번호·제목·종류·시작 페이지·파일)
├── sections/NN_slug.md       섹션별 원문 ([p.N] 페이지 표시 포함)
├── status.json               단계·추가 시각·출처·마지막 오류
├── analysis/overview.json    핵심 분석 (docs/analysis-schema.md 규격)
├── analysis/chapters/NN.md   챕터 분석 (docs/chapter-analysis-format.md 형식)
├── ko/NN.md                  섹션별 한국어 번역 (docs/translation-style.md 기준)
├── figures/index.json        그림·표 목록 (id·캡션·페이지·관련 섹션) — scripts/extract_figures.py
├── figures/<id>.png, <id>.md 잘라낸 이미지와 설명 (docs/figure-explanation-format.md 형식)
└── qa/history.json, qa/session.json   질의응답 기록과 Claude 세션 ID
```

`<slug>`는 PDF 파일명(또는 제목)을 소문자-하이픈으로 바꾼 것이다. 추출은 `scripts/extract_pdf.py <pdf> <papers/slug>`가 한다.

## 참고 문서

- 전체 워크플로우: `docs/harness-paper-tutor-workflow.md`
- 핵심 분석 규격: `docs/analysis-schema.md`
- 번역 기준: `docs/translation-style.md`
- 챕터 분석 형식: `docs/chapter-analysis-format.md`
- 그림·표 설명 형식: `docs/figure-explanation-format.md`
- 튜터 규칙: `docs/tutor-rules.md`
- 참고한 오픈소스 스킬: `docs/reference-skills.md`
- 개선 기록: `docs/compound-log.md`
- 앱 실행·윈도우 설치: `README.md`

## 이 공개본에 대해

- 개인용 동기화 스크립트와 내 컴퓨터 경로가 든 실행 파일은 뺐다. 논문은 CC BY 4.0으로 공개된 샘플 3편만 넣었다(`README.md`의 "샘플 논문과 라이선스").
- 올리지 않는 것: `node_modules/`, `.next/`, `out/`, `library/`(첫 화면을 열 때 자동으로 만들어짐), `papers/*/pages/`, `papers/*/qa/session.json`(질문 대화 번호는 그 컴퓨터의 Claude에만 있음), `trash/`, `.env*`(`.env.example` 제외)
- 윈도우에서 Claude·파이썬·pdftotext를 못 찾으면 환경변수 `CLAUDE_BIN`, `PYTHON_BIN`, `PDFTOTEXT`로 위치를 직접 지정한다.
- 앱에는 로그인이 없다. 윈도우에서도 `127.0.0.1`에서만 열고 인터넷에 열지 않는다.

## 실행 지침

1. 요청 유형을 판단한다 (추가 / 핵심 분석 / 번역 / 챕터 분석 / 그림 설명 / 질문 / 현황).
2. `papers/`를 보고 대상 논문을 찾는다. 없으면 PDF 경로나 arXiv ID를 받아 `scripts/extract_pdf.py`로 추출한다.
3. 새로 추가한 논문이면 추출 직후(`extract_pdf.py` + `extract_figures.py`) 핵심 분석 → 전체 번역 → 챕터 분석 → 그림·표 설명을 순서대로 이어서 한다 (이미 있는 파일은 건너뜀). 긴 작업이므로 단계마다 진행 상황을 알린다.
4. 해당 단계의 기준 문서를 읽고 산출물을 만든다. 파일로 저장한다.
5. 자체 검토: 근거 위치가 붙었는가, 원문에 없는 내용이 없는가, 용어 표기가 일관되는가, 파일 경로가 맞는가.
6. 결과 요약과 저장 경로를 사용자에게 알리고, 다음에 할 수 있는 일(챕터 분석·질문)을 한 줄 안내한다.

**변경 이력:**
| 날짜 | 변경 내용 | 대상 | 사유 |
|------|----------|------|------|
| 2026-11-03 | 초기 구성 — 추출 스크립트, 4개 에이전트, 4개 스킬, 기준 문서, Next.js 앱, 바탕화면 런처 | 전체 | 논문 튜터 하네스 신규 구축 |
| 2026-11-03 | 자동 파이프라인 — 논문을 넣으면 버튼 없이 핵심 분석 → 번역 → 챕터 분석까지 기본 실행 (`lib/pipeline.ts`, 진행률 표시, 재개 버튼). 세션 오케스트레이터도 같은 기본값 | 앱, CLAUDE.md, 스킬 | 사용자 요청: 번역·분석을 기본 동작으로 |
| 2026-11-03 | 그림·표 — `scripts/extract_figures.py`로 캡션 기준 잘라내기, Claude가 이미지를 읽고 설명(`figures/<id>.md`), 본문 옆 그림 패널·"Figure N" 클릭 이동·그림 탭. 자동 파이프라인에 figures 레인 추가 | 앱, 스크립트, docs, 스킬 | 사용자 요청: 그림을 본문과 함께 이해 |
| 2026-11-05 | 추가·속도 — 드래그 앤 드롭·여러 파일 동시 추가, 추출 비동기화, 원문을 프롬프트에 직접 넣어 Read 왕복 제거(stdin 전달), 작업 큐 동시 실행(기본 4), 모델 Opus 5.5 + effort medium, 최신 CLI 자동 선택 | 앱 | 사용자 요청: 드래그·다중 추가, 자동 분석 속도 |
| 2026-11-30 | 나만의 도서관·위키 — `/library` 화면(서가·태그·읽기 상태·중복·논문 잇기·검색과 저장 검색·다음에 읽을 논문), LLM 위키 층(개념·비교 페이지, 가져오기·묻기·점검, `wiki/index.md`·`log.md`·`LIBRARY.md`), 도서관 관계도, arXiv 관심 분야 검색(검색어만 밖으로 나감·고른 논문만 받기), 논문별 다이어그램(방법 흐름도·개념 지도, Mermaid 글자로 저장·편집), 논문 화면 "내 카드" 탭(메모·한 줄 평은 사용자만 씀) | 앱(`lib/wiki.ts`, `lib/wikiAi.ts`, `app/library`, `app/api/library/*`, `components/Mermaid.tsx`·`PaperDiagrams.tsx`·`PaperCard.tsx`) | 사용자 요청: 관심 분야 찾기·다이어그램·나만의 도서관 구현 (인용 관계 기반 핵심 연구 고르기는 아직 없음) |
| 2026-11-30 | 앱 이름을 "My Own Research Papers"로 바꿈. 첫 화면 `/`를 개요 페이지로 새로 만듦(내 서가 책등, 네 단계, 이어서 할 것, 지키는 약속). 논문 읽기 화면은 `/read`로 옮기고 링크를 `/read?paper=`로 바꿈 | 앱(`app/page.tsx`, `app/read/page.tsx`, `app/library/page.tsx`, `components/PaperCard.tsx`, `app/layout.tsx`, `app/globals.css`) | 사용자 요청: 이름 변경과 전체를 소개하는 첫 화면 |
| 2026-11-30 | 바탕화면 아이콘·앱 메뉴 이름을 "My Own Research Papers 실행"으로, README·실행 매뉴얼·실행 스크립트 알림·이 문서 제목의 이름을 바꿈 (폴더·명령 이름 `paper_tutor`, `paper-tutor-start`는 그대로) | `~/Desktop/My Own Research Papers 실행.desktop`, `~/.local/share/applications/paper-tutor.desktop`, `README.md`, `RESTART_RUNBOOK.md`, `scripts/start-paper-tutor.sh`, `CLAUDE.md` | 사용자 요청: 이름도 바꾸기 |
| 2026-11-30 | 디자인 점검 5개 항목 반영 — 같은 그림자·카드 안의 카드 제거(선으로 나눔), 대문자·자간 넓힌 라벨 제거, 가운뎃점(·) 나열을 간격 둔 항목·통계 줄·진짜 메뉴로 바꿈(낱말은 그대로), 본문 굵기 보통·글자 크기 단계 정리·한글 글꼴 하나(Noto Sans CJK KR), 세 화면(`/`, `/read`, `/library`) 위쪽 막대를 하나로 통일(제목은 화면마다 하나). 함께 고친 것: 섹션 목록이 제목 줄 밑에 가려지던 문제, 휴대폰 폭에서 논문 읽기 화면이 잘리고 도서관 표가 넘치던 문제(표만 옆으로 밀어 보게 함) | 앱(`app/globals.css`, `app/page.tsx`, `app/read/page.tsx`, `app/library/page.tsx`, `components/Meta.tsx`, `components/AppBar.tsx`) | 사용자 요청: frontend-design 점검 5개 항목 전부 반영. 고치기 전 백업 `~/2026/backups/paper_tutor_app_before_design_20261130.tar.gz` |
| 2026-11-30 | 디자인을 "서재·도서 목록 카드" 느낌으로 바꿈 — 개요의 내 서가를 나무 책장(논문마다 정해진 표지 색, 쪽수만큼 높은 책등, 읽는 중은 빨간 책갈피·끝은 금색 띠, 처음 열 때 책이 꽂히는 움직임 한 번)으로, 책등에 마우스·Tab을 두면 줄 쳐진 목록 카드가 나오게 함. 같은 표지 색을 논문 읽기 목록·제목 옆·도서관 표·다음에 읽을 논문에도 씀. 개념·비교의 AI 초안/확인함/다시 볼 것에 새싹·나무·시든 잎 그림을 붙임. 기록(log.md)을 시간 줄로 보여 줌. 색(종이빛 초록 바탕·남색 글자)과 제목 글꼴(C059) 바꿈. 책장 설명 문구를 "책장 읽는 법" 다섯 줄로 바꿈. 함께 고친 것: 휴대폰 폭에서 개념 근거의 긴 파일 경로와 목록(index.md) 표가 화면을 밀어내던 문제 | 앱(`app/globals.css`, `app/page.tsx`, `app/read/page.tsx`, `app/library/page.tsx`, `components/AppBar.tsx`, 새 파일 `components/cloth.ts`, `components/Growth.tsx`) | 사용자 요청: 너무 형식적이라 재미가 없으니 LLM Wiki 같은 사이트를 참고해 바꾸기. 참고: llmwiki.app, maggieappleton.com/garden(자라는 단계 표시), notes.andymatuschak.org, Quartz. 고치기 전 백업 `~/2026/backups/paper_tutor_app_before_redesign_20261130.tar.gz` |
| 2026-11-30 | 읽기 전용 공개 보기판 추가 — `npm run showcase`가 API를 뺀 복사본(`.showcase-build`)에서 `NEXT_PUBLIC_SHOWCASE=1`로 정적 빌드하고(`out/`), 실행 중인 앱에서 요약·해설·개념 위키·관계도 자료를 `out/data/*.json`으로 뽑음. 원문·번역·그림·PDF·질문 기록·기록/규칙/점검은 싣지 않고 arXiv 링크로 대신함. 초록 속 이메일은 가리고 경로는 비움. 화면에서는 쓰기·AI 버튼과 다이어그램·내 카드·묻기·점검·논문 찾기·기록 탭을 숨김. 배포 폴더 `~/2026/paper_tutor/deploy-aipoilcy`(GitHub kj458622/AIpoilcy)에 `out/` + `vercel.json`(cleanUrls)을 올려 https://20264043yang.vercel.app 으로 공개 | 앱(`scripts/build-showcase.mjs`, `scripts/export-showcase.mjs`, `lib/showcase.ts`, `components/ShowcaseShim.tsx`, `next.config.mjs`, `app/layout.tsx`, `app/read/page.tsx`, `app/library/page.tsx`, `components/AppBar.tsx`, `components/PaperCard.tsx`, `components/PaperDiagrams.tsx`, `app/globals.css`, `package.json`) | 사용자 요청: GitHub(AIpoilcy)를 통해 Vercel에 올리기. 수업 페이지를 덮어씀(이전 `index.html` 백업: gist_deployment `04_memo/backup/aipoilcy_index_before_20261130.html`) |
| 2026-11-30 | arXiv 번호 추출을 첫 쪽에서만 찾도록 고침(전체에서 찾으면 참고문헌의 다른 논문 번호를 가져옴). 틀린 번호 바로잡음: pi3slam 2001.10773 → 2512.06868, paper·paper-2(SuperMap) 2504.06994 → 2608.22896. 공개판 내보내기에서 paper-2(paper와 같은 PDF)를 뺌(`HIDE`). 공개판 개요 바닥글에 만든 사람·날짜·출처 줄 추가. 다시 배포(AIpoilcy 2a5cd6f) | `scripts/extract_pdf.py`, `papers/{pi3slam,paper,paper-2}/meta.json`, 앱(`scripts/export-showcase.mjs`, `app/page.tsx`, `app/globals.css`) | 사용자 요청: 확인 필요 세 항목 고치기. 고치기 전 백업 `~/2026/backups/paper_tutor_arxiv_fix_20261130/` |
| 2026-12-02 | 윈도우 PC에서도 전체 앱(추가·분석·번역·질문)을 쓰고, 비공개 GitHub로 두 컴퓨터의 자료를 맞추게 함 — 윈도우의 claude.exe·Miniconda 파이썬·pdftotext 찾기, 한글 윈도우용 UTF-8 강제, 저장 경로의 `\`를 `/`로 맞춤, `~`를 홈 폴더로 바꿈. git 저장소 시작(`.gitignore`에서 PDF도 올리게 바꿈, `.gitattributes`로 줄바꿈 통일), 윈도우 실행·올리기 파일(`windows-start.bat`, `windows-upload.bat`), 리눅스 맞추기(`scripts/sync.sh`), 설치 안내(`WINDOWS_SETUP.md`) | 앱(`lib/claude.ts`, `lib/library.ts`, `lib/wiki.ts`, `app/api/papers/route.ts`, `app/api/library/route.ts`), `scripts/extract_pdf.py`, 루트 새 파일 | 사용자 요청: 읽기 전용판 말고 다른 컴퓨터(윈도우)에서 실제로 쓰기, 자료는 비공개 GitHub로 맞추기. 고치기 전 백업 `~/2026/backups/paper_tutor-winport-20261202-1248/` |
| 2026-12-07 | 읽기 상태 자동 반영 — 내가 상태를 고른 적 없이 '읽을 것'인 논문에 질문 기록·메모·한 줄 평이 있으면 '읽는 중'으로 보여 줌(파일은 안 바꾸고 읽을 때 계산, 도서관 카드에 '질문 기록으로 표시'). 직접 고르면 그 상태를 따름 | `lib/wiki.ts`(`readCard`·`writeCard`), `app/library/page.tsx`, `components/PaperCard.tsx` | 사용성 6번: 상태를 손으로 바꾸지 않으면 다음 읽을 논문 추천이 비어 있음 |
| 2026-12-07 | 원문·번역 칸 넓히기 — 1600px보다 좁으면 왼쪽 섹션 목록을 숨기고 본문 위 ◀ 선택 ▶ 로 옮김, 그림·표 패널과 원문·번역 줄은 칸 너비에 따라 옆/아래로 쌓음(컨테이너 쿼리) | `app/globals.css`, `app/read/page.tsx` | 사용성 1번: 1280px 화면에서 그림·표를 열면 글 칸이 약 57px까지 줄었음 |
| 2026-12-07 | 읽기 화면 버튼 정리 — 아직 안 한 일만 버튼으로 두고 다시 번역·다시 분석·삭제는 ⋯ 메뉴로, '질문' 버튼 하나로 고른 문장 또는 섹션을 물음 | `components/MoreMenu.tsx`(새 파일), `app/read/page.tsx`, `app/globals.css` | 사용성 2번: 버튼이 많아 무엇을 눌러야 할지 헷갈림 |
| 2026-12-07 | 질문 답 스트리밍 — 답을 쓰는 대로 화면에 보이고(NDJSON), '멈추기'를 누르면 claude 프로세스를 끝내고 기록에 남기지 않음. stream-json 은 `--verbose` 필요(CLI 2.1.317 확인) | `lib/claude.ts`(`runClaudeStream`), `app/api/papers/[slug]/ask/route.ts`, `app/read/page.tsx` | 사용성 5번: 답이 다 끝날 때까지 빈 화면으로 기다려야 했음 |
| 2026-12-07 | 다시 보기 브리핑 탭 — 핵심 분석과 챕터 분석의 한 줄 요약을 슬라이드로 넘기고 브라우저의 한국어 읽어 주기(Web Speech API)로 들음. AI를 새로 부르지 않음. 범위(중요도 높은 챕터만/모든 챕터)·속도·목소리·자동 넘김, ← → 키, 챕터 장에서 본문 열기. 수식·쪽수 표시는 읽지 않음(수식은 "수식"으로, 조사도 맞춤) | `lib/briefing.ts`(새 파일), `components/Briefing.tsx`(새 파일), `app/read/page.tsx`, `app/globals.css` | 기말 발표용 차별점: 영상 생성 도구(Paper2Video) 대신 이미 만든 분석으로 비용 없이 다시 보기. 소리는 한국어 목소리가 있는 브라우저에서만 남(내장 미리보기 창에는 목소리 없음) |
| 2026-12-07 | PDF + 번역 보기 — 원본 PDF 쪽을 그림으로 놓고 그 위에 투명한 글자 층을 얹어(서버가 pdfplumber로 쪽 그림·글자 위치를 만듦) 번역과 나란히 봄. 화면 가까이 온 쪽만 불러오고, 쪽을 못 그리면 브라우저 내장 PDF 뷰어로 대신함. PDF 문장을 드래그하면 "이 부분을 질문할까요?" 말풍선. 쪽 캐시 `papers/*/pages/`는 git에서 뺌 | `components/PdfPages.tsx`(새 파일), `app/api/papers/[slug]/page/route.ts`(새 파일), `app/api/papers/[slug]/pdf/route.ts`, `scripts/render_page.py`(새 파일), `app/read/page.tsx`, `app/globals.css`, `.gitignore` | 사용자 요청: 글만 많아 직관적이지 않으니 PDF 원본과 번역을 함께 보고, PDF 문장을 드래그하면 질문할지 묻기 |
| 2026-12-07 | Notion으로 보내기 — 논문 개요·내 메모·감상·질문 기록을 논문마다 Notion 페이지 하나로 보냄(Notion-Version 2026-03-11). 연결 키(`NOTION_TOKEN`)와 보낼 곳(`NOTION_PARENT_PAGE_ID`)은 `paper-tutor-app/.env.local`에서 서버만 읽고 화면에 돌려주지 않음. 보낸 페이지와 만든 블록 번호는 `papers/<slug>/notion.json`에 적음 | `lib/notion.ts`, `lib/notionBlocks.ts`, `components/NotionSend.tsx`, `app/api/papers/[slug]/notion/route.ts`(모두 새 파일), `app/read/page.tsx` | 사용자 요청: 내 카드 메모·감상, 질문 기록, 논문 개요를 Notion에 정리. 실제 Notion으로는 아직 보내 보지 않음(가짜 응답으로만 확인) |
| 2026-12-07 | 벤치마킹 반영 F1–F7 (Moonlight·alphaXiv의 공개 화면만 써 보고 코드는 새로 씀) — F1 고른 글 위 도구줄(설명·번역·카드 저장·질문), 설명은 그 자리 말풍선. F2 질문 시작 카드 4개. F3 고른 글을 인용으로 붙이고 `@`로 내 서재의 다른 논문을 많아야 3편 불러와 비교해 묻기. F4 본문 인용 번호에 참고문헌 카드(내 서재에 있으면 열기, 없으면 논문 찾기로). F5 개요 문장마다 출처 절, 누르면 본문 그 자리로. F6 논문 머리 동작 줄(읽기 상태·내 카드·인용 복사·원문). F7 챕터 분석의 핵심 문장을 본문에 옅게 칠함(문제·방법·결과, 규칙으로 고르므로 틀릴 수 있음) | F1 `app/api/papers/[slug]/explain/route.ts`(새 파일), `lib/prompts.ts`. F3 `app/api/papers/[slug]/ask/route.ts`. F4 `components/CiteCard.tsx`·`lib/references.ts`(새 파일), `components/FigText.tsx`, `components/Markdown.tsx`, `lib/library.ts`, `lib/types.ts`, `app/library/page.tsx`. F5 `lib/sourceMatch.ts`(새 파일). F6 `lib/cite.ts`·`lib/cardEvents.ts`(새 파일), `components/MoreMenu.tsx`, `components/PaperCard.tsx`. F7 `lib/highlight.ts`(새 파일), `components/ParallelView.tsx`. 모두 `app/read/page.tsx`, `app/globals.css` | 사용자 요청: 비슷한 논문 읽기 도우미를 분석해 다 고치기. 목록과 근거는 gist_deployment `04_memo/benchmark_moonlight_alphaxiv.md` |
| 2026-12-07 | 화면 정리 D1–D6, D8 — D1 읽기 화면 왼쪽 열을 얇은 책등 줄로 접기. D2 질문을 오른쪽 AI 튜터 패널로. D3 탭을 읽기/이해/내 것 세 묶음으로. D4 모델 이름 같은 개발자용 정보를 설정 창 안으로. D5 서재를 표 대신 책등 색 띠가 있는 카드로(좁은 화면에서는 한 줄에 하나), 탭 줄은 다섯 개만 두고 점검·기록·규칙은 메뉴로. D6 첫 화면 맨 위에 이어 읽기(최근 논문)와 논문 추가 칸. D8 rea로 빌드를 재어 보니 첫 화면 코드는 가볍고 기다림은 처리 시간이라, 자동 처리 중일 때 "끝난 섹션부터 읽을 수 있다"는 안내 한 줄을 더함. D7(색·글꼴 방향)은 사용자가 고를 차례 | D1–D3·D8 `app/read/page.tsx`. D4 `components/Popover.tsx`(새 파일). D5 `app/library/page.tsx`. D6 `lib/recent.ts`·`components/AddPaperBox.tsx`(새 파일), `app/page.tsx`, `app/read/page.tsx`. 모두 `app/globals.css` | 벤치마킹 D 목록과 지난 분석 8-3. D8 기록은 gist_deployment `04_memo/d8_first_screen_weight.md` |
| 2026-12-07 | 질문에 '나만의 에이전트 플랫폼'(acp-starter) 엔진 쓰기 — AI 튜터 설정의 "답할 엔진"에서 Claude(기본, `claude -p`) 말고 Claude·Gemini(플랫폼)를 고름. `scripts/acp_bridge.py`를 `python -I -B`로 불러 엔진의 답 조각을 받고, 엔진은 논문 폴더 안에서 읽기·찾기만 허락(쓰기·명령·인터넷·폴더 밖 경로는 거절). 매번 새 대화로 시작해 최근 대화 요약을 함께 보냄. 멈추면 SIGTERM으로 엔진을 닫음. 번역·분석 같은 일괄 처리는 그대로 `claude -p`. acp-starter 파일과 안전 설정은 바꾸지 않음. 폴더는 `ACP_STARTER_DIR`로 바꿀 수 있음 | `scripts/acp_bridge.py`, `lib/acp.ts`, `app/api/engines/route.ts`(모두 새 파일), `app/api/papers/[slug]/ask/route.ts`, `app/read/page.tsx`, `app/globals.css` | 벤치마킹 메모 5장의 ACP 계획. 가짜 엔진으로 허락 규칙·멈춤·오류를 확인하고 화면은 가짜 답으로 확인함. 실제 엔진 시험(Claude 플랫폼, 질문 1개): 플랫폼의 Claude 엔진이 로그인되어 있지 않아 'Authentication required'로 멈춤. 앱은 오류를 그대로 보여 주고 질문 기록·도서관 파일은 바뀌지 않음. 로그인(`python login.py claude`)은 사용자가 직접 함 |
