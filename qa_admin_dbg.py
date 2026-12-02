import asyncio, json, os, sys
sys.path.insert(0, '/workspace/work/pwlibs/lib')
from playwright.async_api import async_playwright
LIBS=('/workspace/work/kuji-ppt/libs/root/usr/lib/x86_64-linux-gnu:/workspace/work/kuji-ppt/libs/root/lib/x86_64-linux-gnu')
BENV=dict(os.environ, LD_LIBRARY_PATH=os.environ.get('LD_LIBRARY_PATH','')+':'+LIBS)
sess=json.load(open('/workspace/work/kjpay_test/admin_session.json'))
sess={'access_token':sess['access_token'],'token_type':'bearer','expires_in':sess.get('expires_in',3600),
      'expires_at':sess.get('expires_at'),'refresh_token':sess['refresh_token'],'user':sess['user']}
async def main():
    async with async_playwright() as pw:
        b=await pw.chromium.launch(args=['--no-sandbox'], env=BENV)
        c=await b.new_context(viewport={'width':390,'height':844}, is_mobile=True)
        await c.add_init_script("localStorage.setItem('sb-ptqonefsjhusyuofgius-auth-token', %s);" % json.dumps(json.dumps(sess, ensure_ascii=False)))
        p=await c.new_page()
        logs=[]; reqs=[]
        p.on('console', lambda m: logs.append(m.type+': '+m.text[:200]))
        p.on('requestfailed', lambda r: reqs.append('FAIL '+r.url[:120]+' '+(r.failure or '')))
        p.on('response', lambda r: reqs.append('%s %s' % (r.status, r.url[:120])) if '/rest/v1/kj_payments' in r.url else None)
        await p.goto('https://kujiking.co.kr/#/admin', wait_until='networkidle', timeout=60000)
        await p.wait_for_timeout(8000)
        t=await p.query_selector('[data-admin-tab="cardpay"]')
        if t: await t.click()
        await p.wait_for_timeout(8000)
        info=await p.evaluate("""() => ({
          err: (document.querySelector('#cpError')||{}).textContent||'',
          errHidden: (document.querySelector('#cpError')||{}).hidden,
          badge: (document.querySelector('#cpCountBadge')||{}).textContent,
          cards: document.querySelectorAll('#cpList .cp-card').length,
          stats: (document.querySelector('#cpStats')||{}).innerText||'',
          foot: (document.querySelector('#cpFootNote')||{}).textContent||'',
          session: (window.KUJIKING_SESSION||null) ? 'x' : 'n/a'
        })""")
        print(json.dumps(info, ensure_ascii=False, indent=1))
        print("LOGS:", json.dumps(logs[:20], ensure_ascii=False, indent=1))
        print("REQS:", json.dumps(reqs[:20], ensure_ascii=False, indent=1))
        await p.screenshot(path='/workspace/work/kujiking-pcfix/qa4583/admin_dbg.png', full_page=True)
        await c.close(); await b.close()
asyncio.run(main())
