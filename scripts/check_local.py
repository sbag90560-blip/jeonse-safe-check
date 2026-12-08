"""로컬 프리뷰에서 화면 흐름과 계산 결과를 확인한다."""
import asyncio
import sys
from pathlib import Path

from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173/jeonse-safe-check/"
OUT = Path("/workspace/browser")
OUT.mkdir(parents=True, exist_ok=True)


async def run():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        errors = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))

        await page.goto(BASE, wait_until="networkidle")
        await page.screenshot(path=str(OUT / "jeonse-dev-01-input.png"))

        # 안전 케이스: 빌라, 공시가격 2억, 보증금 1억 5천, 근저당 없음
        await page.fill("#address", "구리시 수택동 OO빌라 302호")
        await page.get_by_role("button", name="다음").click()
        await page.get_by_role("button", name="2억", exact=True).click()
        await page.screenshot(path=str(OUT / "jeonse-dev-02-price.png"))
        await page.get_by_role("button", name="다음").click()
        await page.get_by_role("button", name="1억 5,000", exact=True).click()
        await page.get_by_role("button", name="다음").click()
        await page.screenshot(path=str(OUT / "jeonse-dev-03-mortgage.png"))
        await page.get_by_role("button", name="안전 판독하기").click()
        await page.wait_for_timeout(600)
        await page.screenshot(path=str(OUT / "jeonse-dev-04-safe.png"), full_page=True)
        text = await page.inner_text(".grade-card")
        print("=== SAFE CARD ===")
        print(text)

        # 위험 케이스: 아파트, 시세 3억, 보증금 2억 7천, 근저당 3천
        await page.get_by_role("button", name="처음부터").click()
        await page.get_by_role("radio", name="아파트").click()
        await page.fill("#address", "남양주시 별내동 OO아파트 101동")
        await page.get_by_role("button", name="다음").click()
        await page.get_by_role("radio", name="매매시세").click()
        await page.get_by_role("button", name="3억", exact=True).click()
        await page.get_by_role("button", name="다음").click()
        await page.locator(".amount-input").fill("27000")
        await page.get_by_role("button", name="다음").click()
        await page.get_by_role("button", name="3,000", exact=True).click()
        await page.get_by_role("button", name="안전 판독하기").click()
        await page.wait_for_timeout(600)
        await page.screenshot(path=str(OUT / "jeonse-dev-05-danger.png"), full_page=True)
        text = await page.inner_text(".grade-card")
        print("=== DANGER CARD ===")
        print(text)
        checks = await page.inner_text(".check-list")
        print("=== CHECKS ===")
        print(checks)

        # 복사 버튼
        await page.get_by_role("button", name="전체 복사").click()
        await page.wait_for_timeout(400)
        print("TOAST:", await page.inner_text(".toast") if await page.locator(".toast").count() else "none")
        clip = await page.evaluate("navigator.clipboard.readText().catch(() => 'no-clipboard')")
        print("CLIPBOARD HEAD:", str(clip)[:160])

        print("=== CONSOLE ERRORS ===")
        print(errors or "none")
        await browser.close()


asyncio.run(run())
