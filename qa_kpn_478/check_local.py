#!/usr/bin/env python3
"""v4.7.8 로컬 검증 — 카드결제 복구 + KPN 심사용 계정 채널 분기.

로컬 빌드를 운영 도메인(https://kujiking.co.kr)으로 라우팅해 서빙한다.
(Supabase·결제 검증 서버·포트원 CDN 은 실제 운영 그대로 호출된다.)

확인 항목
  1) 홈: '결제 시스템 안내' 팝업 없음, 본문에 '일시 중단' 문구 없음, 뽑기권구매 → 사이트 판 결제
  2) 판 상세 하단 바: '카드결제하고 바로 뽑기' 복구
  3) 로그인 전 결제 시트: 동의 체크 + '로그인하고 카드결제'
  4) kpntest@kujiking.co.kr 로그인 후 결제 클릭 → PortOne.requestPayment 채널키가 KPN 테스트 채널
  5) 테스트 결제 안내 토스트 표시 + 뽑기권 지급 없음(서버 호출 안 함)
"""
from __future__ import annotations

import json
import mimetypes
import os
import time
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
WORKSPACE = ROOT.parents[1]
LIBDIR = WORKSPACE / ".browser-libs/root/usr/lib/x86_64-linux-gnu"
OUT = ROOT / "qa_kpn_478" / "shots"
BASE = "https://kujiking.co.kr"
KPN_KEY = "channel-key-ef697a0e-698c-4e3e-9933-e297ebd997a5"
ID = "kpntest@kujiking.co.kr"
PW = "Kujiking!2026KPN"

os.environ.setdefault("LD_LIBRARY_PATH", str(LIBDIR) + (":" + os.environ["LD_LIBRARY_PATH"] if os.environ.get("LD_LIBRARY_PATH") else ""))
OUT.mkdir(parents=True, exist_ok=True)
report: list[dict] = []


def add(ok: bool, name: str, detail: str = "") -> None:
    report.append({"ok": ok, "name": name, "detail": detail})
    print(("[PASS] " if ok else "[FAIL] ") + name + (": " + detail if detail else ""), flush=True)


def close_popups(pg) -> None:
    for sel in (".sns-shot-x", "#snsPopup .evt-popup-backdrop"):
        try:
            if pg.locator(sel).count() and pg.locator(sel).first.is_visible():
                pg.locator(sel).first.click(timeout=2000)
                pg.wait_for_timeout(300)
        except Exception:
            pass


def serve_local(route):
    u = urlparse(route.request.url)
    rel = u.path.lstrip("/") or "index.html"
    target = (ROOT / rel).resolve()
    try:
        target.relative_to(ROOT.resolve())
    except Exception:
        return route.fulfill(status=404, body=b"not found")
    if target.is_dir():
        target = target / "index.html"
    if not target.is_file():
        return route.fulfill(status=404, body=b"not found")
    ctype = mimetypes.guess_type(str(target))[0] or "application/octet-stream"
    return route.fulfill(status=200, body=target.read_bytes(), content_type=ctype)


STUB = """
() => {
  window.__payCalls = [];
  window.PortOne = {
    requestPayment: function (p) {
      window.__payCalls.push(JSON.parse(JSON.stringify(p)));
      return Promise.resolve({ paymentId: p.paymentId });
    }
  };
}
"""


