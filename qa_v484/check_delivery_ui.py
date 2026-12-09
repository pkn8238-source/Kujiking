#!/usr/bin/env python3
"""v4.8.4 로컬 검증 — 배송 신청 창의 '보유 포인트 사용' 기본값.

로컬 빌드를 운영 도메인(https://kujiking.co.kr)으로 라우팅해 서빙하고,
데모(config FORCE_DEMO) 상태에서 보관함 배송 신청 창을 390px로 연다.
Supabase·결제 서버는 부르지 않는다(데모 모드).

확인
  A. 보유 4,200P — 창을 열자마자
     1) '보유 포인트 사용' 체크됨
     2) 사용할 포인트 4000
     3) 결제 예정 = 4,000P 전액 사용 · 입금 없음
     4) 무통장 계좌 박스 숨김
     5) 버튼 = 배송 신청 · 4,000P 사용
     6) 체크 해제 → 무통장 입금 4,000원 / 계좌 보임 / 버튼 = 배송 신청 · 입금 4,000원
     7) 다시 체크 → 4,000P 전액 사용 복귀
  B. 보유 3,900P — 기본 체크 없음, 값 0, 무통장 입금 4,000원, 계좌 보임
  C. 합배송 대기 건이 있을 때 — 기본은 '기존 배송에 합배송 · 0P'(회귀 확인),
     '새 배송으로 따로 받기'를 고르면 포인트 4,000P 기본값이 그대로 적용
  D. 두 창 모두 콘솔 오류 0
"""
from __future__ import annotations

import json
import mimetypes
import os
import re
import sys
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
WORKSPACE = ROOT.parents[1]
LIBDIR = WORKSPACE / ".browser-libs/root/usr/lib/x86_64-linux-gnu"
OUT = ROOT / "qa_v484" / "shots"
BASE = "https://kujiking.co.kr"
STATE_KEY = "kujiking.state.v2"

os.environ.setdefault("LD_LIBRARY_PATH",
                      str(LIBDIR) + (":" + os.environ["LD_LIBRARY_PATH"] if os.environ.get("LD_LIBRARY_PATH") else ""))
OUT.mkdir(parents=True, exist_ok=True)

report: list[dict] = []


def add(ok: bool, name: str, detail: str = "") -> None:
    report.append({"ok": bool(ok), "name": name, "detail": detail})
    print(("[PASS] " if ok else "[FAIL] ") + name + (": " + detail if detail else ""), flush=True)


DEMO_CFG = None


def serve_local(route):
    u = urlparse(route.request.url)
    if u.path == "/assets/config.js":
        return route.fulfill(status=200, body=DEMO_CFG.read_bytes(), content_type="application/javascript")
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


def make_demo_config() -> Path:
    src = (ROOT / "assets/config.js").read_text(encoding="utf-8")
    dst, n = re.subn(r"FORCE_DEMO:\s*false", "FORCE_DEMO: true", src)
    assert n == 1, "FORCE_DEMO 를 찾지 못했습니다"
    p = ROOT / "qa_v484" / "config_demo.js"
    p.write_text(dst, encoding="utf-8")
    return p


SETUP_JS = """
(args) => {
  const key = args.key;
  let raw = localStorage.getItem(key);
  if (!raw) return 'no-state';
  const s = JSON.parse(raw);
  if (!args.keepDeliveries) {
    if (!localStorage.getItem('qa.orig.deliveries')) {
      localStorage.setItem('qa.orig.deliveries', JSON.stringify(s.deliveries || []));
    }
    s.deliveries = [];
    s.draws = (s.draws || []).map(d => d.id === 'd-demo-2'
      ? Object.assign({}, d, { itemStatus: '보관중', deliveryId: null }) : d);
  }
  s.users = (s.users || []).map(u => u.id === 'u-demo'
    ? Object.assign({}, u, { points: args.points }) : u);
  s.session = { userId: 'u-demo' };
  localStorage.setItem(key, JSON.stringify(s));
  return 'ok';
}
"""

RESTORE_JS = """
(args) => {
  const key = args.key;
  const orig = JSON.parse(localStorage.getItem('qa.orig.deliveries') || '[]');
  const s = JSON.parse(localStorage.getItem(key));
  s.deliveries = orig;
  s.draws = (s.draws || []).map(d => d.id === 'd-demo-2'
    ? Object.assign({}, d, { itemStatus: '배송신청', deliveryId: 'dl-demo-1' }) : d);
  s.users = (s.users || []).map(u => u.id === 'u-demo'
    ? Object.assign({}, u, { points: args.points }) : u);
  s.session = { userId: 'u-demo' };
  localStorage.setItem(key, JSON.stringify(s));
  return 'ok';
}
"""

