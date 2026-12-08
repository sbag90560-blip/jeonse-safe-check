# 전월세 안전 판독기

전세·월세 계약 전에 **보증보험(HUG) 가입 가능 여부**와 **적정 보증금**을 30초에 확인하는 웹앱입니다.
모든 계산은 브라우저 안에서 끝납니다. 서버도, AI API도, 외부 조회도 쓰지 않습니다.

- 라이브: https://sbag90560-blip.github.io/jeonse-safe-check/

## 무엇을 계산하나

| 항목 | 기준 |
| --- | --- |
| 주택가격 | 아파트·오피스텔은 입력한 매매시세, 그 외는 공시가격 × 140% |
| 담보인정가액 | 주택가격 × 90% |
| 보증한도 | 담보인정가액 − (근저당 채권최고액 + 선순위 보증금) |
| 부채비율 | (근저당 + 선순위 보증금 + 내 보증금) ÷ 담보인정가액 × 100 |
| 선순위 채권 | 주택가격의 60% 이내 (단독·다가구·다중은 다른 세입자 보증금까지 합쳐 80% 이내) |
| 보증 대상 보증금 | 수도권 7억 원, 그 외 5억 원 이하 |

- 🟢 안전: 부채비율 70% 이하이면서 보증한도 이내
- 🟡 주의: 부채비율 70~90%, 근저당이 있거나 다가구, 전세가율 80% 이상
- 🔴 위험: 부채비율 90% 초과, 보증한도 초과, 전세가율 90% 이상

2026년 HUG 전세보증금반환보증 상품 기준(공시가격 140%, 담보인정비율 90%, 선순위 60%, 다가구 80%,
보증금 7억/5억)을 따릅니다. 계산은 참고용이며 최종 가입·대출 여부는 HUG·HF·금융기관 심사로 정해집니다.

## 개발

```bash
npm install
npm run dev        # 로컬 개발
npm run typecheck  # 타입 검사
npm run build      # 프로덕션 빌드 (dist/)
```

`main` 브랜치에 푸시하면 GitHub Actions가 빌드해서 GitHub Pages로 배포합니다.

### 배포 방식 두 가지

1. **gh-pages 브랜치 (현재 사용 중)** — `scripts/publish.sh`가 빌드 결과를 `gh-pages` 브랜치에 올립니다.
   저장소 Settings → Pages → Source를 `Deploy from a branch` / `gh-pages` / `(root)`로 두면 됩니다.
2. **GitHub Actions** — `.github/workflows/deploy.yml`을 저장소에 올리고 Pages Source를 `GitHub Actions`로 두면
   `main`에 푸시할 때마다 자동 배포됩니다. (Pickle의 GitHub 앱 토큰에는 `workflows` 권한이 없어
   이 파일은 자동으로 푸시되지 않습니다. GitHub 웹에서 직접 추가해야 합니다.)

## 구성

```
src/
  App.tsx                    4단계 입력 흐름
  lib/calc.ts                판정 로직 · 체크리스트 · 특약 생성
  lib/format.ts              금액 · 비율 표기
  lib/share.ts               결과 텍스트 · 이미지 카드(Canvas) · 공유
  screens/ResultView.tsx     결과 화면
  components/                금액 입력, 주택 유형, 확인 링크
```

## 외부 연결

- 공시가격: 부동산공시가격 알리미 (realtyprice.kr)
- 실거래가: 국토교통부 실거래가 공개시스템 (rt.molit.go.kr)
- 등기부: 인터넷등기소 (iros.go.kr)

세 곳 모두 새 탭으로 여는 링크일 뿐, 앱이 값을 가져오거나 긁어오지 않습니다.
