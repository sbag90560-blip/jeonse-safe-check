import { useEffect, useMemo, useRef, useState } from 'react';
import { AddressSearch } from './components/AddressSearch';
import { BuildingCheck } from './components/BuildingCheck';
import { CurrencyField } from './components/CurrencyField';
import { HouseTypePicker } from './components/HouseTypePicker';
import { LinkBar } from './components/LinkBar';
import { PriceLookup } from './components/PriceLookup';
import { TradeLookup } from './components/TradeLookup';
import { buildClauses, computeResult, houseTypeLabel, priceBasisHint } from './lib/calc';
import { fmtMan } from './lib/format';
import { regionFromBcode } from './lib/pnu';
import {
  ApiError,
  envKeys,
  fetchBuilding,
  fetchLandPrice,
  fetchOfficialPrice,
  fetchTrades,
  findMyPrice,
  hasVworldKey,
  type ApiKeys,
  type BuildingSummary,
  type PriceRow,
  type Trade,
} from './lib/publicApi';
import { ResultView } from './screens/ResultView';
import type { AddrInfo, HouseType, Inputs, PriceBasis, Region, RentMode } from './lib/types';

const PRICE_CHIPS = [10000, 15000, 20000, 25000, 30000, 40000];
const DEPOSIT_CHIPS = [5000, 10000, 15000, 20000, 25000, 30000];
const MORTGAGE_CHIPS = [0, 1000, 3000, 5000, 10000];

const CAPITAL_WORDS = [
  '서울',
  '경기',
  '인천',
  '수원',
  '성남',
  '고양',
  '용인',
  '부천',
  '안산',
  '안양',
  '남양주',
  '화성',
  '평택',
  '의정부',
  '시흥',
  '파주',
  '광명',
  '김포',
  '구리',
  '군포',
  '하남',
  '오산',
  '이천',
  '안성',
  '양주',
  '포천',
  '동두천',
  '과천',
  '여주',
  '부평',
  '분당',
  '일산',
  '판교',
  '별내',
  '다산',
];

const OTHER_WORDS = [
  '부산',
  '대구',
  '대전',
  '광주',
  '울산',
  '세종',
  '강원',
  '충북',
  '충남',
  '전북',
  '전남',
  '경북',
  '경남',
  '제주',
  '춘천',
  '원주',
  '청주',
  '천안',
  '전주',
  '창원',
  '포항',
  '김해',
  '순천',
  '목포',
  '여수',
];

function detectRegion(address: string): Region | null {
  const text = address.replace(/\s/g, '');
  if (!text) return null;
  if (CAPITAL_WORDS.some((word) => text.includes(word))) return 'capital';
  if (OTHER_WORDS.some((word) => text.includes(word))) return 'other';
  return null;
}

const TOTAL_STEPS = 4;

const INITIAL: Inputs = {
  address: '',
  addr: null,
  houseType: 'villa',
  dong: '',
  ho: '',
  region: 'capital',
  priceBasis: 'official',
  price: 0,
  deposit: 0,
  rentMode: 'jeonse',
  monthlyRent: 0,
  seniorDeposit: 0,
  seniorKnown: false,
  mortgage: 0,
};

/** 자동으로 채운 집값의 출처 (입력칸 아래 한 줄) */
interface PriceSource {
  label: string;
  /** 연도·거래일 같은 덧붙임 */
  detail?: string;
}

