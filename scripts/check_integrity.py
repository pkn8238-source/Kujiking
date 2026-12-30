#!/usr/bin/env python3
"""쿠지킹 정적·버전·시그니처 일치 검사기.

검사 항목
  1) 프런트 버전 일치 — assets/app.js COVER_VER ↔ index.html ?v= ↔ 푸터 protoTag
  2) JavaScript 구문 — 로컬 JS 파일 + index.html 인라인 스크립트 (Chromium 파서로 컴파일)
  3) HTML — 로컬 자산 존재, 중복 id, 인라인 on* 핸들러가 실제 함수로 정의됐는지
  4) Python — 문법 + AST 기반 (정의된 함수 호출 인자 개수, 미정의 전역 심볼, self 메서드)
  5) CSS — 중괄호 균형

종료 코드: 0 = FAIL 없음, 1 = FAIL 있음, 2 = 검사기 자체 오류
사용: python3 scripts/check_integrity.py [--json]
"""
from __future__ import annotations

import ast
import builtins
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORKSPACE = ROOT.parents[1]
RESULTS: list[dict] = []


def add(status: str, area: str, name: str, detail: str = "") -> None:
    RESULTS.append({"status": status, "area": area, "name": name, "detail": detail})


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8", errors="replace")


# ────────────────────────────── 1. 버전 일치 ──────────────────────────────
def check_versions() -> None:
    app_path = ROOT / "assets/app.js"
    idx_path = ROOT / "index.html"
    if not app_path.exists() or not idx_path.exists():
        add("FAIL", "version", "필수 파일", "assets/app.js 또는 index.html 이 없습니다.")
        return
    app = read(app_path)
    idx = read(idx_path)

    m = re.search(r"var\s+COVER_VER\s*=\s*['\"]([^'\"]+)['\"]", app)
    if not m:
        add("FAIL", "version", "COVER_VER", "assets/app.js 에서 COVER_VER 를 찾지 못했습니다.")
        return
    cover = m.group(1)
    add("INFO", "version", "COVER_VER", cover)

    app_tags = re.findall(r"assets/app\.js\?v=([0-9][0-9A-Za-z.\-]*)", idx)
    if not app_tags:
        add("FAIL", "version", "app.js ?v=", "index.html 에 assets/app.js?v= 태그가 없습니다.")
    for v in sorted(set(app_tags)):
        add("PASS" if v == cover else "FAIL", "version", "app.js ?v=",
            f"{v} (COVER_VER {cover})")

    style_tags = re.findall(r"assets/styles\.css\?v=([0-9][0-9A-Za-z.\-]*)", idx)
    if not style_tags:
        add("FAIL", "version", "styles.css ?v=", "index.html 에 styles.css?v= 태그가 없습니다.")
    for v in sorted(set(style_tags)):
        add("PASS" if v == cover else "FAIL", "version", "styles.css ?v=",
            f"{v} (COVER_VER {cover})")

    pt = re.search(r'id="protoTag"[^>]*>\s*v?([0-9][0-9A-Za-z.\-]*)', idx)
    if not pt:
        add("WARN", "version", "protoTag", "index.html 푸터 protoTag 를 찾지 못했습니다.")
    else:
        add("PASS" if pt.group(1) == cover else "FAIL", "version", "footer protoTag",
            f"v{pt.group(1)} (COVER_VER {cover})")

    pol = ROOT / "policy.html"
    if pol.exists():
        pv = re.findall(r"assets/styles\.css\?v=([0-9][0-9A-Za-z.\-]*)", read(pol))
        for v in sorted(set(pv)):
            add("PASS" if v == cover else "WARN", "version", "policy styles.css ?v=",
                f"{v} (COVER_VER {cover})")

    # 독립 라이브러리는 프로젝트 관례상 별도 버전을 쓴다 — 참고만 남긴다.
    for lib in ("config.js", "pay-config.js"):
        vs = sorted(set(re.findall(r"assets/%s\?v=([0-9][0-9A-Za-z.\-]*)" % re.escape(lib), idx)))
        if vs:
            add("INFO", "version", f"{lib} ?v=", ", ".join(vs))