READ_JS = """
() => {
  const form = document.querySelector('form[data-form="delivery"]');
  if (!form) return { open: false };
  const chk = form.querySelector('input[name="usePoints"]');
  const inp = form.querySelector('input[name="usedPoints"]');
  const sum = form.querySelector('[data-role="pay-summary"]');
  const bank = form.querySelector('[data-role="bank-box"]');
  const btn = form.querySelector('button[type="submit"]');
  const box = form.querySelector('.pay-use-box');
  const fee = form.querySelector('.ship-fee[data-fee="new"]');
  return {
    open: true,
    checked: !!(chk && chk.checked),
    hasCheck: !!chk,
    used: inp ? inp.value : null,
    boxHidden: box ? !!box.hidden : null,
    summary: sum ? sum.textContent.trim() : null,
    bankHidden: bank ? !!bank.hidden : null,
    bankVisible: bank ? !!(bank.offsetParent !== null) : null,
    label: btn ? btn.textContent.trim() : null,
    feeHidden: fee ? !!fee.hidden : null
  };
}
"""


def open_delivery_modal(pg) -> bool:
    pg.goto(BASE + "/#/my", wait_until="domcontentloaded", timeout=45000)
    pg.wait_for_timeout(2500)
    tab = pg.locator('[data-my-tab="inventory"]')
    if tab.count():
        tab.first.click()
        pg.wait_for_timeout(700)
    btn = pg.locator('[data-action="open-delivery"]')
    if not btn.count():
        return False
    btn.first.click()
    pg.wait_for_timeout(900)
    return True


