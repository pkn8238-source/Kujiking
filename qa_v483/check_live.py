#!/usr/bin/env python3
"""v4.8.3 라이브 검증 — 실제 kujiking.co.kr 390px에서 카드결제 버튼이 사라졌는지."""
from __future__ import annotations

import json
import os
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORKSPACE = ROOT.parents[1]
LIBDIR = WORKSPACE / ".browser-libs/root/usr/lib/x86_64-linux-gnu"
OUT = ROOT / "qa_v483" / "shots" / "live"
BASE = "https://kujiking.co.kr"
XMAS = "6dbbb1e9-ac6c-4608-b15d-4c5fe7ed65a8"

os.environ.setdefault("LD_LIBRARY_PATH",
                      str(LIBDIR) + (":" + os.environ["LD_LIBRARY_PATH"] if os.environ.get("LD_LIBRARY_PATH") else ""))
OUT.mkdir(parents=True, exist_ok=True)
report: list[dict] = []


def add(ok: bool, name: str, detail: str = "") -> None:
    report.append({"ok": bool(ok), "name": name, "detail": detail})
    print(("[PASS] " if ok else "[FAIL] ") + name + (": " + detail if detail else ""), flush=True)


def dismiss_live(pg) -> None:
    try:
        pg.evaluate("() => { var h = document.getElementById('kjLiveHint'); if (h) h.style.display='none'; }")
    except Exception:
        pass


def close_popups(pg) -> None:
    for sel in (".sns-shot-x", "#snsPopup .evt-popup-backdrop"):
        try:
            if pg.locator(sel).count() and pg.locator(sel).first.is_visible():
                pg.locator(sel).first.click(timeout=2000)
                pg.wait_for_timeout(250)
        except Exception:
            pass


def main() -> int:
    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        ctx = b.new_context(viewport={"width": 390, "height": 844})
        pg = ctx.new_page()
        errs: list[str] = []
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errs.append(str(e)))

        pg.goto(BASE + "/?live=" + str(int(time.time())), wait_until="domcontentloaded", timeout=45000)
        pg.wait_for_timeout(4000)
        close_popups(pg)
        ver = pg.locator("#protoTag").inner_text() if pg.locator("#protoTag").count() else ""
        add(ver.strip() == "v4.8.3", "라이브 푸터 버전", ver.strip())
        body = pg.locator("body").inner_text()
        add("카드결제" not in body, "라이브 홈 '카드결제' 문구 없음", "")
        href = pg.locator("#heroBuySite").get_attribute("href")
        add(href == "https://smartstore.naver.com/kujiking/products/13936721156", "라이브 홈 뽑기권구매 → 스토어 상품", href or "")
        pg.screenshot(path=str(OUT / "01_home_390.png"))

        pg.goto(BASE + "/#/board/" + XMAS, wait_until="domcontentloaded", timeout=45000)
        pg.wait_for_timeout(3500)
        dismiss_live(pg)
        bar = pg.locator("#storeBar").inner_text()
        add("네이버 스마트스토어에서 구매" in bar and "카드결제" not in bar, "라이브 판 상세 하단 바", bar.replace("\n", " ")[:70])
        add(pg.locator("#storeBar [data-clean='pay']").count() == 0, "라이브 하단 바 카드결제 버튼 없음", "")
        ptext = pg.locator("#payCard").inner_text()
        add("스마트스토어" in ptext and "카드결제" not in ptext, "라이브 상단 구매 카드", ptext.replace("\n", " | ")[:70])
        pg.screenshot(path=str(OUT / "02_board_390.png"))

        pg.locator("#ticketGrid button.ticket:not([disabled])").first.click()
        pg.wait_for_timeout(1800)
        mt = pg.locator("#modalRoot").inner_text()
        add("스마트스토어에서 1장 구매" in mt and pg.locator("[data-action='draw-card']").count() == 0,
            "라이브 1장 뽑기 창", mt.replace("\n", " | ")[:70])
        pg.screenshot(path=str(OUT / "03_single_modal_390.png"))
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(600)

        mb = pg.locator("#multiDraw button[data-action='multi-draw']").first
        if mb.count():
            mb.click()
            pg.wait_for_timeout(1600)
            mm = pg.locator("#modalRoot").inner_text()
            add("스마트스토어에서 구매" in mm and pg.locator("[data-action='multi-card']").count() == 0,
                "라이브 연뽑 창", mm.replace("\n", " | ")[:70])
            pg.screenshot(path=str(OUT / "04_multi_modal_390.png"))
        ctx.close()
        b.close()

    add(not [e for e in errs if "favicon" not in e], "라이브 콘솔 오류 없음", " / ".join(errs)[:180])
    fails = [r for r in report if not r["ok"]]
    (OUT / "live_result.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\n결과: PASS %d · FAIL %d" % (len(report) - len(fails), len(fails)))
    return 0 if not fails else 1


if __name__ == "__main__":
    raise SystemExit(main())
