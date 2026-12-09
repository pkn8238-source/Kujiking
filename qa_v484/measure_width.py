#!/usr/bin/env python3
"""v4.8.4 — 배송 신청 창 폭 측정(무통장 입금 상태에서 오른쪽이 잘리는지 확인)."""
from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_delivery_ui as q  # noqa: E402

q.DEMO_CFG = q.make_demo_config()
from playwright.sync_api import sync_playwright  # noqa: E402

MEASURE = """
() => {
  const pick = (el) => el ? { w: Math.round(el.getBoundingClientRect().width), left: Math.round(el.getBoundingClientRect().left),
                              scrollW: el.scrollWidth, clientW: el.clientWidth } : null;
  const shell = document.querySelector('.modal-shell');
  const form = document.querySelector('form[data-form="delivery"]');
  return {
    vw: window.innerWidth,
    docScroll: document.documentElement.scrollWidth,
    shell: pick(shell),
    fee: pick(form && form.querySelector('.ship-fee[data-fee="new"]')),
    bank: pick(form && form.querySelector('[data-role="bank-box"]')),
    use: pick(form && form.querySelector('.pay-use-row')),
    chk: pick(form && form.querySelector('.pay-use-check'))
  };
}
"""

with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    ctx = b.new_context(viewport={"width": 390, "height": 844})
    ctx.route(q.BASE + "/**", q.serve_local)
    pg = ctx.new_page()
    pg.goto(q.BASE + "/?qa=w", wait_until="domcontentloaded", timeout=45000)
    pg.wait_for_timeout(3500)
    pg.evaluate(q.SETUP_JS, {"key": q.STATE_KEY, "points": 3900, "keepDeliveries": False})
    pg.reload(wait_until="domcontentloaded")
    pg.wait_for_timeout(3000)
    q.open_delivery_modal(pg)
    pg.wait_for_timeout(2000)
    print(json.dumps(pg.evaluate(MEASURE), ensure_ascii=False, indent=1))
    # 모달 안쪽을 스크롤해 계좌·버튼까지 보이게
    pg.screenshot(path=str(q.OUT / "B_3900_full_390.png"))
    pg.evaluate("() => { const s=document.querySelector('.modal-shell'); if (s) s.scrollTop = s.scrollHeight; }")
    pg.wait_for_timeout(600)
    pg.screenshot(path=str(q.OUT / "B_3900_bottom_390.png"))
    b.close()
