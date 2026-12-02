#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""쿠지킹 v4.5.83 라이브 검수
1) 홈(모바일 390 / PC 1280): 첫 카드가 우사기 판인지, 인형·마코/피규어 헤더가 박스 가운데인지
2) 판 상세(390): 히어로 '남은 N/M장 (x%)' 한 줄 유지
"""
import asyncio
import json
import os
import sys

sys.path.insert(0, '/workspace/work/pwlibs/lib')
from playwright.async_api import async_playwright  # noqa: E402

OUT = '/workspace/work/kujiking-pcfix/qa4583'
os.makedirs(OUT, exist_ok=True)
BASE = 'https://kujiking.co.kr/'
USAGI_ID = 'f493737d-e3a1-405c-9aec-e4a8a31b1015'
LIBS = ('/workspace/work/kuji-ppt/libs/root/usr/lib/x86_64-linux-gnu:'
        '/workspace/work/kuji-ppt/libs/root/lib/x86_64-linux-gnu')
BENV = dict(os.environ, LD_LIBRARY_PATH=os.environ.get('LD_LIBRARY_PATH', '') + ':' + LIBS)


async def shot(page, name):
    p = os.path.join(OUT, name)
    await page.screenshot(path=p, full_page=False)
    return p


async def main():
    out = {}
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=['--no-sandbox'], env=BENV)
        # ── 모바일 390 ──
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True,
                                  user_agent=('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) '
                                              'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'))
        page = await ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        await page.goto(BASE, wait_until='networkidle', timeout=60000)
        await page.wait_for_timeout(2500)
        # 첫 카드
        first = await page.evaluate("""() => {
            const a = document.querySelector('.board-list .board-card, .board-list .mini-card, .board-list article');
            const cards = [...document.querySelectorAll('.board-list a[href*="#/board/"]')];
            return {hrefs: cards.slice(0,4).map(c=>c.getAttribute('href')), text: (a&&a.innerText||'').slice(0,120)};
        }""")
        out['mobile_first_cards'] = first
        out['mobile_home_shot'] = await shot(page, 'home_390.png')

        # 인형·마코 / 피규어 헤더 가운데
        out['m2_headers_mobile'] = await page.evaluate("""() => {
            return [...document.querySelectorAll('.m2-col-head')].map(h => {
                const b = h.querySelector('b'); const hr = h.getBoundingClientRect(); const br = b.getBoundingClientRect();
                return {label: b.textContent.trim(), headCenter: +(hr.x+hr.width/2).toFixed(1),
                        labelCenter: +(br.x+br.width/2).toFixed(1), diff: +Math.abs((hr.x+hr.width/2)-(br.x+br.width/2)).toFixed(1),
                        count: (h.querySelector('.m2-count')||{}).textContent};
            });
        }""")

        # 판 상세 — 우사기
        await page.goto(BASE + '#/board/' + USAGI_ID, wait_until='networkidle', timeout=60000)
        await page.wait_for_timeout(2500)
        out['hero_mobile'] = await page.evaluate("""() => {
            const el = document.querySelector('.board-hero.is-clean .clean-left');
            if (!el) return null;
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            const kids = [...el.querySelectorAll(':scope > b, :scope > span, :scope > em')].map(k => k.getBoundingClientRect().top);
            return {text: el.innerText.replace(/\\n/g,' '), width: +r.width.toFixed(1), height: +r.height.toFixed(1),
                    whiteSpace: cs.whiteSpace, fontSize: cs.fontSize,
                    lines: new Set(kids.map(t=>Math.round(t))).size,
                    leftPct: (el.querySelector('[data-live="leftpct"]')||{}).textContent,
                    left: (el.querySelector('[data-live="left"]')||{}).textContent};
        }""")
        out['hero_mobile_shot'] = await shot(page, 'board_390.png')

        # 판 전환 바 (열린 판이 2개 이상일 때)
        out['switch_bar_mobile'] = await page.evaluate("""() => {
            const box = document.querySelector('#boardSwitch');
            if (!box || box.hidden) return [];
            return [...box.querySelectorAll('a')].map(a => a.getAttribute('data-board'));
        }""")
        out['pageerrors_mobile'] = errs
        await ctx.close()

        # ── PC 1280 ──
        ctx2 = await b.new_context(viewport={'width': 1280, 'height': 900})
        page2 = await ctx2.new_page()
        errs2 = []
        page2.on('pageerror', lambda e: errs2.append(str(e)))
        await page2.goto(BASE, wait_until='networkidle', timeout=60000)
        await page2.wait_for_timeout(2500)
        out['m2_headers_pc'] = await page2.evaluate("""() => {
            return [...document.querySelectorAll('.m2-col-head')].map(h => {
                const b = h.querySelector('b'); const hr = h.getBoundingClientRect(); const br = b.getBoundingClientRect();
                return {label: b.textContent.trim(), diff: +Math.abs((hr.x+hr.width/2)-(br.x+br.width/2)).toFixed(1),
                        justifyContent: getComputedStyle(h).justifyContent, textAlign: getComputedStyle(h).textAlign,
                        countRight: +Math.abs(hr.right - (h.querySelector('.m2-count')||{getBoundingClientRect:()=>({right:hr.right})}).getBoundingClientRect().right).toFixed(1)};
            });
        }""")
        out['pc_home_shot'] = await shot(page2, 'home_1280.png')
        out['pc_first_cards'] = await page2.evaluate("""() => [...document.querySelectorAll('.board-list a[href*="#/board/"]')].slice(0,4).map(c=>c.getAttribute('href'))""")
        out['pageerrors_pc'] = errs2
        await ctx2.close()
        await b.close()

    print(json.dumps(out, ensure_ascii=False, indent=1))
    open(os.path.join(OUT, 'result.json'), 'w', encoding='utf-8').write(json.dumps(out, ensure_ascii=False, indent=1))


asyncio.run(main())
