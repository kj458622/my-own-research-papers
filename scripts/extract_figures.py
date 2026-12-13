#!/usr/bin/env python3
"""
extract_figures.py — 논문 PDF에서 그림·표를 캡션 기준으로 잘라 PNG로 저장하고, 본문 섹션과 연결한다.

사용법:
    python3 extract_figures.py <papers/slug>      (paper.pdf, sections.json, sections/ 가 있는 폴더)

생성물 (papers/slug/figures/):
    index.json        [{id, kind, number, label, caption, page, bbox, file, sections, mentions, confidence}]
    fig-N-pP.png      그림(캡션 포함) 잘라낸 이미지
    tab-N-pP.png      표(캡션 포함) 잘라낸 이미지

원리:
    1) pdfplumber 글자를 줄로 묶고, 줄 머리가 "Figure N:" / "Fig. N." / "Table N:" 이면 캡션으로 본다.
    2) 캡션이 있는 단(column)을 정하고, 그림은 캡션 위쪽, 표는 캡션 아래쪽으로 영역을 잡는다.
       경계는 "본문 문장 줄"(단 너비의 60% 이상, 본문 글자 크기, 글자 비율 높음)과 다른 캡션·제목 줄이다.
    3) 그 영역 안의 그래픽 객체(이미지·선·사각형·곡선)와 글자의 합집합을 잘라낸다. 캡션도 함께 넣는다.
    4) sections/*.md 에서 "Figure N"/"Table N" 을 언급하는 섹션을 찾아 연결한다. 없으면 페이지로 연결한다.
"""
import json
import re
import statistics
import sys
from pathlib import Path

CAPTION_RE = re.compile(r"^(Figure|FIGURE|Fig\.?|Table|TABLE)\s?(\d+)\s?[.:—–-]", re.I)
HEADING_RE = re.compile(r"^(\d{1,2}(\.\d{1,2}){0,2}\.?\s+[A-Z]|[IVX]{1,5}\.\s+[A-Z]|[A-Z]\.\s+[A-Z]|Abstract|References|Acknowledg|Appendix)")
BOLD_RE = re.compile(r"(Bold|CMBX|Black|Heavy|Semibold|Medi|-M$|-M\b|-B$|-B\b|-BX)", re.I)
TOP_MARGIN, BOTTOM_MARGIN = 36, 36


def build_lines(page):
    chars = [c for c in page.chars if c.get("upright", True)]
    if not chars:
        return [], 10.0
    body = statistics.median(round(c["size"], 1) for c in chars)
    rows = {}
    for c in chars:
        rows.setdefault(int(round(c["top"] / 2.5)), []).append(c)
    lines = []
    for _, cs in sorted(rows.items()):
        cs.sort(key=lambda c: c["x0"])
        groups, cur = [], [cs[0]]
        for prev, c in zip(cs, cs[1:]):
            if c["x0"] - prev["x1"] > 3 * max(prev["size"], 1):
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
            if not txt:
                continue
            lines.append({
                "text": txt, "x0": min(c["x0"] for c in g), "x1": max(c["x1"] for c in g),
                "top": min(c["top"] for c in g), "bottom": max(c["bottom"] for c in g),
                "size": max(c["size"] for c in g),
                "bold": any(BOLD_RE.search(c.get("fontname", "")) for c in g),
            })
    return lines, body


def columns(page, lines):
    """페이지의 글 영역 x-범위와 2단 여부."""
    W = float(page.width)
    xs0 = [l["x0"] for l in lines] or [TOP_MARGIN]
    xs1 = [l["x1"] for l in lines] or [W - TOP_MARGIN]
    left, right = min(xs0), max(xs1)
    mid = W / 2
    left_col = [l for l in lines if l["x1"] < mid + 10 and (l["x1"] - l["x0"]) > 0.25 * W]
    right_col = [l for l in lines if l["x0"] > mid - 10 and (l["x1"] - l["x0"]) > 0.25 * W]
    two_col = len(left_col) >= 5 and len(right_col) >= 5
    return left, right, mid, two_col


