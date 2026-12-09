#!/usr/bin/env python3
"""v4.8.3 로컬 검증 — 고객용 카드결제 UI 숨김 → 네이버 스마트스토어 전환.

로컬 빌드를 운영 도메인(https://kujiking.co.kr)으로 라우팅해 서빙한다.
(Supabase·결제 검증 서버는 실제 운영 그대로 호출된다. 실제 결제 승인은 하지 않는다.)

확인 항목
  A. 손님 화면(비로그인) 390px
     1) 홈 '뽑기권구매' → 지금 열린 판의 네이버 스마트스토어 상품 URL(새 창)
     2) 홈·판 상세에 '카드결제' 문구/버튼 없음
     3) 판 상세 하단 바 = '네이버 스마트스토어에서 구매 · 1장 9,900원' (상품 URL)
     4) 판 상세 상단 구매 카드 = 스마트스토어 링크 + 교환 코드 입력
     5) 1장 뽑기 창·연뽑 창 = 스마트스토어 구매 블록 (카드결제 버튼 없음)
     6) 열린 판 4종의 스토어 링크가 각 판 상품 URL인지 확인
  B. PG 심사용 계정(kpntest) — 카드결제 UI 그대로 + KPN 테스트 채널 유지
  C. 스위치 복원 확인 — CARD_PAY_UI_ENABLED=true 로 바꾼 app.js 를 서빙하면 카드결제 UI 복귀
  D. pay-test.html 심사용 페이지 정상
  E. 피카츄 10구 토벌전 테스트 판(fc6745a3) 손님 화면 정상(준비중) + 콘솔 오류 없음
"""
from __future__ import annotations

import json
import mimetypes
import os
import re
import time
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
WORKSPACE = ROOT.parents[1]
LIBDIR = WORKSPACE / ".browser-libs/root/usr/lib/x86_64-linux-gnu"
OUT = ROOT / "qa_v483" / "shots"
BASE = "https://kujiking.co.kr"
KPN_KEY = "channel-key-ef697a0e-698c-4e3e-9933-e297ebd997a5"
KPN_ID = "kpntest@kujiking.co.kr"
KPN_PW = "Kujiking!2026KPN"

XMAS = "6dbbb1e9-ac6c-4608-b15d-4c5fe7ed65a8"   # 크리스마스 특집 3탄 (open) → 13936721156
BIRTH = "e80229ea-afe8-4e7d-b1e2-f3f99ded4d61"  # 한정선·생일요정·돈펜 (open) → 13934114016
MOKMA = "8b3e16ca-ef65-4327-945b-073b64575459"  # 목마·유령·갸루 (open) → 13934113498
ORIPA = "768c2854-392c-4b18-82b8-d6c52df181bb"  # PSA10 오리파 1탄 (open) → 13927728899
RAID_TEST = "fc6745a3-8a41-4d23-8649-4d55df35633e"  # 피카츄 10구 토벌전 (preparing)

os.environ.setdefault("LD_LIBRARY_PATH",
                      str(LIBDIR) + (":" + os.environ["LD_LIBRARY_PATH"] if os.environ.get("LD_LIBRARY_PATH") else ""))
OUT.mkdir(parents=True, exist_ok=True)
report: list[dict] = []


def add(ok: bool, name: str, detail: str = "") -> None:
    report.append({"ok": bool(ok), "name": name, "detail": detail})
    print(("[PASS] " if ok else "[FAIL] ") + name + (": " + detail if detail else ""), flush=True)


def close_popups(pg) -> None:
    for sel in (".sns-shot-x", "#snsPopup .evt-popup-backdrop", "#gdprClose"):
        try:
            if pg.locator(sel).count() and pg.locator(sel).first.is_visible():
                pg.locator(sel).first.click(timeout=2000)
                pg.wait_for_timeout(250)
        except Exception:
            pass


def dismiss_live(pg) -> None:
    """실시간 안내 토스트(#kjLiveHint)가 버튼 클릭을 가로막지 않게 치운다."""
    try:
        pg.evaluate("() => { var h = document.getElementById('kjLiveHint'); if (h) h.style.display = 'none'; }")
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


def make_flag_true_copy() -> Path:
    """CARD_PAY_UI_ENABLED 만 true 로 바꾼 app.js 사본 — 한 줄 복원 검증용."""
    src = (ROOT / "assets/app.js").read_text(encoding="utf-8")
    dst, n = re.subn(r"var CARD_PAY_UI_ENABLED = false;", "var CARD_PAY_UI_ENABLED = true;", src)
    assert n == 1, "스위치 선언을 찾지 못했습니다"
    p = ROOT / "qa_v483" / "app_flag_true.js"
    p.write_text(dst, encoding="utf-8")
    return p


