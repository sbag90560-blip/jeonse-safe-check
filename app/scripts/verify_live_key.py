"""라이브 사이트가 내장 키로 실제 data.go.kr을 호출하는지 확인한다.

가로채기(route) 없이 진짜 응답을 받아서
  1) 첫 방문(저장된 키 없음)에 키 입력칸이 없고 키가 화면에 안 보이는지
  2) 주소만 골라도 건축물대장 → 실거래가 → 공시가격이 자동으로 불러와지는지
  3) 빌라(연립다세대) 매매처럼 활용신청이 빠진 오퍼레이션이 있어도 나머지가 뜨는지
를 보고, 화면과 네트워크 기록·스크린샷을 남긴다.

사용법: python3 scripts/verify_live_key.py [BASE_URL] [OUT_DIR] [PREFIX]
"""
import asyncio
import re
import sys
from pathlib import Path

from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "https://sbag90560-blip.github.io/jeonse-safe-check/"
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else "/workspace/jeonse-screenshots")
PREFIX = sys.argv[3] if len(sys.argv) > 3 else "live"
APT_ONLY = len(sys.argv) > 4 and sys.argv[4] == "apt-only"
OUT.mkdir(parents=True, exist_ok=True)

ADDRESS = "잠실엘스"

net: list[dict] = []
console_errors: list[str] = []


def service_of(url: str) -> str:
    match = re.search(r"apis\.data\.go\.kr/\d+/([A-Za-z0-9]+)/", url)
    if match:
        return match.group(1)
    match = re.search(r"api\.vworld\.kr/ned/data/([A-Za-z0-9]+)", url)
    return match.group(1) if match else url


def attach(page, tag: str) -> None:
    page.on(
        "console",
        lambda msg: console_errors.append(
            f"[{tag}] {msg.text} @ {(msg.location or {}).get('url', '')}"
        )
        if msg.type == "error"
        else None,
    )
    page.on("pageerror", lambda exc: console_errors.append(f"[{tag}] pageerror: {exc}"))
    page.on(
        "requestfailed",
        lambda req: net.append(
            {"tag": tag, "service": service_of(req.url), "status": "FAILED", "detail": str(req.failure)}
        )
        if ("data.go.kr" in req.url or "vworld.kr" in req.url)
        else None,
    )
    page.on("response", lambda resp: asyncio.ensure_future(_record(tag, resp)))


async def _record(tag: str, resp) -> None:
    if "data.go.kr" not in resp.url and "vworld.kr" not in resp.url:
        return
    entry = {"tag": tag, "service": service_of(resp.url), "status": resp.status, "detail": ""}
    if resp.status >= 400:
        try:
            entry["detail"] = (await resp.text())[:160].replace("\n", " ")
        except Exception:
            entry["detail"] = "(본문 없음)"
    net.append(entry)


async def shot(page, name: str) -> None:
    await page.screenshot(path=str(OUT / f"{PREFIX}-{name}.png"), full_page=True)
    print(f"  스크린샷 {OUT / (PREFIX + '-' + name + '.png')}")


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
    await page.wait_for_timeout(1200)
    return await page.locator("#address").input_value()


async def text_of(page, selector: str) -> str:
    loc = page.locator(selector)
    if await loc.count() == 0:
        return ""
    return (await loc.first.inner_text()).replace("\n", " | ")


async def wait_idle(seconds: int = 8, timeout: int = 120) -> None:
    """data.go.kr·vworld 응답이 seconds 동안 잠잠해질 때까지 기다린다."""
    import time

    start = time.time()
    last = len(net)
    stable = 0
    while time.time() - start < timeout:
        await asyncio.sleep(0.5)
        if len(net) != last:
            last = len(net)
            stable = 0
        else:
            stable += 0.5
            if stable >= seconds:
                return


def net_summary(tags: list[str]) -> None:
    print("  [공공 API 호출]")
    seen: dict[tuple, int] = {}
    for item in net:
        if item["tag"] not in tags:
            continue
        key = (item["service"], item["status"])
        seen[key] = seen.get(key, 0) + 1
    for (service, status), count in sorted(seen.items(), key=lambda kv: (str(kv[0][1]), kv[0][0])):
        print(f"    {service:34s} {status}  x{count}")
    for item in net:
        if item["tag"] in tags and item["status"] != 200:
            print(f"    - {item['service']} {item['status']}: {item['detail'][:110]}")


