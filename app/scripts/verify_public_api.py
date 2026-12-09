"""로컬/라이브에서 주소 검색·자동 조회·계산 흐름과 콘솔 오류를 확인한다.

공공 API(실거래가·건축물대장·공시가격)는 실제 인증키가 없어 문서 기준 응답 픽스처로
가로채 파싱과 화면 배선을 검증하고, 마지막에는 가짜 키로 실제 data.go.kr에 한 번 호출해
오류 안내가 사용자에게 보이는지 확인한다.
"""
import asyncio
import json
import re
import sys
from pathlib import Path

from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173/jeonse-safe-check/"
OUT = Path("/workspace/browser")
OUT.mkdir(parents=True, exist_ok=True)

ADDRESS = "잠실엘스"

TRADE = {
    "response": {
        "header": {"resultCode": "00", "resultMsg": "NORMAL SERVICE."},
        "body": {
            "items": {
                "item": [
                    {"aptNm": "잠실엘스", "umdNm": "잠실동", "jibun": "40-1", "excluUseAr": "84.9",
                     "floor": "12", "dealYear": 2026, "dealMonth": 10, "dealDay": 3,
                     "dealAmount": "245,000", "buildYear": "2008"},
                    {"aptNm": "잠실리센츠", "umdNm": "잠실동", "jibun": "27-1", "excluUseAr": "84.8",
                     "floor": "8", "dealYear": 2026, "dealMonth": 10, "dealDay": 1,
                     "dealAmount": "239,000", "buildYear": "2008"},
                    {"aptNm": "잠실엘스", "umdNm": "잠실동", "jibun": "40-1", "excluUseAr": "59.9",
                     "floor": "5", "dealYear": 2026, "dealMonth": 9, "dealDay": 22,
                     "dealAmount": "198,000", "buildYear": "2008"},
                ]
            },
            "totalCount": 3,
        },
    }
}

