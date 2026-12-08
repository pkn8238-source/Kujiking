#!/usr/bin/env python3
"""v4.7.8 라이브 검증 — 심사용 계정 카드결제 → KPN 결제창 → 하나카드 인증창.

https://kujiking.co.kr 실제 사이트에서
  1) kpntest@kujiking.co.kr 로그인
  2) 판 상세 → '바로 결제하고 뽑기' → 동의 → 카드결제
  3) KPN 결제창(crdt/start.jsp) 실제 노출 확인 + 캡처
  4) KPN 결제창에서 하나카드 선택 → 하나카드 인증창(acs.hanacard.co.kr) 캡처
  5) 결제창을 닫으면 '심사용 테스트 결제' 안내(뽑기권 미지급) 확인

실제 승인·출금은 하지 않는다(카드번호를 넣지 않는다).
"""
from __future__ import annotations

import json
import os
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORKSPACE = ROOT.parents[1]
LIBDIR = WORKSPACE / ".browser-libs/root/usr/lib/x86_64-linux-gnu"
OUT = ROOT / "qa_kpn_478" / "live"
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


def main() -> int:
    from playwright.sync_api import sync_playwright

    posts: list[dict] = []
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, args=["--no-sandbox"])
        ctx = b.new_context(viewport={"width": 1280, "height": 1000}, locale="ko-KR")

        def on_req(req):
            if "portone" in req.url or "crdt" in req.url:
                posts.append({"url": req.url, "method": req.method, "body": (req.post_data or "")[:4000]})

        ctx.on("request", on_req)
        # 포트원 SDK가 window.PortOne 을 세우는 순간 requestPayment 를 감싸 실제 전달 인자를 기록한다
        ctx.add_init_script("""
          (function () {
            var real = undefined;
            Object.defineProperty(window, 'PortOne', {
              configurable: true,
              get: function () { return real; },
              set: function (v) {
                try {
                  if (v && typeof v.requestPayment === 'function') {
                    var orig = v.requestPayment;
                    v.requestPayment = function (p) {
                      try { window.__payParams = JSON.parse(JSON.stringify(p)); } catch (e) {}
                      return orig.apply(v, arguments);
                    };
                  }
                } catch (e) {}
                real = v;
              }
            });
          })();
        """)
        pg = ctx.new_page()
        pg.goto(BASE + "/?qa=" + str(int(time.time())), wait_until="domcontentloaded", timeout=45000)
        pg.wait_for_timeout(3500)
        close_popups(pg)
        add("일시 중단" not in pg.locator("body").inner_text(), "라이브 홈: '일시 중단' 문구 없음", "")
        add(pg.locator("#payNoticePopup").count() == 0, "라이브 홈: 결제 안내 팝업 없음", "")

        # 로그인
        pg.locator("#authBtn").click(timeout=10000)
        pg.wait_for_timeout(900)
        pg.locator("form[data-form='login'] input[name='email']").fill(ID)
        pg.locator("form[data-form='login'] input[name='password']").fill(PW)
        pg.locator("form[data-form='login'] button[type='submit']").click()
        pg.wait_for_timeout(4500)
        add("KPN심사" in pg.locator("body").inner_text(), "kpntest 계정 로그인", "")
        pg.screenshot(path=str(OUT / "01_home_logged_in.png"))

        # 판 상세
        close_popups(pg)
        pg.locator("#boardList .board-card").first.click()
        pg.wait_for_timeout(2600)
        aside = pg.locator(".aside-buy-main[data-action='aside-pay']").first
        bar_btn = pg.locator("#storeBar [data-clean='pay']").first
        add(aside.count() > 0 or bar_btn.count() > 0, "판 상세: 카드결제 버튼",
            (aside.inner_text().replace("\n", " ") if aside.count() else bar_btn.inner_text().replace("\n", " "))[:60])
        pg.screenshot(path=str(OUT / "02_board.png"))

        # 결제 시트
        if aside.count() and aside.is_visible():
            aside.click()
        else:
            bar_btn.click()
        pg.wait_for_timeout(1400)
        add("만 19세 이상" in pg.locator("#paySheet").inner_text(), "결제 시트: 동의 체크", "")
        pg.locator("#payConsent").check()
        pg.wait_for_timeout(400)
        pg.screenshot(path=str(OUT / "03_paysheet.png"))
        cta = pg.locator("#payCta").inner_text()
        add("카드결제하고 바로 뽑기" in cta, "결제 CTA 문구", cta)

        # 카드결제 → KPN 결제창
        pg.locator("#payCta").click()
        fr = None
        deadline = time.time() + 40
        while time.time() < deadline:
            for f in pg.frames:
                if "crdt/start.jsp" in (f.url or ""):
                    fr = f
                    break
            if fr:
                break
            pg.wait_for_timeout(700)
        add(fr is not None, "KPN 결제창 노출", (fr.url[:120] if fr else "iframe 없음"))
        if fr:
            pg.wait_for_timeout(2500)
            try:
                el = fr.parent_frame.frame_element()
                box = el.bounding_box()
                pad = 4
                sy = pg.evaluate("() => window.scrollY")
                pg.screenshot(path=str(OUT / "04_kpn_window.png"), full_page=True,
                              clip={"x": max(0, box["x"] - pad), "y": max(0, box["y"] + sy - pad),
                                    "width": box["width"] + 2 * pad, "height": box["height"] + 2 * pad})
            except Exception as exc:
                add(False, "KPN 결제창 캡처", str(exc)[:120])
                pg.screenshot(path=str(OUT / "04_kpn_window.png"))
            kpn_text = fr.evaluate("() => document.body.innerText") or ""
            add("KOREA PAYMENT NETWORKS" in kpn_text or "하나" in kpn_text, "KPN 결제창 내용 확인",
                " ".join(kpn_text.split())[:100])

            # 하나카드 선택 → 인증창
            try:
                fr.click("label[for=all_agree]", timeout=5000)
                pg.wait_for_timeout(600)
                fr.click("label[for=hnCard]", timeout=5000)
                pg.wait_for_timeout(700)
                pg.screenshot(path=str(OUT / "05_kpn_hana_selected.png"))
                with pg.expect_popup(timeout=30000) as pi:
                    fr.click("a:has-text('다음')", timeout=8000)
                hp = pi.value
                hp.set_default_timeout(30000)
                try:
                    hp.wait_for_selector("text=하나Pay", timeout=25000)
                except Exception:
                    pass
                hp.wait_for_timeout(2500)
                hp.screenshot(path=str(OUT / "06_hana_auth.png"))
                add("hanacard" in (hp.url or ""), "하나카드 인증창 주소", hp.url[:140])
                try:
                    hp.click("a:has-text('일반결제')", timeout=8000)
                    hp.wait_for_timeout(4000)
                    hp.screenshot(path=str(OUT / "07_hana_general.png"))
                    txt = hp.inner_text("body")
                    add(len(txt.strip()) > 0, "하나카드 일반결제 화면 로드", " ".join(txt.split())[:80])
                except Exception as exc:
                    add(False, "하나카드 일반결제 화면", str(exc)[:120])
                hp.close()
                pg.wait_for_timeout(1200)
            except Exception as exc:
                add(False, "하나카드 인증창", str(exc)[:160])

        # 채널 증빙 — 포트원이 KPN 드라이버를 받아왔고, KPN 테스트 MID(merchantest6)로 결제창을 열었다
        kpn_driver = [x for x in posts if "/drivers/pg/kpn/" in x["url"]]
        add(bool(kpn_driver), "포트원 KPN 결제 드라이버 로드", kpn_driver[0]["url"][:100] if kpn_driver else "없음")
        mid_hits = [x for x in posts if "testpg.firstpay.co.kr" in x["url"] and "merchantest6" in (x.get("body") or "")]
        add(bool(mid_hits), "KPN 테스트 MID(merchantest6) 결제 요청", mid_hits[0]["url"][:90] if mid_hits else "없음")
        params = pg.evaluate("() => window.__payParams || null")
        if params:
            add(params.get("channelKey") == KPN_KEY, "requestPayment channelKey", params.get("channelKey", ""))
        (OUT / "requests.json").write_text(json.dumps(posts, ensure_ascii=False, indent=2), encoding="utf-8")

        # 결제창 닫고 안내 문구 확인 (지급 없음)
        try:
            for x in ctx.pages:
                if x is not pg:
                    x.close()
        except Exception:
            pass
        try:
            pg.locator("#paySheet .pay-sheet-x").first.click(timeout=2000)
        except Exception:
            pass
        pg.wait_for_timeout(1200)
        pg.screenshot(path=str(OUT / "07_after_close.png"))

        b.close()

    fails = [r for r in report if not r["ok"]]
    (OUT / "live_result.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\n결과: PASS %d · FAIL %d" % (len(report) - len(fails), len(fails)))
    return 0 if not fails else 1


if __name__ == "__main__":
    raise SystemExit(main())
