"""빌드에 넣은 공공데이터포털 키로 라이브 사이트가 실제 data.go.kr을 호출하는지 확인한다.

가로채기(route) 없이 진짜 응답을 받아서
  1) 첫 방문(저장된 키 없음)에서 키가 켜져 있는지
  2) 주소 검색 → 건축물대장 → 실거래가까지 실제 결과가 뜨는지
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
OUT.mkdir(parents=True, exist_ok=True)

ADDRESS = "잠실엘스"

net: list[dict] = []
console_errors: list[str] = []


def service_of(url: str) -> str:
    match = re.search(r"apis\.data\.go\.kr/(\d+)/([A-Za-z0-9]+)/", url)
    return match.group(2) if match else url


def attach(page, tag: str) -> None:
    page.on(
        "console",
        lambda msg: console_errors.append(f"[{tag}] {msg.text} @ {(msg.location or {}).get('url', '')}")
        if msg.type == "error"
        else None,
    )
    page.on("pageerror", lambda exc: console_errors.append(f"[{tag}] pageerror: {exc}"))
    page.on("requestfailed", lambda req: net.append(
        {"tag": tag, "service": service_of(req.url), "status": "FAILED", "detail": req.failure}
    ) if "data.go.kr" in req.url else None)
    page.on("response", lambda resp: asyncio.ensure_future(_record(tag, resp)))


async def _record(tag: str, resp) -> None:
    if "apis.data.go.kr" not in resp.url:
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
    await page.wait_for_timeout(1400)
    return await page.locator("#address").input_value()


async def text_of(page, selector: str) -> str:
    loc = page.locator(selector)
    if await loc.count() == 0:
        return ""
    return (await loc.first.inner_text()).replace("\n", " | ")


async def wait_result(page, selector: str, timeout: int = 30000) -> str:
    try:
        await page.wait_for_selector(selector, timeout=timeout)
        return "ok"
    except Exception:
        return "timeout"


def net_summary(tags: list[str]) -> None:
    print("  [data.go.kr 호출]")
    seen: dict[tuple, int] = {}
    for item in net:
        if item["tag"] not in tags:
            continue
        key = (item["service"], item["status"])
        seen[key] = seen.get(key, 0) + 1
    for (service, status), count in sorted(seen.items(), key=lambda kv: (kv[0][1], kv[0][0])):
        print(f"    {service:32s} {status}  x{count}")
    for item in net:
        if item["tag"] in tags and item["status"] != 200:
            print(f"    - {item['service']} {item['status']}: {item['detail']}")


async def main() -> int:
    async with async_playwright() as p:
        browser = await p.chromium.launch()

        # --- A. 깨끗한 첫 방문에서 아파트 전체 흐름 -------------------------------
        ctx = await browser.new_context(viewport={"width": 430, "height": 932}, device_scale_factor=2)
        page = await ctx.new_page()
        attach(page, "apt")
        await page.goto(BASE, wait_until="networkidle")

        stored = await page.evaluate("localStorage.length")
        panel = await text_of(page, ".keys-head")
        print("A. 첫 방문")
        print("  localStorage 항목 수(0이어야 정상):", stored)
        print("  키 패널 상태:", panel)
        await shot(page, "01-start")

        address = await pick_address(page)
        print("  선택된 주소:", address)
        if not address:
            print("  ! 주소 선택 실패로 A 흐름 중단")
        else:
            picked = await page.locator('.type-card[aria-checked="true"]').inner_text()
            print("  자동 선택된 주택 유형:", picked.replace("\n", " "))
            await shot(page, "02-address")

            await page.get_by_role("button", name="확인", exact=True).click()
            state = await wait_result(page, ".mini-kv, .auto-error", 30000)
            print("  건축물대장:", await text_of(page, ".mini-kv") or await text_of(page, ".auto-error"))
            await shot(page, "03-building")

            await page.get_by_role("button", name="다음").click()
            await page.wait_for_timeout(500)
            await page.locator(".auto").first.get_by_role("button", name="찾기", exact=True).click()
            await wait_result(page, ".trade-list, .auto-empty, .auto-error", 40000)
            rows = page.locator(".trade-list li")
            print("  실거래가 행 수:", await rows.count())
            print("  실거래가:", (await text_of(page, ".trade-list"))[:420])
            if await page.locator(".auto-error").count():
                print("  실거래가 오류:", await text_of(page, ".auto-error"))
            await shot(page, "04-trades")

            if await rows.count():
                await page.get_by_role("button", name="집값에 넣기").first.click()
                await page.wait_for_timeout(500)
                print("  집값 반영:", await page.locator(".amount-input").first.input_value())
                await page.get_by_role("button", name="다음").click()
                await page.wait_for_timeout(400)
                await page.get_by_role("button", name="2억", exact=True).click()
                await page.get_by_role("button", name="다음").click()
                await page.wait_for_timeout(400)
                await page.get_by_role("button", name="안전 판독하기").click()
                await page.wait_for_timeout(1200)
                print("  결과 화면:", (await text_of(page, ".verdict, .result-head"))[:200])
                await shot(page, "05-result")

        # 공시가격(브이월드 키 없음) 상태에서의 동작
        if address:
            await page.get_by_role("button", name="처음부터").click() if await page.get_by_role(
                "button", name="처음부터"
            ).count() else None
        net_summary(["apt"])
        print("  console errors(apt):", len([e for e in console_errors if e.startswith("[apt]")]))
        for err in [e for e in console_errors if e.startswith("[apt]")]:
            print("    ", err[:200])

        # --- B. 빌라(연립다세대): 매매 403이어도 전월세는 떠야 한다 --------------
        ctx2 = await browser.new_context(viewport={"width": 430, "height": 932}, device_scale_factor=2)
        page2 = await ctx2.new_page()
        attach(page2, "villa")
        await page2.goto(BASE, wait_until="networkidle")
        print("B. 빌라·다세대")
        address2 = await pick_address(page2)
        print("  선택된 주소:", address2)
        if address2:
            await page2.get_by_role("radio", name="빌라·다세대").click()
            await page2.get_by_role("button", name="확인", exact=True).click()
            await wait_result(page2, ".mini-kv, .auto-error", 30000)
            print("  건축물대장:", await text_of(page2, ".mini-kv") or await text_of(page2, ".auto-error"))
            await page2.get_by_role("button", name="다음").click()
            await page2.wait_for_timeout(500)
            await page2.locator(".auto").first.get_by_role("button", name="찾기", exact=True).click()
            await wait_result(page2, ".trade-list, .auto-empty, .auto-error", 40000)
            print("  실거래가 행 수:", await page2.locator(".trade-list li").count())
            print("  실거래가:", (await text_of(page2, ".trade-list"))[:420])
            if await page2.locator(".auto-error").count():
                print("  실거래가 오류:", await text_of(page2, ".auto-error"))
            await shot(page2, "06-villa-trades")
        net_summary(["villa"])
        print("  console errors(villa):", len([e for e in console_errors if e.startswith("[villa]")]))
        for err in [e for e in console_errors if e.startswith("[villa]")]:
            print("    ", err[:200])

        await browser.close()
    return 0


sys.exit(asyncio.run(main()))
