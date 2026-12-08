import type { ReactElement } from 'react';
import type { HouseType } from '../lib/types';

const ICONS: Record<HouseType, ReactElement> = {
  villa: (
    <svg viewBox="0 0 44 44" fill="none" aria-hidden="true">
      <path d="M7 37V18h30v19" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M5 18h34" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M12 24h6M26 24h6M12 30h6M26 30h6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M4 37h36" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  ),
  officetel: (
    <svg viewBox="0 0 44 44" fill="none" aria-hidden="true">
      <rect x="13" y="7" width="18" height="30" rx="3" stroke="currentColor" strokeWidth="2.2" />
      <path d="M18 14h3M23 14h3M18 20h3M23 20h3M18 26h3M23 26h3" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M19 37v-4h6v4" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M9 37h26" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  ),
  apartment: (
    <svg viewBox="0 0 44 44" fill="none" aria-hidden="true">
      <path d="M5 37V19h8v18M13 37V9h14v28M27 37V21h9v16" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M17 15h6M17 21h6M17 27h6M8 25h3M8 31h3M30 27h3M30 32h3" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M3 37h38" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  ),
  house: (
    <svg viewBox="0 0 44 44" fill="none" aria-hidden="true">
      <path d="M6 22 22 9l16 13" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10 20v17h24V20" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M18 37V27h8v10" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M30 13V8h4v9" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
};

const LABELS: Record<HouseType, { name: string; note: string }> = {
  villa: { name: '빌라·다세대', note: '공시가격 기준' },
  officetel: { name: '오피스텔', note: '주거용이어야 해요' },
  apartment: { name: '아파트', note: '시세 기준' },
  house: { name: '단독·다가구', note: '다른 세입자 확인' },
};

interface Props {
  value: HouseType;
  onChange: (value: HouseType) => void;
}

export function HouseTypePicker({ value, onChange }: Props) {
  return (
    <div className="type-grid" role="radiogroup" aria-label="주택 유형">
      {(Object.keys(LABELS) as HouseType[]).map((type) => (
        <button
          key={type}
          type="button"
          role="radio"
          aria-checked={value === type}
          className={`type-card${value === type ? ' is-active' : ''}`}
          onClick={() => onChange(type)}
        >
          <span className="type-icon">{ICONS[type]}</span>
          <span className="type-name">{LABELS[type].name}</span>
          <span className="type-note">{LABELS[type].note}</span>
        </button>
      ))}
    </div>
  );
}