export default function App() {
  const [step, setStep] = useState(0);
  const [showResult, setShowResult] = useState(false);
  const [inputs, setInputs] = useState<Inputs>(INITIAL);
  const [regionTouched, setRegionTouched] = useState(false);
  const [keys] = useState<ApiKeys>(envKeys);
  const [building, setBuilding] = useState<BuildingSummary | null>(null);
  const [buildingLoading, setBuildingLoading] = useState(false);
  const [buildingError, setBuildingError] = useState<string | null>(null);
  const [trades, setTrades] = useState<Trade[] | null>(null);
  const [tradeMonths, setTradeMonths] = useState(3);
  const [tradeLoading, setTradeLoading] = useState(false);
  const [tradeError, setTradeError] = useState<string | null>(null);
  const [prices, setPrices] = useState<PriceRow[] | null>(null);
  const [priceLoading, setPriceLoading] = useState(false);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [land, setLand] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** 집값이 어디서 왔는지 — 입력칸 아래 한 줄로만 보여 준다 */
  const [priceSource, setPriceSource] = useState<PriceSource | null>(null);
  /** '다른 거래·시세 참고하기' 목록은 평소엔 접어 둔다 */
  const [refOpen, setRefOpen] = useState(false);

  /** 주소·유형이 바뀔 때마다 늘어난다. 늦게 온 응답은 버린다. */
  const lookupRef = useRef(0);
  /** 공시가격이 자동으로 넣은 집값인지 (사용자가 고친 값을 덮어쓰지 않으려고) */
  const autoPriceRef = useRef<number | null>(null);

  const result = useMemo(() => computeResult(inputs, building), [inputs, building]);
  const clauses = useMemo(
    () => buildClauses(inputs, result, building),
    [inputs, result, building],
  );

  const flash = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(null), 2200);
  };

  const update = <K extends keyof Inputs>(key: K, value: Inputs[K]) =>
    setInputs((prev) => ({ ...prev, [key]: value }));

  const onAddressChange = (value: string) => {
    setInputs((prev) => {
      const detected = detectRegion(value);
      const nextRegion = !regionTouched && detected ? detected : prev.region;
      return { ...prev, address: value, addr: null, region: nextRegion };
    });
    resetLookups();
  };

  const resetLookups = () => {
    lookupRef.current += 1;
    setBuilding(null);
    setBuildingError(null);
    setTrades(null);
    setTradeError(null);
    setTradeMonths(3);
    setPrices(null);
    setPriceError(null);
    setLand(null);
    autoPriceRef.current = null;
    setPriceSource(null);
    setRefOpen(false);
  };

  const loadBuilding = async (addr: AddrInfo, ticket: number) => {
    setBuildingLoading(true);
    setBuildingError(null);
    try {
      const summary = await fetchBuilding(addr, keys);
      if (ticket === lookupRef.current) setBuilding(summary);
      return summary;
    } catch (error) {
      if (ticket === lookupRef.current) {
        setBuilding(null);
        setBuildingError(error instanceof ApiError ? error.message : '건축물대장을 확인하지 못했어요.');
      }
      return null;
    } finally {
      if (ticket === lookupRef.current) setBuildingLoading(false);
    }
  };

  const loadTrades = async (addr: AddrInfo, type: HouseType, months = 3, ticket = lookupRef.current) => {
    setTradeLoading(true);
    setTradeError(null);
    try {
      const rows = await fetchTrades(addr, type, keys, months);
      if (ticket === lookupRef.current) {
        setTrades(rows);
        setTradeMonths(months);
      }
    } catch (error) {
      if (ticket === lookupRef.current) {
        setTrades(null);
        setTradeError(error instanceof ApiError ? error.message : '실거래가를 불러오지 못했어요.');
      }
    } finally {
      if (ticket === lookupRef.current) setTradeLoading(false);
    }
  };

  const loadPrices = async (
    addr: AddrInfo,
    type: HouseType,
    summary: BuildingSummary | null,
    ticket = lookupRef.current,
  ) => {
    setPriceLoading(true);
    setPriceError(null);
    const next: PriceRow[] = [];
    let message: string | null = null;
    let landPrice: number | null = null;

    if (summary?.housePrice) {
      next.push({
        label: '건축물대장 주택가격',
        price: summary.housePrice,
        year: Number((summary.housePriceDay || '').slice(0, 4)) || 0,
        area: 0,
        dongNm: '',
        hoNm: '',
        source: 'data',
      });
    }

    if (hasVworldKey(keys)) {
      try {
        next.push(...(await fetchOfficialPrice(addr, type, keys, { dong: inputs.dong, ho: inputs.ho })));
        if (type === 'house') landPrice = await fetchLandPrice(addr, keys);
      } catch (error) {
        message = error instanceof ApiError ? error.message : '공시가격을 불러오지 못했어요.';
      }
    } else if (next.length === 0) {
      message = '공시가격은 브이월드 인증키가 있어야 찾을 수 있어요.';
    }

    if (ticket !== lookupRef.current) return;
    const seen = new Set<string>();
    setPrices(
      next
        .filter((row) => {
          const key = `${row.label}-${row.price}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .sort((a, b) => b.price - a.price),
    );
    setLand(landPrice);
    setPriceError(message);
    setPriceLoading(false);
  };

  /** 주소를 고르면 건축물대장 → 실거래가 → 공시가격을 차례대로 알아서 불러온다. */
  const autoLookup = async (addr: AddrInfo, type: HouseType) => {
    const ticket = lookupRef.current;
    const summary = await loadBuilding(addr, ticket);
    if (ticket !== lookupRef.current) return;
    await loadTrades(addr, type, 3, ticket);
    if (ticket !== lookupRef.current) return;
    await loadPrices(addr, type, summary, ticket);
  };

  const onAddressSelect = (addr: AddrInfo, suggestedType: HouseType | null) => {
    const detected = regionFromBcode(addr.bcode) ?? detectRegion(addr.roadAddress || addr.jibunAddress);
    const base = addr.roadAddress || addr.jibunAddress;
    const label =
      addr.buildingName && base && !base.includes(addr.buildingName)
        ? `${base} (${addr.buildingName})`
        : base || addr.jibunAddress;
    const type = suggestedType ?? inputs.houseType;

    setInputs((prev) => ({
      ...prev,
      address: label,
      addr,
      houseType: type,
      region: !regionTouched && detected ? detected : prev.region,
    }));
    resetLookups();
    void autoLookup(addr, type);
    if (suggestedType === 'apartment') flash('아파트 단지로 잡았어요. 다르면 바꿔 주세요.');
  };

  /** 주택 유형을 바꾸면 실거래가와 공시가격만 새 유형으로 다시 받는다. */
  const changeHouseType = (type: HouseType) => {
    update('houseType', type);
    const addr = inputs.addr;
    if (!addr) return;
    lookupRef.current += 1;
    void (async () => {
      const ticket = lookupRef.current;
      await loadTrades(addr, type, 3, ticket);
      if (ticket !== lookupRef.current) return;
      await loadPrices(addr, type, building, ticket);
    })();
  };

  const setPriceManually = (value: number) => {
    autoPriceRef.current = null;
    setPriceSource(null);
    update('price', value);
  };

  const applyPriceFromLookup = (row: PriceRow) => {
    autoPriceRef.current = row.price;
    setInputs((prev) => ({ ...prev, price: row.price, priceBasis: 'official' }));
    setPriceSource({ label: `검색한 집 ${row.label}`, detail: row.year ? `${row.year}년` : undefined });
    setRefOpen(false);
    flash(`${row.label} ${fmtMan(row.price)}을 넣었어요`);
  };

  const myPrice = useMemo(() => findMyPrice(prices, inputs.dong, inputs.ho), [prices, inputs.dong, inputs.ho]);
  /** 동·호를 못 찾았거나 브이월드가 응답하지 않았을 때 쓰는 건축물대장 주택가격 */
  const fallbackPrice = useMemo(() => {
    if (myPrice) return null;
    return (prices ?? []).find((row) => row.label === '건축물대장 주택가격')?.price ?? null;
  }, [myPrice, prices]);

  /* 동·호를 넣고 빼면 그 호수 공시가격을 다시 찾는다 (0.8초 쉬었다가 한 번). */
  const dongHo = `${inputs.dong}|${inputs.ho}`;
  useEffect(() => {
    const addr = inputs.addr;
    if (!addr) return;
    if (!inputs.dong.trim() && !inputs.ho.trim()) return;
    const timer = window.setTimeout(() => {
      void loadPrices(addr, inputs.houseType, building);
    }, 800);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dongHo]);

  useEffect(() => {
    const value = myPrice?.price ?? fallbackPrice;
    if (!value) return;
    // 사용자가 직접 고친 금액은 덮어쓰지 않는다 (출처 표시도 그대로 둔다)
    if (inputs.price > 0 && autoPriceRef.current !== inputs.price) return;
    setInputs((prev) => ({ ...prev, price: value, priceBasis: 'official' }));
    autoPriceRef.current = value;
    if (myPrice) {
      setPriceSource({
        label: `검색한 집 ${myPrice.label}`,
        detail: myPrice.year ? `${myPrice.year}년` : undefined,
      });
      return;
    }
    const houseYear = Number((building?.housePriceDay || '').slice(0, 4)) || 0;
    setPriceSource({
      label: '검색한 집 건축물대장 주택가격',
      detail: houseYear ? `${houseYear}년` : undefined,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myPrice, fallbackPrice]);

  const canNext =
    step === 0 ? true : step === 1 ? inputs.price > 0 : step === 2 ? inputs.deposit > 0 : true;

  const goNext = () => {
    if (!canNext) return;
    if (step === TOTAL_STEPS - 1) {
      setShowResult(true);
      window.scrollTo({ top: 0 });
      return;
    }
    setStep((prev) => Math.min(prev + 1, TOTAL_STEPS - 1));
    window.scrollTo({ top: 0 });
  };

  const goBack = () => {
    if (showResult) {
      setShowResult(false);
      setStep(TOTAL_STEPS - 1);
      return;
    }
    if (step === 0) return;
    setStep((prev) => prev - 1);
    window.scrollTo({ top: 0 });
  };

  const restart = () => {
    setInputs(INITIAL);
    setRegionTouched(false);
    resetLookups();
    setStep(0);
    setShowResult(false);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="app">
      <div className="shell">
        <header className="topbar">
          <button
            type="button"
            className="back-button"
            onClick={goBack}
            aria-label="뒤로"
            hidden={step === 0 && !showResult}
          >
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M15 5 8 12l7 7"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <div
            className="progress"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={TOTAL_STEPS}
            aria-valuenow={showResult ? TOTAL_STEPS : step + 1}
          >
            <span
              style={{ width: `${((showResult ? TOTAL_STEPS : step + 1) / TOTAL_STEPS) * 100}%` }}
            />
          </div>
          <span className="step-count">{showResult ? '결과' : `${step + 1}/${TOTAL_STEPS}`}</span>
        </header>

        <main className="screen">
          {showResult ? (
            <ResultView
              inputs={inputs}
              result={result}
              clauses={clauses}
              building={building}
              onEdit={() => {
                setShowResult(false);
                setStep(0);
              }}
              onRestart={restart}
            />
          ) : step === 0 ? (
            <div className="step">
              <div className="step-head">
                <h1 className="step-title">어떤 집인가요?</h1>
                <p className="step-sub">
                  주소를 검색하면 법정동과 주택 유형을 자동으로 잡아요. 주소는 넣지 않아도 돼요.
                </p>
              </div>

              <div className="card">
                <AddressSearch
                  address={inputs.address}
                  addr={inputs.addr}
                  onChangeAddress={onAddressChange}
                  onSelect={onAddressSelect}
                />
                <div className="divider" />
                <p className="field-label is-plain">주택 유형</p>
                <HouseTypePicker value={inputs.houseType} onChange={changeHouseType} />

                {inputs.addr && inputs.houseType !== 'house' && (
                  <div className="dongho">
                    <div className="row-head">
                      <p className="field-label is-plain">동 · 호</p>
                      <span className="row-note">공시가격이 호수마다 달라요</span>
                    </div>
                    <div className="dongho-row">
                      <input
                        className="text-input"
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        aria-label="동"
                        placeholder="101동"
                        value={inputs.dong}
                        onChange={(event) => update('dong', event.target.value)}
                      />
                      <input
                        className="text-input"
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        aria-label="호"
                        placeholder="1203호"
                        value={inputs.ho}
                        onChange={(event) => update('ho', event.target.value)}
                      />
                    </div>
                    <p className="inline-hint">숫자만 넣어도 돼요. 찾은 공시가격은 집값에 바로 들어가요.</p>
                  </div>
                )}
              </div>

              {inputs.addr && (
                <div className="card">
                  <BuildingCheck
                    addr={inputs.addr}
                    building={building}
                    loading={buildingLoading}
                    error={buildingError}
                    onFetch={() => inputs.addr && loadBuilding(inputs.addr, lookupRef.current)}
                  />
                </div>
              )}

              <div className="card">
                <div className="row-head">
                  <p className="field-label is-plain">집 위치</p>
                  <span className="row-note">보증금 한도가 달라져요</span>
                </div>
                <div className="segmented" role="radiogroup" aria-label="집 위치">
                  {(
                    [
                      { value: 'capital', label: '수도권', note: '7억까지' },
                      { value: 'other', label: '그 외', note: '5억까지' },
                    ] as Array<{ value: Region; label: string; note: string }>
                  ).map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={inputs.region === option.value}
                      className={inputs.region === option.value ? 'is-active' : ''}
                      onClick={() => {
                        setRegionTouched(true);
                        update('region', option.value);
                      }}
                    >
                      {option.label}
                      <span>{option.note}</span>
                    </button>
                  ))}
                </div>
                {inputs.addr && regionFromBcode(inputs.addr.bcode) === inputs.region && (
                  <p className="inline-hint">
                    법정동코드로 {inputs.region === 'capital' ? '수도권' : '수도권 밖'}으로 잡았어요.
                  </p>
                )}
              </div>
            </div>
          ) : step === 1 ? (
            <div className="step">
              <div className="step-head">
                <h1 className="step-title">집값은 얼마인가요?</h1>
                <p className="step-sub">보증보험은 집값의 90%까지만 보증해요.</p>
              </div>

              <div className="card">
                <div className="segmented" role="radiogroup" aria-label="집값 기준">
                  {(
                    [
                      { value: 'official', label: '공시가격' },
                      { value: 'market', label: '매매시세' },
                    ] as Array<{ value: PriceBasis; label: string }>
                  ).map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={inputs.priceBasis === option.value}
                      className={inputs.priceBasis === option.value ? 'is-active' : ''}
                      onClick={() => {
                        if (inputs.priceBasis === option.value) return;
                        update('priceBasis', option.value);
                        setPriceSource(null);
                      }}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>

                <CurrencyField
                  label="금액"
                  value={inputs.price}
                  onChange={setPriceManually}
                  chips={PRICE_CHIPS}
                  hint={
                    inputs.addr
                      ? priceLoading
                        ? '검색한 집 시세를 찾고 있어요'
                        : '아래 참고 목록에서 집값을 골라 넣을 수 있어요'
                      : '모르면 공시가격을 먼저 넣어 보세요'
                  }
                  note={
                    priceSource && (
                      <span className="price-source">
                        <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                          <circle cx="8" cy="8" r="8" fill="currentColor" opacity="0.12" />
                          <path
                            d="m4.6 8.3 2.1 2.1 4.5-4.6"
                            stroke="currentColor"
                            strokeWidth="1.7"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                        <span>
                          {priceSource.label}
                          {priceSource.detail ? ` ${priceSource.detail}` : ''} 기준으로 채웠어요
                        </span>
                      </span>
                    )
                  }
                />

                {!inputs.addr && <LinkBar />}
              </div>

              {inputs.addr && (
                <section className={`ref-card${refOpen ? ' is-open' : ''}`}>
                  <button
                    type="button"
                    className="ref-toggle"
                    aria-expanded={refOpen}
                    aria-controls="ref-panel"
                    onClick={() => setRefOpen((open) => !open)}
                  >
                    <span className="ref-toggle-main">
                      <span className="ref-toggle-title">다른 거래·시세 참고하기</span>
                      <span className="ref-toggle-sub">같은 건물 실거래 · 공시가격 목록</span>
                    </span>
                    <svg className="ref-chevron" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                      <path
                        d="m5 8 5 5 5-5"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>

                  {refOpen && (
                    <div className="ref-panel" id="ref-panel">
                      <LinkBar />
                      <div className="divider" />
                      <TradeLookup
                        trades={trades}
                        months={tradeMonths}
                        loading={tradeLoading}
                        error={tradeError}
                        dongName={inputs.addr.dongName}
                        buildingName={inputs.addr.buildingName}
                        onReload={(months) =>
                          inputs.addr &&
                          loadTrades(inputs.addr, inputs.houseType, months ?? tradeMonths)
                        }
                        onApplyPrice={(trade) => {
                          autoPriceRef.current = trade.price;
                          setInputs((prev) => ({ ...prev, price: trade.price, priceBasis: 'market' }));
                          setPriceSource({
                            label: '같은 건물 최근 매매 실거래가',
                            detail: `${String(trade.year).slice(2)}.${String(trade.month).padStart(2, '0')}.${String(trade.day).padStart(2, '0')}`,
                          });
                          setRefOpen(false);
                          flash(`매매 시세 ${fmtMan(trade.price)}을 넣었어요`);
                        }}
                        onApplyDeposit={(deposit) => {
                          setInputs((prev) => ({ ...prev, deposit }));
                          flash(`보증금 ${fmtMan(deposit)}을 넣었어요`);
                        }}
                      />
                      <div className="divider" />
                      <PriceLookup
                        rows={prices}
                        land={land}
                        loading={priceLoading}
                        error={priceError}
                        houseType={inputs.houseType}
                        myRow={myPrice}
                        onReload={() =>
                          inputs.addr && loadPrices(inputs.addr, inputs.houseType, building)
                        }
                        onApply={applyPriceFromLookup}
                      />
                    </div>
                  )}
                </section>
              )}

              <p className="footnote">{priceBasisHint(inputs.houseType, inputs.priceBasis)}</p>
            </div>
          ) : step === 2 ? (
            <div className="step">
              <div className="step-head">
                <h1 className="step-title">내 보증금은 얼마인가요?</h1>
                <p className="step-sub">계약서에 적힌 보증금(월세면 월세까지)을 넣어 주세요.</p>
              </div>

              <div className="card">
                <div className="segmented" role="radiogroup" aria-label="계약 종류">
                  {(
                    [
                      { value: 'jeonse', label: '전세', note: '보증금만' },
                      { value: 'monthly', label: '월세·반전세', note: '보증금 + 월세' },
                    ] as Array<{ value: RentMode; label: string; note: string }>
                  ).map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={inputs.rentMode === option.value}
                      className={inputs.rentMode === option.value ? 'is-active' : ''}
                      onClick={() => update('rentMode', option.value)}
                    >
                      {option.label}
                      <span>{option.note}</span>
                    </button>
                  ))}
                </div>

                <CurrencyField
                  label="내 보증금"
                  value={inputs.deposit}
                  onChange={(value) => update('deposit', value)}
                  chips={DEPOSIT_CHIPS}
                  hint="보증금을 넣으면 바로 계산돼요"
                />

                {inputs.rentMode === 'monthly' && (
                  <CurrencyField
                    label="월세"
                    value={inputs.monthlyRent}
                    onChange={(value) => update('monthlyRent', value)}
                    chips={[30, 50, 70, 100, 150]}
                    hint="매달 내는 월세(만원)"
                  />
                )}
              </div>

              {inputs.houseType === 'house' && (
                <div className="card">
                  <div className="row-head">
                    <p className="field-label is-plain">다른 세입자 보증금</p>
                    <span className="row-note">{inputs.seniorKnown ? '확인함' : '계약 전엔 몰라요'}</span>
                  </div>
                  <p className="card-desc">
                    다가구는 나보다 먼저 들어온 세입자의 보증금까지 합쳐서 봐요. 모르면 그대로 두세요.
                    결과에서 앞 세입자 보증금이 얼마까지여야 하는지 계산해 드려요.
                  </p>
                  <label className="switch-row">
                    <span>집주인에게 이미 확인했어요</span>
                    <input
                      type="checkbox"
                      className="switch-input"
                      checked={inputs.seniorKnown}
                      onChange={(event) => update('seniorKnown', event.target.checked)}
                    />
                    <span className="switch-track" aria-hidden="true" />
                  </label>
                  {inputs.seniorKnown && (
                    <div className="switch-body">
                      <CurrencyField
                        label="선순위 보증금 합계"
                        value={inputs.seniorDeposit}
                        onChange={(value) => update('seniorDeposit', value)}
                        chips={[0, 5000, 10000, 20000]}
                        hint="확정일자부여현황에 적힌 금액"
                      />
                    </div>
                  )}
                  {!inputs.seniorKnown && (
                    <p className="footnote is-inset">
                      전입세대 열람내역과 확정일자부여현황은 계약 전에 집주인에게 요청할 수 있어요.
                    </p>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="step">
              <div className="step-head">
                <h1 className="step-title">등기부에 근저당이 있나요?</h1>
                <p className="step-sub">등기부등본 을구의 채권최고액을 넣어 주세요.</p>
              </div>

              <div className="card">
                <CurrencyField
                  label="근저당 채권최고액"
                  value={inputs.mortgage}
                  onChange={(value) => update('mortgage', value)}
                  chips={MORTGAGE_CHIPS}
                  hint="근저당이 없으면 0원이에요"
                />
                <div className="divider" />
                <a
                  className="inline-link"
                  href="https://www.iros.go.kr/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  인터넷등기소에서 등기부등본 열람하기
                  <svg viewBox="0 0 12 12" fill="none" aria-hidden="true">
                    <path
                      d="M4.5 2H10v5.5M10 2 2.5 9.5"
                      stroke="currentColor"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </a>
              </div>

              <p className="footnote">
                갑구는 소유자, 을구는 근저당이에요. 채권최고액이 실제 빚보다 큰 경우가 많아 넉넉히
                잡는 게 안전해요.
              </p>
            </div>
          )}
        </main>

        {!showResult && (
          <footer className="cta-bar">
            <p className="cta-hint">
              {step === 0 &&
                `${houseTypeLabel(inputs.houseType)} · ${inputs.region === 'capital' ? '수도권' : '그 외'}`}
              {step === 1 && (inputs.price > 0 ? `집값 ${fmtMan(inputs.price)}` : '집값을 입력해 주세요')}
              {step === 2 &&
                (inputs.deposit > 0
                  ? `보증금 ${fmtMan(inputs.deposit)}${
                      inputs.rentMode === 'monthly' && inputs.monthlyRent > 0
                        ? ` · 월세 ${fmtMan(inputs.monthlyRent)}`
                        : ''
                    }${inputs.houseType === 'house' && !inputs.seniorKnown ? ' · 앞 세입자 미확인' : ''}`
                  : '보증금을 입력해 주세요')}
              {step === 3 && (inputs.mortgage > 0 ? `근저당 ${fmtMan(inputs.mortgage)}` : '근저당 없음')}
            </p>
            <button type="button" className="cta" onClick={goNext} disabled={!canNext}>
              {step === TOTAL_STEPS - 1 ? '안전 판독하기' : '다음'}
            </button>
          </footer>
        )}

        {notice && (
          <div className="toast" role="status">
            {notice}
          </div>
        )}
      </div>
    </div>
  );
}
