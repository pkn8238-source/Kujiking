#!/usr/bin/env python3
"""v4.8.5 라이브 검수 — 홈 좌측 컬럼 라벨 '인형·마코' → '쿠지'

검증 항목
  1) 홈 좌우 2열 헤더가 '쿠지' / 'TCG' 인지 (JS 렌더 결과)
  2) aria-label 이 '쿠지' 인지
  3) 필터 요약 문구 '· 쿠지 N개 · TCG M개'
  4) 히어로 한 줄 카운트 'N 진행중 | N 쿠지 | N TCG'
  5) 화면 어디에도 '인형·마코' 가 남아 있지 않은지
  6) '종료된 판' 탭에서도 라벨이 '쿠지'
  7) 1440 / 390 폭에서 가로 넘침 없음, 콘솔 에러 0
  8) 스크린샷 저장
"""
import json
import os
import pathlib
import sys

# 브라우저 공유 라이브러리(libnspr4 등) — 회귀 테스트와 같은 경로를 쓴다
_LIBDIR = pathlib.Path("/workspace/.browser-libs/root/usr/lib/x86_64-linux-gnu")
if _LIBDIR.exists():
    os.environ["LD_LIBRARY_PATH"] = str(_LIBDIR) + (":" + os.environ["LD_LIBRARY_PATH"] if os.environ.get("LD_LIBRARY_PATH") else "")

from playwright.sync_api import sync_playwright

LIVE = "https://kujiking.co.kr/"
OUT = pathlib.Path(__file__).resolve().parent
results = []


def add(status, name, detail=""):
    results.append({"status": status, "name": name, "detail": str(detail)})
    print(f"[{status:6}] {name}: {detail}", flush=True)


def close_popup(page):
    """첫 진입 SNS 이벤트 팝업이 떠 있으면 손님처럼 닫는다(가로막히면 탭 클릭 불가)."""
    for sel in ("#snsPopup .sns-shot-x", ".sns-shot-x", "#snsPopup [data-action='sns-popup-close']"):
        try:
            loc = page.locator(sel)
            if loc.count() and loc.first.is_visible():
                loc.first.click(timeout=3000)
                page.wait_for_timeout(400)
                return True
        except Exception:  # noqa: BLE001
            continue
    return False


def run(width, height, tag, shot_dir):
    shot_dir.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch()
        page = b.new_page(viewport={"width": width, "height": height}, device_scale_factor=1)
        errors, bad = [], []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("response", lambda r: bad.append(f"{r.status} {r.url}") if r.status >= 400 and "kujiking.co.kr" in r.url else None)
        page.goto(LIVE, wait_until="domcontentloaded", timeout=60000)
        page.wait_for_selector("#boardList .m2-col", timeout=30000)
        page.wait_for_timeout(2500)
        add("INFO", f"{tag} 팝업 닫음", close_popup(page))
        page.wait_for_timeout(400)

        ver = page.locator("#protoTag").inner_text()
        add("PASS" if ver.strip() == "v4.8.5" else "FAIL", f"{tag} 버전 태그", ver)

        heads = page.locator("#boardList .m2-col-head b").all_inner_texts()
        add("PASS" if heads == ["쿠지", "TCG"] else "FAIL", f"{tag} 컬럼 헤더", heads)

        arias = page.eval_on_selector_all(
            "#boardList .m2-col", "els => els.map(e => e.getAttribute('aria-label'))")
        add("PASS" if arias == ["쿠지", "TCG"] else "FAIL", f"{tag} aria-label", arias)

        counts = page.locator("#boardList .m2-count").all_inner_texts()
        add("INFO", f"{tag} 컬럼별 판 수", counts)

        summary = page.locator("#filterSummary").inner_text().replace("\n", " ")
        add("PASS" if "쿠지" in summary and "인형" not in summary else "FAIL", f"{tag} 필터 요약", summary)

        stats = page.locator(".home-stats").inner_text().replace("\n", " ")
        add("PASS" if "쿠지" in stats and "인형" not in stats else "FAIL", f"{tag} 히어로 카운트", stats)

        body = page.locator("body").inner_text()
        add("PASS" if "인형·마코" not in body else "FAIL", f"{tag} '인형·마코' 잔존", "없음" if "인형·마코" not in body else "남아 있음")

        ov = page.evaluate("() => ({sw: document.scrollingElement.scrollWidth, iw: window.innerWidth})")
        add("PASS" if ov["sw"] <= ov["iw"] + 1 else "FAIL", f"{tag} 가로 넘침", ov)

        add("PASS" if not errors else "FAIL", f"{tag} 콘솔 에러", errors or "0건")
        add("PASS" if not bad else "FAIL", f"{tag} 네트워크 4xx/5xx", bad or "0건")

        page.screenshot(path=str(shot_dir / f"{tag}_01_home_top.png"))
        page.locator("#boardList").scroll_into_view_if_needed()
        page.wait_for_timeout(600)
        page.screenshot(path=str(shot_dir / f"{tag}_02_home_boards.png"))
        page.locator("#homeBoardsTitle").screenshot(path=str(shot_dir / f"{tag}_03_board_head.png"))

        # 종료된 판 탭
        try:
            page.locator("[data-action='home-status'][data-value='closed']").click()
            page.wait_for_timeout(2000)
            ch = page.locator("#boardList .m2-col-head b").all_inner_texts()
            body2 = page.locator("body").inner_text()
            ok = ch == ["쿠지", "TCG"] and "인형·마코" not in body2
            add("PASS" if ok else "FAIL", f"{tag} '종료된 판' 탭 라벨", ch)
            page.locator("#boardList").scroll_into_view_if_needed()
            page.wait_for_timeout(500)
            page.screenshot(path=str(shot_dir / f"{tag}_04_closed_tab.png"))
        except Exception as e:  # noqa: BLE001
            add("FAIL", f"{tag} '종료된 판' 탭", e)

        b.close()


def main():
    shot_dir = OUT / "shots" / "live"
    run(1440, 1000, "pc1440", shot_dir)
    run(390, 844, "m390", shot_dir)

    fails = [r for r in results if r["status"] == "FAIL"]
    (OUT / "REPORT_v485.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\n결과: PASS {sum(1 for r in results if r['status']=='PASS')} · FAIL {len(fails)}")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