# ────────────────────────────── 브라우저 파서 ──────────────────────────────
def browser_env() -> str | None:
    """로컬에 내려받은 Chromium 의존 라이브러리 경로를 LD_LIBRARY_PATH 에 더한다."""
    libdir = WORKSPACE / ".browser-libs/root/usr/lib/x86_64-linux-gnu"
    old = os.environ.get("LD_LIBRARY_PATH", "")
    if libdir.exists():
        os.environ["LD_LIBRARY_PATH"] = str(libdir) + (":" + old if old else "")
        return str(libdir)
    return old or None


def js_syntax_check() -> None:
    js_files = [
        "assets/app.js", "assets/admin-panel.js", "assets/config.js",
        "assets/pay-config.js", "assets/sns-popup.js", "assets/sunday-popup.js", "assets/repost-popup.js", "assets/upgrade-popup.js",
        "assets/exchange.js",
    ]
    sources: dict[str, str] = {}
    for rel in js_files:
        p = ROOT / rel
        if p.exists():
            sources[rel] = read(p)

    idx = ROOT / "index.html"
    if idx.exists():
        html = read(idx)
        for i, m in enumerate(re.finditer(r"<script(?![^>]*\bsrc=)([^>]*)>(.*?)</script>", html, re.S | re.I)):
            attrs, body = m.group(1), m.group(2)
            if re.search(r'type=["\'](?!text/javascript|module|application/javascript)', attrs, re.I):
                continue
            if not body.strip():
                continue
            sources[f"index.html#inline{i}"] = body
        # 구조화 데이터(JSON-LD)는 JS 가 아니므로 제외 위에서 type 으로 걸러진다.

    if not sources:
        add("SKIP", "javascript", "JS 구문", "검사할 JS 가 없습니다.")
        return
    try:
        browser_env()
        from playwright.sync_api import sync_playwright
    except Exception as exc:  # noqa: BLE001
        add("FAIL", "javascript", "JS 구문", f"브라우저 파서를 준비하지 못했습니다: {exc}")
        return
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(headless=True)
            pg = b.new_page()
            for name, src in sources.items():
                try:
                    err = pg.evaluate(
                        "src => { try { new Function(src); return null; } catch (e) { return String(e && e.message || e); } }",
                        src,
                    )
                except Exception as exc:  # noqa: BLE001
                    err = str(exc)
                if err:
                    add("FAIL", "javascript", f"구문 {name}", str(err)[:300])
                else:
                    add("PASS", "javascript", f"구문 {name}", f"{len(src):,} chars")
            b.close()
    except Exception as exc:  # noqa: BLE001
        add("FAIL", "javascript", "JS 구문", f"Chromium 실행 실패: {type(exc).__name__}: {exc}")


# ────────────────────────────── 3. HTML ──────────────────────────────
SKIP_HREF = re.compile(r"^(?:[a-z][a-z0-9+.-]*:|//|#|javascript:|mailto:|tel:|data:)", re.I)


def local_target(ref: str) -> str | None:
    ref = ref.strip().split("#", 1)[0].split("?", 1)[0]
    if not ref or SKIP_HREF.match(ref):
        return None
    if ref.startswith("/"):
        return ref.lstrip("/")
    return None  # 상대경로는 index.html 기준만 아래에서 별도 처리


