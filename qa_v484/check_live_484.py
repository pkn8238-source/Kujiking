#!/usr/bin/env python3
"""v4.8.4 라이브 검증 — 실제 배포된 파일(https://kujiking.co.kr)을 그대로 받아 390px에서 확인.

· index.html · assets/app.js · assets/styles.css 는 라이브에서 받은 바이트를 쓴다.
· 로그인·Supabase 호출은 하지 않는다(assets/config.js 만 데모 사본으로 바꿔 보관함 화면을 띄운다).
· 화면 조작은 로컬 빌드 QA(qa_v484/check_delivery_ui.py)와 같은 순서.
"""
from __future__ import annotations

import hashlib
import json
import sys
import urllib.request
from pathlib import Path
from urllib.parse import urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_delivery_ui as q  # noqa: E402

q.DEMO_CFG = q.make_demo_config()
OUT = q.OUT
CACHE = Path("/workspace/work/kujiking-raid-dev/qa_v484/live_cache")
CACHE.mkdir(parents=True, exist_ok=True)

from playwright.sync_api import sync_playwright  # noqa: E402


def fetch_live(path: str) -> bytes:
    key = path.strip("/").replace("/", "__") or "index.html"
    f = CACHE / key
    if f.exists():
        return f.read_bytes()
    req = urllib.request.Request(q.BASE + path, headers={"User-Agent": "kujiking-qa"})
    data = urllib.request.urlopen(req, timeout=30).read()
    f.write_bytes(data)
    return data


def serve_live(route):
    u = urlparse(route.request.url)
    if u.path == "/assets/config.js":
        return route.fulfill(status=200, body=q.DEMO_CFG.read_bytes(), content_type="application/javascript")
    path = u.path or "/index.html"
    if path == "/":
        path = "/index.html"
    try:
        body = fetch_live(path)
    except Exception:
        return route.fulfill(status=404, body=b"not found")
    ctype = "text/html"
    if path.endswith(".js"):
        ctype = "application/javascript"
    elif path.endswith(".css"):
        ctype = "text/css"
    elif path.endswith(".png"):
        ctype = "image/png"
    elif path.endswith(".webmanifest"):
        ctype = "application/manifest+json"
    return route.fulfill(status=200, body=body, content_type=ctype)


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


read_js = q.READ_JS
SETUP_JS = q.SETUP_JS

console_errors: list[str] = []
with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    ctx = b.new_context(viewport={"width": 390, "height": 844})
    ctx.route(q.BASE + "/**", serve_live)
    pg = ctx.new_page()
    pg.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: console_errors.append(str(e)))

    pg.goto(q.BASE + "/?live=1", wait_until="domcontentloaded", timeout=45000)
    pg.wait_for_timeout(3500)
    ver = pg.locator("#protoTag").inner_text().strip()
    print("라이브 푸터 버전:", ver)

    # live 바이트 = 로컬 빌드 바이트 확인
    for name in ("assets/app.js", "assets/styles.css", "index.html"):
        lv = CACHE / name.replace("/", "__")
        local = q.ROOT / name
        print(f"{name}: live {sha(lv)[:12]} / local {sha(local)[:12]} → {'일치' if sha(lv)==sha(local) else '불일치'}")

    # A) 4,200P
    pg.evaluate(SETUP_JS, {"key": q.STATE_KEY, "points": 4200, "keepDeliveries": False})
    pg.reload(wait_until="domcontentloaded")
    pg.wait_for_timeout(3000)
    q.open_delivery_modal(pg)
    st = pg.evaluate(read_js)
    print("A 4,200P:", json.dumps(st, ensure_ascii=False))
    pg.screenshot(path=str(OUT / "LIVE_A_4200_default_390.png"))

    # A-2) 체크 해제 (무통장 입금)
    pg.locator('form[data-form="delivery"] input[name="usePoints"]').first.uncheck()
    pg.wait_for_timeout(500)
    print("A-2 해제:", json.dumps(pg.evaluate(read_js), ensure_ascii=False))
    pg.screenshot(path=str(OUT / "LIVE_A2_4200_unchecked_390.png"))
    pg.keyboard.press("Escape")
    pg.wait_for_timeout(600)

    # B) 3,900P — 계좌 박스가 모달 안에 들어오는지(폭 측정)
    pg.evaluate(SETUP_JS, {"key": q.STATE_KEY, "points": 3900, "keepDeliveries": False})
    pg.reload(wait_until="domcontentloaded")
    pg.wait_for_timeout(3000)
    q.open_delivery_modal(pg)
    stb = pg.evaluate(read_js)
    geo = pg.evaluate("""() => {
      const s = document.querySelector('.modal-shell');
      const bank = document.querySelector('[data-role="bank-box"]');
      const r = bank ? bank.getBoundingClientRect() : null;
      return { vw: window.innerWidth, shellScrollW: s.scrollWidth, shellClientW: s.clientWidth,
               bankLeft: r && Math.round(r.left), bankRight: r && Math.round(r.right) };
    }""")
    print("B 3,900P:", json.dumps(stb, ensure_ascii=False))
    print("B 폭:", json.dumps(geo, ensure_ascii=False))
    pg.screenshot(path=str(OUT / "LIVE_B_3900_default_390.png"))

    errs = [e for e in console_errors if "favicon" not in e.lower()]
    print("콘솔 오류:", errs[:3])
    b.close()
