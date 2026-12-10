#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v4.9.1 배포 후 — 테스트 판 설명서·배너·이용안내의 '5분' 문구 라이브 실검증."""
import asyncio
import os
import re

from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "shots_v491")
os.makedirs(OUT, exist_ok=True)
BOARD = "fc6745a3-8a41-4d23-8649-4d55df35633e"


async def main():
    errors = []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])
        pg = await b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        pg.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
        pg.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)
        await pg.goto(f"https://kujiking.co.kr/?board={BOARD}", wait_until="networkidle")
        await pg.wait_for_timeout(2500)
        ver = await pg.evaluate("document.getElementById('protoTag') && document.getElementById('protoTag').textContent")
        txt = await pg.evaluate("document.body.innerText")
        print("live version:", ver)
        print("3분 등장:", len(re.findall("3분", txt)))
        for m in re.finditer("3분", txt):
            print("   3분 ctx:", txt[max(0, m.start() - 60):m.end() + 60].replace("\n", " | "))
        print("5분 등장:", len(re.findall("5분", txt)))
        for m in re.finditer("5분", txt):
            print("   5분 ctx:", txt[max(0, m.start() - 70):m.end() + 70].replace("\n", " | "))
        await pg.screenshot(path=f"{OUT}/live_board_390_top.png")
        # 설명서 영역까지 스크롤
        await pg.evaluate("window.scrollTo(0, document.body.scrollHeight * 0.45)")
        await pg.wait_for_timeout(800)
        await pg.screenshot(path=f"{OUT}/live_board_390_desc.png")
        await pg.evaluate("window.scrollTo(0, document.body.scrollHeight * 0.75)")
        await pg.wait_for_timeout(800)
        await pg.screenshot(path=f"{OUT}/live_board_390_notes.png")
        # PC
        pg2 = await b.new_page(viewport={"width": 1440, "height": 900})
        await pg2.goto(f"https://kujiking.co.kr/?board={BOARD}", wait_until="networkidle")
        await pg2.wait_for_timeout(2000)
        await pg2.screenshot(path=f"{OUT}/live_board_pc1440.png", full_page=True)
        await b.close()
    print("JS errors:", len(errors))
    for e in errors[:8]:
        print("  ", e[:200])


asyncio.run(main())