def column_for(line, left, right, mid, two_col):
    width = line["x1"] - line["x0"]
    if not two_col or width > 0.55 * (right - left) or (line["x0"] < mid - 20 and line["x1"] > mid + 20):
        return left, right
    center = (line["x0"] + line["x1"]) / 2
    return (left, mid - 6) if center < mid else (mid + 6, right)


def overlaps(a0, a1, b0, b1):
    return min(a1, b1) - max(a0, b0) > 0


def is_prose(line, body, col_w, strict=False):
    """본문 문장 줄인가. strict(표 아래쪽 경계)면 단 너비를 거의 다 채운 줄만 — 표 머리글("Complexity per Layer …")을 거르기 위해."""
    if CAPTION_RE.match(line["text"]):
        return False
    width = line["x1"] - line["x0"]
    letters = sum(ch.isalpha() for ch in line["text"])
    words = len(line["text"].split())
    min_width = 0.85 if strict else 0.6
    min_words = 8 if strict else 6
    return width >= min_width * col_w and abs(line["size"] - body) <= 0.7 and letters / max(len(line["text"]), 1) >= 0.6 and words >= min_words


def is_bound(line, body, col_w, strict=False):
    return is_prose(line, body, col_w, strict) or bool(CAPTION_RE.match(line["text"])) or (line["bold"] and HEADING_RE.match(line["text"]) is not None)


def caption_block(lines, idx, cx0, cx1):
    """캡션 첫 줄부터 이어지는 줄까지 (같은 단, 비슷한 크기, 줄 간격 작음)."""
    block = [lines[idx]]
    for nxt in lines[idx + 1:]:
        prev = block[-1]
        if not overlaps(nxt["x0"], nxt["x1"], cx0, cx1):
            continue
        if nxt["top"] - prev["bottom"] > 0.9 * prev["size"] or abs(nxt["size"] - prev["size"]) > 0.6:
            break
        if CAPTION_RE.match(nxt["text"]) or HEADING_RE.match(nxt["text"]) and nxt["bold"]:
            break
        block.append(nxt)
    return block


def graphics(page):
    objs = []
    for kind in ("images", "rects", "curves", "lines"):
        for o in getattr(page, kind, []):
            objs.append((o["x0"], o["top"], o["x1"], o["bottom"]))
    return objs


def union(boxes):
    return (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))


def extract_page(page, pno, out_dir, seen):
    lines, body = build_lines(page)
    if not lines:
        return []
    left, right, mid, two_col = columns(page, lines)
    H = float(page.height)
    objs = graphics(page)
    chars = [(c["x0"], c["top"], c["x1"], c["bottom"]) for c in page.chars]
    results = []
    for idx, line in enumerate(lines):
        m = CAPTION_RE.match(line["text"])
        if not m:
            continue
        kind = "table" if m.group(1).lower().startswith("tab") else "figure"
        number = int(m.group(2))
        key = (kind, number, pno)
        if key in seen:
            continue
        cx0, cx1 = column_for(line, left, right, mid, two_col)
        col_w = cx1 - cx0
        cap = caption_block(lines, idx, cx0, cx1)
        cap_top, cap_bottom = cap[0]["top"], cap[-1]["bottom"]
        in_col = [l for l in lines if overlaps(l["x0"], l["x1"], cx0, cx1) and l is not line and l not in cap]

        if kind == "figure":
            bounds = [l["bottom"] for l in in_col if l["bottom"] <= cap_top + 1 and is_bound(l, body, col_w)]
            region_top = max(bounds + [TOP_MARGIN]) + 2
            region = (cx0 - 6, region_top, cx1 + 6, cap_top - 1)
        else:
            bounds = [l["top"] for l in in_col if l["top"] >= cap_bottom - 1 and is_bound(l, body, col_w, strict=True)]
            region_bottom = min(bounds + [H - BOTTOM_MARGIN]) - 2
            region = (cx0 - 6, cap_bottom + 1, cx1 + 6, region_bottom)

        if region[3] - region[1] < 24:
            continue
        inside = [b for b in objs + chars if overlaps(b[0], b[2], region[0], region[2]) and b[1] >= region[1] - 1 and b[3] <= region[3] + 1]
        n_graphics = sum(1 for b in objs if overlaps(b[0], b[2], region[0], region[2]) and b[1] >= region[1] - 1 and b[3] <= region[3] + 1)
        confidence = "high" if n_graphics > 0 else ("medium" if len(inside) > 20 else "low")
        if not inside:
            continue
        ux0, utop, ux1, ubottom = union(inside)
        cap_box = union([(c["x0"], c["top"], c["x1"], c["bottom"]) for c in cap])
        box = (max(0, min(ux0, cap_box[0]) - 8), max(0, min(utop, cap_box[1]) - 8),
               min(float(page.width), max(ux1, cap_box[2]) + 8), min(H, max(ubottom, cap_box[3]) + 8))
        if box[2] - box[0] < 40 or box[3] - box[1] < 40:
            continue
        fid = f"{'fig' if kind == 'figure' else 'tab'}-{number}-p{pno + 1}"
        file = f"figures/{fid}.png"
        try:
            page.crop(box).to_image(resolution=130).save(str(out_dir / f"{fid}.png"), format="PNG")
        except Exception as exc:
            print(f"[warn] crop failed {fid}: {exc}", file=sys.stderr)
            continue
        seen.add(key)
        results.append({
            "id": fid, "kind": kind, "number": number,
            "label": f"{'Figure' if kind == 'figure' else 'Table'} {number}",
            "caption": " ".join(l["text"] for l in cap), "page": pno + 1,
            "bbox": [round(v, 1) for v in box], "file": file, "confidence": confidence,
        })
    return results


