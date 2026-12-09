import { useState } from 'react';
import type { ApiKeys } from '../lib/publicApi';

interface Props {
  keys: ApiKeys;
  open: boolean;
  onToggle: () => void;
  onSave: (keys: ApiKeys) => void;
}

export function ApiKeyPanel({ keys, open, onToggle, onSave }: Props) {
  const [data, setData] = useState(keys.data);
  const [vworld, setVworld] = useState(keys.vworld);
  const [domain, setDomain] = useState(keys.vworldDomain);
  const [saved, setSaved] = useState(false);

  const active = [keys.data ? '실거래가·건축물대장' : '', keys.vworld ? '공시가격' : ''].filter(
    Boolean,
  );

  return (
    <div className="keys">
      <button type="button" className="keys-head" onClick={onToggle} aria-expanded={open}>
        <span>
          공공 API 자동 조회
          <span className={`keys-state${active.length ? ' is-on' : ''}`}>
            {active.length ? `${active.join(' · ')} 켜짐` : '키 없이도 계산은 돼요'}
          </span>
        </span>
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={open ? 'is-open' : ''}>
          <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div className="keys-body">
          <p className="keys-desc">
            무료 키를 넣으면 실거래가·건축물대장·공시가격을 앱에서 바로 찾아요. 넣지 않아도 계산과
            특약은 그대로 됩니다.
          </p>

          <label className="keys-label" htmlFor="key-data">
            공공데이터포털 인증키
            <span>실거래가 · 건축물대장</span>
          </label>
          <input
            id="key-data"
            className="text-input keys-input"
            type="text"
            autoComplete="off"
            spellCheck={false}
            placeholder="data.go.kr 일반 인증키"
            value={data}
            onChange={(event) => {
              setData(event.target.value);
              setSaved(false);
            }}
          />

          <label className="keys-label" htmlFor="key-vworld">
            브이월드 인증키
            <span>공시가격</span>
          </label>
          <input
            id="key-vworld"
            className="text-input keys-input"
            type="text"
            autoComplete="off"
            spellCheck={false}
            placeholder="vworld.kr 인증키"
            value={vworld}
            onChange={(event) => {
              setVworld(event.target.value);
              setSaved(false);
            }}
          />
          <input
            className="text-input keys-input"
            type="text"
            autoComplete="off"
            spellCheck={false}
            placeholder="브이월드에 등록한 도메인 (비우면 지금 주소)"
            value={domain}
            onChange={(event) => {
              setDomain(event.target.value);
              setSaved(false);
            }}
          />

          <div className="keys-actions">
            <button
              type="button"
              className="mini-button"
              onClick={() => {
                onSave({ data, vworld, vworldDomain: domain });
                setSaved(true);
              }}
            >
              저장
            </button>
            {saved && <span className="keys-saved">저장했어요. 이 기기에만 보관돼요.</span>}
          </div>

          <p className="keys-foot">
            키 발급:{' '}
            <a href="https://www.data.go.kr/" target="_blank" rel="noopener noreferrer">
              공공데이터포털
            </a>{' '}
            (실거래가·건축HUB 건축물대장정보 활용신청) ·{' '}
            <a href="https://www.vworld.kr/" target="_blank" rel="noopener noreferrer">
              브이월드
            </a>{' '}
            (인증키, 도메인 등록)
          </p>
        </div>
      )}
    </div>
  );
}
