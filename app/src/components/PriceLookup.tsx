import { fmtMan } from '../lib/format';
import type { PriceRow } from '../lib/publicApi';
import type { HouseType } from '../lib/types';

interface Props {
  rows: PriceRow[] | null;
  /** 단독·다가구 참고용 토지 공시지가 (만원/㎡) */
  land: number | null;
  loading: boolean;
  error: string | null;
  houseType: HouseType;
  /** 내가 넣은 동·호와 맞는 행 (맨 위에 강조) */
  myRow: PriceRow | null;
  onReload: () => void;
  onApply: (price: number) => void;
}

export function PriceLookup({ rows, land, loading, error, houseType, myRow, onReload, onApply }: Props) {
  const ordered = rows
    ? [...rows].sort((a, b) => {
        if (myRow) {
          if (a === myRow) return -1;
          if (b === myRow) return 1;
        }
        return b.price - a.price;
      })
    : null;

  return (
    <div className="auto">
      <div className="auto-head">
        <span className="auto-title">공시가격</span>
        <button type="button" className="auto-button" onClick={onReload} disabled={loading}>
          {loading ? '불러오는 중…' : rows ? '다시 찾기' : '찾기'}
        </button>
      </div>

      {error && <p className="auto-error">{error}</p>}

      {ordered && ordered.length === 0 && !error && (
        <p className="auto-empty">이 지번의 공시가격을 찾지 못했어요. 부동산공시가격 알리미에서 확인해 주세요.</p>
      )}

      {ordered && ordered.length > 0 && (
        <>
          <ul className="trade-list">
            {ordered.slice(0, 8).map((row, index) => {
              const mine = myRow !== null && row === myRow;
              return (
                <li key={`${row.label}-${row.price}-${index}`} className={`trade-row${mine ? ' is-mine' : ''}`}>
                  <div className="trade-main">
                    <span className="trade-name">
                      {row.label}
                      {mine && <em className="trade-badge is-mine">내 호</em>}
                    </span>
                    <span className="trade-meta">
                      {row.year ? `${row.year}년 기준` : '최근 기준'}
                      {row.area ? ` · ${row.area}㎡` : ''}
                    </span>
                  </div>
                  <div className="trade-side">
                    <span className="trade-price">{fmtMan(row.price)}</span>
                    <button type="button" className="trade-apply" onClick={() => onApply(row.price)}>
                      집값에 넣기
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          {ordered.length > 8 && <p className="auto-foot">…외 {ordered.length - 8}건</p>}
          <p className="auto-foot">
            부동산 공시가격은 매년 1월 1일 기준이에요. 공동주택은 동·호별로 골라 주세요.
          </p>
        </>
      )}

      {land !== null && (
        <p className="auto-foot">
          참고 · 토지 공시지가 {land.toLocaleString('ko-KR')}만원/㎡ (토지 가격이라 주택가격으로 쓰지 마세요)
        </p>
      )}

      {!rows && !loading && !error && (
        <p className="auto-hint">
          {houseType === 'officetel'
            ? '오피스텔은 공시가격이 없어요. 매매시세를 넣어 주세요.'
            : houseType === 'house'
              ? '지번으로 개별주택 공시가격을 찾아 드려요.'
              : '동·호를 넣으면 그 호수 공시가격을 찾아 집값에 넣어 드려요.'}
        </p>
      )}
    </div>
  );
}
