#!/usr/bin/env python3
"""v4.6.82 로컬 QA — 매일 출석체크 확률형 룰렛 (데모 모드)

· 데모 모드 사본을 localhost 로 띄워 index.html 을 연다 (운영 DB 손대지 않음)
· 콘솔/페이지 오류 0 확인
· 홈 히어로 [출석체크] → 로그인 유도 → 데모 로그인 → 룰렛 모달
· 회전 뒤 서버(데모)가 알려 준 칸에 정확히 멈추는지 각도 계산으로 확인
· 포인트 적립·한번더 재도전·오늘 완료 상태·기록/이번 달/최근 내역 표시
· 모바일 390 / PC 1440 레이아웃 스크린샷
"""
import json
import os
import re
import shutil
import subprocess
import sys
import time

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
OUT = HERE
SITE = '/tmp/kj_qa_attendance'
STATE_KEY = 'kujiking.state.v2'
PORT = 8813

ERRORS = []
RESULTS = []
SEG_POINTS = {0: 500, 1: 400, 2: 300, 3: 200, 4: 100, 5: 0}


def ok(name, cond, detail=''):
    RESULTS.append((name, bool(cond), detail))
    print(('  OK   ' if cond else '  FAIL ') + name + (('  — ' + str(detail)) if detail and not cond else ''))


def prepare_site():
    shutil.rmtree(SITE, ignore_errors=True)
    shutil.copytree(REPO, SITE, ignore=shutil.ignore_patterns('.git', 'backups', 'qa_*', 'evidence_*'))
    cfg = os.path.join(SITE, 'assets', 'config.js')
    src = open(cfg, encoding='utf-8').read()
    open(cfg, 'w', encoding='utf-8').write(src.replace('FORCE_DEMO: false', 'FORCE_DEMO: true'))


def wheel_segment(page):
    return page.evaluate("""() => {
      const w = document.getElementById('attWheel');
      if (!w) return null;
      const m = new DOMMatrixReadOnly(getComputedStyle(w).transform);
      let deg = Math.atan2(m.b, m.a) * 180 / Math.PI;
      deg = ((deg % 360) + 360) % 360;
      const pos = ((360 - deg) % 360 + 360) % 360;      // 꼭대기(바늘) 기준 위치
      return { rot: deg, pos: pos, seg: Math.round(pos / 60) % 6, offset: pos - Math.round(pos / 60) * 60 };
    }""")


def modal_state(page):
    return page.evaluate("""() => {
      const q = s => document.querySelector(s);
      const wheel = q('#attWheel');
      const res = q('#attResult');
      return {
        title: (q('.modal-title') || {}).textContent || '',
        wheel: !!wheel,
        labels: wheel ? [...wheel.querySelectorAll('.att-label b')].map(b => b.textContent) : [],
        hub: (q('.att-hub') || {}).textContent || '',
        state: (q('#attState') || {}).textContent || '',
        btnText: (q('#attSpinBtn') || {}).textContent || '',
        btnDisabled: q('#attSpinBtn') ? q('#attSpinBtn').disabled : null,
        resultHidden: res ? res.hidden : null,
        result: res ? res.innerText.replace(/\\n/g, ' | ') : '',
        today: (q('#attToday') || {}).innerText || '',
        month: (q('#attMonth') || {}).innerText || '',
        hist: (q('#attHist') || {}).innerText || '',
        odds: (q('.att-odds summary') || {}).textContent || '',
        wheelPx: wheel ? Math.round(wheel.getBoundingClientRect().width) : 0,
        modalPx: q('.modal-shell') ? Math.round(q('.modal-shell').getBoundingClientRect().width) : 0,
        docOverflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth
      };
    }""")


