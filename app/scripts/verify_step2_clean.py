"""2단계(집값) 화면에서 「공공데이터로 채우기」가 사라지고 참고 목록이 접혀 있는지 확인한다.

라이브 사이트를 진짜 API로 열어서
  1) 주소를 고르면 1단계에서 건축물대장·실거래가·공시가격이 자동으로 불러와지는지
  2) 2단계에 들어갔을 때 「공공데이터로 채우기」 문구가 없고
  3) 집값 입력칸 아래에 출처가 한 줄로만 뜨고
  4) 참고 목록은 「다른 거래·시세 참고하기」로 접혀 있다가 눌러야 펼쳐지는지
를 보고 스크린샷을 남긴다.

사용법: python3 scripts/verify_step2_clean.py [BASE_URL] [OUT_DIR] [PREFIX]
"""
import asyncio
import re
import sys
from pathlib import Path

from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "https://sbag90560-blip.github.io/jeonse-safe-check/"
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else "/workspace/jeonse-screenshots")
PREFIX = sys.argv[3] if len(sys.argv) > 3 else "clean"

ADDRESS = "잠실엘스"

console_errors: list[str] = []


async def shot(page, name: str) -> None:
    path = OUT / f"{PREFIX}-{name}.png"
    await page.screenshot(path=str(path), full_page=True)
    print(f"  스크린샷 {path}")


async def text_of(page, selector: str) -> str:
    loc = page.locator(selector)
    if await loc.count() == 0:
        return ""
    return (await loc.first.inner_text()).replace("\n", " | ")


async def pick_address(page, query: str = ADDRESS) -> str | None:
    await page.get_by_role("button", name="주소 검색").click()
    await page.wait_for_timeout(2600)
    frames = [f for f in page.frames if "postcode" in f.url]
    if not frames:
        print("  ! 우편번호 iframe을 찾지 못함")
        return None
    frame = frames[-1]
    search = frame.locator('input[type="text"]').first
    await search.fill(query)
    await search.press("Enter")
    await page.wait_for_timeout(2600)
    items = frame.locator("li")
    if await items.count() == 0:
        print(f"  ! '{query}' 검색 결과 없음")
        return None
    await items.first.click()
    await page.wait_for_timeout(1500)
    return await page.locator("#address").input_value()


async def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        ctx = await browser.new_context(viewport={"width": 430, "height": 932}, device_scale_factor=2)
        page = await ctx.new_page()
        page.on(
            "console",
            lambda msg: console_errors.append(msg.text) if msg.type == "error" else None,
        )
        page.on("pageerror", lambda exc: console_errors.append(f"pageerror: {exc}"))

        await page.goto(f"{BASE}?v=clean", wait_until="networkidle")

        # 배포된 번들이 방금 올린 것인지 (CSS에 .ref-toggle이 들어 있으면 새 빌드)
        has_ref_css = await page.evaluate(
            "() => [...document.styleSheets].some((s) => { try { return [...s.cssRules].some((r) => r.selectorText === '.ref-toggle'); } catch { return false; } })"
        )
        print("1) 새 빌드 배포 확인")
        print("   .ref-toggle CSS:", "있음" if has_ref_css else "없음(문제)")
        await shot(page, "01-start")

        address = await pick_address(page)
        print("2) 주소 선택:", address)
        if address:
            print("   주택 유형:", (await text_of(page, '.type-card[aria-checked="true"]')).replace("\n", " "))
            try:
                await page.wait_for_selector(".mini-kv, .auto-error", timeout=45000)
            except Exception:
                print("   ! 건축물대장 응답 없음")
            print("   건축물대장:", (await text_of(page, ".mini-kv"))[:160])
            await shot(page, "02-address")

            await page.locator('input[aria-label="동"]').fill("101")
            await page.locator('input[aria-label="호"]').fill("1203")
            await page.wait_for_timeout(6000)
            await page.get_by_role("button", name="다음").click()
            await page.wait_for_timeout(1500)

        body = await page.inner_text("body")
        print("3) 2단계 화면")
        print("   '공공데이터로 채우기' 문구:", "있음(문제)" if "공공데이터로 채우기" in body else "없음(정상)")
        print("   h3.card-title 수:", await page.locator("h3.card-title").count())
        print("   집값 입력값:", await page.locator(".amount-input").first.input_value())
        print("   출처 한 줄:", await text_of(page, ".price-source") or "(없음)")
        print("   참고 토글:", await text_of(page, ".ref-toggle") or "(없음)")
        print("   참고 목록 펼침:", await page.locator(".ref-panel").count() > 0)
        print("   실거래 목록 노출:", await page.locator(".trade-list").count())
        await shot(page, "03-step2-collapsed")

        toggle = page.locator(".ref-toggle")
        if await toggle.count():
            await toggle.click()
            await page.wait_for_timeout(600)
            print("4) 토글 펼침")
            print("   aria-expanded:", await toggle.get_attribute("aria-expanded"))
            print("   실거래 목록:", (await text_of(page, ".trade-list"))[:240])
            lists = page.locator(".trade-list")
            if await lists.count() > 1:
                print("   공시가격 목록:", (await lists.nth(1).inner_text()).replace("\n", " | ")[:240])
            await shot(page, "04-step2-expanded")

            apply = page.get_by_role("button", name="집값에 넣기")
            if await apply.count():
                await apply.first.click()
                await page.wait_for_timeout(700)
                print("5) '집값에 넣기' 뒤")
                print("   집값 입력값:", await page.locator(".amount-input").first.input_value())
                print("   출처 한 줄:", await text_of(page, ".price-source") or "(없음)")
                print("   목록 다시 접힘:", await page.locator(".ref-panel").count() == 0)
                await shot(page, "05-after-apply")
        else:
            print("4) 참고 토글 없음(문제)")

        print("6) 콘솔 오류:", len(console_errors))
        for err in console_errors[:6]:
            print("   ", err[:180])
        await browser.close()
    return 0


sys.exit(asyncio.run(main()))
