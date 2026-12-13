#!/usr/bin/env python3
"""
extract_pdf.py — 논문 PDF를 챕터(섹션) 단위 마크다운으로 분해한다.

사용법:
    python3 extract_pdf.py <paper.pdf> <out_dir>

생성물 (out_dir 아래):
    paper.txt            전체 본문 (읽기 순서, 페이지 경계에 [p.N] 표시)
    meta.json            제목·페이지 수·arXiv ID·초록·단어 수
    sections.json        섹션 목록 (id·번호·제목·레벨·종류·시작 페이지·단어 수·파일명)
    sections/NN_slug.md  섹션별 본문

원리:
    1) pdftotext(poppler)로 읽기 순서 텍스트를 뽑는다 (2단 레이아웃도 열 순서대로 나온다).
       단, 이 모드는 섹션 번호("1")와 제목("Introduction")을 다른 줄로 내보내거나 번호를 떼어 버린다.
    2) pdfplumber로 "굵거나 큰 글자만으로 이루어진 줄"을 모은다. 여기에는 번호와 제목이 함께 있다
       ("1 Introduction", "I. INTRODUCTION", "A. Feature Choice"). 이 줄을 1차 제목 후보로 삼는다.
    3) pdftotext 줄에서도 후보를 모은다: "3.1" 처럼 번호만 있는 줄 + 다음 줄 제목, "3.1 Title" 한 줄.
       (굵지 않은 소절 제목은 2)에서 빠지므로 여기서 보완한다)
    4) 두 후보를 위치순으로 합친 뒤 번호가 순서대로 이어지는지(1→2→3, 3.1→3.2, I→II, A→B) 검사해
       오탐을 거른다. 제목 뒤에 실제 문단이 따라오는지도 확인한다 (표 머리글 "Model" 같은 굵은 글씨 제거).
    5) 제목 사이의 본문을 문단 단위로 다시 이어 붙인다 (줄 끝 하이픈 복원).
"""
import json
import os
import re
import shutil
import statistics
import subprocess
import sys
import unicodedata
from pathlib import Path

NAMED = {
    "abstract": "abstract",
    "introduction": "body", "related work": "body", "related works": "body", "background": "body",
    "preliminaries": "body", "methods": "body", "methodology": "body", "proposed method": "body",
    "experiments": "body", "experimental setup": "body", "experimental results": "body", "results": "body",
    "results and discussion": "body", "discussion": "body", "conclusion": "body", "conclusions": "body",
    "conclusion and future work": "body", "conclusions and future work": "body", "limitations": "body",
    "future work": "body", "broader impact": "body", "ethics statement": "body", "impact statement": "body",
    "references": "references", "bibliography": "references",
    "acknowledgements": "ack", "acknowledgments": "ack", "acknowledgement": "ack", "acknowledgment": "ack",
    "appendix": "appendix", "supplementary material": "appendix", "supplementary": "appendix",
}
ROMAN = {"i": 1, "ii": 2, "iii": 3, "iv": 4, "v": 5, "vi": 6, "vii": 7, "viii": 8, "ix": 9, "x": 10,
         "xi": 11, "xii": 12, "xiii": 13, "xiv": 14, "xv": 15}
ARXIV_RE = re.compile(r"arXiv:\s?(\d{4}\.\d{4,5})(v\d+)?", re.I)
BOLD_FONT_RE = re.compile(r"(Bold|CMBX|Black|Heavy|Semibold|Medi|-M$|-M\b|-B$|-B\b|-BX)", re.I)
NUM_RE = re.compile(r"^(\d{1,2}(?:\.\d{1,2}){0,2})\.?\s*(\S.{1,90})$")
NUM_ONLY_RE = re.compile(r"^(\d{1,2}(?:\.\d{1,2}){0,2})\.?$")
ROMAN_RE = re.compile(r"^([IVXivx]{1,5})\.?\s+(\S.{1,90})$")
ROMAN_ONLY_RE = re.compile(r"^([IVX]{1,5})\.?$")
LETTER_RE = re.compile(r"^(?:Appendix\s+)?([A-Z])(?:\.|:)?\s+(\S.{1,90})$")
STAMP_RE = re.compile(r"(accepted for publication|doi:|https?://|arxiv|©|\(c\)\s?\d{4}|copyright|permission|personal use|"
                      r"transactions on|journal of|proceedings|preprint|under review|published in|vol\.|no\.\s?\d|"
                      r"all rights reserved|this work is licensed|conference on)", re.I)