def check_html() -> None:
    pages_files = ["index.html", "policy.html", "404.html", "pay-test.html"]
    js_bundle = ""
    for rel in ("assets/app.js", "assets/admin-panel.js", "assets/sns-popup.js"):
        p = ROOT / rel
        if p.exists():
            js_bundle += "\n" + read(p)
    defined = set(re.findall(r"function\s+([A-Za-z_$][\w$]*)\s*\(", js_bundle))
    defined |= set(re.findall(r"(?:var|let|const)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function|\()", js_bundle))
    defined |= set(re.findall(r"(?:window|globalThis)\.([A-Za-z_$][\w$]*)\s*=", js_bundle))
    defined |= set(re.findall(r"([A-Za-z_$][\w$]*)\s*:\s*(?:async\s*)?function", js_bundle))
    builtin_handlers = {
        "return", "if", "event", "this", "window", "document", "location", "history",
        "alert", "confirm", "prompt", "open", "close", "print", "focus", "blur",
        "submit", "reset", "postMessage", "scrollTo", "setTimeout", "clearTimeout",
    }

    for rel in pages_files:
        p = ROOT / rel
        if not p.exists():
            continue
        html = read(p)

        # 3-1 로컬 자산 존재
        refs: list[str] = []
        for pat in (r'(?:src|href)=["\']([^"\']+)["\']',):
            refs += re.findall(pat, html)
        missing = []
        for ref in refs:
            if SKIP_HREF.match(ref.strip()):
                continue
            target = ref.strip().split("#", 1)[0].split("?", 1)[0]
            if not target:
                continue
            path = (ROOT / rel).parent / target if not target.startswith("/") else ROOT / target.lstrip("/")
            if not path.exists():
                missing.append(ref)
        if missing:
            add("FAIL", "html", f"{rel} 로컬 자산", ", ".join(sorted(set(missing))[:8]))
        else:
            add("PASS", "html", f"{rel} 로컬 자산", f"{len(refs)} refs")

        # 3-2 중복 id
        ids = re.findall(r'\bid=["\']([^"\']+)["\']', html)
        dup = sorted({i for i in ids if ids.count(i) > 1})
        add("PASS" if not dup else "FAIL", "html", f"{rel} 중복 id",
            "없음" if not dup else ", ".join(dup[:10]))

        # 3-3 인라인 핸들러 → 정의된 함수
        handlers = set(re.findall(r'\bon[a-z]+=["\']\s*([A-Za-z_$][\w$]*)\s*\(', html, re.I))
        handlers |= set(re.findall(r'\bon[a-z]+=["\'][^"\']*?\b([A-Za-z_$][\w$]*)\s*\(', html, re.I))
        handlers = {h for h in handlers if h not in builtin_handlers and not h.startswith("_")}
        # app.js 가 문자열로 만드는 HTML 의 핸들러도 같은 번들에서 정의됐는지 본다.
        js_handlers = set(re.findall(r'\bon[a-z]+=\\?["\']\s*([A-Za-z_$][\w$]*)\s*\(', js_bundle, re.I))
        unresolved = sorted(h for h in (handlers | js_handlers) if h not in defined)
        if unresolved:
            add("FAIL", "html", "미연결 핸들러",
                ", ".join(unresolved[:15]) + (" …" if len(unresolved) > 15 else ""))
        else:
            add("PASS", "html", "인라인 핸들러", f"{len(handlers | js_handlers)}개 모두 정의됨")


