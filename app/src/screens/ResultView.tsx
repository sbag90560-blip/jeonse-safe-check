import { useState } from 'react';
import { formatDay, houseTypeLabel } from '../lib/calc';
import { fmtMan, fmtPct } from '../lib/format';
import { diagnoseLoans, monthlyConversion, smallTenantProtection, type LoanStatus } from '../lib/loans';
import type { BuildingSummary } from '../lib/publicApi';
import { buildShareText, copyText, shareCard } from '../lib/share';
import type { Clause, Grade, Inputs, Result } from '../lib/types';

const LOAN_LABEL: Record<LoanStatus, string> = {
  ok: '가능',
  caution: '조건부',
  no: '불가',
};

const GRADE_LABEL: Record<Grade, string> = {
  safe: '안전',
  caution: '주의',
  danger: '위험',
};

function DebtGauge({ ratio, grade }: { ratio: number; grade: Grade }) {
  const scale = 120;
  const width = Math.min(Math.max(ratio, 0), scale) / scale;
  return (
    <div className="gauge">
      <div className="gauge-track">
        <div className={`gauge-fill is-${grade}`} style={{ width: `${width * 100}%` }} />
        <span className="gauge-tick" style={{ left: `${(70 / scale) * 100}%` }} />
        <span className="gauge-tick is-limit" style={{ left: `${(100 / scale) * 100}%` }} />
      </div>
      <div className="gauge-legend">
        <span className="gauge-legend-item" style={{ left: `${(70 / scale) * 100}%` }}>
          70%
        </span>
        <span className="gauge-legend-item is-limit" style={{ left: `${(100 / scale) * 100}%` }}>
          한도
        </span>
      </div>
    </div>
  );
}

const STATUS_MARK: Record<'pass' | 'warn' | 'fail', string> = {
  pass: '✓',
  warn: '!',
  fail: '×',
};

interface Props {
  inputs: Inputs;
  result: Result;
  clauses: Clause[];
  building?: BuildingSummary | null;
  onEdit: () => void;
  onRestart: () => void;
}

