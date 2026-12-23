#!/usr/bin/env python3
"""쿠지킹 자동 회귀 테스트 (읽기 전용).

원칙
  · 실제로 실행한 항목만 PASS. 돈·실계정·실기기가 필요한 항목은 MANUAL, 환경 제약은 SKIPPED.
  · FAIL 이 하나라도 있으면 exit 1 (배포 차단). MANUAL/SKIPPED 는 통과로 세지 않는다.
  · 운영 DB·고객 데이터를 바꾸는 요청을 보내지 않는다. 결제 승인·뽑기·가입·배송신청 없음.

사용
  python3 scripts/regression_test.py --profile full        # 로컬 + 라이브 전체
  python3 scripts/regression_test.py --profile push        # push 전 게이트(기본)
  python3 scripts/regression_test.py --profile postdeploy --expected-version 4.6.83
"""
from __future__ import annotations

import argparse
import json
import os
import re
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORKSPACE = ROOT.parents[1]
LIVE = os.environ.get("KJ_LIVE_URL", "https://kujiking.co.kr").rstrip("/")
HEALTH = os.environ.get("KJ_HEALTH_URL", "https://1-201-107-96.sslip.io/health").rstrip("/")
ART = ROOT / "qa_gate" / datetime.now().strftime("%Y%m%d_%H%M%S")
RESULTS: list[dict] = []
START = time.time()
LOCAL_PORT = 0


def add(status: str, area: str, name: str, detail: str = "") -> None:
    RESULTS.append({"status": status, "area": area, "name": name, "detail": detail})
    print(f"[{status:6}] {area:<12} {name}: {detail}", flush=True)


