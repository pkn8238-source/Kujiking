#!/usr/bin/env python3
"""v4.8.3 보조 검증 — PC(1440) 판 상세·구매 안내 창·교환 코드 창·통털이 창."""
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
OUT = ROOT / "qa_v483" / "shots"
BASE = "https://kujiking.co.kr"
XMAS = "6dbbb1e9-ac6c-4608-b15d-4c5fe7ed65a8"

os.environ.setdefault("LD_LIBRARY_PATH",
                      str(LIBDIR) + (":" + os.environ["LD_LIBRARY_PATH"] if os.environ.get("LD_LIBRARY_PATH") else ""))
OUT.mkdir(parents=True, exist_ok=True)
report: list[dict] = []


def add(ok: bool, name: str, detail: str = "") -> None:
    report.append({"ok": bool(ok), "name": name, "detail": detail})
    print(("[PASS] " if ok else "[FAIL] ") + name + (": " + detail if detail else ""), flush=True)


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


def dismiss_live(pg) -> None:
    try:
        pg.evaluate("() => { var h = document.getElementById('kjLiveHint'); if (h) h.style.display = 'none'; }")
    except Exception:
        pass


def main() -> int:
    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)

        # 390 — 구매 안내 창 / 교환 코드 창 / 통털이 창
        ctx = b.new_context(viewport={"width": 390, "height": 844})
        ctx.route(BASE + "/**", serve_local)
        pg = ctx.new_page()
        pg.goto(BASE + "/#/board/" + XMAS, wait_until="domcontentloaded", timeout=45000)
        pg.wait_for_timeout(3200)
        dismiss_live(pg)
        pg.locator("#storeBar [data-clean='guide']").first.click()
        pg.wait_for_timeout(1000)
        gtext = pg.locator("#modalRoot").inner_text() if pg.locator("#modalRoot").count() else ""
        add("네이버 스마트스토어에서 구매" in gtext and "9,900원" in gtext, "구매 안내 창", gtext.replace("\n", " | ")[:90])
        add(pg.locator("#modalRoot a[href='https://smartstore.naver.com/kujiking/products/13936721156']").count() == 1,
            "구매 안내 창 링크 = 이 판 상품", "")
        pg.screenshot(path=str(OUT / "10_store_guide_modal_390.png"), full_page=False)
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(500)

        pg.locator("#storeBar [data-clean='code']").first.click()
        pg.wait_for_timeout(900)
        ctext = pg.locator("#modalRoot").inner_text() if pg.locator("#modalRoot").count() else ""
        add("교환 코드 입력" in ctext and "070-8064-1618" in ctext, "교환 코드 창 유지", ctext.replace("\n", " | ")[:80])
        pg.screenshot(path=str(OUT / "11_code_modal_390.png"), full_page=False)
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(600)

        sweep = pg.locator("#multiDraw [data-action='sweep-draw']").first
        if sweep.count():
            sweep.click()
            pg.wait_for_timeout(1400)
            stext = pg.locator("#modalRoot").inner_text() if pg.locator("#modalRoot").count() else ""
            add("스마트스토어" in stext, "통털이 창 = 스마트스토어 안내", stext.replace("\n", " | ")[:90])
            add(pg.locator("[data-action='multi-card']").count() == 0, "통털이 창 카드결제 버튼 없음", "")
            pg.screenshot(path=str(OUT / "12_sweep_modal_390.png"), full_page=False)
            pg.keyboard.press("Escape")
        else:
            add(False, "통털이 창", "통털이 버튼 없음")
        ctx.close()

        # 1440 — PC 판 상세 '내 뽑기권' 카드
        ctx2 = b.new_context(viewport={"width": 1440, "height": 900})
        ctx2.route(BASE + "/**", serve_local)
        pg2 = ctx2.new_page()
        pg2.goto(BASE + "/#/board/" + XMAS, wait_until="domcontentloaded", timeout=45000)
        pg2.wait_for_timeout(3200)
        aside = pg2.locator("#couponCard")
        atext = aside.inner_text() if aside.count() else ""
        add("네이버 스마트스토어" in atext, "PC '내 뽑기권' 카드 = 스마트스토어 구매", atext.replace("\n", " | ")[:80])
        link = aside.locator("a.aside-buy-main")
        add(link.count() == 1 and (link.get_attribute("href") or "").endswith("13936721156"),
            "PC 구매 버튼 링크 = 이 판 상품", link.get_attribute("href") if link.count() else "없음")
        pg2.screenshot(path=str(OUT / "13_pc1440_board.png"), full_page=False)
        pg2.locator("#couponCard, .board-aside").first.screenshot(path=str(OUT / "14_pc_card_aside.png")) if pg2.locator("#couponCard").count() else None
        ctx2.close()
        b.close()

    fails = [r for r in report if not r["ok"]]
    (OUT / "local_result2.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\n결과: PASS %d · FAIL %d" % (len(report) - len(fails), len(fails)))
    return 0 if not fails else 1


if __name__ == "__main__":
    raise SystemExit(main())
