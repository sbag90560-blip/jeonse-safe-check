import { useEffect, useRef, useState } from 'react';
import { addrFromPostcode, type PostcodeData } from '../lib/pnu';
import { loadPostcode } from '../lib/publicApi';
import type { AddrInfo, HouseType } from '../lib/types';

interface Props {
  address: string;
  addr: AddrInfo | null;
  onChangeAddress: (value: string) => void;
  onSelect: (addr: AddrInfo, suggestedType: HouseType | null) => void;
}

export function AddressSearch({ address, addr, onChangeAddress, onSelect }: Props) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const container = containerRef.current;
    if (!container) return;

    loadPostcode()
      .then((Postcode) => {
        if (cancelled || !containerRef.current) return;
        containerRef.current.innerHTML = '';
        const instance = new Postcode({
          oncomplete: (data: Record<string, unknown>) => {
            const next = addrFromPostcode(data as PostcodeData);
            if (!next.jibunAddress && !next.roadAddress) {
              setError('주소를 읽지 못했어요. 다시 골라 주세요.');
              return;
            }
            onSelect(next, next.apartment ? 'apartment' : null);
            setOpen(false);
          },
          width: '100%',
          height: '100%',
          animation: false,
        });
        instance.embed(containerRef.current);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });

    return () => {
      cancelled = true;
    };
  }, [open, onSelect]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  const openSearch = () => {
    setError(null);
    setOpen(true);
  };

  return (
    <div className="field">
      <label className="field-label" htmlFor="address">
        집 주소 또는 단지명 <span className="optional">선택</span>
      </label>

      <div className="address-row">
        <input
          id="address"
          className="text-input"
          type="text"
          autoComplete="off"
          placeholder="예: 구리시 수택동 OO빌라"
          value={address}
          onChange={(e) => onChangeAddress(e.target.value)}
        />
        <button type="button" className="address-button" onClick={openSearch}>
          주소 검색
        </button>
      </div>

      {addr && (
        <div className="addr-hint">
          <span className="addr-hint-item">{addr.dongName || addr.bcode}</span>
          {addr.bun && (
            <span className="addr-hint-item">
              {addr.san ? '산 ' : ''}
              {Number(addr.bun)}
              {Number(addr.ji) > 0 ? `-${Number(addr.ji)}` : ''}번지
            </span>
          )}
          {addr.apartment && <span className="addr-hint-item is-blue">아파트 단지</span>}
        </div>
      )}

      {open && (
        <div className="postcode-layer" role="dialog" aria-modal="true" aria-label="주소 검색">
          <div className="postcode-head">
            <strong>주소 검색</strong>
            <button type="button" className="postcode-close" onClick={() => setOpen(false)}>
              닫기
            </button>
          </div>
          <div className="postcode-body" ref={containerRef} />
          {error && <p className="postcode-error">{error}</p>}
        </div>
      )}
    </div>
  );
}
