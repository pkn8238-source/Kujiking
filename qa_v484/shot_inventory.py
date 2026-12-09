#!/usr/bin/env python3
"""v4.8.4 — 보관함 화면(배송 신청 바)도 390px에서 정상인지 확인하는 스크린샷."""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_delivery_ui as q  # noqa: E402

q.DEMO_CFG = q.make_demo_config()
from playwright.sync_api import sync_playwright  # noqa: E402

MEASURE = """
() => {
  const bar = document.querySelector('.ship-fee');
  return bar ? { w: Math.round(bar.getBoundingClientRect().width), left: Math.round(bar.getBoundingClientRect().left),
                 right: Math.round(bar.getBoundingClientRect().right), scrollW: bar.scrollWidth, clientW: bar.clientWidth } : null;
}
"""

with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    ctx = b.new_context(viewport={"width": 390, "height": 844})
    ctx.route(q.BASE + "/**", q.serve_local)
    pg = ctx.new_page()
    pg.goto(q.BASE + "/?qa=bar", wait_until="domcontentloaded", timeout=45000)
    pg.wait_for_timeout(3500)
    pg.evaluate(q.SETUP_JS, {"key": q.STATE_KEY, "points": 4200, "keepDeliveries": False})
    pg.reload(wait_until="domcontentloaded")
    pg.wait_for_timeout(3000)
    pg.goto(q.BASE + "/#/my", wait_until="domcontentloaded", timeout=45000)
    pg.wait_for_timeout(2500)
    pg.locator('[data-my-tab="inventory"]').first.click()
    pg.wait_for_timeout(900)
    print("보관함 ship-fee:", json.dumps(pg.evaluate(MEASURE), ensure_ascii=False))
    pg.screenshot(path=str(q.OUT / "D_inventory_390.png"))
    b.close()
