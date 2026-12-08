#!/usr/bin/env python3
"""v4.6.99 — 모바일 상단 가로 메뉴 줄 원복(≡ 햄버거) 검증.

확인하는 것
  · 390/360/320px: 헤더에 ≡ 버튼(nav-toggle) 보임 · .main-nav 는 접힌 상태(첫 화면에 가로 줄 없음)
    → ≡ 를 누르면 드롭다운 메뉴가 열리고 항목이 세로로 쌓임(예전 방식)
  · 1440px: 인라인 가로 메뉴 그대로 · ≡ 숨김
  · 768/980px: 761~980 구간은 예전처럼 헤더 한 줄 인라인 메뉴(≡ 없음)
  · 히어로 2×2 버튼 · 풀폭 공지 줄(#homeNotice) 유지 + 헤더/메뉴 원복과 충돌·가로 넘침 없음
스크린샷: qa_pg99/
"""
import json
import mimetypes
import os
import sys
import time
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent
WORKSPACE = ROOT.parents[1]
OUT = ROOT / "qa_pg99"
OUT.mkdir(exist_ok=True)

PROBLEMS = []


def fail(msg):
    PROBLEMS.append(msg)
    print("[FAIL]", msg, flush=True)


def ok(msg):
    print("[PASS]", msg, flush=True)


def browser_env():
    libdir = WORKSPACE / ".browser-libs/root/usr/lib/x86_64-linux-gnu"
    if libdir.exists():
        old = os.environ.get("LD_LIBRARY_PATH", "")
        os.environ["LD_LIBRARY_PATH"] = str(libdir) + (":" + old if old else "")


def serve_local(route):
    u = urlparse(route.request.url)
    rel = u.path.lstrip("/") or "index.html"
    target = (ROOT / rel).resolve()
    if target.is_dir():
        target = target / "index.html"
    if not target.is_file():
        return route.fulfill(status=404, body=b"not found")
    ctype = mimetypes.guess_type(str(target))[0] or "application/octet-stream"
    return route.fulfill(status=200, body=target.read_bytes(), content_type=ctype)


def close_popups(pg):
    for sel in ['#payNoticePopup .payn-foot-btn[data-action="pay-notice-close"]',
                '.sns-shot-x',
                '[data-action="evt-popup-close"]',
                '.evt-popup-backdrop']:
        try:
            loc = pg.locator(sel)
            if loc.count() and loc.first.is_visible():
                loc.first.click(timeout=2500)
                pg.wait_for_timeout(200)
        except Exception:
            pass


PROBE = r"""() => {
  const vis = (el) => !!el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0;
  const nav = document.getElementById('mainNav');
  const tog = document.getElementById('navToggle');
  const navLinks = nav ? [...nav.querySelectorAll('a')].filter(a => vis(a)).map(a => a.textContent.replace(/\s+/g,' ').trim()) : [];
  const linksTop = nav ? [...nav.querySelectorAll('a')].filter(a => vis(a)).map(a => Math.round(a.getBoundingClientRect().top)) : [];
  const header = document.querySelector('.header-inner');
  const hr = header ? header.getBoundingClientRect() : null;
  const navR = nav ? nav.getBoundingClientRect() : null;
  const tiles = document.querySelector('.home-top-btns');
  const tileEls = tiles ? [...tiles.querySelectorAll('.hero-tile')].filter(vis) : [];
  const tileTops = tileEls.map(el => Math.round(el.getBoundingClientRect().top));
  const tileLefts = tileEls.map(el => Math.round(el.getBoundingClientRect().left));
  const notice = document.getElementById('homeNotice');
  const rowEl = document.querySelector('.home-top-notice-row');
  const nR = notice ? notice.getBoundingClientRect() : null;
  const container = document.querySelector('.home-top-notice-row');
  const cR = container ? container.getBoundingClientRect() : null;
  return {
    headerH: hr ? +hr.height.toFixed(1) : null,
    navDisplay: nav ? getComputedStyle(nav).display : null,
    navVisible: vis(nav),
    navLinks, linkLineCount: new Set(linksTop).size,
    navTop: navR ? +navR.top.toFixed(1) : null,
    navBottom: navR ? +navR.bottom.toFixed(1) : null,
    headerBottom: hr ? +hr.bottom.toFixed(1) : null,
    toggleDisplay: tog ? getComputedStyle(tog).display : null,
    toggleVisible: vis(tog),
    toggleExpanded: tog ? tog.getAttribute('aria-expanded') : null,
    tileCount: tileEls.length,
    tileRows: new Set(tileTops).size,
    tileCols: new Set(tileLefts).size,
    tileTexts: tileEls.map(el => el.textContent.replace(/\s+/g,' ').trim()).slice(0, 8),
    noticeVisible: vis(notice),
    noticeW: nR ? +nR.width.toFixed(1) : null,
    noticeRowW: cR ? +cR.width.toFixed(1) : null,
    noticeRowInnerW: container ? +(container.clientWidth - parseFloat(getComputedStyle(container).paddingLeft) - parseFloat(getComputedStyle(container).paddingRight)).toFixed(1) : null,
    docScrollW: document.documentElement.scrollWidth,
    winW: window.innerWidth,
    version: (document.getElementById('protoTag') || {}).textContent || '',
    heroTop: (() => { const h = document.querySelector('#homeTop, .home-top'); return h ? +h.getBoundingClientRect().top.toFixed(1) : null; })(),
  };
}"""


