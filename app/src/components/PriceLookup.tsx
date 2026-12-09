import { useState } from 'react';
import { fmtMan } from '../lib/format';
import {
  ApiError,
  fetchLandPrice,
  fetchOfficialPrice,
  hasVworldKey,
  hasDataKey,
  type ApiKeys,
  type BuildingSummary,
  type PriceRow,
} from '../lib/publicApi';
import type { AddrInfo, HouseType } from '../lib/types';

interface Props {
  addr: AddrInfo;
  houseType: HouseType;
  keys: ApiKeys;
  building: BuildingSummary | null;
  onApply: (price: number) => void;
  onNeedKey: () => void;
}

export function PriceLookup({ addr, houseType, keys, building, onApply, onNeedKey }: Props) {
  const [rows, setRows] = useState<PriceRow[] | null>(null);
  const [land, setLand] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    if (!hasVworldKey(keys) && !(building?.housePrice && hasDataKey(keys))) {
      onNeedKey();
      return;
    }
    setLoading(true);
    setError(null);
    const next: PriceRow[] = [];
    let message: string | null = null;

    if (building?.housePrice) {
      next.push({
        label: '건축물대장 주택가격',
        price: building.housePrice,
        year: Number((building.housePriceDay || '').slice(0, 4)) || 0,
        area: 0,
        source: 'vworld',
      });
    }

    if (hasVworldKey(keys)) {
      try {
        const found = await fetchOfficialPrice(addr, houseType, keys);
        next.push(...found);
        if (houseType === 'house') setLand(await fetchLandPrice(addr, keys));
      } catch (err) {
        message = err instanceof ApiError ? err.message : '공시가격을 불러오지 못했어요.';
      }
    } else if (next.length === 0) {
      message = '공시가격은 브이월드 인증키가 있어야 찾을 수 있어요.';
    }

    const seen = new Set<string>();
    setRows(
      next
        .filter((row) => {
          const key = `${row.label}-${row.price}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .sort((a, b) => b.price - a.price),
    );
    setError(message);
    setLoading(false);
  };

  const ready = hasVworldKey(keys) || Boolean(building?.housePrice);

  return (
    <div className="auto">
      <div className="auto-head">
        <span className="auto-title">공시가격으로 채우기</span>
        <button type="button" className="auto-button" onClick={run} disabled={loading}>
          {loading ? '찾는 중…' : rows ? '다시 찾기' : '찾기'}
        </button>
      </div>

      {error && <p className="auto-error">{error}</p>}

      {rows && rows.length === 0 && !error && (
        <p className="auto-empty">이 지번의 공시가격을 찾지 못했어요. 부동산공시가격 알리미에서 확인해 주세요.</p>
      )}

      {rows && rows.length > 0 && (
        <>
          <ul className="trade-list">
            {rows.slice(0, 8).map((row, index) => (
              <li key={`${row.label}-${index}`} className="trade-row">
                <div className="trade-main">
                  <span className="trade-name">{row.label}</span>
                  <span className="trade-meta">
                    {row.year ? `${row.year}년 기준` : '최근 기준'}
                    {row.area ? ` · ${row.area}㎡` : ''}
                  </span>
                </div>
                <div className="trade-side">
                  <span className="trade-price">{fmtMan(row.price)}</span>
                  <button type="button" className="trade-apply" onClick={() => onApply(row.price)}>
                    공시가격에 넣기
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {rows.length > 8 && <p className="auto-foot">…외 {rows.length - 8}건</p>}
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

      {!rows && !loading && (
        <p className="auto-hint">
          {houseType === 'officetel'
            ? '오피스텔은 공시가격이 없어요. 매매시세를 넣어 주세요.'
            : ready
              ? '지번으로 공시가격을 찾아 드려요.'
              : '브이월드 키를 넣으면 공시가격을 자동으로 찾아요.'}
        </p>
      )}
    </div>
  );
}
