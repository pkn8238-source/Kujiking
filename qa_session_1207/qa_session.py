#!/usr/bin/env python3
"""v4.6.85 — iOS Safari '자동 로그아웃' 회귀 검증 (읽기 전용)

검증 항목
  1) Supabase 서버가 잠깐 닿지 않을 때 데모 모드로 강등되지 않는가 (mode=supabase 유지)
  2) 저장된 세션(sb-<ref>-auth-token)이 네트워크 장애 중에도 지워지지 않는가
  3) 로그인 화면(비로그인)으로 깜빡이지 않는가 (body.is-guest)
  4) 백그라운드 복귀(visibilitychange·pageshow bfcache)에서도 로그인 상태가 유지되는가
  5) Supabase 설정 자체가 없을 때만 데모 모드로 가는가
  6) 정상 연결에서는 판 카드·로그인 모달이 그대로인가

사용: python3 qa_session_1207/qa_session.py [--base https://kujiking.co.kr] [--local]
"""
from __future__ import annotations

import argparse
import json
import re
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORKSPACE = ROOT.parents[1]
ART = ROOT / "qa_session_1207"
SB_HOST = re.compile(r"https://ptqonefsjhusyuofgius\.supabase\.co/.*")
CDN = re.compile(r"https://cdn\.jsdelivr\.net/.*")
STORAGE_KEY = "sb-ptqonefsjhusyuofgius-auth-token"

RESULTS: list[dict] = []


def add(ok: bool, name: str, detail: str = "") -> None:
    RESULTS.append({"ok": ok, "name": name, "detail": detail})
    print(f"[{'PASS' if ok else 'FAIL'}] {name}: {detail}", flush=True)


def browser_env():
    libdir = WORKSPACE / ".browser-libs/root/usr/lib/x86_64-linux-gnu"
    if libdir.exists():
        import os
        os.environ["LD_LIBRARY_PATH"] = str(libdir) + (":" + os.environ.get("LD_LIBRARY_PATH", "") if os.environ.get("LD_LIBRARY_PATH") else "")


def synthetic_session() -> str:
    now = int(time.time())
    return json.dumps({
        "access_token": "qa-synthetic-access-token",
        "token_type": "bearer",
        "expires_in": 3600,
        "expires_at": now + 86400,
        "refresh_token": "qa-synthetic-refresh-token",
        "user": {
            "id": "00000000-0000-4000-8000-000000000001",
            "aud": "authenticated", "role": "authenticated",
            "email": "qa-synthetic@example.com",
            "app_metadata": {"provider": "email", "providers": ["email"]},
            "user_metadata": {"nickname": "QA세션"},
            "created_at": "2026-01-01T00:00:00Z",
        },
    }, ensure_ascii=False)


def close_popup(pg) -> None:
    try:
        if pg.locator(".sns-shot-x").count() and pg.locator(".sns-shot-x").first.is_visible():
            pg.locator(".sns-shot-x").first.click(timeout=3000)
            pg.wait_for_timeout(250)
    except Exception:  # noqa: BLE001
        pass