AUTHOR_LINE_RE = re.compile(r"(\*|@|University|Institute|Department|Laboratory|\bet al\b|,.*,|\d\s*$)")


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKC", s)
    return re.sub(r"[^a-z0-9]", "", s.lower())


def slugify(s: str, limit: int = 40) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    s = re.sub(r"[^A-Za-z0-9]+", "-", s).strip("-").lower()
    return s[:limit].strip("-") or "section"


def pdftotext_bin() -> str:
    """pdftotext 위치. 윈도우 conda는 <설치폴더>\\Library\\bin 에 둔다 (활성화하지 않으면 PATH에 없다)."""
    if os.environ.get("PDFTOTEXT"):
        return os.environ["PDFTOTEXT"]
    found = shutil.which("pdftotext")
    if found:
        return found
    prefix = Path(sys.prefix)
    for cand in (prefix / "Library" / "bin" / "pdftotext.exe", prefix / "bin" / "pdftotext"):
        if cand.exists():
            return str(cand)
    return "pdftotext"


def pdftotext_pages(pdf: Path) -> list[str]:
    out = subprocess.run([pdftotext_bin(), "-enc", "UTF-8", str(pdf), "-"], capture_output=True, text=True, encoding="utf-8", errors="replace", check=True).stdout
    pages = out.split("\f")
    while pages and not pages[-1].strip():
        pages.pop()
    return pages


# ---------------------------------------------------------------------------
# 1) pdfplumber: 굵거나 큰 글자 줄 수집
# ---------------------------------------------------------------------------

def plumber_lines(pdf: Path):
    """([(page_idx, frac_top, text)], 제목 추정, 페이지 수). frac_top = 페이지 높이 대비 세로 위치(0~1)."""
    try:
        import pdfplumber
    except ImportError:
        return [], "", 0
    lines, title, n_pages = [], "", 0
    try:
        with pdfplumber.open(str(pdf)) as doc:
            n_pages = len(doc.pages)
            for pno, page in enumerate(doc.pages):
                chars = [c for c in page.chars if c.get("upright", True)]  # 회전된 글자(arXiv 도장) 제외
                if not chars:
                    continue
                height = float(page.height or 1)
                body = statistics.median(round(c["size"], 1) for c in chars)
                rows: dict[int, list] = {}
                for c in chars:
                    if c["size"] >= body + 0.8 or BOLD_FONT_RE.search(c.get("fontname", "")):
                        rows.setdefault(int(round(c["top"] / 2.5)), []).append(c)
                page_lines = []
                for key, cs in sorted(rows.items()):
                    cs.sort(key=lambda c: c["x0"])
                    groups, cur = [], [cs[0]]
                    for prev, c in zip(cs, cs[1:]):
                        if c["x0"] - prev["x1"] > 3 * max(prev["size"], 1):  # 다른 단
                            groups.append(cur)
                            cur = [c]
                        else:
                            cur.append(c)
                    groups.append(cur)
                    for g in groups:
                        txt = ""
                        for prev, c in zip([None] + g, g):
                            if prev is not None and c["x0"] - prev["x1"] > 0.18 * max(prev["size"], 1):
                                txt += " "
                            txt += c["text"]
                        txt = re.sub(r"\s+", " ", txt).strip()
                        if txt:
                            size = max(c["size"] for c in g)
                            page_lines.append((g[0]["top"], size, txt))
                            lines.append((pno, g[0]["top"] / height, txt))
                if pno <= 1 and page_lines and not title:  # 출판사 도장 표지가 1쪽인 경우 2쪽까지 본다
                    title = guess_title_from_sizes(page_lines)
    except Exception as exc:  # pdfplumber 실패해도 pdftotext만으로 진행
        print(f"[warn] pdfplumber failed: {exc}", file=sys.stderr)
    return lines, title, n_pages