# ────────────────────────────── 4. Python AST ──────────────────────────────
class PyAudit(ast.NodeVisitor):
    def __init__(self, src: str, filename: str):
        self.filename = filename
        self.src = src
        self.tree = ast.parse(src, filename)
        self.funcs: dict[str, ast.AST] = {}
        self.classes: dict[str, dict] = {}
        self.module_bindings: set[str] = set()
        self.errors: list[str] = []
        self.warnings: list[str] = []
        self.star_import = False

    def run(self) -> None:
        for node in ast.walk(self.tree):
            if isinstance(node, (ast.Import, ast.ImportFrom)):
                if isinstance(node, ast.ImportFrom) and any(a.name == "*" for a in node.names):
                    self.star_import = True
                for a in node.names:
                    self.module_bindings.add((a.asname or a.name).split(".")[0])
            elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                self.funcs[node.name] = node
                self.module_bindings.add(node.name)
                if len(node.name) > 1 and node.name in getattr(self, "_seen_funcs", set()):
                    self.warnings.append(f"함수 중복 정의: {node.name}")
                self._seen_funcs = getattr(self, "_seen_funcs", set()) | {node.name}
            elif isinstance(node, ast.comprehension):
                for nm in ast.walk(node.target):
                    if isinstance(nm, ast.Name):
                        self.module_bindings.add(nm.id)
            elif isinstance(node, ast.ClassDef):
                methods = {n.name: n for n in node.body if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))}
                attrs = set()
                for n in ast.walk(node):
                    if isinstance(n, ast.Attribute) and isinstance(n.value, ast.Name) and n.value.id == "self" and isinstance(n.ctx, ast.Store):
                        attrs.add(n.attr)
                self.classes[node.name] = {"node": node, "methods": methods, "attrs": attrs}
                self.module_bindings.add(node.name)
            elif isinstance(node, (ast.Assign, ast.AnnAssign, ast.AugAssign)):
                targets = node.targets if isinstance(node, ast.Assign) else [node.target]
                for t in targets:
                    for nm in ast.walk(t):
                        if isinstance(nm, ast.Name):
                            self.module_bindings.add(nm.id)
            elif isinstance(node, (ast.For, ast.AsyncFor)):
                for nm in ast.walk(node.target):
                    if isinstance(nm, ast.Name):
                        self.module_bindings.add(nm.id)
            elif isinstance(node, ast.withitem):
                if node.optional_vars is not None:
                    for nm in ast.walk(node.optional_vars):
                        if isinstance(nm, ast.Name):
                            self.module_bindings.add(nm.id)
            elif isinstance(node, ast.ExceptHandler) and node.name:
                self.module_bindings.add(node.name)

        self._check_arity()
        self._check_self_calls()
        self._check_globals()

    # 정의된 함수 호출의 인자 개수
    def _check_arity(self) -> None:
        for node in ast.walk(self.tree):
            if not isinstance(node, ast.Call) or not isinstance(node.func, ast.Name):
                continue
            fn = self.funcs.get(node.func.id)
            if fn is None:
                continue
            if any(isinstance(a, ast.Starred) for a in node.args) or any(k.arg is None for k in node.keywords):
                continue
            a = fn.args
            posonly = len(getattr(a, "posonlyargs", []) or [])
            args = list(getattr(a, "posonlyargs", []) or []) + list(a.args)
            required = posonly + len(a.args) - len(a.defaults)
            total = len(args) + (1 if a.vararg else 0)
            npos = len(node.args)
            kwargs = {k.arg for k in node.keywords if k.arg}
            params = {p.arg for p in args} | {p.arg for p in a.kwonlyargs}
            if npos < required:
                self.errors.append(
                    f"{self.filename}:{node.lineno} {fn.name}() 호출 인자 부족 — 필요 {required}개, 전달 {npos}개")
            elif not a.vararg and npos > total:
                self.errors.append(
                    f"{self.filename}:{node.lineno} {fn.name}() 호출 인자 초과 — 최대 {total}개, 전달 {npos}개")
            unknown = kwargs - params
            if unknown and not a.kwarg:
                self.errors.append(
                    f"{self.filename}:{node.lineno} {fn.name}() 알 수 없는 키워드 인자: {', '.join(sorted(unknown))}")

    # self.메서드() 오타
    def _check_self_calls(self) -> None:
        # BaseHTTPRequestHandler 등 상속받은 표준 메서드는 검사 대상이 아니다.
        inherited = {
            "send_response", "send_response_only", "send_header", "end_headers", "send_error",
            "address_string", "log_message", "log_error", "log_request", "version_string",
            "date_time_string", "handle_one_request", "handle", "finish", "flush_headers",
            "close_connection", "setup", "readline", "rfile", "wfile", "error_message_format",
            "shutdown_request", "shutdown", "server_bind", "server_activate", "server_close",
            "protocol_version", "server_version", "sys_version", "default_request_version",
        }
        for cname, info in self.classes.items():
            methods, attrs = info["methods"], info["attrs"]
            for m in methods.values():
                for node in ast.walk(m):
                    if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute) \
                            and isinstance(node.func.value, ast.Name) and node.func.value.id == "self":
                        name = node.func.attr
                        if name not in methods and name not in attrs and name not in inherited:
                            self.warnings.append(
                                f"{self.filename}:{node.lineno} {cname}.self.{name}() — 클래스에 없는 메서드/속성")

    # 미정의 전역 심볼 (symtable)
    def _check_globals(self) -> None:
        if self.star_import:
            self.warnings.append("from x import * 가 있어 미정의 심볼 검사를 건너뜁니다.")
            return
        import symtable

        st = symtable.symtable(self.src, self.filename, "exec")
        allowed = self.module_bindings | set(dir(builtins)) | {"__file__", "__name__", "__doc__", "__package__", "__builtins__"}

        def walk(table):
            for sym in table.get_symbols():
                if sym.is_referenced() and sym.is_global() and sym.get_name() not in allowed:
                    self.errors.append(f"{self.filename}: 미정의 전역 심볼 '{sym.get_name()}' (scope {table.get_name()})")
            for child in table.get_children():
                walk(child)

        walk(st)


