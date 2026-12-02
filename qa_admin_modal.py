import asyncio, json, os, sys
sys.path.insert(0, '/workspace/work/pwlibs/lib')
from playwright.async_api import async_playwright
LIBS=('/workspace/work/kuji-ppt/libs/root/usr/lib/x86_64-linux-gnu:/workspace/work/kuji-ppt/libs/root/lib/x86_64-linux-gnu')
BENV=dict(os.environ, LD_LIBRARY_PATH=os.environ.get('LD_LIBRARY_PATH','')+':'+LIBS)
s=json.load(open('/workspace/work/kjpay_test/admin_session.json'))
sess={'access_token':s['access_token'],'token_type':'bearer','expires_in':s.get('expires_in',3600),
      'expires_at':s.get('expires_at'),'refresh_token':s['refresh_token'],'user':s['user']}
async def main():
    async with async_playwright() as pw:
        b=await pw.chromium.launch(args=['--no-sandbox'], env=BENV)
        c=await b.new_context(viewport={'width':390,'height':844}, is_mobile=True)
        await c.add_init_script("localStorage.setItem('sb-ptqonefsjhusyuofgius-auth-token', %s);" % json.dumps(json.dumps(sess, ensure_ascii=False)))
        p=await c.new_page()
        await p.goto('https://kujiking.co.kr/#/admin', wait_until='networkidle', timeout=60000)
        await p.wait_for_timeout(6000)
        t=await p.query_selector('[data-admin-tab="cardpay"]')
        if t: await t.click()
        await p.wait_for_timeout(9000)
        btn=await p.query_selector('[data-action="cardpay-cancel"]')
        print("cancel buttons:", len(await p.query_selector_all('[data-action="cardpay-cancel"]')))
        if btn:
            await btn.click()
            await p.wait_for_timeout(1200)
            txt=await p.evaluate("() => { const d=document.querySelector('#modalRoot .modal, #modal, [role=dialog]'); return d?d.innerText:''; }")
            print("MODAL:\n"+txt)
            await p.screenshot(path='/workspace/work/kujiking-pcfix/qa4583/admin_cancel_modal_390.png')
            no=await p.query_selector('[data-action="confirm-no"]')
            if no:
                await no.click(); await p.wait_for_timeout(800)
                print("closed:", await p.evaluate("() => !document.querySelector('[data-action=\"confirm-yes\"]')"))
        st=await p.evaluate("() => (document.querySelector('#cpStats')||{}).innerText")
        print("STATS AFTER:", st)
        await c.close(); await b.close()
asyncio.run(main())
