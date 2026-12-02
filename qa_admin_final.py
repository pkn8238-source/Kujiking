import asyncio, json, os, sys
sys.path.insert(0, '/workspace/work/pwlibs/lib')
from playwright.async_api import async_playwright
LIBS=('/workspace/work/kuji-ppt/libs/root/usr/lib/x86_64-linux-gnu:/workspace/work/kuji-ppt/libs/root/lib/x86_64-linux-gnu')
BENV=dict(os.environ, LD_LIBRARY_PATH=os.environ.get('LD_LIBRARY_PATH','')+':'+LIBS)
s=json.load(open('/workspace/work/kjpay_test/admin_session.json'))
sess={'access_token':s['access_token'],'token_type':'bearer','expires_in':s.get('expires_in',3600),
      'expires_at':s.get('expires_at'),'refresh_token':s['refresh_token'],'user':s['user']}
async def main():
    out={}
    async with async_playwright() as pw:
        b=await pw.chromium.launch(args=['--no-sandbox'], env=BENV)
        c=await b.new_context(viewport={'width':390,'height':844}, is_mobile=True)
        await c.add_init_script("localStorage.setItem('sb-ptqonefsjhusyuofgius-auth-token', %s);" % json.dumps(json.dumps(sess, ensure_ascii=False)))
        p=await c.new_page(); errs=[]
        p.on('pageerror', lambda e: errs.append(str(e)))
        await p.goto('https://kujiking.co.kr/#/admin', wait_until='networkidle', timeout=60000)
        await p.wait_for_timeout(6000)
        t=await p.query_selector('[data-admin-tab="cardpay"]')
        if t: await t.click()
        await p.wait_for_timeout(10000)
        out['version']=await p.evaluate("() => (document.querySelector('.site-version, footer')||{}).textContent ? (document.body.innerText.match(/v4\\.5\\.\\d+/)||[''])[0] : ''")
        out['stats']=await p.evaluate("() => (document.querySelector('#cpStats')||{}).innerText||''")
        out['cards']=await p.evaluate("""() => [...document.querySelectorAll('#cpList .cp-card')].map(c=>({
          status:(c.querySelector('.cp-status')||{}).textContent,
          who:(c.querySelector('.cp-who b')||{}).textContent,
          amount:(c.querySelector('.cp-nums strong, .cp-nums s')||{}).textContent,
          struck: !!c.querySelector('.cp-nums s.cp-amt-cancelled'),
          coupon:(c.querySelector('.cp-coupon-line')||{}).innerText||'',
          warn: !!c.querySelector('.cp-warn'),
          cancelBtn: !!(c.querySelector('[data-action="cardpay-cancel"]')),
          note:(c.querySelector('.cp-act-note')||{}).textContent||''}))""")
        out['errs']=errs
        await p.screenshot(path='/workspace/work/kujiking-pcfix/qa4583/admin_final_390.png', full_page=True)
        # 모달
        btn=await p.query_selector('[data-action="cardpay-cancel"]')
        if btn:
            await btn.click(); await p.wait_for_timeout(1000)
            out['modal']=await p.evaluate("""() => { const y=document.querySelector('[data-action="confirm-yes"]'); const box=y?y.closest('div,section,article'):null; return box?box.innerText:''; }""")
            await p.screenshot(path='/workspace/work/kujiking-pcfix/qa4583/admin_final_modal.png')
            no=await p.query_selector('[data-action="confirm-no"]')
            if no: await no.click()
        print(json.dumps(out, ensure_ascii=False, indent=1))
        open('/workspace/work/kujiking-pcfix/qa4583/result_admin_final.json','w',encoding='utf-8').write(json.dumps(out, ensure_ascii=False, indent=1))
        await c.close(); await b.close()
asyncio.run(main())