def main():
    prepare_site()
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'],
                           cwd=SITE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.5)
    try:
        with sync_playwright() as p:
            li = ('/workspace/libroot/usr/lib/x86_64-linux-gnu:/workspace/libroot/lib'
                  ':/workspace/work/kuji-ppt/libs/root/usr/lib/x86_64-linux-gnu'
                  ':/workspace/work/kuji-ppt/libs/root/lib/x86_64-linux-gnu')
            env = dict(os.environ, LD_LIBRARY_PATH=li + ':' + os.environ.get('LD_LIBRARY_PATH', ''))
            b = p.chromium.launch(args=['--no-sandbox'], env=env)
            page = b.new_page(viewport={'width': 390, 'height': 844})
            page.on('console', lambda m: ERRORS.append('console:' + m.text) if m.type == 'error' else None)
            page.on('pageerror', lambda e: ERRORS.append('pageerror:' + str(e)))

            page.goto('http://127.0.0.1:%d/index.html' % PORT, wait_until='networkidle')
            page.wait_for_timeout(1200)
            page.evaluate("() => localStorage.setItem('kuji_popup_sns_review_hide_until', String(Date.now() + 86400000))")
            page.reload(wait_until='networkidle')
            page.wait_for_timeout(1400)
            page.evaluate("""() => { const p = document.getElementById('snsPopup'); if (p) { p.hidden = true; p.setAttribute('aria-hidden','true'); } }""")

            # 1) 홈 히어로 출석체크 버튼
            hero = page.query_selector('.att-hero-btn')
            ok('홈 히어로에 출석체크 버튼', hero is not None)
            if hero:
                ok('버튼 문구', '출석체크' in (hero.inner_text() or ''), hero.inner_text())
                hb = hero.bounding_box()
                ok('모바일 390에서 버튼이 화면 안', hb is not None and hb['x'] >= 0 and hb['x'] + hb['width'] <= 390,
                   hb)
            page.screenshot(path=os.path.join(OUT, 'm390_home_attendance_button.png'), full_page=False)

            # 2) 비로그인 → 로그인 유도
            if hero:
                hero.click()
                page.wait_for_timeout(600)
            login_open = page.query_selector('form[data-form="login"] input[name="email"]')
            ok('비로그인은 로그인 창으로 안내', login_open is not None)
            # 로그인
            if login_open:
                login_open.fill('demo@kujiking.co.kr')
                page.query_selector('form[data-form="login"] input[name="password"]').fill('demo1234')
                page.click('form[data-form="login"] button[type="submit"]')
                page.wait_for_timeout(1600)
            logged = page.evaluate("() => { const st = JSON.parse(localStorage.getItem('%s')); return st && st.session ? st.session.userId : null; }" % STATE_KEY)
            ok('데모 로그인', bool(logged), logged)

            # 3) 출석 모달 열기
            page.goto('http://127.0.0.1:%d/index.html#/' % PORT, wait_until='networkidle')
            page.wait_for_timeout(1500)
            page.evaluate("""() => { const p = document.getElementById('snsPopup'); if (p) p.hidden = true; }""")
            page.click('.att-hero-btn')
            page.wait_for_timeout(900)
            st = modal_state(page)
            ok('룰렛 모달 열림', st['title'].strip() == '매일 출석체크', st['title'])
            ok('6칸 라벨', st['labels'] == ['500P', '400P', '300P', '200P', '100P', '한번더'], st['labels'])
            ok('가운데 1일 1회 표시', '1일' in st['hub'], st['hub'])
            ok('오늘 첫 참여 안내', '아직 출석 전' in st['state'], st['state'])
            ok('버튼 활성', st['btnDisabled'] is False and '룰렛 돌리기' in st['btnText'], (st['btnDisabled'], st['btnText']))
            ok('확률 보기 접힘', '확률' in st['odds'], st['odds'])
            ok('모바일 모달 폭 390 이내', st['modalPx'] <= 390, st['modalPx'])
            ok('룰렛 크기 260~320', 250 <= st['wheelPx'] <= 320, st['wheelPx'])
            ok('가로 스크롤 없음', st['docOverflowX'] <= 0, st['docOverflowX'])
            page.screenshot(path=os.path.join(OUT, 'm390_attendance_modal_ready.png'), full_page=True)

            # 4) 회전 → 칸 정지 확인 (한번더면 계속, 포인트면 완료)
            spins = 0
            claimed = []
            while spins < 6:
                st = modal_state(page)
                if st['btnDisabled']:
                    break
                before_pts = int(re.sub(r'[^0-9]', '', (page.query_selector('#userPoints').inner_text() or '0')) or 0)
                page.click('#attSpinBtn')
                page.wait_for_timeout(600)
                mid = modal_state(page)
                ok('회전 중 버튼 잠금(%d회차)' % (spins + 1), mid['btnDisabled'] is True, mid['btnText'])
                if spins == 0:
                    page.screenshot(path=os.path.join(OUT, 'm390_attendance_spinning.png'), full_page=False)
                page.wait_for_timeout(4600)
                after = modal_state(page)
                seg = wheel_segment(page)
                result_txt = after['result']
                m = re.search(r'(\d+)P 당첨', result_txt)
                if m:
                    pts = int(m.group(1))
                    expect_seg = [k for k, v in SEG_POINTS.items() if v == pts][0]
                    kind = 'points'
                else:
                    pts = 0
                    expect_seg = 5
                    kind = 'again'
                claimed.append((kind, pts))
                ok('결과 표시(%d회차)' % (spins + 1), after['resultHidden'] is False and result_txt != '', result_txt)
                ok('멈춘 칸 = 당첨 칸(%d회차 %s)' % (spins + 1, result_txt),
                   seg is not None and seg['seg'] == expect_seg and abs(seg['offset']) <= 30,
                   (seg, expect_seg))
                if kind == 'points':
                    now_pts = int(re.sub(r'[^0-9]', '', (page.query_selector('#userPoints').inner_text() or '0')) or 0)
                    ok('%dP 적립 반영' % pts, now_pts == before_pts + pts, (before_pts, now_pts, pts))
                spins += 1
                if kind == 'points':
                    break
            ok('최대 6회 제한 안에서 종료', spins <= 6, spins)
            st = modal_state(page)
            ok('오늘 출석 완료 상태', '오늘 출석 완료' in st['state'], st['state'])
            ok('완료 뒤 버튼 잠금', st['btnDisabled'] is True and '완료' in st['btnText'], (st['btnDisabled'], st['btnText']))
            ok('오늘 기록 칩 표시', '회차' in st['today'], st['today'])
            ok('이번 달 요약', '이번 달' in st['month'], st['month'])
            ok('최근 내역 표시', '최근 출석 내역' in st['hist'], st['hist'])
            page.screenshot(path=os.path.join(OUT, 'm390_attendance_done.png'), full_page=True)

            # 5) 닫았다 다시 열어도 오늘 완료 유지
            page.click('.modal-close')
            page.wait_for_timeout(400)
            page.click('.att-hero-btn')
            page.wait_for_timeout(900)
            st = modal_state(page)
            ok('다시 열어도 오늘 완료 유지', '오늘 출석 완료' in st['state'] and st['btnDisabled'] is True, st['state'])

            # 6) 마이페이지 버튼
            page.click('.modal-close')
            page.wait_for_timeout(300)
            page.goto('http://127.0.0.1:%d/index.html#/my' % PORT, wait_until='networkidle')
            page.wait_for_timeout(1500)
            mybtn = page.query_selector('.profile-actions [data-action="open-attendance"]')
            ok('마이페이지 출석체크 버튼', mybtn is not None)

            # 7) PC 1440 레이아웃
            page.set_viewport_size({'width': 1440, 'height': 1000})
            page.goto('http://127.0.0.1:%d/index.html#/' % PORT, wait_until='networkidle')
            page.wait_for_timeout(1500)
            page.evaluate("""() => { const p = document.getElementById('snsPopup'); if (p) p.hidden = true; }""")
            page.click('.att-hero-btn')
            page.wait_for_timeout(900)
            st = modal_state(page)
            ok('PC 모달 폭 520', 480 <= st['modalPx'] <= 560, st['modalPx'])
            ok('PC 가로 스크롤 없음', st['docOverflowX'] <= 0, st['docOverflowX'])
            page.screenshot(path=os.path.join(OUT, 'pc1440_attendance_modal.png'), full_page=False)

            ok('콘솔/페이지 오류 0', len(ERRORS) == 0, ERRORS[:5])
            b.close()
    finally:
        srv.terminate()

    passed = sum(1 for _, c, _ in RESULTS if c)
    print('\n== RESULT: %d/%d passed ==' % (passed, len(RESULTS)))
    if ERRORS:
        print('ERRORS:', ERRORS[:10])
    sys.exit(0 if passed == len(RESULTS) else 1)


if __name__ == '__main__':
    main()
