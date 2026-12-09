import { useMemo, useState } from 'react';
import { AddressSearch } from './components/AddressSearch';
import { ApiKeyPanel } from './components/ApiKeyPanel';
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
  fetchBuilding,
  hasDataKey,
  loadKeys,
  saveKeys,
  type ApiKeys,
  type BuildingSummary,
} from './lib/publicApi';
import { ResultView } from './screens/ResultView';
import type { AddrInfo, HouseType, Inputs, PriceBasis, Region } from './lib/types';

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
  region: 'capital',
  priceBasis: 'official',
  price: 0,
  deposit: 0,
  seniorDeposit: 0,
  seniorKnown: false,
  mortgage: 0,
};

export default function App() {
  const [step, setStep] = useState(0);
  const [showResult, setShowResult] = useState(false);
  const [inputs, setInputs] = useState<Inputs>(INITIAL);
  const [regionTouched, setRegionTouched] = useState(false);
  const [keys, setKeys] = useState<ApiKeys>(loadKeys);
  const [keysOpen, setKeysOpen] = useState(false);
  const [building, setBuilding] = useState<BuildingSummary | null>(null);
  const [buildingLoading, setBuildingLoading] = useState(false);
  const [buildingError, setBuildingError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
    setBuilding(null);
    setBuildingError(null);
  };

  const onAddressSelect = (addr: AddrInfo, suggestedType: HouseType | null) => {
    const detected = regionFromBcode(addr.bcode) ?? detectRegion(addr.roadAddress || addr.jibunAddress);
    const base = addr.roadAddress || addr.jibunAddress;
    const label =
      addr.buildingName && base && !base.includes(addr.buildingName)
        ? `${base} (${addr.buildingName})`
        : base || addr.jibunAddress;

    setInputs((prev) => ({
      ...prev,
      address: label,
      addr,
      houseType: suggestedType ?? prev.houseType,
      region: !regionTouched && detected ? detected : prev.region,
    }));
    setBuilding(null);
    setBuildingError(null);
    if (suggestedType === 'apartment') flash('아파트 단지로 잡았어요. 다르면 바꿔 주세요.');
  };

  const loadBuilding = async (addr: AddrInfo) => {
    if (!hasDataKey(keys)) {
      setKeysOpen(true);
      return;
    }
    setBuildingLoading(true);
    setBuildingError(null);
    try {
      const summary = await fetchBuilding(addr, keys);
      setBuilding(summary);
    } catch (error) {
      setBuilding(null);
      setBuildingError(
        error instanceof ApiError ? error.message : '건축물대장을 확인하지 못했어요.',
      );
    } finally {
      setBuildingLoading(false);
    }
  };

  const applyKeys = (next: ApiKeys) => {
    setKeys(next);
    saveKeys(next);
    flash('공공 API 키를 저장했어요');
  };

  const openKeys = () => {
    setKeysOpen(true);
    setStep(0);
    window.scrollTo({ top: document.body.scrollHeight });
  };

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
    setBuilding(null);
    setBuildingError(null);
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
                <HouseTypePicker
                  value={inputs.houseType}
                  onChange={(value: HouseType) => update('houseType', value)}
                />
              </div>

              {inputs.addr && (
                <div className="card">
                  <BuildingCheck
                    addr={inputs.addr}
                    keys={keys}
                    building={building}
                    loading={buildingLoading}
                    error={buildingError}
                    onFetch={() => inputs.addr && loadBuilding(inputs.addr)}
                    onNeedKey={openKeys}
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

              <ApiKeyPanel
                keys={keys}
                open={keysOpen}
                onToggle={() => setKeysOpen((prev) => !prev)}
                onSave={applyKeys}
              />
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
                      onClick={() => update('priceBasis', option.value)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>

                <CurrencyField
                  label="금액"
                  value={inputs.price}
                  onChange={(value) => update('price', value)}
                  chips={PRICE_CHIPS}
                  hint="모르면 공시가격을 먼저 넣어 보세요"
                />

                <LinkBar />
              </div>

              <div className="card">
                <h3 className="card-title">공공데이터로 채우기</h3>
                {inputs.addr ? (
                  <>
                    <TradeLookup
                      addr={inputs.addr}
                      houseType={inputs.houseType}
                      keys={keys}
                      onApplyPrice={(price) => {
                        setInputs((prev) => ({ ...prev, price, priceBasis: 'market' }));
                        flash(`매매 시세 ${fmtMan(price)}을 넣었어요`);
                      }}
                      onApplyDeposit={(deposit) => {
                        setInputs((prev) => ({ ...prev, deposit }));
                        flash(`보증금 ${fmtMan(deposit)}을 넣었어요`);
                      }}
                      onNeedKey={openKeys}
                    />
                    <div className="divider" />
                    <PriceLookup
                      addr={inputs.addr}
                      houseType={inputs.houseType}
                      keys={keys}
                      building={building}
                      onApply={(price) => {
                        setInputs((prev) => ({ ...prev, price, priceBasis: 'official' }));
                        flash(`공시가격 ${fmtMan(price)}을 넣었어요`);
                      }}
                      onNeedKey={openKeys}
                    />
                  </>
                ) : (
                  <p className="card-desc">
                    주소를 먼저 검색하면 같은 동네 실거래가와 공시가격을 찾아 드려요.{' '}
                    <button type="button" className="text-button" onClick={() => setStep(0)}>
                      주소 넣기
                    </button>
                  </p>
                )}
              </div>

              <p className="footnote">{priceBasisHint(inputs.houseType, inputs.priceBasis)}</p>
            </div>
          ) : step === 2 ? (
            <div className="step">
              <div className="step-head">
                <h1 className="step-title">내 보증금은 얼마인가요?</h1>
                <p className="step-sub">계약서에 적힌 전세보증금을 넣어 주세요.</p>
              </div>

              <div className="card">
                <CurrencyField
                  label="내 보증금"
                  value={inputs.deposit}
                  onChange={(value) => update('deposit', value)}
                  chips={DEPOSIT_CHIPS}
                  hint="보증금을 넣으면 바로 계산돼요"
                />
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
                      inputs.houseType === 'house' && !inputs.seniorKnown ? ' · 앞 세입자 미확인' : ''
                    }`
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
