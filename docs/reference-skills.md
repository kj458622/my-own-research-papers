# 참고한 오픈소스 스킬·플러그인 (2026-11-03 조사)

이 하네스를 설계할 때 GitHub에서 찾아 본 Claude Code 논문 스킬들이다. 한국어 튜터 + 로컬 앱 + 챕터 단위 Q&A를 한 번에 해주는 것은 없어서, 아래 아이디어를 조합해 직접 구현했다.

| 저장소 | 무엇을 하나 | 가져온 아이디어 |
| --- | --- | --- |
| [alaliqing/claude-paper](https://github.com/alaliqing/claude-paper) | PDF/arXiv → 요약·심화 자료·Q&A·코드 데모, Nuxt 로컬 웹뷰어(포트 5815). `/claude-paper:summary`, `:study`, `:webui` | 논문 폴더 구조(`paper.txt`, `meta.json`, `summary`, `qa`), 로컬 웹뷰어 |
| [47zzz/paper-assistant](https://github.com/47zzz/paper-assistant) | 로컬 우선 논문 워크스페이스. PDF 리더에서 문장 선택 → Explain/Ask를 `claude` CLI로 처리. `/paper-survey` 스킬 | 선택 문장 질문, headless `--allowedTools` 제한 호출 |
| [zoo3323/paper-summary](https://github.com/zoo3323/paper-summary) | 영어 논문 PDF → 한국어 번역본·요약본·용어사전 HTML 3종 (PyMuPDF) | 번역·요약·용어사전 3분할, 수식 MathJax |
| [maenjh/ko-paper](https://github.com/maenjh/ko-paper) | BabelDOC으로 레이아웃 유지 한국어 PDF 번역. 용어집 우선순위(사용자 > 논문별 > 도메인 > 자동) | 용어 표기 일관성(glossary 힌트를 번역 프롬프트에 주입) |
| [KaguraTart/paper-to-course](https://github.com/KaguraTart/paper-to-course) | 논문 → 수식 분해·타임라인·비교표·퀴즈가 있는 단일 HTML 코스 | 이해 확인 퀴즈, 수식 풀이 섹션 |
| [kingslayer-bot/paper-reading-skill](https://github.com/kingslayer-bot/paper-reading-skill) | 문단 단위 정독 + 네 가지 보편 질문(무엇을/어떻게/결론·근거/한계) Q&A, 원문 사실·외부 자료·추론 구분 | 튜터 규칙의 "원문 사실 / 원문 밖 설명 / 추정" 구분 |
| [huyang51/deep_read_paper_skill](https://github.com/huyang51/deep_read_paper_skill) | 11차원 분석(독자/심사자/심층), ChromaDB 벡터 검색, Obsidian 연동 | 챕터 분석의 "왜 이렇게 설계했나 / 한계 / 반례" 관점 (무거운 벡터 DB는 채택 안 함) |
| [Nara1217/paper-summary-skill](https://github.com/Nara1217/paper-summary-skill), [yeinsighty/paper-summary-skill](https://github.com/yeinsighty/paper-summary-skill) | 인용 검증된 구조화 요약 | 근거 위치 `(N절, p.M)` 표기 |
| [sionic-ai/paper-desktop (나란)](https://github.com/sionic-ai/paper-desktop) | 영어 논문을 한국어 번역과 문장 단위로 나란히 읽는 macOS 앱 (Claude Code 연동) | 교재처럼 읽히는 번역 문체 (macOS 전용이라 직접 사용 불가) |
| [O0000-code/awesome-academic-skills](https://github.com/O0000-code/awesome-academic-skills) | 학술 스킬 인덱스 | 추가 탐색 출발점 |

## 왜 직접 만들었나

- 기존 뉴스 브리핑·일본어 학습 앱과 같은 방식(하네스 문서 + `.claude/agents·skills` + `claude -p`를 부르는 Next.js 앱 + 바탕화면 런처)으로 맞추기 위해.
- 한국어 기준 문서(`docs/*.md`)를 앱과 세션이 공유해야 하는데, 외부 플러그인은 프롬프트가 코드 안에 묻혀 있어 고치기 어렵다.
- PyMuPDF·ChromaDB·BabelDOC 같은 추가 의존성 없이 이 컴퓨터에 이미 있는 `pdftotext`·`pdfplumber`만으로 동작하게.

## 나중에 붙일 만한 것

- `ko-paper`의 BabelDOC 레이아웃 유지 PDF 번역 (그림·표를 그 자리에서 보고 싶을 때)
- `claude-paper`의 코드 데모 생성 (논문 알고리즘을 노트북으로)
- `paper-assistant`의 arXiv/OpenAlex 서베이로 "다음에 읽을 논문" 추천