def guess_title_from_sizes(page_lines) -> str:
    usable = [(t, s, x) for t, s, x in page_lines if len(norm(x)) >= 3 and not STAMP_RE.search(x)]
    sizes = sorted({round(s, 1) for _, s, _ in usable}, reverse=True)
    for thr in sizes[:4]:
        parts = [x for _, s, x in sorted(usable) if s >= thr - 0.6]
        cand = " ".join(parts).strip()
        if 15 <= len(norm(cand)) <= 220:
            return cand
    return ""


def guess_title_from_text(pages) -> str:
    """도장·헤더를 건너뛰고 첫 실질 줄(+이어지는 줄)을 제목으로."""
    if not pages:
        return ""
    lines = [l.strip() for l in "\n".join(pages[:2]).split("\n")]
    parts = []
    for i, line in enumerate(lines):
        if parts:
            if not line or AUTHOR_LINE_RE.search(line) or len(line) > 90 or line[:1].islower() and not parts[-1].endswith((":", "-")):
                break
            parts.append(line)
            if len(parts) >= 3:
                break
            continue
        if len(line) < 10 or STAMP_RE.search(line) or re.fullmatch(r"[\d\s.]+", line) or line.isupper() and len(line) < 40:
            continue
        if AUTHOR_LINE_RE.search(line):
            continue
        parts.append(line)
    return " ".join(parts)[:220]


# ---------------------------------------------------------------------------
# 2) 제목 후보 해석 + 순서 검증
# ---------------------------------------------------------------------------

class Sequencer:
    def __init__(self):
        self.arabic = [0, 0, 0]
        self.roman = 0
        self.letter = 0        # 로마 숫자 섹션 안의 A, B, C
        self.appendix = 0      # 부록 A, B, C
        self.seen_refs = False
        self.named_seen: set[str] = set()

    def arabic_level(self, parts):
        a = self.arabic
        if len(parts) == 1 and parts[0] == a[0] + 1:
            self.arabic = [parts[0], 0, 0]
            return 1
        if len(parts) == 2 and parts[0] == a[0] and parts[1] == a[1] + 1:
            self.arabic = [a[0], parts[1], 0]
            return 2
        if len(parts) == 3 and parts[0] == a[0] and parts[1] == a[1] and parts[2] == a[2] + 1:
            self.arabic = [a[0], a[1], parts[2]]
            return 3
        return None


def smallcaps(low: str) -> str:
    """작은 대문자 조판에서 생긴 'r eferences' → 'references'"""
    return re.sub(r"\b([a-z]) ([a-z]{2,})\b", r"\1\2", re.sub(r"\s+", " ", low))


def tidy_title(title: str) -> str:
    title = re.sub(r"\s+", " ", title).strip().rstrip(".:")
    letters = [ch for ch in title if ch.isalpha()]
    if letters and sum(ch.isupper() for ch in letters) / len(letters) > 0.8:
        # 작은 대문자 조판에서 생긴 "I NTRODUCTION" → "INTRODUCTION"
        title = re.sub(r"\b([A-Z]) ([A-Z]{2,})\b", r"\1\2", title)
    return title


