import { useState } from 'react';
import { formatDay, houseTypeLabel } from '../lib/calc';
import { fmtMan, fmtPct } from '../lib/format';
import type { BuildingSummary } from '../lib/publicApi';
import { buildShareText, copyText, shareCard } from '../lib/share';
import type { Clause, Grade, Inputs, Result } from '../lib/types';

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

  return (
    <div className="result">
      <div className="result-head">
        {inputs.address.trim() && <p className="result-address">{inputs.address.trim()}</p>}
        <p className="result-meta">
          {houseTypeLabel(inputs.houseType)} · {inputs.priceBasis === 'official' ? '공시가격' : '매매시세'}{' '}
          {fmtMan(inputs.price)}
        </p>
      </div>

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
