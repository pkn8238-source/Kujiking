#!/usr/bin/env python3
"""GTM-59WKTGDL 반영 검증 — 로컬(변경본) 과 라이브 공통.

확인 항목
  1) 페이지가 https://www.googletagmanager.com/gtm.js?id=GTM-59WKTGDL 를 실제로 요청하는가
  2) window.dataLayer 가 배열로 존재하고 gtag('js', new Date()) 항목이 들어 있는가
  3) 링크 클릭 시 store_click 이벤트가 dataLayer 에 쌓이는가 (로컬만)
  4) 자바스크립트 콘솔에 새 오류가 없는가
"""
from __future__ import annotations

import json
import os
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORKSPACE = ROOT.parents[1]
LIBDIR = WORKSPACE / ".browser-libs/root/usr/lib/x86_64-linux-gnu"


def env() -> None:
    old = os.environ.get("LD_LIBRARY_PATH", "")
    if LIBDIR.exists():
        os.environ["LD_LIBRARY_PATH"] = str(LIBDIR) + (":" + old if old else "")


def free_port() -> int:
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


PROBE = """
() => {
  const dl = window.dataLayer;
  return {
    hasDataLayer: Array.isArray(dl),
    len: Array.isArray(dl) ? dl.length : 0,
    first: Array.isArray(dl) && dl.length ? JSON.stringify(dl[0]) : '',
    gtagType: typeof window.gtags !== 'undefined' ? typeof window.gtag : typeof window.gtag,
    events: Array.isArray(dl) ? dl.filter(function (x) { return x && x.event; }).map(function (x) { return x.event; }) : []
  };
}
"""


def run(url: str, label: str, click: bool) -> dict:
    from playwright.sync_api import sync_playwright

    out: dict = {"label": label, "url": url}
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        pg = b.new_page(viewport={"width": 390, "height": 900})
        hits: list[str] = []
        errors: list[str] = []

        def on_req(req):
            if "googletagmanager.com" in req.url:
                hits.append(req.url)

        pg.on("request", on_req)
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.on("console", lambda m: errors.append("console:" + m.text) if m.type == "error" else None)
        resp = pg.goto(url, wait_until="domcontentloaded", timeout=60000)
        out["status"] = resp.status if resp else 0
        pg.wait_for_timeout(6000)
        out["gtm_requests"] = sorted(set(hits))
        out["gtm_script_loaded"] = any("gtm.js?id=GTM-59WKTGDL" in h for h in hits)
        out["probe"] = pg.evaluate(PROBE)

        if click:
            clicked = pg.evaluate("""() => {
              const a = document.querySelector('a[href*="smartstore.naver.com"]');
              if (!a) return false;
              a.removeAttribute('target');
              a.addEventListener('click', function (ev) { ev.preventDefault(); }, true);
              a.click();
              return true;
            }""")
            pg.wait_for_timeout(800)
            out["store_link_clicked"] = clicked
            out["events_after_click"] = pg.evaluate(
                "() => Array.isArray(window.dataLayer) ? window.dataLayer.filter(x => x && x.event).map(x => x.event) : []")
        out["errors"] = errors[:10]
        b.close()
    return out


def main() -> int:
    env()
    results = []
    if "--live" not in sys.argv:
        port = free_port()
        proc = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
                                cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(1.5)
        try:
            urllib.request.urlopen(f"http://127.0.0.1:{port}/index.html", timeout=10).read(200)
            results.append(run(f"http://127.0.0.1:{port}/index.html", "local-index", True))
            results.append(run(f"http://127.0.0.1:{port}/policy.html", "local-policy", False))
            results.append(run(f"http://127.0.0.1:{port}/404.html", "local-404", False))
        finally:
            proc.terminate()
    else:
        results.append(run("https://kujiking.co.kr/", "live-index", True))
        results.append(run("https://kujiking.co.kr/policy.html", "live-policy", False))
    print(json.dumps(results, ensure_ascii=False, indent=2))
    ok = all(r.get("gtm_script_loaded") and r.get("probe", {}).get("hasDataLayer") for r in results)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
