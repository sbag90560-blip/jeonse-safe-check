"""2단계 화면의 나머지 상태를 확인한다.

  A) 주소를 안 넣고 2단계로 오면: 참고 목록 없이 「직접 확인하기」만 (없는 목록 안 만든다)
  B) 집값 기준을 매매시세로 바꾸면: 공시가격 출처 줄이 사라진다
  C) 금액을 직접 고치면: 출처 줄이 사라진다

사용법: python3 scripts/verify_step2_states.py [BASE_URL] [OUT_DIR] [PREFIX]
"""
import asyncio
import sys
from pathlib import Path

from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "https://sbag90560-blip.github.io/jeonse-safe-check/"
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else "/workspace/jeonse-screenshots")
PREFIX = sys.argv[3] if len(sys.argv) > 3 else "state"


async def text_of(page, selector: str) -> str:
    loc = page.locator(selector)
    if await loc.count() == 0:
        return ""
    return (await loc.first.inner_text()).replace("\n", " | ")


async def pick_address(page, query: str = "잠실엘스") -> str | None:
    await page.get_by_role("button", name="주소 검색").click()
    await page.wait_for_timeout(2600)
    frames = [f for f in page.frames if "postcode" in f.url]
    if not frames:
        return None
    frame = frames[-1]
    search = frame.locator('input[type="text"]').first
    await search.fill(query)
    await search.press("Enter")
    await page.wait_for_timeout(2600)
    items = frame.locator("li")
    if await items.count() == 0:
        return None
    await items.first.click()
    await page.wait_for_timeout(1500)
    return await page.locator("#address").input_value()


async def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        ctx = await browser.new_context(viewport={"width": 430, "height": 932}, device_scale_factor=2)

        # A) 주소 없이 2단계
        page = await ctx.new_page()
        await page.goto(f"{BASE}?v=state-a", wait_until="networkidle")
        await page.get_by_role("button", name="다음").click()
        await page.wait_for_timeout(800)
        print("A) 주소 없이 2단계")
        print("   금액 안내:", await text_of(page, ".amount-readback"))
        print("   참고 토글 수:", await page.locator(".ref-toggle").count())
        print("   직접 확인하기:", "있음" if await page.locator(".linkbar").count() else "없음")
        print("   출처 줄:", await text_of(page, ".price-source") or "(없음)")
        await page.screenshot(path=str(OUT / f"{PREFIX}-a-noaddr.png"), full_page=True)
        await page.close()

        # B·C) 주소 있는 2단계
        page = await ctx.new_page()
        await page.goto(f"{BASE}?v=state-b", wait_until="networkidle")
        await pick_address(page)
        await page.wait_for_timeout(4000)
        await page.get_by_role("button", name="다음").click()
        await page.wait_for_timeout(1200)
        print("B) 출처 줄(자동):", await text_of(page, ".price-source") or "(없음)")
        await page.get_by_role("radio", name="매매시세").click()
        await page.wait_for_timeout(400)
        print("   매매시세로 바꾼 뒤 출처 줄:", await text_of(page, ".price-source") or "(없음)")
        print("   기준:", await text_of(page, '.segmented button[aria-checked="true"]'))
        await page.screenshot(path=str(OUT / f"{PREFIX}-b-market.png"), full_page=True)

        await page.get_by_role("radio", name="공시가격").click()
        await page.wait_for_timeout(300)
        await page.locator(".amount-input").first.fill("50000")
        await page.wait_for_timeout(400)
        print("C) 직접 입력 뒤 출처 줄:", await text_of(page, ".price-source") or "(없음)")
        print("   금액:", await page.locator(".amount-input").first.input_value())
        await page.screenshot(path=str(OUT / f"{PREFIX}-c-manual.png"), full_page=True)

        await browser.close()
    return 0


sys.exit(asyncio.run(main()))
