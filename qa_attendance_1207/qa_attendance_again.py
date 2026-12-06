#!/usr/bin/env python3
"""v4.6.82 로컬 QA 2 — '한번더' 당첨 상태 UI (데모 모드)

오늘 1회차가 '한번더'였던 상태를 심어 두고(서버가 주는 상태와 같은 모양),
· 모달이 '한 번 더!'와 [한 번 더 돌리기] 버튼을 보여 주는지
· 그 버튼으로 실제 한 번 더 돌아가고, 끝나면 오늘 완료로 잠기는지
· 오늘 기록 칩에 '한번더'가 남는지
를 확인한다.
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
SITE = '/tmp/kj_qa_attendance2'
STATE_KEY = 'kujiking.state.v2'
PORT = 8814

ERRORS = []
RESULTS = []


def ok(name, cond, detail=''):
    RESULTS.append((name, bool(cond), detail))
    print(('  OK   ' if cond else '  FAIL ') + name + (('  — ' + str(detail)) if detail and not cond else ''))


def prepare_site():
    shutil.rmtree(SITE, ignore_errors=True)
    shutil.copytree(REPO, SITE, ignore=shutil.ignore_patterns('.git', 'backups', 'qa_*', 'evidence_*'))
    cfg = os.path.join(SITE, 'assets', 'config.js')
    src = open(cfg, encoding='utf-8').read()
    open(cfg, 'w', encoding='utf-8').write(src.replace('FORCE_DEMO: false', 'FORCE_DEMO: true'))


def state(page):
    return page.evaluate("""() => {
      const q = s => document.querySelector(s);
      return {
        state: (q('#attState') || {}).textContent || '',
        btnText: (q('#attSpinBtn') || {}).textContent || '',
        btnDisabled: q('#attSpinBtn') ? q('#attSpinBtn').disabled : null,
        today: (q('#attToday') || {}).innerText || '',
        result: q('#attResult') ? q('#attResult').innerText.replace(/\\n/g, ' | ') : ''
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
            page.evaluate("""() => { const p = document.getElementById('snsPopup'); if (p) p.hidden = true; }""")

            page.locator('[data-action="open-auth"]:visible').first.click()
            page.wait_for_timeout(500)
            page.fill('form[data-form="login"] input[name="email"]', 'demo@kujiking.co.kr')
            page.fill('form[data-form="login"] input[name="password"]', 'demo1234')
            page.click('form[data-form="login"] button[type="submit"]')
            page.wait_for_timeout(1600)

            # 오늘 1회차 '한번더' 상태를 심는다 (서버 응답과 같은 모양)
            page.evaluate("""() => {
              const K = '%s';
              const st = JSON.parse(localStorage.getItem(K));
              const uid = st.session.userId;
              const now = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
              st.attendance = (st.attendance || []).filter(r => !(r.userId === uid && r.date === now));
              st.attendance.push({ id: 'attqa1', userId: uid, date: now, seq: 1, kind: 'again', points: 0,
                                   segment: 5, at: new Date().toISOString() });
              localStorage.setItem(K, JSON.stringify(st));
            }""" % STATE_KEY)
            page.reload(wait_until='networkidle')
            page.wait_for_timeout(1500)
            page.evaluate("""() => { const p = document.getElementById('snsPopup'); if (p) p.hidden = true; }""")
            page.click('.att-hero-btn')
            page.wait_for_timeout(900)

            s = state(page)
            ok('한번더 뒤 추가 기회 안내', '한 번 더' in s['state'], s['state'])
            ok('버튼 문구 한 번 더 돌리기', '한 번 더 돌리기' in s['btnText'] and s['btnDisabled'] is False,
               (s['btnText'], s['btnDisabled']))
            ok('오늘 기록에 한번더 칩', '한번더' in s['today'], s['today'])
            page.screenshot(path=os.path.join(OUT, 'm390_attendance_again_ready.png'), full_page=True)

            page.click('#attSpinBtn')
            page.wait_for_timeout(5200)
            s = state(page)
            ok('추가 회전 결과 표시', s['result'] != '', s['result'])
            page.screenshot(path=os.path.join(OUT, 'm390_attendance_again_result.png'), full_page=True)

            # 포인트가 나올 때까지(최대 6회) 더 돌려 오늘 완료까지
            guard = 0
            while guard < 6:
                s = state(page)
                if s['btnDisabled']:
                    break
                page.click('#attSpinBtn')
                page.wait_for_timeout(5200)
                guard += 1
            s = state(page)
            ok('결국 오늘 완료로 잠김', '오늘 출석 완료' in s['state'] and s['btnDisabled'] is True,
               (s['state'], s['btnText']))
            ok('오늘 기록에 회차 누적', '2회차' in s['today'] or '3회차' in s['today'] or '4회차' in s['today'] or
               '5회차' in s['today'] or '6회차' in s['today'], s['today'])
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
