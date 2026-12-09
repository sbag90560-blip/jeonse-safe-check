"""키 입력칸 없이 주소만 고르면 자동 조회되는지, 동·호 공시가격이 집값에 자동으로 들어가는지 확인한다.

공공 API는 문서 기준 응답으로 가로채서(route) 화면 배선만 본다.
실제 data.go.kr 호출 확인은 verify_live_key.py로 한다.

사용법: python3 scripts/verify_auto.py [BASE_URL] [OUT_DIR] [PREFIX]
"""
import asyncio
import json
import re
import sys
from pathlib import Path

from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4192/jeonse-safe-check/"
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else "/workspace/jeonse-screenshots")
PREFIX = sys.argv[3] if len(sys.argv) > 3 else "auto"
OUT.mkdir(parents=True, exist_ok=True)

TRADE = {
    "response": {
        "header": {"resultCode": "00", "resultMsg": "NORMAL SERVICE."},
        "body": {
            "items": {
                "item": [
                    {"aptNm": "잠실엘스", "umdNm": "잠실동", "jibun": "19", "excluUseAr": "84.9",
                     "floor": "12", "dealYear": 2026, "dealMonth": 10, "dealDay": 3,
                     "dealAmount": "245,000"},
                    {"aptNm": "잠실리센츠", "umdNm": "잠실동", "jibun": "27-1", "excluUseAr": "84.8",
                     "floor": "8", "dealYear": 2026, "dealMonth": 10, "dealDay": 1,
                     "dealAmount": "239,000"},
                ]
            },
            "totalCount": 2,
        },
    }
}

RENT = {
    "response": {
        "header": {"resultCode": "00", "resultMsg": "NORMAL SERVICE."},
        "body": {
            "items": {
                "item": [
                    {"aptNm": "잠실엘스", "umdNm": "잠실동", "jibun": "19", "excluUseAr": "84.9",
                     "floor": "9", "dealYear": 2026, "dealMonth": 11, "dealDay": 5,
                     "deposit": "120,000", "monthlyRent": "0"},
                ]
            },
            "totalCount": 1,
        },
    }
}

BUILDING = {
    "response": {
        "header": {"resultCode": "00", "resultMsg": "NORMAL SERVICE."},
        "body": {
            "items": {
                "item": [
                    {"bldNm": "잠실엘스", "dongNm": "101동", "mainPurpsCdNm": "공동주택",
                     "strctCdNm": "철근콘크리트구조", "useAprDay": "20080930", "hhldCnt": "5678",
                     "grndFlrCnt": "33", "ugrndFlrCnt": "3", "totArea": "123456.78",
                     "platArea": "45000.1", "regstrKindCdNm": "표제부", "mainAtchGbCdNm": "주건축물",
                     "vltnBldYn": "N"}
                ]
            },
            "totalCount": 1,
        },
    }
}

HOUSE_PRICE = {
    "response": {
        "header": {"resultCode": "00", "resultMsg": "NORMAL SERVICE."},
        "body": {"items": {"item": [{"hsprc": "1335000000", "stdDay": "20260101"}]}, "totalCount": 1},
    }
}

VWORLD = {
    "apartHousingPrices": {
        "resultCode": "OK",
        "resultMsg": "OK",
        "field": [
            {"aphusNm": "잠실엘스", "dongNm": "101", "hoNm": "1203", "prvuseAr": "84.9",
             "pblntfPc": "1850000000", "stdrYear": "2026"},
            {"aphusNm": "잠실엘스", "dongNm": "101", "hoNm": "905", "prvuseAr": "59.9",
             "pblntfPc": "1300000000", "stdrYear": "2026"},
            {"aphusNm": "잠실엘스", "dongNm": "102", "hoNm": "1203", "prvuseAr": "84.9",
             "pblntfPc": "1500000000", "stdrYear": "2026"},
        ],
    }
}


async def shot(page, name: str) -> None:
    await page.screenshot(path=str(OUT / f"{PREFIX}-{name}.png"), full_page=True)
    print(f"   스크린샷 {OUT / (PREFIX + '-' + name + '.png')}")


async def text_of(page, selector: str) -> str:
    loc = page.locator(selector)
    if await loc.count() == 0:
        return ""
    return (await loc.first.inner_text()).replace("\n", " | ")


async def pick_address(page, query="잠실엘스"):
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
    await page.wait_for_timeout(1200)
    return await page.locator("#address").input_value()


def digits(value: str) -> str:
    return re.sub(r"[^\d]", "", value or "")