RENT = {
    "response": {
        "header": {"resultCode": "00", "resultMsg": "NORMAL SERVICE."},
        "body": {
            "items": {
                "item": [
                    {"aptNm": "잠실엘스", "umdNm": "잠실동", "jibun": "40-1", "excluUseAr": "84.9",
                     "floor": "9", "dealYear": 2026, "dealMonth": 11, "dealDay": 5,
                     "deposit": "120,000", "monthlyRent": "0"},
                    {"aptNm": "잠실엘스", "umdNm": "잠실동", "jibun": "40-1", "excluUseAr": "59.9",
                     "floor": "3", "dealYear": 2026, "dealMonth": 11, "dealDay": 2,
                     "deposit": "10,000", "monthlyRent": "150"},
                ]
            },
            "totalCount": 2,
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
                     "strctCdNm": "철근콘크리트구조", "useAprDay": "20080731", "hhldCnt": "5678",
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
        "body": {"items": {"item": [{"hsprc": "1850000000", "stdDay": "20260101"}]}, "totalCount": 1},
    }
}

VWORLD = {
    "apartHousingPrices": {
        "resultCode": "OK",
        "resultMsg": "OK",
        "field": [
            {"pnu": "1171010100100400000", "ldCodeNm": "서울특별시 송파구 잠실동", "aphusNm": "잠실엘스",
             "dongNm": "101", "hoNm": "1203", "prvuseAr": "84.9", "pblntfPc": "1850000000", "stdrYear": "2026"},
            {"aphusNm": "잠실엘스", "dongNm": "101", "hoNm": "905", "prvuseAr": "59.9",
             "pblntfPc": "1300000000", "stdrYear": "2026"},
        ],
    }
}


async def pick_address(page):
    await page.get_by_role("button", name="주소 검색").click()
    await page.wait_for_timeout(2200)
    frames = [f for f in page.frames if "postcode" in f.url]
    if not frames:
        return None
    frame = frames[-1]
    search = frame.locator('input[type="text"]').first
    await search.fill(ADDRESS)
    await search.press("Enter")
    await page.wait_for_timeout(2200)
    locator = frame.locator("li")
    if await locator.count() == 0:
        return None
    await locator.first.click()
    await page.wait_for_timeout(1200)
    return await page.locator("#address").input_value()


async def main() -> int:
    console_errors: list[str] = []

    def on_console(msg):
        if msg.type != "error":
            return
        url = (msg.location or {}).get("url", "")
        console_errors.append(f"{msg.text} @ {url or 'inline'}")

    async with async_playwright() as p:
        browser = await p.chromium.launch()
        context = await browser.new_context(viewport={"width": 430, "height": 932}, device_scale_factor=2)
        await context.add_init_script(
            "try{localStorage.setItem('jeonse-safe.api-keys.v1', JSON.stringify({data:'test-key',vworld:'test-vworld',vworldDomain:''}));}catch(e){}"
        )

        async def data_route(route):
            url = route.request.url
            if "RTMSDataSvcAptTradeDev" in url:
                body = TRADE
            elif "RTMSDataSvcAptRent" in url:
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
        page.on("console", on_console)
        page.on("pageerror", lambda exc: console_errors.append(f"pageerror: {exc}"))

        await page.goto(BASE, wait_until="networkidle")
        await page.screenshot(path=str(OUT / "jeonse-01-start.png"), full_page=True)

        address = await pick_address(page)
        print("선택된 주소:", address)
        await page.screenshot(path=str(OUT / "jeonse-04-address.png"), full_page=True)

        await page.get_by_role("button", name="확인", exact=True).click()
        await page.wait_for_timeout(2000)
        if await page.locator(".mini-kv").count() == 0:
            err = page.locator(".auto-error")
            print("건축물대장 오류:", await err.first.inner_text() if await err.count() else "(없음)")
        else:
            print("건축물대장:", (await page.locator(".mini-kv").inner_text()).replace("\n", " | "))
        await page.screenshot(path=str(OUT / "jeonse-05-building.png"), full_page=True)

        await page.get_by_role("button", name="다음").click()
        await page.wait_for_timeout(500)
        await page.locator(".auto").first.get_by_role("button", name="찾기", exact=True).click()
        await page.wait_for_timeout(1500)
        print("실거래가:", (await page.locator(".trade-list").first.inner_text()).replace("\n", " | ")[:300])
        await page.screenshot(path=str(OUT / "jeonse-06-trades.png"), full_page=True)

        await page.get_by_role("button", name="집값에 넣기").first.click()
        await page.wait_for_timeout(400)
        print("집값 반영:", await page.locator(".amount-input").first.input_value())

        await page.locator(".auto").nth(1).get_by_role("button", name="찾기", exact=True).click()
        await page.wait_for_timeout(1500)
        print("공시가격:", (await page.locator(".trade-list").nth(1).inner_text()).replace("\n", " | ")[:260])
        await page.screenshot(path=str(OUT / "jeonse-07-official.png"), full_page=True)
        await page.get_by_role("button", name="공시가격에 넣기").first.click()
        await page.wait_for_timeout(400)

        await page.get_by_role("button", name="다음").click()
        await page.locator(".amount-input").first.fill("120000")
        await page.get_by_role("button", name="다음").click()
        await page.wait_for_timeout(300)
        await page.get_by_role("button", name="안전 판독하기").click()
        await page.wait_for_timeout(1000)
        await page.screenshot(path=str(OUT / "jeonse-08-result-apt.png"), full_page=True)
        print("아파트 위반건축물 체크:",
              "위반건축물" in (await page.locator(".check-list").inner_text()))

        # 단독·다가구: 앞 세입자 보증금 미확인
        await page.get_by_role("button", name="처음부터").click()
        await page.wait_for_timeout(300)
        await page.get_by_role("radio", name="단독·다가구").click()
        await page.get_by_role("button", name="다음").click()
        await page.get_by_role("radio", name="매매시세").click()
        await page.get_by_role("button", name="3억", exact=True).click()
        await page.get_by_role("button", name="다음").click()
        await page.get_by_role("button", name="2억", exact=True).click()
        await page.wait_for_timeout(300)
        await page.screenshot(path=str(OUT / "jeonse-09-senior-unknown.png"), full_page=True)

        # 토글을 켜면 금액 입력이 나오는지
        await page.locator(".switch-row").click()
        await page.wait_for_timeout(300)
        print("토글 후 입력칸:", await page.locator(".switch-body .amount-input").count())
        await page.screenshot(path=str(OUT / "jeonse-09b-senior-known.png"), full_page=True)
        await page.locator(".switch-row").click()

        await page.get_by_role("button", name="다음").click()
        await page.get_by_role("button", name="안전 판독하기").click()
        await page.wait_for_timeout(1000)
        await page.screenshot(path=str(OUT / "jeonse-10-result-house.png"), full_page=True)
        print("앞 세입자 상한:", (await page.locator(".cap-card").inner_text()).replace("\n", " | ")[:260])
        print("특약에 선순위 문구:", "선순위 보증금" in (await page.locator(".clause-list").inner_text()))

        # 키 없는 첫 방문 상태
        ctx2 = await browser.new_context(viewport={"width": 430, "height": 932}, device_scale_factor=2)
        p2 = await ctx2.new_page()
        p2.on("console", on_console)
        await p2.goto(BASE, wait_until="networkidle")
        await p2.get_by_role("button", name="공공 API 자동 조회").click()
        await p2.wait_for_timeout(400)
        await p2.screenshot(path=str(OUT / "jeonse-11-no-key.png"), full_page=True)
        await p2.get_by_role("button", name="다음").click()
        await p2.get_by_role("button", name="3억", exact=True).click()
        await p2.screenshot(path=str(OUT / "jeonse-12-no-address.png"), full_page=True)

        # 가짜 키로 실제 data.go.kr 호출 → 오류 안내 확인
        ctx3 = await browser.new_context(viewport={"width": 430, "height": 932}, device_scale_factor=2)
        await ctx3.add_init_script(
            "try{localStorage.setItem('jeonse-safe.api-keys.v1', JSON.stringify({data:'fake-key-for-test',vworld:'',vworldDomain:''}));}catch(e){}"
        )
        p3 = await ctx3.new_page()
        p3.on("console", on_console)
        await p3.goto(BASE, wait_until="networkidle")
        if await pick_address(p3):
            await p3.get_by_role("button", name="확인", exact=True).click()
            await p3.wait_for_timeout(4000)
            err = p3.locator(".auto-error")
            live_error = await err.first.inner_text() if await err.count() else "(오류 표시 없음)"
            print("실제 data.go.kr 오류 안내:", live_error)
            await p3.screenshot(path=str(OUT / "jeonse-13-live-error.png"), full_page=True)

        third_party = [e for e in console_errors if "postcode" in e or "kakao" in e]
        own = [e for e in console_errors if e not in third_party]
        print("console errors (자사 코드):", len(own))
        for item in own:
            print("  ", item)
        print("console errors (카카오 우편번호 iframe):", len(third_party))
        for item in third_party:
            print("  ", item)

        await browser.close()
    return 0 if not own else 2


sys.exit(asyncio.run(main()))
