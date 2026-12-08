import { useMemo, useState } from 'react';
import { CurrencyField } from './components/CurrencyField';
import { HouseTypePicker } from './components/HouseTypePicker';
import { LinkBar } from './components/LinkBar';
import { buildClauses, computeResult, houseTypeLabel, priceBasisHint } from './lib/calc';
import { fmtMan } from './lib/format';
import { ResultView } from './screens/ResultView';
import type { HouseType, Inputs, PriceBasis, Region } from './lib/types';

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
  houseType: 'villa',
  region: 'capital',
  priceBasis: 'official',
  price: 0,
  deposit: 0,
  seniorDeposit: 0,
  mortgage: 0,
};

export default function App() {
  const [step, setStep] = useState(0);
  const [showResult, setShowResult] = useState(false);
  const [inputs, setInputs] = useState<Inputs>(INITIAL);
  const [regionTouched, setRegionTouched] = useState(false);

  const result = useMemo(() => computeResult(inputs), [inputs]);
  const clauses = useMemo(() => buildClauses(inputs, result), [inputs, result]);

  const update = <K extends keyof Inputs>(key: K, value: Inputs[K]) =>
    setInputs((prev) => ({ ...prev, [key]: value }));

  const onAddressChange = (value: string) => {
    setInputs((prev) => {
      const detected = detectRegion(value);
      const nextRegion = !regionTouched && detected ? detected : prev.region;
      return { ...prev, address: value, region: nextRegion };
    });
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
          <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={TOTAL_STEPS} aria-valuenow={showResult ? TOTAL_STEPS : step + 1}>
            <span style={{ width: `${((showResult ? TOTAL_STEPS : step + 1) / TOTAL_STEPS) * 100}%` }} />
          </div>
          <span className="step-count">{showResult ? '결과' : `${step + 1}/${TOTAL_STEPS}`}</span>
        </header>

        <main className="screen">
          {showResult ? (
            <ResultView
              inputs={inputs}
              result={result}
              clauses={clauses}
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
                <p className="step-sub">주소는 안 넣어도 돼요. 넣으면 결과 카드에 같이 보여요.</p>
              </div>

              <div className="card">
                <label className="field-label" htmlFor="address">
                  집 주소 또는 단지명 <span className="optional">선택</span>
                </label>
                <input
                  id="address"
                  className="text-input"
                  type="text"
                  autoComplete="off"
                  placeholder="예: 구리시 수택동 OO빌라"
                  value={inputs.address}
                  onChange={(e) => onAddressChange(e.target.value)}
                />
                <div className="divider" />
                <p className="field-label is-plain">주택 유형</p>
                <HouseTypePicker
                  value={inputs.houseType}
                  onChange={(value: HouseType) => update('houseType', value)}
                />
              </div>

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
                {detectRegion(inputs.address) === inputs.region && inputs.address.trim() && (
                  <p className="inline-hint">주소에서 {inputs.region === 'capital' ? '수도권' : '수도권 밖'}으로 잡았어요.</p>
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
                    <span className="row-note">선택</span>
                  </div>
                  <p className="card-desc">
                    다가구는 나보다 먼저 들어온 세입자의 보증금까지 합쳐서 봐요. 모르면 0으로 두세요.
                  </p>
                  <CurrencyField
                    label="선순위 보증금 합계"
                    value={inputs.seniorDeposit}
                    onChange={(value) => update('seniorDeposit', value)}
                    chips={[0, 5000, 10000, 20000]}
                    hint="확정일자부여현황에서 확인해요"
                  />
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
              {step === 0 && `${houseTypeLabel(inputs.houseType)} · ${inputs.region === 'capital' ? '수도권' : '그 외'}`}
              {step === 1 && (inputs.price > 0 ? `집값 ${fmtMan(inputs.price)}` : '집값을 입력해 주세요')}
              {step === 2 && (inputs.deposit > 0 ? `보증금 ${fmtMan(inputs.deposit)}` : '보증금을 입력해 주세요')}
              {step === 3 && (inputs.mortgage > 0 ? `근저당 ${fmtMan(inputs.mortgage)}` : '근저당 없음')}
            </p>
            <button type="button" className="cta" onClick={goNext} disabled={!canNext}>
              {step === TOTAL_STEPS - 1 ? '안전 판독하기' : '다음'}
            </button>
          </footer>
        )}
      </div>
    </div>
  );
}
