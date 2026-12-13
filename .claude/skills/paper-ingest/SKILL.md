---
name: paper-ingest
description: "논문 PDF(로컬 경로·arXiv ID·URL)를 papers/<slug>/ 에 저장하고 scripts/extract_pdf.py 로 섹션별 마크다운·meta.json·sections.json 을 만드는 스킬. '논문 넣어줘', '논문 추가', 'PDF 분해', 'arXiv에서 가져와' 요청 시, 그리고 오케스트레이터가 새 논문을 준비할 때 사용."
---

# Paper Ingest — 논문 추가·섹션 분해

## 절차

1. **입력 확인**
   - 로컬 경로: 존재 확인. `~`는 홈으로 풀어 쓴다.
   - arXiv ID(`1706.03762`, `2303.12345v2`) 또는 URL: `curl -sL -o papers/<slug>/paper.pdf https://arxiv.org/pdf/<id>`
   - 받은 파일 첫 5바이트가 `%PDF`인지 확인 (`head -c 5`).
2. **slug 결정**: 파일명(확장자 제외)을 소문자·하이픈으로. arXiv ID가 파일명이면 추출 뒤 제목으로 slug를 다시 정한다. 중복이면 `-2`.
3. **추출 실행**
   ```bash
   python3 scripts/extract_pdf.py papers/<slug>/paper.pdf papers/<slug>
   ```
   (`python3`가 pdfplumber를 못 찾으면 `~/miniconda3/bin/python3`)
4. **그림·표 잘라내기**
   ```bash
   python3 scripts/extract_figures.py papers/<slug>
   ```
   `figures/index.json`과 `figures/<id>.png`가 생긴다. 캡션을 못 찾으면 비어 있을 수 있다 (실패해도 다음 단계는 진행).
5. **status.json 기록**
   ```json
   { "stage": "extracted", "added_at": "<ISO 8601>", "source": "path:<경로> | arxiv:<id> | url:<url>" }
   ```
6. **검수**: `sections.json`을 읽고 제목·페이지·섹션 수·본문 섹션 수를 보고한다. 본문 섹션이 2개 미만이거나 제목이 이상하면 사용자에게 알린다.
7. **이어서 진행**: 사용자가 "추출만"이라고 하지 않았다면 바로 `paper-study`로 넘어가 핵심 분석 → 전체 번역 → 챕터 분석 → 그림·표 설명을 끝까지 한다. 앱에서 넣은 논문은 서버가 같은 순서를 자동으로 돌리므로, 세션에서는 `status.json`의 `pipeline`을 보고 진행 중이면 중복 실행하지 않는다.

## 추출 스크립트가 하는 일

- `pdftotext`로 읽기 순서 텍스트, `pdfplumber`로 굵은/큰 글씨 줄을 모아 섹션 제목을 찾는다.
- 번호 순서(1→2, 3.1→3.2, I→II, A→B)와 "제목 뒤에 문단이 따라오는지"로 오탐을 거른다.
- 섹션마다 `sections/NN_slug.md` (첫 줄 `# 번호 제목`, 본문에 `[p.N]` 페이지 표시).
- `meta.json`: `title, pages, arxiv_id, abstract, words, section_count, body_section_count, extractor`.
- `sections.json`: `[{id, number, title, label, level, kind, page_start, words, file}]`. kind ∈ front | abstract | body | ack | references | appendix.

## 알려진 한계

- 스캔 이미지 PDF(텍스트 레이어 없음)는 추출되지 않는다 → OCR 필요.
- 굵지 않은 소절 제목은 번호가 있을 때만 잡힌다. 번호 없는 소제목은 상위 섹션 본문에 포함된다.
- 2단 레이아웃의 표·수식은 줄이 섞일 수 있다. 수식 질문은 PDF 페이지를 함께 본다.
