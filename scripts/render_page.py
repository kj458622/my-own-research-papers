#!/usr/bin/env python3
"""
render_page.py — 논문 PDF 한 쪽을 그림과 글자 위치로 만든다 (2026-12-07).

읽기 화면의 "PDF + 번역" 보기가 쓴다. 쪽 그림 위에 투명한 글자 층을 얹어서
PDF 문장을 마우스로 드래그해 고를 수 있게 한다 (브라우저 내장 PDF 뷰어는 고른 글을 앱에 넘겨주지 않는다).

사용법:
    python3 render_page.py <papers/slug> info     쪽 수와 쪽마다 크기     → pages/info.json
    python3 render_page.py <papers/slug> <N>      N쪽 그림과 글자 위치     → pages/p-N.png, pages/p-N.json

pages/info.json : {"pages": [{"w": 너비(pt), "h": 높이(pt)}, ...]}
pages/p-N.json  : {"w": 너비, "h": 높이, "runs": [[x0, top, x1, bottom, "글", 줄끝], ...]}
    run   같은 줄에서 붙어 있는 단어 묶음. 두 단 논문의 왼쪽 단과 오른쪽 단은 서로 다른 run 이 된다.
    줄끝  1이면 다음 run 은 새 줄에서 시작한다 (고른 글을 이어 붙일 때 줄바꿈 자리).

pages/ 는 언제든 다시 만들 수 있는 캐시다. paper.pdf 가 바뀌면 앱이 다시 부른다.
"""
import json
import os
import sys
import tempfile
from pathlib import Path

import pdfplumber

RESOLUTION = 144  # 1pt = 2px. 화면 배율이 2인 노트북에서도 글자가 흐리지 않다.


def write_atomic(path: Path, data: bytes) -> None:
    """같은 쪽을 두 요청이 함께 만들어도 반쯤 쓴 파일을 읽지 않도록 임시 파일에 쓰고 바꿔 넣는다."""
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=f".{path.name}.", suffix=".tmp")
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(data)
        os.replace(tmp, path)
    except BaseException:
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise


def same_line(a, b) -> bool:
    """두 상자가 세로로 절반 넘게 겹치면 같은 줄로 본다."""
    overlap = min(a["bottom"], b["bottom"]) - max(a["top"], b["top"])
    return overlap > 0.5 * min(a["bottom"] - a["top"], b["bottom"] - b["top"])


def build_runs(page):
    # 양쪽 맞춤 문단은 단어 사이가 2~3pt로 좁아서 기본 기준(3pt)으로는 단어가 붙어 버린다. 글자 크기에 맞춰 나눈다.
    try:
        words = page.extract_words(use_text_flow=True, keep_blank_chars=False, extra_attrs=["size"], x_tolerance_ratio=0.15)
    except TypeError:  # pdfplumber 0.11 이전
        words = page.extract_words(use_text_flow=True, keep_blank_chars=False, extra_attrs=["size"], x_tolerance=1.5)
    runs = []
    cur = None
    for w in words:
        if not w.get("upright", True):
            continue  # 옆으로 누운 글(arXiv 여백 표시 등)은 고르기 어려우므로 뺀다
        size = max(float(w.get("size") or 0), w["bottom"] - w["top"], 1.0)
        if cur is not None and same_line(cur, w) and -0.5 * size < w["x0"] - cur["x1"] < 1.2 * size:
            cur["text"] += " " + w["text"]
            cur["x1"] = max(cur["x1"], w["x1"])
            cur["top"] = min(cur["top"], w["top"])
            cur["bottom"] = max(cur["bottom"], w["bottom"])
            continue
        if cur is not None:
            runs.append(cur)
        cur = {"x0": w["x0"], "x1": w["x1"], "top": w["top"], "bottom": w["bottom"], "text": w["text"]}
    if cur is not None:
        runs.append(cur)

    out = []
    for i, r in enumerate(runs):
        nxt = runs[i + 1] if i + 1 < len(runs) else None
        eol = 1 if nxt is None or not same_line(r, nxt) or nxt["x0"] < r["x0"] else 0
        out.append([round(r["x0"], 1), round(r["top"], 1), round(r["x1"], 1), round(r["bottom"], 1), r["text"], eol])
    return out


def main() -> int:
    if len(sys.argv) != 3:
        print(__doc__, file=sys.stderr)
        return 2
    paper = Path(sys.argv[1])
    what = sys.argv[2]
    pdf_path = paper / "paper.pdf"
    if not pdf_path.is_file():
        print(json.dumps({"ok": False, "error": "paper.pdf 가 없습니다."}))
        return 1
    out = paper / "pages"
    out.mkdir(exist_ok=True)

    with pdfplumber.open(pdf_path) as pdf:
        if what == "info":
            pages = [{"w": round(float(p.width), 2), "h": round(float(p.height), 2)} for p in pdf.pages]
            write_atomic(out / "info.json", json.dumps({"pages": pages}).encode("utf-8"))
            print(json.dumps({"ok": True, "pages": len(pages)}))
            return 0

        if not what.isdigit() or not 1 <= int(what) <= len(pdf.pages):
            print(json.dumps({"ok": False, "error": f"쪽 번호가 맞지 않습니다: {what}"}))
            return 1
        n = int(what)
        page = pdf.pages[n - 1]
        words = {"w": round(float(page.width), 2), "h": round(float(page.height), 2), "runs": build_runs(page)}
        write_atomic(out / f"p-{n}.json", json.dumps(words, ensure_ascii=False).encode("utf-8"))

        image = page.to_image(resolution=RESOLUTION).original
        if image.mode not in ("RGB", "L"):
            image = image.convert("RGB")
        fd, tmp = tempfile.mkstemp(dir=out, prefix=f".p-{n}.png.", suffix=".tmp")
        os.close(fd)
        try:
            image.save(tmp, format="PNG", optimize=False, compress_level=6)
            os.replace(tmp, out / f"p-{n}.png")
        finally:
            if os.path.exists(tmp):
                os.unlink(tmp)
        print(json.dumps({"ok": True, "page": n, "runs": len(words["runs"])}))
        return 0


if __name__ == "__main__":
    sys.exit(main())
