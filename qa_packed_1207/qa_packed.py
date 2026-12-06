#!/usr/bin/env python3
"""v4.6.81 로컬 QA — 관리자 배송·출고 '택배 포장 완료' 체크 + 실시간 당첨 P상 제외 (데모 모드)

· 데모 모드 사본을 localhost 로 띄워 index.html 을 연다 (운영 DB 손대지 않음)
· 콘솔/페이지 오류 0 확인
· 데모 계정(demo@kujiking.co.kr / demo1234) 로그인 → isAdmin 부여 → 새로고침
· [관리자] → 배송·출고 탭: 체크박스 렌더 · 클릭 체크 · 새로고침 뒤 유지 · 해제
· 홈 '쿠지 실시간 당첨' 줄에 P상이 없는지 (isRealWinOpen 필터)
· 스크린샷: qa_packed_1207/*.png
"""
import os
import shutil
import subprocess
import sys
import time

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
OUT = HERE
SITE = '/tmp/kj_qa_packed'
STATE_KEY = 'kujiking.state.v2'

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


def main():
    prepare_site()
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8811', '--bind', '127.0.0.1'],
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

            page.goto('http://127.0.0.1:8811/index.html', wait_until='networkidle')
            page.wait_for_timeout(1200)
            page.evaluate("() => localStorage.setItem('kuji_popup_sns_review_hide_until', String(Date.now() + 86400000))")
            page.reload(wait_until='networkidle')
            page.wait_for_timeout(1500)

            # 0) 이벤트 팝업·배너 닫기 (테스트 화면에서만 숨깁니다)
            page.evaluate("""() => {
              const p = document.getElementById('snsPopup');
              if (p) { p.hidden = true; p.setAttribute('aria-hidden', 'true'); }
            }""")
            page.wait_for_timeout(300)            # 1) 로그인 (데모)
            btn = page.locator('[data-action="open-auth"]:visible').first
            ok('로그인 버튼 있음', btn.count() > 0)
            if btn.count() > 0:
                btn.click()
                page.wait_for_timeout(500)
            email = page.query_selector('form[data-form="login"] input[name="email"]')
            pw = page.query_selector('form[data-form="login"] input[name="password"]')
            ok('로그인 폼 열림', bool(email and pw))
            if email and pw:
                email.fill('demo@kujiking.co.kr')
                pw.fill('demo1234')
                page.click('form[data-form="login"] button[type="submit"]')
                page.wait_for_timeout(1500)
            me = page.evaluate("() => { const st = JSON.parse(localStorage.getItem('%s')); return st && st.session ? st.session.userId : null; }" % STATE_KEY)
            ok('데모 로그인 세션', bool(me), me)

            # 2) 테스트 사본에서만 관리자로 승격
            page.evaluate("""() => {
              const st = JSON.parse(localStorage.getItem('%s'));
              (st.users || []).forEach(u => { if (u.id === st.session.userId) u.isAdmin = true; });
              localStorage.setItem('%s', JSON.stringify(st));
            }""" % (STATE_KEY, STATE_KEY))
            page.reload(wait_until='networkidle')
            page.wait_for_timeout(1500)

            # 3) 관리자 → 배송·출고 탭
            page.goto('http://127.0.0.1:8811/index.html#/admin', wait_until='networkidle')
            page.wait_for_timeout(1800)
            tab = page.query_selector('[data-admin-tab="shipping"]')
            ok('배송·출고 탭 있음', tab is not None)
            if tab:
                tab.click()
                page.wait_for_timeout(1000)
            cards = page.query_selector_all('.delivery-card')
            checks = page.query_selector_all('.pack-check')
            ok('배송 카드 렌더', len(cards) >= 1, len(cards))
            ok('포장 체크가 카드마다 있음', len(checks) == len(cards), '%d cards / %d checks' % (len(cards), len(checks)))
            page.screenshot(path=os.path.join(OUT, 'm390_admin_delivery_packed_off.png'), full_page=True)

            if checks:
                box = checks[0]
                box.click()
                page.wait_for_timeout(700)
                on = page.evaluate("""() => {
                  const c = document.querySelector('.pack-check');
                  return {cls: c.className, text: c.innerText,
                          headBadge: document.querySelectorAll('.delivery-head-line .pack-badge').length,
                          badgeText: (document.querySelector('.delivery-head-line .pack-badge') || {}).textContent || ''};
                }""")
                ok('체크하면 is-on', 'is-on' in on['cls'], on)
                ok('포장 시각 표시', '포장됨' in on['text'], on['text'])
                ok('카드 머리 배지 1개', on['headBadge'] == 1, on)
                ok('배지 문구', '포장 완료' in (on['badgeText'] or ''), on['badgeText'])
                page.screenshot(path=os.path.join(OUT, 'm390_admin_delivery_packed_on.png'), full_page=True)

                # 4) 새로고침 뒤 유지
                page.reload(wait_until='networkidle')
                page.wait_for_timeout(1600)
                page.goto('http://127.0.0.1:8811/index.html#/admin', wait_until='networkidle')
                page.wait_for_timeout(1500)
                t2 = page.query_selector('[data-admin-tab="shipping"]')
                if t2:
                    t2.click()
                    page.wait_for_timeout(900)
                persisted = page.evaluate("""() => {
                  const c = document.querySelector('.pack-check');
                  const i = c ? c.querySelector('input[data-pack]') : null;
                  return {checked: i ? i.checked : null, cls: c ? c.className : null,
                          badge: !!document.querySelector('.delivery-head-line .pack-badge')};
                }""")
                ok('새로고침 뒤 체크 유지', persisted['checked'] is True and 'is-on' in (persisted['cls'] or ''), persisted)
                ok('새로고침 뒤 배지 유지', persisted['badge'] is True, persisted)

                # 5) 해제
                box2 = page.query_selector('.pack-check')
                checked_now = page.evaluate("() => { const i=document.querySelector('.pack-check input[data-pack]'); return i ? i.checked : false; }")
                if box2 and checked_now:
                    box2.click()
                    page.wait_for_timeout(700)
                    off = page.evaluate("""() => {
                      const c = document.querySelector('.pack-check');
                      return {cls: c.className, badge: !!document.querySelector('.delivery-head-line .pack-badge')};
                    }""")
                    ok('다시 누르면 해제', 'is-on' not in off['cls'] and not off['badge'], off)

            # 6) 홈 '쿠지 실시간 당첨' — P상 없음 (P상 1건 + 실물 1건을 일부러 넣어 확인)
            page.evaluate("""() => {
              const K = '%s';
              const st = JSON.parse(localStorage.getItem(K));
              const b = (st.boards || []).find(x => x.status === 'open');
              if (b) {
                b.opens = b.opens || [];
                b.opens.unshift({ n: 9991, grade: 'P', at: new Date().toISOString(), name: 'P상테스트', demo: true, last: false });
                b.opens.unshift({ n: 9992, grade: 'C', at: new Date().toISOString(), name: '실물테스트', demo: true, last: false });
              }
              localStorage.setItem(K, JSON.stringify(st));
            }""" % STATE_KEY)
            page.goto('http://127.0.0.1:8811/index.html#/', wait_until='networkidle')
            page.wait_for_timeout(2000)
            ws = page.evaluate("""() => {
              const box = document.getElementById('winnersShowcase');
              const cards = box ? [...box.querySelectorAll('.ws-card')] : [];
              return {
                boxHidden: box ? box.hidden : null,
                sub: box ? ((box.querySelector('.ws-sub') || {}).textContent || '') : '',
                n: cards.length,
                badges: cards.map(c => (c.querySelector('.ws-badge') || {}).textContent || ''),
                titles: cards.map(c => c.getAttribute('title') || '')
              };
            }""")
            ok('실시간 당첨 줄 렌더', ws['n'] >= 1, ws)
            ok('P상은 실시간 당첨에서 제외', all((b or '').strip() != 'P' for b in ws['badges']), ws['badges'])
            ok('P상테스트 안 나옴', not any('P상테스트' in t for t in ws['titles']), [t for t in ws['titles'] if 'P상테스트' in t])
            ok('실시간 당첨 카드에 P 배지 0개', ws['badges'].count('P') == 0, ws['badges'])
            page.screenshot(path=os.path.join(OUT, 'm390_home_winner_strip.png'), full_page=False)

            # 7) OBS 방송 화면 — 실시간 당첨에 P상 없음
            page.goto('http://127.0.0.1:8811/index.html?obs=1#/board', wait_until='networkidle')
            page.wait_for_timeout(2500)
            obs = page.evaluate("""() => {
              const list = document.getElementById('obsWinners');
              if (!list) return {found: false, rows: []};
              return {found: true, rows: [...list.querySelectorAll('li')].map(li => ({
                grade: (li.querySelector('.obs-w-grade') || {}).textContent || '',
                text: li.textContent || ''
              }))};
            }""")
            ok('OBS 실시간 당첨 목록 있음', obs['found'], obs)
            ok('OBS 실시간 당첨에 P상 없음', all((r['grade'] or '').strip() != 'P' for r in obs['rows']),
               [r for r in obs['rows'] if (r['grade'] or '').strip() == 'P'])
            page.screenshot(path=os.path.join(OUT, 'obs_winner_panel.png'), full_page=False)

            ok('콘솔·페이지 오류 없음', not ERRORS, ' / '.join(ERRORS[:4]))
            b.close()
    finally:
        srv.terminate()

    print()
    bad = [r for r in RESULTS if not r[1]]
    if bad:
        print('FAILED %d: %s' % (len(bad), ', '.join(r[0] for r in bad)))
        sys.exit(1)
    print('ALL PASS')


if __name__ == '__main__':
    main()
