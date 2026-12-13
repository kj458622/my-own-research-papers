"""paper-tutor와 '나만의 에이전트 플랫폼'(acp-starter)의 엔진 층을 잇는 다리 (2026-12-07 ACP).

질문 탭에서 고른 플랫폼 엔진(Claude, Gemini)에게 질문 하나를 보내고, 답 조각을 한 줄짜리 JSON으로 흘려 보낸다.
앱(lib/acp.ts)이 `python -I acp_bridge.py <list|ask>`로 부른다.

  list  → {"engines": [{"name": "claude", "installed": true}, ...]}
  ask   ← 표준 입력: {"engine", "cwd", "preamble", "prompt"}
        → {"type": "text", "text"}       답의 글자 조각
          {"type": "tool", "name"}       엔진이 도구를 쓰기 시작함 (읽기, 찾기 등)
          {"type": "done", "text", "stop", "engine", "refused"}
          {"type": "error", "error"}

지키는 것
- 엔진은 cwd(논문 폴더) 안에서 읽고 찾기만 한다. 파일 쓰기, 명령 실행, 인터넷은 허락을 물어 오면 모두 거절한다.
- acp-starter의 엔진 파일과 안전 설정(safe_mode, 샌드박스 홈)은 그대로 쓰고 바꾸지 않는다.
- API 키 파일(.env)은 이 다리가 읽지 않는다. Gemini 엔진이 스스로 읽는다.
- 끝나거나 앱이 멈추게 하면(SIGTERM) 엔진 프로세스를 닫는다.
"""
import json
import os
import signal
import sys

ALLOWED_KINDS = {"read", "search"}
# 도구 입력에서 경로로 쓰일 수 있는 값. 하나라도 논문 폴더 밖을 가리키면 거절한다.
PATH_KEYS = ("path", "file_path", "dir_path", "absolute_path", "glob", "include", "pattern")


def emit(obj):
    sys.stdout.write(json.dumps(obj, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def load_engines():
    root = os.environ.get("ACP_STARTER_DIR", "")
    if not root or not os.path.isdir(os.path.join(root, "engines")):
        raise RuntimeError("ACP_STARTER_DIR가 acp-starter 폴더를 가리키지 않습니다.")
    sys.path.insert(0, os.path.abspath(root))
    import engines  # noqa: E402  (acp-starter의 엔진 층)
    return engines


def inside(root, value):
    """value(파일·폴더 경로)가 root 안을 가리키면 True. 빈 값은 root 자신으로 본다."""
    value = str(value or "").strip()
    if value.startswith("~"):
        return False
    base = os.path.realpath(root)
    full = os.path.realpath(os.path.join(base, value))
    return full == base or full.startswith(base.rstrip(os.sep) + os.sep)


def allow(root, request):
    """엔진이 허락을 물어 온 도구 하나. 논문 폴더 안의 읽기·찾기만 허락한다."""
    if request.kind not in ALLOWED_KINDS or request.url or request.command:
        return False
    if request.kind == "read" and not request.path:
        return False   # 무엇을 읽는지 모르면 거절한다
    if not inside(root, request.path):
        return False
    raw = request.raw.get("rawInput") if isinstance(request.raw, dict) else None
    if isinstance(raw, dict):
        for key in PATH_KEYS:
            value = raw.get(key)
            if isinstance(value, str) and not inside(root, value):
                return False
    return True


def list_engines(engines):
    items = []
    for name in engines.names():
        try:
            installed = bool(engines.get(name).installed())
        except Exception:  # 엔진 하나가 깨져도 목록은 보인다
            installed = False
        items.append({"name": name, "installed": installed})
    emit({"engines": items})
    return 0


def ask(engines):
    try:
        job = json.loads(sys.stdin.read() or "{}")
    except ValueError:
        emit({"type": "error", "error": "요청 형식이 잘못됐습니다."})
        return 2
    name = str(job.get("engine") or "")
    cwd = str(job.get("cwd") or "")
    prompt = str(job.get("prompt") or "").strip()
    preamble = str(job.get("preamble") or "") or None
    if name not in engines.names():
        emit({"type": "error", "error": f"엔진 '{name}'이 없습니다."})
        return 2
    if not cwd or not os.path.isdir(cwd):
        emit({"type": "error", "error": "논문 폴더를 찾지 못했습니다."})
        return 2
    if not prompt:
        emit({"type": "error", "error": "질문이 비었습니다."})
        return 2

    state = {"wrote": False, "gap": False}

    def on_text(text):
        # 도구를 쓴 뒤 이어지는 말은 빈 줄로 띄운다 (최종 답 TurnResult.text와 같은 모양)
        if state["gap"] and state["wrote"]:
            text = "\n\n" + text.lstrip("\n")
        state["gap"] = False
        state["wrote"] = state["wrote"] or bool(text.strip())
        emit({"type": "text", "text": text})

    def on_tool(request):
        state["gap"] = True
        emit({"type": "tool", "name": request.label})

    engine = engines.make(name, cwd, on_text=on_text, on_tool=on_tool,
                          on_permission=lambda request: allow(cwd, request), preamble=preamble)
    try:
        engine.start()
        result = engine.send(prompt)
        emit({"type": "done", "text": result.text, "stop": result.stop, "engine": name,
              "refused": len(result.refused)})
        return 0
    except engines.EngineError as error:
        emit({"type": "error", "error": str(error)})
        return 1
    except Exception as error:  # 엔진 프로세스가 끊기는 등
        emit({"type": "error", "error": f"엔진 실행 중 오류: {error}"})
        return 1
    finally:
        engine.close()


def main(argv):
    # 앱이 멈추게 하면 SIGTERM이 온다. SystemExit로 바꿔 finally에서 엔진을 닫게 한다.
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
    mode = argv[1] if len(argv) > 1 else ""
    if mode not in ("list", "ask"):
        emit({"type": "error", "error": "사용법: acp_bridge.py list | ask"})
        return 2
    try:
        engines = load_engines()
    except Exception as error:
        emit({"engines": []} if mode == "list" else {"type": "error", "error": str(error)})
        return 1
    return list_engines(engines) if mode == "list" else ask(engines)


if __name__ == "__main__":
    sys.exit(main(sys.argv))