def parse_candidate(text: str, seq: Sequencer):
    """줄 하나를 (level, number, title, kind, style)로 해석. 순서에 안 맞으면 None."""
    t = text.strip().rstrip(".:")
    low = re.sub(r"\s+", " ", t.lower())
    low_alt = re.sub(r"\b([a-z]) ([a-z]{2,})\b", r"\1\2", low)  # "r eferences" → "references"
    if low not in NAMED and low_alt in NAMED:
        low = low_alt
    if low in NAMED and low not in seq.named_seen:
        kind = NAMED[low]
        seq.named_seen.add(low)
        if kind == "references":
            seq.seen_refs = True
        return (1, "", tidy_title(t), kind, "named")
    m = NUM_RE.match(t)
    if m and not seq.seen_refs:
        parts = [int(x) for x in m.group(1).split(".")]
        title = m.group(2).strip()
        if looks_like_title(title):
            level = seq.arabic_level(parts)
            if level:
                kind = NAMED.get(title.lower().rstrip(".:"), "body")
                if kind in ("abstract", "ack"):
                    kind = "body"
                if kind == "references":
                    seq.seen_refs = True
                return (level, m.group(1), tidy_title(title), kind, "arabic")
    m = ROMAN_RE.match(t)
    # 제목이 소문자로 시작하면 영어 대명사 "I"로 시작하는 문장이다 (그림 속 "I can easily get there", 2026-12-08 G-DRAGON)
    if m and m.group(1).lower() in ROMAN and not seq.seen_refs and not m.group(2)[:1].islower():
        n = ROMAN[m.group(1).lower()]
        if n == seq.roman + 1:
            seq.roman, seq.letter = n, 0
            title = tidy_title(m.group(2))
            kind = "body"
            if norm(title) in ("references", "bibliography"):
                kind, seq.seen_refs = "references", True
            elif norm(title).startswith("acknowledg"):
                kind = "ack"
            elif norm(title) == "appendix":
                kind = "appendix"
            return (1, m.group(1).upper(), title, kind, "roman")
    m = LETTER_RE.match(t)
    if m:
        letter, title = m.group(1), m.group(2).strip()
        if not looks_like_title(title):
            return None
        if seq.seen_refs and ord(letter) == ord("A") + seq.appendix:
            seq.appendix += 1
            return (1, letter, tidy_title(title), "appendix", "letter")
        if seq.roman and ord(letter) == ord("A") + seq.letter:
            seq.letter += 1
            return (2, letter, tidy_title(title), "body", "letter")
    return None


# ---------------------------------------------------------------------------
# 3) 후보 수집 (pdfplumber 줄 → pdftotext 위치 되매핑 / pdftotext 패턴)
# ---------------------------------------------------------------------------

def paragraph_follows(lines, idx) -> bool:
    seen = 0
    for l in lines[idx + 1:]:
        s = l.strip()
        if not s:
            continue
        seen += 1
        if len(s) >= 50:
            return True
        if seen >= 4:
            return False
    return False


def split_number(text: str):
    """'3.2 Title' → ('3.2', 'Title'); 'I. INTRO' → ('I', 'INTRO'); 'Abstract' → ('', 'Abstract')"""
    m = re.match(r"^(\d{1,2}(?:\.\d{1,2}){0,2}|[IVXivx]{1,5}|[A-Z])\.?\s+(\S.*)$", text.strip())
    if m:
        return m.group(1), m.group(2)
    return "", text.strip()


