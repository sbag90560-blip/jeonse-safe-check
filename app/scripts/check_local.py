"""로컬/라이브에서 흐름·계산·공유·외부요청 여부를 확인한다."""
import asyncio
import sys
from pathlib import Path

from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173/jeonse-safe-check/"
OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("/workspace/browser")
DOWNLOAD_DIR = Path("/workspace/downloads")
OUT.mkdir(parents=True, exist_ok=True)
DOWNLOAD_DIR.mkdir(parents=True, exist_ok=True)


async def walk(page, address, house, basis, price_chip, deposit, mortgage_chip=None, deposit_text=None, senior=None):
    if address is not None:
        await page.fill("#address", address)
    await page.get_by_role("radio", name=house).click()
    await page.get_by_role("button", name="다음").click()
    if basis != "공시가격":
        await page.get_by_role("radio", name=basis).click()
    await page.get_by_role("button", name=price_chip, exact=True).click()
    await page.get_by_role("button", name="다음").click()
    if deposit_text:
        await page.get_by_role("textbox", name="내 보증금").fill(deposit_text)
    else:
        await page.get_by_role("button", name=deposit, exact=True).click()
    if senior:
        await page.get_by_role("textbox", name="선순위 보증금 합계").fill(senior)
    await page.get_by_role("button", name="다음").click()
    if mortgage_chip:
        await page.get_by_role("button", name=mortgage_chip, exact=True).click()
    await page.get_by_role("button", name="안전 판독하기").click()
    await page.wait_for_timeout(500)


async def run():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        context = await browser.new_context(
            viewport={"width": 390, "height": 844},
            device_scale_factor=2,
            accept_downloads=True,
        )
        await context.grant_permissions(["clipboard-read", "clipboard-write"])
        page = await context.new_page()
        errors, offsite = [], []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("request", lambda r: offsite.append(r.url) if not r.url.startswith(("http://127.0.0.1", "http://localhost", "data:", "blob:")) else None)

        await page.goto(BASE, wait_until="networkidle")
        await page.screenshot(path=str(OUT / "jeonse-01-input.png"))

        # A. 안전
        await walk(page, "구리시 수택동 OO빌라 302호", "빌라·다세대", "공시가격", "2억", "1억 5,000", "0")
        print("A 등급:", await page.inner_text(".grade-pill"), "|", await page.inner_text(".ratio-value"))
        await page.screenshot(path=str(OUT / "jeonse-02-safe.png"), full_page=True)

        # 결과 텍스트 복사
        await page.get_by_role("button", name="텍스트 복사").click()
        await page.wait_for_timeout(300)
        print("A 복사:", (await page.evaluate("navigator.clipboard.readText()"))[:90].replace("\n", " / "))

        # B. 위험 + 이미지 카드
        await page.get_by_role("button", name="처음부터").click()
        await walk(page, "남양주시 별내동 OO아파트 101동", "아파트", "매매시세", "3억", "", "3,000", deposit_text="27000")
        print("B 등급:", await page.inner_text(".grade-pill"), "|", await page.inner_text(".ratio-value"))
        await page.screenshot(path=str(OUT / "jeonse-03-danger.png"), full_page=True)
        async with page.expect_download() as dl:
            await page.get_by_role("button", name="이미지 카드로 공유").click()
        download = await dl.value
        target = DOWNLOAD_DIR / "jeonse-card-test.png"
        await download.save_as(str(target))
        print("B 카드:", target, target.stat().st_size, "bytes")

        # C. 다가구 주의
        await page.get_by_role("button", name="처음부터").click()
        await walk(page, "구리시 인창동 OO다가구", "단독·다가구", "공시가격", "2억", "", "3,000", deposit_text="15000", senior="3000")
        print("C 등급:", await page.inner_text(".grade-pill"), "|", await page.inner_text(".ratio-value"))
        checks = await page.inner_text(".check-list")
        print("C 체크:", " / ".join(line for line in checks.split("\n") if line.strip())[:400])
        await page.screenshot(path=str(OUT / "jeonse-04-caution.png"), full_page=True)

        print("외부 요청:", offsite or "없음")
        print("콘솔 오류:", errors or "없음")
        await browser.close()


asyncio.run(run())
