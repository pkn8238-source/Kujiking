#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""쿠지킹 v4.5.83 — 관리자 💳 카드결제·쿠폰 탭 라이브 검수
관리자 세션을 서버에서 발급(generate_link)해 localStorage 에 넣고 화면을 그대로 본다.
결제 취소는 누르지 않는다(확인 모달까지만 열고 '그만두기').
"""
import asyncio
import json
import os
import sys
import urllib.request
import ssl

sys.path.insert(0, '/workspace/work/pwlibs/lib')
from playwright.async_api import async_playwright  # noqa: E402

OUT = '/workspace/work/kujiking-pcfix/qa4583'
os.makedirs(OUT, exist_ok=True)
LIBS = ('/workspace/work/kuji-ppt/libs/root/usr/lib/x86_64-linux-gnu:'
        '/workspace/work/kuji-ppt/libs/root/lib/x86_64-linux-gnu')
BENV = dict(os.environ, LD_LIBRARY_PATH=os.environ.get('LD_LIBRARY_PATH', '') + ':' + LIBS)
REF = 'ptqonefsjhusyuofgius'

key = json.load(open('/workspace/work/kujiking-auto-code/.supabase_service_key.json'))
URL = key['url'].rstrip('/')
SVC = key['service_role_key']
ctxs = ssl.create_default_context()
ctxs.check_hostname = False
ctxs.verify_mode = ssl.CERT_NONE


def post(path, body):
    h = {'apikey': SVC, 'Authorization': 'Bearer ' + SVC, 'Content-Type': 'application/json'}
    r = urllib.request.Request(URL + path, data=json.dumps(body).encode(), headers=h, method='POST')
    with urllib.request.urlopen(r, timeout=25, context=ctxs) as res:
        return json.loads(res.read().decode())


def admin_session():
    d1 = post('/auth/v1/admin/generate_link', {'type': 'magiclink', 'email': 'nowon7607@naver.com'})
    d2 = post('/auth/v1/verify', {'type': 'magiclink', 'token_hash': d1['hashed_token']})
    return {
        'access_token': d2['access_token'],
        'token_type': 'bearer',
        'expires_in': d2.get('expires_in', 3600),
        'expires_at': d2.get('expires_at'),
        'refresh_token': d2['refresh_token'],
        'user': d2['user'],
    }


async def main():
    sess = admin_session()
    out = {}
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=['--no-sandbox'], env=BENV)
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
        await ctx.add_init_script("""
          try {
            localStorage.setItem('sb-%s-auth-token', %s);
          } catch (e) {}
        """ % (REF, json.dumps(json.dumps(sess), ensure_ascii=False)))
        page = await ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        await page.goto('https://kujiking.co.kr/#/admin', wait_until='networkidle', timeout=60000)
        await page.wait_for_timeout(3500)

        out['logged_in_as'] = await page.evaluate("() => { const el=document.querySelector('#myAccountEmail'); return el?el.textContent.trim():''; }")
        out['admin_tab_present'] = await page.evaluate("() => !!document.querySelector('[data-admin-tab=\"cardpay\"]')")
        # 카드결제·쿠폰 탭
        tab = await page.query_selector('[data-admin-tab="cardpay"]')
        if tab:
            await tab.click()
            await page.wait_for_timeout(3000)
        out['stats_text'] = await page.evaluate("() => (document.querySelector('#cpStats')||{}).innerText || ''")
        out['all_note'] = await page.evaluate("() => (document.querySelector('#cpAllNote')||{}).innerText || ''")
        out['cards'] = await page.evaluate("""() => [...document.querySelectorAll('#cpList .cp-card')].slice(0,40).map(c => ({
            status: (c.querySelector('.cp-status')||{}).textContent,
            who: (c.querySelector('.cp-who b')||{}).textContent,
            amount: (c.querySelector('.cp-nums strong, .cp-nums s')||{}).textContent,
            struck: !!c.querySelector('.cp-nums s.cp-amt-cancelled'),
            cancelBtn: !!(c.querySelector('[data-action="cardpay-cancel"]')),
            note: (c.querySelector('.cp-act-note')||{}).textContent || '',
            pid: (c.querySelector('.cp-pid span')||{}).textContent
        }))""")
        out['shot_list'] = os.path.join(OUT, 'admin_cardpay_390.png')
        await page.screenshot(path=out['shot_list'])

        # 결제완료 카드의 취소 버튼 → 확인 모달 (실행하지 않음)
        btn = await page.query_selector('[data-action="cardpay-cancel"]')
        if btn:
            await btn.click()
            await page.wait_for_timeout(900)
            out['modal'] = await page.evaluate("() => { const d=document.querySelector('.modal, [role=dialog]'); return d?d.innerText.slice(0,400):''; }")
            out['shot_modal'] = os.path.join(OUT, 'admin_cancel_modal_390.png')
            await page.screenshot(path=out['shot_modal'])
            no = await page.query_selector('[data-action="confirm-no"]')
            if no:
                await no.click()
                await page.wait_for_timeout(600)
                out['modal_closed'] = await page.evaluate("() => !document.querySelector('[data-action=\"confirm-yes\"]')")
        out['pageerrors'] = errs
        # 결제 상태는 그대로인지
        out['pid_list'] = [c['pid'] for c in out['cards']][:5]
        await ctx.close()
        await b.close()
    print(json.dumps(out, ensure_ascii=False, indent=1))
    open(os.path.join(OUT, 'result_admin.json'), 'w', encoding='utf-8').write(json.dumps(out, ensure_ascii=False, indent=1))


asyncio.run(main())
