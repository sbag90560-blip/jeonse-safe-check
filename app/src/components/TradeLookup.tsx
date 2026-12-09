import { fmtMan } from '../lib/format';
import type { Trade } from '../lib/publicApi';

interface Props {
  trades: Trade[] | null;
  months: number;
  loading: boolean;
  error: string | null;
  /** 같은 법정동·건물만 먼저 보여 주려고 쓴다 */
  dongName: string;
  buildingName: string;
  onReload: (months?: number) => void;
  onApplyPrice: (price: number) => void;
  onApplyDeposit: (deposit: number) => void;
}

const normalize = (value: string) => value.replace(/[\s()·]/g, '');

const median = (values: number[]): number => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? Math.round((sorted[mid - 1] + sorted[mid]) / 2) : sorted[mid];
};

const dateLabel = (trade: Trade) =>
  `${String(trade.year).slice(2)}.${String(trade.month).padStart(2, '0')}.${String(trade.day).padStart(2, '0')}`;

export function TradeLookup({
  trades,
  months,
  loading,
  error,
  dongName,
  buildingName,
  onReload,
  onApplyPrice,
  onApplyDeposit,
}: Props) {
  const dong = normalize(dongName);
  const building = normalize(buildingName);

  const rows = (trades ?? []).filter((trade) => {
    if (!dong) return true;
    const name = normalize(trade.dong);
    return name.length === 0 || name.includes(dong) || dong.includes(name);
  });
  const nameMatches = rows.filter(
    (trade) => building.length >= 2 && normalize(trade.name).includes(building),
  );
  const ordered = [...nameMatches, ...rows.filter((trade) => !nameMatches.includes(trade))];
  const shown = ordered.slice(0, 6);

  const basePrice = median(
    (nameMatches.length > 0 ? nameMatches : rows)
      .filter((trade) => trade.kind === 'trade')
      .map((trade) => trade.price),
  );

  return (
    <div className="auto">
      <div className="auto-head">
        <span className="auto-title">실거래가</span>
        <button type="button" className="auto-button" onClick={() => onReload()} disabled={loading}>
          {loading ? '불러오는 중…' : trades ? '다시 찾기' : '찾기'}
        </button>
      </div>

      {error && <p className="auto-error">{error}</p>}

      {trades && trades.length === 0 && !error && (
        <div className="auto-empty">
          <p>최근 {months}개월에 거래 기록이 없어요.</p>
          <button
            type="button"
            className="text-button"
            onClick={() => onReload(months === 3 ? 6 : 12)}
          >
            {months === 3 ? '6개월로 늘리기' : '12개월로 늘리기'}
          </button>
        </div>
      )}

      {shown.length > 0 && (
        <>
          <ul className="trade-list">
            {shown.map((trade, index) => {
              const isRent = trade.kind === 'rent';
              const monthly = trade.monthlyRent > 0;
              const price = isRent
                ? monthly
                  ? `월세 ${fmtMan(trade.price)}/${trade.monthlyRent}만`
                  : `전세 ${fmtMan(trade.price)}`
                : `매매 ${fmtMan(trade.price)}`;
              const ratio =
                isRent && !monthly && basePrice > 0
                  ? Math.round((trade.price / basePrice) * 100)
                  : 0;
              const matched = nameMatches.includes(trade);
              return (
                <li
                  key={`${trade.kind}-${index}-${trade.year}${trade.month}${trade.day}-${trade.price}`}
                  className="trade-row"
                >
                  <div className="trade-main">
                    <span className="trade-name">
                      {trade.name || trade.jibun || '거래'}
                      {matched && <em className="trade-badge">이 건물</em>}
                    </span>
                    <span className="trade-meta">
                      {dateLabel(trade)}
                      {trade.area ? ` · ${trade.area}㎡` : ''}
                      {trade.floor ? ` · ${trade.floor}층` : ''}
                      {ratio > 0 ? ` · 전세가율 ${ratio}%` : ''}
                    </span>
                  </div>
                  <div className="trade-side">
                    <span className={`trade-price${isRent ? ' is-rent' : ''}`}>{price}</span>
                    <button
                      type="button"
                      className="trade-apply"
                      onClick={() => (isRent ? onApplyDeposit(trade.price) : onApplyPrice(trade.price))}
                    >
                      {isRent ? '보증금에 넣기' : '집값에 넣기'}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="auto-foot">
            국토교통부 실거래가 · 최근 {months}개월 ·{' '}
            {basePrice > 0
              ? `같은 건물 매매 중위 ${fmtMan(basePrice)} 기준`
              : '전세가율은 매매 거래가 있을 때만 보여요'}
          </p>
        </>
      )}

      {!trades && !loading && !error && (
        <p className="auto-hint">같은 법정동·건물의 최근 거래를 찾아 드려요.</p>
      )}
    </div>
  );
}