# ────────────────────────────── HTTP ──────────────────────────────
def http(url: str, method: str = "GET", headers: dict | None = None, body: bytes | None = None,
         timeout: int = 20) -> tuple[int, dict, bytes]:
    h = {"User-Agent": "KujikingRegressionGate/1.0", "Accept": "*/*",
         "Cache-Control": "no-cache"}
    if headers:
        h.update(headers)
    req = urllib.request.Request(url, data=body, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read()
    except Exception as e:  # noqa: BLE001
        return 0, {}, f"{type(e).__name__}: {e}".encode()


def site_config(base: str) -> tuple[str, str]:
    st, _, raw = http(base + "/assets/config.js")
    txt = raw.decode("utf-8", "replace")
    u = re.search(r"SUPABASE_URL['\"]?\s*:\s*['\"]([^'\"]+)", txt)
    k = re.search(r"SUPABASE_ANON_KEY['\"]?\s*:\s*['\"]([^'\"]+)", txt)
    if not u or not k:
        raise RuntimeError("config.js 에서 Supabase URL/anon key 를 찾지 못했습니다.")
    return u.group(1).rstrip("/"), k.group(1)


def sb(url: str, key: str, path: str, headers: dict | None = None) -> tuple[int, bytes, dict]:
    h = {"apikey": key, "Authorization": "Bearer " + key}
    if headers:
        h.update(headers)
    st, hdrs, body = http(url + path, headers=h)
    return st, body, hdrs


# ────────────────────────────── 1. 정적 검사 ──────────────────────────────
def static_gate() -> None:
    p = subprocess.run([sys.executable, str(ROOT / "scripts/check_integrity.py")],
                       capture_output=True, text=True, timeout=300)
    detail = (p.stdout or "").strip().splitlines()[-3:]
    if p.returncode == 0:
        add("PASS", "static", "check_integrity.py", " / ".join(detail)[-300:])
    else:
        fails = [l for l in (p.stdout or "").splitlines() if l.startswith("[FAIL]")]
        add("FAIL", "static", "check_integrity.py", "; ".join(fails)[:600] or (p.stderr or "")[:300])


def local_version_markers() -> dict:
    idx = (ROOT / "index.html").read_text(encoding="utf-8", errors="replace")
    app = (ROOT / "assets/app.js").read_text(encoding="utf-8", errors="replace")
    m = re.search(r"var\s+COVER_VER\s*=\s*['\"]([^'\"]+)['\"]", app)
    cover = m.group(1) if m else ""
    tags = sorted(set(re.findall(r"assets/app\.js\?v=([0-9][0-9A-Za-z.\-]*)", idx)))
    st = sorted(set(re.findall(r"assets/styles\.css\?v=([0-9][0-9A-Za-z.\-]*)", idx)))
    pt = re.search(r'id="protoTag"[^>]*>\s*v?([0-9][0-9A-Za-z.\-]*)', idx)
    pv = pt.group(1) if pt else ""
    return {"cover": cover, "app": tags, "css": st, "proto": pv,
            "ok": bool(cover) and tags == [cover] and st == [cover] and pv == cover}


# ────────────────────────────── 2. 라이브 HTTP ──────────────────────────────
def check_target(base: str, label: str, expected_version: str | None = None, strict_live: bool = False) -> None:
    st, _, raw = http(base + "/?gate=" + str(int(time.time())))
    html = raw.decode("utf-8", "replace")
    add("PASS" if st == 200 and "쿠지킹" in html else "FAIL", "site", f"{label} 홈 200",
        f"HTTP {st}, {len(html):,} bytes")

    st, _, raw = http(base + "/assets/app.js?gate=" + str(int(time.time())))
    app = raw.decode("utf-8", "replace")
    m = re.search(r"var\s+COVER_VER\s*=\s*['\"]([^'\"]+)['\"]", app)
    cover = m.group(1) if m else ""
    add("PASS" if st == 200 and cover else "FAIL", "site", f"{label} app.js", f"HTTP {st}, COVER_VER={cover or '?'}")

    tags = sorted(set(re.findall(r"assets/app\.js\?v=([0-9][0-9A-Za-z.\-]*)", html)))
    style_tags = sorted(set(re.findall(r"assets/styles\.css\?v=([0-9][0-9A-Za-z.\-]*)", html)))
    pt = re.search(r'id="protoTag"[^>]*>\s*v?([0-9][0-9A-Za-z.\-]*)', html)
    pv = pt.group(1) if pt else ""
    ok = bool(cover) and tags == [cover] and style_tags == [cover] and pv == cover
    if ok:
        add("PASS", "site", f"{label} 버전 일치",
            f"COVER_VER={cover} · app?{tags} · css?{style_tags} · protoTag=v{pv}")
    elif label != "local" and not strict_live:
        # push 전에는 라이브가 아직 이전 버전/이전 푸터인 것이 정상이다.
        #   로컬 빌드가 일관되면 '배포 대기'로 알리고, 로컬까지 깨졌으면 FAIL.
        lc = local_version_markers()
        if lc["ok"]:
            add("WARN", "site", f"{label} 버전 일치(배포 대기)",
                f"라이브 COVER_VER={cover}·protoTag=v{pv} / 로컬 {lc['cover']} (아직 미배포)")
        else:
            add("FAIL", "site", f"{label} 버전 일치",
                f"COVER_VER={cover} · app?{tags} · css?{style_tags} · protoTag=v{pv} / 로컬도 불일치")
    else:
        add("FAIL", "site", f"{label} 버전 일치",
            f"COVER_VER={cover} · app?{tags} · css?{style_tags} · protoTag=v{pv}")
    if expected_version and cover and cover != expected_version:
        add("FAIL", "site", f"{label} 배포 버전", f"기대 {expected_version}, 실제 {cover}")

    for rel in ("assets/styles.css", "assets/config.js", "assets/pay-config.js",
                "assets/admin-panel.js", "manifest.webmanifest", "assets/og-image.png",
                "policy.html", "404.html"):
        st, _, b = http(base + "/" + rel)
        add("PASS" if st == 200 and len(b) > 50 else "FAIL", "site", f"{label} {rel}", f"HTTP {st}, {len(b):,} bytes")

    st, _, raw = http(base + "/policy.html")
    pol = raw.decode("utf-8", "replace")
    for word in ("청약철회", "개인정보", "확률", "환불", "통신판매업"):
        add("PASS" if word in pol else "FAIL", "legal", f"{label} 약관 '{word}'", "포함" if word in pol else "없음")

    # 로컬 빌드와 라이브 버전 차이 — push 전에는 라이브가 뒤처지는 게 정상(INFO)
    local_app = (ROOT / "assets/app.js").read_text(encoding="utf-8", errors="replace")
    lm = re.search(r"var\s+COVER_VER\s*=\s*['\"]([^'\"]+)['\"]", local_app)
    if label != "local" and lm and cover:
        if lm.group(1) == cover:
            add("INFO", "live", "로컬=라이브 버전", cover)
        else:
            add("INFO", "live", "로컬≠라이브 버전", f"로컬 {lm.group(1)} / 라이브 {cover} (배포 대기 또는 미배포)")


def check_health() -> None:
    st, _, raw = http(HEALTH)
    try:
        d = json.loads(raw)
    except Exception:  # noqa: BLE001
        d = {}
    ok = st == 200 and d.get("ok") is True
    add("PASS" if ok else "FAIL", "server", "/health",
        f"HTTP {st} version={d.get('version')} portone={d.get('portone')} db={d.get('db')} sms={d.get('sms')}")
    for k in ("portone", "db"):
        if k in d:
            add("PASS" if d.get(k) is not False else "FAIL", "server", f"/health {k}", str(d.get(k)))


def check_server_api() -> None:
    # 인증 없이 호출 — 결제·DB 변경 없이 401 만 확인한다.
    for path in ("/api/pay/issue-coupons", "/api/pay/delivery", "/api/pay/cancel"):
        st, _, b = http(HEALTH.rsplit("/health", 1)[0] + path, method="POST",
                        headers={"Content-Type": "application/json", "Origin": "https://kujiking.co.kr"},
                        body=b"{}")
        add("PASS" if st == 401 else "FAIL", "server", f"무인증 {path}", f"HTTP {st} {b[:120]!r}")

    # 서명 없는 가짜 취소 웹훅 → 포트원 실조회 후 무시되어야 한다(상태 변경 없음).
    #   WEBHOOK_SECRET 미설정 시 서명 대신 포트원 API 재확인으로 방어한다.
    st, _, b = http(HEALTH.rsplit("/health", 1)[0] + "/api/pay/webhook", method="POST",
                    headers={"Content-Type": "application/json"},
                    body=json.dumps({"type": "Transaction.Cancelled",
                                     "data": {"paymentId": "kjgatefake0000000000"}}).encode())
    ok = st == 200 and b"ignored" in b
    add("PASS" if ok else "FAIL", "server", "가짜 취소 웹훅 무시", f"HTTP {st} {b[:160]!r}")

    st, _, b = http(HEALTH.rsplit("/health", 1)[0] + "/api/pay/webhook", method="POST",
                    headers={"Content-Type": "application/json"}, body=b"{not-json")
    add("PASS" if st in (400, 401, 422) else "FAIL", "server", "깨진 웹훅 본문 거부", f"HTTP {st} {b[:120]!r}")

    base = HEALTH.rsplit("/health", 1)[0]
    st, _, _ = http(base + "/no-such-endpoint")
    add("PASS" if st == 404 else "FAIL", "server", "없는 주소 404", f"HTTP {st}")
    st, _, _ = http(base + "/health", method="OPTIONS", headers={"Origin": "https://evil.example"})
    add("PASS" if st == 403 else "FAIL", "server", "CORS 차단", f"HTTP {st}")
    st, _, _ = http(base + "/health", method="OPTIONS", headers={"Origin": "https://kujiking.co.kr"})
    add("PASS" if st in (200, 204) else "FAIL", "server", "CORS 허용", f"HTTP {st}")


# ────────────────────────────── 3. 보안 RLS ──────────────────────────────
def check_security() -> None:
    st, _, raw = http(LIVE + "/assets/config.js")
    try:
        url, key = site_config(LIVE)
    except Exception as exc:  # noqa: BLE001
        add("FAIL", "security", "config.js", str(exc))
        return

    def expect_block(name: str, path: str, allow_empty: bool = False) -> None:
        st, b, _ = sb(url, key, path)
        if st in (401, 403):
            add("PASS", "security", name, f"HTTP {st} 차단")
        elif st == 200 and allow_empty and json.loads(b or b"[]") == []:
            add("PASS", "security", name, "HTTP 200, 빈 결과")
        else:
            add("FAIL", "security", name, f"HTTP {st} {b[:160]!r}")

    expect_block("tickets 미판매 번호", "/rest/v1/tickets?select=n&status=eq.available&limit=1", allow_empty=True)
    expect_block("tickets buyer_id", "/rest/v1/tickets?select=buyer_id&limit=1")
    expect_block("profiles", "/rest/v1/profiles?select=id,email&limit=1")
    expect_block("kj_payments", "/rest/v1/kj_payments?select=payment_id&limit=1")
    expect_block("exchange_codes", "/rest/v1/exchange_codes?select=code&limit=1")
    expect_block("boards.seed", "/rest/v1/boards?select=id,seed&limit=1")
    # 관리자 RPC — 인자를 넣어 호출해야 함수가 매칭된다(실행되면 안 됨).
    st, _, b = http(url + "/rest/v1/rpc/admin_grant_coupons", method="POST",
                    headers={"apikey": key, "Authorization": "Bearer " + key, "Content-Type": "application/json"},
                    body=json.dumps({"p_user_id": "00000000-0000-0000-0000-000000000000",
                                     "p_board_id": "00000000-0000-0000-0000-000000000000",
                                     "p_qty": 1, "p_note": "gate"}).encode())
    add("PASS" if st in (401, 403, 404) else "FAIL", "security", "admin_grant_coupons RPC", f"HTTP {st} {b[:120]!r}")

    # 공개 판매 현황은 읽혀야 한다 (구매자 이름 마스킹 포함)
    st, b, _ = sb(url, key, "/rest/v1/tickets?select=board_id,n,status,buyer_name,grade,drawn_at,is_last&status=eq.sold&limit=2")
    add("PASS" if st == 200 else "FAIL", "security", "tickets 판매 현황 공개", f"HTTP {st}")

    # buyer_avatar 는 v4.6.15 설계상 공개 컬럼 — 미허용이면 실시간 현황에서 401 이 난다.
    st, b, _ = sb(url, key, "/rest/v1/tickets?select=board_id,n,buyer_avatar&status=eq.sold&limit=1")
    add("PASS" if st == 200 else "FAIL", "security", "tickets buyer_avatar 공개",
        f"HTTP {st} {b[:120]!r}")


def check_data_counts() -> None:
    try:
        url, key = site_config(LIVE)
    except Exception:  # noqa: BLE001
        return
    st, b, _ = sb(url, key, "/rest/v1/public_boards?select=id,title,status,ticket_count,price&status=eq.open")
    try:
        boards = json.loads(b)
    except Exception:  # noqa: BLE001
        boards = []
    add("PASS" if st == 200 and boards else "FAIL", "data", "진행 중인 판", f"{len(boards)}개")

    st2, b2, h = sb(url, key, "/rest/v1/tickets?select=n&status=eq.sold", headers={"Range": "0-0", "Prefer": "count=exact"})
    cr = h.get("Content-Range") or h.get("content-range") or ""
    m = re.search(r"/(\d+)$", cr)
    total = int(m.group(1)) if m else -1
    add("PASS" if st2 in (200, 206) and total > 0 else "FAIL", "data", "판매 완료 번호", f"HTTP {st2}, count={total}")


# ────────────────────────────── 4. 브라우저 ──────────────────────────────
def browser_env() -> None:
    libdir = WORKSPACE / ".browser-libs/root/usr/lib/x86_64-linux-gnu"
    if libdir.exists():
        old = os.environ.get("LD_LIBRARY_PATH", "")
        os.environ["LD_LIBRARY_PATH"] = str(libdir) + (":" + old if old else "")


class Collector:
    def __init__(self, page):
        self.console: list[str] = []
        self.failed: list[tuple[int, str]] = []
        page.on("console", lambda m: self.console.append(f"{m.type}: {m.text}") if m.type == "error" else None)
        page.on("pageerror", lambda e: self.console.append(f"pageerror: {e}"))
        page.on("response", lambda r: self.failed.append((r.status, r.url)) if r.status >= 400 else None)

    def clean(self, label: str) -> None:
        ignore = ("favicon", "/cdn-cgi/", "chrome-extension")
        cons = [c for c in self.console if not any(i in c for i in ignore)]
        fails = [(s, u) for s, u in self.failed if not any(i in u for i in ignore)]
        add("PASS" if not cons else "FAIL", "browser", f"{label} 콘솔 에러", f"{len(cons)}건" + (f" · {cons[0][:200]}" if cons else ""))
        add("PASS" if not fails else "FAIL", "browser", f"{label} 네트워크 4xx/5xx",
            f"{len(fails)}건" + (f" · {fails[0][0]} {fails[0][1][:180]}" if fails else ""))


def close_popup(pg) -> None:
    # v4.7.8 — 홈 첫 진입 팝업이 떠 있으면 실제 손님처럼 닫고 진행한다.
    #   (팝업이 열린 채로는 헤더·판 카드 클릭이 가로막힌다. 결제 안내 팝업은 v4.7.8 에서 내렸고,
    #    배포 전 라이브(v4.7.7)를 검사할 때만 남아 있으므로 있을 때만 닫는다.)
    # v4.9.7 — '시스템 업그레이드 안내' 팝업 추가. 손님처럼 '확인' 을 눌러 닫고 진행한다.
    for popup_sel, close_sel in (
        ("#repostPopup:not([hidden])", "#repostPopup .repost-shot-x"),
        ("#sundayPopup:not([hidden])", "#sundayPopup .sun-shot-x"),
        ("#upgradePopup:not([hidden])", "#upgradePopup .gs-cta"),
        ("#payNoticePopup:not([hidden])", '#payNoticePopup .payn-foot-btn[data-action="pay-notice-close"]'),
        (".sns-shot-x", ".sns-shot-x"),
    ):
        try:
            if pg.locator(popup_sel).count() and pg.locator(popup_sel).first.is_visible():
                pg.locator(close_sel).first.click(timeout=2500)
                pg.wait_for_timeout(250)
        except Exception:  # noqa: BLE001
            pass


def run_browser(base: str, label: str, full: bool = True, route_local: bool = False) -> None:
    browser_env()
    try:
        from playwright.sync_api import sync_playwright
    except Exception as exc:  # noqa: BLE001
        add("FAIL", "browser", f"{label} 브라우저", f"Playwright 없음: {exc}")
        return
    ART.mkdir(parents=True, exist_ok=True)
    try:
        import mimetypes

        def serve_local(route):
            """로컬 빌드를 운영 도메인(https://kujiking.co.kr)으로 서빙한다.
            이렇게 해야 결제 서버 CORS(운영 도메인만 허용)가 운영과 같은 조건이 된다."""
            from urllib.parse import urlparse
            u = urlparse(route.request.url)
            rel = u.path.lstrip("/") or "index.html"
            target = (ROOT / rel).resolve()
            try:
                target.relative_to(ROOT.resolve())
            except Exception:  # noqa: BLE001
                return route.fulfill(status=404, body=b"not found")
            if target.is_dir():
                target = target / "index.html"
            if not target.is_file():
                return route.fulfill(status=404, body=b"not found")
            ctype = mimetypes.guess_type(str(target))[0] or "application/octet-stream"
            return route.fulfill(status=200, body=target.read_bytes(), content_type=ctype)

        with sync_playwright() as p:
            b = p.chromium.launch(headless=True)
            for w, h, tag in ((390, 844, "m390"), (1440, 900, "pc1440")):
                ctx = b.new_context(viewport={"width": w, "height": h})
                if route_local:
                    ctx.route("https://kujiking.co.kr/**", serve_local)
                pg = ctx.new_page()
                col = Collector(pg)
                st = pg.goto(base + "/?gate=" + str(int(time.time())), wait_until="domcontentloaded", timeout=45000)
                pg.wait_for_timeout(2800)
                add("PASS" if st and st.status == 200 else "FAIL", "browser", f"{label} {tag} 홈",
                    f"HTTP {st.status if st else 0}, title={pg.title()[:40]}")
                cards = pg.locator("#boardList .board-card").count()
                add("PASS" if cards > 0 else "FAIL", "browser", f"{label} {tag} 판 카드", f"{cards}개")
                hscroll = pg.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth + 1")
                add("PASS" if not hscroll else "FAIL", "browser", f"{label} {tag} 가로 넘침", str(hscroll))
                close_popup(pg)
                try:
                    pg.screenshot(path=str(ART / f"{label}_{tag}_home.png"), full_page=False)
                except Exception:  # noqa: BLE001
                    pass
                col.clean(f"{label} {tag} 홈")
                if full and tag == "m390":
                    run_home_interactions(pg, label)
                    run_board_page(b, base, label, route_local=route_local)
                pg.close()
                ctx.close()
            b.close()
    except Exception as exc:  # noqa: BLE001
        add("FAIL", "browser", f"{label} 실행", f"{type(exc).__name__}: {exc}")


def run_home_interactions(pg, label: str) -> None:
    # 로그인 모달 — 실제 로그인은 하지 않고 UI·검증만 확인
    col = Collector(pg)
    try:
        close_popup(pg)
        pg.locator("#authBtn").click(timeout=8000)
        pg.wait_for_timeout(500)
        inputs = pg.locator("input:visible")
        has_email = pg.locator("input[type=email]:visible").count() > 0
        has_pw = pg.locator("input[type=password]:visible").count() > 0
        add("PASS" if has_email and has_pw else "FAIL", "browser", f"{label} 로그인 모달", f"email={has_email}, password={has_pw}")
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(300)
    except Exception as exc:  # noqa: BLE001
        add("FAIL", "browser", f"{label} 로그인 모달", f"{type(exc).__name__}: {exc}"[:250])
    col.clean(f"{label} 로그인 모달")

    # 출석체크 룰렛 — 비로그인 안내까지 확인 (실제 추첨은 MANUAL)
    col2 = Collector(pg)
    try:
        pg.locator("button", has_text="출석체크").first.click(timeout=8000)
        pg.wait_for_timeout(600)
        body = pg.locator("body").inner_text()
        ok = "출석체크" in body and ("로그인" in body)
        add("PASS" if ok else "FAIL", "browser", f"{label} 출석 룰렛 진입", "비로그인 안내 표시" if ok else "안내 없음")
        pg.keyboard.press("Escape")
    except Exception as exc:  # noqa: BLE001
        add("FAIL", "browser", f"{label} 출석 룰렛 진입", f"{type(exc).__name__}: {exc}"[:200])
    col2.clean(f"{label} 출석 룰렛")


def run_board_page(b, base: str, label: str, route_local: bool = False) -> None:
    try:
        url, key = site_config(base)
        st, raw, _ = sb(url, key, "/rest/v1/public_boards?select=id,title,status,board_mode&status=eq.open&board_mode=neq.raid&limit=1")
        board = (json.loads(raw) or [{}])[0]
        if not board.get("id"):
            add("FAIL", "browser", f"{label} 판 상세", "열 수 있는 open 판이 없습니다.")
            return
    except Exception as exc:  # noqa: BLE001
        add("FAIL", "browser", f"{label} 판 상세", f"판 조회 실패: {exc}")
        return
    ctx = b.new_context(viewport={"width": 390, "height": 844})
    if route_local:
        import mimetypes
        from urllib.parse import urlparse

        def serve_local(route):
            u = urlparse(route.request.url)
            rel = u.path.lstrip("/") or "index.html"
            target = (ROOT / rel).resolve()
            if target.is_dir():
                target = target / "index.html"
            if not target.is_file():
                return route.fulfill(status=404, body=b"not found")
            ctype = mimetypes.guess_type(str(target))[0] or "application/octet-stream"
            return route.fulfill(status=200, body=target.read_bytes(), content_type=ctype)
        ctx.route("https://kujiking.co.kr/**", serve_local)
    pg = ctx.new_page()
    col = Collector(pg)
    reqs: list[str] = []
    pg.on("request", lambda r: reqs.append(r.url))
    try:
        pg.goto(base + f"/#/board/{board['id']}", wait_until="domcontentloaded", timeout=45000)
        pg.wait_for_timeout(3500)
        # v4.9.53 — 비로그인 판 상세는 로그인 잠금 화면을 보여 준다(티켓 번호판·상세 현황 잠금).
        #   · 로그인 후의 판 상세·번호판 열람은 별도 로그인 검증(라이브 QA 세션)에서 확인한다.
        gate = pg.locator("#boardGate")
        gate_txt = gate.inner_text() if gate.count() else ""
        gate_visible = gate.count() > 0 and gate.is_visible()
        ok_gate = (gate_visible
                   and "로그인 후 티켓 번호판과 상세 현황을 확인할 수 있어요" in gate_txt
                   and "로그인 / 회원가입" in gate_txt)
        add("PASS" if ok_gate else "FAIL", "browser", f"{label} 비로그인 판 상세 잠금",
            gate_txt.replace("\n", " | ")[:180])
        hero_visible = pg.locator("#boardHero").is_visible() if pg.locator("#boardHero").count() else False
        add("PASS" if not hero_visible else "FAIL", "browser", f"{label} 비로그인 상세 내용 숨김",
            f"boardHero_visible={hero_visible}")
        # 상세용 tickets 행 · board_sold_rows(RPC) · draws/my_draws_safe 요청이 0건인지
        detail_calls = [u for u in reqs if ("/rest/v1/tickets" in u or "rpc/board_sold_rows" in u
                                            or "/rest/v1/draws" in u or "my_draws_safe" in u)]
        add("PASS" if not detail_calls else "FAIL", "browser", f"{label} 비로그인 상세 API 요청 0",
            f"{len(detail_calls)}건" + (f" · {detail_calls[0][:180]}" if detail_calls else ""))
        try:
            pg.screenshot(path=str(ART / f"{label}_m390_board.png"), full_page=False)
        except Exception:  # noqa: BLE001
            pass
        col.clean(f"{label} 판 상세")
    except Exception as exc:  # noqa: BLE001
        add("FAIL", "browser", f"{label} 판 상세", f"{type(exc).__name__}: {exc}"[:250])
    finally:
        pg.close()
        ctx.close()


# ────────────────────────────── 수동 필수 ──────────────────────────────
def manual_items() -> None:
    manual = [
        ("회원가입·로그인(실계정)", "가입 문자 인증·로그인 세션은 실제 번호 필요"),
        ("실제 카드 결제 승인", "포트원 KG이니시스 실결제 — 돈이 나가므로 자동 실행 금지"),
        ("결제 후 뽑기권 자동 지급", "실결제 1건 필요"),
        ("중복 결제·중복 지급 방지", "실결제·동시 요청 필요"),
        ("결제 취소·실패 처리", "실결제 취소 필요"),
        ("스마트스토어 교환 코드 등록", "네이버 실제 주문·워커 문자 발송 필요"),
        ("쿠지 뽑기·연속 뽑기·통털이 실행", "뽑기권·포인트가 실제로 차감됨"),
        ("당첨 보관함 지급", "뽑기 실행 후 계정에서 확인"),
        ("포인트 적립·차감·출석 룰렛 추첨", "로그인 계정에서 1일 1회 실제 추첨"),
        ("상품 교환·배송 신청·포장 체크", "로그인·관리자 계정 필요"),
        ("관리자 페이지 11개 탭", "관리자 계정 로그인 필요(비밀번호는 볼트에만 있음)"),
        ("아이폰 실기기 확인", "Safari 실기기에서 확인"),
    ]
    for name, why in manual:
        add("MANUAL", "manual", name, why)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--profile", choices=["full", "push", "postdeploy", "local"], default="push")
    ap.add_argument("--expected-version", default="")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args()

    global LOCAL_PORT
    static_gate()

    # 로컬 정적 서버 — 변경한 코드를 운영에 올리기 전에 실제 브라우저로 검증
    local_proc = None
    if args.profile in ("full", "push", "local"):
        s = socket.socket()
        s.bind(("127.0.0.1", 0))
        LOCAL_PORT = s.getsockname()[1]
        s.close()
        local_proc = subprocess.Popen(
            [sys.executable, "-m", "http.server", str(LOCAL_PORT), "--bind", "127.0.0.1"],
            cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(1.2)
        base = f"http://127.0.0.1:{LOCAL_PORT}"
        st, _, _ = http(base + "/index.html")
        add("PASS" if st == 200 else "FAIL", "local", "로컬 테스트 서버", f"HTTP {st} port={LOCAL_PORT}")
        check_target(base, "local")
        run_browser(LIVE, "local", full=True, route_local=True)

    try:
        check_health()
        check_server_api()
        check_security()
        check_data_counts()
        check_target(LIVE, "live", expected_version=(args.expected_version or None) if args.profile == "postdeploy" else None, strict_live=(args.profile == "postdeploy"))
        if args.profile == "full":
            run_browser(LIVE, "live", full=True)
        elif args.profile == "postdeploy":
            run_browser(LIVE, "live", full=False)
    finally:
        if local_proc:
            local_proc.terminate()
            try:
                local_proc.wait(timeout=5)
            except Exception:  # noqa: BLE001
                local_proc.kill()

    manual_items()

    fails = [r for r in RESULTS if r["status"] == "FAIL"]
    counts = {s: sum(1 for r in RESULTS if r["status"] == s) for s in ("PASS", "FAIL", "MANUAL", "SKIPPED", "INFO")}
    elapsed = time.time() - START
    if args.json:
        print(json.dumps({"results": RESULTS, "counts": counts, "elapsed": round(elapsed, 1)}, ensure_ascii=False, indent=2))
    print("\n" + "=" * 72)
    print(f"회귀 테스트 결과: PASS {counts['PASS']} · FAIL {counts['FAIL']} · MANUAL {counts['MANUAL']} · "
          f"SKIPPED {counts['SKIPPED']} · INFO {counts['INFO']} ({elapsed:.1f}s)")
    if fails:
        print("배포 금지 — 실패 항목:")
        for f in fails:
            print(f"  - [{f['area']}] {f['name']}: {f['detail']}")
    else:
        print("자동 검사 FAIL 없음. MANUAL 항목은 사람이 확인해야 한다(통과 아님).")
    print(f"증빙 스크린샷: {ART}")
    print("=" * 72)
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