def main():
    browser_env()
    from playwright.sync_api import sync_playwright

    # (폭, 기대 모드, 스크린샷 이름)
    cases = [
        (390, "mobile", "v4699_m390_home.png"),
        (360, "mobile", "v4699_m360_home.png"),
        (320, "mobile", "v4699_m320_home.png"),
        (768, "tablet", "v4699_t768_home.png"),
        (980, "tablet", "v4699_t980_home.png"),
        (1440, "desktop", "v4699_pc1440_home.png"),
    ]
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        for w, mode, shot in cases:
            mobile = w <= 760
            ctx = b.new_context(viewport={"width": w, "height": 900},
                                device_scale_factor=2, is_mobile=mobile, has_touch=mobile)
            ctx.route("https://kujiking.co.kr/**", serve_local)
            pg = ctx.new_page()
            errs = []
            pg.on("pageerror", lambda e: errs.append("pageerror:" + str(e)))
            pg.on("console", lambda m: errs.append("console:" + m.text) if m.type == "error" else None)
            pg.goto(f"https://kujiking.co.kr/?v4699={mode}{w}" + str(int(time.time())),
                    wait_until="domcontentloaded", timeout=45000)
            pg.wait_for_timeout(3400)
            close_popups(pg)
            pg.wait_for_timeout(250)
            d = pg.evaluate(PROBE)
            tag = f"{w}/{mode}"
            print(f"\n=== {tag} ===", flush=True)
            print(json.dumps(d, ensure_ascii=False, indent=1), flush=True)

            if d["version"].strip() != "v4.6.99":
                fail(f"{tag}: protoTag {d['version']!r} — v4.6.99 여야 함")
            else:
                ok(f"{tag}: protoTag v4.6.99")

            if d["docScrollW"] > d["winW"] + 1:
                fail(f"{tag}: 페이지 가로 넘침 {d['docScrollW']} > {d['winW']}")
            else:
                ok(f"{tag}: 가로 넘침 없음 ({d['docScrollW']}/{d['winW']})")

            if mode == "mobile":
                if not d["toggleVisible"]:
                    fail(f"{tag}: ≡ 버튼이 보이지 않음 (display {d['toggleDisplay']})")
                else:
                    ok(f"{tag}: ≡ 버튼 보임 (display {d['toggleDisplay']})")
                if d["navVisible"]:
                    fail(f"{tag}: 첫 화면에 가로 메뉴 줄이 아직 보임 (display {d['navDisplay']})")
                else:
                    ok(f"{tag}: 첫 화면 메뉴 줄 없음 (display {d['navDisplay']}) — ≡ 안에 접힘")
                # ≡ 눌러 드롭다운 열기
                try:
                    pg.locator("#navToggle").click(timeout=6000)
                    pg.wait_for_timeout(450)
                    o = pg.evaluate(PROBE)
                    if not o["navVisible"]:
                        fail(f"{tag}: ≡ 눌러도 메뉴가 열리지 않음")
                    elif o["linkLineCount"] < 4:
                        fail(f"{tag}: 열린 메뉴가 세로로 쌓이지 않음 (줄 {o['linkLineCount']})")
                    else:
                        ok(f"{tag}: ≡ 누르면 드롭다운 열림 · 항목 {len(o['navLinks'])}개/{o['linkLineCount']}줄 ({'|'.join(o['navLinks'])})")
                    if o["toggleExpanded"] != "true":
                        fail(f"{tag}: 열린 뒤 aria-expanded={o['toggleExpanded']}")
                    pg.screenshot(path=str(OUT / shot.replace(".png", "_menu_open.png")), full_page=False)
                    pg.locator("#navToggle").click(timeout=6000)
                    pg.wait_for_timeout(400)
                    c = pg.evaluate(PROBE)
                    if c["navVisible"]:
                        fail(f"{tag}: ≡ 다시 눌러도 메뉴가 닫히지 않음")
                    else:
                        ok(f"{tag}: ≡ 다시 누르면 메뉴 닫힘")
                except Exception as exc:
                    fail(f"{tag}: ≡ 클릭 실패 {type(exc).__name__}: {exc}")
            else:
                if d["toggleVisible"]:
                    fail(f"{tag}: 넓은 화면인데 ≡ 버튼이 보임")
                else:
                    ok(f"{tag}: ≡ 숨김")
                if not d["navVisible"] or d["linkLineCount"] != 1:
                    fail(f"{tag}: 인라인 메뉴가 한 줄로 보이지 않음 (visible={d['navVisible']}, 줄={d['linkLineCount']})")
                else:
                    ok(f"{tag}: 인라인 메뉴 한 줄 {len(d['navLinks'])}개 ({'|'.join(d['navLinks'])})")
                if d["navTop"] is not None and d["headerBottom"] is not None and d["navTop"] > d["headerBottom"] - 2:
                    fail(f"{tag}: 메뉴가 헤더 아래로 밀림 (navTop {d['navTop']} / headerBottom {d['headerBottom']})")

            # 히어로 2×2 + 공지 줄 유지
            if d["tileCount"] != 4 or d["tileRows"] != 2 or d["tileCols"] != 2:
                fail(f"{tag}: 히어로 버튼 {d['tileCount']}개 · {d['tileRows']}행/{d['tileCols']}열 — 2×2 여야 함 {d['tileTexts']}")
            else:
                ok(f"{tag}: 히어로 2×2 유지 {d['tileTexts']}")
            if not d["noticeVisible"]:
                fail(f"{tag}: 풀폭 공지(#homeNotice)가 보이지 않음")
            elif d["noticeW"] is None or d["noticeRowInnerW"] is None or abs(d["noticeW"] - d["noticeRowInnerW"]) > 2:
                fail(f"{tag}: 공지가 컨테이너 전체 폭이 아님 ({d['noticeW']}/{d['noticeRowInnerW']})")
            else:
                ok(f"{tag}: 풀폭 공지 유지 (폭 {d['noticeW']}px)")

            pg.screenshot(path=str(OUT / shot), full_page=False)
            print(f"[shot] {OUT / shot}", flush=True)
            if errs:
                fail(f"{tag}: 콘솔/페이지 에러 {errs[:3]}")
            else:
                ok(f"{tag}: 콘솔/페이지 에러 0")
            ctx.close()
        b.close()

    print("\n=== 결과 ===")
    if PROBLEMS:
        for x in PROBLEMS:
            print(" - 문제:", x)
        return 1
    print("문제 없음")
    return 0


if __name__ == "__main__":
    sys.exit(main())