export function ResultView({ inputs, result, clauses, building, onEdit, onRestart }: Props) {
  const [toast, setToast] = useState<string | null>(null);

  const flash = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 2200);
  };

  const handleCopyText = async () => {
    const ok = await copyText(buildShareText(inputs, result));
    flash(ok ? '결과를 복사했어요' : '복사가 안 됐어요. 화면을 길게 눌러 복사해 주세요');
  };

  const handleCopyClauses = async () => {
    const text = [
      `[계약서 특약] ${inputs.address.trim() || houseTypeLabel(inputs.houseType)}`,
      '',
      ...clauses.map((clause, index) => `${index + 1}. ${clause.body}`),
      '',
      '참고용이며, 최종 가입·대출 여부는 HUG·HF·금융기관 심사에 따릅니다.',
    ].join('\n');
    const ok = await copyText(text);
    flash(ok ? `특약 ${clauses.length}개를 복사했어요` : '복사가 안 됐어요. 화면을 길게 눌러 복사해 주세요');
  };

  const handleShareImage = async () => {
    const outcome = await shareCard(inputs, result);
    if (outcome === 'shared') flash('공유 창을 열었어요');
    else if (outcome === 'downloaded') flash('이미지 카드를 저장했어요');
    else flash('이미지를 만들지 못했어요');
  };

  const cap = result.seniorCap;
  const capFromRatio = result.housingPrice * 0.8 - inputs.mortgage;
  const capFromLimit = result.collateralValue - inputs.mortgage - inputs.deposit;

  const monthly = inputs.rentMode === 'monthly' && inputs.monthlyRent > 0;
  const small = smallTenantProtection(inputs);
  const conversion = monthly ? monthlyConversion(inputs, result) : null;
  const loans = diagnoseLoans(inputs, result, building);
  /** 반전세는 전세보증보험 대상이 아니라, 보증금이 큰 경우에만 '전세로 볼 때' 기준을 보여 준다. */
  const showHug = !monthly || inputs.deposit >= 10000;

  return (
    <div className="result">
      <div className="result-head">
        {inputs.address.trim() && <p className="result-address">{inputs.address.trim()}</p>}
        <p className="result-meta">
          {houseTypeLabel(inputs.houseType)} · {inputs.priceBasis === 'official' ? '공시가격' : '매매시세'}{' '}
          {fmtMan(inputs.price)}
          {monthly ? ` · 보증금 ${fmtMan(inputs.deposit)} / 월세 ${fmtMan(inputs.monthlyRent)}` : ''}
        </p>
      </div>

      {monthly && (
        <section className={`card advice-card ${small.covered ? 'is-up' : 'is-warn'}`}>
          <h3 className="card-title">소액임차인 최우선변제</h3>
          <p className="advice-value">
            {small.covered ? (
              <>
                최대 <strong>{fmtMan(small.protection)}</strong> 보호
              </>
            ) : (
              <strong>보호 대상이 아니에요</strong>
            )}
          </p>
          <p className="advice-text">
            {small.area}은 보증금(월세는 100배로 환산) {fmtMan(small.threshold)} 이하일 때 경매로
            넘어가도 {fmtMan(small.protection)}을 다른 채권자보다 먼저 돌려받아요. 내 계약
            환산보증금은 {fmtMan(small.converted)}이에요.
          </p>
          <p className="card-foot">
            보호를 받으려면 전입신고와 확정일자를 갖춰야 해요. 기준 금액은 법 개정으로 바뀔 수 있어요.
          </p>
        </section>
      )}

      {conversion && (
        <section className="card">
          <h3 className="card-title">전월세전환율 참고</h3>
          <dl className="kv">
            <div className="kv-row">
              <dt>
                월세 {fmtMan(inputs.monthlyRent)}
                <span className="kv-sub">전환율 {conversion.rate}%로 가정</span>
              </dt>
              <dd>보증금 {fmtMan(conversion.monthlyAsDeposit)} 상당</dd>
            </div>
            <div className="kv-row is-strong">
              <dt>환산보증금</dt>
              <dd>{fmtMan(conversion.total)}</dd>
            </div>
            <div className="kv-row">
              <dt>집값 대비</dt>
              <dd>{fmtPct(conversion.ratio)}</dd>
            </div>
          </dl>
          <p className="card-foot">
            월세를 전세로 바꿀 때 기준이 되는 참고값이에요. 실제 전환율은 법정 상한 안에서 협의로 정해져요.
          </p>
        </section>
      )}

      {!showHug && (
        <section className="card advice-card is-up">
          <h3 className="card-title">보증금이 소액이에요</h3>
          <p className="advice-text">
            보증금이 작으면 전세보증보험을 들 실익이 적어요. 이럴 때는 확정일자·전입신고·등기부 확인이
            핵심이에요. 위 최우선변제 금액 안이라면 경매로 넘어가도 일부는 먼저 돌려받아요.
          </p>
        </section>
      )}

      {showHug && (
        <>
      <section className={`card grade-card is-${result.grade}`} aria-live="polite">
        <span className={`grade-pill is-${result.grade}`}>
          <i aria-hidden="true" />
          {GRADE_LABEL[result.grade]}
        </span>
        <h2 className="grade-verdict">{result.verdict}</h2>

        <div className="ratio-block">
          <span className="ratio-label">HUG 부채비율</span>
          <p className="ratio-value">
            {fmtPct(result.debtRatio)}
            <span className="ratio-caption">보증금 + 선순위 ÷ 주택가격의 90%</span>
          </p>
        </div>

        <DebtGauge ratio={result.debtRatio} grade={result.grade} />
        <p className="gauge-help">70%를 넘으면 주의, 한도(100%)를 넘으면 보증보험 가입이 안 돼요.</p>
      </section>

      {cap !== null && (
        <section className={`card cap-card${cap <= 0 ? ' is-danger' : ''}`}>
          <h3 className="card-title">앞 세입자 보증금, 얼마까지 괜찮을까</h3>
          {cap > 0 ? (
            <p className="advice-value">
              <strong>{fmtMan(cap)}</strong> 이하
            </p>
          ) : (
            <p className="advice-value">
              <strong>사실상 없음</strong>
            </p>
          )}
          <p className="advice-text">
            {cap > 0
              ? result.seniorKnown
                ? `확인한 선순위 보증금 ${fmtMan(inputs.seniorDeposit)}은 상한 ${fmtMan(cap)} ${
                    inputs.seniorDeposit <= cap ? '이내라 괜찮아요' : '을 넘어요. 보증금을 낮추거나 계약을 다시 봐야 해요'
                  }.`
                : `나보다 먼저 들어온 세입자가 있다면, 그 보증금 합계가 이 금액 이하여야 HUG 기준을 넘지 않아요. 계약 전에 전입세대 열람내역과 확정일자부여현황으로 확인하세요.`
              : '지금 보증금과 근저당으로는 앞 세입자 보증금을 받아 줄 여유가 없어요. 앞 세입자가 한 명이라도 있으면 HUG 기준을 넘으니, 선순위 세입자가 없는 집인지 먼저 확인하세요.'}
          </p>
          <p className="cap-formula">
            ① 주택가격의 80% − 근저당 = {fmtMan(Math.max(0, capFromRatio))} · ② 보증한도 − 내 보증금 ={' '}
            {fmtMan(Math.max(0, capFromLimit))} 중 작은 금액
          </p>
        </section>
      )}

      <section className="card">
        <h3 className="card-title">숫자로 보기</h3>
        <dl className="kv">
          <div className="kv-row">
            <dt>
              HUG가 보는 주택가격
              <span className="kv-sub">
                {inputs.priceBasis === 'official' ? '공시가격 × 140%' : '입력한 매매시세'}
              </span>
            </dt>
            <dd>{fmtMan(result.housingPrice)}</dd>
          </div>
          <div className="kv-row">
            <dt>내 보증금</dt>
            <dd>{fmtMan(inputs.deposit)}</dd>
          </div>
          <div className="kv-row">
            <dt>
              선순위 채권
              <span className="kv-sub">
                근저당 {fmtMan(inputs.mortgage)}
                {inputs.houseType === 'house' && inputs.seniorKnown && inputs.seniorDeposit > 0
                  ? ` + 다른 세입자 ${fmtMan(inputs.seniorDeposit)}`
                  : inputs.houseType === 'house'
                    ? ' · 다른 세입자 미확인(0원으로 계산)'
                    : ''}
              </span>
            </dt>
            <dd>{fmtMan(result.seniorTotal)}</dd>
          </div>
          <div className="kv-row is-strong">
            <dt>HUG 보증한도</dt>
            <dd>{fmtMan(result.limit)}</dd>
          </div>
          <div className="kv-row">
            <dt>
              전세가율
              <span className="kv-sub">
                {inputs.priceBasis === 'official' ? '추정 시세 대비' : '시세 대비'}
              </span>
            </dt>
            <dd>{fmtPct(result.jeonseRatio)}</dd>
          </div>
        </dl>
      </section>

      <section
        className={`card advice-card is-${result.headroom < 0 ? 'down' : result.debtRatio > 70 ? 'warn' : 'up'}`}
      >
        <h3 className="card-title">
          {result.headroom < 0
            ? '이 보증금으로는 한도를 넘어요'
            : result.debtRatio > 70
              ? '한도는 넘지 않아요'
              : '보증금 여유'}
        </h3>
        {result.headroom < 0 ? (
          <p className="advice-value">
            최대 <strong>{fmtMan(result.maxDeposit)}</strong>까지
          </p>
        ) : (
          <p className="advice-value">
            <strong>{fmtMan(result.headroom)}</strong> 여유
          </p>
        )}
        <p className="advice-text">
          {result.headroom < 0
            ? `선순위 채권 ${fmtMan(result.seniorTotal)}을 그대로 두고 HUG 보증보험을 통과하려면 보증금을 ${fmtMan(
                result.maxDeposit,
              )}까지 낮춰야 해요.`
            : result.debtRatio > 70
              ? `보증금을 ${fmtMan(result.limit)}까지 올려도 HUG 보증한도 안이에요. 다만 부채비율이 ${fmtPct(
                  result.debtRatio,
                )}라 보증료가 높은 구간이에요. 70% 아래로 내리려면 보증금을 ${fmtMan(
                  result.comfortDeposit,
                )}까지 낮추면 돼요.`
              : `보증금을 ${fmtMan(result.limit)}까지 올려도 HUG 보증한도 안이에요. 지금은 가장 낮은 보증료 구간이에요.`}
          {inputs.houseType === 'house' && !inputs.seniorKnown
            ? ' 앞 세입자 보증금이 있으면 이 한도는 그만큼 줄어요.'
            : ''}
        </p>
      </section>

        </>
      )}

      <section className="card">
        <h3 className="card-title">계약 전 체크</h3>
        <ul className="check-list">
          {result.checks.map((check) => (
            <li key={check.id} className={`check-item is-${check.status}`}>
              <span className="check-mark" aria-hidden="true">
                {STATUS_MARK[check.status]}
              </span>
              <div>
                <p className="check-label">{check.label}</p>
                <p className="check-detail">{check.detail}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h3 className="card-title">내 대출, 이 집에서 나올까?</h3>
        {monthly && (
          <p className="card-desc">
            월세·반전세는 전세대출 대상이 아니에요. 아래는 같은 보증금으로 ‘전세’ 계약을 했을 때의
            기준이에요.
          </p>
        )}
        <ul className="loan-list">
          {loans.map((loan) => (
            <li key={loan.id} className={`loan-item is-${loan.status}`}>
              <div className="loan-top">
                <span className="loan-name">{loan.name}</span>
                <span className={`loan-pill is-${loan.status}`}>{LOAN_LABEL[loan.status]}</span>
              </div>
              <p className="loan-meta">
                {loan.ratio} · {loan.limit}
              </p>
              <p className="loan-reason">{loan.reason}</p>
            </li>
          ))}
        </ul>
        <p className="card-foot">
          나이·소득·재직 조건은 넣지 않은 ‘집(담보·보증) 기준’ 참고용이에요. 실제 한도·금리는 은행 심사로
          정해지고, 소득 요건은 별도로 봐요.
        </p>
      </section>

      {building && (
        <section className="card">
          <div className="card-head">
            <h3 className="card-title">건축물대장</h3>
            <a
              className="mini-button"
              href="https://cloud.eais.go.kr/"
              target="_blank"
              rel="noopener noreferrer"
            >
              세움터
            </a>
          </div>
          <dl className="kv">
            <div className="kv-row">
              <dt>위반건축물</dt>
              <dd className={building.violation === true ? 'is-danger-text' : ''}>
                {building.violation === true ? '표기 있음' : building.violation === false ? '없음' : '확인 필요'}
              </dd>
            </div>
            <div className="kv-row">
              <dt>주용도</dt>
              <dd>{building.mainPurps || '-'}</dd>
            </div>
            <div className="kv-row">
              <dt>사용승인일</dt>
              <dd>{building.useAprDay ? formatDay(building.useAprDay) : '-'}</dd>
            </div>
            <div className="kv-row">
              <dt>세대수</dt>
              <dd>{building.households > 0 ? `${building.households}세대` : '-'}</dd>
            </div>
            {building.floors && (
              <div className="kv-row">
                <dt>층수</dt>
                <dd>{building.floors}</dd>
              </div>
            )}
            {building.housePrice ? (
              <div className="kv-row">
                <dt>대장 주택가격</dt>
                <dd>{fmtMan(building.housePrice)}</dd>
              </div>
            ) : null}
          </dl>
          {building.violation !== false && (
            <p className="card-foot">
              위반건축물 여부는 전세대출·보증보험의 주요 심사 항목이에요. 표기가 없더라도 세움터에서
              건축물대장을 직접 확인하세요.
            </p>
          )}
        </section>
      )}

      <section className="card">
        <div className="card-head">
          <h3 className="card-title">계약서에 넣을 특약</h3>
          <button type="button" className="mini-button" onClick={handleCopyClauses}>
            전체 복사
          </button>
        </div>
        <ol className="clause-list">
          {clauses.map((clause) => (
            <li key={clause.id} className="clause-item">
              <p className="clause-title">{clause.title}</p>
              <p className="clause-body">{clause.body}</p>
            </li>
          ))}
        </ol>
        <p className="card-foot">그대로 붙여 넣고, 집주인과 합의한 내용만 남기세요.</p>
      </section>

      <section className="card">
        <h3 className="card-title">결과 보내기</h3>
        <p className="card-desc">부모님이나 예비 배우자에게 그대로 보여 주세요.</p>
        <div className="share-row">
          <button type="button" className="share-button primary" onClick={handleShareImage}>
            이미지 카드로 공유
          </button>
          <button type="button" className="share-button" onClick={handleCopyText}>
            텍스트 복사
          </button>
        </div>
      </section>

      <p className="disclaimer">
        참고용 계산이며, 최종 보증 가입 및 대출 가능 여부는 HUG·HF·금융기관 심사에 따릅니다.
      </p>

      <div className="result-actions">
        <button type="button" className="text-button" onClick={onEdit}>
          입력 수정
        </button>
        <span aria-hidden="true">·</span>
        <button type="button" className="text-button" onClick={onRestart}>
          처음부터
        </button>
      </div>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