def main() -> int:
    global DEMO_CFG
    DEMO_CFG = make_demo_config()
    from playwright.sync_api import sync_playwright

    console_errors: list[str] = []
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        ctx = b.new_context(viewport={"width": 390, "height": 844})
        ctx.route(BASE + "/**", serve_local)
        pg = ctx.new_page()
        pg.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: console_errors.append(str(e)))

        # 0) 첫 실행 — 데모 시드 생성
        pg.goto(BASE + "/?qa=" + "1", wait_until="domcontentloaded", timeout=45000)
        pg.wait_for_timeout(3500)
        ver = pg.locator("#protoTag").inner_text().strip() if pg.locator("#protoTag").count() else ""
        add(ver == "v4.8.4", "로컬 푸터 버전 v4.8.4", ver)

        # A) 4,200P
        r = pg.evaluate(SETUP_JS, {"key": STATE_KEY, "points": 4200, "keepDeliveries": False})
        add(r == "ok", "데모 상태 준비(4,200P)", str(r))
        pg.reload(wait_until="domcontentloaded")
        pg.wait_for_timeout(3000)
        ok = open_delivery_modal(pg)
        add(ok, "보관함 → 배송 신청 창 열기(4,200P)")
        st = pg.evaluate(READ_JS)
        print("   상태:", json.dumps(st, ensure_ascii=False))
        add(st.get("open") is True, "배송 신청 폼 표시")
        add(st.get("hasCheck") is True, "포인트 사용 체크박스 존재")
        add(st.get("checked") is True, "[A] 창을 열자마자 '보유 포인트 사용' 체크됨", str(st.get("checked")))
        add(st.get("used") == "4000", "[A] 사용할 포인트 기본값 4000", str(st.get("used")))
        add(st.get("boxHidden") is False, "[A] 포인트 입력칸 펼쳐짐", str(st.get("boxHidden")))
        add(st.get("summary") == "4,000P 전액 사용 · 입금 없음", "[A] 결제 예정 문구", str(st.get("summary")))
        add(st.get("bankHidden") is True and st.get("bankVisible") is False,
            "[A] 무통장 계좌 박스 숨김", "hidden=%s visible=%s" % (st.get("bankHidden"), st.get("bankVisible")))
        add(st.get("label") == "배송 신청 · 4,000P 사용", "[A] 버튼 라벨", str(st.get("label")))
        pg.screenshot(path=str(OUT / "A_4200_default_390.png"))

        # A-2) 체크 해제
        pg.locator('form[data-form="delivery"] input[name="usePoints"]').first.uncheck()
        pg.wait_for_timeout(500)
        st2 = pg.evaluate(READ_JS)
        print("   해제 후:", json.dumps(st2, ensure_ascii=False))
        add(st2.get("summary") == "무통장 입금 4,000원", "[A] 체크 해제 → 무통장 입금 4,000원", str(st2.get("summary")))
        add(st2.get("bankVisible") is True, "[A] 체크 해제 → 계좌 박스 표시", str(st2.get("bankVisible")))
        add(st2.get("label") == "배송 신청 · 입금 4,000원", "[A] 체크 해제 → 버튼", str(st2.get("label")))
        pg.screenshot(path=str(OUT / "A2_4200_unchecked_390.png"))

        # A-3) 다시 체크
        pg.locator('form[data-form="delivery"] input[name="usePoints"]').first.check()
        pg.wait_for_timeout(500)
        st3 = pg.evaluate(READ_JS)
        add(st3.get("summary") == "4,000P 전액 사용 · 입금 없음" and st3.get("label") == "배송 신청 · 4,000P 사용",
            "[A] 다시 체크 → 4,000P 전액 사용 복귀", str(st3.get("summary")) + " / " + str(st3.get("label")))
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(600)

        # B) 3,900P
        pg.evaluate(SETUP_JS, {"key": STATE_KEY, "points": 3900, "keepDeliveries": False})
        pg.reload(wait_until="domcontentloaded")
        pg.wait_for_timeout(3000)
        ok = open_delivery_modal(pg)
        add(ok, "보관함 → 배송 신청 창 열기(3,900P)")
        stb = pg.evaluate(READ_JS)
        print("   3,900P 상태:", json.dumps(stb, ensure_ascii=False))
        add(stb.get("checked") is False, "[B] 3,900P — 기본 체크 없음", str(stb.get("checked")))
        add(stb.get("used") == "0", "[B] 3,900P — 사용 포인트 0", str(stb.get("used")))
        add(stb.get("summary") == "무통장 입금 4,000원", "[B] 결제 예정 = 무통장 입금 4,000원", str(stb.get("summary")))
        add(stb.get("bankVisible") is True, "[B] 계좌 박스 표시", str(stb.get("bankVisible")))
        add(stb.get("label") == "배송 신청 · 입금 4,000원", "[B] 버튼 = 배송 신청 · 입금 4,000원", str(stb.get("label")))
        pg.screenshot(path=str(OUT / "B_3900_default_390.png"))
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(600)

        # C) 합배송 대기 건이 있는 상태(회귀)
        pg.evaluate(RESTORE_JS, {"key": STATE_KEY, "points": 4200})
        pg.reload(wait_until="domcontentloaded")
        pg.wait_for_timeout(3000)
        ok = open_delivery_modal(pg)
        add(ok, "보관함 → 배송 신청 창 열기(합배송 대기 있음)")
        stc = pg.evaluate(READ_JS)
        print("   합배송 기본:", json.dumps(stc, ensure_ascii=False))
        add(stc.get("label") == "기존 배송에 합배송 · 0P", "[C] 기본은 합배송 0P(회귀 없음)", str(stc.get("label")))
        add(stc.get("feeHidden") is True, "[C] 합배송 기본 — 택배비 블록 접힘", str(stc.get("feeHidden")))
        pg.screenshot(path=str(OUT / "C_merge_default_390.png"))
        # 새 배송으로 따로 받기
        cnt = pg.locator('form[data-form="delivery"] input[name="mergeMode"]').count()
        if cnt:
            pg.locator('form[data-form="delivery"] input[name="mergeMode"][value="separate"]').first.check(force=True)
            pg.wait_for_timeout(600)
            stc2 = pg.evaluate(READ_JS)
            print("   새 배송 선택:", json.dumps(stc2, ensure_ascii=False))
            add(stc2.get("feeHidden") is False, "[C] 새 배송 선택 → 택배비 블록 펼침", str(stc2.get("feeHidden")))
            add(stc2.get("checked") is True and stc2.get("used") == "4000",
                "[C] 새 배송 선택 → 포인트 4,000P 기본값", "%s / %s" % (stc2.get("checked"), stc2.get("used")))
            add(stc2.get("label") == "배송 신청 · 4,000P 사용", "[C] 새 배송 버튼 라벨", str(stc2.get("label")))
            pg.screenshot(path=str(OUT / "C2_merge_new_390.png"))

        # D) 콘솔 오류
        errs = [e for e in console_errors if "favicon" not in e.lower()]
        add(len(errs) == 0, "콘솔 오류 0", " | ".join(errs[:3]))

        b.close()

    fails = [r for r in report if not r["ok"]]
    print("\n=== 결과: %d PASS / %d FAIL ===" % (len(report) - len(fails), len(fails)))
    (OUT.parent / "REPORT_v484.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return 0 if not fails else 1


if __name__ == "__main__":
    sys.exit(main())