def locate(pages, page_idx, frac, text):
    """후보 줄을 pdftotext 줄에 되매핑. 같은 글자가 여러 번 나오면(그림 라벨 등) 점수로 고른다."""
    number, title = split_number(text)
    want_full, want_title, want_num = norm(text), norm(title), norm(number)
    best = None
    for pi in (page_idx, page_idx + 1, page_idx - 1):
        if pi < 0 or pi >= len(pages):
            continue
        lines = pages[pi].split("\n")
        est = frac * max(len(lines), 1)
        for li, raw in enumerate(lines):
            n = norm(raw)
            if not n:
                continue
            match = None
            if n == want_full or (not want_num and n == want_title):
                match = (3, li, [li])
            elif want_num and n == want_title:
                match = (1, li, [li])
            elif want_num and n == want_num:
                for lj in range(li + 1, min(li + 4, len(lines))):
                    if norm(lines[lj]) == want_title:
                        match = (3, lj, [li, lj])
                        break
            elif len(n) >= 8 and li + 1 < len(lines) and (want_full.startswith(n) or want_title.startswith(n)):
                if norm(raw + lines[li + 1]) in (want_full, want_title):
                    match = (2, li, [li, li + 1])
            if not match:
                continue
            score = match[0] + (2 if paragraph_follows(lines, match[1]) else 0)
            if pi == page_idx:
                score -= abs(match[1] - est) / max(len(lines), 1) * 3
            else:
                score -= 1.5
            if best is None or score > best[0]:
                best = (score, pi, match[1], match[2])
    if best is None:
        return None
    return best[1], best[2], best[3]


def collect_plumber(pages, plines):
    out = {}
    for pno, frac, text in plines:
        if len(text) > 100 or not (re.match(r"^(\d|[IVX]{1,5}[.\s]|[A-Z][.:]?\s)", text) or text.lower().rstrip(".:") in NAMED):
            continue
        number, title = split_number(text)
        if not looks_like_title(title):
            continue
        loc = locate(pages, pno, frac, text)
        if not loc:
            continue
        pi, li, consumed = loc
        out.setdefault((pi, li), (f"{number} {title}".strip(), consumed, "plumber"))
    return out


def looks_like_title(title: str) -> bool:
    """제목 후보: 대문자/숫자로 시작하고 글자가 2개 이상, 문장처럼 끝나지 않는다."""
    t = title.strip()
    if not t or not (t[:1].isupper() or re.match(r"^\d+[A-Za-z]", t)):  # "3D Gaussian" 허용
        return False
    if sum(ch.isalpha() for ch in t) < 2:
        return False
    if re.search(r"[.!?]\s+[a-z]", t) or t.endswith((",", ";")):
        return False
    if t.count(",") >= 2 or any(q in t for q in ("“", "”", '"')) or re.search(r"\bet al\b|\bpp\.|\bvol\b", t):
        return False
    return True


def collect_text(pages, sub_only: bool):
    out = {}
    for pi, page in enumerate(pages):
        lines = page.split("\n")
        for li, raw in enumerate(lines):
            line = raw.strip()
            if not line or len(line) > 100:
                continue
            cand, consumed = None, [li]
            m_only = NUM_ONLY_RE.match(line) or ROMAN_ONLY_RE.match(line)
            if m_only:
                for lj in range(li + 1, min(li + 4, len(lines))):
                    nxt = lines[lj].strip()
                    if not nxt:
                        continue
                    if nxt[:1].isupper() and len(nxt) <= 90 and looks_like_title(nxt):
                        cand, consumed = f"{line.rstrip('.')} {nxt}", [li, lj]
                    break
            elif NUM_RE.match(line) or ROMAN_RE.match(line) or re.match(r"^[A-Z]\.\s+[A-Z]", line) or smallcaps(line.lower().rstrip(".:")) in NAMED:
                cand = line
            if not cand:
                continue
            number, _ = split_number(cand)
            if sub_only and "." not in number:
                continue
            out[(pi, consumed[-1])] = (cand, consumed, "text")
    return out