def main() -> int:
    from playwright.sync_api import sync_playwright

    flag_true = make_flag_true_copy()
    console_errors: list[str] = []

    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)

        # ── A. 손님 390px ─────────────────────────────────────────────
        ctx = b.new_context(viewport={"width": 390, "height": 844})
        ctx.route(BASE + "/**", serve_local)
        verify_calls: list[str] = []
        ctx.route("https://1-201-107-96.sslip.io/api/**",
                  lambda r: (verify_calls.append(r.request.url), r.continue_())[1])
        pg = ctx.new_page()
        pg.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: console_errors.append(str(e)))

        pg.goto(BASE + "/?qa=" + str(int(time.time())), wait_until="domcontentloaded", timeout=45000)
        pg.wait_for_timeout(3500)
        close_popups(pg)

        hero = pg.locator("#heroBuySite")
        href = hero.get_attribute("href") if hero.count() else ""
        add(href == "https://smartstore.naver.com/kujiking/products/13936721156",
            "홈 뽑기권구매 → 크리스마스 3탄 스토어 상품", href)
        add(hero.count() == 1 and hero.get_attribute("target") == "_blank", "홈 뽑기권구매 새 창 열기",
            hero.get_attribute("target") if hero.count() else "없음")
        home_text = pg.locator("body").inner_text()
        add("카드결제" not in home_text, "홈 화면 '카드결제' 문구 없음",
            "남은 위치: " + str([m.start() for m in re.finditer("카드결제", home_text)][:3]))
        pg.screenshot(path=str(OUT / "01_home_guest_390.png"), full_page=False)

        # 판 상세 — 크리스마스 3탄
        pg.goto(BASE + "/#/board/" + XMAS, wait_until="domcontentloaded", timeout=45000)
        pg.wait_for_timeout(3000)
        close_popups(pg)
        bar = pg.locator("#storeBar")
        bar_text = bar.inner_text() if bar.count() else ""
        bar_href = pg.locator("#storeBar a.clean-bar-main").get_attribute("href") if pg.locator("#storeBar a.clean-bar-main").count() else ""
        add("네이버 스마트스토어에서 구매" in bar_text, "판 상세 하단 바 = 네이버 스마트스토어에서 구매",
            bar_text.replace("\n", " ")[:80])
        add(bar_href == "https://smartstore.naver.com/kujiking/products/13936721156",
            "하단 바 링크 = 이 판 스토어 상품", bar_href)
        add(pg.locator("#storeBar [data-clean='pay']").count() == 0, "하단 바 카드결제 버튼 없음",
            str(pg.locator("#storeBar [data-clean='pay']").count()))
        add(pg.locator("#storeBar [data-clean='code']").count() == 1, "하단 바 교환 코드 입력 유지", "")
        pay = pg.locator("#payCard")
        pay_text = pay.inner_text() if pay.count() else ""
        add(pay.count() == 1 and pay.is_visible(), "판 상세 상단 구매 카드 표시", "")
        add("스마트스토어" in pay_text and "결제" in pay_text, "구매 카드 = 스마트스토어 안내",
            pay_text.replace("\n", " | ")[:90])
        add(pg.locator("#payCta").count() == 0 and pg.locator("#payConsent").count() == 0,
            "구매 카드에 카드결제 CTA·동의 체크 없음", "")
        add(pay.locator("a.pay-cta[href='https://smartstore.naver.com/kujiking/products/13936721156']").count() == 1,
            "구매 카드 CTA = 이 판 스토어 상품", "")
        add("카드결제" not in pay_text, "구매 카드에 '카드결제' 문구 없음", "")
        pg.screenshot(path=str(OUT / "02_board_xmas_guest_390.png"), full_page=False)

        # 1장 뽑기 창
        pg.locator("#ticketGrid button.ticket:not([disabled])").first.click()
        pg.wait_for_timeout(1600)
        modal_text = pg.locator("#modalRoot").inner_text() if pg.locator("#modalRoot").count() else ""
        add("스마트스토어에서 1장 구매" in modal_text, "1장 뽑기 창 = 스마트스토어 1장 구매",
            modal_text.replace("\n", " | ")[:90])
        add(pg.locator("[data-action='draw-card']").count() == 0, "1장 뽑기 창 카드결제 버튼 없음", "")
        add(pg.locator("[data-action='draw-coupon'], form[data-form='draw-code']").count() >= 1,
            "1장 뽑기 창 교환 코드 입력 유지", "")
        pg.screenshot(path=str(OUT / "03_single_modal_guest_390.png"), full_page=False)
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(700)

        # 연뽑 창 (5회)
        multi_btn = pg.locator("#multiDraw button[data-action='multi-draw']").first
        if multi_btn.count():
            multi_btn.click()
            pg.wait_for_timeout(1500)
            mtext = pg.locator("#modalRoot").inner_text()
            add("스마트스토어에서 구매" in mtext, "연뽑 창 = 스마트스토어 구매",
                mtext.replace("\n", " | ")[:90])
            add(pg.locator("[data-action='multi-card']").count() == 0, "연뽑 창 카드결제 버튼 없음", "")
            pg.screenshot(path=str(OUT / "04_multi_modal_guest_390.png"), full_page=False)
            pg.keyboard.press("Escape")
            pg.wait_for_timeout(600)
        else:
            add(False, "연뽑 창 열기", "#multiDraw 버튼 없음")

        # 열린 판별 스토어 링크
        expect = {
            XMAS: "https://smartstore.naver.com/kujiking/products/13936721156",
            BIRTH: "https://smartstore.naver.com/kujiking/products/13934114016",
            MOKMA: "https://smartstore.naver.com/kujiking/products/13934113498",
            ORIPA: "https://smartstore.naver.com/kujiking/products/13927728899",
        }
        for bid, url in expect.items():
            pg.goto(BASE + "/#/board/" + bid, wait_until="domcontentloaded", timeout=45000)
            pg.wait_for_timeout(2600)
            got = ""
            if pg.locator("#storeBar a.clean-bar-main").count():
                got = pg.locator("#storeBar a.clean-bar-main").get_attribute("href") or ""
            add(got == url, "판별 스토어 링크 " + bid[:8], got)

        # E. 토벌전 테스트 판(준비중)
        pg.goto(BASE + "/#/board/" + RAID_TEST, wait_until="domcontentloaded", timeout=45000)
        pg.wait_for_timeout(2600)
        rbody = pg.locator("body").inner_text()
        add("준비" in rbody, "토벌전 테스트 판 손님 화면 = 준비중", rbody.replace("\n", " ")[:80])
        add(pg.locator("#storeBar").is_visible() is False or pg.locator("#storeBar").get_attribute("hidden") is not None,
            "토벌전 테스트 판 손님 구매 바 숨김", "")
        pg.screenshot(path=str(OUT / "05_raid_test_board_guest_390.png"), full_page=False)

        # D. pay-test.html (심사용 별도 페이지)
        pg.goto(BASE + "/pay-test.html", wait_until="domcontentloaded", timeout=45000)
        pg.wait_for_timeout(2000)
        ptext = pg.locator("body").inner_text()
        add("결제" in ptext and ("심사" in ptext or "테스트" in ptext), "pay-test.html 심사용 페이지 정상",
            ptext.replace("\n", " ")[:90])
        pg.screenshot(path=str(OUT / "06_pay_test_page_390.png"), full_page=False)
        ctx.close()

        # ── B. kpntest 로그인 — 카드결제 UI 유지 ─────────────────────
        ctx2 = b.new_context(viewport={"width": 390, "height": 844})
        ctx2.route(BASE + "/**", serve_local)
        calls: list[str] = []
        ctx2.route("https://1-201-107-96.sslip.io/api/**",
                   lambda r: (calls.append(r.request.url), r.continue_())[1])
        pg2 = ctx2.new_page()
        pg2.goto(BASE + "/#/board/" + XMAS, wait_until="domcontentloaded", timeout=45000)
        pg2.wait_for_timeout(2600)
        close_popups(pg2)
        pg2.locator("#authBtn").click(timeout=8000)
        pg2.wait_for_timeout(700)
        pg2.locator("form[data-form='login'] input[name='email']").fill(KPN_ID)
        pg2.locator("form[data-form='login'] input[name='password']").fill(KPN_PW)
        pg2.locator("form[data-form='login'] button[type='submit']").click()
        pg2.wait_for_timeout(4500)
        close_popups(pg2)
        logged = pg2.locator("#authBtn").inner_text()
        add("로그인 / 회원가입" not in logged, "kpntest 로그인", logged.replace("\n", " ")[:60])
        pg2.goto(BASE + "/#/board/" + XMAS, wait_until="domcontentloaded", timeout=45000)
        pg2.wait_for_timeout(3000)
        close_popups(pg2)
        dismiss_live(pg2)
        bar2 = pg2.locator("#storeBar").inner_text() if pg2.locator("#storeBar").count() else ""
        add(pg2.locator("#storeBar [data-clean='pay']").count() == 1,
            "kpntest: 하단 바 카드결제 버튼 그대로", bar2.replace("\n", " ")[:70])
        pg2.locator("#storeBar [data-clean='pay']").first.click()
        pg2.wait_for_timeout(1200)
        sheet_text = pg2.locator("#paySheet").inner_text() if pg2.locator("#paySheet").count() else ""
        add("만 19세 이상" in sheet_text and pragma_cta(sheet_text), "kpntest: 결제 시트·동의 체크 그대로",
            sheet_text.replace("\n", " | ")[:90])
        pg2.screenshot(path=str(OUT / "07_kpntest_paysheet_390.png"), full_page=False)

        # 포트원 스텁 후 결제 클릭 → KPN 채널키 + 지급 호출 없음
        pg2.evaluate("""() => { window.__payCalls = []; window.PortOne = { requestPayment: function (p) {
            window.__payCalls.push(JSON.parse(JSON.stringify(p))); return Promise.resolve({ paymentId: p.paymentId }); } }; }""")
        chk = pg2.locator("#payConsent")
        if chk.count():
            chk.check()
            pg2.wait_for_timeout(300)
        pg2.locator("#payCta").click()
        pg2.wait_for_timeout(2500)
        pay_calls = pg2.evaluate("window.__payCalls || []")
        got_key = pay_calls[0]["channelKey"] if pay_calls else ""
        add(got_key == KPN_KEY, "kpntest: KPN 테스트 채널로 결제창 호출", got_key)
        toasts = pg2.locator(".toast").all_inner_texts() if pg2.locator(".toast").count() else []
        add(any("심사용 테스트 결제" in t for t in toasts) or "심사용 테스트 결제" in pg2.locator("body").inner_text(),
            "kpntest: 테스트 결제 안내 표시", " ".join(toasts)[:70])
        add(not [u for u in calls if "issue-coupons" in u], "kpntest: 뽑기권 지급 호출 없음", str(calls)[:120])
        pg2.screenshot(path=str(OUT / "08_kpntest_test_toast_390.png"), full_page=False)
        ctx2.close()

        # ── C. 스위치 복원(CARD_PAY_UI_ENABLED=true) ─────────────────
        ctx3 = b.new_context(viewport={"width": 390, "height": 844})

        def serve_flag_true(route):
            if "/assets/app.js" in route.request.url:
                return route.fulfill(status=200, body=flag_true.read_bytes(), content_type="text/javascript")
            return serve_local(route)

        ctx3.route(BASE + "/**", serve_flag_true)
        pg3 = ctx3.new_page()
        pg3.goto(BASE + "/#/board/" + XMAS, wait_until="domcontentloaded", timeout=45000)
        pg3.wait_for_timeout(3000)
        close_popups(pg3)
        dismiss_live(pg3)
        bar3 = pg3.locator("#storeBar").inner_text() if pg3.locator("#storeBar").count() else ""
        add(pg3.locator("#storeBar [data-clean='pay']").count() == 1 and "결제하고 뽑기" in bar3,
            "스위치 true → 카드결제 UI 복원(하단 바)", bar3.replace("\n", " ")[:70])
        pg3.locator("#storeBar [data-clean='pay']").first.click()
        pg3.wait_for_timeout(1200)
        add(pg3.locator("#payConsent").count() == 1, "스위치 true → 결제 시트·동의 체크 복원", "")
        pg3.screenshot(path=str(OUT / "09_flag_true_board_390.png"), full_page=False)
        ctx3.close()

        b.close()

    errs = [e for e in console_errors if "favicon" not in e and "PortOne" not in e]
    add(not errs, "브라우저 콘솔 오류 없음", " / ".join(errs)[:200])
    fails = [r for r in report if not r["ok"]]
    (OUT / "local_result.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\n결과: PASS %d · FAIL %d" % (len(report) - len(fails), len(fails)))
    return 0 if not fails else 1


def pragma_cta(text: str) -> bool:
    return ("카드결제" in text) or ("로그인하고 카드결제" in text)


if __name__ == "__main__":
    raise SystemExit(main())