async def main() -> int:
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        context = await browser.new_context(viewport={"width": 430, "height": 932}, device_scale_factor=2)

        async def data_route(route):
            url = route.request.url
            if "AptTradeDev" in url or "AptTrade" in url:
                body = TRADE
            elif "Rent" in url:
                body = RENT
            elif "getBrTitleInfo" in url:
                body = BUILDING
            elif "getBrHsprcInfo" in url:
                body = HOUSE_PRICE
            else:
                body = {"response": {"header": {"resultCode": "00"}, "body": {"items": ""}}}
            await route.fulfill(status=200, content_type="application/json; charset=utf-8",
                                body=json.dumps(body, ensure_ascii=False))

        async def vworld_route(route):
            await route.fulfill(status=200, content_type="application/json; charset=utf-8",
                                body=json.dumps(VWORLD, ensure_ascii=False))

        await context.route(re.compile(r"https://apis\.data\.go\.kr/"), data_route)
        await context.route(re.compile(r"https://api\.vworld\.kr/"), vworld_route)

        page = await context.new_page()
        errors: list[str] = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))

        await page.goto(BASE, wait_until="networkidle")
        body_text = await page.inner_text("body")
        print("1) 키 입력칸 제거")
        print("   '공공 API 자동 조회' 문구:", "있음(문제)" if "공공 API 자동 조회" in body_text else "없음(정상)")
        print("   .keys 요소 수:", await page.locator(".keys").count())
        print("   키 문자열 노출:", "있음(문제)" if "1935819c" in body_text else "없음(정상)")
        await page.screenshot(path=str(OUT / f"{PREFIX}-01-start.png"), full_page=True)

        address = await pick_address(page)
        print("2) 주소 선택:", address)
        await page.wait_for_selector(".mini-kv, .auto-error", timeout=20000)
        await page.wait_for_timeout(1500)
        print("   건축물대장 자동 표시:", (await text_of(page, ".mini-kv"))[:160])
        print("   동·호 입력칸:", await page.locator(".dongho input").count())
        await page.screenshot(path=str(OUT / f"{PREFIX}-02-auto-building.png"), full_page=True)

        await page.locator('input[aria-label="동"]').fill("101")
        await page.locator('input[aria-label="호"]').fill("1203")
        await page.wait_for_timeout(2500)
        await page.get_by_role("button", name="다음").click()
        await page.wait_for_timeout(800)

        print("3) 2단계 자동 조회")
        print("   실거래가:", (await text_of(page, ".trade-list"))[:220])
        print("   공시가격:", (await text_of(page, ".trade-list"))[:0] or "")
        lists = page.locator(".trade-list")
        if await lists.count() > 1:
            print("   공시가격 목록:", (await lists.nth(1).inner_text()).replace("\n", " | ")[:260])
        print("   '내 호' 배지:", await page.get_by_text("내 호").count())
        print("   집값 자동 입력:", await page.locator(".amount-input").first.input_value())
        await page.screenshot(path=str(OUT / f"{PREFIX}-03-auto-prices.png"), full_page=True)

        print("4) 월세 모드·결과 화면")
        await page.get_by_role("button", name="다음").click()
        await page.wait_for_timeout(400)
        await page.get_by_role("radio", name="월세·반전세").click()
        await page.wait_for_timeout(200)
        amounts = page.locator(".amount-input")
        await amounts.nth(0).fill("5000")
        await amounts.nth(1).fill("60")
        await page.wait_for_timeout(300)
        await shot(page, "04-monthly-input")
        await page.get_by_role("button", name="다음").click()
        await page.wait_for_timeout(400)
        await page.get_by_role("button", name="안전 판독하기").click()
        await page.wait_for_timeout(1200)
        result_text = await page.inner_text("body")
        print("   소액임차인 카드:", "있음" if "소액임차인 최우선변제" in result_text else "없음(문제)")
        print("   전환율 카드:", "있음" if "전월세전환율" in result_text else "없음(문제)")
        print("   대출 진단 카드:", "있음" if "내 대출, 이 집에서 나올까" in result_text else "없음(문제)")
        print("   대출 항목 수:", await page.locator(".loan-item").count())
        for i in range(await page.locator(".loan-item").count()):
            item = page.locator(".loan-item").nth(i)
            print("    -", (await item.inner_text()).replace("\n", " | ")[:150])
        await page.screenshot(path=str(OUT / f"{PREFIX}-05-result-monthly.png"), full_page=True)

        # 5) 동·호 없이도 건축물대장 주택가격으로 집값이 채워지는지
        print("5) 동·호 미입력 → 대장 주택가격 자동 채움")
        ctx2 = await browser.new_context(viewport={"width": 430, "height": 932}, device_scale_factor=2)
        await ctx2.route(re.compile(r"https://apis\.data\.go\.kr/"), data_route)
        await ctx2.route(re.compile(r"https://api\.vworld\.kr/"), vworld_route)
        page2 = await ctx2.new_page()
        await page2.goto(BASE, wait_until="networkidle")
        address2 = await pick_address(page2)
        await page2.wait_for_selector(".mini-kv", timeout=20000)
        await page2.wait_for_timeout(2500)
        await page2.get_by_role("button", name="다음").click()
        await page2.wait_for_timeout(600)
        print("   주소:", address2)
        print("   집값 자동 입력:", await page2.locator(".amount-input").first.input_value())
        await page2.screenshot(path=str(OUT / f"{PREFIX}-06-fallback-price.png"), full_page=True)

        print("6) 콘솔 오류:", len(errors))
        for e in errors:
            print("   ", e[:180])

        await browser.close()
    return 0


sys.exit(asyncio.run(main()))