def detect_headings(pages, plines):
    plumber = collect_plumber(pages, plines) if plines else {}
    # pdfplumber 후보만으로 순서 검증을 먼저 돌려, 상위 제목이 2개 이상 살아남으면
    # 텍스트 패턴은 소절(점 있는 번호) 보완에만 쓴다. (표 안의 굵은 숫자가 후보 수를 부풀리는 것을 막는다)
    trial = Sequencer()
    strong = sum(1 for k in sorted(plumber) if (p := parse_candidate(plumber[k][0], trial)) and p[0] == 1) >= 2
    text = collect_text(pages, sub_only=strong)
    merged = dict(text)
    merged.update(plumber)  # 같은 위치면 pdfplumber 후보 우선
    seq = Sequencer()
    found = []
    last = (-1, -1)
    for (pi, li) in sorted(merged):
        cand, consumed, src = merged[(pi, li)]
        if (pi, li) <= last:
            continue
        # 순서 검증(parse_candidate)은 상태를 바꾸므로, 문단이 따라오는지 먼저 확인한다
        _, cand_title = split_number(cand)
        exempt = re.match(r"^(references|bibliography|acknowledg|appendix|supplementary)", smallcaps(cand_title.strip().lower()))
        if seq.seen_refs and re.match(r"^(Appendix\s+)?[A-Z][.:]?\s", cand):
            exempt = True
        if not exempt and not paragraph_follows(pages[pi].split("\n"), li):
            continue
        parsed = parse_candidate(cand, seq)
        if not parsed:
            continue
        level, number, title, kind, style = parsed
        found.append((pi, li, level, number, title, kind, style, consumed))
        last = (pi, li)
    # 번호 양식이 섞이면(로마 숫자 논문에 '1 제목' 오탐 등) 다수 양식만 남긴다
    top_styles = [h[6] for h in found if h[2] == 1 and h[6] in ("arabic", "roman")]
    n_roman, n_arabic = top_styles.count("roman"), top_styles.count("arabic")
    if n_roman >= 2 and n_arabic < n_roman:
        found = [h for h in found if h[6] != "arabic"]
    elif n_arabic >= 2 and n_roman < n_arabic:
        found = [h for h in found if h[6] != "roman"]
    return found, ("pdfplumber+pdftotext" if plumber else "pdftotext-pattern")


# ---------------------------------------------------------------------------
# 4) 본문 조립
# ---------------------------------------------------------------------------

def reflow(text: str) -> str:
    blocks = re.split(r"\n\s*\n", text)
    out = []
    for block in blocks:
        lines = [l.strip() for l in block.split("\n") if l.strip()]
        lines = [l for l in lines if not re.fullmatch(r"\d{1,3}", l)]  # 페이지 번호
        if not lines:
            continue
        buf = ""
        for l in lines:
            if buf.endswith("-") and l[:1].islower():
                buf = buf[:-1] + l
            elif buf:
                buf += " " + l
            else:
                buf = l
        out.append(buf)
    return "\n\n".join(out)


def make_label(number, title, style):
    if not number:
        return title
    if style in ("roman", "letter"):
        return f"{number}. {title}"
    return f"{number} {title}"


