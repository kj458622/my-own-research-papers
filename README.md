# My Own Research Papers (paper-tutor)

내 컴퓨터에서 돌아가는 논문 공부 앱입니다. 이미 쓰고 있는 Claude 구독(Claude Code 로그인)으로 논문을 분석하고 번역하며 질문에 답합니다. 따로 API 키를 넣지 않습니다.

## 할 수 있는 것

- PDF 파일이나 arXiv 번호·주소로 논문 추가 → 개요, 번역, 장별 분석, 그림 설명이 자동으로 이어서 만들어짐
- 번역문과 원문을 나란히 보기, 집중 모드에서 원본 PDF를 옆에 함께 띄우기
- AI 튜터에게 질문하기 (논문 본문을 근거로 답함)
- 형광펜, 그림 메모(손그림 다이어그램)
- 라이브러리: 읽은 논문들의 개념 위키와 연결 그래프
- (선택) Notion으로 내보내기

## 폴더 구조

| 폴더 | 내용 |
|---|---|
| `paper-tutor-app/` | 웹앱 (Next.js 15, React 19, TypeScript) |
| `scripts/` | PDF 글자·그림 추출 (Python) |
| `.claude/agents/`, `.claude/skills/` | 앱이 Claude에게 일을 맡길 때 쓰는 에이전트 4개, 스킬 4개 |
| `docs/` | 분석·번역 형식, 튜터 규칙, 막혔던 곳 기록(`compound-log.md`) |
| `papers/` | 샘플 논문 3편 (아래 "샘플 논문과 라이선스") |

## 필요한 것

- Node.js 20 이상
- Python 3 + `pdfplumber`, poppler(`pdftotext`)
- Claude Code CLI, 구독 계정으로 로그인한 상태 (터미널에서 `claude`를 한 번 실행해 로그인)

## 실행 (Linux)

```bash
sudo apt install poppler-utils
pip install pdfplumber
cd paper-tutor-app
npm install
npm run dev
```

브라우저에서 http://localhost:3003 을 엽니다.

## 실행 (Windows, PowerShell)

폴더 경로에 한글이나 빈칸이 없는 곳(예: `C:\work\paper-tutor`)에 내려받습니다.

```powershell
winget install --id Git.Git -e
winget install --id OpenJS.NodeJS.LTS -e
winget install --id Anaconda.Miniconda3 -e
irm https://claude.ai/install.ps1 | iex
& "$env:USERPROFILE\miniconda3\Scripts\conda.exe" install -y --override-channels -c conda-forge poppler pdfplumber
claude
```

마지막 `claude`는 로그인을 위해 한 번만 실행합니다. 그다음:

```powershell
cd paper-tutor-app
npm install
npm run dev
```

앱이 도구를 찾지 못한다고 하면 위치를 직접 알려 줍니다(새 PowerShell 창부터 적용).

```powershell
setx CLAUDE_BIN "C:\Users\<사용자>\.local\bin\claude.exe"
setx PYTHON_BIN "C:\miniconda3\python.exe"
setx PDFTOTEXT "C:\miniconda3\Library\bin\pdftotext.exe"
```

## 처음 열면

- 첫 화면을 열 때 `library/` 폴더가 자동으로 만들어집니다. 이때는 AI를 부르지 않습니다.
- 샘플 3편은 분석과 번역이 이미 들어 있어 로그인 없이도 읽을 수 있습니다.
- 새 논문 추가, 번역, AI 튜터 질문은 Claude Code 로그인이 필요합니다. 구독 요금제의 사용량 한도가 그대로 적용됩니다.

## 설정 (선택)

`paper-tutor-app/.env.example`에 바꿀 수 있는 설정 이름이 있습니다. 필요하면 `.env.local`로 복사해 값을 넣습니다. `.env.local`은 git에 올라가지 않습니다.

- `CLAUDE_MODEL`: 쓸 모델 (기본 `claude-opus-5-5`)
- `PIPELINE_CONCURRENCY`: 동시에 돌릴 AI 작업 수 (기본 4)
- `NOTION_TOKEN`, `NOTION_PARENT_PAGE_ID`: Notion 내보내기를 쓸 때만

## 샘플 논문과 라이선스

`papers/`에는 CC BY 4.0으로 공개된 arXiv 논문 3편이 들어 있습니다. 원문 PDF와 글자는 저자의 것이며, 한국어 번역·분석·그림 설명은 이 앱이 Claude로 만든 2차 저작물입니다(원문에서 바뀐 것).

| 폴더 | 논문 | arXiv | 라이선스 |
|---|---|---|---|
| `momentba` | MomentBA: Second-order Spatial Moments for Anisotropic Correspondence Uncertainty in Differentiable Bundle Adjustment | [2609.13691](https://arxiv.org/abs/2609.13691) | CC BY 4.0 |
| `risk-aware-semantic-grounding-for-trustworthy` | Risk-Aware Semantic Grounding for Trustworthy LLM-Based Robot Planning | [2609.37554](https://arxiv.org/abs/2609.37554) | CC BY 4.0 |
| `ugs-loc` | Rethinking Pose Refinement in 3D Gaussian Splatting under Pose Prior and Geometric Uncertainty | [2603.16538](https://arxiv.org/abs/2603.16538) | CC BY 4.0 |

저자 정보는 각 arXiv 페이지에 있습니다. 라이선스: https://creativecommons.org/licenses/by/4.0/