def check_python() -> None:
    files = [
        ROOT / "server/kjpay_api.py",
        ROOT / "server/recover_unissued.py",
    ]
    live = ROOT / "server/live_snapshot"
    if live.exists():
        files += [live / "api_server.py", live / "kujiking_worker.py"]
    versions = {}
    for p in files:
        if not p.exists():
            continue
        rel = str(p.relative_to(ROOT))
        src = read(p)
        try:
            ast.parse(src, rel)
            add("PASS", "python", f"문법 {rel}", f"{len(src.splitlines())} lines")
        except SyntaxError as exc:
            add("FAIL", "python", f"문법 {rel}", f"line {exc.lineno}: {exc.msg}")
            continue
        try:
            audit = PyAudit(src, rel)
            audit.run()
            if audit.errors:
                add("FAIL", "python", f"AST {rel}", " | ".join(audit.errors[:8]))
            else:
                add("PASS", "python", f"AST {rel}", "정의 함수 인자·전역 심볼 정상")
            for w in audit.warnings[:5]:
                add("WARN", "python", f"AST 경고 {rel}", w)
        except Exception as exc:  # noqa: BLE001
            add("FAIL", "python", f"AST {rel}", f"{type(exc).__name__}: {exc}")
        m = re.search(r'^VERSION\s*=\s*"([^"]+)"', src, re.M)
        if m:
            versions[rel] = m.group(1)

    if len(versions) > 1:
        vals = set(versions.values())
        if len(vals) > 1:
            add("WARN", "python", "서버 버전 차이", json.dumps(versions, ensure_ascii=False))
        else:
            add("PASS", "python", "서버 버전 일치", ", ".join(vals))


# ────────────────────────────── 5. CSS ──────────────────────────────
def check_css() -> None:
    p = ROOT / "assets/styles.css"
    if not p.exists():
        add("FAIL", "css", "styles.css", "파일 없음")
        return
    css = read(p)
    stripped = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    stripped = re.sub(r'"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'', "", stripped)
    bal = stripped.count("{") - stripped.count("}")
    add("PASS" if bal == 0 else "FAIL", "css", "중괄호 균형", f"{{ {stripped.count('{')} / }} {stripped.count('}')} (차이 {bal})")


def main() -> int:
    as_json = "--json" in sys.argv
    try:
        check_versions()
        js_syntax_check()
        check_html()
        check_python()
        check_css()
    except Exception as exc:  # noqa: BLE001
        add("FAIL", "integrity", "검사기 예외", f"{type(exc).__name__}: {exc}")

    fails = [r for r in RESULTS if r["status"] == "FAIL"]
    warns = [r for r in RESULTS if r["status"] == "WARN"]
    if as_json:
        print(json.dumps({"results": RESULTS, "fails": len(fails), "warns": len(warns)}, ensure_ascii=False, indent=2))
    else:
        icons = {"PASS": "PASS", "FAIL": "FAIL", "WARN": "WARN", "INFO": "INFO", "SKIP": "SKIP"}
        for r in RESULTS:
            print(f"[{icons.get(r['status'], r['status']):4}] {r['area']:<9} {r['name']}: {r['detail']}")
        print(f"\n합계: PASS {sum(1 for r in RESULTS if r['status']=='PASS')} · "
              f"FAIL {len(fails)} · WARN {len(warns)}")
        if fails:
            print("\n배포 금지 — FAIL 항목을 먼저 해결하세요.")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