def snapshot(pg) -> dict:
    return pg.evaluate("""() => {
      const bar = document.getElementById('modeBar');
      const body = document.body;
      const btn = document.getElementById('authBtn');
      const chip = document.getElementById('userChip');
      const list = document.getElementById('boardList');
      let hasToken = false;
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.indexOf('sb-') === 0 && k.indexOf('-auth-token') !== -1) hasToken = true;
        }
      } catch (e) {}
      return {
        mode: (window.KUJIKING && window.KUJIKING.mode) || '',
        barHidden: !bar || bar.hidden,
        barText: bar ? (bar.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 120) : '',
        isGuest: body.classList.contains('is-guest'),
        isLive: body.classList.contains('is-live'),
        authHidden: !btn || btn.hidden,
        chipHidden: !chip || chip.hidden,
        cards: list ? list.querySelectorAll('.board-card').length : -1,
        hasToken: hasToken,
        bodyText: (body.innerText || '').replace(/\\s+/g, ' ').slice(0, 400),
      };
    }""")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="")
    ap.add_argument("--local", action="store_true")
    args = ap.parse_args()
    browser_env()
    from playwright.sync_api import sync_playwright

    proc = None
    base = args.base
    if args.local or not base:
        s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
        proc = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
                                cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(1.2)
        base = f"http://127.0.0.1:{port}"
    ART.mkdir(parents=True, exist_ok=True)
    print(f"대상: {base}", flush=True)

    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)

        # ── 1. Supabase 가 잠깐 안 닿을 때 (데모 강등 금지) ─────────────────
        ctx = b.new_context(viewport={"width": 390, "height": 844})
        ctx.route(SB_HOST, lambda r: r.abort())
        pg = ctx.new_page()
        errs: list[str] = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(base + "/?qa=net", wait_until="domcontentloaded", timeout=45000)
        pg.wait_for_timeout(12000)
        st = snapshot(pg)
        add(st["mode"] == "supabase", "네트워크 장애 · 서버 모드 유지", f"mode={st['mode']}")
        add("데모 모드" not in st["barText"], "네트워크 장애 · 데모 배너 없음", st["barText"][:80])
        add("연결 지연" in st["barText"] or "불러오지 못했" in st["bodyText"],
            "네트워크 장애 · 다시 시도 안내", st["barText"][:80] or st["bodyText"][:100])
        add(st["cards"] == 0, "네트워크 장애 · 가짜 데모 판 없음", f"cards={st['cards']}")
        add(st["isGuest"], "네트워크 장애 · 비로그인 사용자(세션 없음)는 그대로 비로그인", f"isGuest={st['isGuest']}")
        add(not errs, "네트워크 장애 · JS 예외 없음", "; ".join(errs)[:200])
        pg.screenshot(path=str(ART / "net_blocked_390.png"))
        ctx.close()

        # ── 2. CDN 까지 막힘(오프라인 부팅) + 저장된 세션 ───────────────────
        ctx = b.new_context(viewport={"width": 390, "height": 844})
        ctx.route(SB_HOST, lambda r: r.abort())
        ctx.route(CDN, lambda r: r.abort())
        ctx.add_init_script(f"try{{localStorage.setItem('{STORAGE_KEY}', {json.dumps(synthetic_session())});}}catch(e){{}}")
        pg = ctx.new_page()
        errs2: list[str] = []
        pg.on("pageerror", lambda e: errs2.append(str(e)))
        pg.goto(base + "/?qa=offline", wait_until="domcontentloaded", timeout=45000)
        pg.wait_for_timeout(6000)
        st = snapshot(pg)
        add(st["mode"] == "supabase", "오프라인 부팅 · 서버 모드 유지", f"mode={st['mode']}")
        add("데모 모드" not in st["barText"], "오프라인 부팅 · 데모 배너 없음", st["barText"][:80])
        add(st["hasToken"], "오프라인 부팅 · 세션 토큰 보존", f"hasToken={st['hasToken']}")
        add(not st["isGuest"], "오프라인 부팅 · 비로그인 화면 아님", f"isGuest={st['isGuest']}")
        add(st["authHidden"], "오프라인 부팅 · 로그인 버튼 노출 안 함", f"authHidden={st['authHidden']}")
        add(not errs2, "오프라인 부팅 · JS 예외 없음", "; ".join(errs2)[:200])
        pg.screenshot(path=str(ART / "offline_boot_390.png"))

        # ── 3. 백그라운드 복귀 (visibilitychange + pageshow bfcache) ─────────
        before = snapshot(pg)
        pg.evaluate("""() => {
          Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
          Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
          document.dispatchEvent(new Event('visibilitychange'));
          window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
        }""")
        pg.wait_for_timeout(2500)
        after = snapshot(pg)
        add(after["mode"] == "supabase", "복귀 · 서버 모드 유지", f"mode={after['mode']}")
        add(not after["isGuest"], "복귀 · 로그인 상태 유지(비로그인 깜빡임 없음)", f"before={before['isGuest']} after={after['isGuest']}")
        add(after["hasToken"], "복귀 · 세션 토큰 보존", f"hasToken={after['hasToken']}")
        add(not errs2, "복귀 · JS 예외 없음", "; ".join(errs2)[:200])
        pg.screenshot(path=str(ART / "wake_390.png"))
        ctx.close()

        # ── 4. Supabase 설정 자체가 없으면 데모 모드 (기존 동작 유지) ────────
        ctx = b.new_context(viewport={"width": 390, "height": 844})

        def no_config(route):
            try:
                txt = (ROOT / "assets/config.js").read_text(encoding="utf-8")
            except Exception:
                txt = ""
            txt = re.sub(r"SUPABASE_URL\s*:\s*'[^']*'", "SUPABASE_URL: ''", txt)
            txt = re.sub(r"SUPABASE_ANON_KEY\s*:\s*'[^']*'", "SUPABASE_ANON_KEY: ''", txt)
            route.fulfill(status=200, body=txt.encode("utf-8"), content_type="application/javascript")

        ctx.route(re.compile(r".*/assets/config\.js.*"), no_config)
        pg = ctx.new_page()
        pg.goto(base + "/?qa=noconfig", wait_until="domcontentloaded", timeout=45000)
        pg.wait_for_timeout(3000)
        st4 = snapshot(pg)
        add(st4["mode"] == "local", "설정 없음 · 데모 모드(유일한 강등 조건)", f"mode={st4['mode']}")
        add("데모 모드" in st4["barText"], "설정 없음 · 데모 배너 표시", st4["barText"][:80])
        ctx.close()

        # ── 5. 정상 연결 회귀 ────────────────────────────────────────────────
        ctx = b.new_context(viewport={"width": 390, "height": 844})
        pg = ctx.new_page()
        errs5: list[str] = []
        pg.on("pageerror", lambda e: errs5.append(str(e)))
        pg.goto(base + "/?qa=normal", wait_until="domcontentloaded", timeout=45000)
        pg.wait_for_timeout(4500)
        st5 = snapshot(pg)
        add(st5["mode"] == "supabase", "정상 · 서버 모드", f"mode={st5['mode']}")
        add(st5["cards"] > 0, "정상 · 판 카드 표시", f"cards={st5['cards']}")
        add(st5["barHidden"], "정상 · 연결 지연 배너 숨김", f"barHidden={st5['barHidden']}")
        add(st5["isGuest"] and not st5["authHidden"], "정상 · 비로그인 사용자는 로그인 버튼", f"isGuest={st5['isGuest']}, authHidden={st5['authHidden']}")
        try:
            close_popup(pg)
            pg.locator("#authBtn").click(timeout=8000)
            pg.wait_for_timeout(600)
            has_email = pg.locator("input[type=email]:visible").count() > 0
            has_pw = pg.locator("input[type=password]:visible").count() > 0
            add(has_email and has_pw, "정상 · 로그인 모달", f"email={has_email}, pw={has_pw}")
            pg.keyboard.press("Escape")
        except Exception as exc:  # noqa: BLE001
            add(False, "정상 · 로그인 모달", f"{type(exc).__name__}: {exc}"[:200])
        add(not errs5, "정상 · JS 예외 없음", "; ".join(errs5)[:200])
        pg.screenshot(path=str(ART / "normal_390.png"))
        ctx.close()

        # ── 6. 1440px ──────────────────────────────────────────────────────
        ctx = b.new_context(viewport={"width": 1440, "height": 900})
        ctx.route(SB_HOST, lambda r: r.abort())
        pg = ctx.new_page()
        pg.goto(base + "/?qa=pc", wait_until="domcontentloaded", timeout=45000)
        pg.wait_for_timeout(5500)
        st6 = snapshot(pg)
        add(st6["mode"] == "supabase" and "데모 모드" not in st6["barText"],
            "1440 · 네트워크 장애에도 데모 강등 없음", f"mode={st6['mode']}")
        add(not st6["isGuest"], "1440 · 비로그인 화면 아님", f"isGuest={st6['isGuest']}")
        pg.screenshot(path=str(ART / "net_blocked_1440.png"))
        ctx.close()

        b.close()

    if proc:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:  # noqa: BLE001
            proc.kill()

    fails = [r for r in RESULTS if not r["ok"]]
    print("\n" + "=" * 60)
    print(f"결과: PASS {len(RESULTS) - len(fails)} · FAIL {len(fails)}")
    if fails:
        for f in fails:
            print(f"  - {f['name']}: {f['detail']}")
    print(f"증빙: {ART}")
    print("=" * 60)
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