async def main() -> int:
    async with async_playwright() as p:
        browser = await p.chromium.launch()

        # --- A. 아파트: 주소만 골라도 자동 조회 --------------------------------------
        ctx = await browser.new_context(viewport={"width": 430, "height": 932}, device_scale_factor=2)
        page = await ctx.new_page()
        attach(page, "apt")
        await page.goto(BASE, wait_until="networkidle")

        body_text = await page.inner_text("body")
        print("A. 첫 방문(저장된 키 없음)")
        print("  localStorage 항목 수:", await page.evaluate("localStorage.length"))
        print("  키 입력칸(.keys):", await page.locator(".keys").count())
        print("  '공공 API 자동 조회' 문구:", "있음(문제)" if "공공 API 자동 조회" in body_text else "없음")
        print("  화면에 키 문자열:", "있음(문제)" if "1935819c" in body_text else "없음")
        await shot(page, "01-start")

        address = await pick_address(page)
        print("  선택된 주소:", address)
        if address:
            print("  자동 선택된 주택 유형:", (await page.locator('.type-card[aria-checked="true"]').inner_text()).replace("\n", " "))
            await page.wait_for_selector(".mini-kv, .auto-error", timeout=45000)
            print("  건축물대장(자동):", (await text_of(page, ".mini-kv"))[:200] or await text_of(page, ".auto-error"))
            await shot(page, "02-auto-building")

            await page.locator('input[aria-label="동"]').fill("101")
            await page.locator('input[aria-label="호"]').fill("1203")
            await wait_idle()
            await page.get_by_role("button", name="다음").click()
            await page.wait_for_timeout(1200)
            lists = page.locator(".trade-list")
            print("  실거래가 행 수:", await page.locator(".trade-list").first.locator("li").count())
            print("  실거래가:", (await text_of(page, ".trade-list"))[:300])
            if await lists.count() > 1:
                print("  공시가격:", (await lists.nth(1).inner_text()).replace("\n", " | ")[:300])
            print("  집값 자동 입력:", await page.locator(".amount-input").first.input_value())
            await shot(page, "03-auto-lookups")

            if await page.locator(".trade-list li").count():
                await page.get_by_role("button", name="집값에 넣기").first.click()
                await page.wait_for_timeout(300)
                await page.get_by_role("button", name="다음").click()
                await page.wait_for_timeout(400)
                await page.get_by_role("button", name="2억", exact=True).click()
                await page.get_by_role("button", name="다음").click()
                await page.wait_for_timeout(400)
                await page.get_by_role("button", name="안전 판독하기").click()
                await page.wait_for_timeout(1200)
                await shot(page, "04-result")

        net_summary(["apt"])
        own = [e for e in console_errors if e.startswith("[apt]") and "t1.kakaocdn.net" not in e]
        print("  console errors(자사 코드):", len(own))
        for err in own:
            print("    ", err[:200])

        # --- B. 빌라(연립다세대): 매매가 막혀도 전월세는 나와야 한다 -----------------
        if APT_ONLY:
            await browser.close()
            return 0
        await asyncio.sleep(40)
        ctx2 = await browser.new_context(viewport={"width": 430, "height": 932}, device_scale_factor=2)
        page2 = await ctx2.new_page()
        attach(page2, "villa")
        await page2.goto(BASE, wait_until="networkidle")
        print("B. 빌라·다세대")
        address2 = await pick_address(page2)
        print("  선택된 주소:", address2)
        if address2:
            await page2.get_by_role("radio", name="빌라·다세대").click()
            await wait_idle()
            await page2.get_by_role("button", name="다음").click()
            await page2.wait_for_timeout(1200)
            print("  실거래가:", (await text_of(page2, ".trade-list"))[:300])
            if await page2.locator(".auto-error").count():
                print("  실거래가 오류:", (await text_of(page2, ".auto-error"))[:150])
            await shot(page2, "05-villa")
        net_summary(["villa"])

        await browser.close()
    return 0


sys.exit(asyncio.run(main()))
