#!/usr/bin/env python3
"""v4.8.3(변경 전) 빌드로 같은 화면을 열어 '오른쪽 잘림'이 원래 있던 것인지 비교한다."""
from __future__ import annotations

import json
import mimetypes
import sys
from pathlib import Path
from urllib.parse import urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_delivery_ui as q  # noqa: E402

OLD = q.ROOT / "backups" / "20261209_175900_pre_push" / "files"
q.DEMO_CFG = q.make_demo_config()
OUT = q.OUT

from playwright.sync_api import sync_playwright  # noqa: E402

MEASURE = """
() => {
  const pick = (el) => el ? { w: Math.round(el.getBoundingClientRect().width), left: Math.round(el.getBoundingClientRect().left),
                              right: Math.round(el.getBoundingClientRect().right), scrollW: el.scrollWidth, clientW: el.clientWidth } : null;
  const shell = document.querySelector('.modal-shell');
  const form = document.querySelector('form[data-form="delivery"]');
  return {
    vw: window.innerWidth, docScroll: document.documentElement.scrollWidth,
    shell: pick(shell),
    fee: pick(form && form.querySelector('.ship-fee[data-fee="new"]')),
    bank: pick(form && form.querySelector('[data-role="bank-box"]')),
    acctRow: pick(form && form.querySelector('.bank-acct-row')),
    acct: pick(form && form.querySelector('.bank-acct')),
    chk: pick(form && form.querySelector('.pay-use-check'))
  };
}
"""


def serve_old(route):
    u = urlparse(route.request.url)
    if u.path == "/assets/config.js":
        return route.fulfill(status=200, body=q.DEMO_CFG.read_bytes(), content_type="application/javascript")
    rel = u.path.lstrip("/") or "index.html"
    target = (OLD / rel) if (OLD / rel).exists() else (q.ROOT / rel)
    target = Path(target).resolve()
    if target.is_dir():
        target = target / "index.html"
    if not target.is_file():
        return route.fulfill(status=404, body=b"not found")
    ctype = mimetypes.guess_type(str(target))[0] or "application/octet-stream"
    return route.fulfill(status=200, body=target.read_bytes(), content_type=ctype)


with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    ctx = b.new_context(viewport={"width": 390, "height": 844})
    ctx.route(q.BASE + "/**", serve_old)
    pg = ctx.new_page()
    pg.goto(q.BASE + "/?qa=old", wait_until="domcontentloaded", timeout=45000)
    pg.wait_for_timeout(3500)
    ver = pg.locator("#protoTag").inner_text().strip()
    print("old build version tag:", ver)
    pg.evaluate(q.SETUP_JS, {"key": q.STATE_KEY, "points": 3900, "keepDeliveries": False})
    pg.reload(wait_until="domcontentloaded")
    pg.wait_for_timeout(3000)
    q.open_delivery_modal(pg)
    pg.wait_for_timeout(2000)
    print(json.dumps(pg.evaluate(MEASURE), ensure_ascii=False, indent=1))
    pg.screenshot(path=str(OUT / "OLD_3900_default_390.png"))
    b.close()