def link_sections(paper_dir: Path, figures):
    sections = json.loads((paper_dir / "sections.json").read_text(encoding="utf-8"))
    texts = {}
    for s in sections:
        f = paper_dir / s["file"]
        texts[s["id"]] = f.read_text(encoding="utf-8") if f.exists() else ""
    for fig in figures:
        n = fig["number"]
        if fig["kind"] == "figure":
            pat = re.compile(rf"\b(Figure|Fig\.?|Figs?\.)\s?{n}\b(?!\d)")
        else:
            pat = re.compile(rf"\bTable\s?{n}\b(?!\d)")
        mentions = [s["id"] for s in sections if pat.search(texts[s["id"]]) and s["kind"] != "references"]
        # 캡션 자체가 들어 있는 섹션(그림이 물리적으로 놓인 곳)은 언급 목록 맨 앞에
        placed = [s["id"] for s in sections if fig["caption"][:40] and fig["caption"][:40] in texts[s["id"]]]
        ordered = placed + [m for m in mentions if m not in placed]
        if not ordered:
            # 페이지 범위로 연결
            for i, s in enumerate(sections):
                nxt = sections[i + 1]["page_start"] if i + 1 < len(sections) else 10**6
                if s["page_start"] <= fig["page"] < max(nxt, s["page_start"] + 1) and s["kind"] != "references":
                    ordered.append(s["id"])
        fig["sections"] = ordered
        fig["mentions"] = mentions
    return figures


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(2)
    paper_dir = Path(sys.argv[1]).expanduser().resolve()
    pdf = paper_dir / "paper.pdf"
    if not pdf.exists():
        print(f"paper.pdf not found in {paper_dir}", file=sys.stderr)
        sys.exit(1)
    out_dir = paper_dir / "figures"
    out_dir.mkdir(exist_ok=True)
    import pdfplumber
    figures, seen = [], set()
    with pdfplumber.open(str(pdf)) as doc:
        for pno, page in enumerate(doc.pages):
            try:
                figures.extend(extract_page(page, pno, out_dir, seen))
            except Exception as exc:
                print(f"[warn] page {pno + 1}: {exc}", file=sys.stderr)
    figures.sort(key=lambda f: (f["page"], f["bbox"][1]))
    if (paper_dir / "sections.json").exists():
        figures = link_sections(paper_dir, figures)
    (out_dir / "index.json").write_text(json.dumps(figures, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"ok": True, "figures": sum(1 for f in figures if f["kind"] == "figure"),
                      "tables": sum(1 for f in figures if f["kind"] == "table"),
                      "items": [(f["id"], f["confidence"], f.get("sections", [])[:3]) for f in figures]}, ensure_ascii=False))


if __name__ == "__main__":
    main()