def main() -> int:
    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        ctx = b.new_context(viewport={"width": 390, "height": 900})
        ctx.route(BASE + "/**", serve_local)
        verify_calls = []
        def watch_verify(route):
            verify_calls.append(route.request.url)
            return route.continue_()
        ctx.route("https://1-201-107-96.sslip.io/api/**", watch_verify)
        pg = ctx.new_page()

        pg.goto(BASE + "/?qa=" + str(int(time.time())), wait_until="domcontentloaded", timeout=45000)
        pg.wait_for_timeout(3500)
        close_popups(pg)

        body = pg.locator("body").inner_text()
        add("일시 중단" not in body, "홈: '일시 중단' 문구 없음", body.count("일시 중단") and "남아 있음" or "")
        add(pg.locator("#payNoticePopup").count() == 0, "홈: 결제 안내 팝업 DOM 없음", str(pg.locator("#payNoticePopup").count()))
        hero = pg.locator("#heroBuySite")
        add(hero.count() == 1 and "#/board" in (hero.get_attribute("href") or ""), "홈: 뽑기권구매 → 사이트 결제",
            hero.get_attribute("href") if hero.count() else "없음")
        pg.screenshot(path=str(OUT / "01_home.png"), full_page=False)

        # 판 상세로 이동
        close_popups(pg)
        pg.locator("#boardList .board-card").first.click()
        pg.wait_for_timeout(2500)
        bar = pg.locator("#storeBar")
        bar_text = bar.inner_text() if bar.count() else ""
        add("바로 결제하고 뽑기" in bar_text or "카드결제하고 바로 뽑기" in bar_text, "판 상세: 카드결제 버튼 복구", bar_text.replace("\n", " ")[:80])
        pg.screenshot(path=str(OUT / "02_board.png"), full_page=False)

        # 결제 시트 열기 (로그인 전)
        pg.locator("#storeBar [data-clean='pay']").first.click()
        pg.wait_for_timeout(1200)
        sheet = pg.locator("#paySheet")
        sheet_text = sheet.inner_text() if sheet.count() else ""
        add(pg.locator("#paySheet").is_visible(), "결제 시트 열림", "")
        add("만 19세 이상" in sheet_text, "결제 시트: 동의 체크 복구", "")
        pg.screenshot(path=str(OUT / "03_paysheet_guest.png"), full_page=False)
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(600)

        # kpntest 로그인
        pg.locator("#authBtn").click(timeout=8000)
        pg.wait_for_timeout(800)
        pg.locator("form[data-form='login'] input[name='email']").fill(ID)
        pg.locator("form[data-form='login'] input[name='password']").fill(PW)
        pg.locator("form[data-form='login'] button[type='submit']").click()
        pg.wait_for_timeout(4000)
        head = pg.locator("#authBtn").inner_text()
        add(ID.split("@")[0] not in head and "로그인 / 회원가입" not in head, "kpntest 로그인", head.replace("\n", " ")[:60])
        pg.screenshot(path=str(OUT / "04_logged_in.png"), full_page=False)

        # 다시 결제 시트 → 동의 → 결제 클릭 (포트원 스텁)
        pg.evaluate(STUB)
        pg.locator("#storeBar [data-clean='pay']").first.click()
        pg.wait_for_timeout(1200)
        sheet_text2 = pg.locator("#paySheet").inner_text()
        add("카드결제하고 바로 뽑기" in sheet_text2, "로그인 후 CTA 문구", "")
        chk = pg.locator("#payConsent")
        if chk.count():
            chk.check()
            pg.wait_for_timeout(400)
        pg.screenshot(path=str(OUT / "05_paysheet_login.png"), full_page=False)
        pg.locator("#payCta").click()
        pg.wait_for_timeout(2500)
        calls = pg.evaluate("window.__payCalls || []")
        got = calls[0]["channelKey"] if calls else ""
        add(bool(calls) and got == KPN_KEY, "KPN 채널키로 requestPayment 호출", got)
        toasts = pg.locator(".toast, #toast").all_inner_texts() if pg.locator(".toast, #toast").count() else []
        page_text = pg.locator("body").inner_text()
        add("심사용 테스트 결제" in page_text or any("심사용 테스트 결제" in t for t in toasts), "테스트 결제 안내 문구", " ".join(toasts)[:80])
        add(not [u for u in verify_calls if "issue-coupons" in u], "뽑기권 지급 서버 호출 없음", str(verify_calls))
        pg.screenshot(path=str(OUT / "06_test_toast.png"), full_page=False)

        # 숫자 선택 → 뽑기 창 → 카드로 1장 결제 (같은 KPN 채널인지)
        pg.evaluate("window.__payCalls = []")
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(700)
        try:
            if pg.locator("#paySheet").is_visible():
                pg.locator("#paySheet .pay-sheet-x").first.click(timeout=2000)
                pg.wait_for_timeout(500)
        except Exception:
            pass
        pg.locator("#ticketGrid button.ticket:not([disabled])").first.click()
        pg.wait_for_timeout(1500)
        add(pg.locator("[data-action='draw-card']").count() > 0, "뽑기 창: 카드 1장 결제 버튼", "")
        pg.screenshot(path=str(OUT / "07_draw_modal.png"), full_page=False)
        if pg.locator("[data-action='draw-card']").count():
            pg.locator("[data-action='draw-card']").first.click()
            pg.wait_for_timeout(2500)
            calls2 = pg.evaluate("window.__payCalls || []")
            got2 = calls2[0]["channelKey"] if calls2 else ""
            add(got2 == KPN_KEY, "뽑기 창 카드결제도 KPN 채널", got2)

        # 연속뽑기(5회) → 카드 결제 (같은 KPN 채널인지)
        pg.evaluate("window.__payCalls = []")
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(800)
        if pg.locator("[data-action='open-batch'], .batch-launch, [data-action='open-multi']").count():
            try:
                pg.locator("[data-action='open-batch'], .batch-launch, [data-action='open-multi']").first.click()
                pg.wait_for_timeout(1200)
            except Exception:
                pass
        b.close()

    fails = [r for r in report if not r["ok"]]
    (OUT / "local_result.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\n결과: PASS %d · FAIL %d" % (len(report) - len(fails), len(fails)))
    return 0 if not fails else 1


if __name__ == "__main__":
    raise SystemExit(main())
