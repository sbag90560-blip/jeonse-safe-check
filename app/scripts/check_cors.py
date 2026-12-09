import asyncio
import sys

from playwright.async_api import async_playwright

ORIGIN = "https://sbag90560-blip.github.io/jeonse-safe-check/"
VW = (
    "https://api.vworld.kr/ned/data/getApartHousingPriceAttr"
    "?key=abc&pnu=1144012700116340000&format=json&numOfRows=1&pageNo=1&domain=sbag90560-blip.github.io"
)


async def main() -> int:
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page()
        await page.goto(ORIGIN, wait_until="domcontentloaded")
        result = await page.evaluate(
            """async (url) => {
                try {
                    const r = await fetch(url, { credentials: 'omit' });
                    const t = await r.text();
                    return { status: r.status, body: t.slice(0, 200) };
                } catch (e) {
                    return { error: String(e) };
                }
            }""",
            VW,
        )
        print("vworld fetch:", result)
        await browser.close()
    return 0


sys.exit(asyncio.run(main()))