def build_sections(pages, headings):
    marks, skip = {}, set()
    for (pi, li, level, number, title, kind, style, consumed) in headings:
        marks[(pi, li)] = (level, number, title, kind, style)
        skip.update((pi, c) for c in consumed)
    raw_sections = []
    cur = {"number": "", "title": "Front matter", "level": 1, "kind": "front", "style": "named", "page_start": 1, "buf": []}
    for pi, page in enumerate(pages):
        cur["buf"].append(f"\n[p.{pi + 1}]\n")
        for li, raw in enumerate(page.split("\n")):
            h = marks.get((pi, li))
            if h:
                raw_sections.append(cur)
                level, number, title, kind, style = h
                cur = {"number": number, "title": title, "level": level, "kind": kind, "style": style, "page_start": pi + 1, "buf": []}
                continue
            if (pi, li) in skip:
                continue
            cur["buf"].append(raw)
    raw_sections.append(cur)

    staged = []
    for s in raw_sections:
        text = reflow("\n".join(s["buf"]))
        text = re.sub(r"(\[p\.\d+\])\s*(?=\[p\.\d+\])", "", text).strip()
        staged.append((s, text))

    # 초록 제목이 본문에 붙어 있는 경우("Abstract. We present ...") 서두에서 분리
    if not any(s["kind"] == "abstract" for s, _ in staged):
        for i, (s, text) in enumerate(staged):
            if s["kind"] != "front":
                continue
            m = re.search(r"(?:^|\n\n)(?:Abstract|ABSTRACT)\b[.:—\-–]*\s*", text)
            if m:
                front_text, abs_text = text[:m.start()].strip(), text[m.end():].strip()
                abs_meta = {"number": "", "title": "Abstract", "level": 1, "kind": "abstract", "style": "named", "page_start": s["page_start"]}
                staged[i] = (s, front_text)
                staged.insert(i + 1, (abs_meta, abs_text))
            break

    result = []
    for s, text in staged:
        n_words = len(re.findall(r"\w+", text))
        if s["kind"] == "front" and n_words < 3:
            continue
        if s["kind"] in ("abstract", "ack") and n_words < 15:
            continue
        words = len(re.findall(r"\w+", text))
        sid = f"{len(result):02d}"
        label = make_label(s["number"], s["title"], s.get("style", "arabic"))
        result.append({
            "id": sid, "number": s["number"], "title": s["title"], "label": label, "level": s["level"],
            "kind": s["kind"], "page_start": s["page_start"], "words": words,
            "file": f"sections/{sid}_{slugify(s['title'])}.md", "text": text,
        })
    return result


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(2)
    pdf = Path(sys.argv[1]).expanduser().resolve()
    out = Path(sys.argv[2]).expanduser().resolve()
    if not pdf.exists():
        print(f"PDF not found: {pdf}", file=sys.stderr)
        sys.exit(1)
    out.mkdir(parents=True, exist_ok=True)
    (out / "sections").mkdir(exist_ok=True)

    pages = pdftotext_pages(pdf)
    plines, title, n_pages = plumber_lines(pdf)
    headings, method = detect_headings(pages, plines)
    sections = build_sections(pages, headings)

    full_text = "\n\n".join(f"# {s['label']}\n\n{s['text']}" for s in sections)
    (out / "paper.txt").write_text(full_text, encoding="utf-8")
    for s in sections:
        (out / s["file"]).write_text(f"# {s['label']}\n\n{s['text']}\n", encoding="utf-8")

    if not title or len(norm(title)) < 15 or STAMP_RE.search(title):
        title = guess_title_from_text(pages) or title
    abstract = next((s["text"] for s in sections if s["kind"] == "abstract"), "")
    abstract = re.sub(r"\[p\.\d+\]", "", abstract)
    abstract = re.sub(r"\s+", " ", abstract).strip()[:2000]
    # arXiv 번호는 첫 쪽(여백의 arXiv 스탬프)에서만 찾는다. 전체에서 찾으면 스탬프가 없는 논문은
    # 참고문헌에 처음 나오는 다른 논문의 번호를 잘못 가져온다(2026-11-30 pi3slam·SuperMap).
    m = ARXIV_RE.search(pages[0] if pages else "")
    meta = {
        "title": title.strip(),
        "pages": n_pages or len(pages),
        "arxiv_id": m.group(1) if m else "",
        "abstract": abstract,
        "words": sum(s["words"] for s in sections),
        "section_count": len(sections),
        "body_section_count": sum(1 for s in sections if s["kind"] in ("body", "abstract", "appendix")),
        "extractor": method,
        "text_layer": bool("".join(pages).strip()),
    }
    (out / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    slim = [{k: v for k, v in s.items() if k != "text"} for s in sections]
    (out / "sections.json").write_text(json.dumps(slim, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"ok": True, "title": meta["title"], "pages": meta["pages"], "sections": len(sections),
                      "body_sections": meta["body_section_count"], "words": meta["words"], "extractor": method},
                     ensure_ascii=False))


if __name__ == "__main__":
    main()
